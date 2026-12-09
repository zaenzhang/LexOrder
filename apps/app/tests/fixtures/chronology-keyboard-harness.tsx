import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { TimelineMarkTooltip, TimelineTooltipTrigger } from "../../src/lexorder/chronology/tauri/timeline-tooltip";
import type { DatedFact } from "../../src/lexorder/chronology/tauri/fact-chronology-scale";
import "../../src/lexorder/chronology/tauri/fact-chronology.css";

const start = Date.parse("2026-10-16T00:00:00Z");
const events = [1, 2, 3].map<DatedFact>(index => ({ id: String(index).repeat(64), title: `Synthetic fact ${index}`, description: "",
  type: "unspecified", actors: [], tags: [], confidence: null, planned: false, dateChosen: false,
  date: { start: "2026-10-16", end: "", time: "", precision: "day", text: "2026-10-16T10:15:00+02:00", basis: "", label: "2026-10-16", range: [start, start + 86_400_000] },
  review: { status: "unreviewed", verified: false, key: false, note: "" }, sources: [] }));

function Harness() {
  const [selected, setSelected] = useState(""), [markActions, setMarkActions] = useState(0), [stableTrigger, setStableTrigger] = useState(false);
  const restore = useRef<HTMLElement | undefined>(undefined);
  return <main>
    <button id="before">Before chronology</button>
    <div style={{ display: "inline-block", margin: "100px 40px" }}><TimelineMarkTooltip events={events} onSelect={(event, trigger) => {
      restore.current = trigger; setStableTrigger(trigger?.hasAttribute("data-test-mark") === true); setSelected(event.id);
    }}>{trigger => <TimelineTooltipTrigger id={trigger.id} openOnHover delay={0} render={<button data-test-mark
      ref={trigger.ref} onFocus={trigger.onFocus} onClick={() => setMarkActions(value => value + 1)} style={{ width: 40, height: 32 }}>3</button>} />}</TimelineMarkTooltip></div>
    <button id="after">After chronology</button>
    <output id="selection" data-selected={selected} data-stable-trigger={stableTrigger} />
    <output id="mark-actions">{markActions}</output>
    <output id="last-tab" />
    {selected && <section role="dialog" id="fact-detail"><p>{events.find(event => event.id === selected)?.title}</p>
      <button id="close-detail" autoFocus onClick={() => { setSelected(""); restore.current?.focus(); }}>Close detail</button>
    </section>}
  </main>;
}
document.addEventListener("keydown", event => {
  if (event.key === "Tab") queueMicrotask(() => {
    const output = document.getElementById("last-tab");
    if (output) output.dataset.defaultPrevented = String(event.defaultPrevented);
  });
});
const root = document.getElementById("root");
if (!root) throw new Error("Missing harness root");
createRoot(root).render(<Harness />);
