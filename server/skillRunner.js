import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { createMagazineSession } from "./copilotClient.js";

function safeSlug(name) {
  return (name || "magazine")
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "magazine";
}

function extractJsonObject(text) {
  const fenced = text.match(/```json\s*([\s\S]*?)```/i);
  const raw = fenced ? fenced[1] : text;
  const first = raw.indexOf("{");
  const last = raw.lastIndexOf("}");
  if (first === -1 || last === -1 || last <= first) return null;
  try {
    return JSON.parse(raw.slice(first, last + 1));
  } catch {
    return null;
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitForJsonFile(filePath, timeoutMs) {
  const started = Date.now();
  let lastError;
  while (Date.now() - started < timeoutMs) {
    try {
      const text = await readFile(filePath, "utf8");
      if (text.trim()) return JSON.parse(text);
    } catch (error) {
      lastError = error;
    }
    await sleep(1000);
  }
  throw new Error(`Timed out waiting for valid JSON file ${filePath}. Last error: ${lastError?.message || "not available"}`);
}

async function tryGetSettledResponse(responsePromise) {
  const marker = Symbol("pending");
  const result = await Promise.race([
    responsePromise,
    sleep(1000).then(() => marker)
  ]);
  return result === marker ? undefined : result;
}

export async function generateWithCopilotSdk({ appRoot, fileName, content, shellMode }) {
  const jobId = `${Date.now()}-${safeSlug(fileName)}`;
  const jobDir = join(appRoot, "output", "jobs", jobId);
  const inputPath = join(jobDir, fileName || "input.json");
  const outputPath = join(jobDir, "index.html");
  const segmentsPath = join(jobDir, "segments.json");
  const skillRoot = join(appRoot, "skills");
  const shell = shellMode === "overlay" ? "templates/variant-shell-overlay.html" : "templates/variant-shell.html";
  const shellPath = join(appRoot, "skills", "Magazine-maker-skill", shell);

  await mkdir(dirname(inputPath), { recursive: true });
  await writeFile(inputPath, content, "utf8");

  const session = await createMagazineSession({ appRoot, skillRoot });
  try {
    const prompt = [
      "Generate only the SEGMENTS data for a Magazine prototype using Magazine-maker-skill.",
      "",
      `Input data file: ${relative(appRoot, inputPath)}`,
      `Required shell template: skills/Magazine-maker-skill/${shell}`,
      `Required SEGMENTS JSON file: ${relative(appRoot, segmentsPath)}`,
      "",
      "Hard requirements:",
      "- Use the skill package and bundled bing-design dependency.",
      "- Every card and every card variant MUST be designed through the bundled bing-design rules.",
      "- Do not freehand generic HTML cards. Use bing-design to decide card hierarchy, typography, spacing, padding, density, source attribution, CTA hierarchy, and image/carousel treatment.",
      "- Every card variant MUST include a non-empty designNotes field explaining the bing-design rationale.",
      "- If a card cannot be justified by bing-design, omit it or choose a simpler card.",
      "- Do NOT generate a full HTML file.",
      "- Write ONLY valid JSON to the required SEGMENTS JSON file.",
      "- The JSON must be the object assigned to `const SEGMENTS`, e.g. { \"generated\": { ... } }.",
      "- Include generated.queries[0].dataItems and generated.queries[0].cardVariants.",
      "- Include slots that use dataItemId/defaultVariantId so the shell renders from cardVariants.",
      "- Set the generated segment id to \"generated\".",
      "- Do not overwrite any source templates or input files.",
      "- After writing the file, reply only with JSON fenced in ```json containing: ok, segmentsPath, queryLabel, selectedRecord, dataItemCount, variantCount, shellMode, notes.",
      "",
      `shellMode: ${shellMode}`
    ].join("\n");

    const responsePromise = session.sendAndWait({ prompt }, 600000).catch(error => ({ error }));
    let segments;
    let response;
    try {
      segments = await waitForJsonFile(segmentsPath, 240000);
      response = await tryGetSettledResponse(responsePromise);
      if (session.abort) await session.abort().catch(() => {});
    } catch (error) {
      response = await tryGetSettledResponse(responsePromise);
      const contentText = response && !response.error ? response?.data?.content || "" : "";
      const fallback = extractJsonObject(contentText);
      if (!fallback) {
        throw new Error(`Copilot did not create valid ${relative(appRoot, segmentsPath)}. ${error.message}. Response: ${contentText.slice(0, 2000)}`);
      }
      segments = fallback;
      await writeFile(segmentsPath, JSON.stringify(segments, null, 2), "utf8");
    }

    const html = await injectSegmentsIntoShell({ shellPath, segments });
    await writeFile(outputPath, html, "utf8");

    const contentText = response && !response.error ? response?.data?.content || "" : "";
    const summary = extractJsonObject(contentText) || {
      ok: true,
      segmentsPath: relative(appRoot, segmentsPath),
      outputPath: relative(appRoot, outputPath),
      shellMode,
      notes: contentText ? contentText.slice(0, 2000) : "Returned as soon as segments.json was available; session idle was not required."
    };

    return {
      ok: true,
      jobId,
      outputPath: relative(appRoot, outputPath),
      segments,
      html,
      summary
    };
  } finally {
    await session.disconnect();
  }
}

async function injectSegmentsIntoShell({ shellPath, segments }) {
  const shell = await readFile(shellPath, "utf8");
  const start = shell.indexOf("const SEGMENTS = ");
  if (start === -1) throw new Error("Shell template is missing `const SEGMENTS =`.");
  const endMarker = "\n// ============================================================\n// STATE";
  const end = shell.indexOf(endMarker, start);
  if (end === -1) throw new Error("Shell template is missing STATE marker after SEGMENTS.");
  const replacement = `const SEGMENTS = ${JSON.stringify(segments, null, 2)};\n`;
  return (shell.slice(0, start) + replacement + shell.slice(end)).replace('activeSegment: "government"', 'activeSegment: "generated"');
}
