import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const bundle = await build({ stdin: { contents: 'export { CanvasSession } from "./src/plugin/canvas.ts"; export { cardInput } from "./src/shared/card.ts"; export { operation } from "./src/shared/protocol.ts";', resolveDir: process.cwd() }, bundle: true, format: "esm", platform: "node", write: false });
const { CanvasSession, cardInput, operation } = await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].text).toString("base64"));

function fixture() {
  const page = { id: "page", children: [], selection: [] };
  let sequence = 0;
  const created = [];
  function create(type) {
    let fixedWidth = 100, fixedHeight = 100, x = 0, y = 0, fontName;
    const node = {
      id: String(++sequence), type, name: type, parent: page, visible: true, locked: false, rotation: 0, opacity: 1,
      strokes: [], effects: [], fills: [], cornerRadius: 0, children: [],
      layoutSizingHorizontal: "FIXED", layoutSizingVertical: "FIXED",
      paddingTop: 0, paddingBottom: 0, paddingLeft: 0, paddingRight: 0, itemSpacing: 0,
      get width() {
        if (this.layoutSizingHorizontal === "FILL") return this.parent.width - this.parent.paddingLeft - this.parent.paddingRight;
        if (this.layoutSizingHorizontal === "HUG") {
          if (type === "TEXT") return this.characters.length * 7;
          return Math.max(0, ...this.children.map(child => child.width)) + this.paddingLeft + this.paddingRight;
        }
        return fixedWidth;
      },
      get height() {
        if (this.layoutSizingVertical === "HUG") {
          if (type === "TEXT") return Math.max(1, Math.ceil(this.characters.length * 7 / this.width)) * 18;
          return this.paddingTop + this.paddingBottom + this.children.reduce((sum, child) => sum + child.height, 0) + Math.max(0, this.children.length - 1) * this.itemSpacing;
        }
        return fixedHeight;
      },
      get x() {
        if (this.parent === page) return x;
        return this.parent.counterAxisAlignItems === "CENTER" ? (this.parent.width - this.width) / 2 : this.parent.paddingLeft;
      },
      set x(value) { x = value; },
      get y() {
        if (this.parent === page) return y;
        const index = this.parent.children.indexOf(this);
        return this.parent.paddingTop + this.parent.children.slice(0, index).reduce((sum, child) => sum + child.height + this.parent.itemSpacing, 0);
      },
      set y(value) { y = value; },
      get absoluteBoundingBox() { return { x: this.x, y: this.y, width: this.width, height: this.height }; },
      getStyledTextSegments() { return []; },
      get fontName() { return fontName; },
      set fontName(value) { fontName = { ...value, nativeMetadata: true }; },
      resize(w, h) { fixedWidth = w; fixedHeight = h; },
      appendChild(child) {
        child.parent.children = child.parent.children.filter(value => value !== child);
        child.parent = this;
        this.children.push(child);
      },
      remove() {
        for (const child of [...this.children]) child.remove();
        this.parent.children = this.parent.children.filter(value => value !== this);
        this.removed = true;
      }
    };
    created.push(node);
    page.children.push(node);
    return node;
  }
  const notifications = [];
  globalThis.figma = { currentPage: page, mixed: Symbol("mixed"), loadFontAsync: async () => {},
    createFrame: () => create("FRAME"), createRectangle: () => create("RECTANGLE"), createText: () => create("TEXT") };
  return { page, created, notifications, session: new CanvasSession(op => notifications.push(op)) };
}
function input(operationId = "card", options = {}) {
  return cardInput.parse({ operationId, position: { x: 1000, y: 0 },
    card: { name: "Sample", title: "Mountain", description: "A fictional card.", buttonText: "Explore" }, ...options });
}

test("Card 契約、預覽、確認、實測替身、修訂與跨工具去重", async () => {
  const { session, page, created } = fixture();
  const request = input();
  assert.equal(cardInput.safeParse({ ...request, approve: true }).success, false);
  assert.equal(cardInput.safeParse({ ...request, card: { ...request.card, width: 10 } }).success, false);
  assert.equal(session.requestCard(request).state, "pending");
  assert.equal(created.length, 0);
  assert.throws(() => session.request("s1", request.operationId), { code: "CONFLICT" });
  assert.throws(() => session.requestCard(input("other")), { code: "CONFLICT" });
  await Promise.all([session.decide("card", true), session.decide("card", true)]);
  const first = session.get("card");
  assert.equal(first.state, "applied");
  assert.deepEqual(first.differences, []);
  assert.deepEqual(first.card.title.fontName, { family: "Inter", style: "Regular" });
  assert.ok(operation.safeParse(JSON.parse(JSON.stringify(first))).success);
  assert.equal(first.card.frame.horizontal, "FIXED");
  assert.equal(first.card.frame.vertical, "HUG");
  assert.equal(first.card.image.horizontal, "FILL");
  assert.equal(first.card.button.horizontal, "FILL");
  assert.equal(created.length, 6);
  assert.equal(session.requestCard(request).state, "applied");
  assert.throws(() => session.requestCard({ ...request, position: { x: 2000, y: 0 } }), { code: "CONFLICT" });
  const revised = input("revision", { revisionOf: "card", position: { x: 1500, y: 0 },
    card: { ...request.card, width: 400, title: "New title", background: "#123456", buttonWidth: "HUG" } });
  session.requestCard(revised);
  await session.decide("revision", true);
  const second = session.get("revision");
  assert.equal(second.state, "applied");
  assert.deepEqual(second.differences, []);
  assert.equal(second.sourceUnchanged, true);
  assert.equal(second.card.button.horizontal, "HUG");
  assert.equal(second.card.title.text, "New title");
  assert.equal(second.card.frame.fill, "#123456");
  assert.deepEqual(session.get("card"), first);
  assert.equal(page.children.length, 2);
  page.children[0].children[1].characters = "external text";
  const changed = session.get("card");
  assert.ok(changed.differences.length);
  assert.equal(changed.card.title.text, undefined);
  assert.equal(session.get("revision").sourceUnchanged, false);
});

test("Card 取消、過期、頁面/選取/占用改變、斷線及非同步字型競態", async () => {
  for (const action of ["cancel", "expiry", "selection", "page", "occupied", "disconnect"]) {
    const { session, page, created } = fixture();
    let resolveFont;
    figma.loadFontAsync = () => new Promise(resolve => { resolveFont = resolve; });
    session.requestCard(input());
    const pending = session.decide("card", true);
    const now = Date.now;
    try {
      if (action === "cancel") session.decide("card", false);
      if (action === "expiry") Date.now = () => now() + 121000;
      if (action === "selection") page.selection = [{ id: "selection" }];
      if (action === "page") figma.currentPage = { id: "other", children: [], selection: [] };
      if (action === "occupied") page.children.push({ id: "blocker", absoluteBoundingBox: { x: 1000, y: 0, width: 1, height: 1 } });
      if (action === "disconnect") session.reset();
      resolveFont();
      await pending;
      assert.ok(["cancelled", "expired", "unknown"].includes(session.get("card").state), action);
      assert.equal(created.length, 0, action);
    } finally { Date.now = now; }
  }
});

test("Card 字型失敗、建置失敗清理、修訂來源變更及跨配對拒絕", async () => {
  const { session, page } = fixture();
  figma.loadFontAsync = async () => { throw Error("missing font"); };
  session.requestCard(input());
  await session.decide("card", true);
  assert.equal(session.get("card").state, "failed");
  assert.equal(page.children.length, 0);
  figma.loadFontAsync = async () => {};
  const createText = figma.createText;
  figma.createText = () => { throw Error("creation failed"); };
  session.requestCard(input("failure"));
  await session.decide("failure", true);
  assert.equal(session.get("failure").state, "failed");
  assert.equal(page.children.length, 0);
  figma.createText = createText;
  session.requestCard(input("original"));
  await session.decide("original", true);
  const revision = input("revision", { revisionOf: "original", position: { x: 1500, y: 0 } });
  session.requestCard(revision);
  page.children[0].children[1].characters = "changed";
  await session.decide("revision", true);
  assert.equal(session.get("revision").state, "cancelled");
  assert.equal(page.children.length, 1);
  session.reset();
  assert.throws(() => session.requestCard(revision), { code: "STALE_SELECTION" });
});
