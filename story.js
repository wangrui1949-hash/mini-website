(() => {
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const pad4 = (n) => String(n).padStart(4, "0");

  /* ---------- 滾動抽格：首屏與尾聲共用 ---------- */
  const createScrub = ({ root, canvas, dir, count, onProgress, onLoad, lazy = false }) => {
    const ctx = canvas.getContext("2d", { alpha: false });
    const frames = new Array(count);
    let started = false;
    let loaded = 0;
    let target = 0;
    let cur = 0;
    let raf = 0;
    let lastPos = -1;

    const paint = (pos) => {
      const i = Math.floor(pos);
      const f = pos - i;
      const a = frames[i];
      const b = frames[Math.min(i + 1, count - 1)];
      ctx.fillStyle = "#040405";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (a && a.complete && a.naturalWidth) ctx.drawImage(a, 0, 0, canvas.width, canvas.height);
      if (f > 0.004 && b && b.complete && b.naturalWidth) {
        ctx.globalAlpha = f;
        ctx.drawImage(b, 0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = 1;
      }
    };

    const tick = () => {
      cur = lerp(cur, target, 0.2);
      if (Math.abs(target - cur) < 0.0004) cur = target;
      const pos = cur * (count - 1);
      if (Math.abs(pos - lastPos) > 0.008) {
        lastPos = pos;
        paint(pos);
      }
      onProgress(cur, pos);
      raf = cur === target ? 0 : requestAnimationFrame(tick);
    };

    const load = () => {
      if (started) return;
      started = true;
      for (let i = 0; i < count; i += 1) {
        const img = new Image();
        img.decoding = "async";
        img.src = `${dir}${pad4(i + 1)}.webp`;
        img.addEventListener("load", () => {
          loaded += 1;
          if (onLoad) onLoad(loaded / count);
          if (Math.abs(Math.round(cur * (count - 1)) - i) <= 2) {
            lastPos = -1;
            if (!raf) raf = requestAnimationFrame(tick);
          }
        }, { once: true });
        img.addEventListener("error", () => { loaded += 1; }, { once: true });
        frames[i] = img;
      }
    };

    const progress = () => {
      const span = root.offsetHeight - window.innerHeight;
      if (span <= 0) return 0;
      return clamp(-root.getBoundingClientRect().top / span);
    };

    const near = () => {
      const rect = root.getBoundingClientRect();
      return rect.top < window.innerHeight * 2.2;
    };

    const kick = () => {
      target = progress();
      if (!lazy || near()) load();
      if (!raf) raf = requestAnimationFrame(tick);
    };

    kick();
    return { kick, sync: () => { target = progress(); cur = target; lastPos = -1; tick(); } };
  };

  /* ---------- loader ---------- */
  const loader = document.getElementById("loader");
  let loaderDone = false;
  const finishLoad = () => {
    if (loaderDone) return;
    loaderDone = true;
    loader.classList.add("done");
  };

  /* ---------- 01 首屏 ---------- */
  const intro = document.querySelector(".intro");
  const introStage = document.querySelector(".intro-stage");
  const introDoor = document.querySelector(".intro-door");
  const introThoughts = [...document.querySelectorAll(".intro-thoughts p")];
  const introPrayer = document.querySelector(".intro-prayer");
  const introEyes = document.querySelector(".intro-eyes");
  const buddhaCallout = document.querySelector(".buddha-callout");
  const buddhaNotes = [
    { el: document.querySelector(".buddha-note-name"), start: .55, anchor: [.458, .225] },
    { el: document.querySelector(".buddha-note-who"), start: .60, anchor: [.52, .46] },
    { el: document.querySelector(".buddha-note-meaning"), start: .65, anchor: [.462, .337] }
  ].filter((note) => note.el);
  let introP = 0;

  const holdIntroProgress = (p) => {
    const holdStart = .445;
    const holdEnd = .575;
    if (p <= holdStart) return p;
    if (p < holdEnd) return holdStart;
    return holdStart + (p - holdEnd) / (1 - holdEnd) * (1 - holdStart);
  };

  const setNarration = (element, alpha, rise) => {
    if (!element) return;
    element.style.opacity = alpha.toFixed(3);
    element.style.transform = rise;
  };

  const coverPoint = (nx, ny) => {
    const width = introStage.clientWidth;
    const height = introStage.clientHeight;
    const scale = Math.max(width / 1600, height / 900);
    const imageWidth = 1600 * scale;
    const imageHeight = 900 * scale;
    return {
      x: (width - imageWidth) / 2 + nx * imageWidth,
      y: (height - imageHeight) / 2 + ny * imageHeight
    };
  };

  const paintBuddhaNote = (note) => {
    const { el, start, anchor } = note;
    const alpha = smooth((introP - start) / .03) * (1 - smooth((introP - .79) / .035));
    el.style.opacity = alpha.toFixed(3);
    el.classList.toggle("is-visible", alpha > .002);
    if (alpha <= .002) return;

    const dot = el.querySelector(".buddha-dot");
    const leader = el.querySelector(".buddha-leader");
    const leaderPath = leader?.querySelector("path");
    const card = el.querySelector(".buddha-note-card");
    if (!dot || !leader || !leaderPath || !card) return;

    const drift = .045 * smooth((introP - .55) / .25);
    const point = coverPoint(anchor[0], anchor[1] - drift);
    dot.style.setProperty("--dot-x", `${point.x.toFixed(1)}px`);
    dot.style.setProperty("--dot-y", `${point.y.toFixed(1)}px`);

    const width = introStage.clientWidth;
    const height = introStage.clientHeight;
    const cardRect = card.getBoundingClientRect();
    const stageRect = introStage.getBoundingClientRect();
    const isLeft = el.classList.contains("is-left");
    const endX = (isLeft ? cardRect.right : cardRect.left) - stageRect.left;
    const endY = cardRect.top - stageRect.top + Math.min(46, cardRect.height * .2);
    const elbow = point.x + (isLeft ? -1 : 1) * Math.max(24, Math.abs(endX - point.x) * .25);
    leader.setAttribute("viewBox", `0 0 ${width} ${height}`);
    leaderPath.setAttribute("d",
      `M${point.x.toFixed(1)} ${point.y.toFixed(1)} L${elbow.toFixed(1)} ${point.y.toFixed(1)} L${endX.toFixed(1)} ${endY.toFixed(1)}`);
  };

  const paintBuddhaCallout = () => {
    if (!buddhaCallout) return;
    buddhaNotes.forEach(paintBuddhaNote);
  };

  const hero = createScrub({
    root: intro,
    canvas: document.getElementById("hero-frame"),
    dir: "frames/f_",
    count: 173,
    onLoad: (ratio) => {
      loader.style.setProperty("--load", `${(ratio * 100).toFixed(1)}%`);
      if (ratio >= 1) finishLoad();
    },
    onProgress: (p, pos) => {
      introStage.style.setProperty("--copy", (1 - smooth((p - 0.012) / 0.09)).toFixed(3));
      introStage.style.setProperty("--nav", (1 - smooth((p - 0.02) / 0.07)).toFixed(3));
      introStage.style.setProperty("--hp", p.toFixed(4));
      introStage.style.setProperty("--fade", smooth((p - 0.9) / 0.1).toFixed(3));
      const timelineP = holdIntroProgress(p);
      introP = timelineP;
      const doorAlpha = smooth((p - .025) / .045) * (1 - smooth((p - .14) / .055));
      setNarration(introDoor, doorAlpha, `translate3d(0,${(34 - smooth((p - .025) / .12) * 66).toFixed(1)}px,0)`);
      introThoughts.forEach((line, index) => {
        const start = .15 + index * .085;
        const alpha = smooth((timelineP - start) / .028) * (1 - smooth((timelineP - .56) / .06));
        const rise = 34 * (1 - smooth((timelineP - start) / .1));
        setNarration(line, alpha, `translate3d(0,${rise.toFixed(1)}px,0)`);
      });
      const prayerAlpha = smooth((timelineP - .8) / .05) * (1 - smooth((timelineP - .91) / .055));
      setNarration(introPrayer, prayerAlpha, `translate3d(0,${(30 - smooth((timelineP - .8) / .12) * 54).toFixed(1)}px,0)`);
      const eyesAlpha = smooth((timelineP - .925) / .045) * (1 - smooth((timelineP - .958) / .012));
      setNarration(introEyes, eyesAlpha, `translate3d(-50%,${(34 - smooth((timelineP - .925) / .07) * 48).toFixed(1)}px,0)`);
      paintBuddhaCallout();
    }
  });
  setTimeout(finishLoad, 6000);

  /* ---------- 03 時間線：紙本墨線 ---------- */
  const story = document.getElementById("tl-story");
  const thread = document.getElementById("tl-thread");
  const threadGhost = document.getElementById("thread-ghost");
  const threadDraw = document.getElementById("thread-draw");
  const threadGrad = document.getElementById("thread-grad");
  const tip = document.getElementById("tl-tip");
  const tlCards = [...document.querySelectorAll(".tl-card")];

  let threadLen = 0;
  let tlCur = 0;
  let tlTarget = 0;
  let tlRaf = 0;
  let storyW = 0;
  let storyH = 0;
  let knots = [];

  const threadX = (y) => {
    const mobile = storyW < 760;
    const cx = mobile ? 26 : storyW / 2;
    const amp = mobile ? 5 : Math.min(18, storyW * 0.012);
    return cx + Math.sin(y / 150) * amp + Math.sin(y / 57) * amp * 0.35;
  };

  const tlProgress = () => {
    const rect = story.getBoundingClientRect();
    const start = window.innerHeight * 0.78;
    const end = window.innerHeight * 0.28;
    return clamp((start - rect.top) / (rect.height + start - end));
  };

  const paintTL = () => {
    if (!threadLen) return;
    threadDraw.style.strokeDashoffset = `${(threadLen * (1 - tlCur)).toFixed(2)}`;
    if (tlCur > 0.002 && tlCur < 0.998) {
      const pt = threadDraw.getPointAtLength(threadLen * tlCur);
      tip.style.left = `${pt.x.toFixed(2)}px`;
      tip.style.top = `${pt.y.toFixed(2)}px`;
      tip.classList.add("is-on");
    } else {
      tip.classList.remove("is-on");
    }
  };

  const tlTick = () => {
    tlCur = lerp(tlCur, tlTarget, 0.18);
    if (Math.abs(tlTarget - tlCur) < 0.0004) tlCur = tlTarget;
    paintTL();
    tlRaf = tlCur === tlTarget ? 0 : requestAnimationFrame(tlTick);
  };

  const buildThread = () => {
    storyW = story.clientWidth;
    storyH = story.scrollHeight;
    const step = 34;
    const pts = [];
    for (let y = -12; y <= storyH + 12; y += step) pts.push([threadX(y), y]);

    let d = `M ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p0 = pts[i - 1] || pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] || p2;
      const c1x = p1[0] + (p2[0] - p0[0]) / 6;
      const c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6;
      const c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`;
    }

    thread.setAttribute("viewBox", `0 0 ${storyW} ${storyH}`);
    thread.setAttribute("width", storyW);
    thread.setAttribute("height", storyH);
    threadGhost.setAttribute("d", d);
    threadDraw.setAttribute("d", d);
    threadGrad.setAttribute("y2", storyH);
    threadLen = threadDraw.getTotalLength();
    threadDraw.style.strokeDasharray = `${threadLen}`;

    knots.forEach((knot) => knot.remove());
    knots = tlCards.map((card) => {
      const knot = document.createElement("i");
      knot.className = `tl-knot${card.classList.contains("is-future") ? " is-future" : ""}`;
      const y = card.offsetTop + card.offsetHeight / 2;
      knot.style.left = `${threadX(y).toFixed(2)}px`;
      knot.style.top = `${y.toFixed(2)}px`;
      story.appendChild(knot);
      return knot;
    });

    tlCur = tlTarget = tlProgress();
    paintTL();
  };

  const onTLScroll = () => {
    tlTarget = tlProgress();
    if (!tlRaf) tlRaf = requestAnimationFrame(tlTick);
  };

  if ("IntersectionObserver" in window) {
    const cardIO = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) e.target.classList.add("is-in");
      });
    }, { rootMargin: "0px 0px -10% 0px", threshold: 0.14 });
    tlCards.forEach((card) => cardIO.observe(card));
  }

  /* ---------- 05 尾聲 ---------- */
  const ending = document.querySelector(".ending");
  const endStage = document.querySelector(".ending-stage");
  const copy1 = document.getElementById("end-copy-1");
  const copy2 = document.getElementById("end-copy-2");

  const tail = createScrub({
    root: ending,
    canvas: document.getElementById("end-frame"),
    dir: "frames_end/e_",
    count: 144,
    lazy: true,
    onProgress: (p) => {
      const a = smooth((p - 0.02) / 0.07) * (1 - smooth((p - 0.4) / 0.1));
      const b = smooth((p - 0.46) / 0.08) * (1 - smooth((p - 0.9) / 0.08));
      copy1.style.setProperty("--show", a.toFixed(3));
      copy1.style.opacity = a.toFixed(3);
      copy1.style.transform = `translateY(${((1 - a) * 14).toFixed(1)}px)`;
      copy2.style.opacity = b.toFixed(3);
      copy2.style.transform = `translateY(${((1 - b) * 14).toFixed(1)}px)`;
      endStage.style.setProperty("--show-foot", (1 - smooth((p - 0.2) / 0.2)).toFixed(3));
      endStage.style.setProperty("--efade", smooth((p - 0.94) / 0.06).toFixed(3));
    }
  });

  /* ---------- 驅動 ---------- */
  window.addEventListener("scroll", () => {
    hero.kick();
    tail.kick();
  }, { passive: true });

  const relayout = () => {
    hero.kick();
    tail.kick();
  };
  window.addEventListener("resize", relayout);
  window.addEventListener("load", relayout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);

  hero.sync();
})();
