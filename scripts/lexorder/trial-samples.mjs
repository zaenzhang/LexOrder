import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

// Only these synthetic files may enter either the installer or its companion
// case. Never recursively copy a case folder that may have been used locally.
export const trialSampleFiles = [
  "材料/01-设备买卖合同（合成）.pdf",
  "材料/02-三次付款记录（合成）.pdf",
  "材料/03-货物签收单（合成）.pdf",
  "材料/04-业务聊天记录（合成）.png",
  "材料/05-交付现场示意（合成）.png",
  "材料/06-民事判决书（合成）.pdf",
  "材料/07-送达回证（合成）.pdf",
  ".legalwork/legal-context.json",
  ".legalwork/lexorder/matter-facts.json",
  ".legalwork/lexorder/evidence-list.json",
  "README.md",
  ".gitignore",
];

export const trialSampleReadme = `# 合成买卖合同纠纷 · 五步演练案件

所有主体、材料、金额、账号和法院均为虚构，不含真实案件。

1. 首次欢迎页点击 **开始首次设置**；已有用户可从帮助点击 **打开演练案件**。应用首次打开时建立一份可写副本，重开沿用同一案件并保留修改和删除。模型及 Office 可以稍后配置，常用办案地区只在明确保存时更新；样例自有的中国内地法域不改变个人选择。手动使用本目录时，将整个 trial-case 复制到可写位置，保留 .legalwork 和“材料”子文件夹，再通过 **创建项目 → 本地文件夹** 选择副本，保持 **根据现有文件设置** 关闭。
2. 帮助中的 **打开五步演练** 可查看两组独立练习和实际结果：证据目录、起草与同版核引，以及短信核实、期限登记。首次欢迎页也可点击 **设置并打开五步演练**。演练不会替你勾选任务或自动登记。
3. 打开案件首页 **整理证据目录**。首轮保持下表顺序，只改名称和证明目的，点击 **保存清单**，关闭并重开案件后导出 Word 和 PDF。
4. 第二轮将来源文件为 **05-交付现场示意（合成）.png** 的条目移到第二位，再导出。逐行核对目录、书签、实际内容页，并确认原件和第一次输出保留。

| 材料 | 原文件 | 首轮页码 | 第二轮页码 |
| --- | --- | --- | --- |
| 设备买卖合同 | PDF 2 页 | 1–2 | 1–2 |
| 三次付款记录 | PDF 3 页 | 3–5 | 4–6 |
| 货物签收单 | PDF 1 页 | 6 | 7 |
| 业务聊天记录 | 图片 1 张 | 7 | 8 |
| 交付现场示意 | 图片 1 张 | 8 | 3 |

第二轮新顺序：合同、交付现场示意、付款记录、签收单、聊天记录。新顺序页码范围为 **1–2、3、4–6、7、8**。

两轮核对后，再练习添加、移除和其他排序：可移除清单项，再点 **添加材料** 从“材料”子文件夹选回。移除不会删除原件。所有证据的“原件”默认未勾选。

**材料/06-民事判决书（合成）.pdf** 和 **材料/07-送达回证（合成）.pdf** 用于独立的送达练习，不计入上表八页。演练短信故意不写送达日期；先核对两份材料，在本案送达记录确认直接送达日期 **2026-12-07**，再明确重算并确认候选，最后按实际回执查看本案日历项。不要将短信日期当作送达日期。

以上页码是源材料得出的核对预期。核引按实际保存稿和报告输入版本复核。Word/WPS 宿主排版、模型与 OCR、干净机器安装另按实际配置验收。此目录仅含合成原件，不放预生成的应用导出结果。
`;

export async function writeTrialSampleDocs(source) {
  await writeFile(path.join(source, "README.md"), trialSampleReadme);
  await writeFile(path.join(source, ".gitignore"), "# Keep synthetic case metadata.\n!.legalwork/\n!.legalwork/**\n");
}

export async function copyTrialSamples(source, destination) {
  // The caller supplies a new directory; mkdir without recursive prevents
  // stale exports, altered metadata or extra source files entering delivery.
  await mkdir(destination);
  const files = [];
  for (const relative of trialSampleFiles) {
    const bytes = await readFile(path.join(source, relative));
    await mkdir(path.dirname(path.join(destination, relative)), { recursive: true });
    await writeFile(path.join(destination, relative), bytes, { flag: "wx" });
    files.push({ path: relative, bytes: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex") });
  }
  return files;
}
