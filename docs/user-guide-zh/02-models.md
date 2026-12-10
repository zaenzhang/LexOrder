# 02 · 国内模型与模型下载

## 连接国内模型

打开 **设置 → AI 提供商 → 添加提供商**。选择显示目标域名的预设卡片，例如 **DeepSeek** 的 `api.deepseek.com`。预设已填入接口地址、接口类型和一个模型。填入该服务生成的 API 密钥，连接后在聊天中选择该模型。连接完成后，律迹会自动向该服务发一条很短的消息来检查密钥，提供商名称下方显示 **已连通**，或者显示 **连接失败** 和原因。之后想再查一次，点该提供商右侧的 **⋯ → 测试连接**。

卡片的地域根据对应接口的服务文档标注。模型表单显示所选模型的上下文和工具调用说明。「待核」表示还缺少该字段的官方依据。

以下为 2026-12-06 核对的预设。这八个入口均使用 OpenAI 兼容的 Chat Completions 接口，表里的工具调用是服务商在文档中描述的模型能力。

| 提供商 | 接口域名 | 预填模型 | 上下文 | 工具调用 | 地域 | 官方资料 |
| --- | --- | --- | ---: | --- | --- | --- |
| DeepSeek | `api.deepseek.com` | `deepseek-flash` | 1M | 支持 | 中国大陆 | [接口与模型](https://api-docs.deepseek.com/quick_start/pricing/) · [数据处理地区](https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html) |
| 阿里云百炼 | `dashscope.aliyuncs.com` | `qwen3.7-plus` | 1M | 支持 | 中国大陆（北京） | [接口与地域](https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope) · [模型参数](https://help.aliyun.com/zh/model-studio/qwen3-7-plus) |
| 智谱 | `open.bigmodel.cn` | `glm-4.7` | 200K | 支持 | 待核 | [接入](https://docs.bigmodel.cn/cn/guide/start/quick-start) · [模型参数](https://docs.bigmodel.cn/cn/guide/models/text/glm-4.7) |
| 月之暗面 | `api.moonshot.cn` | `kimi-k3.1-pro` | 1M | 支持 | 待核 | [接口与模型](https://platform.kimi.com/docs/guide/kimi-k3-1-pro-quickstart) |
| 火山方舟 | `ark.cn-beijing.volces.com` | `doubao-seed-2-1-pro-260915` | 1024K | 支持 | 中国大陆（北京） | [接口](https://docs.volcengine.com/docs/ark/chat-api?lang=zh) · [模型参数](https://docs.volcengine.com/docs/ark/model-list?lang=en) |
| 百度千帆 | `qianfan.baidubce.com` | `ernie-4.5-turbo-128k` | 128K | 支持 | 待核 | [接口](https://qianfan.cloud.baidu.com/qianfandev/topic/686132) · [模型名称](https://cloud.baidu.com/doc/qianfan-api/s/3mwbl46km) · [工具调用](https://cloud.baidu.com/doc/qianfan/s/Jmh4sttph) |
| 腾讯混元 | `tokenhub.tencentmaas.com` | `hy3` | 256K | 支持 | 中国大陆（广州） | [接口与地域](https://cloud.tencent.com/document/product/1823/130078) · [模型参数](https://cloud.tencent.com/document/product/1823/130051) |
| 硅基流动 | `api.siliconflow.cn` | `deepseek-ai/DeepSeek-V4.1-Flash` | 待核 | 支持 | 待核 | [接口](https://docs.siliconflow.cn/docs/userguide/capabilities/text-generation) · [工具调用](https://docs.siliconflow.cn/docs/usercases/use-siliconcloud-in-edadesk) · [模型版本](https://docs.siliconflow.cn/docs/release-notes/overview?release=model-upgrade-deepseek-v41-flash-upgraded-to-deepseek-v41-flash-1017) |

## 结构化判定模型（SystemOne）

**设置 → AI 提供商 → 结构化判定模型（SystemOne）** 用于回答“是否包含某条款”、多项选择或评分问题，并返回概率，可辅助材料分类和初筛。它与聊天模型分开配置；例如合同审阅中判断是否写有保密条款后，仍需查看原文和证据，由律师判断。

**EU / US** 是服务区域，不是案件法域；**默认** 标记也不表示已连接。律迹默认发行没有订阅，也不提供托管模型；请连接自己的提供商、地址、密钥和模型。普通聊天、中文工作流和五步练习无需先启用它。表格审阅的具体模型选择见该审阅的设置。

## 选择下载源

打开 **设置 → AI 提供商 → 下载与离线导入**，在 **模型下载源** 中选择来源并点击 **保存**。设置用于之后的模型文件传输。

- **官方**使用模型发布方的原始下载地址。
- **镜像**默认填入 `https://hf-mirror.com`。可以输入其他镜像域名或地址。Hugging Face 模型文件改走镜像，精细版 OCR 所需的 llama.cpp 运行时仍从其 GitHub 发布页获取。
- **本地文件夹**从你指定的目录读取已下载的文件。桌面版可点击 **选择文件夹**，连接独立服务器时可填服务器上的完整路径。

安装本地 OCR 时，前往 **设置 → AI 提供商 → 文档识别提供商（OCR）**，对目标模型点击 **下载模型**。语音模型在录音器的 **管理模型** 中点击 **下载**。

## 从本地文件夹离线导入

保留发布方的文件名。建议把 Hugging Face 文件按仓库名称分目录，避免同名文件覆盖。例如一个同时准备普通版 OCR 和 Whisper large-v3 的目录可以这样放置。

```text
模型目录/
  PP-OCRv6_small_det_onnx/inference.onnx
  PP-OCRv6_small_rec_onnx/inference.onnx
  PP-OCRv6_small_rec_onnx/inference.yml
  PP-DocLayoutV3_onnx/inference.onnx
  sherpa-onnx-whisper-large-v3/large-v3-encoder.int8.onnx
  sherpa-onnx-whisper-large-v3/large-v3-decoder.int8.onnx
  sherpa-onnx-whisper-large-v3/large-v3-tokens.txt
  silero_vad.onnx
```

精细版 OCR 另需对应平台的 llama.cpp 归档和两份 PaddleOCR-VL GGUF 文件。Windows x64 的运行时文件名为 `llama-b11234-bin-win-vulkan-x64.zip`，可以放在模型目录顶层。

把 **模型下载源** 设为 **本地文件夹**，保存后到对应模型点击 **下载**。安装程序会读取本地文件，按相同的模型版本检查大小和 SHA-256。看到文件不一致时，可以换一个来源重新获取。缺少文件时，界面会给出所缺文件的路径后缀。

语音模型及相关文件的固定版本取自 Sherpa 发布者的模型仓库。 [Whisper large-v3 固定版本](https://huggingface.co/csukuangfj/sherpa-onnx-whisper-large-v3/tree/2a6507094dd6020d939d78e3f1834a1d06267fca) · [Silero VAD 固定版本](https://huggingface.co/csukuangfj/vad/tree/fba88cd2e921609e7675c3aaf51e0b9b295da4bc)

<!-- manual-navigation -->

---

[上一章：案件法域、案件信息和法条查引](01-jurisdiction.md) · [总索引](00-index.md) · [下一章：中国内地案件期限与费用计算](03-deadlines.md)
