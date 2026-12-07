import { expect, test } from "bun:test";
import { chineseBundledWorkflowTitle } from "../src/lexorder/content-catalog-labels";
import { workflowDisplayName } from "../src/react-app/domains/settings/state/workflow-document";

test("native execution identities remain stable while Chinese workflow titles are shown", () => {
  for (const name of ["workflow-cn-chronology", "workflow-cn-chronolo-ab12cd34-workflow-cn-chronology", "Workflow Cn Chronology"]) {
    expect(chineseBundledWorkflowTitle(name)).toBe("生成事实时间线");
    expect(workflowDisplayName(name)).toBe("生成事实时间线");
  }
  expect(workflowDisplayName("workflow-cn-cite-check")).toBe("核对文书引文");
  expect(workflowDisplayName("workflow-assistant-personal-review")).toBe("Personal Review");
  expect(chineseBundledWorkflowTitle("workflow-assistant-custom")).toBeUndefined();
});
