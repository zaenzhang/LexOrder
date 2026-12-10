(() => {
  const link = document.querySelector('.lex-language-link');
  link.addEventListener('click', () => {
    const target = new URL(link.href);
    target.search = location.search;
    target.hash = location.hash;
    link.href = target.href;
  });
})();
