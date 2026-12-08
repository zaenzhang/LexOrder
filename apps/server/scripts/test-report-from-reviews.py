"""Regression checks for the single-call DD report builder."""
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
import re
import subprocess
import sys
from zipfile import ZipFile
from docx import Document

script = Path(__file__).resolve().parents[1] / "resources/core-opencode/skills/docx-edit/assets/report-from-reviews.py"
spec = importlib.util.spec_from_file_location("report_from_reviews", script)
helper = importlib.util.module_from_spec(spec)
spec.loader.exec_module(helper)


class ReportBuilderChecks(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.project = Path(self.directory.name)
        (self.project / "agreement.pdf").write_bytes(b"original source")
        source_hash = hashlib.sha256(b"original source").hexdigest()
        self.save("evidence.json", {"document": "agreement.pdf", "sourceHash": source_hash,
                                   "passages": [{"page": 2, "text": "A share transfer requires lender consent."}]})
        self.packet = {"distinctDocuments": 1, "openDocuments": 1, "openCells": 2,
                       "measuredFields": {"c_rows": 1, "c_open": 1},
                       "reviews": [{"unresolved": [{"sourceRef": "S00001", "column": "status", "status": "needs_review"}]}],
                       "sources": [{"ref": "S00001", "document": "agreement.pdf", "title": "Financing agreement",
                                    "sourceHash": source_hash, "evidenceFiles": ["evidence.json"]}]}
        self.draft = {"fields": {"executive_summary": "Obtain the lender's consent before completion.", "reviewed_files": 999,
                                 "unresolved_files": 0, "report_status": "Final", "c_rows": 99, "c_open": 0},
                      "findings": [{"title": "Lender consent", "severity": "High", "impact": "Consent is required for the proposed transfer.",
                                    "action": "Obtain written consent.", "owner": "Seller", "timing": "Before completion",
                                    "citations": [{"sourceRef": "S00001", "page": 2, "quote": "A share transfer requires lender consent."}]}]}
        template = Document()
        template.add_paragraph("{{executive_summary}}")
        template.add_paragraph("{{scope_description}}")
        template.add_paragraph("{{report_status}}: {{reviewed_files}} reviewed; {{unresolved_files}} open; {{c_rows}} / {{c_open}}.")
        for tokens in [["sev", "finding", "action"], ["rid", "risk_finding", "risk_source", "risk_action"],
                       ["aid", "action_timing", "action_owner", "action_deliverable"]]:
            table = template.add_table(rows=2, cols=len(tokens))
            for cell, token in zip(table.rows[1].cells, tokens):
                cell.text = "{{" + token + "}}"
        template.sections[0].footer.paragraphs[0].text = "{{report_status}}"
        template.save(self.project / "template.docx")

    def save(self, path, value):
        (self.project / path).write_text(json.dumps(value, ensure_ascii=False), encoding="utf-8")

    def build(self):
        self.save("packet.json", self.packet)
        self.save("draft.json", self.draft)
        return helper.build(self.project, "packet.json", "draft.json", self.project / "template.docx", "reports/report.docx")

    def test_one_build_resolves_references_verifies_quotes_and_preserves_open_questions(self):
        result = self.build()
        self.assertEqual(result["verifiedCitations"], 1)
        self.assertEqual(result["openDocuments"], 1)
        doc = Document(self.project / "reports/report.docx")
        self.assertIn("Draft: 1 reviewed; 1 open; 1 / 1.", [p.text for p in doc.paragraphs])
        self.assertEqual(doc.sections[0].footer.paragraphs[0].text, "Draft")
        self.assertIn("Financing agreement (agreement.pdf), p. 2", doc.tables[1].rows[1].cells[2].text)
        unresolved = json.loads((self.project / "reports/report-support/unresolved.json").read_text())
        self.assertEqual(unresolved["openCells"], 2)

    def test_unsupported_quote_prevents_report_creation(self):
        self.draft["findings"][0]["citations"][0]["quote"] = "A transfer does not require consent."
        with self.assertRaisesRegex(ValueError, "source-support"):
            self.build()
        self.assertFalse((self.project / "reports/report.docx").exists())

    def test_bundled_general_template_builds_a_source_checked_report_without_fixed_classes(self):
        workflow = script.parents[2] / "workflow-assistant-due-diligence"
        layout = json.loads((workflow / "references/template-fields.json").read_text())
        template = workflow / "resources/DD-Report-Template.docx"
        def text_parts(path):
            with ZipFile(path) as archive:
                return "\n".join(archive.read(name).decode() for name in archive.namelist()
                                 if name.startswith("word/") and name.endswith(".xml"))
        original = text_parts(template)
        self.assertEqual(set(re.findall(r"\{\{([^}]+)\}\}", original)), set(layout["tokens"]))
        repeated = {token for tokens in layout["repeat_tables"].values() for token in tokens}
        self.draft["fields"] = {token: "Not applicable to the agreed scope." for token in layout["tokens"] if token not in repeated}
        self.draft["fields"].update(matter_name="Property financing review", client_name="Example Property Fund",
                                    executive_summary="Obtain the lender's consent before completion.")
        self.packet["measuredFields"] = {"reviewed_files": 1, "unresolved_files": 1}
        self.save("packet.json", self.packet)
        self.save("draft.json", self.draft)
        result = helper.build(self.project, "packet.json", "draft.json", template, "reports/property-report.docx")
        self.assertEqual(result["verifiedCitations"], 1)
        rendered = text_parts(self.project / "reports/property-report.docx")
        self.assertNotIn("{{", rendered)
        self.assertNotRegex(rendered.lower(), r"saas|customer-agreements|shareholder resolutions|acquisition")
        self.assertIn("Property financing review", rendered)
        self.assertEqual(text_parts(template), original)

    def test_native_mixed_execution_contexts_survive_draft_scope_and_reach_the_report_body(self):
        de = "Matter legal context / 本案法域（执行时记录）\nForum / 法院地：德国 (DE)\nGoverning law / 准据法：德国 (DE)"
        cn = "Matter legal context / 本案法域（执行时记录）\nForum / 法院地：中国内地 (cn-mainland)\nGoverning law / 准据法：待确认"
        old = "Matter legal context / 本案法域：Not recorded / 未记录。No current values have been backfilled / 未补写当前值。"
        self.packet["reviews"][0].update(reviewId="mixed", name="Synthetic mixed review", legalContextText=cn,
                                          executionContextText=[de, cn, old], executionContexts=[{"forum": "DE"}, {"forum": "cn-mainland"}, None],
                                          resultPrompts=[{"libraryId": "qa", "libraryVersion": "1", "question": "What was promised?"},
                                                         {"libraryId": "qa", "libraryVersion": "2", "question": "What was received?"}])
        prose = "Counsel's agreed scope remains here. Draft claims every result used the latest context."
        self.draft["fields"].update(scope_description=prose, legalContextText="Draft replacement must not become native scope.")
        plan, _, _ = helper.assemble(self.packet, self.draft)
        scope = plan["fields"]["scope_description"]
        self.assertTrue(scope.startswith(prose + "\n\nNative review legal context"))
        self.assertIn("Latest run context / 最近运行法域：\n" + cn, scope)
        for index, text in enumerate([de, cn, old]):
            self.assertIn("Saved-result context / 已保存结果法域 [" + str(index) + "]：\n" + text, scope)
        self.assertNotIn("Draft replacement", scope)
        self.build()
        body = "\n".join(p.text for p in Document(self.project / "reports/report.docx").paragraphs)
        self.assertIn(scope, body)
        self.assertIn("Question [0] · qa · 1\nWhat was promised?", body)
        self.assertIn("Question [1] · qa · 2\nWhat was received?", body)
        saved = json.loads((self.project / "reports/report-support/template-content.json").read_text(encoding="utf-8"))
        self.assertEqual(saved["fields"]["scope_description"], scope)

    def test_no_saved_results_remains_distinct_from_an_old_result_without_a_snapshot(self):
        native_latest = "Native latest run: CN mainland; governing law pending confirmation."
        native_old = "Native saved result: Not recorded / 未记录，未补写当前值。"
        self.packet["reviews"] = [
            {"reviewId": "old-result", "legalContextText": native_latest, "executionContextText": [native_old]},
            {"reviewId": "no-result", "legalContextText": native_latest, "executionContextText": []},
        ]
        plan, _, _ = helper.assemble(self.packet, self.draft)
        scope = plan["fields"]["scope_description"]
        old_section, no_result_section = scope.split("Review / 审查：no-result")
        self.assertIn("Saved-result context / 已保存结果法域 [0]：\n" + native_old, old_section)
        self.assertNotIn("[0]：\n" + native_latest, old_section)
        self.assertIn("No saved results / 尚无已保存结果。", no_result_section)
        self.assertNotIn("已保存结果法域 [0]", no_result_section)

    def test_legacy_packet_is_explicitly_unrecorded_without_using_structured_or_draft_values(self):
        self.packet["reviews"][0]["legalContext"] = {"forum": "DE"}
        self.draft["fields"].update(scope_description="Counsel's original prose.", legalContextText="Draft says CN mainland.")
        plan, _, _ = helper.assemble(self.packet, self.draft)
        scope = plan["fields"]["scope_description"]
        self.assertIn("原生执行法域未记录，不能用当前值补写。", scope)
        self.assertNotIn("DE", scope)
        self.assertNotIn("Draft says", scope)
        self.assertTrue(scope.startswith("Counsel's original prose."))

    def test_malformed_new_native_text_projection_is_rejected(self):
        for latest, executions in [(None, []), ("Native scope", "DE"), ("Native scope", [None]), ("", [])]:
            with self.subTest(latest=latest, executions=executions):
                self.packet["reviews"][0].update(legalContextText=latest, executionContextText=executions)
                with self.assertRaisesRegex(ValueError, "native report packet"):
                    helper.assemble(self.packet, self.draft)
        self.packet["reviews"][0].pop("executionContextText")
        self.packet["reviews"][0]["legalContextText"] = "Native scope"
        with self.assertRaisesRegex(ValueError, "native report packet"):
            helper.assemble(self.packet, self.draft)

    def test_changed_source_is_not_verified(self):
        (self.project / "agreement.pdf").write_bytes(b"changed source")
        with self.assertRaisesRegex(ValueError, "Source changed"):
            self.build()

    def test_separate_content_and_engine_roots_build_from_the_native_packet_and_frozen_source(self):
        content, engine = self.project / "documents", self.project / "engine"
        content.mkdir()
        engine.mkdir()
        frozen = ".legalwork/tasks/task/attachments/run/agreement.pdf"
        original = engine / frozen
        original.parent.mkdir(parents=True)
        original.write_bytes(b"original source")
        evidence = json.loads((self.project / "evidence.json").read_text())
        evidence["document"] = frozen
        (content / "evidence.json").write_text(json.dumps(evidence))
        self.packet["sources"][0]["document"] = frozen
        self.packet["storageRoots"] = {"contentRoot": str(content), "supportRoot": str(engine)}
        (content / "packet.json").write_text(json.dumps(self.packet))
        (content / "draft.json").write_text(json.dumps(self.draft))
        command = [sys.executable, str(script), "--project", str(content), "--support-root", str(engine),
                   "--packet", "packet.json", "--data", "draft.json", "--template", str(self.project / "template.docx"),
                   "--out", "reports/report.docx"]
        result = subprocess.run(command, cwd=engine, capture_output=True, text=True, check=True)
        self.assertEqual(json.loads(result.stdout)["verifiedCitations"], 1)
        self.assertTrue((content / "reports/report.docx").is_file())
        self.assertFalse((engine / "reports").exists())
        with self.assertRaisesRegex(ValueError, "supportRoot"):
            helper.build(content, "packet.json", "draft.json", self.project / "template.docx", "reports/wrong-root.docx")
        # A same-named content file must never replace a changed frozen original.
        shadow = content / frozen
        shadow.parent.mkdir(parents=True)
        shadow.write_bytes(b"original source")
        original.write_bytes(b"changed frozen original")
        with self.assertRaisesRegex(ValueError, "Source changed"):
            helper.build(content, "packet.json", "draft.json", self.project / "template.docx", "reports/changed.docx", engine)
        self.assertFalse((content / "reports/changed.docx").exists())

    def test_aggregate_finding_cannot_hide_an_uncited_affected_source(self):
        second = {**self.packet["sources"][0], "ref": "S00002", "document": "second.pdf"}
        self.packet["sources"].append(second)
        self.draft["findings"][0]["affectedSources"] = ["S00001", "S00002"]
        with self.assertRaisesRegex(ValueError, "source-support"):
            self.build()

    def test_unknown_reference_and_output_boundary_are_rejected(self):
        self.draft["findings"][0]["citations"][0]["sourceRef"] = "invented"
        with self.assertRaisesRegex(ValueError, "source"):
            self.build()
        with self.assertRaisesRegex(ValueError, "inside the project"):
            helper.project_file(self.project, "../outside.json")

    def test_supporting_directory_cannot_escape_the_project_through_a_symlink(self):
        with tempfile.TemporaryDirectory() as outside:
            (self.project / "reports").mkdir()
            (self.project / "reports/report-support").symlink_to(outside, target_is_directory=True)
            with self.assertRaisesRegex(ValueError, "inside the project"):
                self.build()
            self.assertEqual(list(Path(outside).iterdir()), [])

    def test_a_draft_can_have_no_material_findings_without_clearing_open_decisions(self):
        self.draft["findings"] = []
        result = self.build()
        self.assertEqual(result["verifiedCitations"], 0)
        self.assertEqual(result["openDocuments"], 1)

    def test_an_empty_prose_stub_cannot_be_delivered_as_a_completed_report(self):
        self.draft["fields"]["executive_summary"] = "  "
        with self.assertRaisesRegex(ValueError, "executive summary"):
            self.build()
        self.assertFalse((self.project / "reports/report.docx").exists())

    def test_supporting_files_cannot_escape_through_a_symlink(self):
        with tempfile.TemporaryDirectory() as outside:
            audit = self.project / "reports/report-support"
            audit.mkdir(parents=True)
            (audit / "findings.json").symlink_to(Path(outside) / "findings.json")
            with self.assertRaisesRegex(ValueError, "inside the project"):
                self.build()
            self.assertEqual(list(Path(outside).iterdir()), [])

    def test_group_citations_expand_800_sources_without_model_generated_id_lists(self):
        base = self.packet["sources"][0]
        self.packet["sources"] = [{**base, "ref": "S" + str(i), "document": str(i) + ".pdf"} for i in range(800)]
        self.packet["reviews"] = [{"reviewId": "customers", "rows": [
            {"sourceRef": source["ref"], "answers": [{"column": "consent", "accepted": True, "value": "Yes"}]}
            for source in self.packet["sources"]]}]
        self.draft["findings"][0]["citations"] = []
        self.draft["findings"][0]["citationGroups"] = [{"reviewId": "customers", "column": "consent", "values": ["Yes"], "page": 2,
                                                       "quote": "A share transfer requires lender consent."}]
        plan, register, _ = helper.assemble(self.packet, self.draft)
        self.assertEqual(len(register["findings"][0]["citations"]), 800)
        self.assertEqual(len(register["findings"][0]["affected_files"]), 800)
        self.assertLess(len(plan["tables"][1]["rows"][0]["risk_source"]), 400)

    def test_native_group_never_expands_uncertain_answers(self):
        self.packet["reviews"] = [{"reviewId": "customers", "rows": [{"sourceRef": "S00001",
            "answers": [{"column": "consent", "accepted": False, "value": "Yes"}]}]}]
        self.draft["findings"][0]["citationGroups"] = [{"reviewId": "customers", "column": "consent", "values": ["Yes"], "page": 2,
                                                       "quote": "A share transfer requires lender consent."}]
        with self.assertRaisesRegex(ValueError, "no accepted sources"):
            helper.assemble(self.packet, self.draft)

    def test_partitioned_packet_keeps_all_source_rows_and_open_decisions(self):
        self.save("sources-1.json", self.packet["sources"])
        self.save("rows-1.json", [{"sourceRef": "S00001", "answers": []}])
        self.save("open-1.json", self.packet["reviews"][0]["unresolved"])
        self.packet["sources"] = []
        self.packet["sourceFiles"] = ["sources-1.json"]
        self.packet["reviews"][0] = {"rowFiles": ["rows-1.json"], "unresolvedFiles": ["open-1.json"]}
        result = self.build()
        self.assertEqual(result["verifiedCitations"], 1)
        self.assertEqual(result["openDocuments"], 1)
        unresolved = json.loads((self.project / "reports/report-support/unresolved.json").read_text())
        self.assertEqual(len(unresolved["items"]), 1)

    def test_a_draft_cannot_be_rebound_to_a_different_review_snapshot(self):
        self.packet["packetId"] = "current-snapshot"
        self.draft["packetId"] = "previous-snapshot"
        with self.assertRaisesRegex(ValueError, "pinned review packet"):
            self.build()


if __name__ == "__main__":
    unittest.main()
