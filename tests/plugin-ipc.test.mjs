import { test } from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { readFile } from "node:fs/promises";

test("建置後的 Figma main 在停用動態程式碼的環境可完成握手及讀取", async () => {
  const messages = [];
  const figma = {
    showUI() {},
    ui: { postMessage(message) { messages.push(JSON.parse(JSON.stringify(message))); } },
    currentPage: { id: "page", selection: [], children: [] },
    on() {},
  };
  const source = await readFile("dist/plugin/main.js", "utf8");
  runInNewContext(source, { figma, __html__: "", setInterval() { return 1; }, clearInterval() {}, console }, {
    contextCodeGeneration: { strings: false, wasm: false }
  });
  // Create input records in the same context shape Figma supplies.
  figma.ui.onmessage({ type: "connected" });
  assert.ok(messages.some(message => message.type === "canvas_ready"));
  assert.ok(messages.some(message => message.type === "selection" && message.data === null));
  figma.ui.onmessage({
    type: "request",
    message: { version: 1, requestId: "read", type: "get_selection", payload: {} }
  });
  const reply = messages.find(message => message.type === "response");
  assert.equal(reply.message.requestId, "read");
  assert.equal(reply.message.payload.error.code, "INVALID_SELECTION");
  figma.ui.onmessage({
    type: "request",
    message: { version: 1, requestId: "card", type: "request_card", payload: {
      operationId: "card", position: { x: 0, y: 0 },
      card: { name: "Sample", title: "Title", description: "Description", buttonText: "Open" }
    } }
  });
  assert.equal(messages.find(message => message.type === "response" && message.message.requestId === "card").message.payload.data.state, "pending");
  assert.equal(figma.currentPage.children.length, 0);
  figma.ui.onmessage({ type: "decision", operationId: "card", approve: false });
  assert.equal(messages.at(-1).operation.state, "cancelled");
  await figma.ui.onmessage({
    type:"request",
    message:{version:1,requestId:"organize",type:"request_organize_copy",payload:{selectionRef:"missing",operationId:"organize"}}
  });
  assert.equal(messages.at(-1).message.payload.error.code,"STALE_SELECTION");
});
