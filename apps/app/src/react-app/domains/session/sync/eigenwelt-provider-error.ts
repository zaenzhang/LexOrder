import { t } from "../../../../i18n";
import { refreshEigenweltEntitlementsAfterAccessError } from "../../connections/eigenwelt-entitlements";

const EIGENWELT_PROVIDER_ID = "eigenwelt";

type EigenweltProviderError = {
  status: number | null;
  provider: string | null;
  texts: Array<string | null | undefined>;
};

/**
 * The gateway's answer when the key behind a request no longer exists
 * (LiteLLM's `token_not_found_in_db`): the sign-in on this device was
 * replaced or revoked. The only way out is signing in again, so the chat
 * should say that instead of echoing the raw 401 body.
 */
const SIGN_IN_EXPIRED_MARKERS = ["token_not_found_in_db", "Invalid proxy server token"];

export function isEigenweltSignInExpiredError(input: EigenweltProviderError): boolean {
  if (input.provider !== EIGENWELT_PROVIDER_ID) return false;
  const mentionsDeadKey = input.texts.some(
    (text) => Boolean(text) && SIGN_IN_EXPIRED_MARKERS.some((marker) => text!.includes(marker)),
  );
  if (mentionsDeadKey) return true;
  return input.status === 401 && input.provider === EIGENWELT_PROVIDER_ID;
}

export function eigenweltSignInExpiredMessage(): string {
  return t("app.error_eigenwelt_signin_expired");
}

/**
 * LiteLLM's model-access denial. A subscription lapse and an administrator
 * disabling the requested model produce the same markers.
 */
const MODEL_OFF_MARKERS = [
  "team_model_access_denied",
  "team not allowed to access model",
  "key not allowed to access model",
];

export function isEigenweltModelDisabledError(input: {
  texts: Array<string | null | undefined>;
}): boolean {
  return input.texts.some(
    (text) => Boolean(text) && MODEL_OFF_MARKERS.some((marker) => text!.includes(marker)),
  );
}

export function eigenweltModelDisabledMessage(): string {
  return t("app.error_eigenwelt_model_off");
}

/** A gateway allowlist denial: refresh the account state and say the model is unavailable. */
export function eigenweltProviderRecoveryMessage(input: EigenweltProviderError): string | null {
  if (input.provider !== EIGENWELT_PROVIDER_ID) return null;
  if (isEigenweltSignInExpiredError(input)) return eigenweltSignInExpiredMessage();

  const subscriptionRequired = input.texts.some((text) =>
    text?.includes("subscription_required") || text?.includes("subscription required"),
  );
  const accessDenied = subscriptionRequired || isEigenweltModelDisabledError(input) ||
    (input.status === 403 && input.provider === EIGENWELT_PROVIDER_ID);
  if (!accessDenied) return null;

  refreshEigenweltEntitlementsAfterAccessError();
  return t("session_route.model_unavailable");
}
