import { expect, it } from "bun:test";
import { locateUsCodeSection } from "./statute-section.js";

const title = "42 U.S.C. § 1983";
const locator = "§ 1983";
const provision = "§ 1983. Civil action for deprivation of rights \nEvery person who, under color of any statute,\nis subject to this provision.";
const prefix = "Page 5202 TITLE 42—THE PUBLIC HEALTH AND WELFARE § 1983 \nOther material. \n";
const anchor = { text: prefix + provision + "\n(R.S. § 1979)\nEditorial Notes\n" };

it("fixes exactly one title-matched section, excluding neighboring and editorial text", () => {
  const hit = locateUsCodeSection(title, locator, [anchor]);
  expect(hit).toMatchObject({ start: prefix.length, end: prefix.length + provision.length });
  expect(hit?.anchor.text.slice(hit.start, hit.end)).toBe(provision);
});

it("leaves the wrong title, an ambiguous or incomplete section, and nested locators unbound", () => {
  expect(locateUsCodeSection("28 U.S.C. § 1983", locator, [anchor])).toBeUndefined();
  expect(locateUsCodeSection(title, locator, [anchor, anchor])).toBeUndefined();
  expect(locateUsCodeSection(title, locator, [{ text: prefix + provision }])).toBeUndefined();
  expect(locateUsCodeSection(title, "§ 1983(a)", [anchor])).toBeUndefined();
});
