import { setTimeout, clearTimeout, setInterval, clearInterval } from "node:timers";
import { createServer } from "node:http";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { WebSocket, WebSocketServer } from "ws";
import { clearPairing, newPairing } from "./pair-file.js";
import { pluginVersion, pair, request, response, selection, operation, EdenError, type Command } from "../shared/protocol.js";

export class Bridge {
  private http = createServer((_, res) => { res.writeHead(404); res.end(); });
  private ws = new WebSocketServer({ noServer: true, maxPayload: 131072 });
  private client?: WebSocket;
  private code?: ReturnType<typeof newPairing>;
  private failures = 0;
  private timer?: ReturnType<typeof setInterval>;
  private sockets = new Set<WebSocket>();
  private waiting = new Map<string, { command: Command; resolve: (value: unknown) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  async start() {
    this.http.on("upgrade", (req, socket, head) => {
      if (req.url !== "/eden" || !["127.0.0.1:38471", "localhost:38471"].includes(req.headers.host ?? "") || this.client || this.sockets.size >= 4) {
        socket.destroy(); return;
      }
      this.ws.handleUpgrade(req, socket, head, ws => this.accept(ws));
    });
    await new Promise<void>((resolve, reject) => {
      this.http.once("error", reject);
      this.http.listen(38471, "127.0.0.1", resolve);
    });
    this.rotate();
    this.timer = setInterval(() => {
      if (!this.client && (!this.code || this.code.expires < Date.now())) this.rotate();
    }, 1000);
  }
  private rotate() { this.code = newPairing(); this.failures = 0; }
  status() { return { listener: this.http.listening, paired: !!this.client, pluginVersion: this.client ? pluginVersion : null }; }
  private accept(ws: WebSocket) {
    this.sockets.add(ws);
    const timeout = setTimeout(() => { if (ws !== this.client) ws.close(1008); }, 5000);
    ws.on("error", () => ws.terminate());
    ws.on("message", raw => {
      const bytes = Array.isArray(raw) ? raw.reduce((total, part) => total + part.byteLength, 0) : raw.byteLength;
      if (ws !== this.client && bytes > 16384) { ws.close(1008); return; }
      let value: unknown;
      try { value = JSON.parse(raw.toString()); } catch { ws.close(1008); return; }
      if (ws !== this.client) {
        const parsed = pair.safeParse(value);
        if (!parsed.success || !this.code || this.client || this.failures >= 5 || Date.now() >= this.code.expires ||
          !timingSafeEqual(Buffer.from(parsed.data.payload.code), Buffer.from(this.code.code))) {
          this.failures++; ws.close(1008, "配對失敗"); return;
        }
        clearTimeout(timeout);
        this.client = ws; this.code = undefined; clearPairing();
        for (const other of this.sockets) if (other !== ws) other.close(1008);
        ws.send(JSON.stringify({ version: 1, requestId: parsed.data.requestId, type: "paired", payload: {} }));
        return;
      }
      const parsed = response.safeParse(value);
      if (!parsed.success) { ws.close(1008); return; }
      const pending = this.waiting.get(parsed.data.requestId);
      if (!pending) return;
      this.waiting.delete(parsed.data.requestId); clearTimeout(pending.timer);
      if (parsed.data.payload.ok) {
        const schema = pending.command === "get_selection" ? selection : operation;
        const validated = schema.safeParse(parsed.data.payload.data);
        if (validated.success) pending.resolve(validated.data);
        else pending.reject(new EdenError("VERIFY_FAILED", "外掛回應與工具契約不符"));
      }
      else {
        const error = parsed.data.payload.error;
        pending.reject(new EdenError(error.code, error.message, error.nextAction));
      }
    });
    ws.on("close", () => {
      clearTimeout(timeout); this.sockets.delete(ws);
      if (this.client !== ws) return;
      this.client = undefined;
      this.failPending();
      if (this.http.listening) this.rotate();
    });
  }
  private failPending() {
    for (const pending of this.waiting.values()) {
      clearTimeout(pending.timer);
      pending.reject(new EdenError("NOT_CONNECTED", "連線中斷，操作結果可能未知", "先檢查畫布，重新配對後再讀取。"));
    }
    this.waiting.clear();
  }
  call(type: Command, payload: unknown): Promise<unknown> {
    const client = this.client;
    if (!client || client.readyState !== WebSocket.OPEN) throw new EdenError("UNPAIRED", "尚未配對", "請在外掛貼上本機配對碼。");
    const message = request.parse({ version: 1, requestId: randomUUID(), type, payload });
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(message.requestId);
        reject(new EdenError("TIMEOUT", "未收到回應，操作結果可能未知", "先呼叫 get_operation 或檢查畫布；勿重送寫入。"));
      }, 5000);
      this.waiting.set(message.requestId, { command: type, resolve, reject, timer });
      client.send(JSON.stringify(message), error => {
        if (error) client.terminate();
      });
    });
  }
  close() {
    clearInterval(this.timer); this.http.close();
    this.failPending(); for (const socket of this.sockets) socket.terminate();
    this.ws.close(); clearPairing();
  }
}
