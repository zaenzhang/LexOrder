import { lawrefbookCategories, statuteMarkdownPath } from "@legalwork/types/lexorder-statute-sources";
import { MAINLAND_JURISDICTION } from "../mainland.js";
export type StatuteSource = {
  id: string;
  title: string;
  repository: string;
  repositoryApi: string;
  branch: string;
  downloadUrl: string;
  jurisdiction: string;
  categories: readonly string[];
};

export const statuteSources: readonly StatuteSource[] = [{
  id: "lawrefbook",
  title: "LawRefBook/Laws",
  repository: "https://github.com/LawRefBook/Laws",
  repositoryApi: "https://api.github.com/repos/LawRefBook/Laws",
  branch: "master",
  downloadUrl: "https://codeload.github.com/LawRefBook/Laws/tar.gz/refs/heads/master",
  jurisdiction: MAINLAND_JURISDICTION,
  categories: lawrefbookCategories,
}];

export const lawrefbookSource = statuteSources[0];

export function sourceMarkdownPath(path: string, source = lawrefbookSource): string | null {
  return statuteMarkdownPath(path, source.categories);
}
