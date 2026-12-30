#!/usr/bin/env node
import { createInterface } from "node:readline";
import { readFile, readdir, realpath } from "node:fs/promises";
import path from "node:path";
import core from "./data-core.js";
import {obj} from "./mesh.mjs";
import {run} from "./run.mjs";

const root = await realpath(process.env.MONARCH_WORKSPACE || process.cwd());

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
  const content = await readText(file);
  const document = JSON.parse(content);
  return { file, hash: core.sha256(content), topLevelKeys: Object.keys(document), document };
}
async function listWorkspace() {
  return { root, files: await workspaceFiles() };
}
async function summarizeDataset({ file, recordsPath }) {
  const content=await readText(file);
  const data=core.buildDataset([{fileName:file,content}],recordsPath);
  if (!data.records.length && (data.errors.length || data.projects?.length)) throw Error(data.errors[0]?.message || "Expected data");
  const fields=Object.fromEntries(data.fields.map(field=>[field.name,field]));
  return {file,recordCount:data.records.length,fields,sourceHash:core.sha256(content)};
}

const tools = [
  {name:"monarch_mesh_obj",description:"Return an indexed Wavefront OBJ for an observed mesh ID and tick.",inputSchema:{type:"object",properties:{file:{type:"string"},mesh:{type:"string"},tick:{type:"integer",minimum:1}},required:["file","mesh"],additionalProperties:false}},
  { name:"monarch_run", description:"Run a prepared workspace .monarch or .nexus sequence and return its observation dataset.", inputSchema:{type:"object",properties:{file:{type:"string"}},required:["file"],additionalProperties:false}},
  { name: "monarch_workspace_list", description: "List files in the configured Monarch workspace.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "monarch_project_inspect", description: "Read and inspect a JSON .monarch or .nexus project file. Does not execute project content.", inputSchema: { type: "object", properties: { file: { type: "string" } }, required: ["file"], additionalProperties: false } },
  { name: "monarch_dataset_summarize", description: "Summarize a JSON, CSV or NDJSON observation dataset and return typed field counts and numeric ranges.", inputSchema: { type: "object", properties: { file: { type: "string" }, recordsPath: { type: "string" } }, required: ["file"], additionalProperties: false } }
];

async function callTool(name, args) {
  if (name === "monarch_run" || name === "monarch_mesh_obj") {
    const data=await run({fileName:path.basename(args.file),content:await readText(args.file)});
    if (name==="monarch_run") return data;
    const mesh=data.meshes?.find(m=>m.id===args.mesh && m.tick===(args.tick??1));
    if (!mesh) throw Error("No matching mesh and tick");
    return {fileName:mesh.id+"-"+mesh.tick+".obj",content:obj(mesh)};
  }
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
      send({ jsonrpc: "2.0", id: request.id, result: { content: [{ type: "text", text: JSON.stringify(result) }] } });
    } else if (request.id !== undefined) {
      send({ jsonrpc: "2.0", id: request.id, error: { code: -32601, message: "Method not found" } });
    }
  } catch (error) {
    send({ jsonrpc: "2.0", id: request?.id ?? null, error: { code: -32000, message: error.message } });
  }
});
