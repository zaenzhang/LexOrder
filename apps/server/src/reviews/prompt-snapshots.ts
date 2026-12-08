import type { ReviewColumn } from "./schema.js";

/** Result prompts can differ within one column after editing and rerunning a cell. */
export function indexResultPrompts() {
  const prompts: ReviewColumn[] = [];
  const indexes = new Map<string, number>();
  const indexOf = (prompt: ReviewColumn | undefined) => {
    if (!prompt) return null;
    const key = JSON.stringify(prompt);
    const previous = indexes.get(key);
    if (previous !== undefined) return previous;
    const index = prompts.length;
    indexes.set(key, index);
    prompts.push(prompt);
    return index;
  };
  return { prompts, indexOf };
}
