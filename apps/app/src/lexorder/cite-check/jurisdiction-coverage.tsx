import type { JurisdictionCitationCoverage } from "@legalwork/types/lexorder-multi-cite-check";
import { jurisdictionLabel } from "@legalwork/types/lexorder-multi-jurisdiction";
import { resourceCatalogCopy } from "../resource-catalog-copy";

export function JurisdictionCoverage({ coverage }: { coverage?: JurisdictionCitationCoverage }) {
  if (!coverage) return <p className="text-xs text-[var(--lw-text-secondary)]">此为旧版核对结果，未记录多法域覆盖范围。重新核对后可查看。</p>;
  const labels = (values: string[]) => values.length ? values.map(jurisdictionLabel).join("、") : "未设置";
  const copy = resourceCatalogCopy();
  return <section aria-label="本次引注档案范围" className="space-y-1 text-xs text-[var(--lw-text-secondary)]">
    <p>法院地：{coverage.context.forum ? jurisdictionLabel(coverage.context.forum) : "未设置"}；准据法：{labels(coverage.context.governingLaw)}；比较法：{labels(coverage.context.comparative)}。</p>
    <p>本次已读取：{coverage.profiles.length ? coverage.profiles.map(profile => jurisdictionLabel(profile.jurisdiction)).join("、") : "暂无可用档案"}（草案）。</p>
    {coverage.profiles.map(profile => <p key={profile.profileId}>{jurisdictionLabel(profile.jurisdiction)}：{profile.jurisdiction === "cn-mainland" ? copy.original : copy.format}（{profile.version === "bundled" ? copy.bundled : profile.version}）。</p>)}
    {coverage.notes.map(note => <p key={note}>{note}</p>)}
  </section>;
}
