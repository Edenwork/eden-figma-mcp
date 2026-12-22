import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { WebSocket } from "ws";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";

const client = new Client({ name: "eden-live-test", version: "0.1.0" });
const transport = new StdioClientTransport({ command: process.execPath, args: ["dist/server/index.js"] });
await client.connect(transport);
const tools = await client.listTools();
console.log("MCP 工具：", tools.tools.map(tool => tool.name).join(", "));
const cli = createInterface({ input: process.stdin, output: process.stdout });
let selectionRef;
let operationId;
let operationSelectionRef;
async function call(name, args = {}, discard = false) {
  const result = await client.callTool({ name, arguments: args });
  if (discard) {
    console.log("已送出請求；驗收助手刻意不使用回應，請用 operation 查詢。");
    return;
  }
  let data;
  try { data = JSON.parse(result.content[0].text); }
  catch { data = { message: result.content[0].text, isError: result.isError }; }
  console.log(JSON.stringify(data, null, 2));
  return result.isError ? undefined : data;
}
async function rejectedSocket(message) {
  const ws = new WebSocket("ws://localhost:38471/eden");
  await once(ws, "open");
  const replies = [];
  ws.on("message", data => replies.push(data.toString()));
  ws.send(JSON.stringify(message));
  const [closeCode] = await once(ws, "close");
  console.log(JSON.stringify({ closeCode, receivedMessages: replies.length }));
}
async function auth() {
  const status = await call("get_status");
  if (status?.paired) { console.log("請先斷開 Figma 配對。"); return; }
  await call("get_selection");
  await rejectedSocket({ version: 1, requestId: randomUUID(), type: "get_selection", payload: {} });
  await rejectedSocket({
    version: 1, requestId: randomUUID(), type: "pair",
    payload: { code: "00000000", pluginVersion: "0.1.0" }
  });
  const result = await client.callTool({
    name: "request_vertical_copy",
    arguments: { selectionRef: "test", operationId: randomUUID(), approve: true }
  });
  console.log(JSON.stringify({ unauthorizedParameterRejected: result.isError === true }));
  await call("get_status");
}
try {
  await call("get_status");
  console.log("可用指令：status / selection / preview / preview-lost / repeat / operation / auth / quit");
  while (true) {
    const command = (await cli.question("eden> ")).trim();
    if (command === "quit") break;
    if (command === "status") await call("get_status");
    else if (command === "selection") selectionRef = (await call("get_selection"))?.selectionRef;
    else if ((command === "preview" || command === "preview-lost") && selectionRef) {
      operationId = randomUUID();
      operationSelectionRef = selectionRef;
      await call("request_vertical_copy", { selectionRef, operationId }, command === "preview-lost");
    } else if (command === "repeat" && operationId && operationSelectionRef) {
      await call("request_vertical_copy", { selectionRef: operationSelectionRef, operationId });
    } else if (command === "auth") await auth();
    else if (command === "operation" && operationId) await call("get_operation", { operationId });
    else console.log("請先執行 selection 或 preview，或輸入 quit。");
  }
} finally {
  cli.close();
  await client.close();
}
