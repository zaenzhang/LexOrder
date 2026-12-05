/**
 * Four lawyer-facing transcription tiers layered over the raw model catalog.
 * Users never see "whisper-small" / "parakeet-tdt-0.6b-v3"; they see Basic /
 * Standard / Premium / Maximum with a plain-English benefit.
 */
import { t } from "@/i18n";

export type ModelTierKey = "basic" | "standard" | "premium" | "max";

export type ModelTier = {
  key: ModelTierKey;
  /** The catalog model id this tier installs. */
  modelId: string;
  premium: boolean;
  /** Heaviest tier: only offered without a warning on a capable machine. */
  requiresFastDevice?: boolean;
};

/** Order = how they render (good → better → best). */
export const MODEL_TIERS: ModelTier[] = [
  { key: "basic", modelId: "whisper-tiny", premium: false },
  { key: "standard", modelId: "whisper-small", premium: false },
  { key: "premium", modelId: "parakeet-tdt-0.6b-v3", premium: true },
  { key: "max", modelId: "whisper-large-v3", premium: true, requiresFastDevice: true },
];

export function tierForModelId(modelId: string): ModelTier | null {
  return MODEL_TIERS.find((tier) => tier.modelId === modelId) ?? null;
}

// Static keys (no template literals): the i18n audit rejects runtime-built
// t() keys, and static cases stay greppable for the missing-key check.
export function tierName(key: ModelTierKey): string {
  switch (key) {
    case "basic":
      return t("recorder.tier_basic_name");
    case "standard":
      return t("recorder.tier_standard_name");
    case "premium":
      return t("recorder.tier_premium_name");
    case "max":
      return t("recorder.tier_max_name");
  }
}

export function tierTagline(key: ModelTierKey): string {
  switch (key) {
    case "basic":
      return t("recorder.tier_basic_tagline");
    case "standard":
      return t("recorder.tier_standard_tagline");
    case "premium":
      return t("recorder.tier_premium_tagline");
    case "max":
      return t("recorder.tier_max_tagline");
  }
}

/** Every transcription tier is available: there is no subscription gate. */
export function isPremiumEntitled(): boolean {
  return true;
}

export function usePremiumEntitled(): boolean {
  return true;
}

export function isPremiumEntitlementKnown(): boolean {
  return true;
}

