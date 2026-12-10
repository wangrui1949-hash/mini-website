(() => {
  const chapter = document.querySelector("#recall");
  const select = (selector) => chapter.querySelector(selector);
  const stage = select(".ritual-stage");
  const camera = select(".ritual-camera");
  const scene = select(".ritual-walk-scene");
  const fallback = select(".ritual-fallback");
  const canvas = select(".ritual-scene-canvas");
  const titleCanvas = select(".ritual-title-canvas");
  const sky = select(".ritual-sky");
  const still = select(".ritual-still");
  const walk = select(".ritual-walk");
  const profile = select(".ritual-profile");
  const closeup = profile.querySelector("video");
  const shots = [...chapter.querySelectorAll(".ritual-shot")];
  const captions = [...chapter.querySelectorAll(".ritual-caption")];
  const rays = select(".ritual-rays");
  const timeline = select(".ritual-timeline");
  const timelineCards = [...chapter.querySelectorAll(".rt-card")];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const coarse = matchMedia("(pointer: coarse)");
  const origin = "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/";
  const plate = (name, width = 1920) => `https://images.higgs.ai/?default=1&output=webp&url=${encodeURIComponent(origin + name)}&w=${width}&q=85`;
  const sheetUrl = plate("hf_20261116_132457_b594b0d9-ca5f-40d6-bfbc-0305d9bcf48c.png", 1200);
  const clamp = (value) => Math.min(1, Math.max(0, value));
  const sine = (value) => (1 - Math.cos(Math.PI * clamp(value))) / 2;
  const PACE = 1.18;
  const originalCaptions = captions.map((caption) => caption.querySelector("p").innerHTML);

  let width, height, portrait, unit, profileWidth, profileHeight, profileCenter;
  let renderer, title, assetsStarted = false, assetsReady = false;
  let entry = null, reveal = null, lastTick = 0, frame = 0, previousPaint = -1;
  let scrolled = 0, target = 0, tilt = 0, mouseX = 0, mouseY = 0, gazeX = 0, gazeY = 0;
  let active = false, layoutDirty = true;

  const position = (element, left, top, scale = 1) => {
    element.style.transform = `translate3d(${left.toFixed(2)}px,${top.toFixed(2)}px,0) scale(${scale})`;
  };

  function splitCaption(caption, index) {
    const paragraph = caption.querySelector("p");
    paragraph.innerHTML = originalCaptions[index];
    const words = [];
    for (const node of [...paragraph.childNodes]) {
      const highlighted = node.nodeName === "EM";
      for (const token of node.textContent.trim().split(/\s+/).filter(Boolean)) {
        const word = document.createElement(highlighted ? "em" : "span");
        word.textContent = token;
        words.push(word);
      }
    }
    paragraph.replaceChildren();
    words.forEach((word, offset) => paragraph.append(offset ? " " : "", word));
    const lines = [];
    let previousTop = -Infinity;
    words.forEach((word) => {
      if (Math.abs(word.offsetTop - previousTop) > 2) lines.push([]);
      previousTop = word.offsetTop;
      lines[lines.length - 1].push(word);
    });
    paragraph.replaceChildren();
    lines.forEach((wordsInLine, lineIndex) => {
      const line = document.createElement("span");
      const text = document.createElement("span");
      line.className = "line";
      line.style.setProperty("--rise-delay", `${lineIndex * (lines.length > 4 ? 150 : 200)}ms`);
      line.style.setProperty("--fade-delay", `${300 + lineIndex * (lines.length > 4 ? 150 : 100)}ms`);
      wordsInLine.forEach((word, offset) => text.append(offset ? " " : "", word));
      line.append(text);
      paragraph.append(line, " ");
    });
  }

  function setLayout() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    portrait = width < height;
    unit = height / 3.1534;
    profileWidth = portrait ? Math.min(2.5 * width, height * .62 * 1.768) : Math.min(width * 1.02, height * 1.05 * 1.768);
    profileHeight = profileWidth / 1.768;
    profileCenter = height * 5.35;
    profile.style.width = `${profileWidth}px`;
    profile.style.height = `${profileHeight}px`;
    const captionUnit = portrait ? Math.min(1, width / 400) : Math.max(.68, Math.min(1, width / 1280, height / 820));
    chapter.style.setProperty("--caption-unit", captionUnit);
    const mobileWidths = [.63, .70, .63, .60];
    captions.forEach((caption, index) => {
      caption.style.width = `${portrait ? width * mobileWidths[index] : (index < 2 ? 400 : 350) * captionUnit}px`;
    });
    shots.forEach((shot, index) => {
      shot.style.width = `${(index === 0 || portrait ? .45 : .63) * unit}px`;
      shot.style.height = `${(index === 0 || portrait ? .25 : .33) * unit}px`;
    });
    layoutDirty = false;
  }

  for (let index = 0; index < 16; index++) {
    const angle = index / 16 * Math.PI * 2 + .2;
    if (Math.abs(Math.cos(angle)) < .27) continue;
    const start = (.62 + index % 3 * .06) * 640 / 2.2;
    const end = start + (.16 + index % 2 * .1) * 640 / 2.2;
    const point = (radius) => `${320 + Math.cos(angle) * radius} ${129.6 + Math.sin(angle) * radius * .8}`;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", `M${point(start)} L${point(end)}`);
    rays.append(path);
  }

  function trackAsset(promise) {
    return promise.catch(() => {});
  }
  function startAssets() {
    if (assetsStarted) return;
    assetsStarted = true;
    const watchImage = (image, src) => {
      image.src = src;
      return trackAsset(image.decode());
    };
    chapter.style.setProperty("--art-sheet", `url("${sheetUrl}")`);
    const images = [
      watchImage(sky, plate("hf_20261116_132449_26d82315-abf6-4311-b6b4-71c81c15f712.png")),
      watchImage(still, plate("hf_20261116_132450_c746de23-2974-48ff-89d8-6ba1886906ba.png")),
      watchImage(new Image(), sheetUrl)
    ];
    const fonts = ["400 32px Oranienbaum", "500 15px Rounded", "800 15px Rounded", "400 44px Allura"]
      .map((spec) => trackAsset(document.fonts.load(spec)));
    Promise.all(fonts).then(() => {
      layoutDirty = true;
      requestUpdate();
    });
    const walkLoaded = new Promise((resolve) => {
      walk.addEventListener("loadeddata", resolve, { once: true });
      walk.addEventListener("error", resolve, { once: true });
      setTimeout(resolve, 4000);
    });
    walk.crossOrigin = "anonymous";
    walk.preload = motion.matches ? "none" : "auto";
    walk.poster = still.src;
    walk.src = origin + "hf_20261116_132611_2daae1e8-e73d-48c8-b7be-1597258b98a0.mp4";
    closeup.poster = plate("hf_20261116_132452_1ff5332e-e436-47d0-9c14-29b88f1024ce.png");
    closeup.src = origin + "hf_20261116_132846_a3c9d943-dcf7-4506-bc11-42b5dbc2be1b.mp4";
    Promise.all([...images, ...fonts, trackAsset(walkLoaded)]).then(() => { assetsReady = true; });
  }

  function playWhenVisible(video, shouldPlay) {
    if (shouldPlay && !motion.matches && !document.hidden) {
      if (video.dataset.playing !== "true") {
        video.dataset.playing = "true";
        video.play().catch(() => { video.dataset.playing = "blocked"; });
      }
    } else if (video.dataset.playing) {
      delete video.dataset.playing;
      video.pause();
    }
  }

  function placePanels(time, scrollPos) {
    const sceneEnd = 2.35 * height;
    shots.forEach((shot, index) => {
      const right = index === 1;
      const edge = portrait ? width * .03 : unit * .3;
      const x = right ? width - edge - shot.offsetWidth : edge;
      const y = sceneEnd - (right ? 1.2 : portrait ? 3.3 : 1.95) * unit - shot.offsetHeight;
      const bob = motion.matches ? 0 : Math.sin(time * 1.1 + index * Math.PI) * (right ? 2 : 4);
      const top = height / 2 + (y - scrollPos - height / 2) * (5 / 4.9) + bob;
      position(shot, x, top);
      if (top + shot.offsetHeight / 2 < height * .92) shot.classList.add("is-shown");
    });
    const profileTop = profileCenter - scrollPos - profileHeight / 2;
    position(profile, (width - profileWidth) / 2, profileTop);
    const profileVisible = scrollPos > height * 4.0 &&
      profileTop < height * .88 && profileTop + profileHeight > height * .04;
    profile.classList.toggle("is-shown", profileVisible);
    playWhenVisible(closeup, active && profileVisible && profileTop < height && profileTop + profileHeight > 0);
    rays.style.strokeDashoffset = motion.matches ? 0 : -time * 24;
    const firstCaptionY = 1.35 * height + Math.max(64, .08 * height);
    captions.forEach((caption, index) => {
      const cardWidth = caption.offsetWidth;
      const cardHeight = caption.offsetHeight;
      let x, y;
      if (index < 2) {
        x = index === 0 ? (portrait ? width * .04 : unit * .4) : width - cardWidth - (portrait ? width * .04 : unit * .4);
        y = portrait ? firstCaptionY + (index === 0 ? 0 : captions[0].offsetHeight + 10) :
          sceneEnd - unit * (index === 0 ? 1.4 : .55) - cardHeight;
      } else if (portrait) {
        x = index === 2 ? width * .95 - cardWidth : width * .05;
        y = index === 2 ? profileCenter - .455 * profileHeight - cardHeight : profileCenter + .25 * profileHeight;
      } else {
        const side = index === 2 ? -1 : 1;
        x = width / 2 + side * 1.1 * unit - cardWidth / 2;
        y = profileCenter + side * .5 * unit - cardHeight / 2;
      }
      const depth = portrait ? 1 : 5 / 4.55;
      const top = height / 2 + (y - scrollPos - height / 2) * depth;
      position(caption, x, top);
      if (top < .95 * height && top + cardHeight < 1.1 * height) caption.classList.add("is-shown");
    });
  }

  function update(now) {
    frame = 0;
    if (!active || document.hidden) return;
    if (layoutDirty) setLayout();
    if (!renderer && window.createRitualRenderer) renderer = window.createRitualRenderer({ canvas, walk, sky, still });
    const delta = Math.min(.05, Math.max(0, (now - lastTick) / 1000));
    lastTick = now;
    const time = now / 1000;
    const age = Math.max(0, (now - entry) / 1000);
    const reduced = motion.matches;
    const damp = 1 - (coarse.matches ? .1 : .92) ** (delta * 60);
    const previous = scrolled;
    scrolled += (target - scrolled) * (reduced ? 1 : damp);
    const story = scrolled / PACE;
    const fall = clamp(story / (height * 1.35));
    const skipped = target > height * .16;
    if (reveal === null && (reduced || skipped || (assetsReady && age >= 3.2) || age >= 9)) reveal = now;
    const elapsed = reveal === null ? -10 : (now - reveal) / 1000;
    const beat = (delay, duration) => Math.max(clamp((elapsed - delay) / duration), reduced ? 1 : fall);
    const chrome = beat(3, 1.2);
    stage.style.setProperty("--chrome-opacity", chrome);
    const titleReveal = 1 - (1 - beat(1, 7)) ** 3;
    const skyReveal = beat(.3, 5.5);
    const cloudReveal = beat(2, 3);
    stage.classList.toggle("on-paper", fall > .27);
    const timelineStart = height * 1.40;
    const timelineEnd = height * 3.70;
    const timelineExit = height * 3.95;
    const timelineProgress = clamp((story - timelineStart) / (timelineEnd - timelineStart));
    const timelineAlpha = clamp(Math.min(
      (story - (timelineStart - .1 * height)) / (.18 * height),
      (timelineExit - story) / (.18 * height)
    ));
    const timelineVisible = timelineAlpha > .002;
    const step = timelineProgress * (timelineCards.length - 1);
    const activeIndex = Math.min(timelineCards.length - 1, Math.max(0, Math.round(step)));
    timelineCards.forEach((card, index) => {
      const local = step - index;
      const drift = reduced ? 0 : Math.max(-28, Math.min(28, local * -44));
      card.style.setProperty("--drift", `${drift.toFixed(2)}px`);
      card.classList.toggle("is-live", index === activeIndex && timelineVisible);
      card.classList.toggle("is-past", index < activeIndex);
    });
    stage.classList.toggle("timeline-final", timelineVisible && activeIndex === timelineCards.length - 1);
    stage.classList.toggle("timeline-exit", story > height * 3.75);
    stage.classList.toggle("after-timeline", story > height * 1.30);
    stage.style.setProperty("--timeline-alpha", timelineAlpha.toFixed(3));
    stage.style.setProperty("--timeline-visibility", timelineVisible ? "visible" : "hidden");
    stage.classList.toggle("timeline-on", timelineVisible);
    const sceneExit = sine(clamp((story - height * 3.78) / (height * .3)));
    const gazeEase = 1 - .96 ** (delta * 60);
    gazeX += (mouseX - gazeX) * gazeEase;
    gazeY += (mouseY - gazeY) * gazeEase;
    const targetTilt = Math.max(-.2, Math.min(.2, (scrolled - previous) * .0032));
    tilt += (targetTilt - tilt) * (1 - .95 ** (delta * 60));
    const interactive = !reduced && !coarse.matches;
    const rotateX = interactive ? -tilt - gazeY * .0997 : 0;
    const rotateY = interactive ? gazeX * .0997 : 0;
    camera.style.transform = `rotateX(${rotateX}rad) rotateY(${rotateY}rad)`;
    const overscan = 1 + Math.max(Math.abs(rotateX), Math.abs(rotateY)) * .5;
    scene.style.transform = `scale(${overscan})`;
    scene.style.opacity = (1 - sceneExit).toFixed(3);
    const alpha = clamp((6 - chapter.getBoundingClientRect().top / height * 100) / 6);
    stage.style.setProperty("--entry-alpha", alpha);
    const walkVisible = story < height * 4.02;
    playWhenVisible(walk, walkVisible && reveal !== null);
    if (reveal !== null && closeup.preload === "none" && !reduced) closeup.preload = "auto";
    const renderStep = Math.floor(time * 24);
    if (walkVisible && (renderStep !== previousPaint || reduced)) {
      previousPaint = renderStep;
      const state = { progress: fall, time, skyReveal, cloudReveal, titleReveal, reduced, pointerX: interactive ? gazeX : 0, pointerY: interactive ? gazeY : 0 };
      const painted = renderer?.draw(state);
      canvas.classList.toggle("is-painted", !!painted);
      fallback.classList.toggle("is-playing", !reduced && walk.readyState >= 2 && !walk.paused);
      const padY = .06 + .07 * clamp((height - 664) / 136);
      const innerH = height * (1 - padY);
      let walkWidth = Math.max(width * 1.04, innerH * 1.772 * 1.04);
      if (portrait) walkWidth = Math.min(walkWidth, height * .8 * 1.772);
      scene.style.setProperty("--walk-width", `${walkWidth}px`);
      scene.style.setProperty("--walk-bottom", `${(height + innerH) / 2 + .035 * walkWidth / 1.772 + (1 - fall) * height * 1.35 * 5 / 7}px`);
      scene.style.setProperty("--border-x", 1 - fall * (portrait ? .12 : .19));
      scene.style.setProperty("--border-y", 1 - fall * (padY + .04));
      scene.style.setProperty("--title-y", `${height * ((portrait ? .36 : .40) - fall * 1.35)}px`);
      scene.style.setProperty("--title-opacity", titleReveal);
      const hasTitle = title && title.draw(state) !== false;
      titleCanvas.classList.toggle("is-painted", !!hasTitle);
      chapter.classList.toggle("has-title", !!hasTitle);
    }
    placePanels(time, story);
    if (!reduced) frame = requestAnimationFrame(update);
  }

  function requestUpdate() {
    const top = chapter.getBoundingClientRect().top;
    const view = stage.clientHeight;
    if (top < view * 1.6 && top + chapter.offsetHeight > -view) startAssets();
    const inside = top <= view * .06 && top + chapter.offsetHeight > 0;
    if (!inside || document.hidden) {
      if (active) {
        active = false;
        stage.classList.remove("is-active");
        stage.inert = true;
        playWhenVisible(walk, false);
        playWhenVisible(closeup, false);
        cancelAnimationFrame(frame);
        frame = 0;
      }
      return;
    }
    target = Math.max(0, Math.min(view * 4.90 * PACE, -top - .22 * view));
    if (!active) {
      active = true;
      const now = performance.now();
      entry ??= now;
      scrolled = target;
      lastTick = now - 16;
      stage.inert = false;
      stage.classList.add("is-active");
    }
    if (!frame) frame = requestAnimationFrame(update);
  }

  stage.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    mouseX = 2 * event.clientX / width - 1;
    mouseY = 2 * event.clientY / height - 1;
  });
  stage.addEventListener("pointerleave", () => { mouseX = mouseY = 0; });
  window.addEventListener("scroll", requestUpdate, { passive: true });
  window.addEventListener("resize", () => { layoutDirty = true; requestUpdate(); });
  document.addEventListener("visibilitychange", requestUpdate);
  motion.addEventListener("change", () => { previousPaint = -1; requestUpdate(); });
  [sky, still, walk, closeup].forEach((source) => {
    source.addEventListener("load", requestUpdate);
    source.addEventListener("loadeddata", requestUpdate);
  });
  requestUpdate();
})();
