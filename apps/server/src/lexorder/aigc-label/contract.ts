import { z } from "zod";

export const AIGC_PROPERTY_NAME = "AIGC";

const requiredText = z.string().refine((value) => value.trim().length > 0);

/**
 * 法规依据（draft）：《人工智能生成合成内容标识办法》第五条、
 * GB 45438—2025《网络安全技术 人工智能生成合成内容标识方法》附录 E。
 * @see https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm
 * @see https://www.tc260.org.cn/zgwabwtzggfile/1742009439794081593/1742009439794081593.pdf
 */
export const aigcLabelSchema = z.object({
  Label: z.enum(["1", "2", "3"]),
  ContentProducer: requiredText,
  ProduceID: requiredText,
  ReservedCode1: z.string(),
  ContentPropagator: requiredText,
  PropagateID: requiredText,
  ReservedCode2: z.string(),
});

export type AigcLabel = z.infer<typeof aigcLabelSchema>;

/** Use the content ID allocated at generation, including when exporting again. */
export function createAigcLabel(produceId: string, contentProducer = "LexOrder"): AigcLabel {
  return aigcLabelSchema.parse({
    Label: "1",
    ContentProducer: contentProducer,
    ProduceID: produceId,
    ReservedCode1: "",
    ContentPropagator: contentProducer,
    PropagateID: produceId,
    ReservedCode2: "",
  });
}
