/** Presentation only; execution and pinned workflow identities stay unchanged. */
export function chineseBundledWorkflowTitle(name: string): string | undefined {
  const normalized = name.toLowerCase().replace(/\s+/g, "-");
  if (/(?:^|-)workflow-cn-chronology$/.test(normalized)) return "生成事实时间线";
  if (/(?:^|-)workflow-cn-cite-check$/.test(normalized)) return "核对文书引文";
  return undefined;
}
