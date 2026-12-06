import type { BillingBasis, BillingGuidance } from "./schema.js";

export type { BillingGuidance } from "./schema.js";
type BillingLegalBasis = BillingBasis;
type BillingGuidanceRestriction = BillingGuidance["restrictions"][number];
type BillingProvinceGuidance = BillingGuidance["province"];

const FEE_OPINION = "《关于进一步规范律师服务收费的意见》（司发通〔2021〕87号）";
const FEE_OPINION_URL = "https://www.moj.gov.cn/pub/sfbgwapp/zwgk/tzggApp/202203/t20220324_451433.html";
const FEE_OPINION_MIRROR = "https://www.huining.gov.cn/xxgk/bmxxgk/sfj/fdzdgknr/ggflfw/art/2023/art_5cf50fe642b742a0a9c44dc2cca25826.html";
const FEE_MEASURES_URL = "https://zfxxgk.ndrc.gov.cn/web/iteminfo.jsp?id=19959";
const DIGITAL_INVOICE_URL = "https://shanxi.chinatax.gov.cn/zdgk/detail/sx-11400-545-1801545";

function opinionBasis(article: string): BillingLegalBasis {
  return { law: FEE_OPINION, article, url: FEE_OPINION_URL };
}

function provinceGuidance(code: string): BillingProvinceGuidance {
  switch (code) {
    case "CN-34":
      return {
        code,
        name: "安徽省",
        title: "安徽省律师事务所律师服务费标准制定指引（官方解读）",
        url: "https://www.xuanzhou.gov.cn/InLive/show/1651.html",
        status: "draft",
        basis: [opinionBasis("第三部分第（四）、（六）项；第六部分第（十五）项")],
        notes: [
          "宣州区司法局2025年8月6日在线访谈09:47确认省律协2023年10月30日印发指引；09:51后列出全国同样的风险代理限制和分段比例。",
          "截至2026年12月6日，本次仍未取得省律协指引的可访问官方全文，地方具体条号及完整版本待核；不把非官方转载视为已核原文。",
          "并排数字采用全国风险代理参考限额，不是安徽统一收费价目。普通收费按律所备案标准及具体约定核对。",
        ],
      };
    case "CN-33":
      return {
        code,
        name: "浙江省",
        title: "浙江省律师事务所律师服务费标准制定指引（试行）",
        url: "https://www.zjbar.com/info/8c7a4be80a6c41ceac279946284cafd8",
        status: "draft",
        basis: [
          {
            law: "《浙江省律师事务所律师服务费标准制定指引（试行）》",
            article: "第十二、十三条；第十八条第（二）项；第二十九条",
            url: "https://www.zjbar.com/info/8c7a4be80a6c41ceac279946284cafd8",
          },
          opinionBasis("第三部分第（四）、（六）项；第六部分第（十五）项"),
        ],
        notes: [
          "2023年3月16日经理事会通过，第二十九条规定自通过之日起试行；官网页面发布日期为2023年9月14日。",
          "第十二条将先收基础费用计入风险代理费用总和；第十八条第（二）项列出与全国意见相同的分段限额。",
          "第十九条涉及婚姻家庭财产部分的表述与全国禁止范围存在解释问题，留给所在地律师核对；本模块不据此自动认定可采用风险代理。",
          "这里只展示指引来源及全国分段参考，不生成浙江统一收费价目。",
        ],
      };
    case "CN-44":
      return {
        code,
        name: "广东省",
        title: "广东省律师事务所律师服务费标准制定指引（试行）",
        url: "https://static-www.szlawyers.com/file/upload/20250526/file/20250526103614_ec25be18dc3c460cb048ce85a74ae450.pdf",
        status: "draft",
        basis: [
          {
            law: "《广东省律师事务所律师服务费标准制定指引（试行）》",
            article: "第十七条第（二）项、第十八条、第十九条、第二十九条（后续效力待核）",
            url: "https://static-www.szlawyers.com/file/upload/20250526/file/20250526103614_ec25be18dc3c460cb048ce85a74ae450.pdf",
          },
          opinionBasis("第三部分第（四）、（六）项；第六部分第（十五）项"),
        ],
        notes: [
          "粤律协〔2023〕111号于2023年8月22日印发；2026年12月6日已读取深圳律协官方扫描附件。第十七条第（二）项列明风险代理禁用范围、最终实现债权或减免债务基数及18%、15%、12%、9%、6%的分段上限。",
          "第二十九条规定自省律协理事会通过之日起试行三年。本次未检索到延长试行期或后续替代文本的官方依据，截至2026年12月6日继续效力存疑，不能直接当作现行地方规则。",
          "深圳市律师协会2026年4月23日年度备案通知附上述文件，但本次未从该通知取得延长试行期或后续替代决定，不能单独证明三年试行期后继续有效。通知：https://www.szlawyers.com/info/44f77c5cae084ef39a4def30c0b115e0 。",
          "并排数字继续采用全国风险代理参考限额；不把旧政府指导价、试行期存疑文本或律所报价作为广东现行统一标准。",
        ],
      };
    case "CN-31":
      return {
        code,
        name: "上海市",
        title: "上海市司法局关于律师服务收费的答复",
        url: "https://hd.sfj.sh.gov.cn/sfj-interaction-front/biz/message/content/3bdb4ca0071e5a24ad5a66715552614294646a4a7b517e6aa6e93315fe32b7c19ec42c637aee531ed0489530b83c494f",
        status: "draft",
        basis: [opinionBasis("第三部分第（四）、（六）项；第六部分第（十五）项")],
        notes: [
          "上海市司法局2024年5月6日答复：律师服务收费按司发通〔2021〕87号相关规定执行。",
          "此链接为官方执行口径答复，不是新的地方收费价目表；并排数字采用全国风险代理参考限额。",
        ],
      };
    default:
      return {
        code,
        name: "所在地",
        title: "所在地指引待补",
        url: FEE_OPINION_URL,
        status: "draft",
        basis: [opinionBasis("第三部分第（六）项；第六部分第（十五）项")],
        notes: [
          "本模块尚未核验该地收费指引；仅显示全国风险代理参考限额，不推断地方收费标准。",
          "请结合律所所在地、服务所在地适用文件及本所备案标准核对具体约定。",
        ],
      };
  }
}

/** Draft reference data only: never changes an agreed fee or blocks recording. */
export function billingGuidance(provinceCode = "CN-34"): BillingGuidance {
  const code = provinceCode.trim().toUpperCase() || "CN-34";
  const prohibited = [
    "刑事诉讼案件",
    "行政诉讼案件",
    "国家赔偿案件",
    "群体性诉讼案件",
    "婚姻继承案件",
    "请求给予社会保险待遇或者最低生活保障待遇的案件",
    "请求给付赡养费、抚养费或者扶养费的案件",
    "请求给付抚恤金、救济金或者工伤赔偿的案件",
    "请求支付劳动报酬的案件",
  ];
  return {
    status: "draft",
    checkedOn: "2026-12-06",
    national: {
      id: "cn-contingency-fee-2021-87",
      title: "全国风险代理最高收费参考（累计分段）",
      law: FEE_OPINION,
      article: "第三部分第（六）项；第六部分第（十六）项",
      url: FEE_OPINION_URL,
      tiers: [
        { upTo: "1000000.00", rateBps: 1800 },
        { upTo: "5000000.00", rateBps: 1500 },
        { upTo: "10000000.00", rateBps: 1200 },
        { upTo: "50000000.00", rateBps: 900 },
        { upTo: null, rateBps: 600 },
      ],
      notes: [
        "各档比例只用于该区间部分，按累计分段计算；基数是当事人最终实现的债权或者减免的债务金额。",
        "合同约定以判决金额计算时，合同应收与法律参考基数分开显示；判决金额不自动视为已实现债权。",
        "参考对象为风险代理各环节服务费合计，包含基础费；代委托人支付费用、异地办案差旅费按规定另列。",
        "第（十六）项明确旧规范性文件与本意见抵触的以本意见为准，2006年办法第十三条30%不作为当前默认上限。",
        "2021年12月28日印发，司法部2022年3月24日发布；正文未另列统一施行日，不自动判断历史合同适用。",
        "第（十五）项规定省级律协制定指引及示范文本，但不得直接制定律师服务费标准。",
        `司法部原发布页本次直接读取未成功；完整条文已通过会宁县司法局官方转载核验：${FEE_OPINION_MIRROR}`,
        "本数据为草稿参考，只展示数字和出处，不替换合同金额，不作合法性结论或保存门槛。",
      ],
    },
    province: provinceGuidance(code),
    restrictions: [
      ...prohibited.map((label): BillingGuidanceRestriction => ({
        status: "draft",
        label,
        basis: [opinionBasis("第三部分第（四）项")],
        notes: ["原文禁止实行或者变相实行风险代理；本模块仅显示提示，具体案由及适用由律师核对。"],
      })),
      {
        status: "draft",
        label: "不得以风险代理条款限制委托人的诉讼权利",
        basis: [opinionBasis("第三部分第（五）项")],
        notes: ["不得排除或限制上诉、撤诉、调解、和解等权利，或设置惩罚性赔偿等不合理条件。"],
      },
      {
        status: "draft",
        label: "风险代理书面约定与告知",
        basis: [opinionBasis("第三部分第（七）项")],
        notes: ["应签订专门书面风险代理合同，醒目告知含义、禁止范围和最高收费限制，并提示目标、风险与责任。"],
      },
      {
        status: "draft",
        label: "收费变更及费用归属",
        basis: [
          {
            law: "《律师服务收费管理办法》（发改价格〔2006〕611号）",
            article: "第十六、十七、十八、十九、二十、二十一、二十二条",
            url: FEE_MEASURES_URL,
          },
          opinionBasis("第四部分第（八）、（九）项"),
        ],
        notes: ["收费合同载明标准与结算方式；不得单方变更收费；异地办案差旅概算经双方协商一致并签字确认，确需变更时事先取得委托人书面同意；服务费与代付款、差旅费分别列明，律所统一收取并提供合法票据。"],
      },
    ],
    fapiaoBasis: [
      {
        status: "draft",
        law: "《国家税务总局关于推广应用全面数字化电子发票的公告》（国家税务总局公告2024年第11号）",
        article: "第三、四、八、十二项",
        url: DIGITAL_INVOICE_URL,
        notes: [
          "2024年12月1日起施行。票面含发票名称、号码、日期、购销双方信息、项目名称、规格型号、单位、数量、单价、金额、税率或征收率、税额、合计、价税合计、备注和开票人。",
          "数电发票号码为20位；号码保存为字符串，不强制填传统发票代码。",
          "蓝字数电发票发生开票有误、服务中止等按规定开红字票；红冲可能为部分或全部，应保留原票关系及实际红字金额。",
          "这里仅登记已发生的开票事实和对账，不调用税务接口，不证明发票查验、用途确认或税务红冲已完成。",
        ],
      },
      {
        status: "draft",
        law: "《国家税务总局关于增值税发票开具有关问题的公告》（国家税务总局公告2017年第16号）",
        article: "第一、二项",
        url: "https://www.beijing.gov.cn/zhengce/zhengcefagui/201905/t20190522_60270.html",
        notes: [
          "自2017年7月1日起，企业索取增值税普通发票应提供纳税人识别号或统一社会信用代码；开票内容按实际交易填写。",
          "非企业单位、个人或国外客户不一律要求企业税号，参见天津税务2025年2月10日答复：https://tianjin.chinatax.gov.cn/11200000000/0300/030005/20250210135848312.shtml 。",
          "税率或征收率由开票事实及适用税收政策确定，本模块不据法律服务项目名称推定税率。",
        ],
      },
      {
        status: "draft",
        law: "《国家税务总局关于推广应用全面数字化电子发票的公告》（国家税务总局公告2024年第11号）",
        article: "第八项；上海市税务局《合规开票的热点问答》第5问",
        url: "https://shanghai.chinatax.gov.cn/tax/zcfw/rdwd/202607/t481045.html",
        notes: [
          "已开电子发票不支持税务作废，符合条件时以红字发票冲减。",
          "本地作废登记不等于税务作废；未开申请撤销、纸质票作废事实与电子票红冲应分别理解。",
        ],
      },
    ],
  };
}

