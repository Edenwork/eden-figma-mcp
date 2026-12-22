import { readPairing } from "./pair-file.js";
try {
  const data = readPairing();
  if (Date.now() >= data.expires) throw Error("配對碼已過期");
  console.log(data.code);
} catch {
  console.error("目前沒有有效配對碼；請確認 MCP 已啟動，等待新配對碼後再試。");
  process.exitCode = 1;
}
