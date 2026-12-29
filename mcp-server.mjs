#!/usr/bin/env node
import { createInterface } from "node:readline";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";

const root = process.env.MONARCH_WORKSPACE || process.cwd();
const hash = value => createHash("sha256").update(value).digest("hex");
const send = message => process.stdout.write(JSON.stringify(message) + "\n");

async function workspaceFiles() {
  try { return (await readdir(root, { withFileTypes: true })).filter(entry => entry.isFile()).map(entry => entry.name); }
  catch { return []; }
}
async function readJson(file) {
  const full = path.resolve(root, file);
  if (!full.startsWith(path.resolve(root) + path.sep)) throw new Error("Path outside workspace");
  return JSON.parse(await readFile(full, "utf8"));
}
async function inspectProject({ file }) {
  const document = await readJson(file);
  return { file, hash: hash(JSON.stringify(document)), topLevelKeys: Object.keys(document), document };
}
async function listWorkspace() {
  return { root, files: await workspaceFiles() };
}
async function summarizeDataset({ file, recordsPath }) {
  const data = await readJson(file);
  const records = recordsPath ? recordsPath.split(".").reduce((value, key) => value?.[key], data) : Array.isArray(data) ? data : data.records || data.observations;
  if (!Array.isArray(records)) throw new Error("No observation array found");
  const fields = {};
  for (const record of records) for (const [key, value] of Object.entries(record || {})) {
    const field = fields[key] ||= { count: 0, numericCount: 0, min: null, max: null, sum: 0 };
    field.count++;
    if (typeof value === "number" && Number.isFinite(value)) {
      field.numericCount++; field.sum += value;
      field.min = field.min === null ? value : Math.min(field.min, value);
      field.max = field.max === null ? value : Math.max(field.max, value);
    }
  }
  for (const field of Object.values(fields)) field.mean = field.numericCount ? field.sum / field.numericCount : null;
  return { file, recordCount: records.length, fields, sourceHash: hash(JSON.stringify(data)) };
}

const tools = [
  { name: "monarch_workspace_list", description: "List files in the configured Monarch workspace.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "monarch_project_inspect", description: "Read and inspect a JSON .monarch or .nexus project file. Does not execute project content.", inputSchema: { type: "object", properties: { file: { type: "string" } }, required: ["file"], additionalProperties: false } },
  { name: "monarch_dataset_summarize", description: "Summarize a JSON observation dataset and return typed field counts and numeric ranges.", inputSchema: { type: "object", properties: { file: { type: "string" }, recordsPath: { type: "string" } }, required: ["file"], additionalProperties: false } }
];

async function callTool(name, args) {
  if (name === "monarch_workspace_list") return listWorkspace();
  if (name === "monarch_project_inspect") return inspectProject(args);
  if (name === "monarch_dataset_summarize") return summarizeDataset(args);
  throw new Error("Unknown tool: " + name);
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", async line => {
  let request;
  try {
    request = JSON.parse(line);
    if (request.method === "initialize") {
      send({ jsonrpc: "2.0", id: request.id, result: { protocolVersion: "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "monarch-simulation-studio", version: "1.0.0" } } });
    } else if (request.method === "notifications/initialized") {
      // Notification: intentionally no response.
    } else if (request.method === "tools/list") {
      send({ jsonrpc: "2.0", id: request.id, result: { tools } });
    } else if (request.method === "tools/call") {
      const result = await callTool(request.params.name, request.params.arguments || {});
      send({ jsonrpc: "2.0", id: request.id, result: { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] } });
    } else if (request.id !== undefined) {
      send({ jsonrpc: "2.0", id: request.id, error: { code: -32601, message: "Method not found" } });
    }
  } catch (error) {
    send({ jsonrpc: "2.0", id: request?.id ?? null, error: { code: -32000, message: error.message } });
  }
});
