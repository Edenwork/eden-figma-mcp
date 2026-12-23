import { type CardPlan, type CardMeasurement } from "../shared/card.js";
import { EdenError } from "../shared/protocol.js";

export const cardFont: FontName = { family: "Inter", style: "Regular" };

function paint(hex: string): SolidPaint[] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [{ type: "SOLID", color: { r: (value >> 16) / 255, g: ((value >> 8) & 255) / 255, b: (value & 255) / 255 } }];
}
function fill(node: FrameNode | RectangleNode | TextNode): string | undefined {
  const paints = node.fills;
  if (paints === figma.mixed || paints.length !== 1 || paints[0].type !== "SOLID" ||
      paints[0].visible === false || (paints[0].opacity ?? 1) !== 1) return undefined;
  return "#" + [paints[0].color.r, paints[0].color.g, paints[0].color.b]
    .map(value => Math.round(value * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
}
function configureFrame(frame: FrameNode, padding: number, gap: number) {
  frame.layoutMode = "VERTICAL";
  frame.primaryAxisAlignItems = "MIN";
  frame.counterAxisAlignItems = "MIN";
  frame.paddingTop = frame.paddingRight = frame.paddingBottom = frame.paddingLeft = padding;
  frame.itemSpacing = gap;
  frame.clipsContent = false;
}

export function buildCard(root: FrameNode, plan: CardPlan, track: (node: SceneNode) => void) {
  const spec = plan.card;
  root.name = spec.name;
  root.resize(spec.width, 100);
  configureFrame(root, spec.padding, spec.gap);
  root.layoutSizingHorizontal = "FIXED";
  root.layoutSizingVertical = "HUG";
  root.fills = paint(spec.background);
  root.cornerRadius = spec.radius;
  const image = figma.createRectangle(); track(image);
  root.appendChild(image);
  image.name = "Image";
  image.resize(spec.width - 2 * spec.padding, spec.imageHeight);
  image.fills = paint(spec.imageColor);
  image.layoutSizingHorizontal = "FILL";
  image.layoutSizingVertical = "FIXED";
  function text(parent: FrameNode, name: string, value: string, size: number, color: string, horizontal: "FILL" | "HUG") {
    const node = figma.createText(); track(node);
    parent.appendChild(node);
    node.name = name;
    node.fontName = cardFont;
    node.fontSize = size;
    node.characters = value;
    node.fills = paint(color);
    node.textAutoResize = horizontal === "FILL" ? "HEIGHT" : "WIDTH_AND_HEIGHT";
    node.layoutSizingHorizontal = horizontal;
    node.layoutSizingVertical = "HUG";
  }
  text(root, "Title", spec.title, 20, spec.textColor, "FILL");
  text(root, "Description", spec.description, 14, spec.textColor, "FILL");
  const button = figma.createFrame(); track(button);
  root.appendChild(button);
  button.name = "Button";
  configureFrame(button, 12, 0);
  button.counterAxisAlignItems = "CENTER";
  button.fills = paint(spec.buttonColor);
  button.layoutSizingHorizontal = spec.buttonWidth;
  button.layoutSizingVertical = "HUG";
  text(button, "Label", spec.buttonText, 14, spec.buttonTextColor, "HUG");
  root.x = plan.position.x;
  root.y = plan.position.y;
}

function measure(node: FrameNode | RectangleNode | TextNode) {
  const fontName = node.type === "TEXT" ? node.fontName : figma.mixed;
  const fontSize = node.type === "TEXT" ? node.fontSize : figma.mixed;
  return { id: node.id, name: node.name, type: node.type, x: node.x, y: node.y,
    width: node.width, height: node.height, horizontal: node.layoutSizingHorizontal,
    vertical: node.layoutSizingVertical, fill: fill(node),
    ...(node.type === "TEXT" ? {
      text: node.characters,
      fontName: fontName === figma.mixed ? undefined : { family: fontName.family, style: fontName.style },
      fontSize: fontSize === figma.mixed ? undefined : fontSize,
      textAutoResize: node.textAutoResize
    } : {}) };
}
function cardNodes(root: FrameNode) {
  const [image, title, description, button] = root.children;
  if (root.children.length !== 4 || image?.type !== "RECTANGLE" || title?.type !== "TEXT" ||
      description?.type !== "TEXT" || button?.type !== "FRAME" ||
      button.children.length !== 1 || button.children[0].type !== "TEXT")
    throw new EdenError("VERIFY_FAILED", "Card 節點結構已變更");
  return [root, image, title, description, button, button.children[0]] as const;
}
export function readCard(root: FrameNode): CardMeasurement {
  const [, image, title, description, button, label] = cardNodes(root);
  if (typeof root.cornerRadius !== "number") throw new EdenError("VERIFY_FAILED", "Card 圓角為混合值");
  return { frame: measure(root), image: measure(image), title: measure(title), description: measure(description),
    button: measure(button), buttonLabel: measure(label), layoutMode: root.layoutMode,
    padding: [root.paddingTop, root.paddingRight, root.paddingBottom, root.paddingLeft],
    gap: root.itemSpacing, radius: root.cornerRadius,
    buttonLayoutMode: button.layoutMode, buttonPadding: [button.paddingTop, button.paddingRight, button.paddingBottom, button.paddingLeft],
    buttonGap: button.itemSpacing };
}
export function cardNodeIds(root: FrameNode): string[] {
  return cardNodes(root).map(node => node.id);
}

export function cardSnapshot(root: FrameNode): string {
  function inspect(node: SceneNode): unknown {
    return { id: node.id, parent: node.parent?.id, type: node.type, name: node.name,
      x: node.x, y: node.y, width: node.width, height: node.height, visible: node.visible, locked: node.locked,
      rotation: "rotation" in node ? node.rotation : null,
      opacity: "opacity" in node ? node.opacity : null,
      fills: "fills" in node ? node.fills : null, strokes: "strokes" in node ? node.strokes : null,
      effects: "effects" in node ? node.effects : null,
      horizontal: "layoutSizingHorizontal" in node ? node.layoutSizingHorizontal : null,
      vertical: "layoutSizingVertical" in node ? node.layoutSizingVertical : null,
      radius: "cornerRadius" in node ? node.cornerRadius : null,
      text: node.type === "TEXT" ? [node.characters, node.fontName, node.fontSize, node.textAutoResize, node.getStyledTextSegments(["fontName", "fontSize", "fills", "lineHeight", "letterSpacing", "textDecoration", "textCase"])] : null,
      layout: node.type === "FRAME" ? [node.layoutMode, node.primaryAxisAlignItems, node.counterAxisAlignItems,
        node.paddingTop, node.paddingRight, node.paddingBottom, node.paddingLeft, node.itemSpacing, node.clipsContent] : null,
      children: "children" in node ? node.children.map(inspect) : null };
  }
  return JSON.stringify(inspect(root));
}

export function cardDifferences(measurement: CardMeasurement, plan: CardPlan): string[] {
  const spec = plan.card;
  const { frame, image, title, description, button, buttonLabel } = measurement;
  const differences: string[] = [];
  const near = (a: number, b: number) => Math.abs(a - b) <= 0.01;
  const contentWidth = spec.width - 2 * spec.padding;
  if (frame.name !== spec.name || !near(frame.x, plan.position.x) || !near(frame.y, plan.position.y) ||
      !near(frame.width, spec.width) || frame.height > plan.reservedHeight ||
      measurement.layoutMode !== "VERTICAL" || measurement.padding.some(value => value !== spec.padding) ||
      measurement.gap !== spec.gap || measurement.radius !== spec.radius) differences.push("Card 框架排版或尺寸不符");
  const expectations = [
    [frame, "FIXED", "HUG", spec.background, undefined],
    [image, "FILL", "FIXED", spec.imageColor, undefined],
    [title, "FILL", "HUG", spec.textColor, spec.title],
    [description, "FILL", "HUG", spec.textColor, spec.description],
    [button, spec.buttonWidth, "HUG", spec.buttonColor, undefined],
    [buttonLabel, "HUG", "HUG", spec.buttonTextColor, spec.buttonText]
  ] as const;
  for (const [node, horizontal, vertical, color, text] of expectations) {
    if (node.horizontal !== horizontal || node.vertical !== vertical || node.fill !== color.toUpperCase() ||
        node.text !== text || node.width <= 0 || node.height <= 0) differences.push(node.type + " 屬性不符");
  }
  for (const [node, fontSize, autoResize] of [[title, 20, "HEIGHT"], [description, 14, "HEIGHT"], [buttonLabel, 14, "WIDTH_AND_HEIGHT"]] as const) {
    if (node.fontName?.family !== cardFont.family || node.fontName.style !== cardFont.style ||
        node.fontSize !== fontSize || node.textAutoResize !== autoResize) differences.push("文字字型或縮放模式不符");
  }
  if (measurement.buttonLayoutMode !== "VERTICAL" || measurement.buttonGap !== 0 ||
      measurement.buttonPadding.some(value => value !== 12) ||
      !near(button.height, buttonLabel.height + 24) || !near(buttonLabel.y, 12) ||
      !near(buttonLabel.x, (button.width - buttonLabel.width) / 2) ||
      (spec.buttonWidth === "HUG" && !near(button.width, buttonLabel.width + 24)))
    differences.push("按鈕排版不符");
  let y = spec.padding;
  for (const node of [image, title, description, button]) {
    if (!near(node.x, spec.padding) || !near(node.y, y) || node.width > contentWidth + 0.01 ||
        (node.horizontal === "FILL" && !near(node.width, contentWidth))) differences.push(node.type + " 幾何不符");
    y += node.height + spec.gap;
  }
  if (!near(image.height, spec.imageHeight) || !near(frame.height, y - spec.gap + spec.padding) ||
      buttonLabel.x < 0 || buttonLabel.y < 0 || buttonLabel.x + buttonLabel.width > button.width + 0.01 ||
      buttonLabel.y + buttonLabel.height > button.height + 0.01) differences.push("圖片或按鈕幾何不符");
  return differences;
}
