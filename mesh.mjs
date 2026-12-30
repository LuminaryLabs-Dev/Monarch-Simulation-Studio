// Material groups use contiguous ranges in the index buffer.
export function vertexColors({positions,indices,groups}) {
  const colors=new Float32Array(positions.length);
  for (const {start,count,color} of groups) {
    const rgb=color.match(/../g).map(c=>parseInt(c,16)/255);
    for(let i=start;i<start+count;i++) colors.set(rgb,indices[i]*3);
  }
  return colors;
}

// Wavefront OBJ, one-based indices and optional vertex RGB. Flat shading.
export function obj(mesh) {
  const {id,tick,positions,indices,groups}=mesh, colors=vertexColors(mesh);
  const lines=["# Monarch | metres | Y up","o "+id+"_"+tick,"s off"];
  for(let i=0;i<positions.length;i+=3)
    lines.push("v "+positions.slice(i,i+3).join(" ")+" "+Array.from(colors.subarray(i,i+3),n=>n.toFixed(4)).join(" "));
  for(const {material,start,count} of groups) {
    lines.push("g "+material);
    for(let i=start;i<start+count;i+=3) lines.push("f "+(indices[i]+1)+" "+(indices[i+1]+1)+" "+(indices[i+2]+1));
  }
  return lines.join("\n")+"\n";
}
