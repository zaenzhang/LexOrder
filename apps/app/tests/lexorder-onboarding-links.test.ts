import { expect, test } from "bun:test";
import { appLinkDestination, parseAppLink } from "../src/lib/app-link";

test("the manual can open only the two explicit setup confirmation pages", () => {
  expect(parseAppLink("legalwork://app/welcome?trial=1")).toBe("/welcome?trial=1");
  expect(parseAppLink("legalwork://app/welcome?practice=1")).toBe("/welcome?practice=1");
  expect(appLinkDestination("legalwork://app/welcome?setup=1", "/workspace/synthetic/session")).toBe("/welcome?setup=1");
  for (const href of ["legalwork://app/welcome", "legalwork://app/welcome?trial=0", "legalwork://app/welcome?practice=1&trial=1", "legalwork://app/welcome?trial=1&setup=1", "legalwork://app/welcome?trial=1&redirect=https://example.invalid", "legalwork://app/welcome?setup=1#run", "legalwork://app/welcome/../home?trial=1"]) expect(parseAppLink(href)).toBeNull();
});
