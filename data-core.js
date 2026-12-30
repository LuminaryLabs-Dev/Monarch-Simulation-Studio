const { sha256: digest } = require("@noble/hashes/sha256");
const { bytesToHex } = require("@noble/hashes/utils");
const sha256 = value => bytesToHex(digest(value));

function parseCsv(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(line => line.length);
  if (!lines.length) return [];
  const parseLine = line => {
    const cells = []; let cell = ""; let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"' && quoted && line[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = !quoted;
      else if (ch === "," && !quoted) { cells.push(cell); cell = ""; }
      else cell += ch;
    }
    cells.push(cell);
    return cells;
  };
  const headers = parseLine(lines[0]).map((v, i) => v.trim() || `column_${i + 1}`);
  return lines.slice(1).map((line, index) => {
    const cells = parseLine(line);
    return Object.fromEntries(headers.map((header, i) => [header, coerce(cells[i] ?? "")]));
  }).filter(row => Object.values(row).some(value => value !== ""));
}

function coerce(value) {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (trimmed === "") return "";
  if (/^(true|false)$/i.test(trimmed)) return trimmed.toLowerCase() === "true";
  if (/^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(trimmed)) return Number(trimmed);
  return trimmed;
}

function parseInput(file, recordsPath) {
  const ext = file.fileName.toLowerCase().split(".").pop();
  if (ext === "csv") return { kind: "observations", records: parseCsv(file.content) };
  if (ext === "ndjson") return { kind: "observations", records: file.content.split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line)) };
  const parsed = JSON.parse(file.content);
  if (ext === "monarch" || ext === "nexus") return { kind: "project", document: parsed };
  if (recordsPath) {
    const records = recordsPath.split(".").reduce((obj,key)=>obj?.[key],parsed);
    if (!Array.isArray(records)) throw Error("Missing observation array");
    return {kind:"observations",records:parsed.schema===schema ? records.map(r=>r.values) : records};
  }
  if (Array.isArray(parsed)) return { kind: "observations", records: parsed };
  if (parsed.schema === schema) return {kind:"observations",records:parsed.records.map(r=>r.values), saved:parsed};
  if (Array.isArray(parsed.records)) return { kind: "observations", records: parsed.records };
  if (Array.isArray(parsed.observations)) return { kind: "observations", records: parsed.observations };
  return { kind: "document", document: parsed };
}

function flattenRecords(records, source) {
  return records.map((record, index) => ({
    recordId: String(record?.id ?? record?.recordId ?? `${source.sourceId}:${index + 1}`),
    sourceId: source.sourceId,
    sourceName: source.fileName,
    sourceIndex: index,
    values: record && typeof record === "object" ? record : { value: record },
    contentHash: sha256(JSON.stringify(record))
  }));
}

function summarize(records) {
  const fields = new Map();
  for (const item of records) {
    for (const [key, value] of Object.entries(item.values)) {
      const entry = fields.get(key) || { name: key, count: 0, numericCount: 0, min: null, max: null, sum: 0, samples: [] };
      entry.count++;
      if (typeof value === "number" && Number.isFinite(value)) {
        entry.numericCount++; entry.sum += value;
        entry.min = entry.min === null ? value : Math.min(entry.min, value);
        entry.max = entry.max === null ? value : Math.max(entry.max, value);
      }
      if (entry.samples.length < 3 && value !== undefined) entry.samples.push(value);
      fields.set(key, entry);
    }
  }
  // A range across unrelated units is meaningless.
  const series = new Set(records.map(({values:v}) => JSON.stringify([v.entity,v.metric ?? v.measurement,v.unit])));
  if (series.size > 1 && fields.has("value")) {
    Object.assign(fields.get("value"), { min:null, max:null, sum:null });
  }
  return [...fields.values()].map(field => ({
    ...field,
    mean: field.numericCount && field.sum !== null ? field.sum / field.numericCount : null
  }));
}

const schema = "monarch.observation-dataset/1";
function sourceOf({fileName,content}) {
  return {sourceId:sha256(fileName+"\n"+content).slice(0,16),fileName,
    contentHash:sha256(content),byteLength:new TextEncoder().encode(content).length};
}
function dataset(records,sources,errors=[],extra={}) {
  return {schema,records,sources,fields:summarize(records),errors,...extra};
}
function buildDataset(files,recordsPath) {
  const records=[], sources=[], errors=[], projects=[];
  for (const file of files) {
    try {
      const {kind,document,records:rows,saved}=parseInput(file,recordsPath);
      if (saved && files.length===1) {
        if (!Array.isArray(saved.sources) || !saved.records.every(r=>r.values && typeof r.values==="object" && typeof r.contentHash==="string"))
          throw Error("Invalid observation records");
        return dataset(saved.records,saved.sources,saved.errors,{project:saved.project,reproducibility:saved.reproducibility,...(saved.meshes?{meshes:saved.meshes}:{})});
      }
      const source=sourceOf(file);
      sources.push(source);
      if (kind==="project") projects.push({document,source});
      else if (rows) for (const row of flattenRecords(rows,source)) records.push(row);
      else throw Error("Expected an observation collection");
    } catch (error) {
      errors.push({fileName:file.fileName,message:error.message});
    }
  }
  return dataset(records,sources,errors,{projects});
}

module.exports = {sha256,parseCsv,parseInput,flattenRecords,summarize,sourceOf,dataset,buildDataset};
