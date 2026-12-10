(() => {
  const contractComparison = {
    id: 'compare-versions',
    title: "Compare versions",
    mode: "Local comparison",
    input: "Purchase agreement v2 and v3 · Page 4 payment terms",
    output: "The payment period changes from 30 to 60 days. Flag the old reference in the review comments.",
    note: "Keep source references for both versions. Update the comments after a lawyer confirms the signed version."
  };

  const workflowCases = {
    contract: {
      context: "The review comments still cite purchase agreement v2; the client has sent v3. Insert a version comparison before updating them.",
      initial: 'draft',
      steps: [
        {
          id: 'files', title: "Register versions", mode: "Local processing",
          input: "Purchase agreement v2 and v3",
          output: "File each version separately. Existing references still point to v2."
        },
        {
          id: 'extract', title: "Locate payment terms", mode: "Local processing",
          input: "Payment terms in both contract versions",
          output: "Source text and page numbers for both terms."
        },
        {
          id: 'draft', title: "Update review comments", mode: "Lawyer review",
          input: "Review comments v1 · Payment arrangements",
          output: "The confirmed payment period and source reference.",
          note: "The draft says 30 days. Check both contracts, then decide which version the comments should cite."
        }
      ]
    },
    statements: {
      context: "Two statements differ on the arrival time. Find the relevant records locally, then send the excerpts to the model for comparison.",
      initial: 'compare-statements',
      steps: [
        {
          id: 'extract-times', title: "Collect times and sources", mode: "Local processing",
          input: "Witness A and B interview records and the entry log",
          output: "Recorded times, original wording and page numbers."
        },
        {
          id: 'compare-statements', title: "Compare arrival times", mode: "Model assistance",
          inputLabel: "Sent to the model",
          input: "Relevant excerpts: witness A, page 3; witness B, page 2; entry log, page 6",
          output: "Show all three records together, retaining qualifiers such as “about” and “approximately”.",
          note: "Keep the full statements in the case folder. Send only the relevant excerpts when rechecking the same question to reduce repeated token use."
        },
        {
          id: 'review-times', title: "Identify open questions", mode: "Lawyer review",
          input: "Three time records and their source references",
          output: "Identify which times still need checking and which documents to review next."
        }
      ]
    },
    fund: {
      context: "Compare the fund agreement's investment limits with period-end holdings. Save recurring checks as a plugin for similar work.",
      initial: 'fund-checks',
      steps: [
        {
          id: 'fund-materials', title: "Select terms and holdings", mode: "Local processing",
          input: "Fund agreement and period-end holdings list",
          output: "The agreement version and holdings date used for this review."
        },
        {
          id: 'fund-checks', title: "Check investment limits", mode: "Fund compliance plugin",
          input: "Investment limits in the fund agreement and the corresponding holdings",
          output: "A review table listing the relevant terms, holdings and open items.",
          note: "This example checks investment scope and concentration in a single holding. Adapt the checks and output columns to the work."
        },
        {
          id: 'fund-review', title: "Review flagged items", mode: "Lawyer review",
          input: "Open items and their agreement and holdings sources",
          output: "The confirmed findings and any documents still needed."
        }
      ]
    }
  };

  const workflow = document.querySelector('#workflow-notes');
  const workflowSteps = workflow.querySelector('[data-workflow-steps]');
  const workflowCaseButtons = [...workflow.querySelectorAll('[data-workflow-case]')];
  const removeComparison = workflow.querySelector('[data-workflow-remove]');
  const workflowDetail = {
    title: workflow.querySelector('[data-workflow-title]'),
    inputLabel: workflow.querySelector('[data-workflow-input-label]'),
    input: workflow.querySelector('[data-workflow-input]'),
    output: workflow.querySelector('[data-workflow-output]'),
    note: workflow.querySelector('[data-workflow-note]')
  };
  let workflowCase = 'contract';
  let comparisonInserted = false;

  function selectWorkflowStep(step) {
    for (const button of workflowSteps.querySelectorAll('[data-workflow-step]')) {
      button.setAttribute('aria-pressed', String(button.dataset.workflowStep === step.id));
    }
    workflowDetail.title.textContent = step.title;
    workflowDetail.inputLabel.textContent = step.inputLabel ?? "Source material";
    workflowDetail.input.textContent = step.input;
    workflowDetail.output.textContent = step.output;
    workflowDetail.note.textContent = step.note ?? '';
    workflowDetail.note.hidden = !step.note;
    removeComparison.hidden = step !== contractComparison;
  }

  function createWorkflowRow(label) {
    const row = document.createElement('li');
    const button = document.createElement('button');
    const title = document.createElement('span');
    button.type = 'button';
    button.className = 'lex-workflow-step';
    title.textContent = label;
    button.append(title);
    row.append(button);
    workflowSteps.append(row);
    return button;
  }

  function renderWorkflow(selected) {
    const { context, initial, steps } = workflowCases[workflowCase];
    const activeSteps = [...steps];
    const showInsert = workflowCase === 'contract' && !comparisonInserted;
    if (workflowCase === 'contract' && comparisonInserted) activeSteps.splice(2, 0, contractComparison);

    workflow.querySelector('[data-workflow-context]').textContent = context;
    for (const button of workflowCaseButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.workflowCase === workflowCase));
    }
    workflowSteps.replaceChildren();
    for (const step of activeSteps) {
      if (showInsert && step.id === 'draft') {
        const insert = createWorkflowRow("Insert version comparison");
        insert.classList.add('lex-workflow-step-insert');
        insert.addEventListener('click', () => {
          comparisonInserted = true;
          renderWorkflow(contractComparison.id);
          workflowSteps.querySelector('[data-workflow-step="compare-versions"]').focus({ preventScroll: true });
        });
      }

      const button = createWorkflowRow(step.title);
      button.dataset.workflowStep = step.id;
      const isInsertedStep = step === contractComparison;
      button.classList.toggle('lex-workflow-step-added', isInsertedStep);
      const mode = document.createElement('span');
      mode.className = 'lex-workflow-step-mode';
      mode.textContent = isInsertedStep ? "Inserted · " + step.mode : step.mode;
      button.append(mode);
      button.addEventListener('click', () => selectWorkflowStep(step));
    }
    selectWorkflowStep(activeSteps.find((step) => step.id === (selected ?? initial)));
  }

  for (const button of workflowCaseButtons) {
    button.addEventListener('click', () => {
      if (workflowCase === button.dataset.workflowCase) return;
      workflowCase = button.dataset.workflowCase;
      renderWorkflow();
    });
  }
  removeComparison.addEventListener('click', () => {
    comparisonInserted = false;
    renderWorkflow();
    workflowSteps.querySelector('.lex-workflow-step-insert').focus({ preventScroll: true });
  });
  renderWorkflow();

  const reuseSection = document.querySelector('#workflow-reuse');
  const reuseButtons = [...reuseSection.querySelectorAll('[data-reuse-view]')];
  const reusePanels = [...reuseSection.querySelectorAll('[data-reuse-panel]')];
  for (const button of reuseButtons) {
    button.addEventListener('click', () => {
      for (const option of reuseButtons) {
        option.setAttribute('aria-pressed', String(option === button));
      }
      for (const panel of reusePanels) {
        panel.hidden = panel.dataset.reusePanel !== button.dataset.reuseView;
      }
    });
  }
})();
