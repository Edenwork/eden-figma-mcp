import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";

const directory = process.argv[2];
if (!directory) throw Error("請提供 Figma 已建立的開發外掛資料夾路徑");
const target = resolve(directory);
const manifestPath = join(target, "manifest.json");
const registered = JSON.parse(await readFile(manifestPath, "utf8"));
const built = JSON.parse(await readFile("dist/plugin/manifest.json", "utf8"));
if (!built.id || registered.id !== built.id) throw Error("建置 ID 與登錄外掛 ID 不符");

const output = join(target, "eden-dist");
await mkdir(output, { recursive: true });
for (const file of ["main.js", "ui.html"]) {
  await copyFile(join("dist/plugin", file), join(output, file));
}
const manifest = { ...built, main: "eden-dist/main.js", ui: "eden-dist/ui.html" };
try {
  await copyFile(manifestPath, join(target, "manifest.figma-template.json"), 1);
} catch (error) {
  if (error.code !== "EEXIST") throw error;
}
await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
console.log("已更新已登錄的 Figma 開發外掛：" + manifestPath);
