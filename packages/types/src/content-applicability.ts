import { z } from "zod";
import { JURISDICTION_OPTIONS, jurisdictionCodesFromTags, normalizeJurisdictionCode } from "./lexorder-multi-jurisdiction.js";
import { LEGAL_JURISDICTION_CODES } from "./lexorder-jurisdictions.generated.js";

/** Content declarations describe the instructions, never the case's governing law. */
export const CONTENT_JURISDICTION_OPTIONS = JURISDICTION_OPTIONS.map(option => ({
  value: option.value, label: option.value === "cn-hk" ? "中国香港" : option.label,
}));
const knownCodes: ReadonlySet<string> = new Set(LEGAL_JURISDICTION_CODES);
const CodeSchema = z.string().transform(normalizeJurisdictionCode)
  .refine(code => knownCodes.has(code), "Unknown content jurisdiction");
export const ContentApplicabilitySchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("general"), codes: z.array(z.never()).max(0) }),
  z.strictObject({ kind: z.literal("jurisdictions"), codes: z.array(CodeSchema).min(1).max(32).transform(codes => [...new Set(codes)]) }),
  z.strictObject({ kind: z.literal("unspecified"), codes: z.array(z.never()).max(0) }),
]);
export type ContentApplicability = z.infer<typeof ContentApplicabilitySchema>;
export type ContentApplicabilityValue = ContentApplicability | readonly ContentApplicability[];
export type ContentJurisdictionFilter = "all" | "general" | "unspecified" | `jurisdiction:${string}`;

/** An invalid explicit declaration is not replaced by tags or inferred from language. */
export function resolveContentApplicability(input: { applicability?: unknown; tags?: readonly string[] }): ContentApplicability {
  if (input.applicability !== undefined) {
    const parsed = ContentApplicabilitySchema.safeParse(input.applicability);
    return parsed.success ? parsed.data : { kind: "unspecified", codes: [] };
  }
  const tags = input.tags ?? [];
  const codes = jurisdictionCodesFromTags(tags).filter(code => knownCodes.has(code));
  const general = tags.some(tag => /^(?:jurisdiction|法域)[:=](?:general|通用)$/u.test(tag));
  if (general && !codes.length) return { kind: "general", codes: [] };
  if (codes.length && !general) return { kind: "jurisdictions", codes };
  return { kind: "unspecified", codes: [] };
}

/** A deduplicated item can carry declarations from several original sources. */
export function contentApplicabilityScopes(value: ContentApplicabilityValue): ContentApplicability[] {
  const values = "kind" in value ? [value] : value;
  const seen = new Set<string>();
  return values.filter(scope => {
    const key = `${scope.kind}:${[...scope.codes].sort().join(",")}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function isContentJurisdictionFilter(value: string): value is ContentJurisdictionFilter {
  return value === "all" || value === "general" || value === "unspecified"
    || (value.startsWith("jurisdiction:") && knownCodes.has(value.slice(13)));
}

export function matchesContentApplicability(value: ContentApplicabilityValue, filter: ContentJurisdictionFilter): boolean {
  if (filter === "all") return true;
  return contentApplicabilityScopes(value).some(scope => filter === "general" || filter === "unspecified"
    ? scope.kind === filter
    : scope.kind === "jurisdictions" && scope.codes.includes(filter.slice(13)));
}

/** Reviewed shipped bodies, keyed by SHA-256(description + LF + normalized body).
 * Managed resource links and YAML identity fields do not change the instructions.
 * Edited bodies do not inherit a declaration from their name or language.
 */
const bundledDeclarations: readonly { id: string; digest: string; applicability: ContentApplicability }[] = [
  { id: "author-review-prompts", digest: "7bd962a62e6e9eba6c3ea12b5724dc495d21bbff64756726bd5a1f68f438d537", applicability: { kind: "general", codes: [] } },
  { id: "benchmark-task", digest: "62573904b937e94d39f6254bc3ed9eab2fa30c3ff7b5a48db35a1c6f3952f281", applicability: { kind: "general", codes: [] } },
  { id: "docx-edit", digest: "a89f106d071adec98e80fc25b5626739fa289de986c2a24bd3d62a87df358e5b", applicability: { kind: "general", codes: [] } },
  // Research instructions choose sources by the question; an Austrian source example is not an Austrian-law limitation.
  { id: "legal-research", digest: "d977a7cfa31c05a9417a890a8fffe93e78136b5ed41473cd65af7ae58947c218", applicability: { kind: "general", codes: [] } },
  // App construction, icon drawing and help navigation do not select a substantive-law jurisdiction.
  { id: "legalwork-app-icon", digest: "0e53b60a7db414b6e3e749b0dee70e55c4f2bb56067d1b3a5ef26295f58410fe", applicability: { kind: "general", codes: [] } },
  { id: "legalwork-apps", digest: "68d6f576e65b48b98f8c4496cf7e5cf143f585c778c1c85e91dbab15d36f2fbc", applicability: { kind: "general", codes: [] } },
  { id: "legalwork-help", digest: "1d179ee399e17be0040d829721b6360123b47d75852acd861c5cded22245067f", applicability: { kind: "general", codes: [] } },
  { id: "legalwork-help", digest: "ec6a57cd5530c45416c5c91e4170522a8a4972432e0e2e839ff1d126e9a223b1", applicability: { kind: "general", codes: [] } },
  { id: "libra-research", digest: "763a3c744634480a07b1a3e4db8d6bde03b3697fb4e4812032a4815ed1e73cb9", applicability: { kind: "general", codes: [] } },
  { id: "pdf-tools", digest: "21c633a082df2ad085c8f53577fff503af5177d68fef73caad3a872cee605961", applicability: { kind: "general", codes: [] } },
  { id: "start-tabular-review", digest: "b8c7ebf31baab2d2f9840f1c5fbd953942712c46448fcb498af668072ac2980f", applicability: { kind: "general", codes: [] } },
  { id: "workflow-assistant-due-diligence", digest: "4defd4daa82ec535c55ad045699786e0a2650f9e5e02f5809340308ea03ba2e2", applicability: { kind: "general", codes: [] } },
  { id: "workflow-firm-knowledge", digest: "ec2c70799d91548ecbc1037c59b91bfe9712f18021252e61d161fbf0b8851aa6", applicability: { kind: "general", codes: [] } },
  { id: "workflow-invoice-setup", digest: "9cd3d568d0e553b884941e54588498f2703b043f3eda4c6351a827a93a3c08bd", applicability: { kind: "general", codes: [] } },
  { id: "workflow-suggest-timesheet", digest: "2f8a34723ceac68baa6713bd03d67b9ad81d21ba88feb569dfd71ea4a4845f25", applicability: { kind: "general", codes: [] } },
  // These bodies explicitly invoke mainland rules, templates or court service/deadline interpretation.
  { id: "cn-citation-format", digest: "373b947e0cb710d96648636a3b796a2c708e3d66c26658f1a95f91356c8a4204", applicability: { kind: "jurisdictions", codes: ["cn-mainland"] } },
  { id: "cn-cite-check", digest: "75395fdc8b09ede17e685b5ec5a3cc5366073232895138fb969bf8d3ad08c6de", applicability: { kind: "jurisdictions", codes: ["cn-mainland"] } },
  { id: "cn-civil-deadlines", digest: "80aff914130cd3f6c7ff3cbad85b190adad5b25f025ac181c22645e92eff6558", applicability: { kind: "jurisdictions", codes: ["cn-mainland"] } },
  { id: "cn-court-sms", digest: "781888e82c33e688c5bcac9c8e32af89b0056928a8984f52816b3bafc31a962d", applicability: { kind: "jurisdictions", codes: ["cn-mainland"] } },
  { id: "cn-legal-drafting", digest: "b41f13eba9be517821265cdb9ba5fa489542bb60eb381afa4aab702e71901bce", applicability: { kind: "jurisdictions", codes: ["cn-mainland"] } },
  { id: "lexorder-cn-case", digest: "76696df7224d36cb9eb209ddbaf60e0336c138a3e16af079ed0b36e3d7e11114", applicability: { kind: "jurisdictions", codes: ["cn-mainland"] } },
  // Chinese output, transcription and factual extraction do not themselves apply a legal system.
  // Evidence export uses a Chinese output template, not a universal court submission standard.
  { id: "cn-evidence-catalog", digest: "81586a5cc9f98e1c7dae3b3ba325012dd73e69e8681c8dc1580fe744facd8f06", applicability: { kind: "general", codes: [] } },
  { id: "cn-chronology", digest: "d65eb5d9c6a6572529a6666f641340d38714a58800b92356fa5a2c89df390c01", applicability: { kind: "general", codes: [] } },
  { id: "cn-transcript", digest: "1a5033a5752ae001c99220223a95590c520f155403f662786f60decd6128c1c7", applicability: { kind: "general", codes: [] } },
  { id: "cn-wechat-evidence", digest: "d379ec41aaa0ea16172a67489c54e90c4746f10d6d336cf141a8f11d920d0f5c", applicability: { kind: "general", codes: [] } },
  { id: "lexorder-help", digest: "a11b02f47f60a823cf8e043f3489208643822b90b46af166eb1d138a3f191967", applicability: { kind: "general", codes: [] } },
  { id: "workflow-cn-chronology", digest: "3369928a6633e24a3c54372ce504c2880c9253229b6e2aa921eac7daa50e15aa", applicability: { kind: "general", codes: [] } },
  // This workflow explicitly separates mainland text checks from foreign format recognition; coverage remains in its description.
  { id: "workflow-cn-cite-check", digest: "4378b0307184b4d041dd38fa384e63b0a3539498e7697e364f36b450e1e43c9f", applicability: { kind: "general", codes: [] } },
  { id: "skill-creator", digest: "dcd0440b67b812b26c64f6c31f3e0d10e31e21f71c58273081b61fed0606fab7", applicability: { kind: "general", codes: [] } },
  { id: "source-navigation", digest: "6f3ae6e730846eb4e4950c5e09315e43961e58e8f89ac626080615a2320ccc6f", applicability: { kind: "jurisdictions", codes: ["cn-mainland"] } },
  { id: "manual-full-text-import", digest: "0608b9e76a4edb64ef1fad905ade9352e1233a2d16346c254fd91de15ede51c3", applicability: { kind: "general", codes: [] } },
  // Exact original instructions generated by calendar/skills.ts; no skill-name fallback.
  { id: "de-civil-deadlines", digest: "e0b379dda86b524a7bb7fd1c96c916f7571482743470c11ac57ce65da154f5b0", applicability: { kind: "jurisdictions", codes: ["DE"] } },
  { id: "ew-civil-deadlines", digest: "ba141a44981db6025142cbd1f7f77ddc8bbfe207b5b1f7c96ca2b60bcdccaf32", applicability: { kind: "jurisdictions", codes: ["GB-EW"] } },
  { id: "us-federal-civil-deadlines", digest: "5c8f8f2aa20279644f64b41c2036bef885ca91c3e28e932f8c9de469796b012d", applicability: { kind: "jurisdictions", codes: ["US-FED"] } },
  // Current reviewed originals add runtime law/date instructions. Earlier reviewed fingerprints above
  // retain only their established classification; they are not described as having the new text.
  { id: "author-review-prompts", digest: "a22cc87919aa38bfa6af0e22d1e854fcbae7bdea52537459f3be23bcdf899084", applicability: { kind: "general", codes: [] } },
  { id: "docx-edit", digest: "da702ad43df5e0ff6809bfd0da91eb0b3d8c592c4487fde8e9bd6338600df180", applicability: { kind: "general", codes: [] } },
  { id: "start-tabular-review", digest: "251292f2afc6794ac86c992704e5688c34cf4a9521708b8572c049137f8ec4d4", applicability: { kind: "general", codes: [] } },
  { id: "workflow-assistant-due-diligence", digest: "3f4f0400427e1d72fb3d2edd3975d2ae641b4cd8a77e2122f8d2eb1af2c9b583", applicability: { kind: "general", codes: [] } },
  { id: "workflow-cn-cite-check", digest: "8683ff92ea0507e38b3748e01df93d39a9ce9e6ef87c47c97e168e5b5e9c3ff0", applicability: { kind: "general", codes: [] } },
  { id: "cn-evidence-catalog", digest: "7c53d0786ed6681cab6723e7c2b42c84058f4071be523b6e9209803152257110", applicability: { kind: "general", codes: [] } },
  { id: "cn-evidence-catalog", digest: "af7bbce58d47e0f54c7b9d981f8cc2b6e65271cdbf5d1cb2ecdb9c465b44cbb5", applicability: { kind: "general", codes: [] } },
  { id: "cn-evidence-catalog", digest: "7ab88227ae1162252494bbb1cd1dedcf988ef7573022b325f9854a2dc4563527", applicability: { kind: "general", codes: [] } },
  { id: "manual-full-text-import", digest: "02838d942ec2fc14d95d064a4892e2215b5e60653466ecb4b7c7a51a72c3af85", applicability: { kind: "general", codes: [] } },
  { id: "legalwork-help", digest: "5b58723e5d2b362129602fff0ecafeb145eb283060864f54fa095709d6a3f69d", applicability: { kind: "general", codes: [] } },
  // Reviewed native small-matter report preparation and separate content/support roots.
  // Keep the earlier reviewed versions above identifiable for existing installations.
  { id: "workflow-assistant-due-diligence", digest: "39bc32f9ee10155e8fd524e04964a9396dd2a21e74e72b90580dec0da860b98d", applicability: { kind: "general", codes: [] } },
  { id: "docx-edit", digest: "caa5120a1c8ba99a9ebbb7e25c63ec05afca31f183ee9f847ac48c1bea0f6c2b", applicability: { kind: "general", codes: [] } },
  // Current help routers describe navigation and usage, not applicable matter law.
  { id: "legalwork-help", digest: "9f9000adc505722c6b87e0d140f26716f869d681d54c153239c5254f7c186760", applicability: { kind: "general", codes: [] } },
  { id: "legalwork-help", digest: "b84d575b48f39a4a839612113cf722d608e09b5c43669bd9454754eb2a5a30c5", applicability: { kind: "general", codes: [] } },
  { id: "lexorder-help", digest: "31e15adf2c63a7de16c3fe9f7eb20fe7bb9767ad61aa47b4edca34699176eff2", applicability: { kind: "general", codes: [] } },
  // Shorter descriptions and the tool rules moved out of the system prompt; none of them selects a legal system.
  { id: "benchmark-task", digest: "39d0a27bc36adfc26e9c47d88105445ca53cc603235fee349afdeb0ce17ebe8b", applicability: { kind: "general", codes: [] } },
  { id: "docx-edit", digest: "72478ef8bd6a071ecc56949aa275169aebaa5546aee0ea89dd207d779f2cec2c", applicability: { kind: "general", codes: [] } },
  { id: "legal-research", digest: "f243a560a363866587dcad1f8d8b75d563cb2dd6882beb08d31601e5c24ac235", applicability: { kind: "general", codes: [] } },
  { id: "legalwork-app-icon", digest: "73607035d9bc236ceaabb57472482af97f0cec417e6b244d758c0175a235ec32", applicability: { kind: "general", codes: [] } },
  { id: "legalwork-apps", digest: "3d947af350ccf84e457d1f19272ea94889089d7410e3c584079e4fec8211a6ae", applicability: { kind: "general", codes: [] } },
  { id: "legalwork-back-office", digest: "98c67e5eec0cecae9dc58cf5dae43a89cbb0984ea640e8100dde98f0a089c728", applicability: { kind: "general", codes: [] } },
  { id: "legalwork-browser", digest: "8de45204d27475afd85f8262dbb1e7a6a4b609a774ee4b79790a240b6dcc51d3", applicability: { kind: "general", codes: [] } },
  { id: "legalwork-documents", digest: "ed60c804f3f2bfcb14ff064a33dd99b4701e475d6e139940442489dcb7d23779", applicability: { kind: "general", codes: [] } },
  { id: "legalwork-file-storage", digest: "d2f6d58041cbfc90886dd8c3c5af494d4825a884e771368ceb7ff465f57007d1", applicability: { kind: "general", codes: [] } },
  { id: "legalwork-help", digest: "871c530bbdebc16f7659023da46d6f7b7c38d4e0e721981b80f3073eda9792dc", applicability: { kind: "general", codes: [] } },
  { id: "legalwork-project-setup", digest: "094c6d247c325083aebc5d503d6350add78018b079b86ba3396c678dd1d2d1dc", applicability: { kind: "general", codes: [] } },
  { id: "legalwork-scheduling", digest: "fd1081aeca9629ab89bac0f255965d0ff59f250fdfe7d6f3a36957dfcd010b1a", applicability: { kind: "general", codes: [] } },
  { id: "legalwork-skill-authoring", digest: "eb951a3d1554a18181addad22965357792cd516f8e857bf461446233766297f6", applicability: { kind: "general", codes: [] } },
  { id: "legalwork-tasks", digest: "eb873a1193383a4dc55f80c0720d27b80eb7fde73fb3a7c92325e557b11f03e8", applicability: { kind: "general", codes: [] } },
  { id: "legalwork-wiki", digest: "fc98231945bf12406f8bed7d56ab7905fc602dd1a65175b79fbc8f610c81cbbb", applicability: { kind: "general", codes: [] } },
  { id: "pdf-tools", digest: "734e31f50926f67169c8cb2704c3aa1dbf097eb88e6e7087e4fae08ab0010bd1", applicability: { kind: "general", codes: [] } },
  { id: "start-tabular-review", digest: "27dcfdcbd9e5bda536e0afff9f3e2c2da324547d70826a16b97e45d9aa495372", applicability: { kind: "general", codes: [] } },
];
const byDigest = new Map(bundledDeclarations.map(entry => [entry.digest, entry]));
export function bundledContentDeclaration(digest: string | undefined) {
  return digest === undefined ? undefined : byDigest.get(digest);
}
export function skillContentApplicability(input: { applicability?: unknown; contentDigest?: string }): ContentApplicability {
  return resolveContentApplicability({ applicability: input.applicability === undefined ? bundledContentDeclaration(input.contentDigest)?.applicability : input.applicability });
}

/** Shared canonical payload; producers hash this once while reading the file. */
export function skillContentFingerprintText(description: string, body: string): string {
  return `${description}\n${body.replace(/<!-- legalwork:resources:start -->[\s\S]*?<!-- legalwork:resources:end -->/gu, "").replace(/\r\n/gu, "\n").trim()}`;
}
