import { useState } from "react";
import { PanelBottomClose, PanelBottomOpen, Settings, UserRound } from "lucide-react";
import { toast } from "sonner";
import { useLocation, useNavigate } from "react-router-dom";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { isElectronRuntime } from "@/app/lib/runtime-env";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { t } from "@/i18n";
import { workspaceSettingsRoute } from "../../../shell/workspace-routes";
import { useRecorderStore } from "../../recorder/recorder-store";

export function EigenweltAccountMenu({ workspaceId }: {
  client: LegalworkServerClient | null;
  workspaceId: string;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const dictation = useRecorderStore(state => state.systemDictation);
  const [changingMiniBar, setChangingMiniBar] = useState(false);
  const desktop = isElectronRuntime();
  const toggleMiniBar = async () => {
    if (!dictation || changingMiniBar) return;
    setChangingMiniBar(true);
    try {
      await useRecorderStore.getState().setMiniBarEnabled(!dictation.miniBarEnabled);
    } catch {
      toast.error(t("account.mini_bar_error"));
    } finally {
      setChangingMiniBar(false);
    }
  };
  const openSettings = (tab: string) => navigate(workspaceId ? workspaceSettingsRoute(workspaceId, tab) : `/settings/${tab}`, { state: location.state });
  const label = t("settings.tab_settings");

  return (
    <DropdownMenu onOpenChange={open => {
      if (open && desktop) void useRecorderStore.getState().refreshSystemDictation();
    }}>
      <Tooltip>
        <DropdownMenuTrigger render={<TooltipTrigger render={
          <Button variant="ghost" size="icon" className="relative size-10 rounded-xl hover:bg-foreground/10 data-[popup-open]:bg-foreground/10" aria-label={label}>
            <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <UserRound className="size-4" />
            </span>
          </Button>
        } />} />
        <TooltipContent side="right" sideOffset={10}>{label}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent side="right" align="end" sideOffset={12} className="w-80 max-w-[calc(100vw-1.5rem)] p-2">
        <DropdownMenuItem onClick={() => openSettings("general")}><Settings />{t("settings.tab_settings")}</DropdownMenuItem>
        {desktop && <DropdownMenuItem disabled={!dictation || changingMiniBar} onClick={() => void toggleMiniBar()}>
          {dictation?.miniBarEnabled ? <PanelBottomClose /> : <PanelBottomOpen />}
          {t(dictation?.miniBarEnabled ? "account.mini_bar_hide" : "account.mini_bar_show")}
        </DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
