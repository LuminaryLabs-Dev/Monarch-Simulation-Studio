import {createEngine} from "nexusengine/engine";
import {parseNexusDocument} from "nexusengine/domains/runtime/sequence";
import core from "./data-core.js";
import pkg from "./package.json" with {type:"json"};

const operations = new Map([
  ["multiply", {inputs:{a:"number", b:"number"}, execute:({a,b}) => ({value:a*b})}],
  ["sample", {inputs:{mean:"number", seed:"string"}, execute:({mean}, {random}) => ({value:mean*(0.95+random.next()/10)})}]
]);
function resolve(id) {
  const op = operations.get(id);
  if (!op) throw Error("Unsupported operation " + id);
  return {id, version:"1", pure:true, outputs:{value:"number"}, ...op};
}

export async function run({fileName,content}) {
  const doc = parseNexusDocument(content);
  const {seed,ticks} = doc.run ?? {};
  const metrics = Object.entries(doc.observe ?? {});
  if (!Number.isSafeInteger(seed) || !Number.isInteger(ticks) || ticks<1 || ticks>1000)
    throw Error("Expected an integer seed and 1 to 1000 ticks");
  if (!metrics.length || metrics.length>16 || doc.steps.length>32 || doc.definitions)
    throw Error("Expected 1 to 16 observations and at most 32 flat steps");
  for (const step of doc.steps) {
    if (!operations.has(step.use) || step.version !== "1") throw Error("Unsupported operation or version");
  }
  for (const [key,meta] of metrics) {
    if (!Object.hasOwn(doc.outputs,key) || ![meta?.entity,meta?.unit].every(x=>typeof x==="string" && x.trim()))
      throw Error("Missing output, entity or unit for " + key);
  }
  const engine = createEngine({sequence:{resolve}});
  const factory = engine.n.sequence.prepare(doc);
  const rows = [], delta = 1/60;
  for (let i=0; i<ticks; i++) {
    engine.tick(delta);
    const tick = engine.clock.frame;
    const input = {...doc.defaults};
    if (Object.hasOwn(doc.inputs,"seed")) input.seed = seed + ":" + tick;
    if (Object.hasOwn(doc.inputs,"tick")) input.tick = tick;
    const output = await factory.run(input);
    for (const [metric,{entity,unit}] of metrics) {
      const value = output[metric];
      if (!Number.isFinite(value)) throw Error("Invalid observation " + metric);
      rows.push({tick,entity,metric,value,unit});
    }
  }
  const data = core.buildDataset([{fileName,content}]);
  const source = data.sources[0];
  const records = core.flattenRecords(rows,source);
  return {schema:"monarch.observation-dataset/1", project:{name:doc.id,document:doc,fileName,sourceHash:source.contentHash},
    sources:[source], records, fields:core.summarize(records), errors:[],
    reproducibility:{schema:"monarch.reproducibility/1",engine:pkg.dependencies.nexusengine,operations:"1",
      seed,ticks,delta,sourceText:content,observationsHash:core.sha256(JSON.stringify(rows))}};
}
