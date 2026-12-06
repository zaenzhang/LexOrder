# LW-P7B-O：中文 OCR 样张、高精度识别与本机版面解析

## 交付边界

基线：`main@ae41daef93608c15448f3e1ad0f6661b3e631ecf`。本包只新增文件，没有修改现有引擎、入口、设置、翻译、依赖声明或锁文件。下列接入由统一集成对话完成；应用中的新本地模型选项在接入前不会出现。GitHub 插件已用于读取任务单和源码；当前云端没有可供 Git 克隆/推送的凭据，最终采用 GitHub Git Data 接口在最新 main 上一次提交全部新增文件，不创建分支或 PR。

| 新增文件/目录 | 用途 |
| --- | --- |
| `apps/server/resources/lexorder/ocr-samples/` | 40 页完全虚构 PNG、每页标准文本和 manifest、总 manifest、生成及局限说明。 |
| `scripts/lexorder/ocr-samples-generate.mjs` | 固定种子生成样张，复用现有 `@napi-rs/canvas`；不调用 OCR。 |
| `scripts/lexorder/ocr-compare.mjs` | 由张在 PC 自主运行，比较当前小模型与候选服务器版识别模型，保存 JSON、Markdown 和逐页原输出。 |
| `apps/server/src/lexorder/ocr-models.ts` | 固定模型资产、原子安装、完整性检查、下载源复用和现有 `OcrEngine`/`WorkerProcess` 适配。 |
| `apps/server/resources/lexorder/ocr-high-accuracy-worker.cjs` | 常驻 JSONL 原生 worker；同一 v6-small 检测器和预处理，换用 v5-server 识别器及配套词典。 |
| `apps/server/resources/lexorder/ocr/mineru-layout-server.py` | 独立启动的本机 MinerU 适配服务，为现有 PaddleOCR API 适配器返回单页 Markdown。 |
| `docs/user-guide-zh/12-ocr.md` | 实际菜单步骤、下载源、本机 PaddleOCR/MinerU 配置、样张与比较脚本使用方式。 |

本包运行过样张生成和新文件的定向严格 typecheck。**没有运行任何测试、OCR 模型、比较脚本或外部解析服务；没有生成准确率实测数字。** 两轮通读包括类型/导入、模型格式/词典/路径/协议核对，以及全部 40 页样张目视复核。以下 PC 评测和接入后的应用检查均不计作本包已完成的运行验证。

## 一、模型选择与数据决定

- 当前对照是应用已用的 `pp-ocrv6-small`。候选 ID 为 `pp-ocrv5-server-rec`，界面名称为“中文高精度 · 本地”，引擎默认 ID 为 `local-cn-accurate`。保留原来的默认引擎和 `paddleocr-vl-1.6`。
- 选择 PaddlePaddle 官方已导出的 ONNX 服务器版识别模型，兼容仓库已依赖的 `paddleocr@1.2.0` 与 `onnxruntime-node@1.23.2`。不把 Paddle 推理模型的 `.pdiparams` 当成 ONNX。
- **候选是否优于当前模型仍待本批样张实测。** 不把官方不同评测集上的 v5/v6 数字当作本项目增益。
- 两档共用 v6-small 检测模型，保持检测预处理、960 最大边、置信度过滤规则一致；仅识别器和识别字典变化。v5-server 的 BGR、48×320、CTC 配置来自已安装库的对应 preset。
- v5 YAML 中有 18,383 个原始词典条目；worker 只额外加一个空格，CTC blank 由库处理，不混用 v6 词典。
- 40 页按十类各四页生成。全为虚构示例；手写是手绘笔画加确定性扰动，不能代表真人自然笔迹。证件和执照只有示例字段，不复制真实资料、真实号码、国徽或可验证二维码。`status: draft`，评测状态 `not-run`。
- 本次不新增法律规则或真实法律数据，也不调用案件存储、期限计算、金额或法域写接口。

### 固定资产

| 资产 | 固定来源/版本 | 字节数 | SHA-256 |
| --- | --- | ---: | --- |
| `det.onnx` | 复用 `ocr/models.ts` 的 `PP-OCRv6_small_det_onnx@28fe5895c24fd108c19eb3e8479f4ab385fbfc62` | 9,880,512 | `d73e0058b7a8086bbd57f3d10b8bcd4ff95363f67e06e2762b5e814fe9c9410e` |
| `rec.onnx` | `PP-OCRv5_server_rec_onnx@b70df217f4fd99d14f970bad092cebe7d74cc4d1/inference.onnx` | 84,503,027 | `d9dc333c9c7b042c6dffb8e33d72b6f65c9c1d463d0a3c2f78174fea55e94752` |
| `inference.yml` | 同一 v5-server 固定快照 | 148,345 | `2c719dba044c4e2228aef8ff92f5f575394d75d24c16de096a33b7cfd902f66d` |

完整冷下载 94,531,884 字节；已安装并校验通过的检测器不重复传输。准备函数不下载 small 识别器，也不覆盖 `pp-ocrv6-small.json`。v5 识别模型的 SHA 来自官方 LFS 元数据，YAML 的 SHA 通过读取该固定配置计算；本次没有下载模型权重。

## 二、已有文件接入代码（逐项实施）

### 1. `apps/server/src/ocr/models.ts`：末尾追加两行

```ts
// Lexorder optional Chinese server recognizer; asset helpers above remain the single download implementation.
export { HIGH_ACCURACY_OCR_MODEL, highAccuracyDownloadBytes, highAccuracyModelReady, prepareHighAccuracyModel } from "../lexorder/ocr-models.js";
```

新模块对 `smallModelAssets` 的读取延迟到函数调用，允许这一 re-export，不在模块初始化时读取循环中的 `const`。不要将检测器查询改为新模块顶层求值。

### 2. `apps/server/src/ocr/settings.ts`：枚举、默认列表、已有配置补齐

在 import 区追加：

```ts
import { HIGH_ACCURACY_OCR_MODEL, highAccuracyLocalEngine } from "../lexorder/ocr-models.js";
```

在 `localEngineSchema` 中仅替换 `model` 枚举所在行，其他字段保留：

```ts
  ...identity, kind: z.literal("local"), model: z.enum(["pp-ocrv6-small", "paddleocr-vl-1.6", HIGH_ACCURACY_OCR_MODEL]),
```

在 `defaultOcrSettings()` 的 `engines` 数组末尾追加：

```ts
    highAccuracyLocalEngine,
```

只改默认列表不会让已有安装显示新选项。将 `OcrSettingsStore.read()` 替换为以下完整方法；仅在内存中补选项，既有默认值、服务器项和密钥引用均保留，下一次正常保存才落盘。沿用已有 32 项上限；满额时保留原配置，不删除用户的提供商。

```ts
  async read(): Promise<OcrSettings> {
    try {
      const settings = settingsSchema.parse(JSON.parse(await readFile(this.path, "utf8")));
      if (settings.engines.some(engine => engine.kind === "local" && engine.model === HIGH_ACCURACY_OCR_MODEL) || settings.engines.length >= 32) return settings;
      const ids = new Set(settings.engines.map(engine => engine.id));
      let id = highAccuracyLocalEngine.id;
      for (let suffix = 2; ids.has(id); suffix++) id = `${highAccuracyLocalEngine.id}-${suffix}`;
      return { ...settings, engines: [...settings.engines, { ...highAccuracyLocalEngine, id }] };
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") return defaultOcrSettings();
      throw new OcrError("invalid-input", "The saved OCR configuration could not be read.");
    }
  }
```

### 3. `apps/server/src/ocr/local.ts`：在现有工厂里提前分流

import 区追加：

```ts
import { HIGH_ACCURACY_OCR_MODEL, createHighAccuracyOcrEngine } from "../lexorder/ocr-models.js";
```

在 `createLocalOcrEngine()` 内的 `const settings = localEngineSchema.parse(input);` **后、构造 `info` 前**追加：

```ts
  if (settings.model === HIGH_ACCURACY_OCR_MODEL) return createHighAccuracyOcrEngine(settings, runtime);
```

必须提前分流：旧函数把所有非 small 模型送往 VL/llama 路径。不能只添加模型枚举，也不能让高精度模型误用 small 的 manifest。新工厂沿用 `WorkerProcess` 的串行、取消、空闲退出和结果 schema。

### 4. `apps/server/src/ocr/runtime.ts`：支持、大小、就绪、安装分支

在 `./models.js` 的 import 中加入新出口，完整 import 可以替换为：

```ts
import {
  prepareSmallModel, prepareLayoutModel, layoutModelReady, smallModelAssets, type ModelDownloadFetch,
  HIGH_ACCURACY_OCR_MODEL, highAccuracyDownloadBytes, highAccuracyModelReady, prepareHighAccuracyModel,
} from "./models.js";
```

将 `supported`、`downloadBytes`、`ready` 三个方法分别替换为：

```ts
  supported(model: LocalEngineSettings["model"]) {
    return model === "pp-ocrv6-small" || model === HIGH_ACCURACY_OCR_MODEL || llamaSupported();
  }
  downloadBytes(model: LocalEngineSettings["model"]) {
    if (model === HIGH_ACCURACY_OCR_MODEL) return highAccuracyDownloadBytes();
    return model === "pp-ocrv6-small" ? smallModelAssets.reduce((total, asset) => total + asset.bytes, 0) : qualityDownloadBytes();
  }
  async ready(model: LocalEngineSettings["model"]) {
    if (!await exists(join(this.root, `${model}.ready`))) return false;
    if (model === HIGH_ACCURACY_OCR_MODEL) return highAccuracyModelReady(this.local.modelDirectory);
    if (!await this.smallModelReady()) return false;
    return model === "pp-ocrv6-small" || qualityModelReady(this.local.modelDirectory);
  }
```

`install()` 的 `startInstall` 回调中，仅把当前的模型准备 `if/else` 块替换为以下完整块；其后的 `stage("checking")`、现有样例识别、`.ready` 标记和版面模型准备保留：

```ts
      if (engine.model === "pp-ocrv6-small") {
        stage("models");
        await prepareSmallModel(this.local.modelDirectory, signal, this.download, this.progress);
      } else if (engine.model === HIGH_ACCURACY_OCR_MODEL) {
        stage("models");
        await prepareHighAccuracyModel(this.local.modelDirectory, signal, this.download ?? fetch, this.progress);
      } else {
        stage("models");
        await prepareQualityModel(this.local.modelDirectory, signal, this.download, this.progress);
        await prepareSmallModel(this.local.modelDirectory, signal, this.download, this.progress);
      }
```

安装后的现有样例检查用的语言 `["en", "de"]` 应改成选择当前模型已声明的语言，避免候选仅声明中/英/日却给出德语提示。将现有 `languages:` 那一行替换为：

```ts
        languages: check.info.languages?.slice(0, 1) ?? ["en"], signal: AbortSignal.any([signal, AbortSignal.timeout(120_000)]),
```

该调整不会在本次执行中运行安装检查。`check.recognize` 和失败后不写 `.ready` 的语义保持。

**下载源已在基线接通，无需新增 server 路由。** `apps/server/src/server.ts` 现有构造行已把 `lexorderModelFetch(config, runtimeOptions.modelDownloadFetch)` 传给 `OcrManager`，继而传入 `OcrRuntime.download`；上述新分支必须传 `this.download`，不能改成直接使用固定镜像或无条件 `fetch`。`?? fetch` 只保持旧运行时未提供下载回调时的官方源行为。独立准备请调用本包 `prepareHighAccuracyModelFromSource()`，它读取同一份下载源配置。

`packages/types/src/ocr.ts` 中界面模型字段原本为 `string`，本包不需要重定义共享 OCR 类型；`OcrManager` 的列表、默认设置、安装和测试接口通过现有工厂继续复用。

### 5. OCR 设置页及翻译

文件：`apps/app/src/react-app/domains/settings/pages/ocr-settings-section.tsx`。把 `engineLabel` 定义替换为以下完整代码，并在其后追加 `engineDescription`：

```tsx
const engineLabel = (engine: Engine) => engine.kind === "local"
  ? t(engine.model === "pp-ocrv6-small" ? "ocr.fast"
    : engine.model === "pp-ocrv5-server-rec" ? "lexorder.ocr.high_accuracy" : "ocr.quality")
  : engine.label;
const engineDescription = (engine: Engine) => t(engine.model === "pp-ocrv6-small" ? "ocr.fast_description"
  : engine.model === "pp-ocrv5-server-rec" ? "lexorder.ocr.high_accuracy_description" : "ocr.quality_description");
```

在渲染引擎说明的位置（原 `t(engine.model === "pp-ocrv6-small" ? "ocr.fast_description" : "ocr.quality_description")`），替换该完整段落为：

```tsx
          {engine.kind === "local" ? <p className="mt-1 text-xs text-dls-secondary">{engineDescription(engine)}</p> : null}
```

沿用现有组件和样式，不增加弹窗、确认或外发拦截。外部提供商继续显示现有 endpoint/执行位置信息。

在 `apps/app/src/i18n/locales/zh.ts` 的 locale 对象中追加：

```ts
  "lexorder.ocr.high_accuracy": "中文高精度 · 本地",
  "lexorder.ocr.high_accuracy_description": "PaddleOCR 服务器版中文识别，复用轻量检测模型。效果以样张核对为准，首次加载和识别可能更慢。",
```

`apps/app/src/i18n/locales/en.ts` 同位置追加：

```ts
  "lexorder.ocr.high_accuracy": "Chinese high accuracy · Local",
  "lexorder.ocr.high_accuracy_description": "PaddleOCR server recognizer with the existing lightweight detector. Compare sample results; loading and recognition may take longer.",
```

`apps/app/src/i18n/locales/de.ts` 同位置追加：

```ts
  "lexorder.ocr.high_accuracy": "Chinesisch, hohe Genauigkeit · Lokal",
  "lexorder.ocr.high_accuracy_description": "PaddleOCR-Server-Erkennungsmodell mit dem vorhandenen kompakten Detektor. Ergebnisse anhand der Muster prüfen; Laden und Erkennen können länger dauern.",
```

### 6. 帮助索引、资源收录与登记

`docs/user-guide/index.md` 的文档/模型说明列表中追加：

```md
- [中文 OCR、本机版面解析服务与样张对比](12-ocr.md)
```

`docs/user-guide/models-fusion.md` 的 OCR 小节末尾追加：

```md
For Chinese OCR, the optional local server recognizer, local PaddleOCR/MinerU setup and the synthetic sample comparison, see [中文 OCR 使用说明](12-ocr.md). The optional recognizer appears after the Lexorder OCR integration is included in the build; the sample script does not change your default provider.
```

`docs/user-guide/screens.md` 的设置界面表中追加（保留原 AI 提供商行）：

```md
| 中文 OCR、本机版面解析及高精度识别 | Settings → AI providers → Document recognition providers (OCR) | [中文 OCR](12-ocr.md) |
```

`scripts/help-docs.mjs` 的 `generateHelpScreens()` 返回对象的 `panels` 数组中追加，保留并行包所有原条目：

```js
{ id: "lexorder-cn-ocr", guide: "models-fusion.md", source: "apps/app/src/react-app/domains/settings/pages/ocr-settings-section.tsx" },
```

`apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md` 的 Question/Read 表格中，在其他中文功能行旁追加：

```md
| 中文 OCR、高精度本地识别、PaddleOCR/MinerU 本机服务、虚构样张与字符准确率对比 | [12-ocr.md](references/12-ocr.md) |
```

中文手册已经由 `scripts/help-docs.mjs` 的 `helpDocFiles()` 收录 `docs/user-guide-zh/*.md`，并由 `scripts/gen-core-skills.mjs` 与英文页一起展平到 `references/<文件名>`。因此以上手册互链使用 `12-ocr.md`，不使用成品中不存在的 `../user-guide-zh/` 路径。集成者更新索引后统一执行既有 `pnpm docs:generate` / `pnpm docs:check`，提交应更新的 `docs/user-guide/screens.json`；本包未运行这两个命令。

`apps/server/package.json` 的 `files` 已含 `resources/lexorder`；桌面的 `electron-builder.lexorder.yml` 将 `../server/resources/lexorder` 复制到 `process.resourcesPath/lexorder`，其对旧 `samples` 的排除不影响本包 `ocr-samples`。发行时沿用 `package:lexorder`，基础 `electron-builder.yml` 本身不负责复制 Lexorder 资源。只需确认新 worker、桥接脚本和样张随该目录进入成品，勿把字体、模型权重、临时 contact sheet 或本次运行环境的 node_modules 一起打包。**不新增 npm 依赖，不改 package.json、锁文件或下载清单来自动安装 MinerU。**

`docs/lexorder/registration-points.md` 末尾追加以下完整区块，实际行号由统一集成者填写：

```md
## LW-P7B-O · 中文 OCR 质量

| 已有文件 | 接线用途 |
| --- | --- |
| `apps/server/src/ocr/models.ts` | 两行重导出服务器版识别模型准备与就绪函数。 |
| `apps/server/src/ocr/settings.ts` | 新模型枚举、默认列表和已有配置的内存补齐，不切换默认。 |
| `apps/server/src/ocr/local.ts` | 在 VL 分支前接入高精度原生 worker。 |
| `apps/server/src/ocr/runtime.ts` | 复用下载源回调，接入字节数、安装、就绪及样例语言。 |
| `apps/app/src/react-app/domains/settings/pages/ocr-settings-section.tsx` | 高精度模型独立标签和说明。 |
| `apps/app/src/i18n/locales/{zh,en,de}.ts` | 两个模型文案键。 |
| `docs/user-guide/{index,models-fusion,screens}.md`、`scripts/help-docs.mjs`、`legalwork-help/SKILL.md` | 中文手册、OCR面板和帮助主题索引。 |

新代码与样张均在 Lexorder 命名空间。无新路由、无新工具、无新依赖，实际准确率由用户在 PC 自主采集。
```

## 三、用户选择运行时的完整命令

以下命令为交付说明，**本次未运行模型准备或比较命令**。

### 生成样张

已交付的 40 页可以直接使用，不必重新生成。在依赖已安装的源码仓库根目录，需重做样张时：

```sh
node scripts/lexorder/ocr-samples-generate.mjs --out "artifacts/lexorder/ocr-samples-regenerated" --font "<本机中文字体文件>"
```

新目录生成不会影响已交付标准集。原始生成使用 Noto Sans CJK SC，清单记录实际字体 SHA-256；不同字体或渲染依赖版本会产生另一套图片摘要，比较时须保留对应 manifest。

### 准备高精度模型

普通用户在上述接入完成后的 OCR 设置页下载新模型。开发者若只需在已经构建好服务端的源码环境准备比较资产，可在仓库根目录运行（替换占位路径）：

```sh
node --input-type=module -e 'import { prepareHighAccuracyModelFromSource } from "./apps/server/dist/lexorder/ocr-models.js"; await prepareHighAccuracyModelFromSource({ configPath: process.argv[1] }, process.argv[2], AbortSignal.timeout(1800000));' "<应用实际配置文件路径>" "<应用 OCR models 目录>"
```

PowerShell/终端中按其正常引号规则传递两个完整路径；不要把配置文件内容或令牌粘到命令里。第一个参数是服务器实际 `configPath`，不是 `ocr/settings.json` 或 `lexorder/model-source.json`。基线把 OCR 模型放在 `<configPath 父目录>/ocr/models`，下载源设置放在 `<configPath 父目录>/lexorder/model-source.json`；未配置 `configPath` 时父目录默认为 `~/.config/legalwork`。配置路径决定沿用哪一份模型下载源；此命令只准备新模型资产，不切换默认、不写安装就绪标记、不触发识别。当前小模型需由原有安装流程先准备好，否则比较脚本会明确把 current 标成失败。

离线源按既有 `model-offline-import.ts` 支持的目录格式保存，推荐：

```text
<离线源目录>/PaddlePaddle/PP-OCRv6_small_det_onnx/inference.onnx
<离线源目录>/PaddlePaddle/PP-OCRv5_server_rec_onnx/inference.onnx
<离线源目录>/PaddlePaddle/PP-OCRv5_server_rec_onnx/inference.yml
```

`inference.onnx` 同名，不能把两个模型文件混放在离线源根目录。文件必须对应上表固定版本，否则原有安装校验会失败。

### 自主比较

```sh
node scripts/lexorder/ocr-compare.mjs --model-dir "<已准备的 OCR models 目录>" --output "artifacts/lexorder/ocr-compare/first-run"
```

可省略 `--output` 让脚本新建带时间的报告目录。特殊安装可使用 `--module-dir`、`--node`、`--candidate-model-dir`；开发仓库默认使用 `apps/server/node_modules`，安装包则传实际解包的依赖目录。完整参数说明见中文手册。报告不会写回应用配置、案件文件或样张。

指标采用 Unicode 码点、NFC、仅去 Unicode 空白；保留中文标点、数字、全半角和大小写。`CER=(S+D+I)/N`，字符准确率 `1-CER`，允许负值；整体/分类为字符数加权的微平均。失败、截断和跳过单列，不装作空识别。另给共同成功页的配对比较；低覆盖率时不能把成功页均值当作整体效果。整页高分可能掩盖漏签名、印章或金额字段，仍须检查逐页原始文本。

## 四、外部版面解析服务

当前服务端 `server-engine.ts` 的 PaddleOCR 适配器要求 JSON 请求 `file`（base64）/`fileType: 1`，响应为 `errorCode: 0`、`result.layoutParsingResults` 恰好一个页面的 `markdown.text`。因此：

- PaddleOCR/PaddleX 应配置对应 **`/layout-parsing`** 服务，不把通用 `/ocr` 地址当作同一协议。
- MinerU 使用本包本机桥接服务的 `/layout-parsing`，不能直接填写旧参考 worker 的 `/pdf` 或不兼容的 `/file_parse`。
- 桥接只提供识别到的 Markdown，不伪造 `prunedResult`、定位框或识别置信度。本机服务独立启动，不在应用启动时自动安装或运行。
- 桥接的 basic/flash 档只使用本机解析，并在当前进程关闭两个可选 LLM 后处理功能，不写用户的 MinerU 配置。HTTP 读写有超时，推理没有硬超时；上游取消后正在处理和排队页面不保证停止，手册已明确。
- 完整配置步骤、部署版本、端口、数据流向和故障排查见 `docs/user-guide-zh/12-ocr.md`。不追加用户审批流程。

## 五、核对来源与仍需确认的事实

已核对：

1. 本仓任务单、根 `AGENTS.md`、`registration-points.md`、P2/P4/P5/P5C/P6 集成单；OCR 的 `models/local/runtime/manager/settings/server-engine/types/worker-process`，以及原生 worker 和阶段 1B 镜像/离线源代码。
2. [PaddlePaddle 官方 v5-server ONNX 模型](https://huggingface.co/PaddlePaddle/PP-OCRv5_server_rec_onnx)与[固定快照文件列表](https://huggingface.co/PaddlePaddle/PP-OCRv5_server_rec_onnx/tree/b70df217f4fd99d14f970bad092cebe7d74cc4d1)；配置的精确大小/SHA已核对。
3. [PaddleOCR 官方模型及预处理说明](https://github.com/PaddlePaddle/PaddleOCR/blob/main/docs/version3.x/pipeline_usage/OCR.en.md)。该说明明确不同评测集的数据不能直接互比，本包不引用其分数作为对照结论。
4. [paddleocr.js 1.2.0 的模型 preset](https://github.com/x3zvawq/paddleocr.js/blob/bb22fe768879ae9d779afe99f018f4f860cceaf6/src/pipelines/ocr-preset.ts)及同版本实际 npm 包中的检测/识别实现。
5. 旧仓参考实际存在于 [LexOrder/main/tools/material-ocr/mineru-worker.py](https://github.com/zaenzhang/LexOrder/blob/main/tools/material-ocr/mineru-worker.py)，blob `161113f8d32105f7038ddeb40d6f2553d3b1e86b`；在 `lexorder/electron-main` 对应路径未找到。已读其解析/临时文件思路，没有照搬不兼容 HTTP 返回结构。
6. MinerU 的官方固定源码与 PaddleOCR 服务说明见中文手册的来源段。

尚未测量：40 页逐页 CER、手写/印章真实识别能力、Windows 的模型加载耗时/内存、本机解析服务实际部署和安装包入口。它们由张选择 PC 上的运行时间；本包没有把这些标成通过。

## 六、集成完成后的检查范围

本包仅静态检查新文件；集成者应对改过的接点运行各自 typecheck，确认新枚举不会漏入旧 VL 分支，既有配置能看到新选项且默认值不变，资源路径与打包位置一致。不要为本包自动启动 OCR 评测或把比较脚本挂到测试、CI、应用启动。实际样张识别由张明确决定何时运行。

本包定向 typecheck 使用 TypeScript 5.6.3、严格模式、ES2022/NodeNext、`skipLibCheck`（仅跳过依赖声明文件检查）；两个 `.mjs` 与 worker 同时启用 `allowJs/checkJs`。Python 适配只做两轮人工源码审查，未运行 Python、服务或 OCR。源码环境可用下列同等命令检查新增 JS/TS，不会运行它们：

```sh
pnpm --dir apps/server exec tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --types node,bun-types src/lexorder/ocr-models.ts
pnpm --dir apps/server exec tsc --allowJs --checkJs --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --types node ../../scripts/lexorder/ocr-samples-generate.mjs ../../scripts/lexorder/ocr-compare.mjs resources/lexorder/ocr-high-accuracy-worker.cjs
```
