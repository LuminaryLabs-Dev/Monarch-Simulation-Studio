import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {run} from "../run.mjs";
import {obj} from "../mesh.mjs";
import core from "../data-core.js";

const fileName="procedural_buildings.monarch", file="examples/"+fileName;
const content=readFileSync(file,"utf8");
async function variant(change) {
  const doc=JSON.parse(content);
  change(doc);
  return run({fileName,content:JSON.stringify(doc)});
}

test("nine factories, grounded indexed parts, oriented edges and OBJ round trip",async ()=>{
  const data=await run({fileName,content});
  assert.equal(new Set(data.meshes.map(m=>m.id)).size,9);
  assert.equal(data.records.length,45);
  for (const mesh of data.meshes) {
    const {positions,indices,groups,bounds}=mesh;
    assert.equal(bounds.min[1],0);
    assert.ok(bounds.size.every(n=>n>0));
    assert.equal(groups.reduce((n,g)=>n+g.count,0),indices.length);
    const edges=new Set();
    for(let i=0;i<indices.length;i+=3) for(let j=0;j<3;j++) {
      const a=indices[i+j],b=indices[i+(j+1)%3];
      assert.ok(a>=0 && a*3<positions.length && a!==b && !edges.has(a+":"+b));
      if (!edges.delete(b+":"+a)) edges.add(a+":"+b);
    }
    assert.equal(edges.size,0);
    const lines=obj(mesh).split("\n");
    assert.deepEqual(lines.filter(l=>l.startsWith("v ")).flatMap(l=>l.split(" ").slice(1,4).map(Number)),positions);
    assert.deepEqual(lines.filter(l=>l.startsWith("f ")).flatMap(l=>l.split(" ").slice(1).map(n=>n-1)),indices);
  }
  assert.deepEqual(core.buildDataset([{fileName:"run.json",content:JSON.stringify(data)}]),data);
  const input=JSON.stringify({id:1,method:"tools/call",params:{name:"monarch_mesh_obj",arguments:{file,mesh:"skybridge"}}});
  const reply=spawnSync(process.execPath,["mcp-server.mjs"],{input:input+"\n",encoding:"utf8",maxBuffer:8e6});
  assert.equal(JSON.parse(JSON.parse(reply.stdout).result.content[0].text).content,obj(data.meshes.at(-1)));
});

test("stable replay, seeded variants, independent reuse and bounds",async ()=>{
  const data=await run({fileName,content});
  assert.deepEqual((await run({fileName,content})).meshes,data.meshes);
  const changed=await variant(d=>d.run.seed++);
  assert.notEqual(changed.reproducibility.meshHash,data.reproducibility.meshHash);
  const pair=await variant(d=>{
    d.steps=d.steps.slice(0,1);
    d.outputs={pavilion:d.outputs.pavilion};
    d.observe={pavilion:d.observe.pavilion};
    d.run.ticks=2;
    d.defaults.scale=2;
  });
  assert.equal(pair.meshes.length,2);
  assert.equal(pair.meshes[0].bounds.size[0],data.meshes[0].bounds.size[0]*2);
  assert.notDeepEqual(pair.meshes[0].positions,pair.meshes[1].positions);
  for (const edit of [d=>d.run.ticks=5,d=>d.defaults.scale=0,d=>d.steps[0].config.bays=999,
    d=>d.defaults.detail=-1,d=>d.outputs.cabin="input.seed"]) await assert.rejects(variant(edit));
});

test("each building responds to the seed independently of paint",async ()=>{
  const first=await run({fileName,content}), second=await variant(d=>d.run.seed++);
  for(const [i,m] of first.meshes.entries()) {
    assert.notDeepEqual(m.positions,second.meshes[i].positions,m.id);
  }
});
