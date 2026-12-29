#!/usr/bin/env node
import { createInterface } from "node:readline";
import { readFile, readdir, realpath } from "node:fs/promises";
import path from "node:path";
import core from "./data-core.js";
import {run} from "./run.mjs";

const root = await realpath(process.env.MONARCH_WORKSPACE || process.cwd());
const hash = core.sha256;
const send = message => process.stdout.write(JSON.stringify(message) + "\n");

async function workspaceFiles() {
  try { return (await readdir(root, { withFileTypes: true })).filter(entry => entry.isFile()).map(entry => entry.name); }
  catch { return []; }
}
async function readText(file) {
  const full = await realpath(path.resolve(root, file));
  if (!full.startsWith(path.resolve(root) + path.sep)) throw new Error("Path outside workspace");
  return readFile(full, "utf8");
}
async function inspectProject({ file }) {
  const document = JSON.parse(await readText(file));
  return { file, hash: hash(JSON.stringify(document)), topLevelKeys: Object.keys(document), document };
}
async function listWorkspace() {
  return { root, files: await workspaceFiles() };
}
async function summarizeDataset({ file, recordsPath }) {
  const data = JSON.parse(await readText(file));
  const records = recordsPath ? recordsPath.split(".").reduce((value, key) => value?.[key], data) : Array.isArray(data) ? data : data.records || data.observations;
  if (!Array.isArray(records)) throw new Error("No observation array found");
  const rows = data.schema === "monarch.observation-dataset/1" ? records : records.map(values=>({values}));
  const fields = Object.fromEntries(core.summarize(rows).map(field=>[field.name,field]));
  return { file, recordCount: records.length, fields, sourceHash: hash(JSON.stringify(data)) };
}

const tools = [
  { name:"monarch_run", description:"Run a prepared workspace .monarch or .nexus sequence and return its observation dataset.", inputSchema:{type:"object",properties:{file:{type:"string"}},required:["file"],additionalProperties:false}},
  { name: "monarch_workspace_list", description: "List files in the configured Monarch workspace.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "monarch_project_inspect", description: "Read and inspect a JSON .monarch or .nexus project file. Does not execute project content.", inputSchema: { type: "object", properties: { file: { type: "string" } }, required: ["file"], additionalProperties: false } },
  { name: "monarch_dataset_summarize", description: "Summarize a JSON observation dataset and return typed field counts and numeric ranges.", inputSchema: { type: "object", properties: { file: { type: "string" }, recordsPath: { type: "string" } }, required: ["file"], additionalProperties: false } }
];

async function callTool(name, args) {
  if (name === "monarch_run") return run({fileName:path.basename(args.file),content:await readText(args.file)});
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
