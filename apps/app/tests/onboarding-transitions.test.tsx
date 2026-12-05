import { describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { compareProviders } from "../src/app/utils/providers";
import { OfficeStep } from "../src/react-app/domains/onboarding/office-step";

/**
 * Onboarding steps replace each other in one render. A step that renders
 * nothing while it loads, or a screen that fades in after an opaque step,
 * shows the bare app for a moment.
 */
describe("onboarding transitions", () => {
  test("the Office step covers the app while it checks for Office", () => {
    const html = renderToStaticMarkup(React.createElement(OfficeStep, { onDone: () => {} }));
    expect(html).toContain("fixed inset-0 z-40");
  });
});

describe("provider order in the connect dialog", () => {
  test("only Eigenwelt is pinned, every other provider sorts by name", () => {
    const providers = [
      { id: "302ai", name: "302.AI" },
      { id: "opencode", name: "OpenCode Zen" },
      { id: "anthropic", name: "Anthropic" },
      { id: "abacus", name: "Abacus" },
      { id: "OpenAI", name: "OpenAI" },
      { id: "eigenwelt", name: "Eigenwelt Subscription" },
      { id: "mistral", name: "Mistral" },
    ];
    expect(providers.toSorted(compareProviders).map((provider) => provider.id)).toEqual([
      "eigenwelt",
      "302ai",
      "abacus",
      "anthropic",
      "mistral",
      "OpenAI",
      "opencode",
    ]);
  });
});
