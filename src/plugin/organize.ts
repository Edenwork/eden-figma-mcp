import { organizeDepth, organizeLimit, type LayoutChange, type OrganizePlan, type OrganizeMeasurement } from "../shared/organize.js";
import { EdenError } from "../shared/protocol.js";

type SupportedNode = FrameNode | RectangleNode | TextNode | GroupNode | VectorNode | EllipseNode | LineNode;
type Container = FrameNode | GroupNode;
type Dimensions = { x: number; y: number; width: number; height: number };
type SourceNode = Dimensions & {
  node: SupportedNode;
  path: number[];
  name: string;
  type: SupportedNode["type"];
  children: SourceNode[];
  content: string;
  layout: string;
  frameLayout: string;
  opaqueVector: boolean;
};
export type Organization = { plan: OrganizePlan; source: SourceNode; snapshot: string; vectorImages: Map<SourceNode, Uint8Array> };
export type OrganizedCopy = { root: FrameNode; copies: Map<SourceNode, SupportedNode>; spacers: Map<SourceNode, Map<number, FrameNode>> };
const near = (a: number, b: number) => Math.abs(a - b) <= 0.01;
const unsupported = (message: string): never => { throw new EdenError("UNSUPPORTED_LAYOUT", message); };
const pathLabel = (path: number[]) => path.length ? path.map(index => index + 1).join(".") : "根框架";
const plainMixed = (value: unknown) => value === figma.mixed ? "mixed" : value;

// Native Figma getters can reject individual fields on imported nodes. Keep
// failure location actionable without returning node names or text content.
function readField<T>(field: string, read: () => T): T {
  try { return read(); }
  catch (error) {
    if (error instanceof EdenError) throw error;
    throw new EdenError("VERIFY_FAILED", "Figma 屬性讀取失敗：" + field);
  }
}
function atNode<T>(node: SceneNode, path: number[], read: () => T): T {
  try { return read(); }
  catch (error) {
    if (error instanceof EdenError && (error.code !== "VERIFY_FAILED" || error.message.startsWith("圖層 "))) throw error;
    const reason = error instanceof EdenError ? error.message : "無法分析節點";
    throw new EdenError("VERIFY_FAILED", "圖層 " + pathLabel(path) + "（" + node.type + "）：" + reason);
  }
}

function dimensions(node: SupportedNode): Dimensions {
  return { x: node.x, y: node.y, width: node.width, height: node.height };
}

function isContainer(node: SceneNode): node is Container {
  return node.type === "FRAME" || node.type === "GROUP";
}
function groupVisualSnapshot(node: GroupNode | FrameNode): string {
  return JSON.stringify({ visible: node.visible, locked: node.locked, rotation: node.rotation,
    opacity: node.opacity, blendMode: node.blendMode, effects: node.effects,
    exportSettings: node.exportSettings ?? [], boundVariables: node.boundVariables ?? {} });
}
function vectorSnapshot(node: VectorNode): string | null {
  // Imported vectors can reject either native geometry getter. Capture the
  // accessible network when possible; otherwise require a local PNG comparison.
  try {
    const network = JSON.stringify(node.vectorNetwork);
    if (network && network.length <= 100_000) return network;
  } catch { /* Native vector data may be inaccessible. */ }
  return null;
}
function contentSnapshot(node: SupportedNode, vectorData?: string | null): string {
  if (node.type === "GROUP") return groupVisualSnapshot(node);
  // Text is read strictly inside Figma for clone and source integrity verification.
  return JSON.stringify({
    type: node.type, visible: node.visible, locked: node.locked, rotation: node.rotation,
    opacity: node.opacity, blendMode: node.blendMode, fills: plainMixed(node.fills),
    strokes: node.strokes, strokeWeight: plainMixed(node.strokeWeight), strokeAlign: node.strokeAlign,
    effects: node.effects, styles: [plainMixed(node.fillStyleId), node.strokeStyleId, node.effectStyleId],
    boundVariables: node.boundVariables, exportSettings: node.exportSettings,
    radius: "cornerRadius" in node ? plainMixed(node.cornerRadius) : null,
    corners: "topLeftRadius" in node ? [node.topLeftRadius, node.topRightRadius, node.bottomLeftRadius, node.bottomRightRadius] : null,
    vector: node.type === "VECTOR" ? (vectorData === undefined ? vectorSnapshot(node) : vectorData) : null,
    arc: node.type === "ELLIPSE" ? node.arcData : null,
    clipsContent: node.type === "FRAME" ? node.clipsContent : null,
    text: node.type === "TEXT" ? {
      characters: node.characters, autoResize: node.textAutoResize, horizontal: node.textAlignHorizontal,
      vertical: node.textAlignVertical, segments: readField("getStyledTextSegments", () => node.getStyledTextSegments([
        "fontName", "fontSize", "fills", "lineHeight", "letterSpacing", "textCase", "textDecoration",
        "textStyleId", "fillStyleId", "hyperlink", "listOptions", "indentation"
      ]))
    } : null
  });
}

function frameLayoutSnapshot(node: SupportedNode): string {
  return JSON.stringify(node.type === "FRAME" ? {
    mode: node.layoutMode, wrap: node.layoutWrap, primary: node.primaryAxisAlignItems, counter: node.counterAxisAlignItems,
    primarySizing: node.primaryAxisSizingMode, counterSizing: node.counterAxisSizingMode,
    padding: [node.paddingTop, node.paddingRight, node.paddingBottom, node.paddingLeft],
    gap: node.itemSpacing, reverse: node.itemReverseZIndex, strokesIncluded: node.strokesIncludedInLayout,
    counterSpacing: node.counterAxisSpacing, counterContent: node.counterAxisAlignContent
  } : null);
}
function layoutSnapshot(node: SupportedNode): string {
  return JSON.stringify({
    horizontal: node.layoutSizingHorizontal, vertical: node.layoutSizingVertical,
    positioning: node.layoutPositioning, constraints: "constraints" in node ? node.constraints : null,
    minWidth: node.minWidth, maxWidth: node.maxWidth, minHeight: node.minHeight, maxHeight: node.maxHeight,
    frame: frameLayoutSnapshot(node)
  });
}

function capture(root: FrameNode): SourceNode {
  if (root.parent !== figma.currentPage) return unsupported("請選取目前頁面的頂層 Frame。");
  let count = 0;
  function visit(node: SceneNode, path: number[]): SourceNode {
    return atNode(node, path, () => {
    if (++count > organizeLimit || path.length > organizeDepth) return unsupported("選取範圍超出 " + organizeLimit + " 節點或 " + organizeDepth + " 層深度。");
    if (node.type !== "FRAME" && node.type !== "GROUP" && node.type !== "RECTANGLE" && node.type !== "TEXT" && node.type !== "VECTOR" && node.type !== "ELLIPSE" && node.type !== "LINE")
      return unsupported("圖層 " + pathLabel(path) + " 含不支援的節點類型 " + node.type);
    if (node.locked || !node.visible || ("isMask" in node && node.isMask) || (isContainer(node) && !near(node.rotation, 0)) ||
        ![node.x, node.y, node.width, node.height].every(Number.isFinite) || node.width < 0 || node.height < 0 || (node.type !== "LINE" && (node.width === 0 || node.height === 0)))
      return unsupported("圖層 " + pathLabel(path) + " 存在鎖定、隱藏、遮罩、旋轉或無效尺寸。");
    if (node.type === "TEXT" && (node.hasMissingFont || node.characters.length > 4096))
      return unsupported("圖層 " + pathLabel(path) + " 字型不足或文字超出本版安全範圍。");
    const children = isContainer(node) ? node.children.map((child, index) => visit(child, [...path, index])) : [];
    const vectorData = node.type === "VECTOR" ? vectorSnapshot(node) : undefined;
    return { node, path, name: node.name, type: node.type, ...dimensions(node), children, opaqueVector: node.type === "VECTOR" && vectorData === null,
      content: readField("contentSnapshot", () => contentSnapshot(node, vectorData)), layout: readField("layoutSnapshot", () => layoutSnapshot(node)), frameLayout: readField("frameLayoutSnapshot", () => frameLayoutSnapshot(node)) };
    });
  }
  return visit(root, []);
}

function snapshot(tree: SourceNode): string {
  function data(item: SourceNode): unknown {
    return { id: item.node.id, parent: item.node.parent?.id, name: item.name, type: item.type,
      x: item.x, y: item.y, width: item.width, height: item.height, content: item.content, layout: item.layout,
      children: item.children.map(data) };
  }
  return JSON.stringify(data(tree));
}
export function organizationUnchanged(organization: Organization): boolean {
  try {
    const root = organization.source.node;
    return root.type === "FRAME" && !root.removed && snapshot(capture(root)) === organization.snapshot;
  } catch { return false; }
}

function infer(frame: SourceNode, direction: LayoutChange["direction"]): LayoutChange | undefined {
  if (frame.children.some(child => child.opaqueVector || child.width <= 0 || child.height <= 0 || !near(child.node.rotation, 0) ||
      child.x < -0.01 || child.y < -0.01 || child.x + child.width > frame.width + 0.01 || child.y + child.height > frame.height + 0.01)) return;
  const vertical = direction === "VERTICAL";
  const start = (child: SourceNode) => vertical ? child.y : child.x;
  const size = (child: SourceNode) => vertical ? child.height : child.width;
  const cross = (child: SourceNode) => vertical ? child.x : child.y;
  const crossSize = (child: SourceNode) => vertical ? child.width : child.height;
  const ordered = frame.children.map((child, index) => ({ child, index })).sort((a, b) => start(a.child) - start(b.child));
  const first = ordered[0].child;
  const last = ordered[ordered.length - 1].child;
  const gaps = ordered.slice(1).map(({ child }, index) => start(child) - start(ordered[index].child) - size(ordered[index].child));
  if (gaps.some(gap => gap < -0.01)) return;
  const alignments = [
    { mode: "MIN" as const, anchor: (child: SourceNode) => cross(child) },
    { mode: "CENTER" as const, anchor: (child: SourceNode) => cross(child) + crossSize(child) / 2 },
    { mode: "MAX" as const, anchor: (child: SourceNode) => cross(child) + crossSize(child) }
  ];
  const aligned = alignments.find(({ anchor }) => ordered.every(({ child }) => near(anchor(child), anchor(first))));
  if (!aligned) return;
  const leading = start(first);
  const trailing = (vertical ? frame.height : frame.width) - start(last) - size(last);
  const crossLeading = Math.min(...ordered.map(({ child }) => cross(child)));
  const crossTrailing = (vertical ? frame.width : frame.height) - Math.max(...ordered.map(({ child }) => cross(child) + crossSize(child)));
  if ([leading, trailing, crossLeading, crossTrailing].some(value => value < -0.01)) return;
  const padding = (vertical ? [leading, crossTrailing, trailing, crossLeading] : [crossLeading, trailing, crossTrailing, leading])
    .map(value => Math.max(0, value)) as LayoutChange["padding"];
  const available = (vertical ? frame.width : frame.height) - crossLeading - crossTrailing;
  const fill = ordered.filter(({ child }) => near(crossSize(child), available) &&
    (child.node.type !== "TEXT" || (vertical && child.node.textAutoResize === "HEIGHT")) &&
    child.node.type !== "GROUP" && child.node.type !== "VECTOR" && child.node.type !== "ELLIPSE" && child.node.type !== "LINE" &&
    (child.node.type !== "FRAME" || child.node.layoutMode === "NONE")).map(({ index }) => index);
  const uniform = gaps.every(gap => near(gap, gaps[0]));
  const spacers = uniform ? undefined : gaps.flatMap((size, index) => size > 0.01 ? [{ before: ordered[index + 1].index, size }] : []);
  return { path: frame.path, direction, gap: uniform ? Math.max(0, gaps[0]) : 0, padding,
    order: ordered.map(({ index }) => index), fill, ...(aligned.mode !== "MIN" ? { alignment: aligned.mode } : {}),
    ...(spacers?.length ? { spacers } : {}) };
}
const generic = /^(?:frame|group|rectangle|text|vector|ellipse|line|container|untitled|框架|群組|矩形|文字|未命名)(?:[ _-]?\d+)?$/i;
const isGeneric = (name: string) => name.length <= 100 && generic.test(name);
function proposedName(item: SourceNode, change: LayoutChange | undefined): string {
  if (item.node.type === "RECTANGLE") {
    const fills = item.node.fills;
    return fills !== figma.mixed && fills.some(paint => paint.type === "IMAGE") ? "Image" : "Rectangle";
  }
  if (item.node.type === "VECTOR") return "Vector";
  if (item.node.type === "ELLIPSE") return "Ellipse";
  if (item.node.type === "LINE") return "Line";
  if (item.node.type === "TEXT") return typeof item.node.fontSize === "number" && item.node.fontSize >= 20 ? "Heading" : "Body Text";
  const mode = change?.direction ?? (item.node.type === "FRAME" ? item.node.layoutMode : "NONE");
  if (item.node.type === "GROUP" && !change) return "Content Group";
  return mode === "VERTICAL" ? "Vertical Stack" : mode === "HORIZONTAL" ? "Horizontal Row" : "Content Frame";
}

export function planOrganization(root: FrameNode): Organization {
  const source = capture(root);
  const name = root.name.replace(/(?: · Organized)+$/, "").slice(0, 85) + " · Organized";
  const plan: OrganizePlan = { x: root.x + root.width + 64, y: root.y, width: root.width, height: root.height,
    name, renames: [], layouts: [], retained: [] };
  function visit(item: SourceNode) {
    if (!isContainer(item.node)) return;
    const group = item.node.type === "GROUP";
    const parent = item.node.parent;
    const groupEligible = group && parent?.type === "FRAME" && parent.layoutMode === "NONE" &&
      item.node.opacity === 1 && item.node.effects.length === 0 && (item.node.exportSettings?.length ?? 0) === 0 &&
      readField("group.reactions", () => (item.node as GroupNode).reactions?.length ?? 0) === 0 && !Object.keys(item.node.boundVariables ?? {}).length;
    if (group && !groupEligible) plan.retained.push({ path: item.path, reason: "GROUP_RETAINED" });
    else if (item.node.type === "FRAME" && item.node.layoutMode !== "NONE") plan.retained.push({ path: item.path, reason: "EXISTING_LAYOUT" });
    else if (item.children.length < 2) plan.retained.push({ path: item.path, reason: "SINGLE_CHILD" });
    else {
      const horizontal = infer(item, "HORIZONTAL");
      const vertical = infer(item, "VERTICAL");
      if (!!horizontal === !!vertical) plan.retained.push({ path: item.path, reason: "AMBIGUOUS_LAYOUT" });
      else plan.layouts.push({ ...(horizontal ?? vertical)!, ...(group ? { convertGroup: true as const } : {}) });
    }
    item.children.forEach(visit);
    const used = new Set(item.children.filter(child => !isGeneric(child.name)).map(child => child.name.toLowerCase()));
    for (const child of item.children) {
      if (!isGeneric(child.name)) continue;
      const change = plan.layouts.find(layout => layout.path.join(".") === child.path.join("."));
      const base = proposedName(child, change);
      let candidate = base, suffix = 2;
      while (used.has(candidate.toLowerCase())) candidate = base + " " + suffix++;
      used.add(candidate.toLowerCase());
      if (candidate !== child.name) plan.renames.push({ path: child.path, from: child.name, to: candidate });
    }
  }
  visit(source);
  return { plan, source, snapshot: snapshot(source), vectorImages: new Map() };
}

function opaqueVectors(root: SourceNode): SourceNode[] {
  return [...(root.opaqueVector ? [root] : []), ...root.children.flatMap(opaqueVectors)];
}
export function hasOpaqueVectors(organization: Organization): boolean {
  return opaqueVectors(organization.source).length > 0;
}
async function vectorImage(node: SupportedNode, path: number[]): Promise<Uint8Array> {
  if (node.type !== "VECTOR" || node.width * node.height > 262_144)
    return unsupported("圖層 " + pathLabel(path) + " 向量視覺比對超出範圍。");
  try {
    const bytes = await node.exportAsync({ format: "PNG", constraint: { type: "SCALE", value: 1 } });
    if (!bytes.length || bytes.length > 1_048_576) throw new Error("image exceeds limit");
    return bytes;
  } catch {
    throw new EdenError("VERIFY_FAILED", "圖層 " + pathLabel(path) + " 無法完成本機向量視覺比對");
  }
}
export async function captureOpaqueVectors(organization: Organization) {
  const nodes = opaqueVectors(organization.source);
  if (nodes.length > 24) return unsupported("不可讀向量超過 24 個，請縮小範圍。");
  await Promise.all(nodes.map(async item => {
    organization.vectorImages.set(item, await vectorImage(item.node, item.path));
  }));
}
export async function verifyOpaqueVectors(organization: Organization, copy?: OrganizedCopy): Promise<boolean> {
  const comparisons = await Promise.all([...organization.vectorImages].map(async ([item, expected]) => {
    const node = copy ? copy.copies.get(item) : item.node;
    if (!node || node.removed) return false;
    const actual = await vectorImage(node, item.path);
    return actual.length === expected.length && actual.every((byte, index) => byte === expected[index]);
  }));
  return comparisons.every(Boolean);
}

export async function loadOrganizationFonts(organization: Organization) {
  const fonts = new Map<string, FontName>();
  function visit(item: SourceNode) {
    if (item.node.type === "TEXT") {
      const node = item.node;
      const names = node.fontName === figma.mixed ? node.getRangeAllFontNames(0, node.characters.length) : [node.fontName];
      for (const font of names) fonts.set(font.family + "\0" + font.style, { family: font.family, style: font.style });
    }
    item.children.forEach(visit);
  }
  visit(organization.source);
  await Promise.all([...fonts.values()].map(font => figma.loadFontAsync(font)));
}

export function organizeClone(root: FrameNode, organization: Organization): OrganizedCopy {
  const copies = new Map<SourceNode, SupportedNode>();
  const spacers = new Map<SourceNode, Map<number, FrameNode>>();
  function map(source: SourceNode, copy: SceneNode) {
    if (copy.type !== source.type || (copy.type !== "FRAME" && copy.type !== "GROUP" && copy.type !== "RECTANGLE" && copy.type !== "TEXT" && copy.type !== "VECTOR" && copy.type !== "ELLIPSE" && copy.type !== "LINE"))
      throw new EdenError("VERIFY_FAILED", "複製結構不符");
    copies.set(source, copy);
    if (isContainer(copy)) {
      if (copy.children.length !== source.children.length) throw new EdenError("VERIFY_FAILED", "複製子層數不符");
      source.children.forEach((child, index) => map(child, copy.children[index]));
    }
  }
  map(organization.source, root);
  const key = (path: number[]) => path.join(".");
  const nodeFor = (path: number[]) => [...copies.keys()].find(item => key(item.path) === key(path))!;
  for (const rename of organization.plan.renames) copies.get(nodeFor(rename.path))!.name = rename.to;
  root.name = organization.plan.name;
  // Work from descendants upward. On the outer frame conversion, explicitly
  // configure child sizing after moving children into their planned order.
  for (const change of [...organization.plan.layouts].sort((a, b) => b.path.length - a.path.length)) {
    const original = nodeFor(change.path);
    let frame = copies.get(original)!;
    if (change.convertGroup) {
      if (frame.type !== "GROUP" || frame.parent?.type !== "FRAME") throw new EdenError("VERIFY_FAILED", "群組父層已變更");
      const group = frame;
      const parent = group.parent as FrameNode;
      const replacement = figma.createFrame();
      try {
        replacement.fills = [];
        replacement.strokes = [];
        replacement.clipsContent = false;
        replacement.blendMode = group.blendMode;
        replacement.name = group.name;
        replacement.resizeWithoutConstraints(original.width, original.height);
        parent.insertChild(parent.children.indexOf(group), replacement);
        replacement.x = original.x;
        replacement.y = original.y;
        for (const child of original.children) {
          const node = copies.get(child)!;
          replacement.appendChild(node);
          node.x = child.x;
          node.y = child.y;
        }
        if (!group.removed) group.remove();
        copies.set(original, replacement);
        frame = replacement;
      } catch (error) {
        if (!replacement.removed) replacement.remove();
        throw error;
      }
    }
    if (frame.type !== "FRAME") throw new EdenError("VERIFY_FAILED", "排版容器不是 Frame");
    const ordered = change.order.map(index => ({ original: original.children[index], copy: copies.get(original.children[index])!, index }));
    const spacerMap = new Map<number, FrameNode>();
    spacers.set(original, spacerMap);
    for (const { copy, index } of ordered) {
      const spacing = change.spacers?.find(value => value.before === index);
      if (spacing) {
        const spacer = figma.createFrame();
        try {
          spacer.name = "Layout Spacer";
          spacer.fills = [];
          spacer.strokes = [];
          spacer.resizeWithoutConstraints(change.direction === "HORIZONTAL" ? spacing.size : 1,
            change.direction === "VERTICAL" ? spacing.size : 1);
          frame.appendChild(spacer);
          spacerMap.set(index, spacer);
        } catch (error) {
          if (!spacer.removed) spacer.remove();
          throw error;
        }
      }
      frame.appendChild(copy);
    }
    frame.layoutMode = change.direction;
    frame.layoutWrap = "NO_WRAP";
    frame.primaryAxisAlignItems = "MIN";
    frame.counterAxisAlignItems = change.alignment ?? "MIN";
    frame.primaryAxisSizingMode = "FIXED";
    frame.counterAxisSizingMode = "FIXED";
    [frame.paddingTop, frame.paddingRight, frame.paddingBottom, frame.paddingLeft] = change.padding;
    frame.itemSpacing = change.gap;
    frame.itemReverseZIndex = false;
    frame.strokesIncludedInLayout = false;
    frame.resizeWithoutConstraints(original.width, original.height);
    for (const { original: child, copy, index } of ordered) {
      copy.layoutPositioning = "AUTO";
      const fill = change.fill.includes(index);
      const text = copy.type === "TEXT" ? copy.textAutoResize : undefined;
      // Existing nested auto-layout frame's primary Hug mode is retained. Only
      // the dimensions controlled by the newly converted parent are set.
      if (copy.type !== "TEXT" && copy.type !== "GROUP" && !(copy.type === "FRAME" && copy.layoutMode !== "NONE" && child.node.type === "FRAME" && child.node.layoutMode !== "NONE")) {
        copy.layoutSizingHorizontal = "FIXED";
        copy.layoutSizingVertical = "FIXED";
        if (!near(copy.width, child.width) || !near(copy.height, child.height)) copy.resizeWithoutConstraints(child.width, child.height);
      }
      if (copy.type === "TEXT") {
        copy.layoutSizingHorizontal = text === "WIDTH_AND_HEIGHT" ? "HUG" : "FIXED";
        copy.layoutSizingVertical = text === "WIDTH_AND_HEIGHT" || text === "HEIGHT" ? "HUG" : "FIXED";
      }
      if (fill && change.direction === "VERTICAL") copy.layoutSizingHorizontal = "FILL";
      if (fill && change.direction === "HORIZONTAL") copy.layoutSizingVertical = "FILL";
    }
    for (const spacer of spacerMap.values()) {
      spacer.layoutPositioning = "AUTO";
      spacer.layoutSizingHorizontal = "FIXED";
      spacer.layoutSizingVertical = "FIXED";
    }
    frame.resizeWithoutConstraints(original.width, original.height);
  }
  root.x = organization.plan.x;
  root.y = organization.plan.y;
  return { root, copies, spacers };
}

export function measureOrganization(organization: Organization, result: OrganizedCopy): { measurement: OrganizeMeasurement; differences: string[] } {
  const { plan, source } = organization;
  const { root, copies, spacers } = result;
  const differences: string[] = [];
  const measurement: OrganizeMeasurement = { id: root.id, ...dimensions(root), nodeCount: 0, renamed: [], layouts: [] };
  function report(path: number[], reason: string) { differences.push("圖層 " + pathLabel(path) + "：" + reason); }
  function countNodes(node: SceneNode, depth: number) {
    if (++measurement.nodeCount > organizeLimit * 2 || depth > organizeDepth + 1)
      throw new EdenError("VERIFY_FAILED", "副本節點數或巢狀深度超出回讀範圍");
    if (isContainer(node)) for (const child of node.children) countNodes(child, depth + 1);
  }
  countNodes(root, 0);
  const pathEqual = (left: number[], right: number[]) => left.join(".") === right.join(".");
  function visit(item: SourceNode, parent?: SupportedNode) {
    const copy = copies.get(item)!;
    const change = plan.layouts.find(value => pathEqual(value.path, item.path));
    const rename = plan.renames.find(value => pathEqual(value.path, item.path));
    if (copy.removed || copy.id === item.node.id || copy.parent !== (parent ?? figma.currentPage)) {
      report(item.path, "副本節點已移除、替換或移動"); return;
    }
    const expectedName = item === source ? plan.name : rename?.to ?? item.name;
    const x = item === source ? plan.x : item.x, y = item === source ? plan.y : item.y;
    if (copy.name !== expectedName || !near(copy.x, x) || !near(copy.y, y) || !near(copy.width, item.width) || !near(copy.height, item.height))
      report(item.path, "名稱或幾何不符");
    if (change?.convertGroup && copy.type === "FRAME") {
      if (groupVisualSnapshot(copy) !== item.content || copy.fills === figma.mixed || copy.fills.length || copy.strokes.length || copy.clipsContent)
        report(item.path, "群組轉換樣式不符");
    } else if (contentSnapshot(copy, item.opaqueVector ? null : undefined) !== item.content) report(item.path, "內容或樣式不符");
    if (rename) measurement.renamed.push({ path: item.path, name: copy.name.slice(0, 100) });
    if (isContainer(copy)) {
      const expectedOrder = change?.order ?? item.children.map((_, index) => index);
      const spacerMap = spacers.get(item);
      const expectedChildren = expectedOrder.flatMap(index => {
        const spacer = spacerMap?.get(index);
        const child = copies.get(item.children[index])!;
        return spacer ? [spacer, child] : [child];
      });
      if (copy.children.length !== expectedChildren.length || copy.children.some((child, index) => child !== expectedChildren[index]))
        report(item.path, "子層順序或結構不符");
      if (change && copy.type === "FRAME") {
        const padding = [copy.paddingTop, copy.paddingRight, copy.paddingBottom, copy.paddingLeft] as LayoutChange["padding"];
        if (copy.layoutMode !== change.direction || copy.primaryAxisAlignItems !== "MIN" || copy.counterAxisAlignItems !== (change.alignment ?? "MIN") ||
            copy.layoutWrap !== "NO_WRAP" || copy.primaryAxisSizingMode !== "FIXED" || copy.counterAxisSizingMode !== "FIXED" || !near(copy.itemSpacing, change.gap) || padding.some((value, index) => !near(value, change.padding[index])))
          report(item.path, "Auto Layout 排版不符");
        if (copy.layoutMode === "VERTICAL" || copy.layoutMode === "HORIZONTAL") {
          measurement.layouts.push({ path: item.path, direction: copy.layoutMode, padding, gap: copy.itemSpacing,
            horizontal: copy.layoutSizingHorizontal, vertical: copy.layoutSizingVertical,
            ...(change.alignment ? { alignment: copy.counterAxisAlignItems as "MIN" | "CENTER" | "MAX" } : {}),
            ...(change.convertGroup ? { convertedGroup: true } : {}),
            ...(change.spacers ? { spacers: change.spacers.map(({ before, size }) => {
              const spacer = spacerMap?.get(before);
              if (!spacer || spacer.removed) throw new EdenError("VERIFY_FAILED", "間隔節點失效");
              const actual = change.direction === "HORIZONTAL" ? spacer.width : spacer.height;
              if (!near(actual, size) || spacer.fills === figma.mixed || spacer.fills.length || spacer.strokes.length ||
                  spacer.layoutSizingHorizontal !== "FIXED" || spacer.layoutSizingVertical !== "FIXED")
                report(item.path, "間隔節點不符");
              return { before, size: actual, ...dimensions(spacer) };
            }) } : {}),
            children: expectedOrder.map(index => {
              const child = copies.get(item.children[index])!;
              if (change.fill.includes(index) && (change.direction === "VERTICAL" ? child.layoutSizingHorizontal : child.layoutSizingVertical) !== "FILL")
                report(item.children[index].path, "Fill 模式不符");
              return { index, ...dimensions(child), horizontal: child.layoutSizingHorizontal, vertical: child.layoutSizingVertical };
            }) });
        }
      } else if (frameLayoutSnapshot(copy) !== item.frameLayout) report(item.path, "保留排版已變更");
      item.children.forEach(child => visit(child, copy));
    }
  }
  visit(source);
  if (!organizationUnchanged(organization)) differences.push("原稿已變更");
  return { measurement, differences };
}
