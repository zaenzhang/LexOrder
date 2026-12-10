(() => {
  const demoCases = [
    {
      label: "Loan documents",
      title: "Add a bank transfer receipt",
      valueLabel: "Amount",
      next: "Look for other payment records and check the sources for each amount claimed in the complaint.",
      intro: "A bank receipt is added to a loan case. The agreement and complaint state RMB 530,000; the receipt records RMB 500,000. First distinguish what each amount represents.",
      firstRecord: 1,
      records: [
        {
          label: "Agreed loan amount",
          source: "Loan agreement.pdf · Page 1",
          locator: "Clause 2",
          value: "RMB 530,000",
          status: "Checked",
          before: "The parties agree that the loan principal is ",
          quote: "RMB 530,000",
          after: ", to be disbursed by bank transfer.",
          note: "The agreement states the agreed amount. Check payment records to establish what was actually paid."
        },
        {
          label: "Bank transfer record",
          source: "Bank transfer receipt.pdf · Page 1",
          value: "RMB 500,000",
          status: "Checked",
          before: "Transaction amount: ",
          quote: "RMB 500,000.00",
          after: ". Payment reference: loan.",
          note: "This transfer was for RMB 500,000. Check the agreed amount and the amount claimed separately."
        },
        {
          label: "Principal claimed",
          source: "Civil complaint.docx · Page 2",
          locator: "Relief sought",
          value: "RMB 530,000",
          status: "To check",
          before: "Relief sought: order the defendant to repay the loan principal of ",
          quote: "RMB 530,000",
          after: ", together with the corresponding interest.",
          note: "This is the amount claimed in the complaint. Whether there were other payments still needs to be checked."
        }
      ]
    },
    {
      label: "Contract revision",
      title: "The contract's payment period has changed",
      valueLabel: "Payment period",
      intro: "Version 3 of a purchase agreement arrives, but the draft still cites version 2. Compare the payment terms in both versions and the draft.",
      firstRecord: 1,
      records: [
        {
          label: "Previous payment term",
          source: "Purchase agreement v2.pdf · Page 4",
          locator: "Payment terms",
          value: "30 days",
          status: "Checked",
          before: "After receiving the acceptance record and invoice, the buyer shall pay the purchase price ",
          quote: "within 30 days",
          after: ".",
          note: "The draft uses the payment period in version 2."
        },
        {
          label: "Version 3 payment term",
          source: "Purchase agreement v3.pdf · Page 4",
          locator: "Payment terms",
          value: "60 days",
          status: "Checked",
          before: "After receiving the acceptance record and invoice, the buyer shall pay the purchase price ",
          quote: "within 60 days",
          after: ".",
          note: "Version 3 changes the payment period. Confirm which version was signed before updating the draft."
        },
        {
          label: "Period cited in the draft",
          source: "Review comments v1.docx · Page 2",
          locator: "Payment arrangements",
          value: "30 days",
          status: "To update",
          before: "Under purchase agreement v2, payment is due ",
          quote: "within 30 days",
          after: " of receiving the acceptance record and invoice.",
          note: "Recheck this reference after changing the contract version."
        }
      ]
    },
    {
      label: "Employment dispute",
      title: "One day's difference in paid days",
      valueLabel: "Days",
      intro: "The attendance report and payroll differ by one day. Compare that month's attendance, payroll and leave records.",
      firstRecord: 1,
      records: [
        {
          label: "Days attended",
          source: "September attendance report.xlsx · Monthly summary",
          value: "21 days",
          status: "Checked",
          before: "Total days attended in September: ",
          quote: "21 days",
          after: ". See the daily attendance sheet for individual dates.",
          note: "These are the days recorded in the attendance report. Check the daily entries to investigate the payroll difference."
        },
        {
          label: "Paid days in payroll",
          source: "September payroll.xlsx · Pay details",
          value: "20 days",
          status: "To check",
          before: "September payroll, paid days: ",
          quote: "20 days",
          after: ". The reason for adjustment is blank.",
          note: "Payroll has one fewer day than attendance. Find which dates and items were adjusted."
        },
        {
          label: "Leave approval record",
          source: "Leave approval form.pdf · Page 1",
          value: "1 day",
          status: "Checked",
          before: "Leave: ",
          quote: "14 September, 1 day",
          after: ". Approval: granted.",
          note: "The form gives a specific date. Check whether that day is already reflected in attendance or payroll adjustments."
        }
      ]
    },
    {
      label: "Criminal case",
      title: "Two statements give different arrival times",
      valueLabel: "Time",
      intro: "Two statements give different arrival times for the same person. Keep each source reference, then compare the entry log.",
      firstRecord: 0,
      records: [
        {
          label: "Witness A's account",
          source: "Witness A interview record.pdf · Page 3",
          value: "About 19:20",
          status: "To check",
          before: "I remember it was about ",
          quote: "7:20 p.m.",
          after: " when I saw him enter the lobby.",
          note: "This is witness A's estimate. The source retains the qualifier “about”."
        },
        {
          label: "Witness B's account",
          source: "Witness B interview record.pdf · Page 2",
          value: "About 19:50",
          status: "To check",
          before: "He arrived in the lobby at about ",
          quote: "7:50 p.m.",
          after: "; I was at the front desk then.",
          note: "This is witness B's account. Compare it with the first statement; the time still needs to be checked."
        },
        {
          label: "Time in the entry log",
          source: "Entry log.pdf · Page 6",
          value: '19:37',
          status: "Checked",
          before: "Visitor record, entry time: ",
          quote: '19:37',
          after: "; destination: office lobby.",
          note: "This is the time in the log. Check how it relates to the actual arrival time."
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
