import { CopilotClient, approveAll } from "@github/copilot-sdk";

let client;

export function getCopilotClient({ appRoot }) {
  if (client) return client;
  client = new CopilotClient({
    workingDirectory: appRoot,
    useLoggedInUser: !process.env.GITHUB_TOKEN,
    gitHubToken: process.env.GITHUB_TOKEN || undefined,
    logLevel: process.env.COPILOT_SDK_LOG_LEVEL || "error"
  });
  return client;
}

export async function createMagazineSession({ appRoot, skillRoot }) {
  const copilot = getCopilotClient({ appRoot });
  const session = await copilot.createSession({
    clientName: "magazine-maker-app",
    model: process.env.COPILOT_MODEL || undefined,
    enableSkills: true,
    skillDirectories: [skillRoot],
    customAgents: [
      {
        name: "magazine-maker",
        displayName: "Magazine Maker",
        description: "Generate Magazine Answer prototypes from JSON/JSONL data.",
        prompt: [
          "You are the Magazine Maker app generation agent.",
          "Use the preloaded Magazine-maker-skill exactly.",
          "Generate the requested output file and return a concise JSON summary.",
          "Do not ask follow-up questions; if a detail is missing, use the skill defaults."
        ].join("\n"),
        skills: ["Magazine-maker-skill"]
      }
    ],
    agent: "magazine-maker",
    onPermissionRequest: approveAll,
    infiniteSessions: { enabled: false }
  });
  return session;
}

export async function stopCopilotClient() {
  if (!client) return;
  const active = client;
  client = undefined;
  await active.stop();
}

