import {computeShapeMetrics} from "nexusengine/domains/object/shape";

// Convex profiles in XY, extruded toward +Z. Each part owns its vertices.
const rectangle=[[0,0],[1,0],[1,1],[0,1]];
const gable=[[0,0],[1,0],[.5,1]], tooth=[[0,0],[1,0],[0,1]];
const palette={stone:"d0c8b6",trim:"f6edd8",steel:"354854",glass:"396579",light:"ffca7b",
  timber:"a76a43",brick:"b35840",copper:"569384",slate:"516272",leaf:"659063",dark:"20313b"};
const sides=[-1,1];
const repeat=(n,f)=>{for(let i=0;i<n;i++) f(i-(n-1)/2,i)};

function assembly({scale,detail},{random,config:{bays=3,levels=2}}) {
  if (!(scale>=.1 && scale<=10) || ![0,1,2].includes(detail)) throw Error("Expected scale 0.1–10 and detail 0, 1 or 2");
  const pick=list=>list[Math.floor(random.next()*list.length)];
  const roof=pick(["copper","brick","slate"]), wall=pick(["stone","trim","timber"]);
  const pitch=2.2+random.next()*.8;
  const parts=new Map();
  // (x,z) is the footprint centre and y is the bottom, in metres.
  function box(material,x,y,z,w,h,d,profile=rectangle) {
    if (!parts.has(material)) parts.set(material,[]);
    parts.get(material).push({x,y,z,w,h,d,profile});
  }
  function block(x,y,z,w,n,d,paint=wall,balcony=false) {
    box(paint,x,y,z,w,n*3,d);
    box("steel",x,y+n*3,z,w+.32,.18,d+.32);
    for(let j=0;j<n;j++) {
      const base=y+3*j;
      for(const sign of sides) {
        const face=z+sign*d/2;
        const cols=Math.max(1,Math.floor(w/2.6));
        repeat(cols,(c,k)=>{
          const cx=x+c*w/cols, door=!j && k===Math.floor(cols/2);
          const width=door?1.35:w/cols*.61;
          box(door?"dark":random.next()<.18?"light":"glass",cx,base+(door?0:.75),face,width,door?2.37:1.55,.1);
          if(detail) box("trim",cx,base+(door?2.37:.63),face,width+.25,.12,door?.92:.32);
          if(detail===2 && !door) box("steel",cx,base+.76,face+sign*.055,.065,1.54,.06);
        });
        if(detail) repeat(Math.floor(d/3),c=>box("glass",x+sign*w/2,base+.78,z+c*3,.1,1.45,1.52));
        if(balcony && j) {
          box("trim",x,base,face+sign*.59,w-.6,.17,1.22);
          box("steel",x,base+1,face+sign*1.16,w-.6,.09,.09);
          repeat(Math.floor(w/1.3),c=>box("steel",x+c*1.3,base,face+sign*1.16,.08,1,.08));
        }
      }
    }
  }
  function cottage(x,z,w,n,d,paint) {
    block(x,0,z,w,n,d,paint);
    box(roof,x,n*3+.16,z,w+.65,pitch,d+.7,gable);
    box("brick",x+w*.26,n*3,z-1,.73,pitch+.22,.72);
    if(detail) box("steel",x+w*.26,n*3+pitch+.22,z-1,.88,.14,.88);
  }
  function hall(x,y,z,w,d,h) {
    box("glass",x,y,z,w,h,d);
    for(const sign of sides) {
      repeat(Math.ceil(w/2),c=>box("steel",x+c*w/Math.ceil(w/2),y,z+sign*d/2,.16,h,.18));
      repeat(Math.ceil(d/2),c=>box("steel",x+sign*w/2,y,z+c*d/Math.ceil(d/2),.18,h,.16));
    }
    box("trim",x,y+h,z,w+.6,.23,d+.6);
  }
  function plant(x,y,z) {
    box("timber",x,y,z,.24,1.6,.24);
    box("leaf",x,y+1,z,1.3,1.5,1.3);
    box("leaf",x,y+2.5,z,.84,.46,.84);
  }
  return {box,block,cottage,hall,plant,roof,wall,pitch,bays,levels,detail,pick,parts,scale};
}

// Independent factories share one shape vocabulary and one host contract.
const designs={
  pavilion({box,bays,roof,pitch,detail}) {
    box("stone",0,0,0,bays*3,.32,5);
    for(const s of sides) repeat(bays,c=>box("timber",c*3,.32,s*1.9,.28,pitch,.28));
    box(roof,0,pitch+.32,0,bays*3+.5,.32,5.5);
    repeat(bays*3,c=>box("timber",c,pitch+.64,0,.18,.19,5.65));
    if(detail) for(const s of sides) box("timber",s*2,.32,-1,2.5,.43,.65);
  },
  cabin({box,cottage,bays,levels,wall,detail}) {
    cottage(0,0,bays*2,levels,6,wall);
    box("timber",0,0,3.8,bays*2+.5,.2,1.6);
    for(const s of sides) box("timber",s*(bays-.35),.2,4.3,.17,2.4,.17);
    box("slate",0,2.6,3.85,bays*2+.4,.17,1.95);
    if(detail) box("stone",0,0,4.85,2,.1,.5);
  },
  terrace({cottage,bays,levels,pick,box,plant,detail}) {
    repeat(bays,(c,i)=>{
      cottage(c*6.6,0,5.9,levels+i%2,8,pick(["brick","stone","trim"]));
      box("stone",c*6.6,0,5,5.98,.09,2);
      if(detail) plant(c*6.6-2,.09,5);
    });
  },
  workshop({box,bays,roof,pitch,detail}) {
    box("brick",0,0,0,bays*5,5,12);
    repeat(bays,c=>{
      box(roof,c*5,5,0,5,pitch,12,tooth);
      box("glass",c*5-2.5,5.18,0,.1,pitch-.51,11.85);
      box("steel",c*5,0,6,3.9,3.66,.14);
      box("glass",c*5,3.94,6,4.5,.76,.12);
      if(detail) repeat(5,k=>box("slate",c*5,1.74+k*.6,6.08,3.88,.08,.06));
    });
    for(const s of sides) {
      const x=s*(bays*2.5+.86);
      box("brick",x,0,-4,1.5,10,1.5);
      box("steel",x,9.65,-4,1.76,.46,1.76);
      repeat(4,c=>box("glass",s*bays*2.5,2,c*2.4,.12,2.3,2));
    }
  },
  apartments({box,block,bays,levels,roof,plant,detail,pitch}) {
    const w=bays*3;
    block(0,0,0,w,levels,8,"stone",true);
    box(roof,-w*.3,0,0,2,levels*3+1.8,8.6);
    box("steel",0,levels*3+.18,0,w*.46,pitch*.56,3);
    if(detail) for(const s of sides) plant(s*(w/2-1),levels*3+.18,2);
  },
  courtyard({box,block,hall,bays,levels,plant,detail,pitch}) {
    const w=bays*4;
    block(0,0,-8,w+10,levels,5,"stone");
    for(const s of sides) block(s*(w/2+2.5),0,.5,5,Math.max(1,levels-1),12,"brick");
    hall(0,0,8,w+10,3,pitch+1.2);
    box("stone",0,0,.5,w,.08,12);
    box("copper",0,.08,.5,w*.44,.23,4);
    if(detail) for(const s of sides) repeat(3,k=>plant(s*w*.38,.08,.5+k*3.2));
  },
  station({box,hall,bays,pitch,detail}) {
    const d=bays*4;
    hall(-7,0,0,5,d,5);
    for(const s of sides) {
      box("stone",s*3,0,0,2.8,.58,d+3);
      repeat(bays,c=>box("steel",s*3,.58,c*4,.22,5,.22));
      box("steel",s*.76,0,0,.13,.17,d+5);
      box("light",s*1.75,.58,0,.15,.04,d+3);
    }
    repeat(bays*3,c=>box("timber",0,0,c*1.2,2.2,.09,.25));
    const arch=Array.from({length:13},(_,i)=>[(1+Math.cos(i*Math.PI/12))/2,Math.sin(i*Math.PI/12)]);
    box("copper",0,5.58,0,9.4,pitch,d,arch);
    if(detail) repeat(bays,c=>box("trim",0,5.58,c*4,9.62,pitch+.16,.25,arch));
  },
  tower({box,hall,levels,bays,roof,pitch,detail}) {
    let y=0;
    for(let i=0;i<3;i++) {
      const w=bays*3+6-i*3,h=levels*3;
      hall(0,y,0,w,w,h);
      for(let j=1;j<levels;j++) box("slate",0,y+j*3,0,w+.26,.31,w+.26);
      if(detail) for(const s of sides) for(const t of sides) box("trim",s*w/2,y,t*w/2,.34,h,.34);
      y+=h+.23;
    }
    box(roof,0,y,0,5,pitch,5);
    box("steel",0,y+pitch,0,.26,6,.26);
  },
  skybridge({block,hall,box,plant,bays,levels,detail,roof,pitch}) {
    const n=levels+3,x=bays+5;
    hall(0,0,0,2*x+10,12,4);
    for(const s of sides) {
      const floors=s===1?n:n+2, y=4.23+floors*3+.18;
      block(s*x,4.23,0,9,floors,9,s===1?"stone":"trim",s===1);
      box(roof,s*x,y,0,5,pitch,5);
      box("steel",s*x,y+pitch,0,5.3,.22,5.3);
      if(detail) repeat(3,c=>box("slate",s*x+c*1.38,y+pitch+.22,0,1.08,.48,1.95));
      for(const side of sides) {
        for(const end of sides) box("copper",s*x+side*4.45,4.23,end*4.3,.36,floors*3,.81);
        if(detail) repeat(floors,(_,j)=>box("steel",s*x+side*4.52,4.72+j*3,0,.18,.16,7.88));
      }
    }
    for(const y of [7.23,4.23+(n-1)*3]) hall(0,y,0,2*x-8.8,3.5,2.65);
    if(detail) repeat(bays,c=>plant(c*2,4.23,3.8));
    box("steel",0,2.92,6.9,7,.27,2.1);
    box("dark",0,0,6.1,4.5,2.92,.26);
  }
};

function meshOf({parts,scale}) {
  const positions=[],indices=[],groups=[];
  const m=v=>Math.round(v*scale*1e4)/1e4;
  for(const [material,pieces] of parts) {
    const start=indices.length;
    for(const {x,y,z,w,h,d,profile} of pieces) {
      const base=positions.length/3,n=profile.length;
      for(const s of sides) for(const [u,v] of profile)
        positions.push(m(x+(u-.5)*w),m(y+v*h),m(z+s*d/2));
      for(let i=1;i<n-1;i++)
        indices.push(base,base+i+1,base+i,base+n,base+n+i,base+n+i+1);
      for(let i=0;i<n;i++) {
        const a=base+i,b=base+(i+1)%n;
        indices.push(a,b,b+n,a,b+n,a+n);
      }
    }
    groups.push({material,color:palette[material],start,count:indices.length-start});
  }
  const stats=computeShapeMetrics({positions,indices});
  if(stats.degenerateTriangles || stats.vertexCount!==stats.usedVertexCount) throw Error("Invalid geometry");
  return {positions,indices,groups,units:"m",up:"Y",bounds:stats.bounds};
}

export const buildings=Object.entries(designs).map(([name,design])=>["building."+name,{
  inputs:{seed:"string",scale:"number",detail:"number"},outputs:{mesh:"object"},
  validateConfig({bays=3,levels=2,...other}) {
    if (Object.keys(other).length || !Number.isInteger(bays) || bays<2 || bays>6 || !Number.isInteger(levels) || levels<1 || levels>12)
      throw Error("Expected 2–6 bays and 1–12 levels");
  },
  execute(input,context) {
    const model=assembly(input,context);
    design(model);
    return {mesh:meshOf(model)};
  }
}]);
