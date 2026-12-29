import core from "./data-core.js";
import {run} from "./run.mjs";
import watermill from "./examples/watermill.monarch";

const state = { project: null, records: [], fields: [], errors: [], sources: [], active: "overview" };
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
let projectFile;
function pick(accept, multiple=false) {
  const input = document.createElement("input");
  Object.assign(input,{type:"file",accept,multiple});
  return new Promise((resolve,reject)=>{
    input.oncancel = () => resolve([]);
    input.onchange = () => Promise.all(Array.from(input.files, async f=>({fileName:f.name,content:await f.text()}))).then(resolve,reject);
    input.click();
  });
}
const host = window.monarchHost ?? {
  openProject:async ()=>(await pick(".monarch,.nexus,.json"))[0],
  openData:()=>pick(".json,.ndjson,.csv",true),
  saveExport({fileName,content}) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([content],{type:"application/json"}));
    link.download = fileName;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    return true;
  }
};

function setStatus(text, tone = "neutral") { $("#status").textContent = text; $("#status").dataset.tone = tone; }
function render() {
  $("#project-name").textContent = state.project?.name || state.project?.id || "No project loaded";
  $("#run").disabled = !projectFile;
  $("#run").textContent = state.reproducibility ? "Replay" : "Run project";
  renderOverview();
  renderData();
  renderSchema();
  renderProject();
  renderErrors();
}
function renderSeriesCharts() {
  const grouped = new Map();
  for (const record of state.records) {
    const v = record.values || {};
    const metric = v.metric || v.measurement || null;
    const value = typeof v.value === "number" ? v.value : null;
    if (!metric || value === null) continue;
    const key = JSON.stringify([metric, v.entity || "all entities", v.unit || "unspecified unit"]);
    const series = grouped.get(key) || [];
    series.push({ x: typeof v.tick === "number" ? v.tick : series.length, y: value });
    grouped.set(key, series);
  }
  const charts = [...grouped.entries()].slice(0, 6);
  if (!charts.length) return '<div class="empty">Import records with metric, value and optional tick/entity/unit fields to create semantically grouped charts.</div>';
  return charts.map(([key, points]) => {
    points.sort((a,b) => a.x-b.x);
    const width=620, height=150, pad=24;
    const min=Math.min(...points.map(p=>p.y)), max=Math.max(...points.map(p=>p.y));
    const span=max-min || 1;
    const coords=points.map((p,i)=> {
      const x=pad+((p.x-points[0].x)/(points.at(-1).x-points[0].x||1))*(width-pad*2);
      const y=height-pad-((p.y-min)/span)*(height-pad*2);
      return x.toFixed(1)+","+y.toFixed(1);
    }).join(" ");
    const [metric,entity,unit]=JSON.parse(key);
    return `<div class="chart-card"><div class="chart-title"><b>${esc(metric)}</b><span>${esc(entity)} · ${esc(unit)}</span></div><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(metric)} over simulation ticks"><line x1="${pad}" y1="${height-pad}" x2="${width-pad}" y2="${height-pad}" stroke="#304257"/><line x1="${pad}" y1="${pad}" x2="${pad}" y2="${height-pad}" stroke="#304257"/><polyline points="${coords}" fill="none" stroke="#70c7b1" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><text x="${pad}" y="14" fill="#8b9bb0" font-size="10">${max.toFixed(2)}</text><text x="${pad}" y="${height-5}" fill="#8b9bb0" font-size="10">${min.toFixed(2)}</text></svg><small>Tick or index ${points[0].x} to ${points.at(-1).x} · Last value ${points.at(-1).y.toFixed(3)} ${esc(unit)}</small></div>`;
  }).join("");
}

function renderOverview() {
  const metrics = state.fields.filter(field => field.mean != null);
  $("#overview").innerHTML = `
    <div class="section-head"><div><p class="eyebrow">WORKSPACE</p><h1>Simulation data overview</h1><p class="muted">${state.reproducibility ? "Seed " + state.reproducibility.seed + " · " + state.reproducibility.ticks + " ticks at 60 Hz" : "Run the watermill, open a prepared project or import observations."}</p></div><button id="import-overview" class="primary">Import data</button></div>
    <div class="metric-grid">
      <article class="metric"><span>Observation records</span><strong>${state.records.length.toLocaleString()}</strong></article>
      <article class="metric"><span>Recognized fields</span><strong>${state.fields.length}</strong></article>
      <article class="metric"><span>Source files</span><strong>${state.sources.length}</strong></article>
      <article class="metric"><span>Import issues</span><strong>${state.errors.length}</strong></article>
    </div>
    <div class="panel"><div class="panel-head"><div><h2>Measurement series</h2><p class="muted">Grouped by metric, entity and unit to avoid combining unlike measurements.</p></div></div><div class="chart-grid">${renderSeriesCharts()}</div></div><div class="panel"><div class="panel-head"><div><h2>Numeric measurements</h2><p class="muted">Summary statistics derived from imported records.</p></div></div>
    ${metrics.length ? metrics.map(field => `<div class="field-row"><div><strong>${esc(field.name)}</strong><small>${field.numericCount} numeric values</small></div><div class="field-stats"><span>min <b>${field.min}</b></span><span>mean <b>${field.mean.toFixed(3)}</b></span><span>max <b>${field.max}</b></span></div></div>`).join("") : '<div class="empty">Import simulation observations to populate measurements.</div>'}</div>
    <div class="panel"><div class="panel-head"><div><h2>Workflow</h2><p class="muted">Load a project definition and its simulation outputs.</p></div></div><div class="steps"><span>01 <b>Open a .monarch project</b></span><span>02 <b>Run a factory or import data</b></span><span>03 <b>Inspect normalized records and provenance</b></span><span>04 <b>Export a clean dataset</b></span></div></div>`;
  $("#import-overview").onclick = importData;
}
function renderData() {
  const rows = state.records.slice(0, 250);
  $("#data-view").innerHTML = `<div class="section-head"><div><p class="eyebrow">OBSERVATIONS</p><h1>Structured data</h1><p class="muted">Showing up to 250 of ${state.records.length.toLocaleString()} records.</p></div><button id="export-data" class="primary">Export dataset</button></div>
  <div class="table-wrap"><table><thead><tr><th>Record</th><th>Source</th><th>Values</th><th>Content hash</th></tr></thead><tbody>${rows.map(row => `<tr><td>${esc(row.recordId)}</td><td>${esc(row.sourceName)}</td><td><code>${esc(JSON.stringify(row.values))}</code></td><td><code>${esc(row.contentHash.slice(0, 16))}…</code></td></tr>`).join("")}</tbody></table>${rows.length ? "" : '<div class="empty">No observations imported yet.</div>'}</div>`;
  $("#export-data").onclick = exportDataset;
}
function renderSchema() {
  $("#schema-view").innerHTML = `<div class="section-head"><div><p class="eyebrow">CANONICAL FIELDS</p><h1>Field catalog</h1><p class="muted">Observed types and basic numeric summaries. Source values remain unchanged.</p></div></div>
  <div class="panel"><table><thead><tr><th>Field</th><th>Occurrences</th><th>Numeric</th><th>Min</th><th>Mean</th><th>Max</th><th>Samples</th></tr></thead><tbody>${state.fields.map(field => `<tr><td><b>${esc(field.name)}</b></td><td>${field.count}</td><td>${field.numericCount}</td><td>${field.min ?? "—"}</td><td>${field.mean === null ? "—" : field.mean.toFixed(3)}</td><td>${field.max ?? "—"}</td><td>${esc(field.samples.join(" · "))}</td></tr>`).join("")}</tbody></table>${state.fields.length ? "" : '<div class="empty">Field definitions will appear after importing observations.</div>'}</div>`;
}
function renderProject() {
  const project = state.project;
  $("#project-view").innerHTML = `<div class="section-head"><div><p class="eyebrow">AUTHORING SOURCE</p><h1>Monarch project</h1><p class="muted">Inspect the project definition without executing file content.</p></div><button id="open-project-view" class="primary">Open .monarch</button></div>
  ${project ? `<div class="panel"><div class="field-row"><div><strong>${esc(project.name || project.id || "Unnamed project")}</strong><small>${esc(project.fileName)}</small></div><span class="tag">Loaded</span></div><pre class="json-view">${esc(JSON.stringify(project.document, null, 2))}</pre></div>` : '<div class="empty large">No project loaded. Open a .monarch or .nexus file to inspect its authoring data.</div>'}`;
  $("#open-project-view").onclick = openProject;
}
function renderErrors() {
  $("#issues-view").innerHTML = `<div class="section-head"><div><p class="eyebrow">PROVENANCE & QUALITY</p><h1>Import issues</h1><p class="muted">Parsing errors and unrecognized input structures.</p></div></div>${state.errors.length ? state.errors.map(issue => `<div class="issue"><b>${esc(issue.fileName)}</b><p>${esc(issue.message)}</p></div>`).join("") : '<div class="empty">No import issues.</div>'}`;
}
function activate(tab) {
  state.active = tab;
  document.querySelectorAll("[data-tab]").forEach(button => button.classList.toggle("active", button.dataset.tab === tab));
  document.querySelectorAll(".view").forEach(view => view.hidden = view.id !== (tab === "overview" ? "overview" : tab + "-view"));
}
function show(data,file,message) {
  projectFile = file;
  Object.assign(state,{project:null,reproducibility:null},data);
  render();
  activate(data.errors.length?"issues":"overview");
  setStatus(message,data.errors.length?"warning":"success");
}
async function openProject() {
  const file = await host.openProject();
  if (!file) return;
  const document = JSON.parse(file.content);
  const project = {fileName:file.fileName,document,name:document.name||document.id,sourceHash:core.sha256(file.content)};
  show({...core.buildDataset([]),project},file,"Loaded project");
  activate("project");
}
async function execute(file) {
  const previous = file === projectFile && state.reproducibility;
  const data = await run(file);
  if (previous && previous.observationsHash !== data.reproducibility.observationsHash)
    throw Error("Replay mismatch. Original observations retained.");
  show(data,file,previous?"Replay matched every observation":"Factory run complete");
}
async function importData() {
  const files = await host.openData();
  if (!files.length) return;
  const data = core.buildDataset(files);
  if (files.length===1 && !data.errors.length && /\.json$/i.test(files[0].fileName)) {
    const saved = JSON.parse(files[0].content);
    if (saved.schema==="monarch.observation-dataset/1" && saved.reproducibility?.sourceText) {
      const file = {fileName:saved.project.fileName,content:saved.reproducibility.sourceText};
      const replay = await run(file);
      if (JSON.stringify(saved.records)!==JSON.stringify(replay.records) ||
          JSON.stringify(saved.reproducibility)!==JSON.stringify(replay.reproducibility))
        throw Error("Saved observations or run settings differ from replay");
      return show(replay,file,"Verified saved run by replay");
    }
  }
  show({...data,project:state.project},projectFile,"Imported observations");
}
async function exportDataset() {
  if (!state.records.length) throw Error("Run a project or import data first");
  const {project,records,sources,fields,reproducibility,errors} = state;
  const content = JSON.stringify({schema:"monarch.observation-dataset/1",project,records,sources,fields,reproducibility,errors},null,2);
  if (await host.saveExport({fileName:"monarch-export.json",content})) setStatus("Dataset exported","success");
}
for (const button of document.querySelectorAll("[data-tab]")) button.onclick=()=>activate(button.dataset.tab);
$("#demo").onclick=()=>execute({fileName:"watermill.monarch",content:watermill});
$("#run").onclick=()=>execute(projectFile);
$("#open-project").onclick=openProject;
$("#import-data").onclick=importData;
$("#export-top").onclick=exportDataset;
window.onunhandledrejection=e=>{e.preventDefault();setStatus(e.reason.message,"error")};
render();
