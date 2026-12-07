# Lexorder mainland matter tools

Select the intended project before using matter tools. The project's forum and governing-law settings are independent of the interface language. Mainland templates and legal sources remain Chinese even when the interface is English; a content-language note identifies this.

First launch offers **Connect a model → Usual practice region → Choose WPS or Word**, with model and Office setup available later. **Help > Open practice matter** reopens the same writable synthetic copy without changing a saved personal region. **Help > Initial setup** reviews the three steps; region changes require **Save and continue**. Actual tool permissions and host connections remain separate. See [first setup and practice](getting-started.md).

In **Settings → Customization → Common practice region**, select and save the region used for research outside a matter. A new-matter form starts with the forum unset; **Use common region** is optional, and governing law is selected independently. Existing matters keep their own context. Shared remote tokens cannot identify an individual, so they show the server's organization or edition suggestion and explain why personal saving is unavailable.

The legal resource and document pickers use the actual bundled catalogs, support a temporary region or **View all**, and explain missing text or formats. Chinese assistant skills and workflows are optional originals in the existing Skills and Workflows libraries. Preview and explicitly install them; edited or removed personal copies are preserved. **Generate factual chronology** and **Check document citations** reuse the matter services and the existing task start dialog. Completing a run does not automatically complete its task.

| Entry | Operation | Detailed Chinese guide |
| --- | --- | --- |
| Project → 办案工具 → jurisdiction badge / case details | Set the forum, governing law, parties, court, cause, region and received date. Review existing deadline candidates after a forum change. | [Case context](01-jurisdiction.md) |
| Project chat → deadline calculation; Project Home → deadline candidates | Ask the assistant to calculate a candidate, inspect its rule and date basis, and register it in Calendar. Imported mainland calendars use China time when no explicit timezone is provided. | [Deadlines](03-deadlines.md) |
| Project → 办案工具 → 起草法律文书 | Choose a mainland template, fill fields, and generate a draft. The assistant's drafting/restyling tools use the same service and attach the required generated-content mark. | [Drafting and marks](05-drafting.md) |
| Project → 办案工具 → 受理机关; case details → 程序类型 | Record a commercial or labor arbitration matter, select or enter its institution and rules, and use the matching draft templates. | [Arbitration](18-arbitration.md) |
| Project → 办案工具 → 整理证据目录 | Save an ordered material list and generate matching Word/PDF documents. | [Evidence catalog](evidence-catalog.md) |
| Review library → import review pack | Import a pack, inspect its contents and use its prompts in reviews. Inspect installed packages under Settings → Integrations → Installed. | [Review packs and sources](06-reviews-research.md) |
| Wiki → 法律资料; Settings → Integrations → Legal databases | Browse actual regional resources and coverage, change this action's scope or view all. Commercial source setup uses the same saved login record and returns to the source filters. | [Research](06-reviews-research.md) |
| Project → 办案工具 → 核对文书引文 / chat bottom tool menu | Extract and verify citations from the selected session, inspect source/version/quote results and export the report. The bundled library describes its coverage; missing material is reported rather than inferred. | [Citation verification](07-cite-check.md) |
| Project → 办案工具 → 核对文书引文 / chat bottom tool menu → 打开核引工作屏 | Read the saved document beside citation results, record lawyer marks and notes, reopen the same session and export a Word or Excel checklist. | [Citation workbench](16-engine-workbench.md) |
| Project → 办案工具 → 整理法院短信 | Paste the source message, confirm its final matter, review delivery facts and explicitly register a supported candidate. The same tool opens from a case card or the chat tool menu. | [SMS and delivery](08-sms-service.md) |
| Back Office → More → Case ledger | Inspect and filter matter fields, import CSV or Excel files, and export the ledger. Clicking a matter opens its project. | [Ledger](09-ledger-watch.md) |
| Navigation rail → Today; Project Home → delivery and feed panels | Inspect recorded deliveries and changes for the selected matter. Configure vendors independently in Integrations → 快递查询 or 涉诉查询. Automatic queries require separately saved matter grants for 快递鸟 or 元典; 快递 100 is manual only. | [Today and watch](09-ledger-watch.md) |

| Project → 办案工具 → jurisdiction badge / Case card; project sharing → Project details | Set separate forum, multiple governing laws and comparison jurisdictions; use firm defaults for new matters; synchronize case metadata and download a read-only case card. | [Jurisdictions and sync](19-jurisdictions-sync.md) |
| Settings → Integrations → 案件同步 → 律所 OA; Back Office → More → 律所 OA 案件同步 | Save the connection and schedule in Integrations. Choose matters, push or pull, associate records and resolve conflicts in Back Office; 返回原位置 returns to the original page. | [OA setup and sync](21-oa.md) |
| Settings → Integrations → Communication → 飞书 / 钉钉 / 企业微信 → 企业应用; Project Home → 企业自建应用 | Save supported platform settings, then choose 选择事项同步 in the matter. Select one registered item, write type and target, and confirm with 确认同步这一项. Changed items or settings require a fresh preview. | [Enterprise apps](../user-guide-zh/24-im-apps-connected.md) |
| Settings → AI Providers → 下载与离线导入; Privacy → 数据去向; Billing settings → Firm billing and payment account | Configure model file sources, inspect data destinations and save the firm's billing details in their related settings. | [Models](../user-guide-zh/02-models.md), [Data](../user-guide-zh/10-destinations.md), [Billing](../user-guide-zh/14-billing.md) |
| Settings → Secrets → Lexorder engine; Advanced → Enable Lexorder engine | Inspect installation and usage status; use Advanced for manual control. An unset server preference defaults to enabled, explicit disabling is preserved, and actual installation is still required. | [Engine](../user-guide-zh/16-engine-workbench.md) |

Assistant tools are scoped to the current session/project using the existing access rules. External services require the configured accounts, permissions and available endpoints; source and full-text access remain subject to the provider's actual rights.

- [人民币计费、发票与收费台账](../user-guide-zh/14-billing.md)：四种收费约定、累计应收、中文账单、发票记录、收退款分配及账龄。
