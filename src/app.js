let currentFile = null;
let generatedHtml = "";
let generationCount = 0;

const fileInput = document.getElementById("fileInput");
const dropZone = document.getElementById("dropZone");
const fileInfo = document.getElementById("fileInfo");
const statusEl = document.getElementById("status");
const generateBtn = document.getElementById("generateBtn");
const shellMode = document.getElementById("shellMode");
const appGalleryBtn = document.getElementById("appGalleryBtn");
const downloadBtn = document.getElementById("downloadBtn");
const loadExampleBtn = document.getElementById("loadExampleBtn");

function setStatus(message) {
  statusEl.textContent = message;
  statusEl.title = message;
}

function shortName(name) {
  return name.length > 24 ? `${name.slice(0, 10)}…${name.slice(-10)}` : name;
}

function syncGalleryButton() {
  if (!appGalleryBtn) return;
  appGalleryBtn.textContent = state.galleryMode ? "Gallery On" : "Gallery Off";
  appGalleryBtn.classList.toggle("active", state.galleryMode);
  appGalleryBtn.title = state.galleryMode
    ? `Gallery is on · ${state.variantPickerMode === "overlay" ? "Overlay picker" : "Below gallery"}`
    : "Turn on Gallery";
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function uniqueSegmentId(base = "generated") {
  generationCount += 1;
  return `${base}-${generationCount}`;
}

function addGeneratedSegment(nextSegments, summary) {
  const incoming = nextSegments.generated || Object.values(nextSegments)[0];
  if (!incoming) throw new Error("No generated segment found in response.");

  const id = uniqueSegmentId("generated");
  const segment = clone(incoming);
  segment.id = id;
  segment.label = summary?.queryLabel || incoming.label || `Generated ${generationCount}`;
  segment.description = summary?.selectedRecord || incoming.description || "Generated result";

  SEGMENTS[id] = segment;
  state.activeSegment = id;
  state.hoveredIntention = null;
  state.selectedIntention = 1;
  state.galleryMode = false;
  state.activeCards = {};
  state.variantGallerySizes = {};
  state.variantOverlay = null;
  state.variantPickerMode = shellMode.value;

  renderSegmentTabs();
  renderIntentionSidebar();
  renderContent();
  syncGalleryButton();
  document.querySelector(".page-title").textContent = `${segment.label} — Magazine Layout Explorer`;
  document.querySelector(".page-subtitle").textContent = segment.description;
}

async function loadFile(file) {
  const content = await file.text();
  currentFile = { name: file.name, content };
  fileInfo.textContent = shortName(file.name);
  fileInfo.title = `${file.name} · ${content.length.toLocaleString()} chars`;
  generateBtn.disabled = false;
  setStatus("Ready");
}

fileInput.addEventListener("change", async () => {
  if (fileInput.files?.[0]) await loadFile(fileInput.files[0]);
});

dropZone.addEventListener("dragover", event => {
  event.preventDefault();
  dropZone.classList.add("dragover");
});

dropZone.addEventListener("dragleave", () => {
  dropZone.classList.remove("dragover");
});

dropZone.addEventListener("drop", async event => {
  event.preventDefault();
  dropZone.classList.remove("dragover");
  const file = event.dataTransfer.files?.[0];
  if (file) await loadFile(file);
});

loadExampleBtn.addEventListener("click", async () => {
  setStatus("Loading example");
  const res = await fetch("/api/example");
  const data = await res.json();
  if (!data.ok) {
    setStatus(`Example failed: ${data.error?.message || "unknown"}`);
    return;
  }
  currentFile = { name: data.fileName, content: data.content };
  fileInfo.textContent = shortName(data.fileName);
  fileInfo.title = `${data.fileName} · ${data.content.length.toLocaleString()} chars`;
  generateBtn.disabled = false;
  setStatus("Ready");
});

appGalleryBtn.addEventListener("click", () => {
  state.variantPickerMode = shellMode.value;
  if (typeof window.toggleGalleryMode === "function") {
    window.toggleGalleryMode();
  } else {
    state.galleryMode = !state.galleryMode;
    renderIntentionSidebar();
    renderContent();
  }
  syncGalleryButton();
});

shellMode.addEventListener("change", () => {
  state.variantPickerMode = shellMode.value;
  state.variantOverlay = null;
  if (state.galleryMode) {
    renderContent();
  }
  syncGalleryButton();
});

if (typeof window.toggleGalleryMode === "function") {
  const originalToggleGalleryMode = window.toggleGalleryMode;
  window.toggleGalleryMode = function wrappedToggleGalleryMode() {
    state.variantPickerMode = shellMode.value;
    originalToggleGalleryMode();
    syncGalleryButton();
  };
}

if (typeof window.selectSegment === "function") {
  const originalSelectSegment = window.selectSegment;
  window.selectSegment = function wrappedSelectSegment(segmentId) {
    originalSelectSegment(segmentId);
    syncGalleryButton();
  };
}

syncGalleryButton();

generateBtn.addEventListener("click", async () => {
  if (!currentFile) return;
  generateBtn.disabled = true;
  downloadBtn.disabled = true;
  generatedHtml = "";
  setStatus("Generating…");

  try {
    const res = await fetch("/api/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        fileName: currentFile.name,
        content: currentFile.content,
        shellMode: shellMode.value
      })
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error?.message || "Generation failed");
    if (!data.segments) throw new Error("Generation response did not include SEGMENTS.");

    generatedHtml = data.html || "";
    state.variantPickerMode = shellMode.value;
    addGeneratedSegment(data.segments, data.summary);
    downloadBtn.disabled = !generatedHtml;
    setStatus(`Added tab · ${data.summary?.variantCount ?? "?"} variants`);
  } catch (error) {
    setStatus(`Failed: ${error.message}`);
  } finally {
    generateBtn.disabled = false;
  }
});

downloadBtn.addEventListener("click", () => {
  if (!generatedHtml) return;
  const blob = new Blob([generatedHtml], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "magazine-output.html";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
});
