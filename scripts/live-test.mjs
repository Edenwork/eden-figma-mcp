import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { WebSocket } from "ws";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";

const client = new Client({ name: "eden-live-test", version: "0.3.0" });
const transport = new StdioClientTransport({ command: process.execPath, args: ["dist/server/index.js"] });
await client.connect(transport);
const tools = await client.listTools();
console.log("MCP 工具：", tools.tools.map(tool => tool.name).join(", "));
const cli = createInterface({ input: process.stdin, output: process.stdout });
let selectionRef;
let operationId;
let operationSelectionRef;
let selectionTool = "request_vertical_copy";
let lastCardRequest;
let appliedCardId;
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
    payload: { code: "00000000", pluginVersion: "0.3.0" }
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
  console.log("可用指令：status / selection / preview / preview-lost / organize / card x y / revision x y / repeat / operation / auth / quit");
  while (true) {
    const [command, ...args] = (await cli.question("eden> ")).trim().split(/\s+/);
    if (command === "quit") break;
    if (command === "status") await call("get_status");
    else if (command === "selection") selectionRef = (await call("get_selection"))?.selectionRef;
    else if ((command === "preview" || command === "preview-lost" || command === "organize") && selectionRef) {
      operationId = randomUUID();
      operationSelectionRef = selectionRef;
      lastCardRequest = undefined;
      selectionTool = command === "organize" ? "request_organize_copy" : "request_vertical_copy";
      await call(selectionTool, { selectionRef, operationId }, command === "preview-lost");
    } else if (command === "card" || command === "revision") {
      const [x, y] = args.map(Number);
      if (args.length !== 2 || !Number.isFinite(x) || !Number.isFinite(y)) {
        console.log("請提供空白區域座標，例如 card 0 0。");
        continue;
      }
      if (command === "revision" && !appliedCardId) {
        console.log("請先建立 Card 並查詢 operation，確認 applied。");
        continue;
      }
      operationId = randomUUID();
      operationSelectionRef = undefined;
      const revision = command === "revision";
      lastCardRequest = {
        operationId, position: { x, y },
        card: {
          name: revision ? "Sample Card v2" : "Sample Card",
          title: revision ? "Forest trail" : "Mountain trail",
          description: revision ? "A fictional forest destination with more details." : "A fictional mountain destination.",
          buttonText: revision ? "View route" : "Explore",
          ...(revision ? { width: 400, imageHeight: 180, background: "#E7F5EC", buttonColor: "#166534", buttonWidth: "HUG" } : {})
        },
        ...(revision ? { revisionOf: appliedCardId } : {})
      };
      await call("request_card", lastCardRequest);
    } else if (command === "repeat" && lastCardRequest) {
      await call("request_card", lastCardRequest);
    } else if (command === "repeat" && operationId && operationSelectionRef) {
      await call(selectionTool, { selectionRef: operationSelectionRef, operationId });
    } else if (command === "auth") await auth();
    else if (command === "operation" && operationId) {
      const result = await call("get_operation", { operationId });
      if (result?.state === "applied" && result.card) appliedCardId = operationId;
    }
    else console.log("請先執行 selection 或 preview，或輸入 quit。");
  }
} finally {
  cli.close();
  await client.close();
}
