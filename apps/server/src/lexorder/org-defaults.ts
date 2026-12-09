import { z } from "zod";
import { readOrgPolicyView, type OrgPolicyView } from "../org-policy.js";
import type { Actor, ServerConfig } from "../types.js";
import { readPersonalLegalPreference } from "./personal-preferences.js";
import { initializeLegalContext, readLegalContext } from "./legal-context-store.js";
import { normalizeJurisdictionCode } from "./multi-jurisdiction-schema.js";
import {
  DEFAULT_LEGAL_JURISDICTION, LexorderInterfaceLanguageSchema, LexorderOrgDefaultsSchema, NewMatterLegalContextChoiceSchema,
  type LexorderOrgDefaults, type LexorderOrgDefaultsView, type NewMatterLegalContext,
  type NewMatterLegalContextChoice,
} from "./org-defaults-schema.js";

export const LEXORDER_ORG_DEFAULTS_KEY = "lexorder.defaults";

const contextEntry = z.object({
  mode: z.literal("default"), value: LexorderOrgDefaultsSchema, released: z.boolean(),
});
const languageEntry = z.object({
  mode: z.enum(["default", "enforced"]), value: LexorderInterfaceLanguageSchema,
  released: z.boolean(), locked: z.boolean(),
});

/** Consume only the upstream policy view, including its release/sign-out semantics. */
export function resolveLexorderOrgDefaults(view: OrgPolicyView): LexorderOrgDefaultsView {
  const entries = Object.entries(view.entries);
  const rawContext: unknown = entries.find(([key]) => key === LEXORDER_ORG_DEFAULTS_KEY)?.[1];
  const rawLanguage: unknown = entries.find(([key]) => key === "language")?.[1];
  const context = contextEntry.safeParse(rawContext);
  const language = languageEntry.safeParse(rawLanguage);
  const notes: string[] = [];
  if (rawContext !== undefined && !context.success) notes.push("组织默认法域格式不兼容，沿用个人或产品默认。");
  if (rawLanguage !== undefined && !language.success) notes.push("组织界面语言格式不兼容，沿用个人界面语言。");
  return {
    context: context.success && !context.data.released ? context.data.value : null,
    language: language.success && !language.data.released
      ? { value: language.data.value, mode: language.data.mode, locked: language.data.locked } : null,
    orgId: view.orgId, orgName: view.orgName, revision: view.revision, state: view.state, notes,
  };
}

export async function readLexorderOrgDefaults(config: ServerConfig): Promise<LexorderOrgDefaultsView> {
  return resolveLexorderOrgDefaults(await readOrgPolicyView(config));
}

export type NewMatterDefaultsOptions = {
  explicit?: NewMatterLegalContextChoice;
  member?: LexorderOrgDefaults;
  organization?: LexorderOrgDefaults | null;
};

/** Each supplied field wins over lower-priority defaults, including null and []. */
export function resolveNewMatterLegalContext(options: NewMatterDefaultsOptions = {}): NewMatterLegalContext {
  const organization: LexorderOrgDefaults = options.organization ? LexorderOrgDefaultsSchema.parse(options.organization) : {};
  const member: LexorderOrgDefaults = options.member ? LexorderOrgDefaultsSchema.parse(options.member) : {};
  const explicit = NewMatterLegalContextChoiceSchema.parse(options.explicit ?? {});
  const forum = explicit.forum !== undefined ? explicit.forum : member.forum !== undefined ? member.forum
    : organization.forum !== undefined ? organization.forum : DEFAULT_LEGAL_JURISDICTION;
  const distinct = (codes: string[]) => [...new Set(codes.map(normalizeJurisdictionCode))];
  return {
    forum,
    governingLaw: distinct(explicit.governingLaw ?? member.governingLaw ?? organization.governingLaw ?? (forum === null ? [] : [forum])),
    comparative: distinct(explicit.comparative ?? member.comparative ?? organization.comparative ?? []),
    asOf: explicit.asOf ?? null,
  };
}

/** Call only while creating a new ordinary project, never while opening or syncing one. */
export async function initializeMatterLegalContext(
  config: ServerConfig,
  metadataRoot: string,
  options: Omit<NewMatterDefaultsOptions, "organization"> = {},
  actor?: Actor,
) {
  if (config.readOnly) return readLegalContext(metadataRoot);
  const organization = await readLexorderOrgDefaults(config);
  const preference = await readPersonalLegalPreference(config, actor, organization.context);
  const member = options.member ?? (preference.hasOwnForum ? { forum: preference.forum } : undefined);
  return initializeLegalContext(metadataRoot, resolveNewMatterLegalContext({ ...options, member, organization: organization.context }));
}
