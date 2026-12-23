import { z } from "zod";
import { cardInput, cardPlan, cardMeasurement } from "./card.js";
import { organizePlan, organizeMeasurement } from "./organize.js";

// Figma runs main in a restricted JavaScript sandbox. Avoid generated validators.
z.config({ jitless: true });

export const version = 1;
export const pluginVersion = "0.3.0";
export const endpoint = "ws://localhost:38471/eden";
export const id = z.string().min(1).max(128);
export const empty = z.strictObject({});
export const copyInput = z.strictObject({ selectionRef: id, operationId: id });
export const operationInput = z.strictObject({ operationId: id });
export const commands = {
  get_selection: empty,
  request_vertical_copy: copyInput,
  request_card: cardInput,
  request_organize_copy: copyInput,
  get_operation: operationInput
};
export type Command = keyof typeof commands;
const header = { version: z.literal(1), requestId: id };
export const request = z.discriminatedUnion("type", [
  z.strictObject({ ...header, type: z.literal("get_selection"), payload: empty }),
  z.strictObject({ ...header, type: z.literal("request_vertical_copy"), payload: copyInput }),
  z.strictObject({ ...header, type: z.literal("request_card"), payload: cardInput }),
  z.strictObject({ ...header, type: z.literal("request_organize_copy"), payload: copyInput }),
  z.strictObject({ ...header, type: z.literal("get_operation"), payload: operationInput })
]);
export const pair = z.strictObject({
  ...header, type: z.literal("pair"), payload: z.strictObject({ code: z.string().regex(/^\d{8}$/), pluginVersion: z.literal(pluginVersion) })
});
export const errorData = z.strictObject({ code: z.string(), message: z.string(), nextAction: z.string() });
const point = z.tuple([z.number(), z.number()]);
export const selection = z.strictObject({
  selectionRef: id, name: z.string(), width: z.number(), height: z.number(),
  background: z.union([z.enum(["mixed", "none", "complex"]), z.strictObject({ color: z.string(), opacity: z.number() })]),
  childCount: z.number().int().nonnegative()
});
export const plan = z.strictObject({
  source: z.string(), name: z.literal("Eden MCP Test"), x: z.number(), y: z.number(),
  width: z.number(), height: z.number(), gap: z.literal(16), padding: z.literal(16)
});
export const measurement = z.strictObject({
  id, name: z.string(), width: z.number(), height: z.number(), layoutMode: z.string(),
  padding: z.tuple([z.number(), z.number(), z.number(), z.number()]), gap: z.number(),
  childCount: z.number(), childPositions: z.array(point), childSizes: z.array(point)
});
export const operation = z.strictObject({
  operationId: id, state: z.enum(["pending","applied","cancelled","expired","failed","unknown"]),
  plan: plan.optional(), organizePlan: organizePlan.optional(), organized: organizeMeasurement.optional(), cardPlan: cardPlan.optional(), card: cardMeasurement.optional(), sourceUnchanged: z.boolean().optional(), copy: measurement.optional(),
  differences: z.array(z.string()).optional(), error: errorData.optional()
});
export const response = z.strictObject({
  ...header, type: z.literal("response"), payload: z.union([
    z.strictObject({ ok: z.literal(true), data: z.union([selection, operation]) }),
    z.strictObject({ ok: z.literal(false), error: errorData })
  ])
});
export const paired = z.strictObject({ ...header, type: z.literal("paired"), payload: empty });
export type Request = z.infer<typeof request>;
export type Response = z.infer<typeof response>;
export type Plan = z.infer<typeof plan>;
export type Operation = z.infer<typeof operation>;
export type ErrorData = z.infer<typeof errorData>;
export class EdenError extends Error {
  constructor(public code: string, message: string, public nextAction = "檢查外掛和選取後再查詢。") { super(message); }
}
export function errorInfo(error: unknown): ErrorData {
  return error instanceof EdenError
    ? { code: error.code, message: error.message, nextAction: error.nextAction }
    : { code: "VERIFY_FAILED", message: "操作或驗證發生錯誤", nextAction: "檢查畫布與操作狀態。" };
}
