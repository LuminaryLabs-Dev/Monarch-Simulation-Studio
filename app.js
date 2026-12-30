import core from "./data-core.js";
import {project,run} from "./run.mjs";
import {preview} from "./preview.js";
import {obj,vertexColors} from "./mesh.mjs";
import buildings from "./examples/procedural_buildings.monarch";
import primes from "./examples/prime_number_gen.monarch";
import mill from "./examples/watermill.monarch";

const $=id=>document.getElementById(id);
const format=n=>n.toLocaleString("en-US",{maximumFractionDigits:4});
const label=s=>s.replace(/([a-z])([A-Z])/g,"$1 $2").replaceAll("_"," ").replace(/^./,c=>c.toUpperCase());
const state={file:null,data:null,tab:0,page:0,series:[]};
const builtins=[{fileName:"prime_number_gen.monarch",content:primes},{fileName:"watermill.monarch",content:mill},{fileName:"procedural_buildings.monarch",content:buildings}];
const tabs=[...document.querySelectorAll("nav button")];
const pageSize=50;

function status(text,error=false) {
  $("status").textContent=text;
  $("status").classList.toggle("error",error);
}
function save(fileName,value) {
  const content=typeof value==="string"?value:JSON.stringify(value,null,2);
  if (window.monarchHost) return window.monarchHost.saveExport({fileName,content});
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([content],{type:fileName.endsWith(".obj")?"text/plain":"application/json"}));
  link.download=fileName;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
function pick(projectOnly) {
  const input=$("file");
  input.multiple=!projectOnly;
  input.accept=projectOnly?".monarch,.nexus,.json":".json,.csv,.ndjson";
  input.value="";
  input.click();
}
$("open").onclick=()=>pick(true);
$("import").onclick=()=>pick(false);
$("file").onchange=async ({target})=>{
  const files=await Promise.all(Array.from(target.files,async f=>({fileName:f.name,content:await f.text()})));
  if (!files.length) return;
  if (!target.multiple) return load(files[0]);
  const data=core.buildDataset(files);
  if (data.reproducibility?.sourceText) {
    const file={fileName:data.project.fileName,content:data.reproducibility.sourceText};
    const replay=await run(file);
    for (const key of ["records","reproducibility","meshes"])
      if (JSON.stringify(data[key])!==JSON.stringify(replay[key])) throw Error("Saved run differs from replay");
    load(file);
    show(replay,"Saved run verified");
  } else if (data.meshes) throw Error("Mesh import requires a replayable project");
  else show(data,"Imported data");
};
$("save").onclick=()=>save(state.file.fileName.replace(/\.[^.]+$/,"")+".monarch",current());
$("export").onclick=()=>save("monarch-export.json",state.data);

function current() {
  const doc=JSON.parse(state.file.content);
  for (const input of document.querySelectorAll("aside input")) {
    if (!input.checkValidity()) throw Error("Check "+input.name);
    doc[input.dataset.group][input.name]=input.valueAsNumber;
  }
  return doc;
}
function load(file) {
  const doc=project(file).document;
  if (!doc.steps.every(s=>s && typeof s.id==="string" && typeof s.use==="string")) throw Error("Invalid project steps");
  state.file=file;
  const examples=builtins.includes(file)?builtins:[...builtins,file];
  $("projects").replaceChildren(...examples.map(f=>new Option(f.fileName)));
  $("projects").selectedIndex=examples.indexOf(file);
  $("projects").onchange=()=>load(examples[$("projects").selectedIndex]);
  for (const [group,id] of [["defaults","inputs"],["run","settings"]]) {
    const box=$(id);
    box.replaceChildren();
    for (const [name,value] of Object.entries(doc[group]??{})) {
      if (typeof value!=="number") continue;
      const field=document.createElement("label"), input=document.createElement("input");
      field.textContent=label(name);
      Object.assign(input,{name,type:"number",required:true,step:group==="run"?"1":"any",value});
      input.dataset.group=group;
      field.append(input);
      box.append(field);
    }
  }
  $("count").textContent=doc.steps.length+" operations";
  $("steps").replaceChildren(...doc.steps.map(step=>{
    const li=document.createElement("li");
    li.textContent=step.id+" · "+step.use;
    return li;
  }));
  $("source").textContent=JSON.stringify(doc,null,2);
  show(core.buildDataset([]),"Ready to run");
}
document.querySelector("aside").oninput=e=>{
  if (e.target.tagName!=="INPUT") return;
  show(core.buildDataset([]),"Settings changed");
  $("source").textContent=JSON.stringify(current(),null,2);
};
async function execute(replay=false) {
  const previous=state.data.reproducibility;
  const doc=current(), file=state.file;
  const content=JSON.stringify(doc)===JSON.stringify(JSON.parse(file.content))?file.content:JSON.stringify(doc,null,2);
  const result=await run({fileName:file.fileName,content});
  if (replay && ["observationsHash","meshHash"].some(key=>previous[key]!==result.reproducibility[key]))
    throw Error("Replay mismatch. Original retained.");
  show(result,(replay?"Replay matched":"Run complete")+" · "+doc.run.ticks+(doc.run.ticks===1?" tick":" ticks"));
}
$("run").onclick=()=>execute();
$("replay").onclick=()=>execute(true);
window.onunhandledrejection=e=>{e.preventDefault();status(e.reason.message,true)};

const selected=()=>state.data.meshes[$("model").selectedIndex];
$("obj").onclick=()=>{
  const mesh=selected();
  return save(mesh.id+"-"+mesh.tick+".obj",obj(mesh));
};
$("model").onchange=()=>{
  state.dispose?.();
  const mesh=selected();
  state.dispose=preview($("scene"),{...mesh,colors:vertexColors(mesh)});
  $("stats").textContent=[format(mesh.positions.length/3)+" vertices",format(mesh.indices.length/3)+" triangles",
    mesh.bounds.size.map(format).join(" × ")+" m"].join(" · ");
};
$("toggle").onclick=()=>{
  $("plot").hidden=!$("plot").hidden;
  $("toggle").textContent=$("plot").hidden?"Compare measurements":"Hide comparison";
};
function show(data,message) {
  state.data=data;
  $("title").textContent=data.project?.name || data.sources[0]?.fileName || "No results yet";
  $("total").textContent=format(data.records.length)+" records";
  $("export").disabled=!data.sources.length;
  $("replay").disabled=!data.reproducibility;
  $("issues").textContent=data.errors.map(e=>e.fileName+" · "+e.message).join("\n");
  status(data.errors.length?"Check import issues":message,!!data.errors.length);
  const groups=new Map();
  for (const {values:v} of data.records) {
    if (!Number.isFinite(v.value)) continue;
    const key=JSON.stringify([v.metric??v.measurement??"Value",v.mesh?"mesh":v.entity,v.unit]);
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(v);
  }
  state.series=[...groups.values()];
  state.dispose?.();
  state.dispose=null;
  const meshes=data.meshes??[];
  if (meshes.length) $("total").textContent=meshes.length+" meshes · "+$("total").textContent;
  $("viewer").hidden=$("toggle").hidden=!meshes.length;
  $("plot").hidden=!groups.size || !!meshes.length;
  $("toggle").textContent="Compare measurements";
  if (meshes.length) {
    const selectedIndex=$("model").selectedIndex;
    $("model").replaceChildren(...meshes.map(m=>new Option(m.entity+(data.reproducibility.ticks>1?" · Tick "+m.tick:""))));
    $("model").selectedIndex=Math.max(0,Math.min(selectedIndex,meshes.length-1));
    $("model").onchange();
  }
  $("metric").replaceChildren(...Array.from(groups.keys(),k=>new Option(JSON.parse(k).filter(Boolean).join(" · "))));
  selectSeries();
  table(0,0);
}
function table(tab,page) {
  const {records,fields,sources}=state.data;
  const rows=[records,fields,sources][tab], start=page*pageSize;
  state.tab=tab;
  state.page=page;
  tabs.forEach((b,i)=>b.classList.toggle("active",i===tab));
  $("prev").disabled=!page;
  $("next").disabled=start+pageSize>=rows.length;
  $("range").textContent=rows.length?format(start+1)+"–"+format(Math.min(rows.length,start+pageSize))+" of "+format(rows.length):"";
  const t=document.createElement("table");
  const keys=tab?Object.keys(rows[0]??{}):fields.map(f=>f.name);
  const columns=tab?keys:[...keys,"sourceName","contentHash"];
  const head=t.createTHead().insertRow();
  for (const key of ["#",...columns]) head.appendChild(document.createElement("th")).textContent=label(key);
  const body=t.createTBody();
  rows.slice(start,start+pageSize).forEach((row,i)=>{
    const tr=body.insertRow();
    const values=keys.map(k=>(tab?row:row.values)[k]);
    if (!tab) {
      tr.title=row.contentHash;
      values.push(row.sourceName,row.contentHash.slice(0,12)+"…");
    }
    for (const v of [start+i+1,...values]) tr.insertCell().textContent=typeof v==="object"?JSON.stringify(v):v;
  });
  $("table").replaceChildren(t);
}
tabs.forEach((b,i)=>b.onclick=()=>table(i,0));
$("prev").onclick=()=>table(state.tab,state.page-1);
$("next").onclick=()=>table(state.tab,state.page+1);

function selectSeries() {
  const rows=state.series[$("metric").selectedIndex]??[];
  $("mode").value=!state.data.meshes && rows.every(v=>Number.isFinite(v.tick)) && new Set(rows.map(v=>v.tick)).size<rows.length?"count":"values";
  $("mode").disabled=!rows.every(v=>Number.isFinite(v.tick));
  plot();
}
function plot() {
  const rows=state.series[$("metric").selectedIndex];
  if (!rows || $("plot").hidden) return;
  const counts=new Map();
  for (const v of rows) counts.set(v.tick,(counts.get(v.tick)??0)+1);
  const count=$("mode").value==="count", indexed=counts.size<rows.length || $("mode").disabled;
  const ticks=state.data.reproducibility?.ticks;
  if (count && ticks) for (let i=1;i<=ticks;i++) if (!counts.has(i)) counts.set(i,0);
  const points=(count?[...counts]:rows.map((v,i)=>[indexed?i+1:v.tick,v.value])).sort((a,b)=>a[0]-b[0]);
  const svg=$("chart"), w=svg.clientWidth-66, h=166;
  const first=points[0][0],last=points.at(-1)[0];
  let min=count?0:Infinity,max=-Infinity;
  for (const [,y] of points) { min=Math.min(min,y); max=Math.max(max,y); }
  const top=count?Math.max(4,Math.ceil(max/4)*4):max===min?max+1:max;
  const coords=points.map(([x,y])=>[(50+w*(x-first)/(last-first||1)).toFixed(2),(18+h*(top-y)/(top-min)).toFixed(2)]);
  const axis=!count&&indexed?"Record":"Tick";
  svg.setAttribute("aria-label",axis+" "+first+" to "+last+", range "+min+" to "+max);
  svg.innerHTML=Array.from({length:5},(_,i)=>{
    const x=50+w*i/4,y=18+h*i/4;
    return `<path d="M50 ${y}h${w}" stroke="#30383d"/><text x="42" y="${y+4}" text-anchor="end">${format(top-(top-min)*i/4)}</text>
      <text x="${x}" y="205" text-anchor="middle">${i===2?axis:format(Math.round(first+(last-first)*i/4))}</text>`;
  }).join("")+`<polygon points="50,184 ${coords.join(" ")} ${50+w},184" fill="#80cebb" opacity=".08"/>
    <polyline points="${coords.join(" ")}" fill="none" stroke="#80cebb" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="${coords.at(-1)[0]}" cy="${coords.at(-1)[1]}" r="3" fill="#80cebb"/>`;
}
$("metric").onchange=selectSeries;
$("mode").onchange=plot;
new ResizeObserver(plot).observe($("chart"));
const requested=new URLSearchParams(location.search).get("project");
load(builtins.find(f=>f.fileName===requested)??builtins[0]);
execute();
