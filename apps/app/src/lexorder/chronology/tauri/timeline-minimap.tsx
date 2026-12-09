// Later Goose timeline.tsx:568–657, 4097b828 / 1e3cd2b77.
// Current date ranges remain half-open; the host retains its two-day zoom floor.
import { useRef, useState, type PointerEvent, type RefObject } from "react";
import { useWorkbenchLanguage } from "@/lexorder/tauri-workbench/workbench-language";
import { clampWindow, day, densityBars, displayDay, minSpan, type DatedFact, type TimeWindow } from "./fact-chronology-scale";

export function TimelineMinimap({ items, domain, view, gap, width, overviewRef, onView, onReset }: {
  items: DatedFact[]; domain: TimeWindow; view: TimeWindow; gap?: TimeWindow;
  width: number; overviewRef: RefObject<HTMLDivElement | null>;
  onView(view: TimeWindow): void; onReset(): void;
}) {
  const { locale, t } = useWorkbenchLanguage();
  const [brush, setBrush] = useState<TimeWindow | null>(null);
  const gesture = useRef<{ id: number; kind: "brush" | "pan" | "left" | "right"; start: number; x: number; view: TimeWindow } | null>(null);
  const lastClick = useRef<number | null>(null);
  const zoomed = view[1] - view[0] < (domain[1] - domain[0]) * .995;
  const language = locale === "zh" ? "zh-CN" : locale;
  const toTime = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (!box.width) return null;
    return domain[0] + Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * (domain[1] - domain[0]);
  };
  const toX = (time: number) => Math.max(0, Math.min(width, (time - domain[0]) / (domain[1] - domain[0]) * width));
  const apply = (from: number, to: number) => onView(clampWindow([from, to], domain));
  const cancel = () => { gesture.current = null; setBrush(null); };
  const onDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0) return;
    const time = toTime(event);
    if (time === null) return;
    event.preventDefault(); event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    const target = event.target instanceof Element ? event.target : null;
    const handle = target?.getAttribute("data-handle");
    const kind = handle === "left" || handle === "right" ? handle : target?.closest("[data-window]") ? "pan" : "brush";
    gesture.current = { id: event.pointerId, kind, start: time, x: event.clientX, view };
    if (kind === "brush") setBrush([time, time]);
  };
  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    const time = toTime(event);
    if (time === null) { cancel(); return; }
    if (current.kind === "brush") setBrush([current.start, time]);
    else if (current.kind === "pan") {
      const span = current.view[1] - current.view[0];
      const from = Math.max(domain[0], Math.min(domain[1] - span, current.view[0] + time - current.start));
      apply(from, from + span);
    } else if (current.kind === "left") apply(Math.min(time, current.view[1] - minSpan), current.view[1]);
    else apply(current.view[0], Math.max(time, current.view[0] + minSpan));
  };
  const onUp = (event: PointerEvent<HTMLDivElement>) => {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    cancel();
    const still = Math.abs(event.clientX - current.x) < 4;
    const double = still && lastClick.current !== null && event.timeStamp - lastClick.current < 350;
    lastClick.current = still ? event.timeStamp : null;
    if (double) { lastClick.current = null; onReset(); return; }
    if (current.kind !== "brush") return;
    const time = toTime(event);
    if (time === null) return;
    if (!still) { apply(Math.min(current.start, time), Math.max(current.start, time)); return; }
    const half = zoomed ? (view[1] - view[0]) / 2 : 60 * day;
    apply(time - half, time + half);
  };
  const shownBrush = brush ? [Math.min(...brush), Math.max(...brush)] : null;
  return <div ref={overviewRef} data-slot="fact-timeline-overview" data-fact-context
    role="slider" tabIndex={0} aria-label={t("Time window", "时间窗口", "Zeitfenster")}
    aria-valuemin={domain[0]} aria-valuemax={domain[1]} aria-valuenow={view[0]}
    aria-valuetext={displayDay(view[0], language) + t(" to ", "至", " bis ") + displayDay(view[1] - 1, language)}
    onKeyDown={event => {
      const span = view[1] - view[0];
      if (event.key === "Home") apply(domain[0], domain[0] + span);
      else if (event.key === "End") apply(domain[1] - span, domain[1]);
      else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        const shift = span / 4 * (event.key === "ArrowRight" ? 1 : -1);
        apply(view[0] + shift, view[1] + shift);
      } else return;
      event.preventDefault(); event.stopPropagation();
    }}
    onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={cancel} onLostPointerCapture={cancel}
    className="fact-minimap relative h-9 cursor-crosshair touch-none select-none rounded-md border border-border bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring">
    <span aria-hidden className="pointer-events-none absolute inset-x-1 bottom-0.5 h-px bg-border" />
    {densityBars(items, domain, width).map(bar => <span key={bar.index} aria-hidden data-slot="fact-density-bar" data-count={bar.total}
      className="pointer-events-none absolute bottom-0.5 rounded-t-[2px] opacity-70"
      style={{ left: bar.left * width + 1, width: bar.width, height: bar.height, background: "var(--fact-overview-color)" }} />)}
    {gap && <span aria-hidden data-slot="fact-overview-gap" className="pointer-events-none absolute inset-y-0"
      style={{ left: toX(gap[0]), width: toX(gap[1]) - toX(gap[0]), background: "repeating-linear-gradient(135deg, transparent 0 4px, color-mix(in srgb, var(--muted-foreground) 30%, transparent) 4px 5px)" }} />}
    {zoomed && <>
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 bg-card/60" style={{ width: toX(view[0]) }} />
      <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 bg-card/60" style={{ left: toX(view[1]) }} />
      <span data-window="" data-slot="fact-viewport-window" aria-hidden
        className="absolute -inset-y-px cursor-grab rounded-md border-[1.5px] border-(--fact-overview-color) active:cursor-grabbing"
        style={{ left: toX(view[0]), width: Math.max(6, toX(view[1]) - toX(view[0])) }}>
        <span data-handle="left" className="absolute left-0 top-1/2 h-[18px] w-[7px] -translate-x-1/2 -translate-y-1/2 cursor-ew-resize rounded-sm border-[1.5px] border-(--fact-overview-color) bg-card" />
        <span data-handle="right" className="absolute left-full top-1/2 h-[18px] w-[7px] -translate-x-1/2 -translate-y-1/2 cursor-ew-resize rounded-sm border-[1.5px] border-(--fact-overview-color) bg-card" />
      </span>
    </>}
    {shownBrush && <span aria-hidden data-slot="fact-overview-brush" className="pointer-events-none absolute inset-y-0 border border-dashed border-(--fact-overview-color)"
      style={{ left: toX(shownBrush[0]), width: toX(shownBrush[1]) - toX(shownBrush[0]), background: "color-mix(in srgb, var(--fact-overview-color) 15%, transparent)" }} />}
  </div>;
}
