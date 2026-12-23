import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { Bridge } from "./bridge.js";
import { pluginVersion, commands, empty, errorInfo } from "../shared/protocol.js";
const bridge = new Bridge();
const server = new McpServer({ name: "eden-figma-mcp", version: pluginVersion });
const result = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data) }] });
server.registerTool("get_status", { description: "查看本機監聽及配對狀態", inputSchema: empty }, async () => result(bridge.status()));
for (const [name, description] of [
  ["get_selection", "讀取目前單一 Frame 摘要，取得 selectionRef"],
  ["request_vertical_copy", "預覽受限垂直副本；等待外掛確認。勿自動重送寫入"],
  ["request_card", "預覽建立或修訂 Card 副本；等待外掛確認，勿自動重送寫入"],
  ["request_organize_copy", "預覽選取 Frame 的智慧命名與巢狀 Auto Layout 整理副本，保留原稿；等待外掛確認，勿自動重送寫入"],
  ["get_operation", "用 operationId 查詢狀態並重新讀取畫布"]
] as const) {
  server.registerTool(name, { description, inputSchema: commands[name] }, async (args: unknown) => {
    try { return result(await bridge.call(name, args)); }
    catch (error) { return { ...result(errorInfo(error)), isError: true }; }
  });
}
try {
  await bridge.start();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  const close = () => { bridge.close(); process.exit(0); };
  transport.onclose = close;
  process.on("SIGINT", close); process.on("SIGTERM", close);
  process.stdin.on("end", close);
} catch (error) {
  console.error("Eden MCP 啟動失敗：", error instanceof Error ? error.message : error);
  process.exit(1);
}
