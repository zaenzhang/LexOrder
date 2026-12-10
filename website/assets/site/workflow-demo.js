(() => {
  const contractComparison = {
    id: 'compare-versions',
    title: '比对合同版本',
    mode: '本地比对',
    input: '采购合同 v2、v3 · 第 4 页付款条款',
    output: '付款期限由 30 日改为 60 日，标记审查意见中的旧引用。',
    note: '比对结果保留两个版本的出处。律师确认签署文本后，再更新意见。'
  };

  const workflowCases = {
    contract: {
      context: '审查意见还引用着采购合同 v2，客户发来了 v3。可以在更新意见之前插入一道版本比对。',
      initial: 'draft',
      steps: [
        {
          id: 'files', title: '登记合同版本', mode: '本地处理',
          input: '采购合同 v2、v3',
          output: '两份文件分别归卷，原有的引用仍指向 v2。'
        },
        {
          id: 'extract', title: '定位付款条款', mode: '本地处理',
          input: '两版合同的付款条款',
          output: '两份条款的原文及页码。'
        },
        {
          id: 'draft', title: '更新审查意见', mode: '律师复核',
          input: '审查意见 v1 · 付款安排',
          output: '确认后的付款期限和引用出处。',
          note: '工作稿写的是 30 日。先核对两份合同，再确认意见应引用哪一版。'
        }
      ]
    },
    statements: {
      context: '两份笔录的到场时间有出入。先在本地找出相关记录，再把需要比对的页段交给模型。',
      initial: 'compare-statements',
      steps: [
        {
          id: 'extract-times', title: '整理时间与出处', mode: '本地处理',
          input: '证人甲、乙询问笔录及门岗登记簿',
          output: '时间记录、原始表述和页码。'
        },
        {
          id: 'compare-statements', title: '比对到场时间', mode: '模型协助',
          inputLabel: '交给模型',
          input: '证人甲笔录第 3 页、证人乙笔录第 2 页、门岗登记簿第 6 页的相关摘录',
          output: '三条记录并列，保留“大概”“大约”等限定词。',
          note: '整份笔录留在案卷里。复核同一个问题时，只提交相关页段，减少重复消耗的 Token。'
        },
        {
          id: 'review-times', title: '确认待核问题', mode: '律师复核',
          input: '三条时间记录和原文出处',
          output: '确认哪些时间仍待核实，以及下一步要查的材料。'
        }
      ]
    },
    fund: {
      context: '把基金合同里的投资限制和期末持仓逐项对照。团队可以把常用检查项存成插件，供同类业务复用。',
      initial: 'fund-checks',
      steps: [
        {
          id: 'fund-materials', title: '选取合同与持仓', mode: '本地处理',
          input: '基金合同、期末持仓清单',
          output: '本次核对采用的合同版本和持仓日期。'
        },
        {
          id: 'fund-checks', title: '核对投资限制', mode: '基金合规插件',
          input: '基金合同的投资限制条款、对应的持仓记录',
          output: '逐项核对表，列出涉及的条款、持仓及待确认项。',
          note: '这一例检查投资范围和单一标的集中度。团队可以按业务调整检查项和输出列。'
        },
        {
          id: 'fund-review', title: '复核异常项目', mode: '律师复核',
          input: '待确认项及其合同、持仓出处',
          output: '确认结果，以及仍需补充的材料。'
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
    workflowDetail.inputLabel.textContent = step.inputLabel ?? '使用材料';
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
        const insert = createWorkflowRow('插入版本比对');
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
      mode.textContent = isInsertedStep ? '已插入 · ' + step.mode : step.mode;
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
