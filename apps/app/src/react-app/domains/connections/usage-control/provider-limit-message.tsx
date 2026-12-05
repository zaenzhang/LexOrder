/** @jsxImportSource react */
import { AlertTriangle, Check } from "lucide-react";
import type { UIMessage } from "ai";
import { SYNTHETIC_SESSION_ERROR_MESSAGE_PREFIX } from "@/app/types";
import { t } from "@/i18n";

const PROVIDER_NAMES: Record<string, string> = {
  openai: "ChatGPT / OpenAI",
  anthropic: "Claude / Anthropic",
  google: "Gemini / Google",
  openrouter: "OpenRouter",
};

/** A later user message or an empty assistant placeholder is not recovery. */
export function hasAssistantReplyAfter(messages: UIMessage[], messageId: string) {
  const index = messages.findIndex(message => message.id === messageId);
  return index >= 0 && messages.slice(index + 1).some(message =>
    message.role === "assistant" && !message.id.startsWith(SYNTHETIC_SESSION_ERROR_MESSAGE_PREFIX) &&
    message.parts.some(part => part.type === "text" && part.text.trim().length > 0),
  );
}

/** The provider stopped the chat at its own usage or billing limit. */
export function ProviderLimitMessage({
  providerId,
  scope,
  resolved = false,
}: {
  providerId: string;
  scope?: "web-search";
  resolved?: boolean;
}) {
  const provider = PROVIDER_NAMES[providerId] ?? providerId;
  return (
    <div role="status" className="not-prose my-2 rounded-xl border border-border bg-card p-4 text-sm">
      <div className="flex items-start gap-3">
        {resolved
          ? <Check className="mt-0.5 size-4 shrink-0" />
          : <AlertTriangle className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
        <div className="space-y-1">
          <p className="font-medium">
            {t(resolved ? "provider_limit.resumed" : scope === "web-search" ? "provider_limit.search_title" : "provider_limit.title")}
          </p>
          {!resolved && <p className="text-muted-foreground">{t("provider_limit.external_body", { provider })}</p>}
        </div>
      </div>
    </div>
  );
}
