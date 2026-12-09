// Gallery tipFor's member list, narrowed to the user's title/date-only design.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Popover } from "@base-ui/react/popover";
import { currentLocale } from "@/i18n";
import type { FactEvent } from "./fact-chronology-data";
import type { DatedFact } from "./fact-chronology-scale";

/** Use recorded labels; calendar drawing bounds never become asserted days. */
export function timelineHoverRange(events: DatedFact[], separator: string) {
  const first = events.slice().sort((left, right) => left.date.range[0] - right.date.range[0])[0];
  if (!first) return "";
  const last = events.reduce((latest, event) => event.date.range[1] > latest.date.range[1] ? event : latest, first);
  return first.date.label === last.date.label ? first.date.label : first.date.label + separator + last.date.label;
}

const clock = /^(?<time>(?:[01]\d|2[0-3]):[0-5]\d)(?::(?<seconds>[0-5]\d)(?<fraction>[.,]\d+)?)?(?<zone>Z|[+-]\d{2}:?\d{2})?$/u;
function readableClock(value: string) {
  const parts = clock.exec(value)?.groups;
  if (!parts) return null;
  const seconds = parts.seconds && (parts.seconds !== "00" || parts.fraction) ? ":" + parts.seconds + (parts.fraction ?? "") : "";
  const zone = parts.zone === "Z" ? "UTC" : parts.zone
    ? "UTC" + (parts.zone.includes(":") ? parts.zone : parts.zone.slice(0, 3) + ":" + parts.zone.slice(3))
    : currentLocale() === "zh" ? "（时区待核）" : currentLocale() === "de" ? "(Zeitzone offen)" : "(timezone unconfirmed)";
  return parts.time + seconds + " " + zone;
}
/** Format recorded clock text without converting offsets or adding date precision. */
export function timelineDateTime(event: DatedFact) {
  if (event.date.precision !== "day") return event.date.label;
  if (event.date.time) {
    const time = readableClock(event.date.time);
    return time ? event.date.label + " " + time : event.date.label;
  }
  const raw = event.date.text.trim();
  if (raw.slice(0, 10) !== event.date.start || !/^[T ]$/u.test(raw[10] ?? "")) return event.date.label;
  const time = readableClock(raw.slice(11));
  return time ? event.date.label + " " + time : event.date.label;
}
export function TimelineHoverDetails({ events, maxHeight, onSelect }: {
  events: DatedFact[]; maxHeight?: string; onSelect(event: DatedFact, trigger: HTMLButtonElement): void;
}) {
  return <div data-fact-tooltip-body className="fact-tip-body" style={{ maxHeight }}>
    {events.map(event => <article key={event.id} data-fact-tooltip-event={event.id} className="fact-tip-event">
      <button type="button" className="fact-tip-title rounded-sm text-start underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
        onClick={click => onSelect(event, click.currentTarget)}>{event.title}</button>
      <p className="fact-tip-meta" data-date-precision={event.date.precision}>{timelineDateTime(event)}</p>
    </article>)}
  </div>;
}

function PositionedTimelineTooltip({ events, onSelect, finalFocus }: {
  events: DatedFact[]; onSelect(event: DatedFact, trigger: HTMLButtonElement): void;
  finalFocus(): HTMLElement | false;
}) {
  const [headerBottom, setHeaderBottom] = useState(0);
  useLayoutEffect(() => {
    const header = document.querySelector(".lw-window-topbar");
    if (!header) return;
    const measure = () => setHeaderBottom(Math.max(0, header.getBoundingClientRect().bottom));
    measure(); const observer = new ResizeObserver(measure); observer.observe(header);
    window.addEventListener("resize", measure);
    return () => { observer.disconnect(); window.removeEventListener("resize", measure); };
  }, []);
  return <Popover.Positioner side="top" sideOffset={8}
    collisionPadding={{ top: headerBottom + 8, right: 8, bottom: 8, left: 8 }} className="isolate z-50">
    <Popover.Popup data-slot="fact-timeline-tooltip" className="lw-tauri-chronology tauri-workbench gallery-palette fact-timeline-tooltip"
      initialFocus={false} finalFocus={finalFocus} aria-label={currentLocale() === "zh" ? "事件" : currentLocale() === "de" ? "Ereignisse" : "Events"}>
      <TimelineHoverDetails events={events} onSelect={onSelect} maxHeight={`min(460px, calc(var(--available-height) - 20px), calc(100dvh - ${headerBottom + 36}px))`} />
      <Popover.Arrow data-slot="fact-tooltip-arrow" className="fact-tip-arrow" />
    </Popover.Popup>
  </Popover.Positioner>;
}
export const TimelineTooltipTrigger = Popover.Trigger;
export function TimelineMarkTooltip({ events, onSelect, children, active = true }: {
  events: DatedFact[]; onSelect(event: FactEvent, trigger?: HTMLElement): void;
  children(trigger: { ref: RefObject<HTMLButtonElement | null>; id: string; onFocus(): void }): ReactNode;
  active?: boolean;
}) {
  const [open, setOpen] = useState(false), trigger = useRef<HTMLButtonElement>(null), id = useId();
  const [handle] = useState(() => Popover.createHandle());
  const returnOnEscape = useRef(false), returningFocus = useRef(false);
  useEffect(() => { if (!active) { returnOnEscape.current = false; setOpen(false); } }, [active]);
  return <Popover.Root handle={handle} modal={false} triggerId={active && open ? id : null} open={active && open} onOpenChange={(next, details) => {
    if (!active) { setOpen(false); return; }
    if (details.reason === "trigger-press") {
      // The chart mark retains its existing zoom/open action; the member titles
      // are the popup's direct action. Do not let a click reopen this preview.
      details.cancel(); handle.close(); return;
    }
    returnOnEscape.current = !next && details.reason === "escape-key";
    setOpen(next);
  }}>
    {children({ ref: trigger, id, onFocus: () => {
      if (!active || returningFocus.current) return;
      // Public handle.open also upgrades a mouse-hover opening to managed focus.
      handle.open(id);
    } })}
    <Popover.Portal><PositionedTimelineTooltip events={events} onSelect={event => {
      if (active) { handle.close(); onSelect(event, trigger.current ?? undefined); }
    }} finalFocus={() => {
      const target = trigger.current;
      if (!active || !returnOnEscape.current || !target) return false;
      // Scope suppression to this synchronous return. A later real Tab into the
      // mark must open the list again, including after an Escape on the mark itself.
      returningFocus.current = true;
      try { target.focus({ preventScroll: true }); }
      finally { returningFocus.current = false; }
      return false;
    }} /></Popover.Portal>
  </Popover.Root>;
}
