const lexOrderScrollDriver = (() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  return reducedMotion.matches ? null : installSmoothScroll();

  function installSmoothScroll() {
    // Themis uses intensity 35, which its scroll component maps to 3.5 seconds.
    const scrollDriver = new Lenis({ duration: 3.5 });
    let scrollFrame;

    function wakeScroll() {
      if (scrollFrame !== undefined) return;
      // Reset Lenis's elapsed time before it starts the next animation.
      scrollDriver.raf(performance.now());
      scrollFrame = requestAnimationFrame(tickScroll);
    }

    function tickScroll(time) {
      scrollFrame = undefined;
      scrollDriver.raf(time);
      if (scrollDriver.isScrolling === 'smooth') scrollFrame = requestAnimationFrame(tickScroll);
    }

    scrollDriver.on('virtual-scroll', ({ deltaY, event }) => {
      if (event.type === 'wheel' && deltaY && !event.ctrlKey) wakeScroll();
    });

    function scrollToSection(event) {
      if (event.defaultPrevented || event.button !== 0 ||
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest('a[href^="#"]');
      if (!link || link.target || !link.hash) return;
      const target = document.getElementById(link.hash.slice(1));
      if (!target) return;
      event.preventDefault();
      if (location.hash !== link.hash) history.pushState(null, '', link.hash);
      const margin = parseFloat(getComputedStyle(target).scrollMarginTop);
      wakeScroll();
      scrollDriver.scrollTo(target, { offset: -margin });
    }
    document.addEventListener('click', scrollToSection);
    reducedMotion.addEventListener('change', ({ matches }) => {
      if (!matches) return;
      document.removeEventListener('click', scrollToSection);
      if (scrollFrame !== undefined) cancelAnimationFrame(scrollFrame);
      scrollDriver.destroy();
    }, { once: true });
    return scrollDriver;
  }
})();
