const demoCases = [
  {
    label: '借款补件',
    valueLabel: '金额',
    intro: '借款案补进一张银行回单。协议和起诉状都写了 53 万，回单记的是 50 万。先分开看每一笔金额指什么。',
    firstRecord: 1,
    records: [
      {
        label: '借款协议金额',
        source: '借款协议.pdf · 第 1 页',
        locator: '第二条',
        value: '53 万元',
        status: '已核对',
        before: '双方约定借款本金为',
        quote: '人民币 530,000 元',
        after: '，款项通过银行转账交付。',
        note: '协议写明约定金额。实际交付情况需查看付款凭证。'
      },
      {
        label: '银行转账记录',
        source: '银行转账回单.pdf · 第 1 页',
        value: '50 万元',
        status: '已核对',
        before: '本次交易金额：',
        quote: '人民币 500,000.00 元',
        after: '。交易备注：借款。',
        note: '这笔转账的金额为 50 万元。协议金额和诉讼主张需分别核对。'
      },
      {
        label: '起诉状主张本金',
        source: '民事起诉状.docx · 第 2 页',
        locator: '诉讼请求',
        value: '53 万元',
        status: '待核对',
        before: '诉讼请求一：判令被告偿还借款本金',
        quote: '人民币 530,000 元',
        after: '及相应利息。',
        note: '这是起诉状中的诉讼主张。是否存在其他交付款项仍待核对。'
      }
    ]
  },
  {
    label: '合同换版',
    valueLabel: '付款期限',
    intro: '采购合同送来第三版，工作稿还引用着第二版。先把两份合同和工作稿里的付款条款对照一遍。',
    firstRecord: 1,
    records: [
      {
        label: '上一版付款条款',
        source: '采购合同 v2.pdf · 第 4 页',
        locator: '付款条款',
        value: '30 日',
        status: '已核对',
        before: '买方应在收到验收单及发票后',
        quote: '30 日内',
        after: '支付货款。',
        note: '工作稿采用的是第二版中的期限。'
      },
      {
        label: '第三版付款条款',
        source: '采购合同 v3.pdf · 第 4 页',
        locator: '付款条款',
        value: '60 日',
        status: '已核对',
        before: '买方应在收到验收单及发票后',
        quote: '60 日内',
        after: '支付货款。',
        note: '第三版改了付款期限。更新工作稿前，还要确认哪一版是签署文本。'
      },
      {
        label: '工作稿引用的期限',
        source: '审查意见 v1.docx · 第 2 页',
        locator: '付款安排',
        value: '30 日',
        status: '待更新',
        before: '按采购合同第二版，货款应在收到验收单及发票后',
        quote: '30 日内',
        after: '支付。',
        note: '这是替换版本后要回头核对的引用位置。'
      }
    ]
  },
  {
    label: '劳动争议',
    valueLabel: '天数',
    intro: '核对一笔工资时，考勤月报与工资表上的天数相差一天。把当月考勤、计薪记录和请假单放在一起看。',
    firstRecord: 1,
    records: [
      {
        label: '考勤表实出勤',
        source: '9 月考勤月报.xlsx · 月汇总',
        value: '21 天',
        status: '已核对',
        before: '9 月实出勤合计：',
        quote: '21 天',
        after: '。详细日期见每日考勤页。',
        note: '这是考勤表记载的出勤数。核对计薪差异时还需要查看日明细。'
      },
      {
        label: '工资表计薪天数',
        source: '9 月工资表.xlsx · 工资明细',
        value: '20 天',
        status: '待核对',
        before: '9 月工资明细，计薪天数：',
        quote: '20 天',
        after: '。调整原因栏为空。',
        note: '计薪记录比考勤少一天。先找出工资表按哪些日期和项目作了调整。'
      },
      {
        label: '请假审批记录',
        source: '请假审批单.pdf · 第 1 页',
        value: '1 天',
        status: '已核对',
        before: '请假时间：',
        quote: '9 月 14 日，共 1 天',
        after: '。审批结果：通过。',
        note: '请假单记载了具体日期。还要查这一天是否已计入考勤或工资调整。'
      }
    ]
  },
  {
    label: '刑事笔录',
    valueLabel: '时间',
    intro: '两份笔录对同一个人何时到达写得不一样。分别留下陈述出处，再看看门岗登记记的是什么。',
    firstRecord: 0,
    records: [
      {
        label: '证人甲所述时间',
        source: '证人甲询问笔录.pdf · 第 3 页',
        value: '19:20 左右',
        status: '待核对',
        before: '我记得大概是',
        quote: '晚上七点二十分',
        after: '，看到他走进大厅。',
        note: '这是证人甲估计的时间，原文保留了“大概”。'
      },
      {
        label: '证人乙所述时间',
        source: '证人乙询问笔录.pdf · 第 2 页',
        value: '19:50 左右',
        status: '待核对',
        before: '他到大厅时大约是',
        quote: '晚上七点五十分',
        after: '，当时我正在前台。',
        note: '这是证人乙的陈述。与前一份笔录的时间并列，留待进一步核对。'
      },
      {
        label: '门岗登记时间',
        source: '门岗登记簿.pdf · 第 6 页',
        value: '19:37',
        status: '已核对',
        before: '来访记录，登记时间：',
        quote: '19:37',
        after: '，进入区域：办公楼大厅。',
        note: '这是登记簿记载的时间。仍需核对登记时间和实际到达时间的关系。'
      }
    ]
  }
];

const demoSections = [...document.querySelectorAll('.lex-demo')];
let selectedCase;

function selectRecord(index) {
  const record = selectedCase.records[index];
  for (const section of demoSections) {
    for (const row of section.querySelectorAll('[data-record-row]')) {
      const selected = String(Number(row.dataset.recordRow) === index);
      row.dataset.selected = selected;
      row.querySelector('button').setAttribute('aria-pressed', selected);
    }
    const highlight = document.createElement('mark');
    highlight.textContent = record.quote;
    section.querySelector('[data-source-path]').textContent = [record.source, record.locator].filter(Boolean).join(' · ');
    section.querySelector('[data-source-quote]').replaceChildren(record.before, highlight, record.after);
    section.querySelector('[data-source-note]').textContent = record.note;
  }
}

function selectCase(index) {
  selectedCase = demoCases[index];
  for (const section of demoSections) {
    section.querySelector('[data-case-intro]').textContent = selectedCase.intro;
    for (const label of section.querySelectorAll('[data-value-label]')) {
      label.textContent = selectedCase.valueLabel;
    }
    for (const toggle of section.querySelectorAll('[data-demo-case]')) {
      toggle.setAttribute('aria-pressed', String(Number(toggle.dataset.demoCase) === index));
    }
    for (const row of section.querySelectorAll('[data-record-row]')) {
      const record = selectedCase.records[Number(row.dataset.recordRow)];
      row.querySelector('button').textContent = record.label;
      row.querySelector('[data-record-source]').textContent = record.source;
      row.querySelector('[data-record-status]').textContent = record.status;
      for (const value of row.querySelectorAll('[data-record-value]')) {
        value.textContent = record.value;
      }
    }
  }
  selectRecord(selectedCase.firstRecord);
}

for (const section of demoSections) {
  const switcher = section.querySelector('.lex-demo-cases');
  for (const [index, demoCase] of demoCases.entries()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.demoCase = index;
    button.textContent = demoCase.label;
    switcher.append(button);
  }
  section.addEventListener('click', (event) => {
    const button = event.target.closest('[data-demo-case]');
    if (button && button.getAttribute('aria-pressed') !== 'true') {
      selectCase(Number(button.dataset.demoCase));
    }
    const row = event.target.closest('[data-record-row]');
    if (row) selectRecord(Number(row.dataset.recordRow));
  });
}
selectCase(0);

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
if (workflow) {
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
}

const downloadDialog = document.querySelector('#lex-download');
let downloadReturnFocus;
for (const opener of document.querySelectorAll('[data-open-download]')) {
  opener.addEventListener('click', () => {
    const drawer = opener.closest('[data-framer-name="Drawer"]');
    downloadReturnFocus = drawer
      ? drawer.closest('nav').querySelector('[data-framer-name="Menu Button"]')
      : opener;
    downloadDialog.showModal();
  });
}
downloadDialog.addEventListener('close', () => downloadReturnFocus.focus({ preventScroll: true }));
downloadDialog.addEventListener('click', (event) => {
  if (event.target !== downloadDialog) return;
  const { left, right, top, bottom } = downloadDialog.getBoundingClientRect();
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
    downloadDialog.close();
  }
});

const navigationLinks = document.querySelectorAll('nav a[href^="#"]');
function updateNavigationLocation() {
  const current = location.hash || '#top';
  for (const link of navigationLinks) {
    if (link.hash === current) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
updateNavigationLocation();
window.addEventListener('hashchange', updateNavigationLocation);
document.addEventListener('click', (event) => {
  // Lenis updates the URL with pushState, which does not dispatch hashchange.
  if (event.target.closest('a[href^="#"]')) requestAnimationFrame(updateNavigationLocation);
});
