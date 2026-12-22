import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
await mkdir("dist/plugin", {recursive:true});
await build({entryPoints:["src/server/index.ts","src/server/pair.ts"],outdir:"dist/server",bundle:true,platform:"node",format:"esm",packages:"external",target:"node20"});
await build({entryPoints:["src/plugin/main.ts"],outfile:"dist/plugin/main.js",bundle:true,platform:"browser",format:"iife",target:"es2017"});
const ui = await build({entryPoints:["src/plugin/ui.ts"],bundle:true,platform:"browser",format:"iife",target:"es2017",write:false});
const html = await readFile("src/plugin/ui.html","utf8");
await writeFile("dist/plugin/ui.html",html.replace("/* UI_SCRIPT */",()=>ui.outputFiles[0].text.replace(/<\/script/gi,"<\\/script")));
let id;
try { id = (await readFile("plugin-id.txt","utf8")).trim(); } catch {}
if (id && !/^\d+$/.test(id)) throw Error("plugin-id.txt 必須為 Figma 核發數字 ID");
const manifest = { name:"Eden Figma MCP", ...(id ? {id} : {}), api:"1.0.0", main:"main.js", ui:"ui.html", editorType:["figma"], documentAccess:"dynamic-page", networkAccess:{allowedDomains:["none"],devAllowedDomains:["ws://localhost:38471"]} };
await writeFile("dist/plugin/manifest.json",JSON.stringify(manifest,null,2)+"\n");
if (!id) console.error("尚未填入 Figma 核發的 plugin-id.txt；請完成開發外掛建立後重建。");
