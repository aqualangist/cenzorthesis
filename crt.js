'use strict';

(() => {
  const background = document.querySelector('.crt-background');
  if (!background) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const faults = document.createElement('div');
  faults.className = 'crt-letter-faults';
  background.append(faults);

  // Measured positions of the twelve letters in the 1983px-wide original.
  const letterBounds = [
    [450, 548], [548, 640], [640, 737], [737, 828],
    [828, 921], [921, 1020], [1020, 1105], [1105, 1200],
    [1200, 1292], [1292, 1387], [1387, 1433], [1433, 1532]
  ];
  const patterns = ['crt-contact-loose', 'crt-contact-dead', 'crt-contact-dim'];
  const modes = [
    { name: 'sync', duration: 420 },
    { name: 'dropout', duration: 520 },
    { name: 'tear', duration: 480 },
    { name: 'split', duration: 440 },
    { name: 'contacts', duration: 2250 },
    { name: 'contacts', duration: 2250 }
  ];
  let timer = null;
  let previous = '';

  function stop() {
    window.clearTimeout(timer);
    timer = null;
    background.removeAttribute('data-glitch');
    faults.replaceChildren();
  }

  function schedule(first = false) {
    stop();
    if (reducedMotion.matches || document.hidden) return;
    const wait = first ? 2600 + Math.random() * 3400 : 5500 + Math.random() * 7000;
    timer = window.setTimeout(disturb, wait);
  }

  function failContacts() {
    // Select letters whose centers are actually on screen, even on cropped desktop layouts.
    const artwork = faults.getBoundingClientRect();
    const viewport = background.getBoundingClientRect();
    const visible = letterBounds.filter(([left, right]) => {
      const center = artwork.left + ((left + right) / 2 / 1983) * artwork.width;
      return center >= viewport.left && center <= viewport.right;
    });
    const available = visible.length ? visible : letterBounds;
    const chosen = [...available];
    for (let i = chosen.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [chosen[i], chosen[j]] = [chosen[j], chosen[i]];
    }
    // On wide screens, let at least one uncovered letter participate,
    // so the disturbance is visible outside the translucent central panel.
    const panel = document.querySelector('.terminal')?.getBoundingClientRect();
    if (panel) {
      const outside = chosen.findIndex(([left, right]) => {
        const center = artwork.left + ((left + right) / 2 / 1983) * artwork.width;
        return center < panel.left || center > panel.right;
      });
      if (outside > 0) [chosen[0], chosen[outside]] = [chosen[outside], chosen[0]];
    }
    const count = Math.min(chosen.length, 2 + Math.floor(Math.random() * 3));
    chosen.slice(0, count).forEach(([left, right], index) => {
      const letter = document.createElement('span');
      letter.className = 'crt-letter-fault';
      const percent = px => `${px / 1983 * 100}%`;
      letter.style.setProperty('--contact-left', percent(left));
      letter.style.setProperty('--contact-inner-left', percent(left + 4));
      letter.style.setProperty('--contact-inner-right', percent(right - 4));
      letter.style.setProperty('--contact-right', percent(right));
      letter.style.setProperty('--contact-pattern', patterns[Math.floor(Math.random() * patterns.length)]);
      letter.style.setProperty('--contact-delay', `${index * 170 + Math.floor(Math.random() * 180)}ms`);
      letter.style.setProperty('--contact-duration', `${950 + Math.floor(Math.random() * 480)}ms`);
      faults.append(letter);
    });
  }

  function disturb() {
    if (reducedMotion.matches || document.hidden) {
      stop();
      return;
    }
    const choices = modes.filter(mode => mode.name !== previous);
    const mode = choices[Math.floor(Math.random() * choices.length)];
    previous = mode.name;
    background.dataset.glitch = mode.name;
    if (mode.name === 'contacts') failContacts();
    timer = window.setTimeout(() => schedule(), mode.duration + 30);
  }

  document.addEventListener('visibilitychange', () => schedule(true));
  if (typeof reducedMotion.addEventListener === 'function') {
    reducedMotion.addEventListener('change', () => schedule(true));
  } else if (typeof reducedMotion.addListener === 'function') {
    reducedMotion.addListener(() => schedule(true));
  }
  schedule(true);
})();
