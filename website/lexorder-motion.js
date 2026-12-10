(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const stage = document.querySelector('[data-framer-name="Sticky Stage"]');
  const easeOut = 'cubic-bezier(.22, 1, .36, 1)';
  const effects = new Map();
  const observers = new Map();
  const active = new Set();
  let frame;
  let stopScrollEffects;

  if (reducedMotion.matches) {
    stage?.classList.add('lex-stage-joined');
    return;
  }

  function queue(element, threshold, play) {
    element.classList.add('lex-motion-pending');
    effects.set(element, play);
    if (!observers.has(threshold)) {
      observers.set(threshold, new IntersectionObserver((entries, observer) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || entry.intersectionRatio < threshold) continue;
          const start = effects.get(entry.target);
          observer.unobserve(entry.target);
          effects.delete(entry.target);
          if (start) start();
        }
      }, { threshold }));
    }
    observers.get(threshold).observe(element);
  }

  function animate(element, from, to, duration, delay = 0, easing = easeOut) {
    const animation = element.animate([from, to], {
      duration, delay, easing, fill: 'backwards'
    });
    active.add(animation);
    animation.addEventListener('finish', () => active.delete(animation), { once: true });
  }

  // Offsets and stagger timings follow the exported Themis home and footer effects.
  const heroEntranceOffset = 40;
  const reveals = [
    ['.framer-egj0sz', 16, 500],
    ['.framer-ob5da7', 16, 700], ['.framer-8ssb1h', 10, 900],
    ['.framer-13qbtrj', heroEntranceOffset, 200, 0, .2, 900, .98],
    ['.framer-29f248', 20, 0], ['.framer-lqa067', 20, 100],
    ['.framer-igo1ou', 20, 200], ['.framer-11n9vef', 20, 300],
    ['.framer-1lujqo', 16, 0], ['.framer-1lxyi19', 18, 0],
    ['.framer-j1ojjj', 18, 70], ['.lex-source', 18, 140], ['.framer-upx9s6', 18, 140],
    ['.framer-2ohrke', 10, 0], ['.framer-15pvkn1', 10, 0],
    ['.framer-6edhbp-container', 12, 200], ['.framer-n6p0wp', 28, 0, 80],
    ['.framer-26gbnc', 28, 0, 0, .3], ['.framer-1xfe68b', 28, 150, 0, .3],
    ['.framer-1xw0bsh', 28, 0, 0, .3], ['.framer-2yayvc', 28, 80, 0, .3],
    ['.framer-1g0sm', 28, 160, 0, .3]
  ];

  for (const [selector, y, delay, stagger = 0, threshold = .2, duration = 900, scale = 1] of reveals) {
    const variants = new Map();
    for (const element of document.querySelectorAll(selector)) {
      const variant = element.closest('.ssr-variant');
      const index = variants.get(variant) || 0;
      variants.set(variant, index + 1);
      queue(element, threshold, () => {
        element.classList.remove('lex-motion-pending');
        // Use transform for the entrance and translate for the separate parallax layer.
        animate(element, { opacity: 0, transform: 'translateY(' + y + 'px) scale(' + scale + ')' },
          { opacity: 1, transform: 'none' }, duration, delay + index * stagger);
      });
    }
  }

  // Match the Themis footer's 1.2 s, zero-bounce critically damped spring.
  // At the last sample (1 + decay)e^-decay is 0.001, Framer's settling error.
  const footerSpring = 'linear(' + Array.from({ length: 61 }, (_, index) => {
    const decay = 9.2334 * index / 60;
    return index === 60 ? '1' : (1 - (1 + decay) * Math.exp(-decay)).toFixed(5);
  }).join(', ') + ')';
  for (const wordmark of document.querySelectorAll('.lex-footer-wordmark')) {
    queue(wordmark, .2, () => {
      wordmark.classList.remove('lex-motion-pending');
      animate(wordmark, { opacity: 0, transform: 'translateY(60px)' },
        { opacity: 1, transform: 'none' }, 1200, 0, footerSpring);
    });
  }

  const segmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' });
  const headingEffects = [
    ['.lex-hero-title', 'characters', 10, 24, 1000, 60, 0],
    ['[data-framer-name="Results Titles"] h2, [data-framer-name="Leadership Header"] h2, [data-framer-name="Journal Titles"] h2',
      'words', 6, 14, 800, 50, .3]
  ];

  function split(text, mode) {
    const parts = mode === 'words'
      ? Array.from(segmenter.segment(text), (part) => part.segment)
      : Array.from(text.matchAll(mode === 'prose' ? /[A-Za-z0-9]+|./gsu : /./gsu), ([part]) => part);
    const segments = [];
    for (const part of parts) {
      if (/^[，。！？、；：）」》]$/.test(part) && segments.length) segments[segments.length - 1] += part;
      else segments.push(part);
    }
    return segments;
  }

  function createParts(element, tokens) {
    const fragment = document.createDocumentFragment();
    const parts = [];
    for (const token of tokens) {
      if (/^\s+$/.test(token)) {
        fragment.append(token);
        continue;
      }
      const span = document.createElement('span');
      span.className = 'lex-motion-part';
      span.textContent = token;
      parts.push(span);
      fragment.append(span);
    }
    element.replaceChildren(fragment);
    return parts;
  }

  for (const [selector, mode, blur, y, duration, stagger, threshold] of headingEffects) {
    for (const heading of document.querySelectorAll(selector)) {
      const label = heading.textContent;
      const brandNames = Array.from(heading.querySelectorAll(':scope > [lang]'));
      const parts = (brandNames.length ? brandNames : [heading])
        .flatMap((element) => createParts(element, split(element.textContent, mode)));
      heading.setAttribute('aria-label', label);
      queue(heading, threshold, () => {
        heading.classList.remove('lex-motion-pending');
        parts.forEach((part, index) => {
          animate(part,
            { opacity: .001, filter: 'blur(' + blur + 'px)', translate: '0 ' + y + 'px' },
            { opacity: 1, filter: 'none', translate: 'none' }, duration, 100 + index * stagger);
        });
      });
    }
  }

  document.addEventListener('focusin', (event) => {
    for (let node = event.target; node instanceof Element; node = node.parentElement) {
      if (effects.has(node)) {
        node.classList.remove('lex-motion-pending');
        effects.delete(node);
      }
    }
  });


  // Use Themis's scroll range for pacing. Start when the first line reaches the center.
  const templateStart = .75;
  const templateEnd = .03;
  const manifestoTrigger = .5;
  const characterDuration = .7;
  const characterStagger = .2;
  const revealDuration = (count) => characterDuration + (count - 1) * characterStagger;
  const templateDuration = revealDuration(459);
  const manifestoVariants = [...document.querySelectorAll('.lex-manifesto')];
  let manifesto;

  function restoreManifesto() {
    if (!manifesto) return;
    for (const { paragraph, text } of manifesto.paragraphs) paragraph.textContent = text;
    manifesto = undefined;
  }

  function prepareManifesto(element) {
    const paragraphs = Array.from(element.querySelectorAll('p'), (paragraph) => ({
      paragraph, text: paragraph.textContent
    }));
    const parts = paragraphs.flatMap(({ paragraph, text }) => createParts(paragraph, split(text, 'prose')));
    return { element, paragraphs, parts, duration: revealDuration(parts.length), elapsed: 0, top: 0, distance: 0 };
  }
  // The original Framer parallax transform is scrollY * (1 - speed / 100).
  const speeds = [['Velvet Panel', 94], ['Gold Frame', 106], ['Statue', 88]];
  const parallax = Array.from(document.querySelectorAll('[data-framer-name="Home · Hero"]'), (hero) => ({
    hero,
    end: 0,
    scroll: null,
    layers: speeds.map(([name, speed]) => ({
      element: hero.querySelector('[data-framer-name="' + name + '"]'),
      rate: (100 - speed) / 100
    }))
  }));
  const clamp = (n) => Math.max(0, Math.min(1, n));
  let viewportHeight = innerHeight;

  function drawScrollEffects() {
    frame = undefined;
    const scroll = scrollY;
    for (const layerGroup of parallax) {
      const position = Math.min(scroll, layerGroup.end);
      if (!layerGroup.end || position === layerGroup.scroll) continue;
      layerGroup.scroll = position;
      for (const { element, rate } of layerGroup.layers) {
        element.style.translate = '0 ' + (position * rate).toFixed(2) + 'px';
      }
    }
    if (!manifesto) return;
    const traveled = viewportHeight * manifestoTrigger - (manifesto.top - scroll);
    const elapsed = clamp(traveled / manifesto.distance) * manifesto.duration;
    const previous = manifesto.elapsed;
    if (elapsed === previous) return;
    manifesto.elapsed = elapsed;

    // A glyph can change only if its fade overlaps the traveled interval.
    const first = Math.max(0, Math.floor((Math.min(previous, elapsed) - characterDuration) / characterStagger) + 1);
    const last = Math.min(manifesto.parts.length - 1, Math.ceil(Math.max(previous, elapsed) / characterStagger) - 1);
    const complete = elapsed === manifesto.duration;
    for (let index = first; index <= last; index++) {
      const part = manifesto.parts[index];
      const t = complete ? 1 : clamp((elapsed - index * characterStagger) / characterDuration);
      part.classList.toggle('lex-revealed', t === 1);
      if (t === 0 || t === 1) {
        part.removeAttribute('style');
        continue;
      }
      part.style.opacity = String(.3 + .7 * t);
      part.style.translate = (-7 * (1 - t)).toFixed(2) + 'px 0';
      const ink = Math.round(t * 100);
      part.style.color = 'color-mix(in srgb, rgba(58, 17, 24, .66) ' + ink + '%, rgb(156, 163, 175))';
    }
  }

  function measureScrollEffects() {
    viewportHeight = innerHeight;
    const scroll = scrollY;
    for (const layerGroup of parallax) {
      // A layer leaves the screen when scrollY exceeds its base bottom + scrollY * rate.
      // Include the entrance offset so a quick scroll during the entrance also stays in bounds.
      layerGroup.end = layerGroup.hero.offsetHeight
        ? Math.ceil(Math.max(...layerGroup.layers.map(({ element, rate }) => {
          const bottom = element.getBoundingClientRect().bottom + scroll - (layerGroup.scroll ?? 0) * rate;
          return (bottom + heroEntranceOffset) / (1 - rate);
        })))
        : 0;
    }
    const visibleManifesto = manifestoVariants.find((element) => element.offsetWidth > 0);
    if (visibleManifesto !== manifesto?.element) {
      restoreManifesto();
      if (visibleManifesto) manifesto = prepareManifesto(visibleManifesto);
    }
    if (manifesto) {
      const box = manifesto.element.getBoundingClientRect();
      const revealRange = viewportHeight * (templateStart - templateEnd);
      manifesto.top = manifesto.paragraphs[0].paragraph.getBoundingClientRect().top + scroll;
      // Keep the same reveal distance when moving the trigger later.
      manifesto.distance = Math.max(revealRange * manifesto.duration / templateDuration,
        box.height - viewportHeight * (1 - templateStart));
    }
    onScroll();
  }

  function onScroll() {
    if (frame === undefined) frame = requestAnimationFrame(drawScrollEffects);
  }

  measureScrollEffects();
  const layoutObserver = new ResizeObserver(measureScrollEffects);
  layoutObserver.observe(document.querySelector('#top'));
  window.addEventListener('resize', measureScrollEffects);

  // Themis uses intensity 35, which its scroll component maps to 3.5 seconds.
  const scrollDriver = new Lenis({ duration: 3.5 });
  scrollDriver.on('scroll', onScroll);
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

  stopScrollEffects = () => {
    layoutObserver.disconnect();
    window.removeEventListener('resize', measureScrollEffects);
    document.removeEventListener('click', scrollToSection);
    if (scrollFrame !== undefined) cancelAnimationFrame(scrollFrame);
    scrollDriver.destroy();
    if (frame !== undefined) cancelAnimationFrame(frame);
    for (const { layers } of parallax) {
      for (const { element } of layers) element.style.removeProperty('translate');
    }
    restoreManifesto();
  };


  // Framer measures the visible height against the smaller of the scene and
  // the viewport, so a scene taller than a short screen can still play.
  const stageObserver = stage && new IntersectionObserver((entries) => {
    const inView = entries.some((entry) => entry.isIntersecting &&
      entry.intersectionRect.height >= .95 * Math.min(entry.boundingClientRect.height, viewportHeight));
    if (!inView) return;
    stage.classList.add('lex-stage-joined');
    stageObserver.disconnect();
  }, { threshold: Array.from({ length: 101 }, (_, index) => index / 100) });
  for (const scene of stage?.querySelectorAll('[data-framer-name="Moment Scene"] > .framer-53Bmg') ?? []) {
    stageObserver.observe(scene);
  }

  reducedMotion.addEventListener('change', ({ matches }) => {
    if (!matches) return;
    for (const observer of observers.values()) observer.disconnect();
    for (const element of effects.keys()) element.classList.remove('lex-motion-pending');
    effects.clear();
    for (const animation of active) animation.cancel();
    active.clear();
    stopScrollEffects();
    stage?.classList.add('lex-stage-joined');
    stageObserver?.disconnect();
  });
})();
