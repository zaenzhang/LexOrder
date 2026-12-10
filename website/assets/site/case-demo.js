(() => {
  const demoCases = [
    {
      label: '借款补件',
      title: '补进一份银行回单',
      valueLabel: '金额',
      next: '查找是否还有其他交付记录，并逐项核对起诉状主张金额的出处。',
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
      title: '采购合同的付款期限变了',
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
      title: '计薪天数差了一天',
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
      title: '两份笔录记的到达时间不同',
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

  const demo = document.querySelector('#demo');
  const caseOptions = demo.querySelector('.lex-demo-cases');
  const fileRows = [...demo.querySelectorAll('[data-record-row]')];
  const caseTitle = demo.querySelector('[data-case-title]');
  const caseIntro = demo.querySelector('[data-case-intro]');
  const followUp = demo.querySelector('[data-case-next]');
  const followUpText = demo.querySelector('[data-case-next-text]');
  const valueLabel = demo.querySelector('[data-value-label]');
  const sourcePath = demo.querySelector('[data-source-path]');
  const sourceQuote = demo.querySelector('[data-source-quote]');
  const sourceNote = demo.querySelector('[data-source-note]');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let selectedCase;

  function selectRecord(index) {
    const record = selectedCase.records[index];
    for (const [rowIndex, row] of fileRows.entries()) {
      row.querySelector('button').setAttribute('aria-pressed', String(rowIndex === index));
    }

    const highlight = document.createElement('mark');
    highlight.textContent = record.quote;
    sourcePath.textContent = [record.source, record.locator].filter(Boolean).join(' · ');
    sourceQuote.replaceChildren(record.before, highlight, record.after);
    sourceNote.textContent = record.note;
    if (!reducedMotion.matches) {
      for (const animation of sourceQuote.getAnimations()) animation.cancel();
      sourceQuote.animate([{ opacity: .35, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(0)' }], {
        duration: 220,
        easing: 'ease-out',
      });
    }
  }

  function selectCase(index) {
    selectedCase = demoCases[index];
    caseTitle.textContent = selectedCase.title;
    caseIntro.textContent = selectedCase.intro;
    followUp.hidden = !selectedCase.next;
    followUpText.textContent = selectedCase.next ?? '';
    valueLabel.textContent = selectedCase.valueLabel;

    for (const option of caseOptions.querySelectorAll('[data-demo-case]')) {
      option.setAttribute('aria-pressed', String(Number(option.dataset.demoCase) === index));
    }
    for (const [rowIndex, row] of fileRows.entries()) {
      const record = selectedCase.records[rowIndex];
      row.querySelector('[data-record-label]').textContent = record.label;
      row.querySelector('[data-record-status]').textContent = record.status;
      row.querySelector('[data-record-value]').textContent = record.value;
    }
    selectRecord(selectedCase.firstRecord);
  }

  for (const [index, sample] of demoCases.entries()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.demoCase = index;
    button.textContent = sample.label;
    button.addEventListener('click', () => {
      if (selectedCase !== sample) selectCase(index);
    });
    caseOptions.append(button);
  }

  for (const [index, row] of fileRows.entries()) {
    row.querySelector('button').addEventListener('click', () => selectRecord(index));
  }

  document.querySelector('#lex-download a[href="#demo"]').addEventListener('click', () => selectCase(0));
  selectCase(0);
})();
