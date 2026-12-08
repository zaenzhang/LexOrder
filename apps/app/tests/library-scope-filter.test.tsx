import "./fixtures/browser-dom";
import { afterEach, expect, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { ContentApplicabilityFilter, contentJurisdictionLabel } from "../src/lexorder/library-applicability";
import { CONTENT_JURISDICTION_OPTIONS } from "@legalwork/types/content-applicability";
import { setLocale } from "../src/i18n";

afterEach(() => setLocale("en"));
const settle = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); }); };

test("the nineteen declared jurisdictions have distinct complete labels in all three interface languages", () => {
  expect(CONTENT_JURISDICTION_OPTIONS.map(option => option.value)).toEqual(["cn-mainland", "cn-hk", "GB-EW", "GB-SCT", "GB-NIR", "GB", "DE", "EU", "FR", "JP", "SG", "US", "US-FED", "US-CA", "US-NY", "US-DE", "AT", "INT", "INT-ECHR"]);
  for (const locale of ["zh", "en", "de"] satisfies Array<"zh" | "en" | "de">) {
    setLocale(locale);
    const labels = CONTENT_JURISDICTION_OPTIONS.map(option => contentJurisdictionLabel(option.value));
    expect(new Set(labels).size).toBe(19);
    for (const option of CONTENT_JURISDICTION_OPTIONS) {
      expect(contentJurisdictionLabel(option.value)).not.toBe(option.value);
      expect(contentJurisdictionLabel(option.value)).not.toContain("占位");
    }
    expect(contentJurisdictionLabel("DE")).not.toBe(contentJurisdictionLabel("US-DE"));
    expect(contentJurisdictionLabel("GB")).not.toBe(contentJurisdictionLabel("GB-EW"));
  }
});

test("six general workflows keep every jurisdiction choice visible with honest counts and no diagnostic totals", async () => {
  setLocale("zh");
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<ContentApplicabilityFilter value="all" onChange={() => {}}
      items={Array.from({ length: 6 }, () => ({ kind: "general", codes: [] }))} />));
    const trigger = host.querySelector<HTMLButtonElement>('[role="combobox"]');
    if (!trigger) throw new Error("Missing jurisdiction filter");
    await act(async () => trigger.click()); await settle();
    const options = Array.from(document.querySelectorAll('[role="option"]')).map(option => option.textContent?.trim());
    for (const label of ["全部 (6)", "通用 (6)", "中国内地 (0)", "德国 (0)", "英格兰和威尔士 (0)", "美国联邦 (0)", "未标注 (0)"]) expect(options).toContain(label);
    expect(document.body.textContent).not.toContain("内容总数");
    expect(document.body.textContent).not.toContain("混合范围");
  } finally { await act(async () => root.unmount()); host.remove(); }
});

test("an empty active jurisdiction stays selected and can return to All while all categories remain available", async () => {
  setLocale("zh"); let selected = "jurisdiction:cn-mainland";
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<ContentApplicabilityFilter value="jurisdiction:cn-mainland" onChange={value => { selected = value; }} items={[{ kind: "general", codes: [] }]} />));
    const trigger = host.querySelector<HTMLButtonElement>('[role="combobox"]');
    if (!trigger) throw new Error("Missing jurisdiction filter");
    await act(async () => trigger.click()); await settle();
    const options = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'));
    const labels = options.map(option => option.textContent?.trim());
    for (const label of ["全部 (1)", "通用 (1)", "中国内地 (0)", "德国 (0)", "美国联邦 (0)"]) expect(labels).toContain(label);
    const all = options[0];
    if (!all) throw new Error("Missing All option");
    await act(async () => all.focus()); await settle();
    await act(async () => all.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(selected).toBe("all");
  } finally { await act(async () => root.unmount()); host.remove(); }
});
