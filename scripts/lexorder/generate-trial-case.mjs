// Rebuild the bundled, wholly synthetic lawyer trial materials. This creates
// source evidence only; it does not run the application or export a bundle.
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeTrialSampleDocs } from "./trial-samples.mjs";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const require = createRequire(path.join(repository, "apps/server/package.json"));
const { createCanvas, GlobalFonts } = require("@napi-rs/canvas");
const { PDFDocument } = require("pdf-lib");
const fontPath = process.argv[2] ?? "C:/Windows/Fonts/msyh.ttc";
if (!GlobalFonts.registerFromPath(fontPath, "Trial Chinese")) {
  throw new Error("A Chinese font is required. Pass its path as the first argument.");
}
const output = path.join(repository, "apps/server/resources/lexorder/samples/trial-case");
const materialDirectory = path.join(output, "材料");
const metadataDirectory = path.join(output, ".legalwork/lexorder");
await mkdir(materialDirectory, { recursive: true });
await mkdir(metadataDirectory, { recursive: true });

const ink = "#172b35", muted = "#586c75", green = "#126b58";
const synthetic = "合成试用材料，无真实案件";
const issuedAt = "2026-12-06T00:00:00.000Z";

function text(ctx, content, x, y, size = 27, color = ink, weight = "normal") {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Trial Chinese"`;
  ctx.textBaseline = "top";
  ctx.fillText(content, x, y);
}

function wrap(ctx, content, x, y, width = 1052, size = 27, lineHeight = 43, color = ink) {
  ctx.font = `${size}px "Trial Chinese"`;
  let line = "";
  for (const char of content) {
    if (char === "\n" || ctx.measureText(line + char).width > width) {
      text(ctx, line, x, y, size, color);
      y += lineHeight;
      line = char === "\n" ? "" : char;
    } else line += char;
  }
  if (line) { text(ctx, line, x, y, size, color); y += lineHeight; }
  return y;
}

function block(ctx, label, content, y) {
  text(ctx, label, 94, y, 25, green, "bold");
  return wrap(ctx, content, 94, y + 44) + 32;
}

function sourcePage(title, subtitle, evidence, page, pages) {
  const canvas = createCanvas(1240, 1754);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#f6e8df";
  ctx.fillRect(0, 0, canvas.width, 72);
  text(ctx, synthetic, 94, 21, 28, "#884d26", "bold");
  text(ctx, title, 94, 132, 47, ink, "bold");
  text(ctx, subtitle, 94, 206, 25, muted);
  ctx.fillStyle = green;
  ctx.fillRect(94, 266, 1052, 4);
  text(ctx, `材料 ${evidence} · 原文件第 ${page} 页 / 共 ${pages} 页`, 94, 1563, 25, green);
  text(ctx, "仅供律迹证据编目、调整顺序与导出演练；所有主体、内容均为虚构。", 94, 1617, 23, muted);
  return { canvas, ctx };
}

function table(ctx, headings, rows, y, widths) {
  const rowHeight = 72;
  const columns = widths ?? headings.map(() => 1052 / headings.length);
  for (const [rowIndex, cells] of [headings, ...rows].entries()) {
    let x = 94;
    ctx.fillStyle = rowIndex === 0 ? "#edf5f2" : "#ffffff";
    ctx.fillRect(x, y, 1052, rowHeight);
    for (const [index, cell] of cells.entries()) {
      ctx.strokeStyle = "#c5d5d2";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, columns[index], rowHeight);
      text(ctx, cell, x + 17, y + 22, 24, rowIndex === 0 ? green : ink);
      x += columns[index];
    }
    y += rowHeight;
  }
  return y + 34;
}

async function pdf(filename, pages) {
  const document = await PDFDocument.create();
  document.setTitle(`${filename}（合成试用）`);
  document.setSubject(synthetic);
  document.setAuthor("律迹合成试用材料生成器");
  document.setCreationDate(new Date(issuedAt));
  document.setModificationDate(new Date(issuedAt));
  for (const canvas of pages) {
    const image = await document.embedPng(canvas.toBuffer("image/png"));
    const page = document.addPage([595.28, 841.89]);
    page.drawImage(image, { x: 0, y: 0, width: 595.28, height: 841.89 });
  }
  await writeFile(path.join(materialDirectory, filename), await document.save());
  console.log(`${filename}: ${pages.length} pages`);
}

const contract1 = sourcePage("设备买卖合同（合成）", "合同编号：SYNTHETIC-2026-001 · 第一部分", 1, 1, 2);
let y = block(contract1.ctx, "一、合同主体", "出卖人：合成甲方贸易有限公司（虚构）\n买受人：合成乙方科技有限公司（虚构）", 320);
y = block(contract1.ctx, "二、交易标的", "双方于 2026 年 9 月 10 日订立本合成合同，约定购买下列演练设备。", y);
y = table(contract1.ctx, ["品名", "数量", "单价（元）", "金额（元）"], [
  ["演练设备 A", "20 台", "5,000.00", "100,000.00"],
  ["演练配件 B", "10 件", "2,000.00", "20,000.00"],
  ["合计", "30 台 / 件", "", "120,000.00"],
], y, [352, 200, 250, 250]);
y = block(contract1.ctx, "三、交付与付款", "出卖人应于 2026 年 9 月 20 日前交付全部货物。买受人分期付款，全部价款于 2026 年 10 月 10 日前结清。", y);
block(contract1.ctx, "四、用途说明", "此页为人为编写的扫描件样例，用于识别材料 1 的第一页。合同条款没有现实交易或法律效力。", y);

const contract2 = sourcePage("设备买卖合同（合成）", "合同编号：SYNTHETIC-2026-001 · 第二部分", 1, 2, 2);
y = block(contract2.ctx, "五、验收", "双方约定按品名、数量和外观进行交付验收。验收材料以本样例中的签收单、聊天记录和示意图片作编目演练。", 320);
y = block(contract2.ctx, "六、违约与争议", "一方未按本合成合同履行义务时，双方可在演练中分别提出主张。本材料不提供实际违约金算法，也不是法律意见。", y);
y = block(contract2.ctx, "七、签署信息", "签署日期：2026 年 9 月 10 日\n签署地点：合成演练区（不存在）", y);
for (const [x, label] of [[94, "甲方盖章处（虚构）"], [650, "乙方盖章处（虚构）"]]) {
  contract2.ctx.strokeStyle = "#b4c6c1";
  contract2.ctx.strokeRect(x, y + 14, 496, 238);
  text(contract2.ctx, label, x + 28, y + 47, 28, green);
  text(contract2.ctx, "合成占位，无真实签章", x + 28, y + 135, 27, muted);
}
block(contract2.ctx, "合成材料识别", "本页是合同第二页。调整证据顺序后，材料 1 的两页应保持相邻，原文件页序不变。", y + 300);
await pdf("01-设备买卖合同（合成）.pdf", [contract1.canvas, contract2.canvas]);

const payments = [
  { date: "2026 年 9 月 12 日", amount: "30,000.00", total: "30,000.00", balance: "90,000.00", number: "SYNTHETIC-PAY-001" },
  { date: "2026 年 9 月 22 日", amount: "30,000.00", total: "60,000.00", balance: "60,000.00", number: "SYNTHETIC-PAY-002" },
  { date: "2026 年 10 月 5 日", amount: "20,000.00", total: "80,000.00", balance: "40,000.00", number: "SYNTHETIC-PAY-003" },
];
const paymentPages = payments.map((payment, index) => {
  const { canvas, ctx } = sourcePage(`付款记录 ${index + 1}（合成）`, `${payment.number} · 非银行凭证`, 2, index + 1, 3);
  let next = block(ctx, "付款信息", `付款日期：${payment.date}\n付款方：合成乙方科技有限公司（虚构）\n收款方：合成甲方贸易有限公司（虚构）`, 320);
  next = table(ctx, ["项目", "金额（人民币元）"], [
    ["本次支付", payment.amount],
    ["截至本次累计支付", payment.total],
    ["合同总价", "120,000.00"],
    ["演练未付余额", payment.balance],
  ], next, [602, 450]);
  next = block(ctx, "关联合同", "SYNTHETIC-2026-001；用途为设备货款。演练账号：SYNTHETIC-ACCOUNT-A。无真实银行、账户或交易。", next);
  block(ctx, "合成材料识别", `这是付款记录的第 ${index + 1} 页，可凭日期、金额和流水编号与其他页面区分。`, next);
  return canvas;
});
await pdf("02-三次付款记录（合成）.pdf", paymentPages);

const receipt = sourcePage("货物签收单（合成）", "送货单号：SYNTHETIC-DELIVERY-001", 3, 1, 1);
y = block(receipt.ctx, "交付信息", "交付日期：2026 年 9 月 20 日\n交付方：合成甲方贸易有限公司（虚构）\n收货方：合成乙方科技有限公司（虚构）", 320);
y = table(receipt.ctx, ["货物", "应交", "实收", "外观记录"], [
  ["演练设备 A", "20 台", "20 台", "包装完整"],
  ["演练配件 B", "10 件", "10 件", "包装完整"],
], y, [352, 200, 200, 300]);
y = block(receipt.ctx, "签收说明", "本合成样例设定货物已交付，未设定质量争议。签收人字段仅为角色占位，不包含真实人员资料。", y);
y = block(receipt.ctx, "角色占位", "送货角色：合成送货员\n收货角色：合成收货员\n签章处：合成占位，无真实签名或印章", y);
block(receipt.ctx, "合成材料识别", "这是材料 3 的唯一一页。图片材料 5 是同批货物的绘制示意，不是真实照片。", y);
await pdf("03-货物签收单（合成）.pdf", [receipt.canvas]);

const chat = createCanvas(900, 1400);
const chatCtx = chat.getContext("2d");
chatCtx.fillStyle = "#edf1f1";
chatCtx.fillRect(0, 0, chat.width, chat.height);
chatCtx.fillStyle = "#f6e8df";
chatCtx.fillRect(0, 0, 900, 72);
text(chatCtx, synthetic, 50, 22, 28, "#884d26", "bold");
text(chatCtx, "合成业务聊天记录", 50, 114, 39, ink, "bold");
text(chatCtx, "绘制的消息样例，不来自任何聊天软件", 50, 175, 25, muted);
function bubble(label, message, y, right = false) {
  const x = right ? 180 : 50;
  text(chatCtx, label, x, y, 24, muted);
  const bodyY = y + 40;
  chatCtx.fillStyle = right ? "#d2e8de" : "#ffffff";
  chatCtx.beginPath();
  chatCtx.roundRect(x, bodyY, 670, 174, 18);
  chatCtx.fill();
  wrap(chatCtx, message, x + 26, bodyY + 25, 618, 27, 40);
}
bubble("合成甲方 · 2026-09-29 10:00", "设备已于 9 月 20 日交付。合同总额 120,000 元，目前收到 60,000 元。", 255);
bubble("合成乙方 · 2026-09-29 10:05", "确认收到设备。余款请再等财务安排。", 525, true);
bubble("合成乙方 · 2026-10-05 15:10", "今天再支付 20,000 元，剩余 40,000 元待结算。", 795, true);
text(chatCtx, "材料 4 · 单张图片", 50, 1190, 27, green);
wrap(chatCtx, "纯合成消息及时间，仅用于编辑证明目的、调整顺序与核对导出页码。", 50, 1240, 800, 25, 39, muted);
await writeFile(path.join(materialDirectory, "04-业务聊天记录（合成）.png"), chat.toBuffer("image/png"));
console.log("04-业务聊天记录（合成）.png: 900 x 1400");

const photo = createCanvas(1600, 1000);
const photoCtx = photo.getContext("2d");
photoCtx.fillStyle = "#edf1ee";
photoCtx.fillRect(0, 0, 1600, 1000);
photoCtx.fillStyle = "#f6e8df";
photoCtx.fillRect(0, 0, 1600, 84);
text(photoCtx, synthetic, 76, 24, 34, "#884d26", "bold");
text(photoCtx, "交付现场示意图（合成）", 76, 127, 48, ink, "bold");
text(photoCtx, "绘制图片，非真实摄影 · 2026 年 9 月 20 日", 76, 202, 30, muted);
photoCtx.fillStyle = "#d5ded8";
photoCtx.fillRect(76, 298, 1448, 449);
photoCtx.fillStyle = "#b8c5bb";
photoCtx.fillRect(76, 695, 1448, 85);
for (const [x, label] of [[180, "设备 A-01"], [640, "设备 A-02"], [1100, "配件 B"]]) {
  photoCtx.fillStyle = "#d7b187";
  photoCtx.fillRect(x, 408, 320, 287);
  photoCtx.fillStyle = "#b88757";
  photoCtx.fillRect(x, 408, 320, 25);
  photoCtx.fillStyle = "#c5996e";
  photoCtx.fillRect(x + 135, 433, 50, 262);
  photoCtx.fillStyle = "#fffdf4";
  photoCtx.fillRect(x + 26, 478, 268, 126);
  text(photoCtx, label, x + 46, 501, 33, ink, "bold");
  text(photoCtx, "纯合成样例", x + 46, 552, 27, muted);
}
text(photoCtx, "材料 5 · 单张横向图片", 76, 825, 31, green);
text(photoCtx, "与签收单对应的绘制示意；不含真实人物、地点或客户资料。", 76, 882, 29, muted);
await writeFile(path.join(materialDirectory, "05-交付现场示意（合成）.png"), photo.toBuffer("image/png"));
console.log("05-交付现场示意（合成）.png: 1600 x 1000");

const saveJson = (relative, value) => writeFile(path.join(output, relative), JSON.stringify(value, null, 2) + "\n");
await saveJson(".legalwork/legal-context.json", {
  version: 1, forum: "cn-mainland", governingLaw: ["cn-mainland"], comparative: [], asOf: "2026-12-06", history: [],
});
await saveJson(".legalwork/lexorder/matter-facts.json", {
  version: 1,
  parties: [
    { type: "organization", role: "plaintiff", organizationName: "合成甲方贸易有限公司（虚构）" },
    { type: "organization", role: "defendant", organizationName: "合成乙方科技有限公司（虚构）" },
  ],
  caseNumber: "（2026）合成民初0001号（演练编号）",
  court: "合成演练法院（不存在）", cause: "买卖合同纠纷（合成演练）", instance: "一审（演练）", judge: "合成审判角色", lawyer: "试用律师（角色占位）",
});
await saveJson(".legalwork/lexorder/evidence-list.json", {
  version: 1, revision: 1, updatedAt: issuedAt, pageNumberPosition: "center",
  items: [
    { id: "trial-contract", path: "材料/01-设备买卖合同（合成）.pdf", name: "设备买卖合同（合成）", source: "双方合同留存件（合成）", purpose: "证明双方订立买卖合同，约定标的、总价及付款时间。", isOriginal: false, group: "合同与履行" },
    { id: "trial-payments", path: "材料/02-三次付款记录（合成）.pdf", name: "三次付款记录（合成）", source: "付款记录演练件（合成）", purpose: "证明已分三次支付共 80,000 元，尚余 40,000 元。", isOriginal: false, group: "合同与履行" },
    { id: "trial-receipt", path: "材料/03-货物签收单（合成）.pdf", name: "货物签收单（合成）", source: "交付签收演练件（合成）", purpose: "证明约定设备和配件于 2026 年 9 月 20 日交付。", isOriginal: false, group: "合同与履行" },
    { id: "trial-chat", path: "材料/04-业务聊天记录（合成）.png", name: "业务聊天记录（合成）", source: "人为绘制的聊天记录图片（合成）", purpose: "证明买受人认可收货，并在演练中承认尚欠 40,000 元。", isOriginal: false, group: "履行补充材料" },
    { id: "trial-photo", path: "材料/05-交付现场示意（合成）.png", name: "交付现场示意（合成）", source: "人为绘制的交付现场图片（合成）", purpose: "辅助说明交付货物的包装外观及现场示意。", isOriginal: false, group: "履行补充材料" },
  ],
});
await writeTrialSampleDocs(output);
