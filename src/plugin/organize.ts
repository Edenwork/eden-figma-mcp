import { organizeDepth, organizeLimit, type LayoutChange, type OrganizePlan, type OrganizeMeasurement } from "../shared/organize.js";
import { EdenError } from "../shared/protocol.js";

type SupportedNode = FrameNode | RectangleNode | TextNode;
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
};
export type Organization = { plan: OrganizePlan; source: SourceNode; snapshot: string };
export type OrganizedCopy = { root: FrameNode; copies: Map<SourceNode, SupportedNode> };
const near = (a: number, b: number) => Math.abs(a - b) <= 0.01;
const unsupported = (message: string): never => { throw new EdenError("UNSUPPORTED_LAYOUT", message); };
const pathLabel = (path: number[]) => path.length ? path.map(index => index + 1).join(".") : "根框架";
const plainMixed = (value: unknown) => value === figma.mixed ? "mixed" : value;

function dimensions(node: SupportedNode): Dimensions {
  return { x: node.x, y: node.y, width: node.width, height: node.height };
}

function contentSnapshot(node: SupportedNode): string {
  // Text is read strictly inside Figma for clone and source integrity verification.
  return JSON.stringify({
    type: node.type, visible: node.visible, locked: node.locked, rotation: node.rotation,
    opacity: node.opacity, blendMode: node.blendMode, fills: plainMixed(node.fills),
    strokes: node.strokes, strokeWeight: plainMixed(node.strokeWeight), strokeAlign: node.strokeAlign,
    effects: node.effects, styles: [plainMixed(node.fillStyleId), node.strokeStyleId, node.effectStyleId],
    boundVariables: node.boundVariables, exportSettings: node.exportSettings,
    radius: node.type !== "TEXT" ? [plainMixed(node.cornerRadius), node.topLeftRadius, node.topRightRadius, node.bottomLeftRadius, node.bottomRightRadius] : null,
    clipsContent: node.type === "FRAME" ? node.clipsContent : null,
    text: node.type === "TEXT" ? {
      characters: node.characters, autoResize: node.textAutoResize, horizontal: node.textAlignHorizontal,
      vertical: node.textAlignVertical, segments: node.getStyledTextSegments([
        "fontName", "fontSize", "fills", "lineHeight", "letterSpacing", "textCase", "textDecoration",
        "textStyleId", "fillStyleId", "hyperlink", "listOptions", "indentation"
      ])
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
    positioning: node.layoutPositioning, constraints: node.constraints,
    minWidth: node.minWidth, maxWidth: node.maxWidth, minHeight: node.minHeight, maxHeight: node.maxHeight,
    frame: frameLayoutSnapshot(node)
  });
}

function capture(root: FrameNode): SourceNode {
  if (root.parent !== figma.currentPage) return unsupported("請選取目前頁面的頂層 Frame。");
  let count = 0;
  function visit(node: SceneNode, path: number[]): SourceNode {
    if (++count > organizeLimit || path.length > organizeDepth) return unsupported("選取範圍超出 24 節點或五層深度。");
    if (node.type !== "FRAME" && node.type !== "RECTANGLE" && node.type !== "TEXT")
      return unsupported("圖層 " + pathLabel(path) + " 含不支援的節點類型 " + node.type);
    if (node.locked || !node.visible || node.isMask || !near(node.rotation, 0) ||
        ![node.x, node.y, node.width, node.height].every(Number.isFinite) || node.width <= 0 || node.height <= 0)
      return unsupported("圖層 " + pathLabel(path) + " 存在鎖定、隱藏、遮罩、旋轉或無效尺寸。");
    if (node.type === "TEXT" && (node.hasMissingFont || node.characters.length > 4096))
      return unsupported("圖層 " + pathLabel(path) + " 字型不足或文字超出本版安全範圍。");
    const children = node.type === "FRAME" ? node.children.map((child, index) => visit(child, [...path, index])) : [];
    for (const child of children) {
      if (child.x < -0.01 || child.y < -0.01 || child.x + child.width > node.width + 0.01 || child.y + child.height > node.height + 0.01)
        return unsupported("圖層 " + pathLabel(child.path) + " 超出父 Frame。");
    }
    return { node, path, name: node.name, type: node.type, ...dimensions(node), children,
      content: contentSnapshot(node), layout: layoutSnapshot(node), frameLayout: frameLayoutSnapshot(node) };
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
  const vertical = direction === "VERTICAL";
  const start = (child: SourceNode) => vertical ? child.y : child.x;
  const size = (child: SourceNode) => vertical ? child.height : child.width;
  const cross = (child: SourceNode) => vertical ? child.x : child.y;
  const crossSize = (child: SourceNode) => vertical ? child.width : child.height;
  const ordered = frame.children.map((child, index) => ({ child, index })).sort((a, b) => start(a.child) - start(b.child));
  const first = ordered[0].child;
  const last = ordered[ordered.length - 1].child;
  const gap = start(ordered[1].child) - start(first) - size(first);
  if (gap < -0.01 || ordered.some(({ child }, index) =>
    !near(cross(child), cross(first)) ||
    (index > 0 && !near(start(child) - start(ordered[index - 1].child) - size(ordered[index - 1].child), gap)))) return;
  const leading = start(first);
  const trailing = (vertical ? frame.height : frame.width) - start(last) - size(last);
  const crossLeading = cross(first);
  const crossTrailing = (vertical ? frame.width : frame.height) - Math.max(...ordered.map(({ child }) => cross(child) + crossSize(child)));
  if ([leading, trailing, crossLeading, crossTrailing].some(value => value < -0.01)) return;
  const padding = (vertical ? [leading, crossTrailing, trailing, crossLeading] : [crossLeading, trailing, crossTrailing, leading])
    .map(value => Math.max(0, value)) as LayoutChange["padding"];
  const available = (vertical ? frame.width : frame.height) - crossLeading - crossTrailing;
  // Fill only where all geometry matches the full cross-axis extent. Respect text
  // auto-resize and existing layout sizing to avoid changing semantic sizing.
  const fill = ordered.filter(({ child }) => near(crossSize(child), available) &&
    (child.node.type !== "TEXT" || (vertical && child.node.textAutoResize === "HEIGHT")) &&
    (child.node.type !== "FRAME" || child.node.layoutMode === "NONE")).map(({ index }) => index);
  return { path: frame.path, direction, gap: Math.max(0, gap), padding, order: ordered.map(({ index }) => index), fill };
}
const generic = /^(?:frame|rectangle|text|框架|矩形|文字)(?:[ _-]?\d+)?$/i;
const isGeneric = (name: string) => name.length <= 100 && generic.test(name);
function proposedName(item: SourceNode, change: LayoutChange | undefined): string {
  if (item.node.type === "RECTANGLE") return "Rectangle";
  if (item.node.type === "TEXT") return typeof item.node.fontSize === "number" && item.node.fontSize >= 20 ? "Heading" : "Body Text";
  const mode = change?.direction ?? item.node.layoutMode;
  return mode === "VERTICAL" ? "Vertical Stack" : mode === "HORIZONTAL" ? "Horizontal Row" : "Content Frame";
}

export function planOrganization(root: FrameNode): Organization {
  const source = capture(root);
  const name = root.name.slice(0, 85) + " · Organized";
  const plan: OrganizePlan = { x: root.x + root.width + 64, y: root.y, width: root.width, height: root.height,
    name, renames: [], layouts: [], retained: [] };
  function visit(item: SourceNode) {
    if (item.node.type !== "FRAME") return;
    if (item.node.layoutMode !== "NONE") plan.retained.push({ path: item.path, reason: "EXISTING_LAYOUT" });
    else if (item.children.length < 2) plan.retained.push({ path: item.path, reason: "SINGLE_CHILD" });
    else {
      const horizontal = infer(item, "HORIZONTAL");
      const vertical = infer(item, "VERTICAL");
      if (!!horizontal === !!vertical) plan.retained.push({ path: item.path, reason: "AMBIGUOUS_LAYOUT" });
      else plan.layouts.push((horizontal ?? vertical)!);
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
  return { plan, source, snapshot: snapshot(source) };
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
  function map(source: SourceNode, copy: SceneNode) {
    if (copy.type !== source.type || (copy.type !== "FRAME" && copy.type !== "RECTANGLE" && copy.type !== "TEXT"))
      throw new EdenError("VERIFY_FAILED", "複製結構不符");
    copies.set(source, copy);
    if (copy.type === "FRAME") {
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
    const frame = copies.get(original)! as FrameNode;
    const ordered = change.order.map(index => ({ original: original.children[index], copy: copies.get(original.children[index])!, index }));
    for (const { copy } of ordered) frame.appendChild(copy);
    frame.layoutMode = change.direction;
    frame.layoutWrap = "NO_WRAP";
    frame.primaryAxisAlignItems = "MIN";
    frame.counterAxisAlignItems = "MIN";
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
      if (copy.type !== "TEXT" && !(copy.type === "FRAME" && copy.layoutMode !== "NONE" && child.node.type === "FRAME" && child.node.layoutMode !== "NONE")) {
        copy.layoutSizingHorizontal = "FIXED";
        copy.layoutSizingVertical = "FIXED";
        copy.resizeWithoutConstraints(child.width, child.height);
      }
      if (copy.type === "TEXT") {
        copy.layoutSizingHorizontal = text === "WIDTH_AND_HEIGHT" ? "HUG" : "FIXED";
        copy.layoutSizingVertical = text === "WIDTH_AND_HEIGHT" || text === "HEIGHT" ? "HUG" : "FIXED";
      }
      if (fill && change.direction === "VERTICAL") copy.layoutSizingHorizontal = "FILL";
      if (fill && change.direction === "HORIZONTAL") copy.layoutSizingVertical = "FILL";
    }
    frame.resizeWithoutConstraints(original.width, original.height);
  }
  root.x = organization.plan.x;
  root.y = organization.plan.y;
  return { root, copies };
}

export function measureOrganization(organization: Organization, result: OrganizedCopy): { measurement: OrganizeMeasurement; differences: string[] } {
  const { plan, source } = organization;
  const { root, copies } = result;
  const differences: string[] = [];
  const measurement: OrganizeMeasurement = { id: root.id, ...dimensions(root), nodeCount: copies.size, renamed: [], layouts: [] };
  function report(path: number[], reason: string) { differences.push("圖層 " + pathLabel(path) + "：" + reason); }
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
    if (contentSnapshot(copy) !== item.content) report(item.path, "內容或樣式不符");
    if (rename) measurement.renamed.push({ path: item.path, name: copy.name.slice(0, 100) });
    if (copy.type === "FRAME") {
      const expectedOrder = change?.order ?? item.children.map((_, index) => index);
      const expectedChildren = expectedOrder.map(index => copies.get(item.children[index]));
      if (copy.children.length !== expectedChildren.length || copy.children.some((child, index) => child !== expectedChildren[index]))
        report(item.path, "子層順序或結構不符");
      if (change) {
        const padding = [copy.paddingTop, copy.paddingRight, copy.paddingBottom, copy.paddingLeft] as LayoutChange["padding"];
        if (copy.layoutMode !== change.direction || copy.primaryAxisAlignItems !== "MIN" || copy.counterAxisAlignItems !== "MIN" ||
            copy.layoutWrap !== "NO_WRAP" || copy.primaryAxisSizingMode !== "FIXED" || copy.counterAxisSizingMode !== "FIXED" || !near(copy.itemSpacing, change.gap) || padding.some((value, index) => !near(value, change.padding[index])))
          report(item.path, "Auto Layout 排版不符");
        if (copy.layoutMode === "VERTICAL" || copy.layoutMode === "HORIZONTAL") {
          measurement.layouts.push({ path: item.path, direction: copy.layoutMode, padding, gap: copy.itemSpacing,
            horizontal: copy.layoutSizingHorizontal, vertical: copy.layoutSizingVertical,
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
