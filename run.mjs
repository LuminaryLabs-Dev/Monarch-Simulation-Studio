import {buildings} from "./buildings.mjs";
import {createEngine} from "nexusengine/engine";
import {parseNexusDocument} from "nexusengine/domains/runtime/sequence";
import core from "./data-core.js";
import pkg from "./package.json" with {type:"json"};

function isPrime(n) {
  if (!Number.isInteger(n) || Math.abs(n)>1e6) throw Error("Expected integers within ±1,000,000");
  for (let d=2;d*d<=n;d++) if (n%d===0) return false;
  return n>=2;
}
const operations = new Map([
  ...buildings,
  ["range", {inputs:{start:"number",size:"number",tick:"number"},outputs:{value:"array"},
    execute({start,size,tick}) {
      const first=start+(tick-1)*size;
      if (![start,size,tick,first,first+size-1].every(Number.isSafeInteger) || tick<1 || size<1 || size>1000)
        throw Error("Expected integer start, positive tick and batch size 1 to 1000");
      return {value:Array.from({length:size},(_,i)=>first+i)};
    }}],
  ["filterPrimes", {inputs:{values:"array"},outputs:{value:"array"},
    execute:({values})=>({value:values.filter(isPrime)})}],
  ["multiply", {inputs:{a:"number", b:"number"}, execute:({a,b}) => ({value:a*b})}],
  ["sample", {inputs:{mean:"number", seed:"string"}, execute:({mean}, {random}) => ({value:mean*(0.95+random.next()/10)})}]
]);
function resolve(id) {
  const op = operations.get(id);
  if (!op) throw Error("Unsupported operation " + id);
  return {id, version:"1", pure:true, outputs:{value:"number"}, ...op};
}

export function project(file) {
  const document=parseNexusDocument(file.content);
  return {name:document.name || document.id,document,fileName:file.fileName,sourceHash:core.sha256(file.content)};
}
export async function run(file) {
  const info=project(file);
  const doc=info.document;
  const {seed,ticks} = doc.run ?? {};
  const metrics = Object.entries(doc.observe ?? {});
  if (!Number.isSafeInteger(seed) || !Number.isInteger(ticks) || ticks<1 || ticks>1000)
    throw Error("Expected an integer seed and 1 to 1000 ticks");
  if (!metrics.length || metrics.length>16 || doc.steps.length>32 || doc.definitions)
    throw Error("Expected 1 to 16 observations and at most 32 flat steps");
  for (const step of doc.steps) {
    if (!operations.has(step.use) || step.version !== "1") throw Error("Unsupported operation or version");
  }
  const producers=doc.steps.filter(s=>operations.get(s.use).outputs?.mesh);
  if (producers.some(s=>(s.repeat??1)!==1) || ticks*Math.max(producers.length,metrics.filter(([,m])=>m?.kind==="mesh").length)>36)
    throw Error("Limit each run to 36 meshes");
  for (const [key,meta] of metrics) {
    if (meta?.kind==="mesh") {
      if (!producers.some(s=>doc.outputs[key]===s.id+".mesh") || typeof meta.entity!=="string" || !meta.entity.trim())
        throw Error("Expected building mesh output for "+key);
      continue;
    }
    if (!Object.hasOwn(doc.outputs,key) || ![meta?.entity,meta?.unit].every(x=>typeof x==="string" && x.trim()))
      throw Error("Missing output, entity or unit for " + key);
  }
  const engine = createEngine({sequence:{resolve}});
  const factory = engine.n.sequence.prepare(doc);
  const rows = [], meshes=[], delta = 1/60;
  for (let i=0; i<ticks; i++) {
    engine.tick(delta);
    const tick = engine.clock.frame;
    const input = {...doc.defaults};
    if (Object.hasOwn(doc.inputs,"seed")) input.seed = seed + ":" + tick;
    if (Object.hasOwn(doc.inputs,"tick")) input.tick = tick;
    const output = await factory.run(input);
    for (const [metric,{entity,unit,kind}] of metrics) {
      if (kind==="mesh") {
        const mesh=output[metric], [width,height,depth]=mesh.bounds.size;
        meshes.push({id:metric,entity,tick,...mesh});
        const measures={vertices:mesh.positions.length/3,triangles:mesh.indices.length/3,width,height,depth};
        for (const [key,value] of Object.entries(measures))
          rows.push({tick,entity,mesh:metric,metric:key,value,unit:key==="vertices"||key==="triangles"?"count":"m"});
        continue;
      }
      const result=output[metric], batch=Array.isArray(result);
      for (const value of batch ? result : [result]) {
        if (!Number.isFinite(value)) throw Error("Invalid observation " + metric);
        if (rows.length>=50000) throw Error("Reduce ticks or batch size to stay within 50,000 observations");
        rows.push({tick,entity,metric,value,unit});
      }
    }
  }
  const source=core.sourceOf(file);
  return core.dataset(core.flattenRecords(rows,source),[source],[],{project:info, ...(meshes.length?{meshes}:{}),
    reproducibility:{schema:"monarch.reproducibility/1",engine:pkg.dependencies.nexusengine,operations:"1",
      ...(meshes.length?{meshHash:core.sha256(JSON.stringify(meshes))}:{}),
      seed,ticks,delta,sourceText:file.content,observationsHash:core.sha256(JSON.stringify(rows))}});
}
