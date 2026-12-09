# Tabular Review

Open in Lexorder: [Tabular Review settings](legalwork://app/settings/tabular-review), [Workflows](legalwork://app/workflows).

A Tabular Review applies the same questions to a collection of documents. Documents form the rows; questions form the columns. The native project page saves the table, answers and evidence so you can reopen and continue it. Ask the assistant to use the bundled `start-tabular-review` skill to create a native review.

Review lists and cards appear and respond to hovering with the same gentle rhythm as Home, following your system's reduced-motion preference.

When you switch away and return to the same review in the same matter and window, unfinished editing forms, selected items and nested library windows stay available. An unconfirmed deletion window also returns to its current step; switching pages does not confirm the deletion. Choose **Cancel** to keep the review or **Delete** to confirm. Temporary action menus and dropdowns close when you leave. Unsaved form input is kept only for this window: save it before refreshing, closing the app or leaving the matter. Switching tools does not save it automatically.

## Create and run a review

1. Open the project's **Tabular Review** page and create a review, or ask the assistant to start a review of specific documents.
2. Add the source files. Check that they are the intended versions and belong to the right project.
3. Add questions as columns, or select a saved prompt set. Choose the expected answer type and clear instructions. For example, a yes/no question can ask whether an agreement permits assignment without consent; a text question can ask for the relevant wording.
4. Open review settings and check its mode and models. New reviews inherit **Settings > Tabular Review** defaults; an existing review keeps its own saved settings.
5. Start the review. Inspect document preparation, queued/active work and completed/error counts. The chat progress card opens the same saved review.
6. Open a result cell and its source evidence. Use table search and **Filter & sort** to narrow documents, answers or statuses. A plausible answer still needs review against its source.

## Modes and model settings

| Mode | What runs |
| --- | --- |
| Only JEV | Supported yes/no and fixed-choice decisions. Text extraction, arbitrary numbers and free-text explanations are not supported in this mode. |
| JEV + LLM | JEV handles supported decisions; the selected language model handles text questions. |
| Only LLM | The selected language model handles every question. |

Choose the JEV and/or LLM models required by the mode. The minimum answer probability determines when a decision needs attention. Missing models and incompatible questions produce an error rather than silently switching provider or region. **Use recommended defaults** restores the app's automatic choices for new reviews. These settings differ from the ordinary chat model.

## Evidence, OCR and incomplete answers

Scanned PDFs and images need document recognition. **Settings > AI Providers > Document recognition providers (OCR)** controls the recognizer. Preparation errors are distinct from an answer that found no relevant provision.

**Not found** is a completed absence result; **Needs review**, an error, an empty cell and a stale answer have different meanings. None should be silently counted as a negative answer or zero. JEV probabilities do not imply a supporting quotation exists. Where quotations are supplied, inspect the cited page and highlighted region. The source viewer's **Layout** control shows detected regions and reading order when available; detection is not proof that handwritten amendments or complex tables were understood.

Changing a source, question or model can mark previous answers out of date. Recheck the affected cells. Source-hash errors mean the evidence refers to another version, so open/reprepare the correct source instead of relying on old coordinates.

## Stop, continue and retry

Stopping preserves completed cells. **Continue review** resumes unfinished work. **Retry failed cells** retries errors while preserving other results. Explicit cell/document reruns and **Rerun all** replace the selected results. After an interrupted runtime, inspect the saved state and continue deliberately; recovery does not automatically start paid inference.

In a shared project, a review running on a colleague's computer is watched rather than run again locally. Its referenced documents are included when reviews are shared. See [Project sharing](projects-sharing.md).

## Matter scope in a review and its report

Before starting, check the project's forum, governing law, comparative-law references and legal as-of date. **Start**, **Continue review** and an explicit rerun record the matter values at the start of that run. Every answer retains the values used for its own execution, so a later partial rerun can leave earlier answers with an earlier scope. Review the report's **Matter legal context** section and the export's provenance manifest when relying on the results.

The legal as-of date is separate from the time the app captured the values. Unset values remain **Pending confirmation**; older results with no saved scope say **Not recorded**. Contract wording, keywords and a chosen-law clause are extracted as source content and do not set the matter's law or fill missing contract terms. A Chinese prompt's legal references can differ from the matter's governing law; the report preserves both scopes. Legal judgments that need unrecorded procedural facts or rules remain pending confirmation, while source-text extraction can continue.

For a small due diligence task using only an LLM and supplied PDFs, the assistant can prepare the native report directly from completed review answers with saved page quotations. A SystemOne corpus job is not required. Preparation rechecks the source files and saved quotations, and the Word builder checks them again before saving under the project's **reports** folder. Unfinished answers and unsupported findings remain outstanding. Task attachments use the frozen copy from that run, so a later same-named attachment does not replace the report's source. If a source has changed, rerun the affected review before preparing the report again.

## Reuse questions

In **Workflows > Review prompts**, choose **Sets** or **All prompts**. Create questions, combine them into a set, or copy a built-in entry before customizing it. Editing a saved prompt creates a new version; existing reviews keep their copied questions. The ordinary list includes built-in, saved personal and currently authorized Team entries. Sharing a set does not share the reviewed matter documents.

Use **Applicable jurisdiction** to the right of the Workflows / Review prompts / Skills tabs. The same selection remains when you switch tabs. Review sets and **All prompts** share the original search and source filters, together with the jurisdiction filter. Search and counts include only the available entries. A question used by sets from several jurisdictions can appear under each declared scope; the total counts that question once. **General** means a document-oriented task without a particular jurisdiction. **Unspecified** retains older and personal entries whose scope was not declared. Zero-count jurisdictions remain selectable. Neither the interface language nor the language of a question determines its jurisdiction, and filtering does not change the matter or install anything.

To discover bundled sets, choose **Add > Bundled catalog**, then open the required original to inspect its questions, legal sources and review notes. Uninstalled originals do not appear in the ordinary search or jurisdiction counts. Closing the catalog preserves the original search and filters and returns focus to **Add**. **Add > Team catalog** shows what your firm offers; choose **Add** for an optional entry to make it available. An administrator's currently authorized shared entries are already available in the Team source filter.

Built-in English and German extraction and triage questions are labelled **General** because they ask what the document says. Their classification answers are not legal conclusions. The six bundled Chinese sets declare Mainland China and remain **Draft**: sales contracts, loans and security, employment contracts, equity transfers, leases and data processing. These statements describe provenance and limits, not a completed legal-applicability audit.

In the original's preview, choose **Add to prompt library**. The personal copy then appears in the ordinary list. The column picker has its own **Bundled catalog** button: add the chosen original there, then select the returned personal set and choose **Add set**. The review uses that personal entry's ID and version; viewing an original cannot run it. **Use personal copy** reuses an existing copy, **Add this item again** deliberately restores a removed one, and **Import new version as copy** keeps an older version separate. Starting the app or changing filters does not restore deleted copies or overwrite edits. Existing reviews retain the exact questions and library version copied into them. If adding a set fails, the preview shows the error and the review stays unchanged.

When editing a personal prompt or set, expand **Description and tags (optional)** to declare **Scope type**, select one or more jurisdictions when needed, and explain its purpose and limits. Leaving a legacy entry **Unspecified** keeps it available. A declaration does not approve the contents, translate them or change the project's law. In a review's library dialog the jurisdiction filter starts with the page's selection and can be changed for that selection alone.

Related: [Workflows](skills-workflows.md), [Models and OCR](models-fusion.md), [Files](files-documents.md).

A Chinese interface requests Chinese library content. The six shipped mainland prompt sets are labeled with their actual Chinese language. Originals available only in English or German remain in the catalog with that actual language; an English fallback is identified per entry.
