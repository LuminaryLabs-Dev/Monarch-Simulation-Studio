const state = { project: null, records: [], fields: [], errors: [], sources: [], active: "overview" };
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const host = window.monarchHost;
const demo = [
  { tick: 0, entity: "waterwheel", metric: "flow_rate", value: 12.4, unit: "m3/s" },
  { tick: 1, entity: "waterwheel", metric: "flow_rate", value: 12.1, unit: "m3/s" },
  { tick: 2, entity: "waterwheel", metric: "flow_rate", value: 11.8, unit: "m3/s" },
  { tick: 0, entity: "generator", metric: "power", value: 84, unit: "kW" },
  { tick: 1, entity: "generator", metric: "power", value: 81, unit: "kW" },
  { tick: 2, entity: "generator", metric: "power", value: 78, unit: "kW" },
  { tick: 0, entity: "mill", metric: "production", value: 42, unit: "units/hour" },
  { tick: 1, entity: "mill", metric: "production", value: 40, unit: "units/hour" },
  { tick: 2, entity: "mill", metric: "production", value: 38, unit: "units/hour" }
];

function setStatus(text, tone = "neutral") { $("#status").textContent = text; $("#status").dataset.tone = tone; }
function render() {
  $("#project-name").textContent = state.project?.name || state.project?.id || "No project loaded";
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
    const key = [metric, v.entity || "all entities", v.unit || "unspecified unit"].join("|");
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
      const x=pad+(points.length<2?0:i/(points.length-1))*(width-pad*2);
      const y=height-pad-((p.y-min)/span)*(height-pad*2);
      return x.toFixed(1)+","+y.toFixed(1);
    }).join(" ");
    const [metric,entity,unit]=key.split("|");
    return `<div class="chart-card"><div class="chart-title"><b>${esc(metric)}</b><span>${esc(entity)} · ${esc(unit)}</span></div><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(metric)} over simulation ticks"><line x1="${pad}" y1="${height-pad}" x2="${width-pad}" y2="${height-pad}" stroke="#304257"/><line x1="${pad}" y1="${pad}" x2="${pad}" y2="${height-pad}" stroke="#304257"/><polyline points="${coords}" fill="none" stroke="#70c7b1" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><text x="${pad}" y="14" fill="#8b9bb0" font-size="10">${max.toFixed(2)}</text><text x="${pad}" y="${height-5}" fill="#8b9bb0" font-size="10">${min.toFixed(2)}</text></svg><small>Horizontal axis: simulation tick when supplied; otherwise observation order.</small></div>`;
  }).join("");
}

function renderOverview() {
  const metrics = state.fields.filter(field => field.numericCount);
  $("#overview").innerHTML = `
    <div class="section-head"><div><p class="eyebrow">WORKSPACE</p><h1>Simulation data overview</h1><p class="muted">A structured view of what your simulations produced.</p></div><button id="import-overview" class="primary">Import data</button></div>
    <div class="metric-grid">
      <article class="metric"><span>Observation records</span><strong>${state.records.length.toLocaleString()}</strong></article>
      <article class="metric"><span>Recognized fields</span><strong>${state.fields.length}</strong></article>
      <article class="metric"><span>Source files</span><strong>${state.sources.length}</strong></article>
      <article class="metric"><span>Import issues</span><strong>${state.errors.length}</strong></article>
    </div>
    <div class="panel"><div class="panel-head"><div><h2>Measurement series</h2><p class="muted">Grouped by metric, entity and unit to avoid combining unlike measurements.</p></div></div><div class="chart-grid">${renderSeriesCharts()}</div></div><div class="panel"><div class="panel-head"><div><h2>Numeric measurements</h2><p class="muted">Summary statistics derived from imported records.</p></div></div>
    ${metrics.length ? metrics.map(field => `<div class="field-row"><div><strong>${esc(field.name)}</strong><small>${field.numericCount} numeric values</small></div><div class="field-stats"><span>min <b>${field.min}</b></span><span>mean <b>${field.mean.toFixed(3)}</b></span><span>max <b>${field.max}</b></span></div></div>`).join("") : '<div class="empty">Import simulation observations to populate measurements.</div>'}</div>
    <div class="panel"><div class="panel-head"><div><h2>Getting started</h2><p class="muted">Load a project definition and its simulation outputs.</p></div></div><div class="steps"><span>01 <b>Open a .monarch project</b></span><span>02 <b>Import JSON, CSV or NDJSON outputs</b></span><span>03 <b>Inspect normalized records and provenance</b></span><span>04 <b>Export a clean dataset</b></span></div></div>`;
  $("#import-overview").onclick = importData;
}
function renderData() {
  const rows = state.records.slice(0, 250);
  $("#data-view").innerHTML = `<div class="section-head"><div><p class="eyebrow">OBSERVATIONS</p><h1>Structured data</h1><p class="muted">Showing up to 250 of ${state.records.length.toLocaleString()} records.</p></div><button id="export-data" class="primary">Export dataset</button></div>
  <div class="table-wrap"><table><thead><tr><th>Record</th><th>Source</th><th>Fields</th><th>Content hash</th></tr></thead><tbody>${rows.map(row => `<tr><td>${esc(row.recordId)}</td><td>${esc(row.sourceName)}</td><td><code>${esc(Object.keys(row.values).join(", "))}</code></td><td><code>${esc(row.contentHash.slice(0, 16))}…</code></td></tr>`).join("")}</tbody></table>${rows.length ? "" : '<div class="empty">No observations imported yet.</div>'}</div>`;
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
async function openProject() {
  if (!host) return setStatus("Desktop host unavailable. Launch with npm start.", "warning");
  try {
    const file = await host.openProject();
    if (!file) return;
    const document = JSON.parse(file.content);
    state.project = { ...file, document, sourceHash: await hash(file.content), name: document.name || document.title || document.id };
    setStatus("Project loaded", "success"); render(); activate("project");
  } catch (error) { setStatus(error.message, "error"); }
}
async function importData() {
  if (!host) return setStatus("Desktop host unavailable. Launch with npm start.", "warning");
  const files = await host.openData();
  if (!files?.length) return;
  const parsed = [];
  for (const file of files) {
    try {
      const ext = file.fileName.toLowerCase().split(".").pop();
      let records;
      if (ext === "csv") records = parseCsv(file.content);
      else if (ext === "ndjson") records = file.content.split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
      else {
        const json = JSON.parse(file.content);
        records = Array.isArray(json) ? json : json.records || json.observations;
        if (!Array.isArray(records)) throw new Error("Expected an array, records[], or observations[]");
      }
      const sourceId = await hash(file.fileName + "\n" + file.content);
      parsed.push({ file, records, sourceId, hash: await hash(file.content) });
    } catch (error) { state.errors.push({ fileName: file.fileName, message: error.message }); }
  }
  for (const item of parsed) {
    state.sources.push({ sourceId: item.sourceId, fileName: item.file.fileName, contentHash: item.hash, byteLength: new TextEncoder().encode(item.file.content).length });
    for (const [index, values] of item.records.entries()) {
      const row = values && typeof values === "object" ? values : { value: values };
      state.records.push({
        recordId: String(row.id ?? row.recordId ?? `${item.sourceId}:${index + 1}`),
        sourceId: item.sourceId, sourceName: item.file.fileName, sourceIndex: index,
        values: row, contentHash: await hash(JSON.stringify(row))
      });
    }
  }
  state.fields = summarize(state.records);
  setStatus(`Imported ${parsed.reduce((sum, item) => sum + item.records.length, 0)} records`, "success");
  render(); activate("overview");
}
function awaitHash(value) {
  return simpleHash(JSON.stringify(value));
}
function simpleHash(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 16777619); }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
async function hash(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}
function parseCsv(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
  if (!lines.length) return [];
  const parseLine = line => { const out=[]; let cell="", quoted=false; for(let i=0;i<line.length;i++){const c=line[i]; if(c==='"'&&quoted&&line[i+1]==='"'){cell+='"';i++;} else if(c==='"') quoted=!quoted; else if(c===","&&!quoted){out.push(cell);cell="";} else cell+=c;} out.push(cell); return out; };
  const headers=parseLine(lines[0]).map((v,i)=>v.trim()||`column_${i+1}`);
  return lines.slice(1).map(line=>Object.fromEntries(headers.map((h,i)=>[h,coerce(parseLine(line)[i]??"")])));
}
function coerce(v) { const s=String(v).trim(); if(s==="")return ""; if(/^(true|false)$/i.test(s))return s.toLowerCase()==="true"; if(/^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s))return Number(s); return s; }
function summarize(records) {
  const map=new Map();
  records.forEach(record=>Object.entries(record.values||{}).forEach(([name,value])=>{const f=map.get(name)||{name,count:0,numericCount:0,min:null,max:null,sum:0,samples:[]};f.count++;if(typeof value==="number"&&Number.isFinite(value)){f.numericCount++;f.sum+=value;f.min=f.min===null?value:Math.min(f.min,value);f.max=f.max===null?value:Math.max(f.max,value);}if(f.samples.length<3)f.samples.push(value);map.set(name,f);}));
  return [...map.values()].map(f=>({...f,mean:f.numericCount?f.sum/f.numericCount:null}));
}
async function exportDataset() {
  const capturedAt = new Date().toISOString();
  const payload = { schema: "monarch.observation-dataset/1", project: state.project ? { name: state.project.name, fileName: state.project.fileName, sourceHash: state.project.sourceHash, document: state.project.document } : null, reproducibility: { schema: "monarch.reproducibility/1", capturedAt, projectSourceHash: state.project?.sourceHash || null, inputSourceHashes: state.sources.map(source => ({ fileName: source.fileName, sha256: source.contentHash })), note: "Seed, solver and execution settings are preserved from the project document when present; this exporter does not infer missing execution settings." }, generatedAt: capturedAt, sources: state.sources, fields: state.fields, records: state.records };
  const path = await host.saveExport({ fileName: "monarch-observations.json", content: JSON.stringify(payload, null, 2) });
  if (path) setStatus("Dataset exported", "success");
}
$("#nav").addEventListener("click", event => { const button = event.target.closest("[data-tab]"); if (button) activate(button.dataset.tab); });
$("#open-project").onclick = openProject;
$("#import-data").onclick = importData;
$("#export-top").onclick = exportDataset;
$("#demo").onclick = () => {
  state.records = demo.map((values, i) => ({ recordId: `demo:${i+1}`, sourceId: "demo-watermill-v1", sourceName: "watermill-observations.json", sourceIndex: i, values, contentHash: simpleHash(JSON.stringify(values)) }));
  state.sources = [{ sourceId: "demo-watermill-v1", fileName: "watermill-observations.json", contentHash: "illustrative-demo-data", byteLength: 0 }];
  state.fields = summarize(state.records); state.errors = [];
  setStatus("Loaded illustrative watermill dataset", "success"); render(); activate("overview");
};
render(); activate("overview");
