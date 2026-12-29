import {build} from "esbuild";
import {copyFile, mkdir} from "node:fs/promises";

await mkdir("dist", {recursive:true});
for (const file of ["index.html","styles.css","examples/watermill.monarch","examples/prime_number_gen.monarch"])
  await copyFile(file, "dist/" + file.split("/").pop());
await build({entryPoints:["app.js"], external:["node:*"], bundle:true, minify:true, outfile:"dist/app.js", loader:{".monarch":"text"}});
