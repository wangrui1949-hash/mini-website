(() => {
  const section = document.querySelector("#projects");
  if (!section) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  const fades = [...section.querySelectorAll("[data-fade]")];
  if (reduce.matches || !("IntersectionObserver" in window)) {
    fades.forEach((element) => element.classList.add("is-in"));
  } else {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.style.transitionDelay = `${entry.target.dataset.delay || 0}ms`;
        entry.target.classList.add("is-in");
        observer.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -10% 0px", threshold: .06 });
    fades.forEach((element) => observer.observe(element));
  }

  const stack = section.querySelector("#pj-stack");
  const cards = [...section.querySelectorAll(".pj-card")];
  let ticking = false;

  const renderStack = () => {
    ticking = false;
    if (!stack || !cards.length || reduce.matches) return;
    const rect = stack.getBoundingClientRect();
    const distance = rect.height - innerHeight;
    const progress = distance > 0 ? Math.max(0, Math.min(1, -rect.top / distance)) : 0;
    if (innerWidth < 900) {
      cards.forEach((card) => { card.style.transform = "none"; });
      return;
    }
    cards.forEach((card, index) => {
      const start = index / cards.length;
      const local = Math.min(1, Math.max(0, (progress - start) / (1 - start)));
      const target = 1 - (cards.length - 1 - index) * .03;
      const scale = cards.length - 1 - index === 0 ? 1 : 1 - local * (1 - target);
      card.style.transform = `scale(${Math.round(scale * 1000) / 1000})`;
    });
  };

  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(renderStack);
  };

  if (!reduce.matches) {
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    renderStack();
  }

  const reel = section.querySelector("#pj-reel");
  if (reel) {
    let down = false;
    let startX = 0;
    let startLeft = 0;

    reel.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      down = true;
      startX = event.clientX;
      startLeft = reel.scrollLeft;
    });
    reel.addEventListener("pointermove", (event) => {
      if (!down) return;
      const dx = event.clientX - startX;
      if (Math.abs(dx) > 6) reel.classList.add("is-dragging");
      reel.scrollLeft = startLeft - dx;
      if (Math.abs(dx) > 6) event.preventDefault();
    });
    const endDrag = () => {
      down = false;
      reel.classList.remove("is-dragging");
    };
    reel.addEventListener("pointerup", endDrag);
    reel.addEventListener("pointercancel", endDrag);
    reel.addEventListener("pointerleave", endDrag);

    section.querySelectorAll(".pj-arrow").forEach((button) => {
      button.addEventListener("click", () => {
        const slide = reel.querySelector(".pj-slide");
        const step = slide ? slide.getBoundingClientRect().width + 12 : 240;
        reel.scrollBy({ left: step * Number(button.dataset.dir), behavior: "smooth" });
      });
    });

    const video = section.querySelector("#pj-vid");
    const sound = section.querySelector("#pj-sound");
    const label = sound?.querySelector("span");
    const paint = () => {
      if (!label) return;
      label.textContent = video.muted ? "點擊開啟聲音" : "點擊關閉聲音";
      sound.classList.toggle("is-on", !video.muted);
    };
    const toggle = () => {
      video.muted = !video.muted;
      video.play().catch(() => {});
      paint();
    };
    if (video) {
      if (reduce.matches) video.pause();
      else video.play().catch(() => {});
      video.addEventListener("click", (event) => {
        event.stopPropagation();
        toggle();
      });
      sound?.addEventListener("click", (event) => {
        event.stopPropagation();
        toggle();
      });
      if ("IntersectionObserver" in window) {
        const observer = new IntersectionObserver((entries) => {
          entries.forEach((entry) => {
            if (entry.intersectionRatio > .35) {
              if (!reduce.matches) video.play().catch(() => {});
            } else {
              video.pause();
            }
          });
        }, { threshold: [0, .35, .75] });
        observer.observe(reel.closest(".pj-card") || reel);
      }
      paint();
    }
  }

  section.querySelectorAll("[data-jump]").forEach((link) => {
    link.addEventListener("click", (event) => {
      const target = link.getAttribute("href");
      if (!target || !target.startsWith("#")) return;
      if (!document.querySelector(target)) event.preventDefault();
    });
  });
})();
