import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DestinationsSection, type DestinationsSectionProps } from "./destinations-section";
import { destinationsQuery, selectedDestinationModel } from "./destinations-client";

/** Informational only: no permissions, interception or changes to the send action. */
export function DestinationChip(props: DestinationsSectionProps) {
  const [open, setOpen] = useState(false);
  const model = selectedDestinationModel(props.model);
  const query = useQuery({ ...destinationsQuery(props.client, props), enabled: Boolean(model) });
  const destination = query.isError ? null : query.data?.currentModel;
  const label = !model ? "尚未选择模型" : query.isPending ? "正在读取目的地…"
    : query.isError ? "目的地读取失败" : destination?.locality === "local" ? "服务设备本机"
    : destination?.domain ? "发送至 " + destination.domain : "发送去向未确认";
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger render={<Button type="button" size="xs" variant="ghost" className="min-w-0 max-w-[min(16rem,100%)]"
      aria-label={label + "，查看完整数据去向"} title={label + "；点击查看完整数据去向"} />}>
      <span className="min-w-0 truncate">{label}</span>
    </DialogTrigger>
    <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-5xl">
      <DialogHeader className="pr-8">
        <DialogTitle>数据去向</DialogTitle>
        <DialogDescription>按当前配置查看外发通道和本地保存位置。</DialogDescription>
      </DialogHeader>
      {open && <DestinationsSection {...props} />}
    </DialogContent>
  </Dialog>;
}
