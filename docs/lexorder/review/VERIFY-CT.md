# LW-VERIFY-CT 文书、仲裁、收费及审阅库核对报告

- 核对日期：2026-12-06。
- 法律数据状态：`draft`；本报告亦为草稿核验记录。
- 仓库与任务：`zaenzhang/Lexorder-lw`，`main`，`docs/lexorder/dispatch/batch5/full-VERIFYCT.md`。
- 核对基线：`af234b4f8eeabb2445509af0aae8d2388a71856d`；提交时以最新 `main` 为父提交，保留并行任务的非重叠改动。
- 结论用语：**正确**表示本轮取得的官方依据与所列引用及必要要素相符；**已改**表示已修正数据、来源或格式；**存疑**表示已检索核对，但尚缺现行全文、续期依据或逐栏样表证据。可读性失败本身不等于法源失效。

## 1. 覆盖范围和结果

| 对象 | 完整覆盖量 | 结果与落实 |
| --- | --- | --- |
| 文书模板 | 61 份 JSON 及对应 DOCX 的法源和格式要素 | 19 份正确、18 份已改、24 份存疑；存疑的24份也已修正文案与签署要素，疑点仅指2025官方附件逐栏对应关系。本轮实际修改42份模板JSON，重生成并提交34份有正文变更的DOCX。 |
| 仲裁目录 | 15 个条目：14家商事机构＋1项地方劳动仲裁制度说明；17项规则 | 13项规则取得全文及版本证据；武汉、成都、合肥、西安4项保留`currentVersionVerified: false`。名称、官网、适用范围、通过/施行日期及地方入口均逐项核对。 |
| 审阅库 | 6 包、63 栏、151 处引用，按法律名称＋条号去重94条 | 条号与问题主题相符；6包核验履历更新至1.0.1，79处民法典引注更新为本次可读的官方全文来源。 |
| 收费规则 | 全国5档风险代理上限、9组禁用范围、合同/统一收费/差旅要求；安徽、浙江、广东、上海；发票4组来源 | 比例及禁用范围正确；补差旅概算第20条、广东具体条号及三年试行后的效力疑点，均写入现有静态数据。 |

范围内发现的可确定问题已落地，不以“待集成”代替数据修复。`billing/guidance.ts`只修改法律依据、URL及说明文字；业务控制流、费率参数、计算公式、接口、期限规则、共享入口均未修改。所有模板、审阅包、仲裁目录及收费数据保持`draft`。

### 主要修正

1. 行政复议申请补入2026年修订、7月1日起施行的《行政复议法实施条例》，明确身份证号码/统一社会信用代码、送达信息、代表人、申请期间及复议前置等要素；行政起诉状同步前置边界。
2. 撤销仲裁裁决申请补出生日期、国籍、裁决主要内容和生效日期、裁决正本或证明无误副本及外文译本说明；不予执行模板同步裁决内容区。劳动仲裁补办案规则第29条的身份资料及“不收费”第53条依据。
3. 民事上诉状补原审地位及其他原审当事人；允许全部相关当事人均上诉时被上诉人列表为空。授权委托、代表人证明、财产保全和执行异议之诉补充具体格式要素。
4. 28份民事起诉/答辩的JSON说明和DOCX落款统一为自然人签名、单位盖章并由法定代表人或主要负责人签名；保留既有字段键，无需新接口。
5. 收费模板及数据补现行律师法第28条、收费办法第20条；明确2006年办法的旧30%不作为当前统一上限。广东全文已取得，但三年试行后的继续效力缺少官方依据，已写明存疑。

## 2. 通用及民事文书：36份逐项清单

下表列出每份模板的全部`sources`，对重复引用的法律条号不以抽样代替核对。2016年最高法样式用于核对文书要素，其中旧民诉法内部引条不直接作为现行条号；现行依据以民诉法2023年修正本及相应解释为准。

2025年[最高法两状发布通知](https://www.court.gov.cn/fabu/xiangqing/468671.html)及[驻马店中院转载通知PDF](https://zmdzy.hncourt.gov.cn/upload/file/20250710/20250710153540_20511.pdf)可以读取，后者只有4页通知，不含完整样表。最高法完整附件及部分法院分份目录本轮均未取得可读正文。因此买卖、民间借贷、劳动三个既有页码定位，以及另外9个案由的逐栏对应关系保留存疑；不能把通知可读等同于附件逐页核验。24份具体案由模板已将此限制写入`notes`。通用`elements`是本地通用要素草稿，不声称对应一个指定案由的完整官方表格。

| 对象（模板文件前缀） | 结论 | 已核格式、修改或疑点 | 全部引用及官方来源 |
| --- | --- | --- | --- |
| `civil-appeal` 民事上诉状 | **已改** | 第171—174条与解释315—317条相符。补原审地位、必要共同诉讼人的二审分类、原审其他当事人；被上诉人列表改可空，DOCX同步角色标题。 | [中华人民共和国民事诉讼法（2023年修正）：第一百七十一条至第一百七十四条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[最高人民法院关于适用《中华人民共和国民事诉讼法》的解释（2022年修正）：第三百一十五条至第三百一十七条](https://ipc.court.gov.cn/zh-cn/news/view-6228.html)；[民事上诉状（当事人提起上诉用）](https://www.court.gov.cn/susongyangshi/xiangqing/379.html) |
| `civil-complaint-construction` 民事起诉状（建设工程施工合同纠纷） | **存疑** | 工程合同、质量、结算、停工与价款优先受偿条号匹配；建设工程施工合同按不动产确定管辖。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 民法典来源改为本次可读的市场监管总局全文。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十二条至第一百二十四条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事起诉状（公民提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/181.html)；[民事起诉状（法人或者其他组织提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/187.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[法院发布的常用案件两状示范文本目录：建设工程施工合同纠纷两状；本资源为本地重编草稿](https://www.zscourt.gov.cn/article/view/cateid/18405/id/89087.html)；[中华人民共和国民法典：第七百八十八条至第七百九十三条、第七百九十五条、第七百九十九条、第八百零一条、第八百零三条、第八百零七条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html)；[最高人民法院关于适用《中华人民共和国民事诉讼法》的解释（2022年修正）：第二十八条](https://ipc.court.gov.cn/zh-cn/news/view-6228.html)；[人工智能生成合成内容标识办法：第五条](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm) |
| `civil-complaint-credit-card` 民事起诉状（信用卡纠纷） | **存疑** | 格式条款提示、息费调整、交易/盗刷举证及责任分配与银行卡解释1—7条相符。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 民法典来源改为本次可读的市场监管总局全文。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十二条至第一百二十四条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事起诉状（公民提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/181.html)；[民事起诉状（法人或者其他组织提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/187.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[法院发布的常用案件两状示范文本目录：信用卡纠纷两状；本资源为本地重编草稿](https://www.zscourt.gov.cn/article/view/cateid/18405/id/89087.html)；[最高人民法院关于审理银行卡民事纠纷案件若干问题的规定：第一条至第七条](https://www.court.gov.cn/zixun/xiangqing/304771.html)；[中华人民共和国民法典：第四百九十六条、第五百零九条、第五百七十七条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html)；[人工智能生成合成内容标识办法：第五条](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm) |
| `civil-complaint-divorce` 民事起诉状（离婚纠纷） | **存疑** | 离婚请求、子女、财产债务与补偿救济条号匹配；特别起诉限制、一般/例外地域管辖和本人出庭提示相符。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 民法典来源改为本次可读的市场监管总局全文。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十二条至第一百二十四条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事起诉状（公民提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/181.html)；[民事起诉状（法人或者其他组织提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/187.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[法院发布的常用案件两状示范文本目录：离婚纠纷两状；本资源为本地重编草稿](https://www.zscourt.gov.cn/article/view/cateid/18405/id/89087.html)；[中华人民共和国民法典：第一千零七十九条至第一千零八十二条、第一千零八十四条至第一千零九十二条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html)；[中华人民共和国民事诉讼法（2023年修正）：第二十二条、第二十三条、第六十五条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[人工智能生成合成内容标识办法：第五条](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm) |
| `civil-complaint-elements` 民事起诉状（通用要素式） | **已改** | 一般身份、请求/逐项答辩、事实理由、证据来源、证人、受文法院、落款及附件齐备。补第60条及法定代理说明；签署字段和DOCX落款同步单位公章与代表人签名。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十二条至第一百二十四条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事起诉状（公民提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/181.html)；[民事起诉状（法人或者其他组织提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/187.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html) |
| `civil-complaint-finance-lease` 民事起诉状（融资租赁合同纠纷） | **存疑** | 真实租赁物、权属交付、租金、催告解除、收回与损失条号匹配，保留避免重复受偿提示。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 民法典来源改为本次可读的市场监管总局全文。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十二条至第一百二十四条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事起诉状（公民提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/181.html)；[民事起诉状（法人或者其他组织提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/187.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[法院发布的常用案件两状示范文本目录：融资租赁合同纠纷两状；本资源为本地重编草稿](https://www.zscourt.gov.cn/article/view/cateid/18405/id/89087.html)；[中华人民共和国民法典：第七百三十五条至第七百四十二条、第七百四十五条、第七百四十六条、第七百五十一条、第七百五十二条、第七百五十五条至第七百五十八条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html)；[人工智能生成合成内容标识办法：第五条](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm) |
| `civil-complaint-financial-loan` 民事起诉状（金融借款合同纠纷） | **存疑** | 借款用途、支付、利息、到期、保证方式/范围/期间条号匹配，未固定LPR或把借款与担保责任混同。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 民法典来源改为本次可读的市场监管总局全文。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十二条至第一百二十四条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事起诉状（公民提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/181.html)；[民事起诉状（法人或者其他组织提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/187.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[法院发布的常用案件两状示范文本目录：金融借款合同纠纷两状；本资源为本地重编草稿](https://www.zscourt.gov.cn/article/view/cateid/18405/id/89087.html)；[中华人民共和国民法典：第六百六十七条至第六百七十六条、第六百八十条、第六百八十一条、第六百八十五条至第六百九十四条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html)；[人工智能生成合成内容标识办法：第五条](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm) |
| `civil-complaint-house-lease` 民事起诉状（房屋租赁合同纠纷） | **存疑** | 租赁期限/用途、交付维修、转租、租金、解除与返还条号匹配；房屋租赁适用不动产管辖。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 民法典来源改为本次可读的市场监管总局全文。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十二条至第一百二十四条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事起诉状（公民提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/181.html)；[民事起诉状（法人或者其他组织提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/187.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[法院发布的常用案件两状示范文本目录：房屋租赁合同纠纷两状；本资源为本地重编草稿](https://www.zscourt.gov.cn/article/view/cateid/18405/id/89087.html)；[中华人民共和国民法典：第五百六十三条、第五百七十七条、第七百零三条至第七百零八条、第七百一十二条至第七百一十六条、第七百二十一条至第七百二十四条、第七百三十三条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html)；[最高人民法院关于适用《中华人民共和国民事诉讼法》的解释（2022年修正）：第二十八条](https://ipc.court.gov.cn/zh-cn/news/view-6228.html)；[人工智能生成合成内容标识办法：第五条](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm) |
| `civil-complaint-house-sale` 民事起诉状（房屋买卖合同纠纷） | **存疑** | 合同效力与物权登记、交付、价款及违约分别处理，209/214/215条未混为未登记合同即无效。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 民法典来源改为本次可读的市场监管总局全文。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十二条至第一百二十四条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事起诉状（公民提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/181.html)；[民事起诉状（法人或者其他组织提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/187.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[法院发布的常用案件两状示范文本目录：房屋买卖合同纠纷两状；本资源为本地重编草稿](https://www.zscourt.gov.cn/article/view/cateid/18405/id/89087.html)；[中华人民共和国民法典：第二百零九条、第二百一十四条、第二百一十五条、第五百零九条、第五百六十三条、第五百七十七条、第五百九十五条、第五百九十八条、第六百零一条、第六百二十六条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html)；[人工智能生成合成内容标识办法：第五条](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm) |
| `civil-complaint-labor` 民事起诉状（劳动争议） | **存疑** | 仲裁前置、终局/非终局裁决、劳动者15日起诉与单位30日申请撤裁的区别正确；既有印刷232—238页/PDF第248页定位待核。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十二条至第一百二十四条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事起诉状（公民提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/181.html)；[民事起诉状（法人或者其他组织提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/187.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[《部分案件起诉状答辩状示范文本》劳动争议纠纷两状：示范文本第232—238页](https://www.court.gov.cn/upload/file/2025/06/22/17/43/202506221742_01.pdf#page=248)；[中华人民共和国劳动争议调解仲裁法：第五条、第四十七条至第五十条](https://www.beijing.gov.cn/zhengce/zhengcefagui/qtwj/201912/t20191219_1307906.html) |
| `civil-complaint-loan` 民事起诉状（民间借贷纠纷） | **存疑** | 实际本金交付、借期/逾期利息、还款和担保匹配；民间借贷解释2、24—29条现行，既有印刷118—127页/PDF第134页定位待核。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十二条至第一百二十四条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事起诉状（公民提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/181.html)；[民事起诉状（法人或者其他组织提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/187.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[《部分案件起诉状答辩状示范文本》民间借贷纠纷两状：示范文本第118—127页](https://www.court.gov.cn/upload/file/2025/06/22/17/43/202506221742_01.pdf#page=134)；[最高人民法院关于审理民间借贷案件适用法律若干问题的规定（2020年第二次修正）：第二条、第二十四条至第二十九条](https://cicc.court.gov.cn/html/1/380/385/12844.html) |
| `civil-complaint-property-services` 民事起诉状（物业服务合同纠纷） | **存疑** | 物业服务合同、收费义务、解聘和退出移交条号匹配，未以停水停电代替合法催收。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 民法典来源改为本次可读的市场监管总局全文。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十二条至第一百二十四条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事起诉状（公民提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/181.html)；[民事起诉状（法人或者其他组织提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/187.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[法院发布的常用案件两状示范文本目录：物业服务合同纠纷两状；本资源为本地重编草稿](https://www.zscourt.gov.cn/article/view/cateid/18405/id/89087.html)；[中华人民共和国民法典：第五百七十七条、第九百三十七条至第九百四十四条、第九百四十六条至第九百五十条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html)；[人工智能生成合成内容标识办法：第五条](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm) |
| `civil-complaint-sale` 民事起诉状（买卖合同纠纷） | **存疑** | 买卖成立、价款、交付验收、付款欠付、违约与担保的法条匹配；既有印刷55—65页/PDF第71页定位待核。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十二条至第一百二十四条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事起诉状（公民提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/181.html)；[民事起诉状（法人或者其他组织提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/187.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[《部分案件起诉状答辩状示范文本》买卖合同纠纷两状：示范文本第55—65页](https://www.court.gov.cn/upload/file/2025/06/22/17/43/202506221742_01.pdf#page=71)；[中华人民共和国民法典：第五百零九条、第五百七十七条、第五百九十五条、第六百二十六条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html) |
| `civil-complaint-traffic-accident` 民事起诉状（机动车交通事故责任纠纷） | **存疑** | 侵权过错、损害、保险和机动车责任主体条号匹配，不自动认定伤残或责任比例。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 民法典来源改为本次可读的市场监管总局全文。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十二条至第一百二十四条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事起诉状（公民提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/181.html)；[民事起诉状（法人或者其他组织提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/187.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[法院发布的常用案件两状示范文本目录：机动车交通事故责任纠纷两状；本资源为本地重编草稿](https://www.zscourt.gov.cn/article/view/cateid/18405/id/89087.html)；[中华人民共和国民法典：第一千一百六十五条、第一千一百七十三条、第一千一百七十九条、第一千一百八十三条、第一千二百零八条至第一千二百一十三条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html)；[人工智能生成合成内容标识办法：第五条](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm) |
| `civil-complaint` 民事起诉状 | **已改** | 一般身份、请求/逐项答辩、事实理由、证据来源、证人、受文法院、落款及附件齐备。补第60条及法定代理说明；签署字段和DOCX落款同步单位公章与代表人签名。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十二条至第一百二十四条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事起诉状（公民提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/181.html)；[民事起诉状（法人或者其他组织提起民事诉讼用）](https://www.court.gov.cn/susongyangshi/xiangqing/187.html) |
| `civil-defense-construction` 民事答辩状（建设工程施工合同纠纷） | **存疑** | 工程合同、质量、结算、停工与价款优先受偿条号匹配；建设工程施工合同按不动产确定管辖。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 民法典来源改为本次可读的市场监管总局全文。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十八条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事答辩状（公民对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/216.html)；[民事答辩状（法人或者其他组织对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/224.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[法院发布的常用案件两状示范文本目录：建设工程施工合同纠纷两状；本资源为本地重编草稿](https://www.zscourt.gov.cn/article/view/cateid/18405/id/89087.html)；[中华人民共和国民法典：第七百八十八条至第七百九十三条、第七百九十五条、第七百九十九条、第八百零一条、第八百零三条、第八百零七条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html)；[最高人民法院关于适用《中华人民共和国民事诉讼法》的解释（2022年修正）：第二十八条](https://ipc.court.gov.cn/zh-cn/news/view-6228.html)；[人工智能生成合成内容标识办法：第五条](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm) |
| `civil-defense-credit-card` 民事答辩状（信用卡纠纷） | **存疑** | 格式条款提示、息费调整、交易/盗刷举证及责任分配与银行卡解释1—7条相符。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 民法典来源改为本次可读的市场监管总局全文。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十八条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事答辩状（公民对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/216.html)；[民事答辩状（法人或者其他组织对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/224.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[法院发布的常用案件两状示范文本目录：信用卡纠纷两状；本资源为本地重编草稿](https://www.zscourt.gov.cn/article/view/cateid/18405/id/89087.html)；[最高人民法院关于审理银行卡民事纠纷案件若干问题的规定：第一条至第七条](https://www.court.gov.cn/zixun/xiangqing/304771.html)；[中华人民共和国民法典：第四百九十六条、第五百零九条、第五百七十七条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html)；[人工智能生成合成内容标识办法：第五条](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm) |
| `civil-defense-divorce` 民事答辩状（离婚纠纷） | **存疑** | 离婚请求、子女、财产债务与补偿救济条号匹配；特别起诉限制、一般/例外地域管辖和本人出庭提示相符。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 民法典来源改为本次可读的市场监管总局全文。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十八条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事答辩状（公民对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/216.html)；[民事答辩状（法人或者其他组织对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/224.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[法院发布的常用案件两状示范文本目录：离婚纠纷两状；本资源为本地重编草稿](https://www.zscourt.gov.cn/article/view/cateid/18405/id/89087.html)；[中华人民共和国民法典：第一千零七十九条至第一千零八十二条、第一千零八十四条至第一千零九十二条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html)；[中华人民共和国民事诉讼法（2023年修正）：第二十二条、第二十三条、第六十五条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[人工智能生成合成内容标识办法：第五条](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm) |
| `civil-defense-elements` 民事答辩状（通用要素式） | **已改** | 一般身份、请求/逐项答辩、事实理由、证据来源、证人、受文法院、落款及附件齐备。补第60条及法定代理说明；签署字段和DOCX落款同步单位公章与代表人签名。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十八条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事答辩状（公民对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/216.html)；[民事答辩状（法人或者其他组织对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/224.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html) |
| `civil-defense-finance-lease` 民事答辩状（融资租赁合同纠纷） | **存疑** | 真实租赁物、权属交付、租金、催告解除、收回与损失条号匹配，保留避免重复受偿提示。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 民法典来源改为本次可读的市场监管总局全文。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十八条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事答辩状（公民对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/216.html)；[民事答辩状（法人或者其他组织对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/224.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[法院发布的常用案件两状示范文本目录：融资租赁合同纠纷两状；本资源为本地重编草稿](https://www.zscourt.gov.cn/article/view/cateid/18405/id/89087.html)；[中华人民共和国民法典：第七百三十五条至第七百四十二条、第七百四十五条、第七百四十六条、第七百五十一条、第七百五十二条、第七百五十五条至第七百五十八条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html)；[人工智能生成合成内容标识办法：第五条](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm) |
| `civil-defense-financial-loan` 民事答辩状（金融借款合同纠纷） | **存疑** | 借款用途、支付、利息、到期、保证方式/范围/期间条号匹配，未固定LPR或把借款与担保责任混同。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 民法典来源改为本次可读的市场监管总局全文。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十八条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事答辩状（公民对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/216.html)；[民事答辩状（法人或者其他组织对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/224.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[法院发布的常用案件两状示范文本目录：金融借款合同纠纷两状；本资源为本地重编草稿](https://www.zscourt.gov.cn/article/view/cateid/18405/id/89087.html)；[中华人民共和国民法典：第六百六十七条至第六百七十六条、第六百八十条、第六百八十一条、第六百八十五条至第六百九十四条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html)；[人工智能生成合成内容标识办法：第五条](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm) |
| `civil-defense-house-lease` 民事答辩状（房屋租赁合同纠纷） | **存疑** | 租赁期限/用途、交付维修、转租、租金、解除与返还条号匹配；房屋租赁适用不动产管辖。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 民法典来源改为本次可读的市场监管总局全文。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十八条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事答辩状（公民对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/216.html)；[民事答辩状（法人或者其他组织对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/224.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[法院发布的常用案件两状示范文本目录：房屋租赁合同纠纷两状；本资源为本地重编草稿](https://www.zscourt.gov.cn/article/view/cateid/18405/id/89087.html)；[中华人民共和国民法典：第五百六十三条、第五百七十七条、第七百零三条至第七百零八条、第七百一十二条至第七百一十六条、第七百二十一条至第七百二十四条、第七百三十三条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html)；[最高人民法院关于适用《中华人民共和国民事诉讼法》的解释（2022年修正）：第二十八条](https://ipc.court.gov.cn/zh-cn/news/view-6228.html)；[人工智能生成合成内容标识办法：第五条](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm) |
| `civil-defense-house-sale` 民事答辩状（房屋买卖合同纠纷） | **存疑** | 合同效力与物权登记、交付、价款及违约分别处理，209/214/215条未混为未登记合同即无效。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 民法典来源改为本次可读的市场监管总局全文。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十八条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事答辩状（公民对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/216.html)；[民事答辩状（法人或者其他组织对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/224.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[法院发布的常用案件两状示范文本目录：房屋买卖合同纠纷两状；本资源为本地重编草稿](https://www.zscourt.gov.cn/article/view/cateid/18405/id/89087.html)；[中华人民共和国民法典：第二百零九条、第二百一十四条、第二百一十五条、第五百零九条、第五百六十三条、第五百七十七条、第五百九十五条、第五百九十八条、第六百零一条、第六百二十六条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html)；[人工智能生成合成内容标识办法：第五条](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm) |
| `civil-defense-labor` 民事答辩状（劳动争议） | **存疑** | 仲裁前置、终局/非终局裁决、劳动者15日起诉与单位30日申请撤裁的区别正确；既有印刷232—238页/PDF第248页定位待核。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十八条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事答辩状（公民对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/216.html)；[民事答辩状（法人或者其他组织对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/224.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[《部分案件起诉状答辩状示范文本》劳动争议纠纷两状：示范文本第232—238页](https://www.court.gov.cn/upload/file/2025/06/22/17/43/202506221742_01.pdf#page=248)；[中华人民共和国劳动争议调解仲裁法：第五条、第四十七条至第五十条](https://www.beijing.gov.cn/zhengce/zhengcefagui/qtwj/201912/t20191219_1307906.html) |
| `civil-defense-loan` 民事答辩状（民间借贷纠纷） | **存疑** | 实际本金交付、借期/逾期利息、还款和担保匹配；民间借贷解释2、24—29条现行，既有印刷118—127页/PDF第134页定位待核。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十八条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事答辩状（公民对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/216.html)；[民事答辩状（法人或者其他组织对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/224.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[《部分案件起诉状答辩状示范文本》民间借贷纠纷两状：示范文本第118—127页](https://www.court.gov.cn/upload/file/2025/06/22/17/43/202506221742_01.pdf#page=134)；[最高人民法院关于审理民间借贷案件适用法律若干问题的规定（2020年第二次修正）：第二条、第二十四条至第二十九条](https://cicc.court.gov.cn/html/1/380/385/12844.html) |
| `civil-defense-property-services` 民事答辩状（物业服务合同纠纷） | **存疑** | 物业服务合同、收费义务、解聘和退出移交条号匹配，未以停水停电代替合法催收。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 民法典来源改为本次可读的市场监管总局全文。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十八条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事答辩状（公民对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/216.html)；[民事答辩状（法人或者其他组织对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/224.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[法院发布的常用案件两状示范文本目录：物业服务合同纠纷两状；本资源为本地重编草稿](https://www.zscourt.gov.cn/article/view/cateid/18405/id/89087.html)；[中华人民共和国民法典：第五百七十七条、第九百三十七条至第九百四十四条、第九百四十六条至第九百五十条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html)；[人工智能生成合成内容标识办法：第五条](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm) |
| `civil-defense-sale` 民事答辩状（买卖合同纠纷） | **存疑** | 买卖成立、价款、交付验收、付款欠付、违约与担保的法条匹配；既有印刷55—65页/PDF第71页定位待核。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十八条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事答辩状（公民对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/216.html)；[民事答辩状（法人或者其他组织对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/224.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[《部分案件起诉状答辩状示范文本》买卖合同纠纷两状：示范文本第55—65页](https://www.court.gov.cn/upload/file/2025/06/22/17/43/202506221742_01.pdf#page=71)；[中华人民共和国民法典：第五百零九条、第五百七十七条、第五百九十五条、第六百二十六条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html) |
| `civil-defense-traffic-accident` 民事答辩状（机动车交通事故责任纠纷） | **存疑** | 侵权过错、损害、保险和机动车责任主体条号匹配，不自动认定伤残或责任比例。 已补法定代理与签署要求，DOCX同步落款；2025完整附件逐栏对应仍待核，已写notes。 民法典来源改为本次可读的市场监管总局全文。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十八条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事答辩状（公民对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/216.html)；[民事答辩状（法人或者其他组织对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/224.html)；[最高人民法院、司法部、中华全国律师协会关于印发部分案件起诉状答辩状示范文本的通知：法〔2025〕82号](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[法院发布的常用案件两状示范文本目录：机动车交通事故责任纠纷两状；本资源为本地重编草稿](https://www.zscourt.gov.cn/article/view/cateid/18405/id/89087.html)；[中华人民共和国民法典：第一千一百六十五条、第一千一百七十三条、第一千一百七十九条、第一千一百八十三条、第一千二百零八条至第一千二百一十三条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html)；[人工智能生成合成内容标识办法：第五条](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm) |
| `civil-defense` 民事答辩状 | **已改** | 一般身份、请求/逐项答辩、事实理由、证据来源、证人、受文法院、落款及附件齐备。补第60条及法定代理说明；签署字段和DOCX落款同步单位公章与代表人签名。 | [中华人民共和国民事诉讼法（2023年修正）：第六十条、第一百二十八条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[民事答辩状（公民对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/216.html)；[民事答辩状（法人或者其他组织对民事起诉提出答辩用）](https://www.court.gov.cn/susongyangshi/xiangqing/224.html) |
| `evidence-catalog` 证据目录 | **正确** | 证据编号、名称、来源、内容、证明对象、页码、提交人及日期齐备；证据规定19条要求逐一编号、简要说明与按对方人数提交副本。 | [中华人民共和国民事诉讼法（2023年修正）：第六十七条至第六十九条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[最高人民法院关于民事诉讼证据的若干规定（2019年修正）：第十九条](https://www.court.gov.cn/fabu/xiangqing/212721.html) |
| `lawyers-letter` 律师函 | **正确** | 受托主体、收件人、函告事项、核实事实依据、具体履行要求、回复渠道、签署与附件齐备；为通用非诉函件，不虚称最高法强制表格。 | [中华人民共和国律师法（2026年修正）：第二十八条、第三十一条、第三十三条](https://sfj.beijing.gov.cn/sfj/zwgk/2024zcwj/744120751/fl91/744123073/index.html) |
| `legal-opinion` 法律意见书 | **正确** | 委托事项、审阅材料、事实依据、法律分析、结论、使用范围与签署齐备；所列律师法28、31—33条相符。 | [中华人民共和国律师法（2026年修正）：第二十八条、第三十一条至第三十三条](https://sfj.beijing.gov.cn/sfj/zwgk/2024zcwj/744120751/fl91/744123073/index.html) |
| `legal-representative-certificate` 法定代表人身份证明书 | **已改** | 按样式33补联系地址与电话；说明依法无需登记、变更尚未登记及诉讼中提交新证明的边界。DOCX联系行同步。官方样式没有强制性别年龄栏，未臆加。 | [中华人民共和国民事诉讼法（2023年修正）：第五十一条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[最高人民法院关于适用《中华人民共和国民事诉讼法》的解释（2022年修正）：第五十条、第五十一条](https://ipc.court.gov.cn/zh-cn/news/view-6228.html)；[法定代表人身份证明书（法人当事人用）](https://www.court.gov.cn/susongyangshi/xiangqing/33.html) |
| `power-of-attorney` 授权委托书 | **已改** | 补自然人与单位委托人身份、非律师公民代理人的关系与资格材料；一至二人、逐项特别授权和全权代理不当然包含特别权限的说明准确。仅改元数据，DOCX正文不变。 | [中华人民共和国民事诉讼法（2023年修正）：第六十一条、第六十二条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[最高人民法院关于适用《中华人民共和国民事诉讼法》的解释（2022年修正）：第八十八条、第八十九条](https://ipc.court.gov.cn/zh-cn/news/view-6228.html)；[授权委托书（公民委托诉讼代理人用）](https://www.court.gov.cn/susongyangshi/xiangqing/51.html)；[授权委托书（法人或者其他组织委托诉讼代理人用）](https://www.court.gov.cn/susongyangshi/xiangqing/59.html) |
| `property-preservation-application` 财产保全申请书 | **已改** | 补诉前/仲裁前样式113、双方送达地址说明、请求期限和可选委托代理人；核紧急性、担保、30日内起诉/仲裁及财产线索，DOCX新增代理段。 | [中华人民共和国民事诉讼法（2023年修正）：第一百零三条至第一百零八条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[申请书（申请诉讼财产保全用）](https://www.court.gov.cn/susongyangshi/xiangqing/126.html)；[申请书（诉前或者仲裁前申请财产保全用）](https://www.court.gov.cn/susongyangshi/xiangqing/113.html)；[最高人民法院关于人民法院办理财产保全案件若干问题的规定（2020年修正）：第一条、第五条、第十条](https://www.court.gov.cn/fabu/xiangqing/282661.html) |
| `representation-opinion` 代理词 | **正确** | 代理事项、案号案由、法院、委托人地位、争点意见、事实证据、结论请求、律师及律所签署日期齐备；律师法2026年修正本31、33条不退回旧法条号。 | [中华人民共和国民事诉讼法（2023年修正）：第六十一条至第六十四条、第一百四十四条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[中华人民共和国律师法（2026年修正）：第三十一条、第三十三条](https://sfj.beijing.gov.cn/sfj/zwgk/2024zcwj/744120751/fl91/744123073/index.html) |


## 3. 行政、执行及程序文书：18份逐项清单

下面法源编号的法规全称、版本和官方直链见本节末的来源索引；编号仅为减少表格重复。每行列出了该模板全部 `sources` 的法律条号和样式，不抽样、不省略未修改模板。

| 对象（JSON/DOCX 文件前缀） | 结论 | 逐条核对的法律引用 | 格式要素与适用边界 |
| --- | --- | --- | --- |
| `administrative-complaint` 行政起诉状 | **已改** | A1 第 25、26、31、38、44—50、53 条；A2 第 54、64、65、68、146 条；A3 第 2—7、11 条；A4 第 23、29、34 条；新增 A5 第 30、31、77 条；S752。 | 原被告/第三人、代理、具体被诉行为、请求、事实、利害关系与管辖、复议前置、起诉期间、先行履职、规范性文件附带审查、损害、证据来源、证人、法院、落款及副本齐全。保留复议维持共同被告、内容与实施主体知悉等正确分流，补 2026 条例前置边界。 |
| `administrative-defense` 行政答辩状 | 正确 | A1 第 26、31、34—38、67、87 条；A2 第 107、108、135 条；S753。 | 答辩阶段与身份、案号、收件和提交事实、逐项答辩、职权与事实程序、规范依据、程序抗辩、证据形成及补充、签署附件齐全。一审答辩举证 15 日和二审规则分开；复议维持时两机关共同举证与复议机关单独证明复议决定合法性分开。 |
| `administrative-appeal` 行政上诉状 | 正确 | A1 第 29、31、85、87、89 条；A2 第 107、108 条；S754。 | 上诉人/被上诉人/原审其他当事人、原审法院、案号、裁判种类和日期、所诉裁判项、上诉请求理由、送达日、新材料、上级法院和副本齐全。15 日判决/10 日裁定及各方均上诉地位处理正确。 |
| `administrative-reconsideration-application` 行政复议申请书 | **已改** | A4 第 11—17、19—30、42、44、90 条；新增 A5 第 17、20—28、30—33、53、77 条；G2024 第 1 项；G2025 示范文本 1—3；G2025全文 示范文本 1—3 及说明。 | 申请人身份和证件号码、被申请人、代理/代表、送达联系、行为、请求、事实、期间、管辖、既往程序、未履职/行政协议、附带审查、停止执行、赔偿、落款材料均覆盖。改正身份信息的条件式提示，补条例规则并更换可核验样式来源。 |
| `enforcement-application` 强制执行申请书 | 正确 | C1 第 235、247—250、264 条；E1《执行工作规定（试行）》第 16、18、20 条；S639。 | 独立受理法院、执行双方、有效执行依据、送达生效/履行期、执行请求、已履行抵扣、剩余义务、利息、管辖时效、已知财产、材料落款齐全。二年时效与分期最后一期规则正确，不把一般利息直接翻倍。 |
| `enforcement-objection` 执行异议书 | 正确 | C1 第 236、238 条；E1《执行异议和复议规定》第 1、6—8、24 条；S642、S651。 | 身份与异议路线、具体行为或标的、执行阶段、异议请求、权利来源、与原裁判关系、提出时点、送达联系方式和证据齐全。行为异议与案外人标的异议、十日复议与十五日异议之诉、法院审查期与初次提出异议时点均已区分。 |
| `enforcement-objection-complaint` 执行异议之诉起诉状 | **已改** | C1 第 122—124、238 条；C2 第 302—306、309—313 条；E2 第 1—7、22、23 条。 | 保留案外人排除执行/申请执行人准许执行方向、被执行人地位、异议前置与十五日、轮候查封/优先权人、确权给付请求、解除措施及具体裁定案号、相关诉讼与处分状态。补证人姓名、住所等可选字段及 DOCX 段落，补齐 C1 第 124 条第 4 项。 |
| `enforcement-resumption-application` 恢复执行申请书 | 正确 | C1 第 241、250、265、267、268 条；E3 第 8—10 条；E1《执行和解规定》第 9—11、13—17 条。 | 原执行依据与程序准确类型、恢复原因、新财产/中止消失/和解未履行证据、剩余义务抵扣、期间和另诉情况齐全。终本不等于终结执行；终本发现财产恢复不受执行时效限制，和解恢复另适用履行期末日起算等规则。 |
| `evidence-preservation-application` 证据保全申请书 | 正确 | C1 第 84、103、104 条；C3 第 23—29 条。 | 阶段/管辖、具体证据载体位置持有人、证明对象、灭失风险、紧急性、采取措施、损害影响与担保、诉前后续程序齐全。没有把无法自行取证直接当成保全理由，也没有把财产保全固定比例套到证据保全。 |
| `conduct-preservation-application` 行为保全申请书 | 正确 | C1 第 103—105、108 条；C2 第 152 条；E4 第 3—7、11—13、16、19 条。 | 请求行为对象/范围/期限、权利基础、紧急和损害、各方及公共利益影响、担保、管辖和诉前后续程序齐全。一般行为保全与知识产权等专门程序区分，诉前/诉中担保不同；知识产权要求不泛化到一切案件。 |
| `preservation-guarantee` 担保书（财产保全用） | 正确 | C1 第 103、104、108 条；C2 第 152、164 条；E1《财产保全规定》第 5—9 条。 | 担保人、所担保申请、担保方式、金额、范围与承担条件、期间、财产价值、处分权限/资信、送达和签署齐全。区分财产担保和第三人保证、责任险与金融保函；不预填无限连带责任，不把保全债权直接作为担保赔偿义务。 |
| `civil-retrial-application` 民事再审申请书 | 正确 | C1 第 210—214、216、220 条；C2 第 375—382 条；S613。 | 原审各方地位、各审级文书/案号/生效、具体再审请求、逐项法定再审事由与证据影响、期间和法院选择、已有救济执行、附件齐全。六个月及特别知悉起算、调解再审和离婚解除关系限制、重复申请分流均正确。 |
| `jurisdiction-objection-application` 管辖权异议申请书 | 正确 | C1 第 128、130 条；C2 第 82 条；S006。 | 本案地位、案由案号、移送目标法院、起诉材料送达和答辩期、管辖连接点、约定/专属/级别因素、材料齐全。明确一审无独立请求权第三人不能提出管辖异议。 |
| `evidence-investigation-application` 调查取证申请书 | 正确 | C1 第 67 条第 2 款、第 70 条；C2 第 94、95 条；C3 第 20—24 条；S076。 | 请求、证据保管主体、名称/地址/定位线索、待证事实及关联、自行取得的客观障碍、举证期限内提出、载体/保密要求和支持材料齐全。未沿用旧的届满前七日固定申请限制。 |
| `appraisal-application` 鉴定申请书 | 正确 | C1 第 79、80 条；C2 第 121 条；C3 第 30—34、37、40、41 条；S087。 | 鉴定/重新鉴定类型、专门问题与必要性、检材来源保管及质证、法院指定申请期、预交费用、鉴定人选择、既有鉴定意见及特别理由齐全。没有把自选鉴定机构视为已获法院委托。 |
| `evidence-deadline-extension-application` 延期举证申请书 | 正确 | C1 第 68 条；C2 第 100 条；C3 第 51、52、54、55 条；S074。 | 实际举证截止、拟延至日期、通知及以往延期、客观困难、未完成材料及进度、延长长度理由齐全。届满前书面申请并由法院决定，不把一审最低十五日或二审新证据最低十日当成每案统一截止。 |
| `witness-attendance-application` 证人出庭申请书 | 正确 | C1 第 75—77 条；C3 第 67—70、72、76 条；S082。 | 每名证人姓名、职业、住所/联系、与当事人关系、亲身感知事实、关联性和出庭必要性，申请时间、其他作证方式与费用安排齐全。没有沿用旧的十日前固定期限；不能出庭/双方同意其他方式仍需法院许可。 |
| `law-firm-letter` 律师事务所函 | 正确 | L1 第 28、31、33 条；C1 第 61、62 条；C2 第 88 条第 1 项、第 89 条。 | 律所、文号、受函机关、委托人及事项、逐名执业律师和证号、委派范围期间、盖章日期附件齐全。律所证明不替代委托人授权；2026 年修正律师法条号已正确采用，无需退回 2017 年版本。 |

### 3.1 官方法源及样式索引

| 编号 | 法规/样式全称与版本 | 官方链接 |
| --- | --- | --- |
| C1 | 《中华人民共和国民事诉讼法》（2023 年修正） | [官方原文](https://ipc.court.gov.cn/zh-cn/news/view-6231.html) |
| C2 | 《最高人民法院关于适用〈中华人民共和国民事诉讼法〉的解释》（2022 年修正） | [官方原文](https://ipc.court.gov.cn/zh-cn/news/view-6228.html) |
| C3 | 《最高人民法院关于民事诉讼证据的若干规定》（2019 年修正，2020-05-01 施行） | [官方原文](https://ipc.court.gov.cn/zh-cn/news/view-6230.html) ；发布页 https://www.court.gov.cn/fabu/xiangqing/212721.html |
| A1 | 《中华人民共和国行政诉讼法》（2017 年修正） | [官方原文](https://ipc.court.gov.cn/zh-cn/news/view-396.html) |
| A2 | 《最高人民法院关于适用〈中华人民共和国行政诉讼法〉的解释》（2018 年） | [官方原文](https://ipc.court.gov.cn/zh-cn/news/view-397.html) |
| A3 | 《最高人民法院关于适用行政诉讼起诉期限若干问题的解释》，法释〔2026〕3 号，2026-05-01 施行 | [官方原文](https://www.court.gov.cn/zixun/xiangqing/498801.html) |
| A4 | 《中华人民共和国行政复议法》（2023 年修订，2024-01-01 施行） | [官方原文](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/fgs/art/2023/art_70518816df484be18f6b38fa295750bb.html) |
| A5 | 《中华人民共和国行政复议法实施条例》（国务院令第 836 号，2026 年修订，2026-07-01 施行） | [官方原文](https://xzfg.moj.gov.cn/front/law/detail?LawID=1817) |
| E1 | 2020 年执行类解释修改决定及所附修正后全文：①《最高人民法院关于人民法院执行工作若干问题的规定（试行）》；②《最高人民法院关于人民法院办理执行异议和复议案件若干问题的规定》；③《最高人民法院关于人民法院办理财产保全案件若干问题的规定》；④《最高人民法院关于执行和解若干问题的规定》 | [官方原文](https://www.court.gov.cn/fabu/xiangqing/282661.html) |
| E2 | 《最高人民法院关于审理执行异议之诉案件适用法律问题的解释》，法释〔2025〕10 号，2025-07-24 施行 | [官方原文](https://www.court.gov.cn/fabu/xiangqing/471731.html) |
| E3 | 《最高人民法院关于严格规范终结本次执行程序的规定（试行）》（2016 年） | [官方原文](https://www.court.gov.cn/fabu/xiangqing/30111.html) |
| E4 | 《最高人民法院关于审查知识产权纠纷行为保全案件适用法律若干问题的规定》（2018 年公布，2019-01-01 施行） | [官方原文](https://www.court.gov.cn/fabu/xiangqing/135341.html) |
| L1 | 《中华人民共和国律师法》（2026 年修正，2026-09-01 施行）；第 84 号主席令交叉核对生效日 | [官方原文](https://sfj.beijing.gov.cn/sfj/zwgk/2024zcwj/744120751/fl91/744123073/index.html) ；[官方原文](https://www.court.gov.cn/zixun/xiangqing/510011.html) |
| G2024 | 司法部全国行政复议服务平台《申请行政复议文书指导手册》 | [官方原文](https://xzfy.moj.gov.cn/c/2024-04-29/502305.shtml) |
| G2025 | 司法部《行政复议文书示范文本》（2025 年 8 月）原发布页 | [官方原文](https://xzfy.moj.gov.cn/c/2025-08-15/515511.shtml) |
| G2025全文 | 同上 2025 年 8 月示范文本，舞钢市人民政府公开全文（2026-05-15） | [官方原文](https://www.zgwg.gov.cn/contents/36443/727704.html) |
| S752 | 最高人民法院诉讼文书样式《行政起诉状》 | [官方原文](https://www.court.gov.cn/susongyangshi/xiangqing/752.html) |
| S753 | 最高人民法院诉讼文书样式《行政诉讼答辩状》 | [官方原文](https://www.court.gov.cn/susongyangshi/xiangqing/753.html) |
| S754 | 最高人民法院诉讼文书样式《上诉状（行政案件）》 | [官方原文](https://www.court.gov.cn/susongyangshi/xiangqing/754.html) |
| S639 | 最高人民法院诉讼文书样式《申请书（申请执行用）》 | [官方原文](https://www.court.gov.cn/susongyangshi/xiangqing/639.html) |
| S642 | 最高人民法院诉讼文书样式《执行异议书（当事人、利害关系人提出异议用）》 | [官方原文](https://www.court.gov.cn/susongyangshi/xiangqing/642.html) |
| S651 | 最高人民法院诉讼文书样式《执行异议书（案外人提出异议用）》 | [官方原文](https://www.court.gov.cn/susongyangshi/xiangqing/651.html) |
| S613 | 最高人民法院诉讼文书样式《民事再审申请书（申请再审用）》 | [官方原文](https://www.court.gov.cn/susongyangshi/xiangqing/613.html) |
| S006 | 最高人民法院诉讼文书样式《管辖权异议申请书》 | [官方原文](https://www.court.gov.cn/susongyangshi/xiangqing/6.html) |
| S076 | 最高人民法院诉讼文书样式《调查取证申请书》 | [官方原文](https://www.court.gov.cn/susongyangshi/xiangqing/76.html) |
| S087 | 最高人民法院诉讼文书样式《鉴定申请书》 | [官方原文](https://www.court.gov.cn/susongyangshi/xiangqing/87.html) |
| S074 | 最高人民法院诉讼文书样式《延期举证申请书》 | [官方原文](https://www.court.gov.cn/susongyangshi/xiangqing/74.html) |
| S082 | 最高人民法院诉讼文书样式《证人出庭申请书》 | [官方原文](https://www.court.gov.cn/susongyangshi/xiangqing/82.html) |

E1 页面确实在修改决定后附有修正后全文，本轮直接核对了执行工作第 16、18、20 条、执行异议第 1、6—8、24 条、财产保全第 5—9 条、执行和解第 9—11、13—17 条。因此没有为同页收录而替换这些有效来源。C2、C3、E1 和 2016 年样式中出现的旧民诉法内部引条，不能机械抄成现行条号；模板 sources 已分别列出现行 C1 条号，2025 年执行异议之诉专项解释作为后法一并适用。

## 4. 仲裁文书：5份逐项清单

| 对象 | 结论 | 核对与修改 | 官方依据 |
| --- | --- | --- | --- |
| `arbitration-application.json` | 已改；主要格式正确 | 当事人、协议与机构、请求、事实理由、证据来源、证人姓名住所、代理、签署与附件齐备。把仲裁法链接统一到可阅读全文的司法部页面，补39—44条覆盖保全和组庭偏好。答辩及选任期限继续由机构规则和通知决定。 | [仲裁法第3、4、6、27、32—34、39—44、90、93条](https://legalinfo.moj.gov.cn/pub/sfbzhfx/zt/2025nzt0120/xcgvxxddzcf/202509/t20250915_525094.html) |
| `arbitration-defense.json` | 已改；主要格式正确 | 答辩人及申请人、案号、收件和适用规则、逐项答辩、事实、效力异议、反请求另交情况、证据与签署齐备。更新法源链接，补39条保全依据；未虚设统一15/30日答辩期，保留首次开庭前效力异议说明。 | [仲裁法第31、36、38—40、43、44、55条](https://legalinfo.moj.gov.cn/pub/sfbzhfx/zt/2025nzt0120/xcgvxxddzcf/202509/t20250915_525094.html) |
| `arbitration-set-aside-application.json` + DOCX | 已改 | 按最高法仲裁司法审查规定第6条补出生日期、国籍、裁决主要内容及生效日；补正本/认证副本和外文译本附件说明。新增最高法司法解释第6、7条及撤裁样式的格式出处。旧样式含旧法58、59条和六个月，notes 明确只取格式，现行期间仍按新法72条三个月。 | [仲裁法第70—74、77、83、93、96条](https://legalinfo.moj.gov.cn/pub/sfbzhfx/zt/2025nzt0120/xcgvxxddzcf/202509/t20250915_525094.html)；[司法审查规定第6、7条](https://www.court.gov.cn/zixun/xiangqing/75872.html)；[最高法撤裁申请样式](https://www.court.gov.cn/susongyangshi/xiangqing/560.html) |
| `arbitration-non-enforcement-application.json` + DOCX | 已改；期间与救济边界正确 | 同步共用裁决信息区的主要内容/生效日，补仲裁法70条；身份信息说明与撤裁区一致。此处未把司法审查规定第6条误写为被执行人不予执行申请的直接形式义务。执行通知送达日起15日、特定例外、撤裁受理后的重算、同事由限制、和解调解裁决限制、须法院裁定才中止等既有说明经核对保留。 | [仲裁法第70、71、75—77、84、93条](https://legalinfo.moj.gov.cn/pub/sfbzhfx/zt/2025nzt0120/xcgvxxddzcf/202509/t20250915_525094.html)；[民诉法248条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)；[仲裁执行规定第2、7、8、10、16、17、20条](https://www.court.gov.cn/zixun/xiangqing/81932.html) |
| `labor-arbitration-application.json` | 已改 | 劳动关系、法定地域管辖、各项请求、事实、时效中断/中止与在职欠薪例外、证据与签署齐备。按人社部令33号第29条补出生日期、身份证件号码、住所、通讯地址、电话和单位负责人信息；给“不收费”补劳动争议调解仲裁法53条。未重建DOCX，因为字段键及正文占位符未变。 | [劳动争议调解仲裁法第2、6、21—24、27、28、47—53条](https://chinajob.mohrss.gov.cn/h5/c/2022-07-15/356212.shtml)；[办案规则29条](https://www.shanghai.gov.cn/rcjygj/20250606/8f80874d90574693ac63c58af67a2dcd.html)；[仲裁法93条](https://legalinfo.moj.gov.cn/pub/sfbzhfx/zt/2025nzt0120/xcgvxxddzcf/202509/t20250915_525094.html) |

所有模板的《人工智能生成合成内容标识办法》第5条链接均可核验：[网信办正式发布](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm)。本轮未更改其标识业务逻辑或作出新的合规承诺。

## 5. 仲裁机构、现行规则和劳动地方入口

下表所称“正确”是本轮所核数据及官方证据相符；不是对未来版本持续有效的承诺。现行性仍以机构受案时的正式规则和过渡条款为准。未发现本文范围内已核实机构名称或官网被错配，上海两机构、贸仲分支与上海国际仲裁中心/深国仲继续独立区分。

| 条目 / 规则 ID | 结论 | 版本、日期与核对说明 | 官方来源 |
| --- | --- | --- | --- |
| 中国国际经济贸易仲裁委员会 / `cietac-2024` | 正确 | 2024版，2024-01-01施行；2023-09-02记录与官方规则扉页相符。发布说明另记2023-08-22主任会议审议、9月2日贸促会核准，不把两程序混为同日。规则1、3、4条与适用范围相符。 | [官网](https://www.cietac.org/)；[官方PDF](https://www.cietac.org/sfs/cms/202312/2024%20Arbitration%20Rules-CN.pdf)；[全文网页](https://www.cietac.org/articles/25022)；[发布说明](https://www.cietac.org/articles/19377) |
| 北京仲裁委员会／北京国际仲裁院 / `bac-domestic-2026` | 正确 | 国内规则2025-10-29通过、2026-01-01施行；1、3、86条核对。2026起国内与国际分立，历史受案按86条处理。 | [官网](https://www.bjac.org.cn/)；[国内规则PDF](https://qrcode.bjac.org.cn/static/file/arbitration_rules_cn.pdf)；[北京司法局发布](https://sfj.beijing.gov.cn/sfj/sfdt/ywdt82/flfw93/743819566/index.html) |
| 北京仲裁委员会／北京国际仲裁院 / `bac-international-2026` | 正确 | 国际规则2025-10-29通过、2026-01-01施行；2、4、80条核对，与国内规则分别适用。 | [国际规则官方附件](https://sfj.beijing.gov.cn/sfj/sfdt/ywdt82/flfw93/743819566/2025110309444630392.pdf) |
| 上海国际经济贸易仲裁委员会（上海国际仲裁中心） / `shiac-2024` | 正确 | 2024-01-01施行；2、3、4、92条核对。官方文本写第四届委员会第五次会议审议，未载确切通过日，继续null。 | [官网](https://www.shiac.org/)；[官方规则PDF](https://www.shiac.org/api/fileOperation/download/2MdTul5IqA27Ji4toK_7zg) |
| 深圳国际仲裁院 / `scia-2025` | 正确 | 2025第四次修正，2025-07-01施行；1、2、3条核对，同用名称与规则相符。未将2026海事物流专门规则当作一般规则换版。具体审议日未见，保留null。 | [官网](https://www.scia.com.cn/)；[2025全文](https://online.scia.com.cn/Common/SciaRule2025)；[规则目录](https://online.scia.com.cn/Common/Rules) |
| 上海仲裁委员会 / `shac-2025` | 已改 | 2025-03-31施行；1、2、3、74条核对。修正scope中笼统的“国际商事等特别规定依相应章节”，改为按2条受理类型、3条特别规则/其他规则适用；该版没有独立国际商事特别章。发布日期不得充当通过日。 | [官网](https://www.accsh.org/)；[现行规则页](https://www.accsh.org/nowRule.html)；[2025年3月修订PDF](https://file.accsh.org/ShangHai/2025/03/%E4%B8%8A%E6%B5%B7%E4%BB%B2%E8%A3%81%E5%A7%94%E5%91%98%E4%BC%9A%E4%BB%B2%E8%A3%81%E8%A7%84%E5%88%99%EF%BC%882025%E5%B9%B43%E6%9C%88%E4%BF%AE%E8%AE%A2%E7%89%88%EF%BC%89.pdf) |
| 广州仲裁委员会 / `guangzhou-2026` | 正确 | 2026-01-27通过、2026-03-01施行；2、3、4、134条核对，南沙规则的适用边界已提示。 | [官网](https://www.gziac.cn/)；[广州司法局全文](https://sfj.gz.gov.cn/ztlm/gzsswflfw/xwzx/gz/content/post_10692410.html)；[机构发布](https://www.gziac.cn/zcgz/7716) |
| 杭州仲裁委员会／杭州国际仲裁院 / `hangzhou-2026` | 正确 | 2026-07-20通过、2026-10-01施行；2、4、115条核对。现行目录已把2024版列为历史版。 | [官网](https://www.hzarbitration.org.cn/)；[2026全文](https://www.hzarbitration.org.cn/content/content_9321662.html)；[规则目录](https://www.hzarbitration.org.cn/content/content_8602233.html) |
| 南京仲裁委员会 / `nanjing-2025` | 已改 | 2025-01-01施行；1、2、94条相符。旧PDF首次直取失败，改为官网可读取的另一份2025版全文附件；发布说明仍证明第六届第三次会议审议，确切通过日继续null。不以附件文件名推断修订日期。 | [官网及现行目录](https://ac.nanjing.gov.cn/zczn/zcgz/)；[可读PDF](https://ac.nanjing.gov.cn/zczn/zcgz/202501/P020260617343451500102.pdf)；[发布说明](https://ac.nanjing.gov.cn/zczx/ggtz/202501/t20250117_5059077.html) |
| 重庆仲裁委员会 / `chongqing-2024` | 正确 | 2024-01-01施行；2、4、106条核对。2026-12-06规则目录仍列一般2024版，另有国际规则及2026可转让货物单证专门规则；2026-05-25通知仅为征求修订意见。 | [官网现行目录](https://www.cqac.org.cn/guizhe/)；[2024全文](https://www.cqac.org.cn/bszn/1204.html)；[2026征求意见](https://www.cqac.org.cn/bszn/16655.html) |
| 武汉仲裁委员会（武汉国际仲裁中心） / `wuhan-domestic-pending` | 存疑，保留false | 2026-04-27政府新闻足以说明国内规则新近修订，但没有完整条文、通过/施行日期。官网本轮不可取得全文；不把旧版或新闻当现行规则。名称、官网域名有政府新闻和其他仲裁机构官方友情链接旁证。 | [官网入口](https://www.whac.org.cn/)；[武汉市政府新闻](https://www.wuhan.gov.cn/whyw/bmdt/202604/t20260427_2757446.shtml)；[安庆官网友情链接](https://www.aqac.org.cn/index.php?id=285) |
| 成都仲裁委员会／成都国际仲裁院 / `chengdu-2026-pending` | 存疑，保留false | 机构与律协共同举办的活动明确涉及2026版规则；本轮仍缺该版官方全文和施行条款。司法部报道可核双名挂牌，不能由活动议程推定通过或施行日。 | [官网入口](https://cdac.org.cn/)；[共同举办活动通知](https://www.cdslsxh.com/390/34408/2220587)；[司法部关于名称的报道](https://www.moj.gov.cn/pub/sfbgw/zwgkztzl/xxxcgcxjpfzsx/fzsxmtgz/20220114fzzfjsld/202604/t20260420_534029.html) |
| 合肥仲裁委员会 / `hefei-current-pending` | 存疑，保留false | 安庆官网友情链接可旁证hfac.net.cn机构域名；本轮不能取得当前全文，未使用非官方汇编所载2022版作为现行确认。 | [官网入口](https://www.hfac.net.cn/)；[安庆官网友情链接](https://www.aqac.org.cn/index.php?id=285) |
| 西安仲裁委员会 / `xian-2023-pending` | 存疑，保留false | 官方通知索引可核2023版自2023-09-01实施。官网/下载目录本轮抓取不稳，未核到截至核对日仍现行的完整文本，保留已证施行日、现行性false及待核说明。 | [官网](https://www.xaac.org/)；[官方2023版施行说明](https://www.xaac.org/show.php?cid=55&id=454&pid=6)；[下载目录](https://www.xaac.org/download.php?cid=30&page=1) |
| 安庆仲裁委员会 / `anqing-2026` | 已改 | 2026-05-29第三届委员会第二次全体会议修订通过，2026-06-08施行；第2、3、93条核对。替换原先不可读取的附件链接为官网施行公告实际所附规则全文；原受理未审结案件适用仍按第93条判断。 | [官网](https://www.aqac.org.cn/)；[实际规则全文PDF](https://www.aqac.org.cn/data/upload/file/202606/1780909131109894.pdf)；[官方施行公告](https://www.aqac.org.cn/index.php?id=288) |
| 各地劳动人事仲裁制度说明 / `labor-arbitration-act-2008` | 正确 | 2007-12-29通过、2008-05-01施行；2、17、18、21、27、53、54条核对。不是一个虚构的全国受案机构。 | [人社部政策入口](https://www.mohrss.gov.cn/)；[北京市政府全文](https://www.beijing.gov.cn/zhengce/zhengcefagui/qtwj/201912/t20191219_1307906.html) |
| 各地劳动人事仲裁制度说明 / `labor-personnel-case-rules-2017` | 正确 | 人社部令33号，2017-04-24部务会通过、2017-05-08公布、2017-07-01施行；2、4、8、26、80、81条核对。公务员争议时效、工作日/自然日区别均有说明。 | [上海市政府全文](https://www.shanghai.gov.cn/rcjygj/20250606/8f80874d90574693ac63c58af67a2dcd.html)；[人社部所属中国就业网全文](https://chinajob.mohrss.gov.cn/h5/c/2022-07-15/356204.shtml)；[人社部规章库PDF](https://www.mohrss.gov.cn/xxgk2020/gzk/gz/202112/P020211229545889175624.pdf) |

14个商事机构的共同法律依据为现行《中华人民共和国仲裁法》第3、4、6、20条，分别对应可仲裁范围/排除事项、仲裁协议、协议选择机构及信息公开，均与[司法部全文](https://legalinfo.moj.gov.cn/pub/sfbzhfx/zt/2025nzt0120/xcgvxxddzcf/202509/t20250915_525094.html)相符。

### 5.1 劳动人事仲裁地方办事说明

| 对象 | 结论 | 处理与来源 |
| --- | --- | --- |
| 北京朝阳区办事入口 | 正确 | [当前办事页](https://banshi.beijing.gov.cn/pubtask/task/1/110105000000/75d01c1c-dc66-49fe-93a1-7003eaaedd8a.html)明确朝阳区人社局/劳动人事仲裁院及事项条件，继续限制为朝阳区示例。 |
| 京人社仲发〔2022〕5号 | 正确 | [北京人社局页面](https://rsj.beijing.gov.cn/xxgk/2024zcwj/202406/t20240617_3717217.html)标“现行有效”，成文2022-03-25、实施2022-05-01；URL中的2024不作为文件年份。 |
| 淮北域名动态政务服务入口 | 已改并保留存疑 | [该入口](https://hb.ahzwfw.gov.cn/bog-bsdt/static/workProcess/components/applicationMaterial.html?ssqdCode=a4c53e397c324e2fb7c3d020faee6294)本轮仅返回JavaScript加载提示，无法重新证明具体事项/相山区归属和材料要求。notes改为待核线索，明确不能作为合肥等地区的受理入口。 |

## 6. 审阅库与收费规则的官方来源

| 代码 | 法规或官方资料 | 本次核验的版本、日期与官方直链 |
| --- | --- | --- |
| M | 中华人民共和国民法典 | 2020-05-28 通过，2021-01-01 施行；[工信部天津市通信管理局全文](https://tjca.miit.gov.cn/zwgk/zcwj/flfg/art/2020/art_20cf1a2e1b854924b5caa744c8045d1f.html)。原[最高法链接](https://www.court.gov.cn/zixun/xiangqing/233181.html)本次未能直接读取。 |
| C | 中华人民共和国公司法 | 2023-12-29 修订、2024-07-01 施行；[国家税务总局政策法规库，标记全文有效](https://fgk.chinatax.gov.cn/zcfgk/c100009/c5233383/content.html)。 |
| L | 中华人民共和国劳动合同法 | 2012-12-28 修正；[国家税务总局政策法规库，标记全文有效](https://fgk.chinatax.gov.cn/zcfgk/c100009/c5193025/content.html)；2013-07-01 施行日另由[第七十三号主席令及修正决定](https://www.beijing.gov.cn/zhengce/zhengcefagui/qtwj/201307/t20130701_780700.html)核对。 |
| P | 中华人民共和国个人信息保护法 | 2021-08-20 通过、2021-11-01 施行；[中央网信办全文](https://www.cac.gov.cn/2021-08/20/c_1631050028355286.htm)。 |
| D | 网络数据安全管理条例 | 国务院令第 790 号，2025-01-01 施行；[司法部国家行政法规库全文](https://xzfg.moj.gov.cn/front/law/detail?LawID=1734)。 |
| W | 中华人民共和国律师法 | 2026-08-28 修正、2026-09-01 施行；[商务部法规库官方转载全文](https://policy.mofcom.gov.cn/claw/clawContent.shtml?id=107061)，统一受托、书面合同和统一收费为第二十八条。 |
| F | 律师服务收费管理办法（发改价格〔2006〕611号） | [国家发展改革委全文](https://zfxxgk.ndrc.gov.cn/web/iteminfo.jsp?id=19959)。第十三条旧 30% 与后来的 2021 意见冲突时，应依新意见第（十六）项处理。 |
| O | 司法部 国家发展和改革委员会 国家市场监督管理总局关于进一步规范律师服务收费的意见（司发通〔2021〕87号） | 2021-12-28 印发；[会宁县司法局官方全文转载](https://www.huining.gov.cn/xxgk/bmxxgk/sfj/fdzdgknr/ggflfw/art/2023/art_5cf50fe642b742a0a9c44dc2cca25826.html)。[司法部发布页](https://www.moj.gov.cn/pub/sfbgwapp/zwgk/tzggApp/202203/t20220324_451433.html)本次直开未成功；另有[司法部主站索引页](https://www.moj.gov.cn/pub/sfbgw/zwxxgk/fdzdgknr/fdzdgknrtzwj/202203/t20220324_451428.html)，也未取得直接可读全文。正文未单列统一施行日，不虚填。另交叉读取[深圳律协官方转载的 6 页文字 PDF](https://static-www.szlawyers.com/file/upload/20250526/file/20250526103533_de329627807240f5bc5240c213cae557.pdf)，第（六）项见第 3 页，第（十六）项见第 6 页。 |
| AH | 安徽省律师事务所律师服务费标准制定指引的官方解读 | [宣州区司法局 2025-08-06 在线访谈](https://www.xuanzhou.gov.cn/InLive/show/1651.html)，09:47 确认 2023-10-30 印发，09:51 后介绍全国风险代理口径；[司法部 2026-04-28 新闻](https://www.moj.gov.cn/pub/sfbgw/fzgz/fzgzggflfwx/fzgzlsgz/202604/t20260428_534375.html)也提及指引。未取得官方指引完整原文。 |
| ZJ | 浙江省律师事务所律师服务费标准制定指引（试行） | [浙江省律师协会全文](https://www.zjbar.com/info/8c7a4be80a6c41ceac279946284cafd8)，2023-03-16 经理事会通过，网站 2023-09-14 发布；第 29 条自通过日起试行，无广东式三年截止表述。 |
| GD | 广东省律师事务所律师服务费标准制定指引（试行）及相关文本 | 粤律协〔2023〕111 号，2023-08-22 印发；[深圳律协官方静态域扫描 PDF](https://static-www.szlawyers.com/file/upload/20250526/file/20250526103614_ec25be18dc3c460cb048ce85a74ae450.pdf)。实际下载并目视核对扫描页 1、2、7、8、9、12。第 29 条自理事会通过日起试行三年；[2026 年度备案通知](https://www.szlawyers.com/info/44f77c5cae084ef39a4def30c0b115e0)在 2026-04-23 附该指引，不能证明三年届满后的继续效力。 |
| SH | 上海市司法局收费答复 | [2024-05-06 官方答复](https://hd.sfj.sh.gov.cn/sfj-interaction-front/biz/message/content/3bdb4ca0071e5a24ad5a66715552614294646a4a7b517e6aa6e93315fe32b7c19ec42c637aee531ed0489530b83c494f)：依司发通〔2021〕87号相关规定执行。 |
| I1 | 国家税务总局关于推广应用全面数字化电子发票的公告（2024年第11号） | [国家税务总局山西省税务局全文](https://shanxi.chinatax.gov.cn/zdgk/detail/sx-11400-545-1801545)，2024-11-12 成文、2024-12-01 施行，页面标记全文有效。 |
| I2 | 国家税务总局关于增值税发票开具有关问题的公告（2017年第16号） | [北京市人民政府全文](https://www.beijing.gov.cn/zhengce/zhengcefagui/201905/t20190522_60270.html)，2017-05-19 成文、2017-07-01 施行，标记有效。 |
| I3 | 非企业、个人、国外客户税号答复 | [天津市税务局 2025-02-10 答复](https://tianjin.chinatax.gov.cn/11200000000/0300/030005/20250210135848312.shtml)，明确企业范围及可不填写购买方税号的情形。 |
| I4 | 合规开票的热点问答 | [上海市税务局 2026-07-27 第 5 问](https://shanghai.chinatax.gov.cn/tax/zcfw/rdwd/202607/t481045.html)，已开电子发票不能作废，符合条件的开红字数电发票。 |

现行性补充检索：官方 2026 年材料仍载民法典 2020 通过本、公司法 2023 修订本、劳动合同法 2012 修正本、个人信息保护法 2021 通过本。可回查[市场监管总局现行法律目录](https://www.samr.gov.cn/fgs/sjdt/art/2026/art_93a4fbac2ce14ab6baab60b0cd452ef4.html)、[工信部浙江通信管理局 2026-10-30 个人信息保护法全文](https://zjca.miit.gov.cn/zwgk/zcwj/flfg/art/2026/art_478d44cc23f94e2bb4b12642b74c0972.html)、[辽宁省审计厅 2026-09-24 劳动合同法全文](https://sjt.ln.gov.cn/sjt/sjzc/flfg/2026092409512633196/index.shtml)。未以搜索无结果单独证明法律从未修改。

## 7. 审阅库：63栏全部引注

各行列出该栏的全部引注；代码对应上表的法规全称和官方直链。结论“已改”仅指该栏的民法典来源 URL／版本显示已改，条号、问题主题本身核对正确。现有问题均要求从用户提供的合同摘录记载，不是全部法定义务的自动清单，也不输出自动合法性结论。

### data-processing.json（12 栏、37 处引用）

| key／主题 | 全部已核条号 | 结论 |
| --- | --- | --- |
| `roles`／参与方及处理角色 | P：17、20、21、23 条 | 正确（仅追加本轮核验履历） |
| `data-scope`／数据类别和范围 | P：17、28 条；D：12 条 | 正确（仅追加本轮核验履历） |
| `purpose-and-basis`／处理目的、方式及所列依据 | P：13、17、21 条；D：12 条 | 正确（仅追加本轮核验履历） |
| `retention`／处理与保存期限 | P：17、19、21 条 | 正确（仅追加本轮核验履历） |
| `transfer-domestic`／境内共享及转委托 | P：21、23 条；D：12 条 | 正确（仅追加本轮核验履历） |
| `cross-border`／向境外提供 | P：38、39 条 | 正确（仅追加本轮核验履历） |
| `sensitive`／敏感个人信息安排 | P：28、29、30 条 | 正确（仅追加本轮核验履历） |
| `individual-rights`／个人权利请求 | P：45、46、47、50 条 | 正确（仅追加本轮核验履历） |
| `safeguards`／安全措施及监督 | P：21、51 条；D：9、12 条 | 正确（仅追加本轮核验履历） |
| `incident-response`／安全事件响应 | P：57 条；D：11 条 | 正确（仅追加本轮核验履历） |
| `return-delete`／返还、删除及留存例外 | P：19、21、47 条 | 正确（仅追加本轮核验履历） |
| `impact-assessment`／影响评估与记录 | P：55、56 条 | 正确（仅追加本轮核验履历） |

### employment-contract.json（10 栏、24 处引用）

| key／主题 | 全部已核条号 | 结论 |
| --- | --- | --- |
| `parties`／合同双方 | L：17 条 | 正确（仅追加本轮核验履历） |
| `term`／合同类型及期限 | L：12、13、14、15、17 条 | 正确（仅追加本轮核验履历） |
| `job`／岗位及工作地点 | L：17、35 条 | 正确（仅追加本轮核验履历） |
| `hours`／工时及休息休假 | L：17 条 | 正确（仅追加本轮核验履历） |
| `pay`／劳动报酬 | L：17、30 条 | 正确（仅追加本轮核验履历） |
| `probation`／试用期限及工资 | L：17、19、20 条 | 正确（仅追加本轮核验履历） |
| `insurance-safety`／社会保险及劳动保护 | L：17 条 | 正确（仅追加本轮核验履历） |
| `training`／专项培训及服务期 | L：22 条 | 正确（仅追加本轮核验履历） |
| `non-compete`／保密及竞业限制 | L：23、24 条 | 正确（仅追加本轮核验履历） |
| `termination`／解除、终止及交接 | L：36、37、39、40、44、50 条 | 正确（仅追加本轮核验履历） |

### equity-transfer.json（10 栏、18 处引用）

| key／主题 | 全部已核条号 | 结论 |
| --- | --- | --- |
| `parties`／转让方、受让方及目标公司 | M：470 条；C：84 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `equity`／股权范围及出资情况 | C：84、87、88 条 | 正确（仅追加本轮核验履历） |
| `price`／对价及付款安排 | M：470 条；C：84 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `priority`／其他股东通知及优先购买 | C：84 条 | 正确（仅追加本轮核验履历） |
| `articles`／章程约定及交割前提 | C：84 条；M：470 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `closing`／交割及公司通知 | C：86 条；M：470 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `register`／股东名册及变更登记 | C：86 条 | 正确（仅追加本轮核验履历） |
| `records`／章程和出资证明书 | C：87 条 | 正确（仅追加本轮核验履历） |
| `unpaid-capital`／未缴出资安排 | C：88 条 | 正确（仅追加本轮核验履历） |
| `breach`／违约责任 | M：470、577、585 条 | 已改（法条对应正确，M 来源及版本已更新） |

### lease.json（11 栏、21 处引用）

| key／主题 | 全部已核条号 | 结论 |
| --- | --- | --- |
| `parties`／租赁双方 | M：470、703 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `asset`／租赁物及用途 | M：704、709 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `term`／租赁期限及续租 | M：704、705、734 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `delivery`／交付及交接 | M：704、708 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `rent`／租金及支付 | M：704、721 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `deposit-fees`／押金及其他费用 | M：470 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `maintenance`／维修和费用 | M：712、713 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `alterations`／装修或改造 | M：715 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `sublease`／转租安排 | M：716、717 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `termination`／解除及通知 | M：562、722 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `return`／返还及验收 | M：733、470 条 | 已改（法条对应正确，M 来源及版本已更新） |

### loan-and-security.json（10 栏、32 处引用）

| key／主题 | 全部已核条号 | 结论 |
| --- | --- | --- |
| `parties`／借款相关主体 | M：470、667、681、400、427 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `principal`／本金及币种 | M：668 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `purpose`／用途及监督 | M：668、672、673 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `disbursement`／放款安排 | M：668、671 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `repayment`／期限及本金偿还 | M：668、675 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `interest`／利息条款 | M：668、674、680 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `default`／逾期或提前到期 | M：673、676、470 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `guarantee-mode`／保证方式及主债权 | M：681、684、686 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `guarantee-period`／保证范围及期间 | M：684、690、691、692 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `collateral`／抵押或质押 | M：389、400、402、403、427、429 条 | 已改（法条对应正确，M 来源及版本已更新） |

### sales-contract.json（10 栏、19 处引用）

| key／主题 | 全部已核条号 | 结论 |
| --- | --- | --- |
| `parties`／买卖双方 | M：470 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `goods`／标的物及数量 | M：596 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `price`／价款和结算 | M：596、626、628 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `delivery`／交付与包装 | M：596、601、603 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `quality`／质量要求 | M：596、615 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `inspection`／验收及异议 | M：596、620、621 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `risk`／风险转移 | M：604 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `title-retention`／所有权保留 | M：641、642 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `breach`／违约责任 | M：577、585 条 | 已改（法条对应正确，M 来源及版本已更新） |
| `disputes`／争议解决 | M：470 条 | 已改（法条对应正确，M 来源及版本已更新） |

### 条文匹配的重点判断

- 民法典第 470 条为一般合同条款依据，用于主体、押金、费用、争议解决等摘录并无条号错置。租赁押金栏已明确只提取合同记载，不推定存在统一押金限额。
- 买卖风险第 604 条、所有权保留第 641／642 条，借款利息第 674／680 条、保证方式第 686 条、保证期间第 692 条，租赁期限第 705／734 条均实际读过对应正文。问题未写入固定利率、保证期间、租期等默认裁断，因此不扩成超出任务的自动规则修改。
- 公司法第 84 条对应股权转让及优先购买；第 86 条对应公司通知、名册和登记；第 87 条对应出资证明书及章程；第 88 条区分未届期与瑕疵出资责任。问题只提取当事人约定，未声称所有历史转让均自动适用新法，不在本轮新增时间效力判断。
- 劳动合同法第 17 条对应必备条款，19／20 对应试用期及工资，22 对应培训服务期，23／24 对应保密及竞业限制，50 对应证明、移交。解除栏不是完整法定解除事由清单，不将未列第 38／41 条直接视作错误。
- 个人信息保护法第 21 条对应委托处理及返还删除，28—30 对应敏感个人信息，38／39 对应出境安排和告知同意，45—47／50 对应个人权利，51／57 对应安全及事件处置，55／56 对应影响评估。网络数据安全管理条例第 9、11、12 条对应安全、事件、提供或委托处理。提问不强制所有出境均采用同一机制，也不排除法定例外。

## 8. 全国、地方收费规则、发票及2份收费模板

| 对象／字段 | 官方条款 | 结论 | 核验结果 |
| --- | --- | --- | --- |
| national.tiers 第 1 档 | O 第（六）项 | 正确 | 100 万元以内对应部分 18%。 |
| national.tiers 第 2 档 | O 第（六）项 | 正确 | 100 万元至 500 万元对应部分 15%。 |
| national.tiers 第 3 档 | O 第（六）项 | 正确 | 500 万元至 1000 万元对应部分 12%。 |
| national.tiers 第 4 档 | O 第（六）项 | 正确 | 1000 万元至 5000 万元对应部分 9%。 |
| national.tiers 第 5 档 | O 第（六）项 | 正确 | 5000 万元以上对应部分 6%。 |
| 基数、合计范围 | O 第（六）项；ZJ 第 12 条 | 正确 | 最终实现债权／减免债务分段累计，风险代理各环节服务费合计；不能把整笔乘最高一档，也不将判决额自动当作已实现额。基础费纳入总和的原文在浙江第 12 条另有明确表述。 |
| 旧 30% | F 第 13 条；O 第（十六）项 | 正确 | 旧条存在，但相抵触规定依 2021 意见；现有 national.notes 已明确不作为当前默认统一上限。收费确认模板另补同样说明。 |
| 刑事诉讼案件 | O 第（四）项 | 正确 | 禁止实行或变相实行风险代理。 |
| 行政诉讼案件 | O 第（四）项 | 正确 | 同上。 |
| 国家赔偿案件 | O 第（四）项 | 正确 | 同上。 |
| 群体性诉讼案件 | O 第（四）项 | 正确 | 同上。 |
| 婚姻继承案件 | O 第（四）项 | 正确 | 同上；未使用地方表述自动扩大适用。 |
| 社会保险待遇、最低生活保障待遇 | O 第（四）项 | 正确 | 请求给予此类待遇的案件禁止风险代理。 |
| 赡养费、抚养费、扶养费 | O 第（四）项 | 正确 | 请求给付此类费用的案件禁止风险代理。 |
| 抚恤金、救济金、工伤赔偿 | O 第（四）项 | 正确 | 请求给付此类费用的案件禁止风险代理。 |
| 劳动报酬 | O 第（四）项 | 正确 | 请求支付劳动报酬的案件禁止风险代理。 |
| 诉讼权利限制 | O 第（五）项 | 正确 | 上诉、撤诉、调解、和解等不能被排除／限制，不得设惩罚性赔偿等不合理条件。 |
| 风险代理合同与告知 | O 第（七）项 | 正确 | 另订专门书面合同；显著告知含义、禁用范围、最高限制，并约定目标、各自风险和责任。 |
| 统一合同／收费 | W 第 28 条；F 第 16—18、22 条；O 第（八）、（九）项 | 正确／模板已改 | 必要收费条款、事先书面同意变更、合法票据、律所统一收取；两模板已补现行律师法来源。 |
| 第三方支出／差旅概算 | F 第 19—21 条 | 已改 | 两模板与 guidance.ts 均补第 20 条及签字确认、变更事先书面同意。 |
| 省律协制定指引权限 | O 第（十五）项 | 正确 | 制定指引、示范文本不等于制定统一律师服务费标准。 |
| 来源可访问性表述 | national.notes 原“司法部原页本次检索可读” | 已改 | 本次原页直接读取失败，全文通过官方转载核对；已把来源读取情况改为实际结果。 |

2021 意见第（八）、（九）项全文已读，关于收费合同、费用分列和统一收费的引用与现有说明相符。涉及个案、历史合同及具体地方规则适用的判断仍由专业使用者核对，本轮不增设保存门槛。

### 8.1 四地规则、发票及模板

| 对象 | 结论 | 核验结果与处理 |
| --- | --- | --- |
| 安徽 CN-34 | 存疑（现有 notes 已如实披露） | AH 为官方解读及存在性依据，尚无可访问的省律协完整原文；具体条号／完整版本继续待核。未采信非官方转载替代原文，也未生成安徽统一价目。 |
| 浙江 CN-33 第 12、13、18（二）、29 条 | 正确 | ZJ 完整条文可读，分别支持基础费合计、组合收费、同样的风险代理分段比例、通过日起试行。网页发布日期与理事会通过日期已区分。 |
| 浙江第 19 条 | 存疑（既有 notes 保留） | 官方文本允许婚姻家庭纠纷中不涉及人身权的财产关系部分风险代理，与 O 第（四）项婚姻继承案件禁用表述存在适用解释问题。本轮不据该地方条文自动放行。 |
| 广东 CN-44 版本、条号 | 已核；后续效力存疑 | 官方 PDF 已实际读取：2023-08-22 印发，17（二）载禁用范围、最终实现基数及 18/15/12/9/6 分段，18／19 另述行政、刑事禁止。第 29 条明确三年试行；到 2026-12-06 不能据 2026-04 备案通知推定续期。已在 guidance.ts 把“全文不可访问、条号待核”改为本轮确已读取及具体时效疑点。 |
| 上海 CN-31 | 正确 | SH 答复采用 2021 意见，属于执行口径，不是新地方统一收费表。网站来信中“旧文件到期”的叙述未被扩大为本轮单独确认的结论。 |
| 未列省份 default | 正确 | 现有来源为国家意见，notes 明示地方未核验，未伪称地方价目。 |
| 数电发票票面／号码／施行日 | 正确 | I1 第 3、4、12 项与 guidance 对应：票面要素、20 位号码、2024-12-01。 |
| 蓝字转红字与部分／全部 | 正确 | I1 第 8 项覆盖开错、销售退回、服务中止等；应保存原票关系及实际红字金额，现有说明未把登记当税务操作完成。 |
| 企业购买方税号、真实业务 | 正确 | I2 第 1、2 项与现有说明一致。 |
| 非企业、个人、国外客户 | 正确 | I3 明确可不填购买方税号，现有模块不一律强制企业税号，未擅定税率。 |
| 电子发票作废 | 正确 | I4 第 5 问与 I1 第 8 项支持电子票不能作废、符合条件开红字；本地撤销记录不能代替税务红冲。 |
| engagement-agreement.json（30 个顶层字段） | 已改 | W 第 28 条、F 第 13／16—22 条、O 第（四）—（九）、（十六）项全部读过。服务事项、收费项目与标准、分期、费用分担、统一收款、开票、变更结算、争议解决、双方签署日期要素齐备。风险条款只整理拟议约定，另签专门合同的提示保留。新增来源和差旅书面概算说明如上。 |
| fee-confirmation.json（27 个顶层字段） | 已改 | 同组法律来源。载原委托合同、项目／金额／计算依据、实收与待收、开票资料、差异、双方签署。未把发票当然当收款，也未把确认书当新授权；补 30% 与现行分段规则关系。 |
| 两份收费 DOCX 格式要素 | 正确 | 读取 OOXML 正文：双方主体、范围／原合同、费用表、收款账户、付款／开票、签署人及日期占位符与 JSON 对应。它们是律师服务合同／收费确认文书，不属于最高法诉讼文书统一样式强制范围，未虚构法院指定样式或签署审批。元数据调整无需 DOCX 重生成。 |

### 8.2 guidance.ts 已落地的静态数据修正

本轮已直接修正任务范围内的收费静态法源、notes及效力描述，未修改业务逻辑；实际变更如下：

| 定位 | 原值／问题 | 实际新值 |
| --- | --- | --- |
| CN-34 notes | “本次未取得”无本轮时间定位 | 加 `截至2026年12月6日`，明确地方具体条号及完整版本待核，仍不采信非官方转载。 |
| CN-44 url | www 域直接下载本次失败 | 改本次实际成功下载的官方 `static-www.szlawyers.com` PDF。 |
| CN-44 basis | 仅列全国意见 | 保留全国意见，增加广东指引第 17（二）、18、19、29 条，article 标明“后续效力待核”。 |
| CN-44 notes | “全文不可访问，地方具体条号待核” | 记录已读官方扫描、2023-08-22 印发、准确分段条号；明确第 29 条三年试行，未找到续期／替代依据，截至本轮继续效力存疑；2026-04-23 备案通知不能单独证明三年后继续有效；展示数字继续来自国家意见。 |
| national.notes | “司法部原页本次检索可读” | “司法部原发布页本次直接读取未成功；完整条文已通过会宁县司法局官方转载核验”，保留既有镜像常量。 |
| 收费变更及费用归属 basis | 第 16、17、18、19、21、22 条 | 补第 20 条。 |
| 收费变更及费用归属 notes | 未明示差旅概算书面要求 | 增加双方协商一致并签字确认概算、确需变更时事先书面同意。 |

`BillingBasis` 仍为 `{ law: string; article: string; url: string }`，`BillingGuidance` 的已有结构未改；所有法律数据层级保留 `draft`。未改 tiers、禁用名单、case/default 分支、函数签名、导入、计算与保存逻辑。此部分无需新增 JSON、入口注册或后续集成代码块。

## 9. 本次提交文件清单

每个文件单列一句用途；仅列实际变化，未修改的核对对象仍在前述清单中。

| 文件 | 变更说明 |
| --- | --- |
| `apps/server/resources/lexorder/arbitration-institutions.json` | 修正上海仲裁范围、南京/安庆全文链接及淮北动态入口说明，保留4项现行全文待核。 |
| `apps/server/resources/lexorder/review-packs/data-processing.json` | 升至1.0.1并追加本轮核验履历；保留经核对正确的全部问题与法条。 |
| `apps/server/resources/lexorder/review-packs/employment-contract.json` | 升至1.0.1并追加本轮核验履历；保留经核对正确的全部问题与法条。 |
| `apps/server/resources/lexorder/review-packs/equity-transfer.json` | 升至1.0.1并追加本轮核验履历；更新本包民法典引用的官方来源和版本显示。 |
| `apps/server/resources/lexorder/review-packs/lease.json` | 升至1.0.1并追加本轮核验履历；更新本包民法典引用的官方来源和版本显示。 |
| `apps/server/resources/lexorder/review-packs/loan-and-security.json` | 升至1.0.1并追加本轮核验履历；更新本包民法典引用的官方来源和版本显示。 |
| `apps/server/resources/lexorder/review-packs/sales-contract.json` | 升至1.0.1并追加本轮核验履历；更新本包民法典引用的官方来源和版本显示。 |
| `apps/server/resources/lexorder/templates/_build/build_billing_templates.py` | 同步现行收费法源、差旅概算说明与两份收费模板的核验notes。 |
| `apps/server/resources/lexorder/templates/_build/build_contentb_administrative.py` | 同步2026行政复议条例及官方示范文本来源和申请信息说明。 |
| `apps/server/resources/lexorder/templates/_build/build_contentb_enforcement.py` | 为执行异议之诉增加可选证人字段和正文段落。 |
| `apps/server/resources/lexorder/templates/_build/build_p11arb_templates.py` | 同步仲裁裁决摘要等元数据和18份案由草稿的来源、疑点及单位签署文案。 |
| `apps/server/resources/lexorder/templates/_build/build_templates.py` | 同步通用民事元数据及文书要素，并仅在起诉/答辩路径传入新的单位签署文案。 |
| `apps/server/resources/lexorder/templates/administrative-complaint.json` | 补行政复议实施条例30、31、77条及复议前置边界。 |
| `apps/server/resources/lexorder/templates/administrative-reconsideration-application.json` | 补2026实施条例、身份/送达要素和可核验的2025示范文本来源。 |
| `apps/server/resources/lexorder/templates/arbitration-application.json` | 更新可读仲裁法来源并补保全、组庭的条号。 |
| `apps/server/resources/lexorder/templates/arbitration-defense.json` | 更新可读仲裁法来源并补保全依据。 |
| `apps/server/resources/lexorder/templates/arbitration-non-enforcement-application.docx` | 增加裁决主要内容及生效日期段落。 |
| `apps/server/resources/lexorder/templates/arbitration-non-enforcement-application.json` | 补裁决主要内容与生效日期及相应仲裁法依据。 |
| `apps/server/resources/lexorder/templates/arbitration-set-aside-application.docx` | 增加裁决主要内容及生效日期段落。 |
| `apps/server/resources/lexorder/templates/arbitration-set-aside-application.json` | 补司法审查身份、裁决内容与生效日期、附件形式要素及官方样式来源。 |
| `apps/server/resources/lexorder/templates/civil-appeal.docx` | 同步原审诉讼地位及其他原审当事人的正文标题。 |
| `apps/server/resources/lexorder/templates/civil-appeal.json` | 补原审地位与必要共同诉讼人分类，并允许全部上诉情形下被上诉人列表为空。 |
| `apps/server/resources/lexorder/templates/civil-complaint-construction.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-complaint-construction.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-complaint-credit-card.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-complaint-credit-card.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-complaint-divorce.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-complaint-divorce.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-complaint-elements.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-complaint-elements.json` | 补法定代理和单位签署说明，保留既有字段；同步经核对的通用民事文书填写要求。 |
| `apps/server/resources/lexorder/templates/civil-complaint-finance-lease.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-complaint-finance-lease.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-complaint-financial-loan.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-complaint-financial-loan.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-complaint-house-lease.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-complaint-house-lease.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-complaint-house-sale.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-complaint-house-sale.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-complaint-labor.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-complaint-labor.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-complaint-loan.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-complaint-loan.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-complaint-property-services.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-complaint-property-services.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-complaint-sale.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-complaint-sale.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-complaint-traffic-accident.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-complaint-traffic-accident.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-complaint.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-complaint.json` | 补法定代理和单位签署说明，保留既有字段；同步经核对的通用民事文书填写要求。 |
| `apps/server/resources/lexorder/templates/civil-defense-construction.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-defense-construction.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-defense-credit-card.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-defense-credit-card.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-defense-divorce.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-defense-divorce.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-defense-elements.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-defense-elements.json` | 补法定代理和单位签署说明，保留既有字段；同步经核对的通用民事文书填写要求。 |
| `apps/server/resources/lexorder/templates/civil-defense-finance-lease.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-defense-finance-lease.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-defense-financial-loan.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-defense-financial-loan.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-defense-house-lease.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-defense-house-lease.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-defense-house-sale.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-defense-house-sale.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-defense-labor.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-defense-labor.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-defense-loan.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-defense-loan.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-defense-property-services.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-defense-property-services.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-defense-sale.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-defense-sale.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-defense-traffic-accident.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-defense-traffic-accident.json` | 补法定代理和单位签署说明，保留既有字段；明确具体案由官方附件逐栏对应待核。 |
| `apps/server/resources/lexorder/templates/civil-defense.docx` | 将民事文书落款明确为自然人签名、单位盖章并由法定代表人或主要负责人签名。 |
| `apps/server/resources/lexorder/templates/civil-defense.json` | 补法定代理和单位签署说明，保留既有字段；同步经核对的通用民事文书填写要求。 |
| `apps/server/resources/lexorder/templates/enforcement-objection-complaint.docx` | 增加可选证人信息段落。 |
| `apps/server/resources/lexorder/templates/enforcement-objection-complaint.json` | 补证人姓名、住所、联系方式与待证事实的可选字段。 |
| `apps/server/resources/lexorder/templates/engagement-agreement.json` | 补律师法28条、收费办法20条及差旅概算书面约定说明。 |
| `apps/server/resources/lexorder/templates/fee-confirmation.json` | 补现行律师法及差旅条款，并说明旧30%与现行风险代理分段限制的关系。 |
| `apps/server/resources/lexorder/templates/labor-arbitration-application.json` | 补办案规则29条身份信息及劳动争议调解仲裁法53条免费依据。 |
| `apps/server/resources/lexorder/templates/legal-representative-certificate.docx` | 将联系行明确为联系地址及电话。 |
| `apps/server/resources/lexorder/templates/legal-representative-certificate.json` | 补联系地址电话和法定代表人登记、变更及新证明的边界说明。 |
| `apps/server/resources/lexorder/templates/power-of-attorney.json` | 补委托人与代理人身份、资格材料、一至二人及逐项特别授权说明。 |
| `apps/server/resources/lexorder/templates/property-preservation-application.docx` | 增加可选委托诉讼代理人段落。 |
| `apps/server/resources/lexorder/templates/property-preservation-application.json` | 补诉前样式、双方送达地址、请求期限、紧急性及可选代理人说明。 |
| `apps/server/src/lexorder/billing/guidance.ts` | 仅修正收费依据、来源URL、差旅概算说明和地方效力notes，保持所有计算及控制流。 |
| `docs/lexorder/review/VERIFY-CT.md` | 汇总61份模板、17项规则、63栏审阅引注及全国/四地收费规则的逐项结论、官方证据、疑点和复核记录。 |


## 10. 两轮复查与生成记录

**第一轮：法律与格式逐项核对。** 阅读任务、registration-points及P2/P4/P5/P5C/P6集成说明，核对既有drafting、review-pack、arbitration、billing数据契约与案件预填、法域、期限及金额接口。对61份模板的全部`sources`、15个目录条目/17项规则、6包63栏151引用及billing范围逐项查官方原文与样式，区分通过、公布、施行、历史版本和现行性证据。必要格式通过JSON字段、生成数据和DOCX正文静态阅读相互对照。

**第二轮：差异、契约与生成物复查。** 通读全部改动及官方原文，按既有严格schema检查字段名称、层级、类型、`required`、来源结构、版本和`draft`；交叉复查民事及仲裁文书。该轮进一步发现并修复：执行异议之诉证人信息缺口、均为上诉人时的空被上诉人列表、财产保全送达地址提示，以及28份民事落款与新增单位签署说明不一致。

生成只使用仓库`templates/_build`既有生成器及定向工厂。有正文变化的34份DOCX分别是28份民事起诉/答辩、民事上诉状、法定代表人证明、财产保全、执行异议之诉、撤裁、不予执行。对比原、新OOXML，变化均限`word/document.xml`中的预期签署文字、标题或新增可选段落；没有非预期文档属性、样式或媒体变化。其余27份DOCX无正文变化，不把元数据更新包装成二进制修改。

遵守任务单：**没有运行任何测试，包括单个测试；没有运行应用构建、实际文书填充或Word/WPS排版验证。** 本轮没有新增TypeScript文件，故无“仅检查自己的新TS文件”的typecheck对象；既有`guidance.ts`仅法律静态数据改动。JSON读取和OOXML读取用于盘点、编辑与人工审阅，不构成应用运行验证。未改期限算法、金额算法、AI标识处理、路由、入口、国际化或`registration-points.md`。

## 11. 我替你做的决定

1. 以2026-12-06为核对日，使用已经生效的2026年律师法、行政复议实施条例及行政诉讼起诉期限解释，不因旧知识或历史样式回退条号。仲裁新法三个月撤裁与跨生效日案件的具体适用分开，保留原有过渡提示。
2. 法律条文与模板必要要素能确认的直接修正；不能取得当前官方全文或续期依据的明确写`notes`或保留`currentVersionVerified: false`。没有虚构规则版本或通过日期。
3. 不能读原页面时使用实际可读的官方全文或官方完整转载；原页面本轮打不开不等于认定其永久失效。对只有公告或新闻的来源，只用来支持存在性/发布日期，不用来证明整份规则全文现行。
4. 保留现有资源接口和字段键。裁决摘要、证人及财产保全代理栏均使用现有数据驱动字段类型和占位语法；民事上诉的`thirdParties`内部键仍保留，中文标签涵盖原审其他当事人，实际诉讼地位须按材料填写。
5. 对收费范围的静态依据和notes直接写回`guidance.ts`，属于任务指定“计费相关规则”的数据修复；不新增法定禁止之外的门槛，也不改计算逻辑。审阅包只做引用核验与版本履历更新，不扩展为自动合法性裁断引擎。
6. 云端普通Git克隆缺少GitHub认证，按任务单第8项使用GitHub插件读取完整目标快照并直接提交main；提交以最新远端树为基底、使用分支头匹配的非强制更新，保留并行任务改动。不推送本地临时快照历史，不建分支、不建PR。

## 12. 尚存疑点与集成者摘要

| 尚存疑点 | 已完成的处理 | 后续需要的证据或动作 |
| --- | --- | --- |
| 24份具体案由模板与2025官方完整附件的逐栏对应；买卖/借贷/劳动的既有页码定位 | 通知、一般法定要素和实体法条已核；24份notes明确附件不可读、逐栏待核，维持draft。 | 取得最高法完整附件或受诉法院现行分份表格后逐页核对；不能以本报告替代法院实际收件格式要求。 |
| 武汉、成都、合肥、西安4项现行仲裁规则全文 | 保留false及已知证据边界；未冒用活动通知或旧汇编证明现行全文。 | 从各机构获得带施行/过渡条款的官方完整文本。 |
| 淮北动态劳动仲裁入口 | 数据标待核线索，未作为合肥等地区的受理入口。 | 能读取具体事项页后核其地区归属、材料与受理条件。 |
| 安徽收费指引完整原文 | 官方访谈/司法部报道证明存在；notes保留全文与条号待核。 | 取得省律协公开完整原文及当前版本。 |
| 广东三年试行后的继续效力 | 已取得并目视核对扫描全文；明确第29条试行期限及续期证据不足。 | 取得延长、修订、替代或失效的官方决定，不能单靠2026年4月备案附件认定12月仍有效。 |
| 浙江指引第19条与全国婚姻继承风险代理禁用范围的关系 | 保留适用解释疑点，不据该地方条文自动放行。 | 由适用地主管机关/专业使用者核对具体业务范围与现行解释。 |

本轮**没有需要下一轮修改共享入口的代码块，也无需新增注册或路由**。集成者应将JSON、34份同步DOCX及5个生成脚本作为同一版本保留；审阅库内置包版本为1.0.1，沿用已有版本导入机制。既有保存草稿不会由本报告追溯补齐事实，新增裁决摘要等内容应按当前模板及真实材料填写。上述未解决项属于已完成核验后明确保留的证据缺口，均已进入相关数据或本报告；没有停在某一未开始的子项。
