/** @jsxImportSource react */
import { useId } from "react";
import type { AudioModelState } from "@legalwork/types/audio";
import type { CnTranscriptionService } from "@legalwork/types/lexorder-transcription";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type RemoteModel = { model: string; name: string; region: string; enabled: boolean; available: boolean };
type Selection = { source: "local" | "cloud"; modelId: string };

export function TranscriptionServiceSelect(props: {
  localModels: readonly AudioModelState[];
  remoteModels: readonly RemoteModel[];
  services: readonly CnTranscriptionService[];
  selection: Selection;
  disabled?: boolean;
  error?: string | null;
  onSelect: (selection: Selection) => void;
  onManageModels: () => void;
  onRefresh: () => void;
}) {
  const id = useId();
  const domesticIds = new Set(props.services.map(service => service.modelId));
  const local = props.localModels.map(model => ({ value: `local:${model.id}`, label: `${model.label}（本机${model.state === "installed" ? "" : "，未安装"}）`,
    source: "local", modelId: model.id, disabled: model.state !== "installed" }));
  const remote = props.remoteModels.filter(model => !domesticIds.has(model.model)).map(model => ({
    value: `cloud:${model.model}`, label: `${model.name}（${model.region === "EU" ? "欧盟" : model.region === "US" ? "美国" : model.region}）`,
    source: "cloud", modelId: model.model, disabled: !model.enabled || !model.available,
  }));
  const domestic = props.services.map(service => ({ value: `cloud:${service.modelId}`,
    label: `${service.name}（${service.region === "cn-mainland" ? "中国内地" : "地域待核"}${service.available ? "" : "，未就绪"}）`,
    source: "cloud", modelId: service.modelId, disabled: !service.available,
  }));
  const choices = [...local, ...domestic, ...remote];
  const selected = props.selection.modelId ? `${props.selection.source}:${props.selection.modelId}` : "";
  const service = props.selection.source === "cloud" ? props.services.find(item => item.modelId === props.selection.modelId) : undefined;
  const dashscope = props.services.find(item => item.id === "dashscope");
  const destination = props.selection.source === "local" ? "本机：录音在本机转写。"
    : service?.domain ? `发送至 ${service.domain} · ${service.region === "cn-mainland" ? "中国内地" : "地域待核"}；音频片段将离开本机。`
    : props.selection.modelId ? "云转写：音频将离开本机，完整去向请见设置中的「数据去向」。" : "请选择转写服务。";
  return <div className="space-y-2">
    <Label htmlFor={id}>转写服务</Label>
    <Select value={selected} items={[{ value: "", label: "选择转写服务" }, ...choices]}
      disabled={props.disabled} onValueChange={value => {
        const choice = choices.find(item => item.value === value);
        if (choice && !choice.disabled) props.onSelect({ source: choice.source === "local" ? "local" : "cloud", modelId: choice.modelId });
      }}>
      <SelectTrigger id={id} size="sm" className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent align="start">
        <SelectItem value="" disabled>选择转写服务</SelectItem>
        {choices.map(choice => <SelectItem key={choice.value} value={choice.value} disabled={choice.disabled}>{choice.label}</SelectItem>)}
      </SelectContent>
    </Select>
    <p className="text-xs text-muted-foreground" aria-live="polite">{destination}</p>
    {service?.id === "dashscope" && <p className="text-xs text-muted-foreground">百炼使用模型连接里同一把 API 密钥。约每 15 秒提交一段；时间显示为片段范围，不自动识别诉讼角色。</p>}
    {service?.reason && <p className="text-xs text-muted-foreground" role="status">{service.reason}</p>}
    {dashscope && !dashscope.available && service !== dashscope && <p className="text-xs text-muted-foreground">{dashscope.reason}</p>}
    {props.error && <p className="text-xs text-destructive" role="alert">{props.error}</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="ghost" size="sm" disabled={props.disabled} onClick={props.onManageModels}>管理本机模型</Button>
      <Button type="button" variant="ghost" size="sm" disabled={props.disabled} onClick={props.onRefresh}>刷新服务</Button>
    </div>
  </div>;
}
