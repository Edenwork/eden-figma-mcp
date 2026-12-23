import { EdenError, errorInfo, type Operation, type Plan } from "../shared/protocol.js";
import { type CardInput, type CardPlan } from "../shared/card.js";
import { buildCard, cardFont, cardSnapshot, cardNodeIds, readCard, cardDifferences } from "./card.js";
import { planOrganization, organizationUnchanged, loadOrganizationFonts, organizeClone, measureOrganization, hasOpaqueVectors, captureOpaqueVectors, verifyOpaqueVectors, type Organization, type OrganizedCopy } from "./organize.js";
const near = (a: number, b: number) => Math.abs(a - b) <= 0.01;
const fail = (code: string, message: string): never => { throw new EdenError(code, message); };
function selected(): FrameNode {
  const nodes = figma.currentPage.selection;
  if (nodes.length !== 1 || nodes[0].type !== "FRAME") return fail("INVALID_SELECTION", "請單選一個 Frame。");
  return nodes[0];
}
function style(node: FrameNode | RectangleNode) {
  return { fills: node.fills === figma.mixed ? "mixed" : node.fills, strokes: node.strokes,
    effects: node.effects, strokeWeight: node.strokeWeight === figma.mixed ? "mixed" : node.strokeWeight, strokeAlign: node.strokeAlign, opacity: node.opacity, blendMode: node.blendMode, cornerRadius: node.cornerRadius === figma.mixed ? "mixed" : node.cornerRadius };
}
function geometry(node: SceneNode) {
  return { id: node.id, name: node.name, x: node.x, y: node.y, width: node.width, height: node.height, rotation: "rotation" in node ? node.rotation : null, locked: node.locked, visible: node.visible };
}
function snapshot(frame: FrameNode): string {
  return JSON.stringify({ page: figma.currentPage.id, parent: frame.parent?.id, ...geometry(frame),
    layoutMode: frame.layoutMode, clipsContent: frame.clipsContent, style: style(frame), children: frame.children.map(node => ({
      ...geometry(node), type: node.type, mask: "isMask" in node ? node.isMask : false,
      style: node.type === "RECTANGLE" ? style(node) : null
    })) });
}
function background(frame: FrameNode) {
  const fills = frame.fills;
  if (fills === figma.mixed) return "mixed" as const;
  if (!fills.length) return "none" as const;
  if (fills.length !== 1 || fills[0].type !== "SOLID" || fills[0].visible === false) return "complex" as const;
  const paint = fills[0];
  return { color: "#" + [paint.color.r, paint.color.g, paint.color.b].map(v => Math.round(v * 255).toString(16).padStart(2,"0")).join("").toUpperCase(), opacity: (paint.opacity ?? 1) * frame.opacity };
}
function createPlan(frame: FrameNode): Plan {
  if (frame.parent !== figma.currentPage || frame.locked || !frame.visible || !near(frame.rotation,0) ||
      frame.layoutMode !== "NONE" || frame.isMask || !near(frame.width,320) || !near(frame.height,160) ||
      frame.children.length !== 2) return fail("UNSUPPORTED_LAYOUT", "僅支援頂層未鎖定、無旋轉、320 × 160 的普通 Frame。");
  const bg = background(frame);
  if (typeof bg === "string" || bg.color !== "#FFFFFF" || !near(bg.opacity,1))
    return fail("UNSUPPORTED_LAYOUT", "來源須為不透明白底。");
  const children = [...frame.children].sort((a,b) => a.y-b.y);
  for (const [index, child] of children.entries()) {
    if (child.type !== "RECTANGLE" || child.isMask || child.locked || !child.visible ||
        !near(child.rotation,0) || !near(child.x,16) || !near(child.y,16+72*index) ||
        !near(child.width,288) || !near(child.height,56))
      return fail("UNSUPPORTED_LAYOUT", "子層須為符合測試幾何的兩個可見未鎖定矩形。");
  }
  const plan: Plan = { source:frame.name, name:"Eden MCP Test", x:frame.x+384, y:frame.y, width:320,height:160,gap:16,padding:16 };
  checkSpace(plan, frame.id);
  return plan;
}
function checkSpace(plan: { x: number; y: number; width: number; height: number }, ignoreId?: string, useRenderBounds = false) {
  for (const node of figma.currentPage.children) {
    if (node.id === ignoreId) continue;
    const bounds = (useRenderBounds && "absoluteRenderBounds" in node ? node.absoluteRenderBounds : null) ?? node.absoluteBoundingBox;
    if (bounds && bounds.x < plan.x+plan.width && bounds.x+bounds.width > plan.x &&
        bounds.y < plan.y+plan.height && bounds.y+bounds.height > plan.y)
      fail("TARGET_OCCUPIED", "目標區域已被占用。");
  }
}
type BaseEntry = { input: string; operation: Operation; expires: number; copy?: FrameNode };
type VerticalEntry = BaseEntry & { kind: "vertical"; source: FrameNode; original: string };
type CardEntry = BaseEntry & { kind: "card"; page: PageNode; selection: string; source?: FrameNode; original?: string; sourceIds?: string[]; approving?: boolean; generatedIds?: string[] };
type OrganizeEntry = BaseEntry & { kind: "organize"; page: PageNode; organization: Organization; preparing?: boolean; approving?: boolean; applying?: boolean; result?: OrganizedCopy };
type RecordEntry = VerticalEntry | CardEntry | OrganizeEntry;
function selectionIds() { return JSON.stringify(figma.currentPage.selection.map(node => node.id).sort()); }
function cardSourceUnchanged(entry: CardEntry): boolean {
  const source = entry.source;
  if (!source || source.removed || source.parent !== entry.page) return false;
  try {
    return JSON.stringify(cardNodeIds(source)) === JSON.stringify(entry.sourceIds) && cardSnapshot(source) === entry.original;
  } catch {
    return false;
  }
}
function organizeSpace(organization: Organization, copy?: FrameNode) {
  const { plan, source } = organization;
  const bounds = (copy ?? source.node).absoluteRenderBounds;
  const target = copy && bounds ? bounds : bounds ? {
    x: plan.x + bounds.x - source.x, y: plan.y + bounds.y - source.y,
    width: bounds.width, height: bounds.height
  } : plan;
  checkSpace(target, copy?.id, true);
}
function cardSpace(plan: CardPlan) {
  checkSpace({ ...plan.position, width: plan.card.width, height: plan.reservedHeight });
}
export class CanvasSession {
  private ref?: { id: string; frame: FrameNode; snapshot: string };
  private sequence = 0;
  private entries = new Map<string, RecordEntry>();
  constructor(private notify: (operation: Operation | null) => void) {}
  reset() { this.ref = undefined; this.entries.clear(); this.notify(null); }
  selection() {
    const frame = selected();
    const current = snapshot(frame);
    if (!this.ref || this.ref.snapshot !== current || this.ref.frame !== frame) this.ref = { id: "s" + (++this.sequence), frame, snapshot: current };
    return { selectionRef:this.ref.id, name:frame.name,width:frame.width,height:frame.height, background:background(frame),childCount:frame.children.length };
  }
  private current(entry: RecordEntry) {
    if (entry.operation.state !== "pending" || (entry.kind === "organize" && entry.applying)) return;
    try {
      if (Date.now() >= entry.expires) throw new EdenError("TIMEOUT", "預覽已逾期");
      if (entry.kind === "card") {
        if (figma.currentPage !== entry.page || selectionIds() !== entry.selection ||
            (entry.source && !cardSourceUnchanged(entry)))
          throw new EdenError("STALE_SELECTION", "頁面、選取或修訂來源已變更");
        cardSpace(entry.operation.cardPlan!);
        return;
      }
      if (entry.kind === "organize") {
        if (figma.currentPage !== entry.page || figma.currentPage.selection.length !== 1 ||
            figma.currentPage.selection[0].id !== entry.organization.source.node.id ||
            !organizationUnchanged(entry.organization))
          throw new EdenError("STALE_SELECTION", "頁面、選取或來源已變更");
        organizeSpace(entry.organization);
        return;
      }
      if (selected().id !== entry.source.id || snapshot(entry.source) !== entry.original) throw new EdenError("STALE_SELECTION","來源或選取已變更");
      checkSpace(entry.operation.plan!, entry.source.id);
    } catch(error) {
      entry.operation = { ...entry.operation, state: Date.now() >= entry.expires ? "expired" : "cancelled", error:errorInfo(error) };
      this.notify(entry.operation);
    }
  }
  checkPending() { for (const entry of this.entries.values()) this.current(entry); }
  request(selectionRef: string, operationId: string): Operation {
    const existing = this.entries.get(operationId);
    if (existing) {
      if (existing.kind !== "vertical" || existing.input !== selectionRef) return fail("CONFLICT","此操作 ID 已用於另一個選取。");
      return this.get(operationId);
    }
    this.checkPending();
    if ([...this.entries.values()].some(entry => entry.operation.state === "pending")) return fail("CONFLICT","已有待確認操作。");
    if (!this.ref || this.ref.id !== selectionRef || selected().id !== this.ref.frame.id || snapshot(this.ref.frame) !== this.ref.snapshot)
      return fail("STALE_SELECTION","選取快照已失效，請重新讀取。");
    const frame = this.ref.frame;
    const operation: Operation = { operationId, state:"pending", plan:createPlan(frame) };
    const entry: VerticalEntry = { kind:"vertical", input:selectionRef, source:frame, original:this.ref.snapshot, operation, expires:Date.now()+120000 };
    this.entries.set(operationId,entry); this.notify(operation);
    return operation;
  }
  async requestOrganize(selectionRef: string, operationId: string): Promise<Operation> {
    const existing = this.entries.get(operationId);
    if (existing) {
      if (existing.kind !== "organize" || existing.input !== selectionRef) return fail("CONFLICT", "此操作 ID 已用於其他輸入。");
      return this.getVerified(operationId);
    }
    this.checkPending();
    if ([...this.entries.values()].some(entry => entry.operation.state === "pending")) return fail("CONFLICT", "已有待確認操作。");
    if (!this.ref || this.ref.id !== selectionRef || selected().id !== this.ref.frame.id ||
        snapshot(this.ref.frame) !== this.ref.snapshot) return fail("STALE_SELECTION", "選取快照已失效，請重新讀取。");
    const organization = planOrganization(this.ref.frame);
    organizeSpace(organization);
    const operation: Operation = { operationId, state: "pending", organizePlan: organization.plan };
    const entry: OrganizeEntry = { kind: "organize", input: selectionRef, operation, organization,
      page: figma.currentPage, expires: Date.now() + 120000, preparing: hasOpaqueVectors(organization) };
    this.entries.set(operationId, entry);
    try {
      if (entry.preparing) await captureOpaqueVectors(organization);
      if (this.entries.get(operationId) !== entry) return { operationId, state: "unknown" };
      entry.preparing = false;
      this.current(entry);
      if (entry.operation.state === "pending") this.notify(entry.operation);
      return entry.operation;
    } catch (error) {
      if (this.entries.get(operationId) === entry) {
        entry.preparing = false;
        entry.operation = { ...entry.operation, state: "failed", error: errorInfo(error) };
        this.notify(entry.operation);
        return entry.operation;
      }
      return { operationId, state: "unknown" };
    }
  }
  async getVerified(operationId: string): Promise<Operation> {
    const entry = this.entries.get(operationId);
    const operation = this.get(operationId);
    if (entry?.kind !== "organize" || operation.state !== "applied" || !entry.result || !hasOpaqueVectors(entry.organization)) return operation;
    try {
      const [source, copy] = await Promise.all([verifyOpaqueVectors(entry.organization), verifyOpaqueVectors(entry.organization, entry.result)]);
      if (this.entries.get(operationId) !== entry) return { operationId, state: "unknown" };
      const latest = this.get(operationId);
      return { ...latest, sourceUnchanged: latest.sourceUnchanged && source, differences: [
        ...(latest.differences ?? []), ...(!source ? ["原稿向量視覺已變更"] : []), ...(!copy ? ["副本向量視覺已變更"] : [])
      ] };
    } catch (error) {
      return { ...operation, state: "unknown", error: errorInfo(error) };
    }
  }
  private async approveOrganize(entry: OrganizeEntry) {
    if (entry.approving || entry.preparing) return;
    entry.approving = true;
    const { operationId } = entry.operation;
    try {
      await loadOrganizationFonts(entry.organization);
      if (hasOpaqueVectors(entry.organization) && !await verifyOpaqueVectors(entry.organization))
        throw new EdenError("STALE_SELECTION", "來源向量視覺已變更");
      if (this.entries.get(operationId) !== entry) return;
      this.current(entry);
      if (entry.operation.state !== "pending") return;
      entry.applying = true;
      const source = entry.organization.source.node;
      if (source.type !== "FRAME") throw new EdenError("VERIFY_FAILED", "來源類型變更");
      entry.copy = source.clone();
      entry.result = organizeClone(entry.copy, entry.organization);
      organizeSpace(entry.organization, entry.copy);
      if (hasOpaqueVectors(entry.organization)) {
        const [sourceMatches, copyMatches] = await Promise.all([verifyOpaqueVectors(entry.organization), verifyOpaqueVectors(entry.organization, entry.result)]);
        if (this.entries.get(operationId) !== entry) return;
        if (!sourceMatches || !copyMatches) throw new EdenError("VERIFY_FAILED", "向量視覺與原稿快照不符");
      }
      const { differences } = measureOrganization(entry.organization, entry.result);
      if (differences.length) {
        entry.operation.differences = differences;
        throw new EdenError("VERIFY_FAILED", "整理副本實際結果與預覽不符");
      }
      entry.applying = false;
      entry.operation.state = "applied";
    } catch (error) {
      if (this.entries.get(operationId) !== entry) return;
      if (!entry.applying) this.current(entry);
      entry.applying = false;
      if (!["pending", "failed"].includes(entry.operation.state)) return;
      entry.operation = { ...entry.operation, state: "failed", error: errorInfo(error) };
      try { if (entry.copy && !entry.copy.removed) entry.copy.remove(); }
      catch { entry.operation.state = "unknown"; }
    }
    if (this.entries.get(operationId) === entry) this.notify(this.get(operationId));
  }
  requestCard(input: CardInput): Operation {
    const serialized = JSON.stringify(input);
    const existing = this.entries.get(input.operationId);
    if (existing) {
      if (existing.kind !== "card" || existing.input !== serialized) return fail("CONFLICT", "此操作 ID 已用於其他輸入。");
      return this.get(input.operationId);
    }
    this.checkPending();
    if ([...this.entries.values()].some(entry => entry.operation.state === "pending")) return fail("CONFLICT", "已有待確認操作。");
    let source: FrameNode | undefined;
    if (input.revisionOf) {
      const previous = this.entries.get(input.revisionOf);
      if (previous?.kind !== "card" || previous.operation.state !== "applied" ||
          !previous.copy || previous.copy.removed || previous.page !== figma.currentPage ||
          previous.copy.parent !== figma.currentPage)
        return fail("STALE_SELECTION", "修訂來源須為本次配對且位於目前頁面的已建立 Card。");
      if (JSON.stringify(cardNodeIds(previous.copy)) !== JSON.stringify(previous.generatedIds))
        return fail("STALE_SELECTION", "修訂來源已替換節點。");
      source = previous.copy;
    }
    const plan: CardPlan = { position: input.position, card: input.card, revisionOf: input.revisionOf, reservedHeight: 1200 };
    cardSpace(plan);
    const operation: Operation = { operationId: input.operationId, state: "pending", cardPlan: plan };
    const entry: CardEntry = { kind: "card", input: serialized, operation, expires: Date.now() + 120000,
      page: figma.currentPage, selection: selectionIds(), source, sourceIds: source && cardNodeIds(source), original: source && cardSnapshot(source) };
    this.entries.set(input.operationId, entry);
    this.notify(operation);
    return operation;
  }
  private async approveCard(entry: CardEntry) {
    if (entry.approving) return;
    entry.approving = true;
    const operationId = entry.operation.operationId;
    const created: SceneNode[] = [];
    try {
      await figma.loadFontAsync(cardFont);
      if (this.entries.get(operationId) !== entry) return;
      this.current(entry);
      if (entry.operation.state !== "pending") return;
      entry.operation.state = "failed";
      const root = figma.createFrame();
      created.push(root);
      entry.copy = root;
      buildCard(root, entry.operation.cardPlan!, node => created.push(node));
      entry.generatedIds = created.map(node => node.id);
      const differences = cardDifferences(readCard(root), entry.operation.cardPlan!);
      if (entry.source && !cardSourceUnchanged(entry)) differences.push("修訂來源已變更");
      if (differences.length) {
        entry.operation.differences = differences;
        throw new EdenError("VERIFY_FAILED", "Card 實際量測與預覽不符");
      }
      entry.operation.state = "applied";
    } catch (error) {
      if (this.entries.get(operationId) !== entry) return;
      this.current(entry);
      if (!["pending", "failed"].includes(entry.operation.state)) return;
      entry.operation = { ...entry.operation, state: "failed", error: errorInfo(error) };
      for (const node of created.reverse()) {
        try { if (!node.removed) node.remove(); }
        catch { entry.operation.state = "unknown"; }
      }
    }
    if (this.entries.get(operationId) === entry) this.notify(this.get(operationId));
  }
  decide(operationId: string, approve: boolean) {
    const entry = this.entries.get(operationId);
    if (!entry) return;
    this.current(entry);
    if (entry.operation.state !== "pending" || (entry.kind === "organize" && (entry.preparing || entry.applying))) return;
    if (!approve) {
      entry.operation = { ...entry.operation,state:"cancelled" }; this.notify(entry.operation); return;
    }
    if (entry.kind === "card") return this.approveCard(entry);
    if (entry.kind === "organize") return this.approveOrganize(entry);
    // Consume approval before cloning; only this newly created reference may be removed.
    entry.operation.state = "failed";
    try {
      const plan = createPlan(entry.source);
      const copy = entry.source.clone();
      entry.copy = copy;
      copy.name = plan.name; copy.x = plan.x; copy.y = plan.y;
      for (const child of [...copy.children].sort((a,b) => a.y-b.y)) copy.appendChild(child);
      copy.layoutMode = "VERTICAL";
      copy.primaryAxisSizingMode = "FIXED"; copy.counterAxisSizingMode = "FIXED";
      copy.primaryAxisAlignItems = "MIN"; copy.counterAxisAlignItems = "MIN";
      copy.paddingTop = copy.paddingRight = copy.paddingBottom = copy.paddingLeft = 16; copy.itemSpacing = 16;
      copy.resize(320,160);
      for (const child of copy.children) { if (child.type !== "RECTANGLE") throw Error("unexpected clone child"); child.layoutAlign = "INHERIT"; child.layoutGrow = 0; child.resize(288,56); }
      copy.x = plan.x; copy.y = plan.y;
      entry.operation.state = "applied";
      const verified = this.get(operationId);
      if (verified.differences?.length) {
        entry.operation.error = { code:"VERIFY_FAILED",message:"副本與預期有落差",nextAction:"檢查副本與原稿。" };
      }
    } catch (error) {
      entry.operation = { ...entry.operation,state:"failed",error:errorInfo(error) };
      try { if (entry.copy && !entry.copy.removed) entry.copy.remove(); }
      catch { entry.operation.state = "unknown"; }
    }
    this.notify(this.get(operationId));
  }
  get(operationId: string): Operation {
    const entry = this.entries.get(operationId);
    if (!entry) return { operationId,state:"unknown" };
    this.current(entry);
    if (entry.operation.state !== "applied" || !entry.copy) return entry.operation;
    const copy = entry.copy;
    if (entry.kind === "card") {
      if (copy.removed || copy.parent !== figma.currentPage || entry.page !== figma.currentPage)
        return { operationId, state: "unknown" };
      try {
        if (JSON.stringify(cardNodeIds(copy)) !== JSON.stringify(entry.generatedIds))
          throw new EdenError("VERIFY_FAILED", "Card 節點已替換");
        const card = readCard(copy);
        const differences = cardDifferences(card, entry.operation.cardPlan!);
        const sourceUnchanged = entry.source ? cardSourceUnchanged(entry) : undefined;
        if (sourceUnchanged === false) differences.push("修訂來源已變更");
        const spec = entry.operation.cardPlan!.card;
        for (const [node, expected] of [[card.title, spec.title], [card.description, spec.description], [card.buttonLabel, spec.buttonText]] as const) {
          if (node.text !== expected) {
            delete node.text;
            differences.push("文字節點已變更");
          }
        }
        return { ...entry.operation, card, sourceUnchanged, differences };
      } catch (error) {
        return { ...entry.operation, differences: ["Card 結構無法回讀"], error: errorInfo(error) };
      }
    }
    if (entry.kind === "organize") {
      if (!entry.result || copy.removed || copy.parent !== figma.currentPage || entry.page !== figma.currentPage)
        return { operationId, state: "unknown" };
      try {
        const { measurement, differences } = measureOrganization(entry.organization, entry.result);
        return { ...entry.operation, organized: measurement, sourceUnchanged: organizationUnchanged(entry.organization), differences };
      } catch (error) {
        return { ...entry.operation, differences: ["整理副本無法回讀"], error: errorInfo(error) };
      }
    }
    if (copy.removed || entry.source.removed || copy.parent !== figma.currentPage) return { operationId,state:"unknown" };
    const differences: string[] = [];
    const sourceUnchanged = snapshot(entry.source) === entry.original;
    const measurement = { id:copy.id,name:copy.name,width:copy.width,height:copy.height,layoutMode:copy.layoutMode,
      padding:[copy.paddingTop,copy.paddingRight,copy.paddingBottom,copy.paddingLeft] as [number,number,number,number],
      gap:copy.itemSpacing,childCount:copy.children.length,
      childPositions:copy.children.map(child => [child.x,child.y] as [number,number]),
      childSizes:copy.children.map(child => [child.width,child.height] as [number,number]) };
    if (!sourceUnchanged) differences.push("原稿已變更");
    if (copy.name !== "Eden MCP Test" || copy.layoutMode !== "VERTICAL" || !near(copy.width,320) || !near(copy.height,160) ||
        !near(copy.x,entry.operation.plan!.x) || !near(copy.y,entry.operation.plan!.y) || copy.children.length !== 2 ||
        measurement.padding.some(value => !near(value,16)) || !near(copy.itemSpacing,16) ||
        copy.primaryAxisSizingMode !== "FIXED" || copy.counterAxisSizingMode !== "FIXED" ||
        copy.primaryAxisAlignItems !== "MIN" || copy.counterAxisAlignItems !== "MIN") differences.push("副本排版或幾何不符");
    const originals = [...entry.source.children].sort((a,b) => a.y-b.y);
    if (copy.clipsContent !== entry.source.clipsContent || JSON.stringify(style(copy)) !== JSON.stringify(style(entry.source))) differences.push("背景或樣式不符");
    copy.children.forEach((child,index) => {
      const original = originals[index];
      if (!near(child.x,16) || !near(child.y,16+72*index) || !near(child.width,288) || !near(child.height,56) ||
          child.type !== "RECTANGLE" || original?.type !== "RECTANGLE" || child.id === original.id ||
          child.name !== original.name || JSON.stringify(style(child)) !== JSON.stringify(style(original))) differences.push("子層 " + (index+1) + " 不符");
    });
    return { ...entry.operation, sourceUnchanged, copy:measurement, differences };
  }
}
