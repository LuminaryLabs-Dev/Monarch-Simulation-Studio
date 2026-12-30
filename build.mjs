import {build} from "esbuild";
import {copyFile, mkdir, readdir} from "node:fs/promises";

await mkdir("dist", {recursive:true});
for (const file of ["index.html","styles.css",...(await readdir("examples")).filter(f=>f.endsWith(".monarch")).map(f=>"examples/"+f)])
  await copyFile(file, "dist/" + file.split("/").pop());
await build({entryPoints:["app.js"], external:["node:*"], bundle:true, minify:true, outfile:"dist/app.js", loader:{".monarch":"text"}});
