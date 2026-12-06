import { useId, useRef, type HTMLInputTypeAttribute, type ReactNode } from "react";
import type { BillingAllocation, BillingSettings } from "@legalwork/types/lexorder-billing";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export const currencyOptions: { value: BillingSettings["defaultCurrency"]; label: string }[] = [
  { value: "CNY", label: "人民币 CNY" }, { value: "EUR", label: "欧元 EUR" }, { value: "USD", label: "美元 USD" },
  { value: "HKD", label: "港币 HKD" }, { value: "GBP", label: "英镑 GBP" },
];
export const provinceOptions = [
  { value: "CN-34", label: "安徽" }, { value: "CN-33", label: "浙江" }, { value: "CN-44", label: "广东" },
  { value: "CN-31", label: "上海" }, { value: "CN", label: "其他地区（展示全国参考）" },
];

export function billingToday(): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (name: string) => parts.find(item => item.type === name)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
/** Preserve every decimal digit, including aggregate amounts and negative sub-unit balances. */
export function moneyText(amount: string, currency: string): string {
  const parsed = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(amount);
  if (!parsed) return `${currency} ${amount}`;
  const negative = parsed[1] === "-";
  const whole = BigInt(parsed[2]);
  const fraction = (parsed[3] ?? "").padEnd(2, "0");
  const negativeZero = negative && whole === 0n;
  const formatter = new Intl.NumberFormat("zh-CN", {
    style: "currency", currency, currencyDisplay: "code", minimumFractionDigits: 2, maximumFractionDigits: 2,
  });
  // BigInt has no negative zero. Use -1 only to obtain the locale's minus-sign placement.
  const signedWhole = negativeZero ? -1n : negative ? -whole : whole;
  return formatter.formatToParts(signedWhole).map(part => part.type === "fraction" ? fraction
    : negativeZero && part.type === "integer" ? "0" : part.value).join("");
}
export const percentText = (bps: number) => new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 }).format(bps / 100) + "%";
export function percentageBps(value: string): number {
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) throw new Error("比例须填写 0 至 100 的百分数，最多两位小数。");
  const bps = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  if (bps > 10000) throw new Error("比例不能超过 100%。");
  return bps;
}

/** Repeated submission of unchanged fields reuses its UUID; editing/success starts another request. */
export function useBillingRequestId() {
  const request = useRef<{ fingerprint: string; id: string } | null>(null);
  return {
    forInput(input: unknown) {
      const fingerprint = JSON.stringify(input);
      if (!request.current || request.current.fingerprint !== fingerprint) request.current = { fingerprint, id: crypto.randomUUID() };
      return request.current.id;
    },
    reset() { request.current = null; },
  };
}

export function BillingSection({ title, children }: { title: string; children: ReactNode }) {
  return <Card variant="outline" size="sm" className="min-w-0"><CardHeader><CardTitle>{title}</CardTitle></CardHeader><CardContent className="min-w-0 space-y-4 wrap-anywhere">{children}</CardContent></Card>;
}
export function BillingError({ error, retry }: { error: unknown; retry?: () => void }) {
  if (!error) return null;
  return <div role="alert" className="min-w-0 space-y-2 wrap-anywhere rounded-[var(--lw-radius-lg)] border border-destructive/30 p-3 text-sm text-destructive">
    <p>{error instanceof Error ? `操作未完成：${error.message}` : "操作未完成，请重试。"}</p>
    {retry && <Button type="button" size="sm" variant="outline" onClick={retry}>重新加载</Button>}
  </div>;
}
export function BillingNotes({ notes }: { notes: readonly string[] }) {
  if (!notes.length) return null;
  return <ul className="list-disc space-y-1 wrap-anywhere ps-4 text-sm text-[var(--lw-text-secondary)]">{[...new Set(notes)].map(note => <li key={note}>{note}</li>)}</ul>;
}
export function TextField({ label, value, onChange, type = "text", required = false, hint, maxLength = 2000, inputMode, min, step }: {
  label: string; value: string; onChange: (value: string) => void; type?: HTMLInputTypeAttribute; required?: boolean;
  hint?: string; maxLength?: number; inputMode?: "decimal" | "numeric" | "text"; min?: string; step?: string;
}) {
  const id = useId();
  return <div className="min-w-0 space-y-2"><Label htmlFor={id}>{label}</Label>
    <Input id={id} type={type} value={value} onChange={event => onChange(event.currentTarget.value)} required={required}
      maxLength={maxLength} inputMode={inputMode} min={min} step={step} aria-describedby={hint ? id + "-hint" : undefined} />
    {hint && <p id={id + "-hint"} className="text-xs leading-relaxed text-[var(--lw-text-secondary)]">{hint}</p>}
  </div>;
}
export function NotesField({ label = "备注", value, onChange }: { label?: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  return <div className="min-w-0 space-y-2"><Label htmlFor={id}>{label}</Label><Textarea id={id} value={value}
    maxLength={2000} onChange={event => onChange(event.currentTarget.value)} /></div>;
}
export function Choice<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void;
}) {
  const id = useId();
  return <div className="min-w-0 space-y-2"><Label htmlFor={id}>{label}</Label>
    <Select value={value} items={[...options]} onValueChange={next => { const item = options.find(option => option.value === next); if (item) onChange(item.value); }}>
      <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger><SelectContent>
        {options.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
      </SelectContent>
    </Select>
  </div>;
}
export function CheckField({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <Label className="flex min-w-0 items-start gap-2 wrap-anywhere leading-relaxed"><input type="checkbox" checked={checked} className="mt-1 shrink-0 accent-current focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
    onChange={event => onChange(event.currentTarget.checked)} /><span>{label}</span></Label>;
}
export function SourceLink({ url, children }: { url: string; children: ReactNode }) {
  if (!/^https?:\/\//i.test(url)) return <span>{children}</span>;
  return <a className="underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring" href={url} target="_blank" rel="noopener noreferrer">{children}</a>;
}
export type AllocationTarget = { id: string; label: string; amount: string };
export function allocationValues(values: Record<string, string>, targets: readonly AllocationTarget[]): BillingAllocation[] {
  return targets.flatMap(target => {
    const amount = values[target.id]?.trim();
    return amount && !/^0(?:\.0{1,2})?$/.test(amount) ? [{ targetId: target.id, amount }] : [];
  });
}
export function AllocationFields({ title, targets, values, onChange }: {
  title: string; targets: readonly AllocationTarget[]; values: Record<string, string>;
  onChange: (values: Record<string, string>) => void;
}) {
  return <fieldset className="min-w-0 space-y-3 rounded-[var(--lw-radius-lg)] border border-[var(--lw-border)] p-3">
    <legend className="px-1 text-sm font-medium">{title}</legend>
    <p className="text-xs text-[var(--lw-text-secondary)]">填写本次分配金额；留空表示暂不分配。应收分配和发票对账分别记录。</p>
    {!targets.length && <p className="text-sm text-[var(--lw-text-secondary)]">暂无可关联的记录。</p>}
    {targets.map(target => <TextField key={target.id} label={`${target.label}（金额 ${target.amount}）`} inputMode="decimal"
      value={values[target.id] ?? ""} onChange={amount => onChange({ ...values, [target.id]: amount })} />)}
  </fieldset>;
}
