import { z } from "zod";

export const organizeLimit = 96;
export const organizeDepth = 12;
const path = z.array(z.number().int().min(0).max(organizeLimit - 1)).max(organizeDepth);
const mode = z.enum(["FIXED", "HUG", "FILL"]);
const alignment = z.enum(["MIN", "CENTER", "MAX"]);
const spacer = z.strictObject({ before: z.number().int().nonnegative(), size: z.number().positive() });
const axis = z.enum(["HORIZONTAL", "VERTICAL"]);
const padding = z.tuple([z.number().nonnegative(), z.number().nonnegative(), z.number().nonnegative(), z.number().nonnegative()]);
const geometry = { x: z.number(), y: z.number(), width: z.number().positive(), height: z.number().positive() };
const layout = z.strictObject({ direction: axis, padding, gap: z.number().nonnegative(), alignment: alignment.optional() });
export const organizePlan = z.strictObject({
  ...geometry, name: z.string().max(100),
  renames: z.array(z.strictObject({ path, from: z.string().max(100), to: z.string().max(100) })).max(organizeLimit),
  layouts: z.array(z.strictObject({ path, ...layout.shape,
    order: z.array(z.number().int().nonnegative()).max(organizeLimit),
    fill: z.array(z.number().int().nonnegative()).max(organizeLimit),
    convertGroup: z.literal(true).optional(),
    spacers: z.array(spacer).max(organizeLimit).optional()
  })).max(organizeLimit),
  retained: z.array(z.strictObject({ path, reason: z.enum(["EXISTING_LAYOUT", "AMBIGUOUS_LAYOUT", "SINGLE_CHILD", "GROUP_RETAINED"]) })).max(organizeLimit)
});
export const organizeMeasurement = z.strictObject({
  id: z.string().min(1).max(128), ...geometry, nodeCount: z.number().int().min(1).max(organizeLimit * 2),
  renamed: z.array(z.strictObject({ path, name: z.string().max(100) })).max(organizeLimit),
  layouts: z.array(z.strictObject({ path, ...layout.shape,
    horizontal: mode, vertical: mode,
    convertedGroup: z.boolean().optional(),
    spacers: z.array(z.strictObject({ ...spacer.shape, ...geometry })).max(organizeLimit).optional(),
    children: z.array(z.strictObject({ index: z.number().int().nonnegative(), ...geometry, horizontal: mode, vertical: mode })).max(organizeLimit)
  })).max(organizeLimit)
});
export type OrganizePlan = z.infer<typeof organizePlan>;
export type OrganizeMeasurement = z.infer<typeof organizeMeasurement>;
export type LayoutChange = OrganizePlan["layouts"][number];
