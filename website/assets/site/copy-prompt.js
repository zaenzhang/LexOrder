(() => {
  for (const button of document.querySelectorAll('[data-copy-target]')) {
    const idle = button.querySelector('[data-copy-idle]');
    const done = button.querySelector('[data-copy-done]');
    let timer;
    button.addEventListener('click', async () => {
      const source = document.getElementById(button.dataset.copyTarget);
      const text = source.textContent;
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const range = document.createRange();
        range.selectNodeContents(source);
        const selection = getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        if (!document.execCommand('copy')) return;
      }
      idle.hidden = true;
      done.hidden = false;
      clearTimeout(timer);
      timer = setTimeout(() => {
        idle.hidden = false;
        done.hidden = true;
      }, 2000);
    });
  }
})();
