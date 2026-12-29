import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {run} from "../run.mjs";
import core from "../data-core.js";

const fileName = "watermill.monarch";
const file = "examples/" + fileName;
const content = readFileSync(file,"utf8");
function variant(change) {
  const doc = JSON.parse(content);
  change(doc);
  return run({fileName,content:JSON.stringify(doc)});
}
test("MCP factory, independent replay, typed export and flow control",async ()=>{
  const request = {jsonrpc:"2.0",id:1,method:"tools/call",params:{name:"monarch_run",arguments:{file}}};
  const result = spawnSync(process.execPath,["mcp-server.mjs"],{input:JSON.stringify(request)+"\n",encoding:"utf8"});
  assert.equal(result.status,0,result.stderr);
  const reply=JSON.parse(result.stdout);
  assert.ok(reply.result,reply.error?.message);
  const data=JSON.parse(reply.result.content[0].text);
  assert.deepEqual(data,await run({fileName,content}));
  assert.equal(data.records.length,180);
  const imported=core.buildDataset([{fileName:"export.json",content:JSON.stringify(data)}]);
  assert.deepEqual(imported.fields,data.fields);
  const twice = await variant(d=>d.defaults.flow*=2);
  const other = await variant(d=>d.run.seed++);
  assert.notEqual(data.reproducibility.observationsHash,other.reproducibility.observationsHash);
  const rows=data.records.map(r=>r.values);
  for(let i=0;i<60;i++){
    const [q,w,p]=rows.slice(i*3,i*3+3);
    assert.equal(q.tick,i+1);
    assert.ok(q.value>=11.4 && q.value<=12.6);
    assert.equal(w.value,q.value*2*9.81);
    assert.equal(p.value,w.value*0.75);
    assert.equal(p.unit,"kW");
    assert.equal(twice.records[i*3+2].values.value,2*p.value);
  }
});
test("agent-defined tick bindings work without watermill fields",async ()=>{
  const doc={id:"counter",version:"1",inputs:{tick:"number"},run:{ticks:3,seed:0},
    steps:[{id:"square",use:"multiply",version:"1",bind:{a:"input.tick",b:"input.tick"}}],
    outputs:{count:"square.value"},observe:{count:{entity:"grid",unit:"cells"}}};
  const data=await run({fileName:"grid.nexus",content:JSON.stringify(doc)});
  assert.deepEqual(data.records.map(r=>r.values.value),[1,4,9]);
});
test("reject arbitrary code, invalid references, units, seeds and excessive work",async ()=>{
  for (const change of [d=>d.steps[0].execute="code",d=>d.steps[0].use="shell",
    d=>d.steps[1].bind.a="missing.value",d=>delete d.observe.flow.unit,d=>d.run.seed=null,d=>d.run.ticks=1001])
    await assert.rejects(variant(change));
});

const primeFile={fileName:"prime_number_gen.monarch",content:readFileSync("examples/prime_number_gen.monarch","utf8")};
test("100 batches match an independent sieve, MCP, export and replay",async ()=>{
  const data=await run(primeFile);
  const composite=new Set(), expected=[];
  for (let n=2;n<=10000;n++) {
    if (composite.has(n)) continue;
    expected.push([Math.ceil(n/100),n]);
    for(let j=n*n;j<=10000;j+=n) composite.add(j);
  }
  assert.equal(expected.length,1229);
  assert.deepEqual(data.records.map(({values:v})=>[v.tick,v.value]),expected);
  assert.equal(new Set(data.records.map(r=>r.values.tick)).size,100);
  assert.equal(new Set(data.records.map(r=>r.recordId)).size,1229);
  assert.deepEqual(await run(primeFile),data);
  assert.deepEqual(core.buildDataset([{fileName:"saved.json",content:JSON.stringify(data)}]),data);
  const input=JSON.stringify({id:1,method:"tools/call",params:{name:"monarch_run",arguments:{file:"examples/"+primeFile.fileName}}});
  const reply=spawnSync(process.execPath,["mcp-server.mjs"],{input:input+"\n",encoding:"utf8"});
  assert.deepEqual(JSON.parse(JSON.parse(reply.stdout).result.content[0].text),data);
});
test("range works alone and a filtered batch may be empty",async ()=>{
  const doc=JSON.parse(primeFile.content);
  const execute=()=>run({...primeFile,content:JSON.stringify(doc)});
  doc.run.ticks=2;
  doc.defaults={start:8,batchSize:2};
  assert.deepEqual((await execute()).records.map(r=>r.values.value),[11]);
  doc.steps.pop();
  doc.outputs.prime="candidates.value";
  assert.deepEqual((await execute()).records.map(r=>r.values.value),[8,9,10,11]);
  doc.defaults.batchSize=0;
  await assert.rejects(execute,/batch size/);
});
