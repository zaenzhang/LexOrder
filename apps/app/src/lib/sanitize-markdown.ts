import DOMPurify from "dompurify";

const REMOTE_URL = /(^|[\s,])(https?:)?\/\//i;
const ALLOWED_STYLE_PROPERTIES = new Set([
  "background-color",
  "color",
  "font-style",
  "font-weight",
  "max-height",
  "text-align",
  "text-decoration",
]);
const SAFE_STYLE_VALUE = /^[\w\s#.%,-]+$/;

/**
 * Keeps only the declarations our renderers emit (shiki colours, table
 * alignment, image preview height). Anything else — url(), positioning,
 * overlays — could load remote content or dress markup up as app UI.
 */
function filterStyle(style: string) {
  return style
    .split(";")
    .map((declaration) => declaration.trim())
    .filter((declaration) => {
      const separator = declaration.indexOf(":");
      if (separator < 0) return false;
      const property = declaration.slice(0, separator).trim().toLowerCase();
      const value = declaration.slice(separator + 1).trim();
      return (ALLOWED_STYLE_PROPERTIES.has(property) || property.startsWith("--shiki-"))
        && SAFE_STYLE_VALUE.test(value);
    })
    .join(";");
}

// Without a DOM (tests rendering on the server) DOMPurify cannot sanitize or take hooks; tests stub the shared instance.
const purifier = DOMPurify.isSupported ? DOMPurify() : DOMPurify;

// Remote media in chat would load as soon as the message renders, telling the
// sender the chat was opened and from where. Local, data: and app-protocol
// sources keep working.
purifier.addHook?.("afterSanitizeAttributes", (node) => {
  for (const attribute of ["src", "srcset", "poster"]) {
    const value = node.getAttribute(attribute);
    if (value && REMOTE_URL.test(value.trim())) node.removeAttribute(attribute);
  }
  const style = node.getAttribute("style");
  if (style === null) return;
  const filtered = filterStyle(style);
  if (filtered) node.setAttribute("style", filtered);
  else node.removeAttribute("style");
});

/**
 * Strips scripts, event handlers and other executable markup from rendered
 * markdown. Every markdown renderer must pass its HTML through this before
 * handing it to `dangerouslySetInnerHTML` — the app document holds the desktop
 * bridge, so markup that runs there runs with the user's own privileges.
 *
 * The allowed attributes are the ones our renderers emit themselves (shiki
 * highlighting, image toggles, link and task references).
 */
export function sanitizeMarkdownHtml(value: string) {
  return purifier.sanitize(value, {
    ADD_ATTR: [
      "checked",
      "class",
      "data-legalwork-file-badge",
      "data-legalwork-image-preview",
      "data-legalwork-image-toggle",
      "data-legalwork-image-toggle-label",
      "data-legalwork-legalmemory-ref",
      "data-legalwork-link-href",
      "data-legalwork-app-link",
      "data-legalwork-link-chevron",
      "data-legalwork-shiki",
      "data-legalwork-task-ref",
      "data-legalwork-view-ref",
      "data-legalwork-wiki-ref",
      "data-legalwork-view-block",
      "decoding",
      "disabled",
      "hidden",
      "loading",
      "rel",
      "start",
      "style",
      "target",
    ],
  });
}
