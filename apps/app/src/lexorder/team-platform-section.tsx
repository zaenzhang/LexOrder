import { useEffect, useId, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, LogOut } from "lucide-react";
import { openDesktopUrl } from "@/app/lib/desktop";
import { EigenweltSignInTimeoutError } from "@/app/lib/eigenwelt-sign-in";
import { LegalworkServerError, type EigenweltAccountIdentity, type LegalworkServerClient } from "@/app/lib/legalwork-server";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/i18n";
import {
  LayoutSection, LayoutSectionHeader, LayoutSectionItem, LayoutSectionItemDescription,
  LayoutSectionItemHeader, LayoutSectionItemHeaderActions, LayoutSectionItemTitle, LayoutSectionTitle, LayoutStack,
} from "@/react-app/domains/settings/settings-layout";

type TeamPlatform = { url: string | null };

export type TeamPlatformSectionProps = {
  client: LegalworkServerClient | null;
  connected: boolean;
  account: EigenweltAccountIdentity | null;
  onStartSignIn: () => Promise<{ authorizeUrl: string; sessionId: string }>;
  onWaitSignIn: (sessionId: string, opts?: { cancelled?: () => boolean }) => Promise<{ connected: boolean; cancelled?: boolean }>;
  onDisconnect: (options?: { force?: boolean }) => Promise<void>;
  disconnecting: boolean;
};

function errorLine(error: unknown): string {
  if (error instanceof EigenweltSignInTimeoutError) return t("lexorder.team_platform_cancelled");
  if (error instanceof LegalworkServerError) {
    if (error.code === "lexorder_team_platform_url") return t("lexorder.team_platform_invalid");
    if (error.code === "lexorder_team_platform_unreachable") return t("lexorder.team_platform_unreachable");
    if (error.code === "lexorder_team_platform_signed_in") return t("lexorder.team_platform_sign_out_first");
  }
  return t("lexorder.team_platform_failed");
}

/** Settings → 团队平台: sign in to the firm's self-hosted lexorder-platform through the upstream Eigenwelt flow. */
export function TeamPlatformSection(props: TeamPlatformSectionProps) {
  const { client } = props;
  const id = useId();
  const queryClient = useQueryClient();
  const queryKey = ["lexorder-team-platform", client?.baseUrl];
  const query = useQuery({
    queryKey,
    enabled: Boolean(client),
    queryFn: ({ signal }) => client ? client.lexorder<TeamPlatform>("/team-platform", { signal }) : { url: null },
  });
  const [draft, setDraft] = useState<string | null>(null);
  const address = draft ?? query.data?.url ?? "";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Kept apart from sign-out errors: what follows a saved connection (reloading the engine) can
  // still fail, and that must not read as "sign-in failed" beside an account that is signed in.
  const [signInError, setSignInError] = useState<string | null>(null);
  const [pendingSignOut, setPendingSignOut] = useState<number | null>(null);
  // Bumping this token cancels the sign-in wait (the 取消 button, or leaving the page).
  const waitToken = useRef(0);
  useEffect(() => () => void ++waitToken.current, []);

  const signIn = async () => {
    if (!client) return;
    const token = ++waitToken.current;
    setBusy(true);
    setError(null);
    setSignInError(null);
    try {
      const saved = await client.lexorder<TeamPlatform>("/team-platform", { method: "PUT", body: { url: address } });
      queryClient.setQueryData(queryKey, saved);
      setDraft(null);
      const { authorizeUrl, sessionId } = await props.onStartSignIn();
      await openDesktopUrl(authorizeUrl);
      await props.onWaitSignIn(sessionId, { cancelled: () => waitToken.current !== token });
    } catch (failure) {
      if (waitToken.current === token) setSignInError(errorLine(failure));
    } finally {
      if (waitToken.current === token) setBusy(false);
    }
  };

  const cancel = () => {
    ++waitToken.current;
    setBusy(false);
    setSignInError(t("lexorder.team_platform_cancelled"));
  };

  const signOut = async (options?: { force?: boolean }) => {
    setError(null);
    try {
      await props.onDisconnect(options);
      setPendingSignOut(null);
    } catch (failure) {
      const details = failure instanceof LegalworkServerError && failure.code === "tasks_pending" ? failure.details : undefined;
      if (details !== undefined) {
        const pending = typeof details === "object" && details !== null && "pending" in details ? Number(details.pending) : NaN;
        setPendingSignOut(Number.isFinite(pending) && pending > 0 ? pending : 1);
        return;
      }
      setError(t("lexorder.team_platform_sign_out_failed"));
    }
  };

  const errorText = error && <p role="alert" className="text-sm text-destructive">{error}</p>;
  const signInErrorText = signInError && <p role="alert" className="text-sm text-destructive">{signInError}</p>;

  return <LayoutStack>
    <LayoutSection>
      <LayoutSectionHeader><LayoutSectionTitle>{t("lexorder.team_platform_title")}</LayoutSectionTitle></LayoutSectionHeader>
      {props.connected ? <LayoutSectionItem>
        <LayoutSectionItemHeader>
          <LayoutSectionItemTitle>
            <span className="truncate">{props.account?.userName ?? props.account?.userEmail ?? t("lexorder.team_platform_signed_in")}</span>
          </LayoutSectionItemTitle>
          <LayoutSectionItemDescription>
            {[props.account?.orgName, query.data?.url].filter(Boolean).join(" · ")}
          </LayoutSectionItemDescription>
          <LayoutSectionItemHeaderActions>
            <Button variant="secondary" size="sm" disabled={props.disconnecting} onClick={() => void signOut()}>
              {props.disconnecting ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}
              {t("lexorder.team_platform_sign_out")}
            </Button>
          </LayoutSectionItemHeaderActions>
        </LayoutSectionItemHeader>
        {errorText}
      </LayoutSectionItem> : <LayoutSectionItem>
        <form className="space-y-3" onSubmit={event => {
          event.preventDefault();
          if (!busy) void signIn();
        }}>
          <div className="space-y-2">
            <Label htmlFor={id}>{t("lexorder.team_platform_address")}</Label>
            <Input id={id} value={address} placeholder="https://team.example.com" disabled={busy}
              onChange={event => setDraft(event.target.value)} />
          </div>
          <div className="flex items-center gap-2">
            <Button type="submit" disabled={busy || !client || !address.trim()}>
              {busy && <Loader2 className="size-4 animate-spin" />}
              {busy ? t("lexorder.team_platform_waiting") : t("lexorder.team_platform_sign_in")}
            </Button>
            {busy && <Button type="button" variant="ghost" onClick={cancel}>{t("common.cancel")}</Button>}
          </div>
          {signInErrorText}
        </form>
      </LayoutSectionItem>}
    </LayoutSection>
    <AlertDialog open={pendingSignOut !== null} onOpenChange={open => (open ? undefined : setPendingSignOut(null))}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("account.sign_out_pending_title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("account.sign_out_pending_body", { count: pendingSignOut ?? 0 })}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("account.sign_out_keep")}</AlertDialogCancel>
          <AlertDialogAction onClick={() => void signOut({ force: true })}>{t("account.sign_out_anyway")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </LayoutStack>;
}
