import { copyFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const addinRoot = fileURLToPath(new URL(".", import.meta.url));
const appRoot = resolve(addinRoot, "../../..");
const outDir = resolve(appRoot, "dist-word-addin/wps");

/** Build Word first, then this independent child directory; see INTEGRATION-P9BW. */
export default defineConfig({
  root: addinRoot,
  envDir: appRoot,
  base: "/word-addin/wps/",
  publicDir: false,
  define: {
    "import.meta.env.VITE_LEGALWORK_APP_VERSION": JSON.stringify(process.env.VITE_LEGALWORK_APP_VERSION || "0.0.0"),
    "import.meta.env.VITE_LEGALWORK_DEPLOYMENT": JSON.stringify("web"),
  },
  plugins: [
    tailwindcss(),
    react(),
    {
      name: "lexorder-wps-manifest",
      apply: "build",
      closeBundle() {
        mkdirSync(outDir, { recursive: true });
        for (const name of ["index.html", "main.js", "ribbon.xml"]) {
          copyFileSync(resolve(addinRoot, "manifest", name), resolve(outDir, name));
        }
      },
    },
  ],
  resolve: { alias: { "@": resolve(appRoot, "src") } },
  build: {
    target: "es2022",
    outDir,
    // This removes only the WPS child directory, leaving the Word bundle intact.
    emptyOutDir: process.env.LEGALWORK_PANE_KEEP_DIST !== "1",
    rollupOptions: { input: { taskpane: resolve(addinRoot, "taskpane.html") } },
  },
});
