import { z } from "zod";
import { pluginVersion, endpoint, request, response, paired, selection, operation } from "../shared/protocol.js";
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
  ws.onopen = () => ws.send(JSON.stringify({version:1,requestId:pairingId,type:"pair",payload:{code:secret,pluginVersion:pluginVersion}}));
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
    const card = op?.cardPlan;
    const organized = op?.organizePlan;
    const at = (path: number[]) => path.length ? path.map(index => index + 1).join(".") : "根框架";
    preview.textContent = op?.state === "pending" && organized
      ? `整理副本：${organized.name}\n位置：(${organized.x}, ${organized.y})　${organized.width} × ${organized.height}\n命名變更 ${organized.renames.length} 項\n${organized.renames.map(item => at(item.path) + "　" + item.from + " → " + item.to).join("\n")}\n巢狀 Auto Layout ${organized.layouts.length} 項\n${organized.layouts.map(item => at(item.path) + "　" + item.direction + "，間距 " + item.gap + "，內距 " + item.padding.join("/") + "，Fill " + item.fill.length + " 項" + (item.convertGroup ? "，群組轉 Frame" : "") + (item.alignment ? "，對齊 " + item.alignment : "") + (item.spacers?.length ? "，透明間隔 " + item.spacers.length + " 個" : "")).join("\n")}\n保留原排列 ${organized.retained.length} 項\n${organized.retained.map(item => at(item.path) + "　" + ({ EXISTING_LAYOUT: "既有排版", SINGLE_CHILD: "不足兩個子層", AMBIGUOUS_LAYOUT: "不確定排列", GROUP_RETAINED: "群組保留" }[item.reason])).join("\n")}\n120 秒內確認`
      : op?.state === "pending" && card
      ? `Card：${card.card.name}\n${card.revisionOf ? "修訂操作：" + card.revisionOf : "新建"}\n位置：(${card.position.x}, ${card.position.y})\n標題：${card.card.title}\n描述：${card.card.description}\n按鈕：${card.card.buttonText}\n框架 Fixed / Hug，${card.card.width} px\n圖片 Fill / Fixed，${card.card.imageHeight} px\n文字 Fill / Hug，按鈕 ${card.card.buttonWidth} / Hug\n間距 ${card.card.gap}，內距 ${card.card.padding}，圓角 ${card.card.radius}\n背景 ${card.card.background}，圖片 ${card.card.imageColor}\n文字 ${card.card.textColor}，按鈕 ${card.card.buttonColor}，標籤 ${card.card.buttonTextColor}\n保留高度 ${card.reservedHeight} px，120 秒內確認`
      : op?.state === "pending" && p
      ? `來源：${p.source}\n副本：${p.name}\n位置：(${p.x}, ${p.y})\n垂直排列　${p.width} × ${p.height}\n間距 16　四邊內距 16\n120 秒內確認`
      : op ? `${op.state}\n${op.organized ? `\n${op.organized.width} × ${op.organized.height}\n${op.organized.nodeCount} 個節點　${op.organized.layouts.length} 個新排版` : ""}${op.card ? `\n${op.card.frame.width} × ${op.card.frame.height}\n${op.card.frame.horizontal} / ${op.card.frame.vertical}\n按鈕 ${op.card.button.horizontal} / ${op.card.button.vertical}` : ""}\n${op.error?.message ?? ""}\n${op.differences?.join("\n") ?? ""}` : "";
  }
};
function decide(approved: boolean) {
  if (!pairedSession || !operationId) return;
  send({type:"decision",operationId,approve:approved});
  operationId = undefined; approve.hidden = cancel.hidden = true;
}
approve.onclick = () => decide(true);
cancel.onclick = () => decide(false);
