import { z } from "zod";

export const ServiceMethodSchema = z.enum(["electronic", "postal", "direct", "announcement"]);
export type ServiceMethod = z.infer<typeof ServiceMethodSchema>;

const trackingNumber = z.string().max(80)
  .transform(value => value.normalize("NFKC").replace(/\s+/gu, "").toUpperCase())
  .pipe(z.string().regex(/^[A-Z0-9][A-Z0-9-]{5,39}$/, "请输入有效的运单号。"));
const companyCode = z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{1,40}$/, "请输入有效的快递公司编码。");
const phoneLastFour = z.string().trim().regex(/^\d{4}$/, "请输入手机号后四位。");
const date = z.iso.date();
const id = z.string().trim().min(1).max(200);
const ids = z.array(id);
const sourceUrl = z.url({ protocol: /^https?$/ }).max(4000);
const documentName = z.string().trim().min(1).max(500);
const basis = z.string().trim().min(1).max(2000);
const notes = z.string().trim().max(4000);

export const ExpressTrackingInputSchema = z.strictObject({
  trackingNumber,
  companyCode: companyCode.optional(),
  phoneLastFour: phoneLastFour.optional(),
  phoneNumber: z.string().trim().regex(/^\d{11}$/, "请输入 11 位手机号。").optional(),
});
export type ExpressTrackingInput = z.input<typeof ExpressTrackingInputSchema>;

export const ExpressCompanySchema = z.object({ code: companyCode, name: z.string().trim().min(1).max(200) });
export type ExpressCompany = z.infer<typeof ExpressCompanySchema>;

const trackingResultFields = {
  trackingNumber,
  message: z.string(),
  companyCode: companyCode.optional(),
  checkedAt: z.iso.datetime(),
};

export const ExpressTrackingSuccessSchema = z.object({
  ...trackingResultFields,
  status: z.literal("ok"),
  companyCode,
  provider: z.enum(["kdniao", "kuaidi100"]),
  deliveryStatus: z.enum(["unknown", "in_transit", "signed", "exception"]),
  tracks: z.array(z.object({ time: z.string().min(1), description: z.string().min(1) })),
  basis,
  sourceUrl,
});
export type ExpressTrackingSuccess = z.infer<typeof ExpressTrackingSuccessSchema>;

export const ExpressTrackingResultSchema = z.union([
  ExpressTrackingSuccessSchema,
  z.object({
    ...trackingResultFields,
    status: z.enum(["not_configured", "unknown_company", "not_found", "error"]),
    companies: z.array(ExpressCompanySchema).optional(),
    sourceUrl: sourceUrl.optional(),
  }),
]);
export type ExpressTrackingResult = z.infer<typeof ExpressTrackingResultSchema>;

export const ServiceRecordSchema = z.object({
  id,
  status: z.literal("draft"),
  documentName,
  method: ServiceMethodSchema,
  serviceDate: date.optional(),
  signedDate: date.optional(),
  trackingNumber: trackingNumber.optional(),
  companyCode: companyCode.optional(),
  phoneLastFour: phoneLastFour.optional(),
  deadlineIds: ids,
  sourceIds: ids,
  sourceUrl: sourceUrl.optional(),
  basis,
  notes: notes.optional(),
  dedupeKey: id.optional(),
  tracking: ExpressTrackingSuccessSchema.optional(),
  createdAt: z.iso.datetime(),
  serviceUpdatedAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type ServiceRecord = z.infer<typeof ServiceRecordSchema>;

export const ServiceRecordPatchSchema = z.strictObject({
  documentName: documentName.optional(),
  method: ServiceMethodSchema.optional(),
  serviceDate: date.nullable().optional(),
  signedDate: date.nullable().optional(),
  trackingNumber: trackingNumber.nullable().optional(),
  companyCode: companyCode.nullable().optional(),
  phoneLastFour: phoneLastFour.nullable().optional(),
  deadlineIds: ids.optional(),
  sourceIds: ids.optional(),
  sourceUrl: sourceUrl.nullable().optional(),
  basis: basis.optional(),
  notes: notes.nullable().optional(),
});
export type ServiceRecordPatch = z.input<typeof ServiceRecordPatchSchema>;

export const ServiceRecordInputSchema = ServiceRecordPatchSchema.extend({
  id: id.optional(),
  dedupeKey: id.optional(),
  documentName,
  method: ServiceMethodSchema,
});
export type ServiceRecordInput = z.input<typeof ServiceRecordInputSchema>;
