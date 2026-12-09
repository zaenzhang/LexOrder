/** LawRefBook/Laws category folders that hold statutes. Shared so uploads filter like the server import. */
export const lawrefbookCategories: readonly string[] = [
  "宪法", "宪法相关法", "民法典", "民法商法", "行政法", "经济法", "社会法", "刑法",
  "诉讼与非诉讼程序法", "行政法规", "部门规章", "司法解释", "法律解释", "生态环境法",
  "有关法律问题和重大问题的决定",
];

/** Archive wrappers are discarded; cases, DLC and non-statute metadata are not imported. */
export function statuteMarkdownPath(path: string, categories: readonly string[] = lawrefbookCategories): string | null {
  const parts = path.replace(/\\/gu, "/").split("/").filter(Boolean);
  if (parts.some(part => part === ".." || part === "案例" || part === ".git" || part === "DLC")) return null;
  const category = parts.findIndex(part => categories.includes(part));
  if (category < 0) return null;
  const file = parts.at(-1);
  if (!file || !/\.md$/iu.test(file) || /^_index\.md$/iu.test(file)) return null;
  return parts.slice(category).join("/");
}
