import { Button } from "@/components/ui/button";
import { desktopBridge } from "@/app/lib/desktop";
import { t } from "@/i18n";
import { useLocale } from "@/i18n/use-locale";

const menus = [
  { id: "File", label: "menu.file" },
  { id: "Edit", label: "menu.edit" },
  { id: "View", label: "menu.view" },
  { id: "Help", label: "menu.help" },
] as const;

// Use the installed native menus, including their roles and accelerators.
export function WindowMenubar() {
  useLocale();
  return (
    <nav aria-label={t("menu.application")} className="hidden h-full items-center titlebar-no-drag windows:flex">
      {menus.map((menu) => (
        <Button
          key={menu.id}
          variant="ghost"
          size="sm"
          className="px-2 text-muted-foreground"
          aria-haspopup="menu"
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            void desktopBridge.__showApplicationMenu(menu.id, { x: rect.left, y: rect.bottom });
          }}
          onKeyDown={(event) => {
            if (event.key !== "ArrowDown") return;
            event.preventDefault();
            event.currentTarget.click();
          }}
        >
          {t(menu.label)}
        </Button>
      ))}
    </nav>
  );
}
