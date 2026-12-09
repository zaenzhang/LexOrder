/** Original comparison pane delegates physical pages to the shared archive viewer. */
import { OriginalFile } from "./materials";
export type PdfMarkPart = { page: number | null; text: string; before: string; after: string };
export default function ComparisonPdf({ id, label, excerpt }: { id: string; bytes: ArrayBuffer; label: string; excerpt: { page: number; quote: string; difference?: { start: number; end: number } } }) {
  return <div className="flex h-96 min-h-0 flex-col"><OriginalFile id={id} name={label} fill pdf focus={{ page: excerpt.page, text: excerpt.quote }} /></div>;
}
