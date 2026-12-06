import { t } from "@/i18n";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type { BillingSettings } from "@legalwork/types/lexorder-billing";
import { Button } from "@/components/ui/button";
import { billingQueryKey, getBillingSettings, saveBillingSettings } from "./client";
import { BillingError, BillingSection, Choice, currencyOptions, provinceOptions, TextField } from "./ui";

function SettingsEditor({ client, initial }: { client: LegalworkServerClient; initial: BillingSettings }) {
  const [values, setValues] = useState(initial);
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: () => saveBillingSettings(client, values),
    onSuccess: async saved => {
      setValues(saved);
      await queryClient.invalidateQueries({ queryKey: billingQueryKey(client) });
    },
  });
  const change = (patch: Partial<BillingSettings>) => { setValues(old => ({ ...old, ...patch })); save.reset(); };
  const fields: { key: "firmName" | "firmTaxId" | "accountName" | "bankName" | "bankAccount" | "invoiceItemName"; label: string }[] = [
    { key: "firmName", label: "律师事务所名称" }, { key: "firmTaxId", label: "律所纳税人识别号" },
    { key: "accountName", label: "收款账户名称" }, { key: "bankName", label: "开户银行" },
    { key: "bankAccount", label: "收款账号" }, { key: "invoiceItemName", label: "默认开票项目名称" },
  ];
  const provinces = provinceOptions.some(option => option.value === values.provinceCode)
    ? provinceOptions : [...provinceOptions, { value: values.provinceCode, label: values.provinceCode + "（全国参考）" }];
  return <form className="space-y-4" onSubmit={event => { event.preventDefault(); save.mutate(); }}>
    <fieldset disabled={save.isPending} className="min-w-0 grid gap-4 sm:grid-cols-2">
      <Choice label="默认计费币种" value={values.defaultCurrency} options={currencyOptions}
        onChange={defaultCurrency => change({ defaultCurrency })} />
      <Choice label="律所所在地" value={values.provinceCode} options={provinces}
        onChange={provinceCode => change({ provinceCode })} />
      {fields.map(field => <TextField key={field.key} label={field.label} value={values[field.key]}
        required={field.key === "invoiceItemName"} onChange={value => change({ [field.key]: value })} />)}
    </fieldset>
    <p className="text-sm text-[var(--lw-text-secondary)]">新收费约定使用默认币种，已有记录保留原币种。发票登记使用人民币，不自动换汇。账户信息用于中文账单。</p>
    <BillingError error={save.error} />
    {save.isSuccess && <p role="status" className="text-sm">收费设置已保存。</p>}
    <Button type="submit" disabled={save.isPending}>{save.isPending ? "正在保存…" : "保存收费设置"}</Button>
  </form>;
}

export function BillingSettingsSection({ client }: { client: LegalworkServerClient }) {
  const settings = useQuery({ queryKey: billingQueryKey(client, "settings"), queryFn: ({ signal }) => getBillingSettings(client, signal) });
  return <BillingSection title={t("lexorder.billing.settings")}>
    {settings.isPending && <p role="status">正在加载收费设置…</p>}
    <BillingError error={settings.error} retry={() => void settings.refetch()} />
    {settings.data && <SettingsEditor key={client.baseUrl + ":" + client.credentialScope} client={client} initial={settings.data} />}
  </BillingSection>;
}
