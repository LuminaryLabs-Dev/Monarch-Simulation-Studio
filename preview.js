// Orthographic projection with a depth buffer, including on hosts without GPU acceleration.
export function preview(canvas,{positions:p,indices,colors}) {
  const ctx=canvas.getContext("2d"), pointers=new Map();
  let yaw=.62, pitch=.42, zoom=1, frame, image, depth;
  const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
  function draw() {
    const ratio=Math.min(2.5,1800/Math.max(canvas.clientWidth,canvas.clientHeight));
    const w=Math.round(canvas.clientWidth*ratio), h=Math.round(canvas.clientHeight*ratio);
    if (!w || !h || !p.length) return;
    if (!image || image.width!==w || image.height!==h) {
      canvas.width=w; canvas.height=h;
      image=ctx.createImageData(w,h);
      depth=new Float32Array(w*h);
    }
    const pixels=image.data, c=Math.cos(yaw), s=Math.sin(yaw), a=Math.cos(pitch), b=Math.sin(pitch);
    pixels.fill(0); depth.fill(-Infinity);
    const project=(x,y,z)=>[c*x-s*z,b*(s*x+c*z)-a*y,a*(s*x+c*z)+b*y];
    const points=[];
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
    let floor=Infinity,near=-Infinity,far=Infinity;
    for (let i=0;i<p.length;i+=3) {
      const v=project(p[i],p[i+1],p[i+2]);
      left=Math.min(left,v[0]); right=Math.max(right,v[0]);
      top=Math.min(top,v[1]); bottom=Math.max(bottom,v[1]);
      floor=Math.min(floor,p[i+1]);
      const forward=s*p[i]+c*p[i+2];
      near=Math.max(near,forward); far=Math.min(far,forward);
      points.push(v);
    }
    const scale=.84*zoom*Math.min(w/(right-left),h/(bottom-top));
    if (!Number.isFinite(scale) || scale<=0) return;
    const ox=(w-scale*(right+left))/2, oy=(h-scale*(bottom+top))/2;
    for (const v of points) { v[0]=ox+scale*v[0]; v[1]=oy+scale*v[1]; }
    for (let i=0;i<indices.length;i+=3) {
      const j=indices[i],k=indices[i+1],l=indices[i+2];
      const [x,y,z]=points[j], [u,v,t]=points[k], [r,q,d]=points[l];
      const area=(u-x)*(q-y)-(r-x)*(v-y);
      if (area>=0) continue;
      // Recover the world normal from the face's screen-space depth slopes.
      const nx=scale*((q-y)*(z-t)-(v-y)*(z-d))/area;
      const ny=scale*((u-x)*(z-d)-(r-x)*(z-t))/area;
      const len=Math.hypot(nx,ny,1), up=(b-a*ny)/len;
      const sun=Math.max(0,.75*up+((.56*c-.35*s)*(a+b*ny)-(.35*c+.56*s)*nx)/len);
      const light=.64+.13*up+.53*sun;
      const x1=Math.min(w-1,Math.max(x,u,r)), y1=Math.min(h-1,Math.max(y,v,q));
      for (let py=Math.max(0,Math.ceil(Math.min(y,v,q)));py<=y1;py++) {
        for (let px=Math.max(0,Math.ceil(Math.min(x,u,r)));px<=x1;px++) {
          const f=((px-x)*(q-y)-(py-y)*(r-x))/area;
          const g=((py-y)*(u-x)-(px-x)*(v-y))/area;
          if (f<0 || g<0 || f+g>1.000001) continue;
          const offset=py*w+px, distance=z+f*(t-z)+g*(d-z);
          if (distance<=depth[offset]) continue;
          depth[offset]=distance;
          for (let channel=0;channel<3;channel++) {
            const color=colors[3*j+channel]*(1-f-g)+colors[3*k+channel]*f+colors[3*l+channel]*g;
            pixels[offset*4+channel]=255*color*light+(channel+1)*3*(1-sun);
          }
          pixels[offset*4+3]=255;
        }
      }
    }
    ctx.putImageData(image,0,0);
    ctx.save();
    ctx.globalCompositeOperation="destination-over";
    ctx.translate(w/2,oy+scale*(b*(near+far)/2-a*floor));
    ctx.scale(1,b);
    const radius=scale*(right-left)*.72;
    const shade=ctx.createRadialGradient(0,0,0,0,0,radius);
    shade.addColorStop(0,"#000b"); shade.addColorStop(1,"#0000");
    ctx.fillStyle=shade;
    ctx.fillRect(-radius,-radius,2*radius,2*radius);
    ctx.rotate(yaw);
    const step=scale*2**Math.round(Math.log2(32*ratio/scale)), edge=Math.hypot(w,h/b);
    ctx.strokeStyle="#89a9bd20"; ctx.lineWidth=ratio;
    ctx.beginPath();
    for (let i=0;i<edge;i+=step) for (const m of [i,-i]) {
      ctx.moveTo(m,-edge); ctx.lineTo(m,edge); ctx.moveTo(-edge,m); ctx.lineTo(edge,m);
    }
    ctx.stroke(); ctx.restore();
  }
  function update(factor=1) {
    zoom=clamp(zoom*factor,.45,4);
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(draw);
  }
  const spread=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)||1};
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e)};
  canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
  canvas.onpointermove=e=>{
    const prev=pointers.get(e.pointerId);
    if (!prev) return;
    const gap=pointers.size===2 && spread();
    pointers.set(e.pointerId,e);
    if (gap) return update(spread()/gap);
    yaw-=(e.x-prev.x)*.009;
    pitch=clamp(pitch+(e.y-prev.y)*.007,.12,1.45);
    update();
  };
  canvas.onwheel=e=>{e.preventDefault();update(Math.exp(-e.deltaY*.0015))};
  canvas.ondblclick=()=>{yaw=.62;pitch=.42;zoom=1;update()};
  const observer=new ResizeObserver(()=>update());
  observer.observe(canvas);
  draw();
  return ()=>{
    observer.disconnect();cancelAnimationFrame(frame);
    canvas.onpointerdown=canvas.onlostpointercapture=canvas.onpointermove=canvas.onwheel=canvas.ondblclick=null;
  };
}
