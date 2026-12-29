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

function parseInput(file) {
  const ext = file.fileName.toLowerCase().split(".").pop();
  if (ext === "csv") return { kind: "observations", records: parseCsv(file.content) };
  if (ext === "ndjson") return { kind: "observations", records: file.content.split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line)) };
  const parsed = JSON.parse(file.content);
  if (ext === "monarch" || ext === "nexus") return { kind: "project", document: parsed };
  if (Array.isArray(parsed)) return { kind: "observations", records: parsed };
  if (parsed.schema === "monarch.observation-dataset/1") return { kind: "observations", records: parsed.records.map(r => r.values) };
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

function buildDataset(files) {
  const datasets = [];
  const projects = [], sources = [];
  const errors = [];
  for (const file of files) {
    try {
      const parsed = parseInput(file);
      const sourceId = sha256(file.fileName + "\n" + file.content).slice(0, 16);
      const source = { sourceId, fileName: file.fileName, contentHash: sha256(file.content), byteLength: new TextEncoder().encode(file.content).length };
      sources.push(source);
      if (parsed.kind === "project") projects.push({ source, document: parsed.document });
      else if (parsed.kind === "observations") datasets.push(...flattenRecords(parsed.records, source));
      else errors.push({ fileName: file.fileName, message: "JSON document is not a recognized observation collection." });
    } catch (error) {
      errors.push({ fileName: file.fileName, message: error.message });
    }
  }
  return {
    projects, sources,
    records: datasets,
    fields: summarize(datasets),
    errors
  };
}

module.exports = { sha256, parseCsv, parseInput, flattenRecords, summarize, buildDataset };
