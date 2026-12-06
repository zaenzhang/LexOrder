#!/usr/bin/env node
// @ts-check
/**
 * Creates synthetic OCR source data; never invokes an OCR model or a test runner.
 * Node >= 22 and the server's existing @napi-rs/canvas dependency are required.
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(join(repository, "apps/server/package.json"));
/** @type {typeof import('@napi-rs/canvas')} */
const { createCanvas, GlobalFonts } = require("@napi-rs/canvas");
const DATASET_ID = "lexorder-cn-ocr-synthetic-v1";
const BASE_WIDTH = 1200;
const BASE_HEIGHT = 1696;
const SEED = 20261206;
const FOOTER = "纯属虚构 · 无效样张 · 不得用于办理任何业务";
const FONT_ALIAS = "LexorderOcrSample";

/** @typedef {{ text: string, role: string, order: number, box: { x: number, y: number, width: number, height: number }, rendering: string }} Region */
/** @typedef {{ id: string, category: string, title: string, manifest: string, image: string, truth: string, width: number, height: number, imageSha256: string, truthSha256: string }} SampleIndex */
/** @typedef {InstanceType<typeof import('@napi-rs/canvas').Canvas>} PageCanvas */
/** @typedef {import('@napi-rs/canvas').SKRSContext2D} CanvasContext */
/** @typedef {{ canvas: PageCanvas, context: CanvasContext, regions: Region[], random: () => number }} Page */

const categories = [
  { id: "print", label: "清晰打印件", note: "清晰横排中文、数字和常用标点；作为退化页的参考基线。" },
  { id: "low-resolution", label: "低分辨率扫描", note: "由打印基线缩小到 600、480、420、360 像素宽；没有调用 OCR。" },
  { id: "stamp-overlap", label: "盖章压字", note: "红色演示章覆盖正文；线性标准将章中文字置于正文之后，需结合区域核查阅读顺序。" },
  { id: "handwritten-signature", label: "手写签名", note: "签名由脚本内手工定义的笔画路径及压力、位置扰动合成；不是真人手写，不能代表实际签名识别率。" },
  { id: "handwritten-annotation", label: "手写批注", note: "批注由手工笔画路径合成；不使用斜体印刷字体冒充手写，不代表自然手写分布。" },
  { id: "table", label: "表格", note: "含表头、金额和空白单元格；标准按行优先、每行从左到右排列，空白单元格保留制表符。" },
  { id: "vertical", label: "竖排", note: "页眉、标题与页脚横排；正文按列从右向左、每列从上向下阅读。" },
  { id: "identity-card", label: "身份证字段样式", note: "只有虚构字段与抽象头像，没有国徽、真实证号、真实地址、二维码或可办业务的证件版式。" },
  { id: "business-license", label: "营业执照字段样式", note: "只有虚构企业字段与无效编码，不含国徽、真实企业信息、二维码或可办业务的证照版式。" },
  { id: "fax", label: "传真件", note: "打印基线经缩小、二值化、确定性黑白噪点和断线退化，不是真实传真采集。" },
];

/** @param {number} initial */
function randomSource(initial) {
  let state = initial >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** @param {Uint8Array | string} bytes */
function sha256(bytes) { return createHash("sha256").update(bytes).digest("hex"); }

/** @param {string[]} args */
function options(args) {
  let output = join(repository, "apps/server/resources/lexorder/ocr-samples");
  let font;
  let help = false;
  for (let index = 0; index < args.length; index += 1) {
    const option = args[index];
    if (option === "--help" || option === "-h") { help = true; continue; }
    if (option !== "--out" && option !== "--font") throw new Error(`未知参数：${option}`);
    const value = args[++index];
    if (!value || value.startsWith("--")) throw new Error(`${option} 需要一个路径。`);
    if (option === "--out") output = resolve(value);
    else font = resolve(value);
  }
  return { output, font, help };
}

/** @param {string | undefined} requested */
async function loadFont(requested) {
  const windowsRoot = process.env.SystemRoot;
  const candidates = requested ? [requested] : [
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJKsc-Regular.otf",
    ...(windowsRoot ? [join(windowsRoot, "Fonts/msyh.ttc"), join(windowsRoot, "Fonts/simsun.ttc")] : []),
    "/System/Library/Fonts/PingFang.ttc",
  ];
  const path = candidates.find(candidate => existsSync(candidate));
  if (!path || !GlobalFonts.registerFromPath(path, FONT_ALIAS)) {
    throw new Error("找不到可加载的中文字体。安装思源黑体或 Noto Sans CJK，使用 --font <字体文件路径> 指定；不允许静默替换成缺字字体。");
  }
  return { file: path.split(/[\\/]/).at(-1), sha256: sha256(await readFile(path)) };
}

/** @param {number} seed */
function makePage(seed) {
  const canvas = createCanvas(BASE_WIDTH, BASE_HEIGHT);
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
  context.textBaseline = "top";
  /** @type {Region[]} */
  const regions = [];
  return { canvas, context, regions, random: randomSource(seed) };
}

/** @param {Page} page @param {string} text @param {number} x @param {number} y @param {number} width @param {number} height @param {string} role @param {string} rendering */
function region(page, text, x, y, width, height, role, rendering = "printed") {
  if (!text) return;
  page.regions.push({
    text, role, order: page.regions.length + 1, rendering,
    box: { x: x / BASE_WIDTH, y: y / BASE_HEIGHT, width: width / BASE_WIDTH, height: height / BASE_HEIGHT },
  });
}

/** @param {Page} page @param {string} text @param {number} x @param {number} y @param {number} [size] @param {string} [role] @param {string} [color] */
function print(page, text, x, y, size = 32, role = "body", color = "#20242a") {
  page.context.font = `${size}px "${FONT_ALIAS}"`;
  page.context.fillStyle = color;
  page.context.fillText(text, x, y);
  region(page, text, x, y, page.context.measureText(text).width, size * 1.35, role);
}

/** @param {Page} page @param {string} id @param {string} label @param {string} title */
function header(page, id, label, title) {
  print(page, "律迹中文 OCR 自制样张", 90, 62, 25, "header", "#333333");
  print(page, `${id}  ${label}`, 90, 108, 23, "sample-label", "#555555");
  page.context.strokeStyle = "#a0a0a0";
  page.context.lineWidth = 2;
  page.context.beginPath(); page.context.moveTo(90, 158); page.context.lineTo(1110, 158); page.context.stroke();
  print(page, title, 90, 200, 43, "title");
}

/** @param {Page} page */
function footer(page) {
  print(page, FOOTER, 90, 1568, 24, "footer", "#555555");
  print(page, "本页仅用于识别质量观察，不含真实个人或企业资料。", 90, 1612, 22, "footer", "#555555");
}

/** @param {Page} page @param {number} variant */
function printedBody(page, variant) {
  const rows = [
    `记录编号：SYN-${String(variant + 1).padStart(3, "0")}`,
    `记录日期：2026年11月${String(variant + 12).padStart(2, "0")}日`,
    "交接双方：虚构甲方、虚构乙方",
    "材料名称：演示用蓝色文件夹及白色记录纸",
    `清点数量：文件夹${variant + 2}个，记录纸${(variant + 1) * 20}张。`,
    `模拟金额：人民币${["1,280.50", "2,640.00", "3,008.75", "4,320.20"][variant]}元。`,
    "交接地点：样例市虚构区演示路零号",
    "外观说明：封面完整，内页连续，无真实签章。",
    "备注：数字0与字母O、数字1与字母I需分别识别。",
    `核对代码：AB-${variant + 1}O0-I1；版本（${variant + 1}）。`,
    "本记录为程序生成的虚构文本，不产生业务效力。",
  ];
  rows.forEach((text, index) => print(page, text, 90, 300 + index * 75, 32));
}

/** @param {Page} page @param {number} variant */
function stamp(page, variant) {
  const context = page.context;
  const x = 690 + variant * 35;
  const y = 665 + variant * 55;
  context.save(); context.strokeStyle = "rgba(196,30,30,0.68)"; context.lineWidth = 8;
  context.beginPath(); context.arc(x, y, 142, 0, Math.PI * 2); context.stroke();
  context.lineWidth = 2;
  context.beginPath(); context.arc(x, y, 127, 0, Math.PI * 2); context.stroke();
  print(page, "演示专用章", x - 100, y - 52, 40, "stamp", "rgba(196,30,30,0.82)");
  print(page, "无效样章", x - 64, y + 22, 32, "stamp", "rgba(196,30,30,0.82)");
  context.restore();
}

// Stroke coordinates are hand-authored illustrations, not outlines from a typeface.
// Each glyph uses local coordinates in a 100 × 100 drawing square.
/** @type {Record<string, number[][][]>} */
const strokes = {
  "一": [[[13, 51], [40, 48], [68, 47], [90, 44]]],
  "二": [[[20, 32], [48, 30], [79, 27]], [[11, 76], [43, 73], [91, 71]]],
  "三": [[[21, 21], [48, 19], [78, 17]], [[26, 48], [53, 46], [75, 43]], [[11, 81], [48, 79], [89, 76]]],
  "十": [[[12, 45], [50, 42], [86, 39]], [[53, 11], [50, 50], [48, 91]]],
  "王": [[[17, 19], [49, 18], [82, 15]], [[25, 48], [51, 45], [78, 43]], [[52, 20], [49, 50], [47, 81]], [[10, 85], [48, 83], [91, 78]]],
  "丁": [[[12, 21], [49, 17], [89, 16]], [[55, 20], [53, 60], [52, 86], [36, 78]]],
  "于": [[[20, 19], [50, 17], [79, 15]], [[11, 44], [46, 42], [88, 39]], [[53, 19], [51, 64], [49, 89], [33, 80]]],
  "日": [[[22, 13], [22, 49], [21, 89]], [[24, 15], [79, 11], [78, 49], [77, 89]], [[26, 48], [74, 45]], [[24, 84], [75, 82]]],
};

/** @param {Page} page @param {string} text @param {number} x @param {number} y @param {number} size @param {string} role */
function handwriting(page, text, x, y, size, role) {
  const context = page.context;
  for (const [index, character] of Array.from(text).entries()) {
    const paths = strokes[character];
    if (!paths) throw new Error(`缺少手绘笔画：${character}`);
    context.save();
    context.translate(x + index * size * 1.05, y + (page.random() - 0.5) * size * 0.09);
    context.rotate((page.random() - 0.5) * 0.12);
    context.lineCap = "round"; context.lineJoin = "round"; context.strokeStyle = "#18357b";
    for (const path of paths) {
      context.lineWidth = size * (0.027 + page.random() * 0.025);
      context.beginPath();
      path.forEach((point, pointIndex) => {
        const px = point[0] * size / 100 + (page.random() - 0.5) * size * 0.016;
        const py = point[1] * size / 100 + (page.random() - 0.5) * size * 0.016;
        if (pointIndex === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      });
      context.stroke();
    }
    context.restore();
  }
  region(page, text, x - size * 0.06, y - size * 0.12, size * (text.length * 1.05 + 0.12), size * 1.24, role, "hand-authored-strokes-with-seeded-jitter");
}

/** @param {Page} page @param {number} variant @param {boolean} annotation */
function handwrittenBody(page, variant, annotation) {
  print(page, "本页含脚本手绘笔画，不是真人签名或笔迹。", 90, 300, 30);
  print(page, `样例编号：HAND-${annotation ? "A" : "S"}-${variant + 1}`, 90, 380);
  print(page, "材料内容：演示用收货记录", 90, 460);
  print(page, "办理地点：虚构区样例室", 90, 540);
  print(page, `打印数量：${[20, 12, 20, 1][variant]}份`, 90, 620);
  print(page, "请把下面的手绘笔画作为正文候选文字读取。", 90, 700, 30);
  const labels = annotation ? ["三十", "十二", "二十", "一日"] : ["王一", "丁二", "于三", "王二"];
  print(page, annotation ? "手写批注：" : "手写签名：", 90, 850, 35, "field-label");
  handwriting(page, labels[variant], 300, 828, 100 + variant * 7, annotation ? "handwritten-annotation" : "handwritten-signature");
  if (annotation) {
    const context = page.context;
    context.strokeStyle = "#18357b"; context.lineWidth = 3;
    context.beginPath(); context.moveTo(250, 833); context.quadraticCurveTo(430, 770, 250, 664); context.stroke();
    context.beginPath(); context.moveTo(246, 683); context.lineTo(250, 664); context.lineTo(269, 670); context.stroke();
  }
  print(page, "说明：手写字段为虚构示例，不具备身份认证用途。", 90, 1060, 30);
  print(page, "只观察字符识别；签名真实性、印鉴效力不在范围内。", 90, 1140, 30);
}

/** @param {Page} page @param {number} variant */
function tableBody(page, variant) {
  print(page, `清单编号：TABLE-${variant + 1}；单位：元`, 90, 300, 30);
  const rows = [
    ["序号", "材料名称", "数量", "金额", "备注"],
    ["1", "演示纸张", String(10 + variant), "120.50", "已点收"],
    ["2", "蓝色文件夹", String(2 + variant), "80.00", "样例"],
    ["3", "无效标签", String(20 + variant), "35.20", ""],
    ["4", "空白封套", String(5 + variant), "44.30", "待核对"],
    ["", "合计金额", "", "280.00", "仅为示例"],
  ];
  const xs = [90, 190, 500, 640, 840, 1110];
  const top = 380;
  const height = 118;
  const context = page.context;
  context.strokeStyle = "#303030"; context.lineWidth = variant === 3 ? 1 : 2;
  context.fillStyle = "#eeeeee"; context.fillRect(90, top, 1020, height);
  for (let row = 0; row <= rows.length; row += 1) {
    context.beginPath(); context.moveTo(90, top + row * height); context.lineTo(1110, top + row * height); context.stroke();
  }
  xs.forEach(x => { context.beginPath(); context.moveTo(x, top); context.lineTo(x, top + rows.length * height); context.stroke(); });
  rows.forEach((cells, row) => {
    const y = top + row * height + 39;
    cells.forEach((cell, column) => {
      if (cell) {
        context.font = `29px "${FONT_ALIAS}"`; context.fillStyle = "#20242a"; context.fillText(cell, xs[column] + 15, y);
      }
    });
    region(page, cells.join("\t"), 90, top + row * height, 1020, height, row === 0 ? "table-header" : "table-row");
  });
  print(page, "空白单元格为有意留空，不应补写文字。", 90, 1180, 30);
  print(page, "表中数值为虚构数据；不引用任何收费规则。", 90, 1260, 30);
}

/** @param {Page} page @param {number} variant */
function verticalBody(page, variant) {
  const columns = [
    "此页为竖排识别练习样张。",
    "正文从右向左逐列阅读。",
    "每列从上向下识别文字。",
    `第${["一", "二", "三", "四"][variant]}份材料内容均属虚构。`,
    "样例记录不产生业务效力。",
  ];
  const context = page.context;
  columns.forEach((text, column) => {
    const x = 1010 - column * 190;
    context.font = `40px "${FONT_ALIAS}"`; context.fillStyle = "#20242a";
    Array.from(text).forEach((character, row) => context.fillText(character, x, 330 + row * 61));
    region(page, text, x, 330, 54, Array.from(text).length * 61, "vertical-column");
  });
}

/** @param {Page} page @param {number} variant */
function identityBody(page, variant) {
  print(page, "无效示例卡片", 90, 300, 43, "invalid-marker", "#a32424");
  print(page, "仅演示字段识别，不仿制正式身份证件。", 90, 370, 28);
  const context = page.context;
  context.strokeStyle = "#6e8292"; context.lineWidth = 4; context.strokeRect(90, 450, 1020, 650);
  context.fillStyle = "#eef3f8"; context.fillRect(860, 545, 190, 240);
  context.fillStyle = "#8090a0"; context.beginPath(); context.arc(955, 615, 45, 0, Math.PI * 2); context.fill();
  context.beginPath(); context.ellipse(955, 735, 70, 63, 0, Math.PI, 0); context.fill();
  const rows = [
    `姓名：虚构${["甲", "乙", "丙", "丁"][variant]}`,
    `出生：199${variant}年01月01日`,
    "住址：样例市虚构区演示路零号",
    `示例编号：ID-DEMO-000${variant + 1}`,
    "签发机构：不存在的示例机构",
    "用途：仅供 OCR 字段识别观察",
  ];
  rows.forEach((text, index) => print(page, text, 125, 505 + index * 91, 29));
  print(page, "卡片中的编号不符合居民身份证号码规则。", 90, 1200, 29);
  print(page, "头像为几何图形，全部字段由脚本编写。", 90, 1280, 29);
}

/** @param {Page} page @param {number} variant */
function licenseBody(page, variant) {
  print(page, "营业执照字段练习 · 无效示例", 90, 300, 39, "invalid-marker", "#a32424");
  const rows = [
    `名称：虚构星河${["甲", "乙", "丙", "丁"][variant]}演示公司`,
    `示例编码：DEMO-LICENSE-000${variant + 1}`,
    "类型：示例企业（不存在）",
    `负责人：虚构负责人${["甲", "乙", "丙", "丁"][variant]}`,
    `模拟出资额：${variant + 1}万元（虚构）`,
    `设立日期：2026年10月0${variant + 1}日（虚构）`,
    "住所：样例市虚构区不存在路零号",
    "经营范围：虚构文具展示与演示材料整理。",
    "登记机构：不存在的样例登记室",
    "此页未使用国徽、真实登记信息或可验证二维码。",
  ];
  rows.forEach((text, index) => print(page, text, 90, 425 + index * 79, 30));
  print(page, "所列字段只用于观察识别质量，不表示登记有效。", 90, 1280, 30);
}

/** @param {PageCanvas} input @param {number} width */
function resize(input, width) {
  const height = Math.round(input.height * width / input.width);
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(input, 0, 0, width, height);
  return canvas;
}

/** @param {PageCanvas} input @param {number} variant @param {() => number} random */
function fax(input, variant, random) {
  const canvas = resize(input, [840, 720, 660, 600][variant]);
  const context = canvas.getContext("2d");
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const threshold = [160, 180, 195, 205][variant];
  for (let index = 0; index < pixels.data.length; index += 4) {
    const row = Math.floor(index / 4 / canvas.width);
    const channel = pixels.data[index] * 0.299 + pixels.data[index + 1] * 0.587 + pixels.data[index + 2] * 0.114;
    let value = channel < threshold ? 0 : 255;
    if (random() < (variant + 1) * 0.00025) value = value === 0 ? 255 : 0;
    if (row % (101 - variant * 9) === 0 && value === 0 && random() < 0.65) value = 255;
    pixels.data[index] = value; pixels.data[index + 1] = value; pixels.data[index + 2] = value;
  }
  context.putImageData(pixels, 0, 0);
  return canvas;
}

/** @param {string} path @param {unknown} content */
async function writeJson(path, content) { await writeFile(path, JSON.stringify(content, null, 2) + "\n", "utf8"); }

async function main() {
  const settings = options(process.argv.slice(2));
  if (settings.help) {
    process.stdout.write("用法：node scripts/lexorder/ocr-samples-generate.mjs [--out 目录] [--font 中文字体文件]\n生成 40 页虚构 PNG、标准文本和 manifest；不会启动 OCR。\n");
    return;
  }
  const font = await loadFont(settings.font);
  await mkdir(settings.output, { recursive: true });
  /** @type {SampleIndex[]} */
  const samples = [];
  for (const [categoryIndex, category] of categories.entries()) {
    for (let variant = 0; variant < 4; variant += 1) {
      const number = categoryIndex * 4 + variant + 1;
      const id = `page-${String(number).padStart(3, "0")}`;
      const title = ["print", "low-resolution", "stamp-overlap", "fax"].includes(category.id)
        ? "虚构材料交接记录"
        : `${category.label}识别练习`;
      const seed = SEED + number;
      const page = makePage(seed);
      header(page, id, category.label, title);
      switch (category.id) {
        case "print": case "low-resolution": case "fax": printedBody(page, variant); break;
        case "stamp-overlap": printedBody(page, variant); stamp(page, variant); break;
        case "handwritten-signature": handwrittenBody(page, variant, false); break;
        case "handwritten-annotation": handwrittenBody(page, variant, true); break;
        case "table": tableBody(page, variant); break;
        case "vertical": verticalBody(page, variant); break;
        case "identity-card": identityBody(page, variant); break;
        case "business-license": licenseBody(page, variant); break;
        default: throw new Error(`未实现的分类：${category.id}`);
      }
      footer(page);
      let output = page.canvas;
      if (category.id === "low-resolution") output = resize(output, [600, 480, 420, 360][variant]);
      if (category.id === "fax") output = fax(output, variant, page.random);
      const png = await output.encode("png");
      const truth = page.regions.map(item => item.text).join("\n") + "\n";
      const directory = join(settings.output, id);
      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, "page.png"), png);
      await writeFile(join(directory, "truth.txt"), truth, "utf8");
      const entry = {
        id, category: category.id, title,
        manifest: `${id}/manifest.json`, image: `${id}/page.png`, truth: `${id}/truth.txt`,
        width: output.width, height: output.height,
        imageSha256: sha256(png), truthSha256: sha256(truth),
      };
      samples.push(entry);
      await writeJson(join(directory, "manifest.json"), {
        schemaVersion: 1, datasetId: DATASET_ID, status: "draft", synthetic: true,
        ...entry,
        pathBase: "dataset-root",
        categoryLabel: category.label, variant: variant + 1,
        contentGroup: ["print", "low-resolution", "stamp-overlap", "fax"].includes(category.id) ? `handover-${variant + 1}` : `${category.id}-${variant + 1}`,
        generator: "scripts/lexorder/ocr-samples-generate.mjs", seed,
        generation: { baseWidth: BASE_WIDTH, baseHeight: BASE_HEIGHT, font, canvas: "@napi-rs/canvas", transforms: category.id === "low-resolution" ? ["downsample"] : category.id === "fax" ? ["downsample", "threshold", "seeded-speckle", "scanline-dropout"] : [] },
        readingOrder: "regions 数组 order 升序；表格行内制表符分隔；竖排正文按从右到左的列序；印章文字在正文之后、页脚之前。",
        regionCoordinateSystem: "normalized-input-image-top-left",
        regions: page.regions,
        notes: [category.note, "所有可辨文字均纳入 truth.txt，几何头像、箭头、边框及印章圆圈不是文字。", "不同版面模型可能返回不同阅读顺序；字符错误率不能独立证明版面、表格结构、签名或证照识别能力。", "无真实法规条文、法律结论、收费规则或个人企业资料。"],
      });
    }
  }
  await writeJson(join(settings.output, "manifest.json"), {
    schemaVersion: 1, datasetId: DATASET_ID, version: 1, status: "draft", synthetic: true,
    description: "40 页中文 OCR 虚构自制样张；样张及参考文本已生成，识别评测尚未运行。",
    seed: SEED, generator: "scripts/lexorder/ocr-samples-generate.mjs", font,
    pathBase: "dataset-root", imageFormat: "image/png", textEncoding: "utf-8",
    categories: categories.map(category => ({ ...category, count: 4 })), samples,
    evaluation: { status: "not-run", results: null, reason: "由用户决定何时在 PC 上运行 ocr-compare.mjs。" },
  });
  const relativeOutput = relative(repository, settings.output);
  process.stdout.write(`已生成 ${samples.length} 页虚构 OCR 样张：${relativeOutput && !isAbsolute(relativeOutput) ? relativeOutput : settings.output}\n未运行任何 OCR 模型或评测。\n`);
}

main().catch(error => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
