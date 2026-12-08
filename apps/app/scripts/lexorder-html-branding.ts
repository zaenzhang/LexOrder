import { basename } from "node:path";
import type { Plugin } from "vite";
import { LEXORDER_APP_NAME } from "../src/app/lexorder-brand";

const TITLES: Record<string, string> = {
  "index.html": "",
  "taskpane.html": "",
  "overlay.html": " Overlay",
  "live-overlay.html": " Live Overlay",
};

/** Apply before Vite resolves public asset URLs, including packaged file:// builds. */
export function lexorderHtmlBranding(): Plugin {
  return {
    name: "lexorder-html-branding",
    transformIndexHtml: {
      order: "pre",
      handler(html, context) {
        const suffix = TITLES[basename(context.filename)];
        if (suffix === undefined) return html;
        return html
          .replace(/<title>[^<]*<\/title>/, "<title>" + LEXORDER_APP_NAME + suffix + "</title>")
          .replace(/\s*<link\b[^>]*\brel="(?:icon|apple-touch-icon)"[^>]*>/g, "")
          .replace("</head>", [
            '    <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />',
            '    <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png" />',
            '    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />',
            "  </head>",
          ].join("\n"));
      },
    },
  };
}
