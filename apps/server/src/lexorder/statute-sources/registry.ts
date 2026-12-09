import { lawrefbookCategories, statuteMarkdownPath } from "@legalwork/types/lexorder-statute-sources";
import { MAINLAND_JURISDICTION } from "../mainland.js";
export type StatuteSource = {
  id: string;
  title: string;
  repository: string;
  repositoryApi: string;
  branch: string;
  /** A tar.gz or ZIP archive, or a release catalog.json listing one package per kind. */
  downloadUrl: string;
  /** Earlier defaults; a saved status with one of these moves to downloadUrl. */
  legacyDownloadUrls?: readonly string[];
  jurisdiction: string;
  categories: readonly string[];
  /** markdown is parsed from LawRefBook files; prebuilt-json is already in the app's statute format. */
  format: "markdown" | "prebuilt-json";
};

/** Order is precedence for the same law and publication date (bundled text always comes first). */
export const statuteSources: readonly StatuteSource[] = [{
  id: "lexorder-law-data",
  title: "Lexorder law data",
  repository: "https://github.com/zaenzhang/lexorder-law-data",
  repositoryApi: "https://api.github.com/repos/zaenzhang/lexorder-law-data",
  branch: "main",
  downloadUrl: "https://github.com/zaenzhang/lexorder-law-data/releases/latest/download/catalog.json",
  legacyDownloadUrls: ["https://codeload.github.com/zaenzhang/lexorder-law-data/tar.gz/refs/heads/main"],
  jurisdiction: MAINLAND_JURISDICTION,
  categories: [],
  format: "prebuilt-json",
}, {
  id: "lawrefbook",
  title: "LawRefBook/Laws",
  repository: "https://github.com/LawRefBook/Laws",
  repositoryApi: "https://api.github.com/repos/LawRefBook/Laws",
  branch: "master",
  downloadUrl: "https://codeload.github.com/LawRefBook/Laws/tar.gz/refs/heads/master",
  jurisdiction: MAINLAND_JURISDICTION,
  categories: lawrefbookCategories,
  format: "markdown",
}];

export const [lawDataSource, lawrefbookSource] = statuteSources;

export function statuteSource(id: string | undefined): StatuteSource | undefined {
  return statuteSources.find(source => source.id === id);
}

/** Keeps one top-level folder (statutes or cases) of a prebuilt archive and its manifest, dropping the archive wrapper. */
export function prebuiltPath(folder: "statutes" | "cases", name: string): string | null {
  const parts = name.replace(/\\/gu, "/").split("/").filter(Boolean);
  if (parts.some(part => part === ".." || part === ".git")) return null;
  const start = parts.indexOf(folder);
  if (start >= 0 && start <= 1 && /\.json$/iu.test(parts.at(-1) ?? "")) return parts.slice(start).join("/");
  return parts.at(-1) === "manifest.json" && parts.length <= 2 ? "manifest.json" : null;
}

export function sourceMarkdownPath(path: string, source = lawrefbookSource): string | null {
  return statuteMarkdownPath(path, source.categories);
}
