import { z } from "zod";
import { request, errorInfo, id } from "../shared/protocol.js";
import { CanvasSession } from "./canvas.js";
figma.showUI(__html__, { width: 340, height: 430, themeColors: true });
const send = (message: unknown) => figma.ui.postMessage(message);
let connected = false;
const canvas = new CanvasSession(operation => send({ type:"preview", operation }));
const local = z.discriminatedUnion("type", [
  z.strictObject({type:z.literal("connected")}),
  z.strictObject({type:z.literal("disconnected")}),
  z.strictObject({type:z.literal("decision"),operationId:id,approve:z.boolean()}),
  z.strictObject({type:z.literal("request"),message:request})
]);
function summary() {
  if (!connected) return;
  try { send({ type:"selection", data: canvas.selection() }); }
  catch { send({ type:"selection", data:null }); }
}
figma.ui.onmessage = raw => {
  const parsed = local.safeParse(raw);
  if (!parsed.success) return;
  const message = parsed.data;
  if (message.type === "connected") { canvas.reset(); connected = true; send({ type:"canvas_ready" }); summary(); return; }
  if (message.type === "disconnected") { connected = false; canvas.reset(); return; }
  if (!connected) return;
  if (message.type === "decision") { void canvas.decide(message.operationId,message.approve); return; }
  const req = message.message;
  try {
    let data;
    if (req.type === "get_selection") data = canvas.selection();
    else if (req.type === "request_vertical_copy") data = canvas.request(req.payload.selectionRef,req.payload.operationId);
    else if (req.type === "request_card") data = canvas.requestCard(req.payload);
    else data = canvas.get(req.payload.operationId);
    send({ type:"response", message:{ version:1,requestId:req.requestId,type:"response",payload:{ok:true,data} } });
  } catch(error) {
    send({ type:"response",message:{version:1,requestId:req.requestId,type:"response",payload:{ok:false,error:errorInfo(error)}} });
  }
};
figma.on("selectionchange", () => { canvas.checkPending(); summary(); });
figma.on("currentpagechange", () => { canvas.checkPending(); summary(); });
const timer = setInterval(() => { if (connected) canvas.checkPending(); }, 250);
figma.on("close", () => { clearInterval(timer); canvas.reset(); });
