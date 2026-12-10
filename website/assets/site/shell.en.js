(() => {
  const downloadDialog = document.querySelector('#lex-download');
  let downloadReturnFocus;
  for (const opener of document.querySelectorAll('[data-open-download]')) {
    opener.addEventListener('click', () => {
      const fromCompactMenu = opener.closest('#lex-site-nav') && !wideNav.matches;
      downloadReturnFocus = fromCompactMenu ? menuToggle : opener;
      if (fromCompactMenu) setMenuOpen(false);
      downloadDialog.showModal();
    });
  }
  downloadDialog.addEventListener('close', () => downloadReturnFocus.focus({ preventScroll: true }));
  downloadDialog.addEventListener('click', (event) => {
    if (event.target.closest('a[href="#demo"]')) {
      downloadDialog.close();
      return;
    }
    if (event.target !== downloadDialog) return;
    const { left, right, top, bottom } = downloadDialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
      downloadDialog.close();
    }
  });

  const navHeader = document.querySelector('.lex-inner-nav');
  const menuToggle = navHeader.querySelector('.lex-menu-toggle');
  const siteNav = navHeader.querySelector('#lex-site-nav');
  const wideNav = matchMedia('(min-width: 1200px)');

  function setMenuOpen(open) {
    siteNav.inert = !wideNav.matches && !open;
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? "Close navigation" : "Open navigation");
  }

  menuToggle.addEventListener('click', () => setMenuOpen(menuToggle.getAttribute('aria-expanded') === 'false'));
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || menuToggle.getAttribute('aria-expanded') !== 'true') return;
    setMenuOpen(false);
    menuToggle.focus();
  });
  document.addEventListener('click', (event) => {
    if (menuToggle.getAttribute('aria-expanded') === 'true' && (!navHeader.contains(event.target) || event.target.closest('a'))) {
      setMenuOpen(false);
    }
  });
  wideNav.addEventListener('change', () => setMenuOpen(false));
  setMenuOpen(false);
})();
