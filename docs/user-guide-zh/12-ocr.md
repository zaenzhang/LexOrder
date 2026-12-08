# 12 · 中文 OCR：模型、版面解析服务与质量对比

OCR 用于读取扫描页面和图片。打开 **设置 → AI 提供商 → 文档识别提供商（OCR）**，可以下载本地模型、添加 OCR 服务或更换默认模型。这里的模型独立于聊天模型。

本次提供 40 页虚构样张和对比脚本，**尚未运行模型评测，没有预填准确率**。是否、何时在自己的 PC 上采集对比结果，由你决定。

## 1. 选择哪种处理方式

| 方式 | 作用与限制 |
| --- | --- |
| **快速 · 本地** | 现有 `pp-ocrv6-small`，在本机 CPU 上识别文字，适合先处理清晰打印件。 |
| **中文高精度 · 本地** | 本次新增的可选档位 `pp-ocrv5-server-rec`，使用 PaddlePaddle 官方 PP-OCRv5 服务器版识别模型及其配套字典；沿用当前模型的文字检测器。需要单独下载，实际是否优于当前 v6 小模型以你的对比结果为准。 |
| **更高质量 · 本地** | 原有 `paddleocr-vl-1.6` 大模型档位，处理复杂页面时可另行选择，占用更多内存。 |
| **本机 PaddleOCR 版面服务** | 在单独的 Python 环境运行 PP-StructureV3，由服务处理表格和页面阅读顺序，再把结果交给律迹。 |
| **本机 MinerU 版面服务** | 使用本章提供的适配脚本，将 MinerU 的文字与表格内容接到现有 OCR 设置。此适配不提供文字定位框。 |

“服务器版识别模型”描述的是模型规格。**中文高精度 · 本地**仍在本机运行，不会因此把页面发送到网络服务。这个档位只替换识别模型；印章文字检测、表格结构、竖排阅读顺序仍可能需要版面解析服务或人工核对。[官方模型说明](https://huggingface.co/PaddlePaddle/PP-OCRv5_server_rec_onnx)

本次手册核对的版本已接入 **中文高精度 · 本地** 档位。较旧安装包仍可能只有原来的两档，可更新到包含该档位的版本，或使用下面的自定义服务配置。入口与条件见[界面覆盖表](lw-screens.md)。

## 2. 下载、切换本地模型

1. 在 **设置 → AI 提供商 → 下载与离线导入** 选择 **官方**、**镜像**或**本地文件夹**，填写对应地址或目录并点 **保存**。
2. 回到 **设置 → AI 提供商 → 文档识别提供商（OCR）**，在目标模型右侧菜单选择 **下载模型**。共享检测文件已下载且校验一致时会复用。
3. 下载与准备完成后，模型状态变为 **就绪**。菜单中的 **测试样例**只发送应用内置的演示图像，用于检查能否返回文本，不是 40 页质量评测。
4. 选择 **设为默认**，之后需要 OCR 的页面使用该模型。更换模型不会自动重新识别之前已经处理的材料。

新识别模型及其配置文件约 84.7 MB；首次使用还可能需要共享的检测模型、文档版面模型。下载过程中可点 **取消**。**自动下载本地模型**保留原来的快速模型下载行为，新增中文高精度档位由你选择下载。

### 离线导入高精度模型

在能联网的电脑下载下列固定版本文件，按表中的相对路径放进同一个文件夹。在目标电脑的 **模型下载源**选择该文件夹，再回 OCR 页面点 **下载模型**；这时执行的是本地导入和完整性校验。

| 文件夹内相对路径 | 官方固定下载地址 |
| --- | --- |
| `PaddlePaddle/PP-OCRv6_small_det_onnx/inference.onnx` | [共享检测模型](https://huggingface.co/PaddlePaddle/PP-OCRv6_small_det_onnx/resolve/28fe5895c24fd108c19eb3e8479f4ab385fbfc62/inference.onnx) |
| `PaddlePaddle/PP-OCRv5_server_rec_onnx/inference.onnx` | [服务器版识别模型](https://huggingface.co/PaddlePaddle/PP-OCRv5_server_rec_onnx/resolve/b70df217f4fd99d14f970bad092cebe7d74cc4d1/inference.onnx) |
| `PaddlePaddle/PP-OCRv5_server_rec_onnx/inference.yml` | [配套配置与字典](https://huggingface.co/PaddlePaddle/PP-OCRv5_server_rec_onnx/resolve/b70df217f4fd99d14f970bad092cebe7d74cc4d1/inference.yml) |

不同模型都有名为 `inference.onnx` 的文件，需保留各自的模型子目录。不要用 v6 的字典替换 v5 的 `inference.yml`。上表仅列新增高精度档位所需文件；原有快速模型和共享文档版面模型仍按各自的下载清单准备。

此设置管理律迹内置模型的下载。下面单独部署的 PaddleOCR、MinerU Python 服务有自己的模型缓存与下载配置，不受律迹的 **模型下载源**设置控制。

## 3. 本机 PaddleOCR 版面解析预设

以下步骤给负责部署的使用者操作。它使用 PaddleX 的基本服务部署，接口为 `/layout-parsing`。[PaddleX 服务部署说明](https://paddlepaddle.github.io/PaddleX/latest/zh/pipeline_deploy/serving.html)

### 3.1 准备独立环境并启动服务

准备 Python 3.11，建立独立虚拟环境；示例版本为 PaddleOCR / PaddleX 3.8.0。先按 [PaddlePaddle 官方安装页面](https://www.paddlepaddle.org.cn/install/quick)为当前操作系统安装 CPU 版或适合显卡的 PaddlePaddle，再在该虚拟环境执行：

```bash
python -m pip install "paddleocr[doc-parser]==3.8.0" "paddlex==3.8.0"
paddlex --install serving
paddlex --serve --pipeline PP-StructureV3 --device cpu --host 127.0.0.1 --port 8080
```

上述命令需在已激活的虚拟环境中执行。Windows 可以先用 `py -3.11 -m venv .venv-paddle-ocr` 建立环境，再使用其 `Scripts` 目录里的 Python 和 PaddleX；macOS / Linux 使用 `bin` 目录。首次启动可能下载该产线的模型，保持服务窗口运行。若已完成 GPU 环境部署，可按官方文档调整 `--device`。

PP-StructureV3 返回段落、表格和 Markdown。选用其他 PaddleOCR 版面产线时，确认它提供相同的 `/layout-parsing` 接口。[PP-StructureV3 接口说明](https://www.paddleocr.ai/latest/en/version3.x/pipeline_usage/PP-StructureV3.html)

### 3.2 在律迹中填写

在 **设置 → AI 提供商 → 文档识别提供商（OCR）**点 **添加提供商**，填写：

| 表单字段 | 本机预设 |
| --- | --- |
| 名称 | `本机 PaddleOCR 版面解析` |
| API 类型 | **PaddleOCR** |
| 完整 API 端点 | `http://127.0.0.1:8080/layout-parsing` |
| 身份验证 | **无（localhost）** |

点 **保存**，再在该提供商的模型菜单选择 **测试样例**或直接 **设为默认**。选择 **PaddleOCR** 时表单不显示 **模型 ID**：实际模型由部署的服务产线决定。

填写的是完整请求地址。通用文字识别的 `/ocr`、Triton 的 `/v2/models/.../infer`、只有网页的地址，以及只填写 `http://127.0.0.1:8080`，都不等同于此预设。

## 4. 本机 MinerU 版面解析预设

MinerU 自身的 HTTP 接口与律迹当前的 PaddleOCR 接口格式不同。本次附带独立脚本 `apps/server/resources/lexorder/ocr/mineru-layout-server.py`，它接收单页图像，使用 **MinerU 4.3.0 的 Python API**解析，并返回律迹可读取的结果。不会随应用启动而自动运行。

该适配依据官方 `parse(...)`、`ParseResult.pages` 和 `ParseResult.markdown()` 方法编写，并参考旧仓本机工作进程；本次只核对源码，未启动服务或下载 MinerU 模型。[固定版本 Python API](https://github.com/opendatalab/MinerU/tree/a42ef86cf9a92406685607ace87eb953891b1d16/mineru/parser)

### 4.1 安装并运行

在仓库根目录，用单独的 Python 3.11 虚拟环境安装 MinerU。Windows 可直接使用以下命令，无需激活脚本：

```powershell
py -3.11 -m venv .venv-mineru-ocr
.venv-mineru-ocr/Scripts/python -m pip install "mineru==4.3.0"
.venv-mineru-ocr/Scripts/python apps/server/resources/lexorder/ocr/mineru-layout-server.py --port 18786 --tier basic
```

macOS / Linux：

```bash
python3.11 -m venv .venv-mineru-ocr
.venv-mineru-ocr/bin/python -m pip install "mineru==4.3.0"
.venv-mineru-ocr/bin/python apps/server/resources/lexorder/ocr/mineru-layout-server.py --port 18786 --tier basic
```

默认 **basic** 档位在本机处理；也可改为 `--tier flash`。脚本关闭生成式图片描述，并在本进程内关闭 MinerU 的 LLM 标题调整和跨页表格合并；不修改你的 MinerU 配置文件，避免已有配置把转写文本交给另一个 LLM 服务。首次处理可能需要准备 MinerU 自己的模型缓存；具体硬件和模型准备参见 [MinerU 官方文档](https://opendatalab.github.io/MinerU/)。

看到监听地址后保留窗口。`http://127.0.0.1:18786/health` 仅用于查看服务版本和档位，健康响应不表示已通过 OCR 样例。停止服务按 **Ctrl+C**。

### 4.2 在律迹中填写

打开与上一节相同的 **添加提供商**表单：

| 表单字段 | 本机预设 |
| --- | --- |
| 名称 | `本机 MinerU 版面解析` |
| API 类型 | **PaddleOCR**，用于选择适配后的请求格式 |
| 完整 API 端点 | `http://127.0.0.1:18786/layout-parsing` |
| 身份验证 | **无（localhost）** |

保存后可选择 **测试样例**和 **设为默认**。这里的 API 类型表示接口格式，实际执行的是 MinerU。

脚本每次接收一张 PNG、JPEG 或 WebP，最多 20 MiB、4000 万像素，并按页面依次处理。请求期间的临时图片在处理结束后删除，适配脚本不另存识别结果。文本和表格通过 Markdown 返回；此版本不把 MinerU 的坐标映射到阅读器，因此不会提供文字定位高亮。

旧仓工作进程的 `/pdf`、`/document` 及其他 MinerU 部署的 `/file_parse`、`/v1/file_parse`，均不能直接填入本节的 **完整 API 端点**。使用本次脚本提供的 `/layout-parsing`。脚本的 30 秒超时仅限制 HTTP 读写，不是模型推理时限。应用取消等待或页面等待超时后，正在解析及已经排队的请求可能仍继续，适配脚本不能保证中断 MinerU 推理；需要立即停止时关闭这个独立服务进程。

## 5. 页面会发送到哪里

内置本地模型在律迹服务器所在电脑运行。自定义 OCR 提供商会收到待识别的**页面图像**；提供商卡片显示配置的端点。`127.0.0.1` 指运行律迹服务器的那台电脑：若桌面连接的是另一台服务器，本机适配服务也要部署在那台服务器上。

改用远程服务时，页面会离开运行律迹服务器的电脑。现有设置使用 HTTPS 和 **API 密钥**连接远程端点；配置后，应用按所选默认提供商处理材料。**测试样例**发送应用内置演示图像，正式识别才发送选择的材料页面。

## 6. 40 页样张包含什么

样张目录是 `apps/server/resources/lexorder/ocr-samples/`。每页都有 `page.png`、`truth.txt` 和 `manifest.json`；目录根部的 `manifest.json` 汇总全部页码、分类、图片与标准文本 SHA-256。内容、姓名、编号、企业字段均为虚构，每页标有无效样张用途。

| 页码 | 类型 | 观察重点 |
| --- | --- | --- |
| 001–004 | 清晰打印件 | 中文、金额、日期、字母数字与标点。 |
| 005–008 | 低分辨率扫描 | 降采样后的漏字和相似字混淆。 |
| 009–012 | 盖章压字 | 章中文字、被覆盖正文及输出顺序。 |
| 013–016 | 合成手写签名 | 手工笔画路径及位置、笔压扰动。 |
| 017–020 | 合成手写批注 | 手写字、箭头附近文字和正文混排。 |
| 021–024 | 表格 | 表头、金额、空白格、细线与行列顺序。 |
| 025–028 | 竖排 | 从右到左的列序及每列从上到下的阅读。 |
| 029–032 | 身份证字段样式 | 虚构身份字段、无效编号、几何头像。 |
| 033–036 | 营业执照字段样式 | 虚构企业字段与无效编码。 |
| 037–040 | 传真件 | 二值化、噪点、缺线与低清晰度。 |

手写样张由脚本定义笔画，不是真人笔迹；证件类只借用字段结构，不是可用证照。**整页字符准确率不能直接当作签名识别准确率、表格结构准确率或证件真实性判断。** 签名可能只占整页很少几个字，需同时查看它所在的图片区域和逐页输出。[样张说明与标准文本规则](https://github.com/zaenzhang/LexOrder/blob/main/apps/server/resources/lexorder/ocr-samples/README.md)

### 重新生成样张

需要 Node.js 22 或更高版本、仓库服务端已安装的 `@napi-rs/canvas` 依赖及可用中文字体。从仓库根目录执行下列命令，生成到新目录，保留随包样张：

```bash
node scripts/lexorder/ocr-samples-generate.mjs --out ./ocr-samples-local
```

省略 `--out` 会覆盖随包样张目录内的生成文件。脚本只生成图像、标准文本和清单，不运行 OCR。字体自动寻找 Noto Sans CJK、微软雅黑、宋体或苹方；找不到时可明确指定：

```text
node scripts/lexorder/ocr-samples-generate.mjs --out ./ocr-samples-local --font "<中文字体文件路径>"
```

生成种子固定。字体与绘图库版本不同仍可能生成不同字节，应保留报告中的图片、标准文本及字体摘要，不能仅凭页码相同就认定样张相同。

## 7. 在 PC 上运行模型对比

对比脚本是独立的数据采集工具，不在应用启动、测试或样张生成时运行。它比较当前 `pp-ocrv6-small` 与候选 `pp-ocrv5-server-rec`，不自动下载模型，也不更改默认 OCR 设置。

### 7.1 先准备模型目录

在已显示上述档位的应用中分别下载 **快速 · 本地**和**中文高精度 · 本地**。传给脚本的 `models` 目录应同时包含 `pp-ocrv6-small.json` 与 `pp-ocrv5-server-rec.json`，清单指向的模型和字典文件也必须存在。不要把上述离线下载源文件夹误当作已经准备完成的 `models` 目录。

开发环境也可按集成文档调用提供的模型准备函数；下载源仍使用律迹已保存的官方、镜像或本地设置。候选模型准备完成后，再决定是否采集对比数据。

### 7.2 完整采集

从仓库根目录执行，替换尖括号内路径；输出目录必须尚不存在：

```text
node scripts/lexorder/ocr-compare.mjs --model-dir "<已准备的 OCR models 目录>" --output "artifacts/lexorder/ocr-compare/first-run"
```

省略 `--output` 时，脚本自动建立带时间标识的新报告目录。默认使用仓库中的两个原生工作进程；需要服务端现有的 `@napi-rs/canvas`、`onnxruntime-node`、`paddleocr` 和 `image-size` 依赖。

| 可选参数 | 用途 |
| --- | --- |
| `--samples "<样张目录>"` | 比较另行生成的样张。默认使用随包 40 页。 |
| `--candidate-model-dir "<候选 models 目录>"` | 候选模型单独保存在另一个目录时指定。 |
| `--categories print,table` | 只采集指定类别，其余页在报告中记为跳过。使用根清单中的英文分类值。 |
| `--timeout-ms 120000` | 每页超时，默认 120000 毫秒，可设 1000～600000。 |
| `--node "<Node 可执行文件路径>"` | 指定启动原生工作进程的 Node。 |
| `--module-dir "<服务端 node_modules 目录>"` | 依赖不在默认 `apps/server/node_modules` 时指定。 |

慢电脑可提高每页超时。按 **Ctrl+C** 可中止，已完成与未完成页面会在报告中分别保留。退出码 `0` 表示所选页面采集完成，`2` 表示有失败，`130` 表示中止，`1` 表示前置条件或文件操作失败。

### 7.3 阅读结果

| 输出 | 内容 |
| --- | --- |
| `report.md` | 总体、分类、共同成功页与逐页对比表。 |
| `report.json` | 结构化结果、运行环境、配置、模型/工作进程/样张摘要、失败及跳过原因。 |
| `raw/current/`、`raw/candidate/` | 每个模型的逐页原始回复与识别文本。 |

脚本按 Unicode 字符计算编辑距离，使用 NFC 归一化并去除 Unicode 空白；**保留标点、大小写、数字、全角与半角差异**。字符错误率为 `(替换数 + 删除数 + 插入数) / 标准文本字符数`，字符准确率为 `1 − 字符错误率`，大量多输出文字时准确率可能为负，不强行改成零。

总体成绩按成功页面的字符总数汇总，同时展示成功覆盖率、失败页和跳过页。比较优劣时优先查看**两个模型都成功的同一批页面**，再看逐类结果；某个模型跳过或失败较难页面，不能据此认定它更准确。耗时包含首次加载等因素，需结合报告中的运行条件解释。

表格 Markdown 符号、印章穿插顺序、竖排顺序也可能影响整页编辑距离。对具体问题，打开对应 `page.png`、`truth.txt` 和原始识别文本逐项查看。40 页合成样张可以帮助发现明显差异，不能替代真实业务材料的质量观察。

## 8. 常见问题

| 现象 | 处理方法 |
| --- | --- |
| 没有“中文高精度 · 本地” | 当前安装包尚未接入本次新增档位；查看版本与集成状态。已有外部服务配置仍可使用。 |
| 模型下载提示校验失败 | 固定版本文件的大小或 SHA-256 不匹配；换源重试，并核对模型目录与配套 `inference.yml`。 |
| “测试样例”失败 | 确认服务窗口仍运行、端口正确，端点包含 `/layout-parsing`，API 类型为 **PaddleOCR**；首次模型加载可能较慢。 |
| MinerU 提示安装或接口错误 | 使用本章固定的 MinerU 4.3.0 环境，避免混用其他版本的 HTTP API。查看 `/health` 的版本信息。 |
| 外部服务有文本但没有高亮框 | 本次 MinerU 适配只返回文本；PaddleOCR 也只在坐标与输入图像一致时提供定位。 |
| 对比脚本提示缺少模型清单 | `--model-dir` 应指向安装完成的 `models` 目录；先准备两个模型，脚本本身不下载。 |
| 对比脚本提示缺少原生依赖 | 使用仓库匹配的 Node 和已安装的服务端依赖；必要时指定 `--node`、`--module-dir`。 |
| 对比报告目录已存在 | 改一个新目录，或省略 `--output` 自动命名。既有报告不会被覆盖。 |
| 中文显示方框或样张生成报错 | 安装合适中文字体，用 `--font` 指向字体文件后重新生成到新目录。 |

## 核对依据

- 当前界面标签与请求格式：仓库 `ocr-settings-section.tsx`、简体中文语言包、`apps/server/src/ocr/settings.ts` 与 `server-engine.ts`。
- [PaddlePaddle PP-OCRv5 服务器版 ONNX 固定快照](https://huggingface.co/PaddlePaddle/PP-OCRv5_server_rec_onnx/tree/b70df217f4fd99d14f970bad092cebe7d74cc4d1)。
- [PaddleX 基本服务部署](https://paddlepaddle.github.io/PaddleX/latest/zh/pipeline_deploy/serving.html)与 [PP-StructureV3 请求、响应格式](https://www.paddleocr.ai/latest/en/version3.x/pipeline_usage/PP-StructureV3.html)。
- [MinerU 4.3.0 Python 入口](https://github.com/opendatalab/MinerU/blob/a42ef86cf9a92406685607ace87eb953891b1d16/mineru/parser/__init__.py)、[ParseResult.markdown 实现](https://github.com/opendatalab/MinerU/blob/a42ef86cf9a92406685607ace87eb953891b1d16/mineru/parser/base.py)与 [版本要求](https://github.com/opendatalab/MinerU/blob/a42ef86cf9a92406685607ace87eb953891b1d16/pyproject.toml)。
- MinerU [进程内配置](https://github.com/opendatalab/MinerU/blob/a42ef86cf9a92406685607ace87eb953891b1d16/mineru/config.py)与 [可选 LLM 后处理](https://github.com/opendatalab/MinerU/blob/a42ef86cf9a92406685607ace87eb953891b1d16/mineru/backend/postprocess/llm_aided.py)。
- [律迹 MinerU 版面服务适配脚本](https://github.com/zaenzhang/LexOrder/blob/main/apps/server/resources/lexorder/ocr/mineru-layout-server.py)，对应本章的启动命令与 `/layout-parsing` 请求格式。

<!-- manual-navigation -->

---

[上一章：中文录音转写和笔录整理](11-transcription.md) · [总索引](00-index.md) · [下一章：材料脱敏](13-redaction.md)
