import { z } from "zod";
import { endpoint, request, response, paired, selection, operation } from "../shared/protocol.js";
const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const code = el<HTMLInputElement>("code");
const status = el("status"), pairing = el("pairing"), disconnect = el<HTMLButtonElement>("disconnect");
const summary = el("summary"), preview = el("preview"), approve = el<HTMLButtonElement>("approve"), cancel = el<HTMLButtonElement>("cancel");
let socket: WebSocket | undefined, operationId: string | undefined, pairedSession = false;
let pairingId: string;
let canvasReady = false;
let canvasTimer: ReturnType<typeof setTimeout> | undefined;
const send = (message: unknown) => parent.postMessage({ pluginMessage:message },"*");
function reset(message: string) {
  pairedSession = false; canvasReady = false; clearTimeout(canvasTimer); operationId = undefined; status.textContent = message;
  pairing.hidden = false; disconnect.hidden = true; summary.textContent = ""; preview.textContent = "";
  approve.hidden = cancel.hidden = true; send({type:"disconnected"});
}
el("connect").onclick = () => {
  if (socket || !/^\d{8}$/.test(code.value)) { status.textContent = "請輸入有效的八位數配對碼。"; return; }
  const secret = code.value; code.value = "";
  pairingId = String(Date.now());
  const ws = new WebSocket(endpoint); socket = ws;
  status.textContent = "連線中…"; pairing.hidden = true;
  ws.onopen = () => ws.send(JSON.stringify({version:1,requestId:pairingId,type:"pair",payload:{code:secret,pluginVersion:"0.1.0"}}));
  ws.onmessage = event => {
    let value: unknown;
    try { value = JSON.parse(event.data); } catch { ws.close(); return; }
    if (!pairedSession) {
      const result = paired.safeParse(value);
      if (!result.success || result.data.requestId !== pairingId) { ws.close(); return; }
      pairedSession = true;
      status.textContent = "已配對，正在連接畫布…";
      disconnect.hidden = false;
      canvasTimer = setTimeout(() => {
        if (!canvasReady) status.textContent = "已配對，但畫布通訊未回應";
      }, 5000);
      send({type:"connected"});
      return;
    }
    const result = request.safeParse(value);
    if (!result.success) { ws.close(); return; }
    send({type:"request",message:result.data});
  };
  ws.onclose = () => { if (socket === ws) { socket = undefined; reset("已斷線，請重新配對。"); } };
  ws.onerror = () => { ws.close(); };
};
disconnect.onclick = () => { reset("已斷線"); socket?.close(); };
const incoming = z.discriminatedUnion("type", [
  z.strictObject({type:z.literal("canvas_ready")}),
  z.strictObject({type:z.literal("response"),message:response}),
  z.strictObject({type:z.literal("selection"),data:selection.nullable()}),
  z.strictObject({type:z.literal("preview"),operation:operation.nullable()})
]);
window.onmessage = event => {
  if (!pairedSession || (event.source !== parent && event.source !== top && event.source !== null)) return;
  const parsed = incoming.safeParse(event.data?.pluginMessage);
  if (!parsed.success) return;
  const message = parsed.data;
  if (message.type === "canvas_ready") {
    canvasReady = true; clearTimeout(canvasTimer); status.textContent = "已連線";
  } else if (message.type === "response") { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message.message)); }
  else if (message.type === "selection") {
    const data = message.data;
    summary.textContent = data ? `${data.name}　${data.width} × ${data.height}\n${data.childCount} 個直接子層` : "請單選一個 Frame";
  } else {
    const op = message.operation;
    operationId = op?.state === "pending" ? op.operationId : undefined;
    approve.hidden = cancel.hidden = !operationId;
    const p = op?.plan;
    preview.textContent = op?.state === "pending" && p
      ? `來源：${p.source}\n副本：${p.name}\n位置：(${p.x}, ${p.y})\n垂直排列　${p.width} × ${p.height}\n間距 16　四邊內距 16\n120 秒內確認`
      : op ? `${op.state}\n${op.error?.message ?? ""}\n${op.differences?.join("\n") ?? ""}` : "";
  }
};
function decide(approved: boolean) {
  if (!pairedSession || !operationId) return;
  send({type:"decision",operationId,approve:approved});
  operationId = undefined; approve.hidden = cancel.hidden = true;
}
approve.onclick = () => decide(true);
cancel.onclick = () => decide(false);
