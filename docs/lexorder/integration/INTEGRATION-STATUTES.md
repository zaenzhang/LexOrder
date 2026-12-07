# INTEGRATION-STATUTES：保留部分废止后的原款号

## 状态与范围

**接续记录（LW-INT4，2026-12-07）：下列消费端已按本说明接入，原款号、废止提示及通用查询元数据已补齐；具体运行证据见 `INT4-REPORT.md`。下文保留原包提交时的交接描述。**

**这是交给集成者的待接线方案，尚未实施，未验证运行。** LW-STATUTES 本次只新增法规数据、索引记录和说明文档，没有修改下列 TypeScript 消费端。本文的替换代码没有在本轮执行，也没有运行测试。

目标只有一个：读取《最高人民法院关于审理劳动争议案件适用法律问题的解释（一）》第三十二条的现行部分汇编时，继续按**原第二款**定位仍有效文字，不把它当作第一款，并明确说明原第一款已经废止。沿用现有核引结果枚举和 `notes`，不新建接口、弹窗或业务门槛。

以下位置以函数／常量名称为替换锚点；并行集成可能改变行号，应用前须重新核对相应完整定义。只有集成者实际应用并核对以后，才能把本问题报告为功能已修复。

## 1. 数据与官方依据

数据文件：`apps/server/resources/lexorder/statutes/劳动争议解释（一）.json`。

原公布文本的第三十二条有两个自然段。2025 年 7 月 31 日公布的法释〔2025〕12 号《劳动争议解释（二）》第二十一条规定，解释（一）第三十二条第一款自 **2025 年 9 月 1 日起废止**，并规定此前司法解释与解释（二）不一致的，以解释（二）为准。

- [解释（一）原公布文本](https://www.court.gov.cn/zixun/xiangqing/282121.html)
- [解释（二）及其第二十一条](https://www.court.gov.cn/zixun/xiangqing/472691.html)

数据中第三十二条 `text` 只保留原第二款的现行文字；没有向原文塞入“已废止”占位或编者文字，也没有保留已废止的旧规范作为现行内容。另有以下元数据：

```json
{
  "paragraphMapping": [
    { "textParagraph": 1, "originalParagraph": 2 }
  ],
  "repealedParagraphs": [
    {
      "number": 1,
      "effectiveTo": "2025-09-01",
      "basis": "《最高人民法院关于审理劳动争议案件适用法律问题的解释（二）》第二十一条",
      "sourceUrl": "https://www.court.gov.cn/zixun/xiangqing/472691.html"
    }
  ]
}
```

`textParagraph` 是现有 `articleScope` 在去除条号、合并分项后识别的现存正文款位置，不是任意原始换行号；`originalParagraph` 才是引用使用的原款号。映射存在时必须完整覆盖现存款，不能对未映射的款回退到位置编号。`effectiveTo` 为不含当日的失效边界，即自该日起废止。

整部数据的 `publishedOn`、`originalPublishedOn` 均是解释（一）的真实公布日 `2020-12-29`；`originalEffectiveFrom` 是 `2021-01-01`。`versionKind: "consolidated"`、`consolidatedAsOf: "2025-09-01"` 和 `effectiveFrom: "2025-09-01"` 表明这是部分废止后的现行汇编。`consolidationBasisPublishedOn: "2025-07-31"` 是另一部解释（二）的公布日，**不是解释（一）重新公布日**。

## 2. 必须接线：`apps/server/src/lexorder/cite-check/verify.ts`

### 2.1 完整替换 `const articleSchema = z.object(...)`

位置：`indexSchema` 定义之后、`statuteSchema` 定义之前。只替换 `articleSchema`，保留其余定义和导入。

```ts
const articleSchema = z.object({
  number: z.int().positive(),
  label: z.string().min(1),
  text: z.string().min(1),
  versionId: z.string().min(1),
  paragraphMapping: z.array(z.object({
    textParagraph: z.int().positive(),
    originalParagraph: z.int().positive(),
  })).nonempty().optional(),
  repealedParagraphs: z.array(z.object({
    number: z.int().positive(),
    effectiveTo: z.iso.date(),
    basis: z.string().min(1),
    sourceUrl: z.url({ protocol: /^https?$/ }),
  })).optional(),
});
```

原因：Zod 的普通 `z.object` 默认剥离未声明字段。只在 JSON 写 `paragraphMapping` 而不改这个 schema，映射到不了 `articleScope`。这里明确声明业务所需字段，不使用 `.passthrough()` 接纳任意额外数据；既有未带映射的法规继续兼容。

### 2.2 完整替换 `function articleScope(...)`

位置：`findArticle` 之后、`type NormalizedText` 之前。保留现有 `ordinal`、`itemPattern`、`subitemPattern`，无需新增导入。

```ts
function articleScope(article: Article, citation: LawCitation, notes: string[]): string | undefined {
  if (citation.relative === "previous_paragraph" && citation.paragraph === undefined) {
    notes.push("“前款”缺少可确定的款号，请结合上下文核对。");
    return;
  }
  if (citation.paragraph === undefined && citation.item === undefined) return article.text.trim();
  const body = article.text.trim();
  const bodyWithoutLabel = body.startsWith(article.label) ? body.slice(article.label.length).trimStart() : body;

  // Separate top-level paragraphs while keeping an enumerated list within its parent paragraph.
  const paragraphs: { lines: string[]; items: Map<number, string[]> }[] = [];
  let activeItem: string[] | undefined;
  for (const line of bodyWithoutLabel.split(/\r?\n/u).map(part => part.trim()).filter(Boolean)) {
    const normalized = line.normalize("NFKC");
    const item = itemPattern.exec(normalized);
    const nested = activeItem && subitemPattern.test(normalized);
    let paragraph = paragraphs.at(-1);
    if (!paragraph || (!item && !nested)) {
      paragraph = { lines: [], items: new Map() };
      paragraphs.push(paragraph);
      activeItem = undefined;
    }
    paragraph.lines.push(line);
    if (item) {
      const number = ordinal(item[1]);
      activeItem = [line];
      if (number !== undefined) paragraph.items.set(number, activeItem);
    } else {
      activeItem?.push(line);
    }
  }

  const mapping = article.paragraphMapping;
  const repealedParagraphs = article.repealedParagraphs ?? [];
  if (new Set(repealedParagraphs.map(part => part.number)).size !== repealedParagraphs.length) {
    notes.push("库内条文的废止款记录重复，无法可靠定位所引款项。");
    return;
  }
  if (mapping) {
    const textNumbers = new Set(mapping.map(part => part.textParagraph));
    const originalNumbers = new Set(mapping.map(part => part.originalParagraph));
    const invalid = mapping.length !== paragraphs.length
      || textNumbers.size !== mapping.length
      || originalNumbers.size !== mapping.length
      || mapping.some(part => part.textParagraph > paragraphs.length
        || repealedParagraphs.some(repealed => repealed.number === part.originalParagraph));
    if (invalid) {
      notes.push("库内条文的原款号映射不完整、重复或与废止款冲突，无法可靠定位所引款项。");
      return;
    }
  }

  if (citation.paragraph !== undefined) {
    const repealed = repealedParagraphs.find(part => part.number === citation.paragraph);
    if (repealed) {
      notes.push(`所引原第${repealed.number}款自${repealed.effectiveTo}起废止，所选汇编不收录该款；核对更早事实须使用相应历史版本。依据：${repealed.basis}；${repealed.sourceUrl}`);
      return;
    }
    if (repealedParagraphs.length > 0 && !mapping) {
      notes.push("库内条文含部分废止记录，但缺少现存正文与原款号的映射，无法可靠定位所引款号。");
      return;
    }
  }

  let textParagraphNumber = citation.paragraph;
  if (mapping && citation.paragraph !== undefined) {
    textParagraphNumber = mapping.find(part => part.originalParagraph === citation.paragraph)?.textParagraph;
  }
  const paragraph = textParagraphNumber === undefined ? undefined : paragraphs[textParagraphNumber - 1];
  if (citation.paragraph !== undefined && !paragraph) {
    notes.push("库内条文找不到所引款号。");
    return;
  }
  if (mapping && citation.paragraph !== undefined && textParagraphNumber !== undefined
    && textParagraphNumber !== citation.paragraph) {
    notes.push(`所选汇编的第${textParagraphNumber}个现存正文款对应原第${citation.paragraph}款，引用仍使用原款号。`);
  }
  if (citation.item === undefined) {
    if (!paragraph) return;
    const prefix = citation.paragraph === 1 ? body.slice(0, body.length - bodyWithoutLabel.length) : "";
    return prefix + paragraph.lines.join("\n");
  }

  const itemNumber = citation.item;
  const items = (paragraph ? [paragraph] : paragraphs).flatMap(part => {
    const item = part.items.get(itemNumber);
    return item === undefined ? [] : [item.join("\n")];
  });
  if (items.length === 1) return items[0];
  notes.push(items.length ? "所引项号在库内条文中重复出现，请核对款号。" : "库内条文找不到所引项号。");
}
```

此替换保留现有分项识别和无映射法规的行为。对带映射的正文，显式原款号找不到时不会改用数组位置；请求已废止款时返回 `undefined` 并向现有 `notes` 添加准确的日期、依据和来源。整条查询仍只返回现行 `text`，不合成废止条文。

第 32 条原第二款作为现存第一个正文款时，仍不添加“第一款”字样；原来只在引用第一款时附加条号的规则保持不变。

### 2.3 历史版本回退时保留已废止说明

位置：`verifyCitation` 中 `if (otherMatches.length === 1)` 分支，位于 `article = match.article;` 后面。把原来单独的 `scopeNotes = match.notes;` 语句替换为以下完整语句：

```ts
scopeNotes = [...scopeNotes, ...match.notes];
```

其余分支不变。如果未来补入原第一款仍有效时的历史版本，现有机制可能让旧款引文匹配历史版本。保留所选日期汇编的废止说明，避免回退覆盖掉这条信息；仍由现有 `version.status`、`version.asOfStatus` 和“与库内另一版本一致”的说明呈现历史匹配，不把它解释为现行有效。

### 2.4 返回值及 draft 的明确约定

不新增结果枚举，不改 `packages/types/src/lexorder-cite-check.ts`。

| 输入与前提 | 接线后应有的结果 |
|---|---|
| 2026-12-06，第三十二条第二款，引用原第二款现行文字 | `lawStatus: "found"`、`articleStatus: "found"`、`quote.status: "matches"`；`notes` 说明现存第 1 款对应原第 2 款。 |
| 同日，第三十二条第一款，附带旧款引文；库内只有当前汇编 | 法规及第三十二条仍为 `found`；`quote.status: "unavailable"`，附“原第1款自2025-09-01起废止”说明。不能返回 `article_not_found`，因为整条仍存在。 |
| 同日，误把原第二款文字标为第一款 | 同样返回 `unavailable` 和废止说明；不能因为该文字存在于整条 `text` 就认定第一款匹配。 |
| 同日，第一款不带引文 | 既有 `quote.status: "not_quoted"` 保持不变，但仍必须有废止说明。 |
| 未来补有历史版本，旧款引文唯一匹配该历史版本 | 可以沿用既有历史回退结果 `matches`，但版本状态及原始废止说明都须保留。历史匹配不等于现行匹配。 |
| 无款号，只核对第三十二条中原第二款的文字 | 整条原文比对继续可匹配；没有自动推断款号。 |

`verify.ts` 的 `metadataSchema` 已声明 `status: z.literal("draft").optional()`，结果的 `version.draft` 也已经来自该字段，所以本方案不另改 draft 逻辑。单条上的 `status`、普通 `notes`、整部 `versionKind` 等未被该核引 schema 声明的字段，仍会被剥离；本方案不冒称这些原始数据说明已经全部出现在 UI。所需废止说明由已声明的 `repealedParagraphs` 直接生成，而不是依赖被剥离的 JSON `notes`。

## 3. 同步保真建议：`apps/server/src/lexorder/statute-library.ts`

该模块的 `lookupStatute`／`verifyStatuteQuote` 当前只支持整条定位，不接受款号，因此它本身没有上述“原第二款被定位为第一款”的分支。**核心款号修复是第 2 节，不能只修改本节来代替它。**

但本模块现有 `metadata` 和 `statuteArticle` 同样会剥离 draft、汇编说明和款映射；`lookupStatute` 又用 `metadata.parse(statute)` 生成响应。如果集成者需要通用法规查询的消费者获得这些已经存在的数据，使用以下两个限定范围的 schema 替换，不扩展查询 API 或 UI。

### 3.1 完整替换文件顶部 `const metadata = z.object(...)`

位置：全部导入之后、`const statuteIndex` 之前。

```ts
const metadata = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  shortName: z.string().min(1),
  citationTitle: z.string().min(1),
  publisher: z.string(),
  publishedOn: z.iso.date(),
  effectiveFrom: z.iso.date(),
  versionId: z.string().min(1),
  profileVersion: z.string().min(1),
  sourceUrl: z.url(),
  status: z.literal("draft").optional(),
  versionKind: z.literal("consolidated").optional(),
  consolidatedAsOf: z.iso.date().optional(),
  originalPublishedOn: z.iso.date().optional(),
  originalEffectiveFrom: z.iso.date().optional(),
  consolidationBasisPublishedOn: z.iso.date().optional(),
  consolidationBasisSourceUrl: z.url({ protocol: /^https?$/ }).optional(),
  notes: z.array(z.string()).optional(),
});
```

### 3.2 完整替换 `const statuteArticle = z.object(...)`

位置：`statuteIndex` 之后、`statuteFile` 之前。

```ts
const statuteArticle = z.object({
  number: z.int().positive(),
  label: z.string().min(1),
  text: z.string().min(1),
  versionId: z.string().min(1),
  status: z.literal("draft").optional(),
  notes: z.array(z.string()).optional(),
  paragraphMapping: z.array(z.object({
    textParagraph: z.int().positive(),
    originalParagraph: z.int().positive(),
  })).nonempty().optional(),
  repealedParagraphs: z.array(z.object({
    number: z.int().positive(),
    effectiveTo: z.iso.date(),
    basis: z.string().min(1),
    sourceUrl: z.url({ protocol: /^https?$/ }),
  })).optional(),
});
```

`LookupResult` 使用 `z.infer`，可随 schema 自动保留这些可选字段。其余函数无需为此改变。此处仍是整条检索，若消费者要按款显示或定位，必须实际消费 `paragraphMapping`，不能仅按响应 `text` 的段落位置重新编号。是否在既有界面展示元数据由集成者核对，本方案没有新增展示入口。

## 4. 静态复核注意

本文代码块已经按当前函数的类型和控制流人工通读，**没有运行 typecheck、测试或应用**。集成者应用时仍应核对以下具体接点：

1. `Article` 必须继续由修改后的 `articleSchema` 推导，`statuteSchema` 必须使用这个 schema；只新增运行时逻辑而忘记 schema 会继续丢失映射。
2. `paragraphMapping` 两个序号都是正整数，现存款位置唯一、原款号唯一，并完整覆盖 `paragraphs`；已废止原款号不能同时出现在映射中。没有映射的旧文件沿用原行为；有废止记录却缺少映射时，款级查询给出信息不足说明。
3. 不对 JSON `text`、条文 `versionId`、整部 `versionId` 作额外改写，不把“废止”提示写入可引用正文。本方案不会靠原文占位维持数组下标。
4. `quoteResult` 的现有枚举是 `unavailable`，不是 `unknown`；无引文时是 `not_quoted`。整条尚存在，所以 `articleStatus` 应继续是 `found`。
5. 历史回退分支须保留原 `scopeNotes`，否则唯一历史版本命中会覆盖现行汇编中该款废止的提示。
6. 通用法规查询模块和核引模块是两条独立读取路径，彼此的 schema 修改不会自动传递。第 3 节只保留数据，不代替第 2 节的款定位。
7. 核对日期早于 2025-09-01 时，本批数据没有补入解释（一）的完整旧版。现有 `selectVersion` 会提示已收录版本未覆盖该日期，并给出 `not_yet_effective` 状态；不能把当前汇编当作旧版。补历史版本属于后续数据范围。
8. 集成后可依共同约定只对实际改动执行允许的类型检查；本轮没有运行测试，本文也不要求为了文档提交增加测试、构建或 Actions 工作流。

## 5. 手工复现输入（未执行）

在现有文字核引入口分别提交以下对象；字段来自现有 `CiteCheckInputSchema`，不新设 endpoint：

```json
{
  "kind": "text",
  "asOf": "2026-12-06",
  "text": "《最高人民法院关于审理劳动争议案件适用法律问题的解释（一）》第三十二条第二款规定：‘企业停薪留职人员、未达到法定退休年龄的内退人员、下岗待岗人员以及企业经营性停产放长假人员，因与新的用人单位发生用工争议而提起诉讼的，人民法院应当按劳动关系处理。’"
}
```

期望：原第二款可以定位、引文匹配，版本仍标 draft，说明映射后继续使用原第二款。当前 `extract.ts` 的 `QUOTE_END` 已列入示例使用的 `‘’` 引号；下面另给函数级输入，用于隔离款定位逻辑和文字提取链路。以上均是待集成后手工核对的期望，并非本轮运行结果。

```json
{
  "kind": "text",
  "asOf": "2026-12-06",
  "text": "《最高人民法院关于审理劳动争议案件适用法律问题的解释（一）》第三十二条第一款规定：‘企业停薪留职人员、未达到法定退休年龄的内退人员、下岗待岗人员以及企业经营性停产放长假人员，因与新的用人单位发生用工争议而提起诉讼的，人民法院应当按劳动关系处理。’"
}
```

期望：即使文字出现在现行第三十二条，也不能认作原第一款匹配，应提示第一款自 2025-09-01 起废止。

也可在已有开发调用环境中直接传入下列 `CiteCheckCitation`，令 `asOf` 和 `today` 均为 `2026-12-06`，调用 `verifyCitation`。`location` 仅为该示例短标记的字符位置，不含真实案件信息。

```ts
const citation: CiteCheckCitation = {
  kind: "statute",
  law: "劳动争议解释（一）",
  article: 32,
  paragraph: 2,
  quote: "企业停薪留职人员、未达到法定退休年龄的内退人员、下岗待岗人员以及企业经营性停产放长假人员，因与新的用人单位发生用工争议而提起诉讼的，人民法院应当按劳动关系处理。",
  raw: "第三十二条第二款",
  location: { paragraph: 1, start: 0, end: 8 },
};
const library = await loadCiteCheckLibrary();
const result = await verifyCitation(citation, library, "2026-12-06", "2026-12-06");
```

手工把 `paragraph` 改为 `1`，再分别使用上述现行文字和原第一款旧文，均不得在当前汇编中得到第一款有效匹配。把 `paragraph` 去掉，则仍可整条比对现行文字。另取一个没有 `paragraphMapping` 的既有法规进行款、项定位，确认原路径保持不变。

**交付边界：本文件只描述待接线改动。LW-STATUTES 此次已完成的是数据和交接文档，原款号核引的代码修复及运行验证仍由集成者实施。**
