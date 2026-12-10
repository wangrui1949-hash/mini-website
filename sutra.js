(() => {
  const section = document.querySelector("#sutra");
  const stage = section?.querySelector(".sutra-stage");
  const canvas = section?.querySelector(".sutra-canvas");
  const roof = section?.querySelector(".sutra-roof");
  const status = section?.querySelector(".sutra-status");
  if (!section || !stage || !canvas || !roof) return;

  const SUTRA = "觀自在菩薩行深般若波羅蜜多時照見五蘊皆空度一切苦厄舍利子色不異空空不異色色即是空空即是色受想行識亦復如是舍利子是諸法空相不生不滅不垢不淨不增不減是故空中無色無受想行識無眼耳鼻舌身意無色聲香味觸法無眼界乃至無意識界無無明亦無無明盡乃至無老死亦無老死盡無苦集滅道無智亦無得以無所得故菩提薩埵依般若波羅蜜多故心無罣礙無罣礙故無有恐怖遠離顛倒夢想究竟涅槃三世諸佛依般若波羅蜜多故得阿耨多羅三藐三菩提故知般若波羅蜜多是大神咒是大明咒是無上咒是無等等咒能除一切苦真實不虛故說般若波羅蜜多咒即說咒曰揭諦揭諦波羅揭諦波羅僧揭諦菩提薩婆訶";
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (value) => Math.max(0, Math.min(1, value));

  let particles = [];
  let columns = 0;
  let rows = 0;
  let cellWidth = 0;
  let cellHeight = 0;
  let pixelRatio = 1;
  let raf = 0;
  let visible = false;
  let inView = false;
  let wind = null;
  let controller = null;
  let resizeTimer = 0;
  let ready = false;

  const indexOf = (column, row) => row * columns + column;

  function makeGlyph(character, fontSize) {
    const box = Math.ceil(fontSize * 1.4);
    const bitmap = document.createElement("canvas");
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    bitmap.width = bitmap.height = Math.ceil(box * ratio);
    const context = bitmap.getContext("2d");
    context.scale(ratio, ratio);
    context.font = `700 ${fontSize}px "Songti TC", "Noto Serif TC", serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "#5c4640";
    context.fillText(character, box / 2, box / 2 + fontSize * .03);
    return { bitmap, size: box };
  }

  function buildGlyphs(fontSize) {
    const glyphs = new Map();
    for (const character of SUTRA) {
      if (!glyphs.has(character)) glyphs.set(character, makeGlyph(character, fontSize));
    }
    return glyphs;
  }

  function makeWindBuffer(context) {
    const length = Math.floor(context.sampleRate * 6);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    let brown = 0;
    for (let index = 0; index < length; index++) {
      const white = Math.random() * 2 - 1;
      brown = (brown + white * .018) / 1.018;
      data[index] = brown * 3.1;
    }
    const fade = Math.floor(context.sampleRate * .35);
    for (let index = 0; index < fade; index++) {
      const mix = index / fade;
      data[length - fade + index] =
        data[length - fade + index] * (1 - mix) + data[index] * mix;
    }
    return buffer;
  }

  function ensureWind() {
    if (wind) return wind;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    const context = new AudioContext();
    const source = context.createBufferSource();
    source.buffer = makeWindBuffer(context);
    source.loop = true;
    const highpass = context.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = 70;
    const lowpass = context.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = 620;
    lowpass.Q.value = .55;
    const gain = context.createGain();
    gain.gain.value = 0;
    const lfo = context.createOscillator();
    lfo.frequency.value = .055;
    const lfoGain = context.createGain();
    lfoGain.gain.value = 150;
    source.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(gain);
    gain.connect(context.destination);
    lfo.connect(lfoGain);
    lfoGain.connect(lowpass.frequency);
    source.start();
    lfo.start();
    wind = { context, gain };
    return wind;
  }

  function setWind(on) {
    if (!on && !wind) return;
    const audio = ensureWind();
    if (!audio) return;
    if (audio.context.state === "suspended") audio.context.resume().catch(() => {});
    const now = audio.context.currentTime;
    audio.gain.gain.cancelScheduledValues(now);
    audio.gain.gain.setTargetAtTime(on ? .038 : 0, now, .8);
  }

  function step() {
    const now = performance.now();
    const damping = .8;
    const spring = .16;
    for (const particle of particles) {
      const swayX = Math.sin(now * .00045 + particle.column * .55 + particle.row * .18) * .55;
      const swayY = Math.cos(now * .00036 + particle.row * .32) * .18;
      if (particle.pinned) {
        particle.x = particle.homeX + swayX * .25;
        particle.y = particle.homeY + swayY * .25;
        particle.ox = particle.x;
        particle.oy = particle.y;
        continue;
      }
      const vx = (particle.x - particle.ox) * damping;
      const vy = (particle.y - particle.oy) * damping;
      particle.ox = particle.x;
      particle.oy = particle.y;
      particle.x += vx + (particle.homeX + swayX - particle.x) * spring;
      particle.y += vy + (particle.homeY + swayY - particle.y) * spring;
    }
  }

  function draw() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const context = canvas.getContext("2d");
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, width, height);
    for (const particle of particles) {
      const angle = Math.max(-.28, Math.min(.28, (particle.x - particle.homeX) * .018));
      const glyph = particle.glyph;
      context.save();
      context.translate(particle.x, particle.y);
      context.rotate(angle);
      context.drawImage(glyph.bitmap, -glyph.size / 2, -glyph.size / 2, glyph.size, glyph.size);
      context.restore();
    }
  }

  function tick() {
    raf = 0;
    if (!visible) return;
    if (!REDUCED.matches) step();
    draw();
    if (!REDUCED.matches) raf = requestAnimationFrame(tick);
  }

  function wake() {
    if (!ready || !visible) return;
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function init() {
    if (!roof.complete || !roof.naturalWidth) return;
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    const mobile = width < 640;
    const tablet = width < 1024;
    columns = mobile ? 7 : tablet ? 14 : 18;
    rows = mobile ? 14 : tablet ? 24 : 30;
    const roofRect = roof.getBoundingClientRect();
    const stageRect = stage.getBoundingClientRect();
    const stringAreaWidth = roofRect.width * (mobile ? .65 : .55);
    const stringAreaHeight = mobile ? 180 : tablet ? 320 : 380;
    cellWidth = stringAreaWidth / (columns - 1);
    cellHeight = stringAreaHeight / (rows - 1);
    const fontSize = Math.max(10, cellHeight * 1.1);
    const glyphs = buildGlyphs(fontSize);
    const originX = stageRect.width / 2 - stringAreaWidth / 2;
    const originY = roofRect.bottom - stageRect.top - 10;
    particles = [];
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const x = originX + column * cellWidth;
        const y = originY + row * cellHeight;
        const character = SUTRA[(column * rows + row) % SUTRA.length];
        particles.push({
          x, y, ox: x, oy: y, homeX: x, homeY: y,
          pinned: row === 0,
          row, column,
          glyph: glyphs.get(character)
        });
      }
    }
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ready = true;
    if (REDUCED.matches) {
      for (let index = 0; index < 80; index++) step();
    }
    draw();

    canvas.addEventListener("pointermove", (event) => {
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const radius = 105;
      const radiusSquared = radius * radius;
      let touched = false;
      for (const particle of particles) {
        const dx = particle.x - x;
        const dy = particle.y - y;
        const distanceSquared = dx * dx + dy * dy;
        if (distanceSquared >= radiusSquared) continue;
        const falloff = 1 - distanceSquared / radiusSquared;
        const push = falloff * falloff * (3 - 2 * falloff) * 6.5;
        const angle = Math.atan2(dy, dx);
        particle.x += Math.cos(angle) * push;
        particle.y += Math.sin(angle) * push * .8;
        touched = true;
      }
      if (touched) {
        if (REDUCED.matches) draw();
        else wake();
      }
    }, { signal });

    canvas.addEventListener("pointerdown", () => setWind(inView), { signal, passive: true });
    if (status) status.textContent = "心經簾子已載入，滑過經文會隨風擺動。";
    wake();
  }

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      inView = entry.isIntersecting;
      section.classList.toggle("is-inview", inView);
      visible = inView;
      setWind(inView);
      if (inView) {
        if (!raf) wake();
      } else {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    }
  }, { threshold: .18 });
  observer.observe(section);

  const resizeObserver = new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      ready = false;
      cancelAnimationFrame(raf);
      raf = 0;
      init();
      if (visible) wake();
    }, 120);
  });
  resizeObserver.observe(stage);

  if (roof.complete && roof.naturalWidth) init();
  else roof.addEventListener("load", init, { once: true });
  const unlockWind = () => setWind(inView);
  window.addEventListener("pointerdown", unlockWind, { once: true, passive: true });
  window.addEventListener("touchstart", unlockWind, { once: true, passive: true });
  window.addEventListener("keydown", unlockWind, { once: true });
  window.addEventListener("wheel", unlockWind, { once: true, passive: true });
  REDUCED.addEventListener?.("change", () => {
    cancelAnimationFrame(raf);
    raf = 0;
    if (REDUCED.matches) {
      for (let index = 0; index < 80; index++) step();
      draw();
    } else {
      wake();
    }
  });
})();
