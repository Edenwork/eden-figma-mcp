import { z } from "zod";

const color = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
const coordinate = z.number().min(-1_000_000).max(1_000_000);
const identifier = z.string().min(1).max(128);
const position = z.strictObject({ x: coordinate, y: coordinate });

export const cardSpec = z.strictObject({
  name: z.string().min(1).max(80),
  title: z.string().min(1).max(80),
  description: z.string().min(1).max(240),
  buttonText: z.string().min(1).max(32),
  width: z.number().int().min(256).max(640).default(320),
  imageHeight: z.number().int().min(64).max(240).default(144),
  padding: z.number().int().min(8).max(32).default(16),
  gap: z.number().int().min(4).max(32).default(12),
  radius: z.number().int().min(0).max(32).default(12),
  background: color.default("#FFFFFF"),
  imageColor: color.default("#DCE6F5"),
  textColor: color.default("#172033"),
  buttonColor: color.default("#2563EB"),
  buttonTextColor: color.default("#FFFFFF"),
  buttonWidth: z.enum(["HUG", "FILL"]).default("FILL")
});

export const cardInput = z.strictObject({
  operationId: identifier,
  position,
  card: cardSpec,
  revisionOf: identifier.optional()
});
export const cardPlan = z.strictObject({
  position, card: cardSpec, revisionOf: identifier.optional(),
  reservedHeight: z.literal(1200)
});

const sizing = z.enum(["FIXED", "HUG", "FILL"]);
const nodeMeasurement = z.strictObject({
  id: identifier, name: z.string(), type: z.enum(["FRAME","RECTANGLE","TEXT"]),
  x: z.number(), y: z.number(), width: z.number(), height: z.number(),
  horizontal: sizing, vertical: sizing, text: z.string().optional(),
  fill: z.string().optional(),
  fontName: z.strictObject({ family: z.string(), style: z.string() }).optional(),
  fontSize: z.number().optional(), textAutoResize: z.string().optional()
});
export const cardMeasurement = z.strictObject({
  frame: nodeMeasurement, image: nodeMeasurement, title: nodeMeasurement,
  description: nodeMeasurement, button: nodeMeasurement, buttonLabel: nodeMeasurement,
  layoutMode: z.string(), padding: z.array(z.number()).length(4), gap: z.number(),
  radius: z.number(),
  buttonLayoutMode: z.string(), buttonPadding: z.array(z.number()).length(4), buttonGap: z.number()
});
export type CardInput = z.infer<typeof cardInput>;
export type CardPlan = z.infer<typeof cardPlan>;
export type CardMeasurement = z.infer<typeof cardMeasurement>;
