import { randomInt } from "node:crypto";
import { openSync, closeSync, writeFileSync, readFileSync, unlinkSync, lstatSync } from "node:fs";
import { join } from "node:path";
export const pairingPath = join("/tmp", `eden-figma-mcp-${process.getuid!()}.pair`);
export function clearPairing(): void {
  try { unlinkSync(pairingPath); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}
export function newPairing() {
  clearPairing();
  const data = { code: String(randomInt(10000000, 100000000)), expires: Date.now() + 120_000 };
  const fd = openSync(pairingPath, "wx", 0o600);
  try { writeFileSync(fd, JSON.stringify(data)); } finally { closeSync(fd); }
  return data;
}
export function readPairing(): {code: string; expires: number} {
  const stat = lstatSync(pairingPath);
  if (!stat.isFile() || stat.uid !== process.getuid!() || (stat.mode & 0o077)) throw Error("配對檔權限異常");
  return JSON.parse(readFileSync(pairingPath, "utf8"));
}
