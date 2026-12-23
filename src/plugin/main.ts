import { z } from "zod";
import { request, errorInfo, id, operation as operationSchema, selection as selectionSchema, EdenError } from "../shared/protocol.js";
import { CanvasSession } from "./canvas.js";
figma.showUI(__html__, { width: 340, height: 430, themeColors: true });
// Figma IPC uses its own object transfer. Send plain JSON data so optional fields
// and native API objects have the same representation as the WebSocket contract.
const send = (message: unknown) => figma.ui.postMessage(JSON.parse(JSON.stringify(message)));
function validate<T>(schema: z.ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (parsed.success) return parsed.data;
  const fields = parsed.error.issues.map(issue => issue.path.join(".") || "root").join(", ");
  throw new EdenError("VERIFY_FAILED", "畫布回讀資料不符合契約：" + fields, "檢查畫布及操作狀態，勿重送寫入。");
}
let connected = false;
const canvas = new CanvasSession(operation => {
  try {
    send({ type:"preview", operation: operation && validate(operationSchema, operation) });
  } catch (error) {
    if (operation) send({ type:"preview", operation: { operationId: operation.operationId, state: "unknown", error: errorInfo(error) } });
  }
});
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
figma.ui.onmessage = async raw => {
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
    else if (req.type === "request_organize_copy") data = await canvas.requestOrganize(req.payload.selectionRef, req.payload.operationId);
    else if (req.type === "request_card") data = canvas.requestCard(req.payload);
    else data = await canvas.getVerified(req.payload.operationId);
    const validated = req.type === "get_selection" ? validate(selectionSchema, data) : validate(operationSchema, data);
    send({ type:"response", message:{ version:1,requestId:req.requestId,type:"response",payload:{ok:true,data:validated} } });
  } catch(error) {
    send({ type:"response",message:{version:1,requestId:req.requestId,type:"response",payload:{ok:false,error:errorInfo(error)}} });
  }
};
figma.on("selectionchange", () => { canvas.checkPending(); summary(); });
figma.on("currentpagechange", () => { canvas.checkPending(); summary(); });
const timer = setInterval(() => { if (connected) canvas.checkPending(); }, 250);
figma.on("close", () => { clearInterval(timer); canvas.reset(); });
