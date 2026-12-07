# Lexorder mainland matter tools

Select the intended project before using matter tools. The project's forum and governing-law settings are independent of the interface language. Mainland templates and legal sources remain Chinese even when the interface is English; a content-language note identifies this.

In **Settings → Customization → Common practice region**, select and save the region used for research outside a matter. A new-matter form starts with the forum unset; **Use common region** is optional, and governing law is selected independently. Existing matters keep their own context. Shared remote tokens cannot identify an individual, so they show the server's organization or edition suggestion and explain why personal saving is unavailable.

The legal resource and document pickers use the actual bundled catalogs, support a temporary region or **View all**, and explain missing text or formats. Chinese assistant skills and workflows are optional originals in the existing Skills and Workflows libraries. Preview and explicitly install them; edited or removed personal copies are preserved. **Generate factual chronology** and **Check document citations** reuse the matter services and the existing task start dialog. Completing a run does not automatically complete its task.

| Entry | Operation | Detailed Chinese guide |
| --- | --- | --- |
| Project Home → jurisdiction badge / case details | Set the forum, governing law, parties, court, cause, region and received date. Review existing deadline candidates after a forum change. | [Case context](01-jurisdiction.md) |
| Project chat → deadline calculation; Project Home → deadline candidates | Ask the assistant to calculate a candidate, inspect its rule and date basis, and register it in Calendar. Imported mainland calendars use China time when no explicit timezone is provided. | [Deadlines](03-deadlines.md) |
| Project Home → document template | Choose a mainland template, fill fields, and generate a draft. The assistant's drafting/restyling tools use the same service and attach the required generated-content mark. | [Drafting and marks](05-drafting.md) |
| Project Home → 受理机关; case details → 程序类型 | Record a commercial or labor arbitration matter, select or enter its institution and rules, and use the matching draft templates. | [Arbitration](18-arbitration.md) |
| Project Home → Evidence catalog | Save an ordered material list and generate matching Word/PDF documents. | [Evidence catalog](evidence-catalog.md) |
| Review library → import review pack | Import a pack, inspect its contents and use its prompts in reviews. Settings → Customization also lists installed packs. | [Review packs and sources](06-reviews-research.md) |
| Settings → Customization → research sources | Inspect the enabled mainland source directory and configure available research connections. Existing upstream sources and connectors remain available. | [Research](06-reviews-research.md) |
| Project chat → Cite check | Extract and verify citations from the selected session, inspect source/version/quote results and export the report. The bundled library describes its coverage; missing material is reported rather than inferred. | [Citation verification](07-cite-check.md) |
| Project chat → Cite check → 打开核引工作屏 | Read the saved document beside citation results, record lawyer marks and notes, reopen the same session and export a Word or Excel checklist. | [Citation workbench](16-engine-workbench.md) |
| Navigation rail → SMS inbox | Paste or import court messages, review parsed candidates, select a matter and record delivery information. Project Home also opens SMS import for the current matter. | [SMS and delivery](08-sms-service.md) |
| Navigation rail → matter ledger | Inspect and filter matter fields, import CSV or Excel files, and export the ledger. Clicking a matter opens its project. | [Ledger](09-ledger-watch.md) |
| Navigation rail → Today; Project Home → delivery and feed panels | Inspect deadlines and recorded delivery/case changes. Settings → Customization configures tracking/research service credentials; external requests use those services when enabled. | [Today and watch](09-ledger-watch.md) |

| Project Home → jurisdiction badge / Case card; project sharing → Project details | Set separate forum, multiple governing laws and comparison jurisdictions; use firm defaults for new matters; synchronize case metadata and download a read-only case card. | [Jurisdictions and sync](19-jurisdictions-sync.md) |
| Settings → Customization → Firm OA | Configure the OA address, authentication and mapping; push or pull matters, associate unmatched records and resolve field conflicts. | [OA setup and sync](21-oa.md) |

Assistant tools are scoped to the current session/project using the existing access rules. These entries are available in the integrated trial; their GUI, external-service and legal-content acceptance remains separate from typechecking and packaging.

- [人民币计费、发票与收费台账](../user-guide-zh/14-billing.md)：四种收费约定、累计应收、中文账单、发票记录、收退款分配及账龄。
