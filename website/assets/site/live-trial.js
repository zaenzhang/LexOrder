(() => {
  const dialog = document.querySelector('#lex-live-trial');
  let returnFocus;
  for (const opener of document.querySelectorAll('[data-open-live-trial]')) {
    opener.addEventListener('click', (event) => {
      event.preventDefault();
      returnFocus = opener;
      dialog.showModal();
    });
  }
  dialog.addEventListener('close', () => returnFocus?.focus({ preventScroll: true }));
  dialog.addEventListener('click', (event) => {
    if (event.target.closest('a[href="#demo"]')) {
      dialog.close();
      return;
    }
    if (event.target !== dialog) return;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
  });
})();
