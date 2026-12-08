const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

async function initHomeMotion() {
  if (prefersReducedMotion) return;

  try {
    const { animate, stagger, inView } = await import("https://cdn.jsdelivr.net/npm/motion@latest/+esm");
    document.documentElement.classList.add("motion-js");

    // 1. Hero copy staggered entrance
    const heroItems = document.querySelectorAll(".hero-copy > *");
    if (heroItems.length) {
      animate(
        heroItems,
        { opacity: [0, 1], y: [18, 0] },
        { duration: 0.65, delay: stagger(0.08), ease: [0.22, 1, 0.36, 1] }
      );
    }

    // 2. Main CloudFolio Logo card -> continuous autonomous levitation
    const studioCard = document.querySelector(".studio-card");
    if (studioCard) {
      const enter = animate(
        studioCard,
        { opacity: [0, 1], scale: [0.94, 1], y: [24, 0], rotate: [2.5, 1] },
        { duration: 0.75, delay: 0.14, ease: [0.22, 1, 0.36, 1] }
      );
      enter.finished.then(() => {
        animate(
          studioCard,
          { y: [0, -10, 0], rotate: [1, -0.4, 1] },
          { duration: 6.5, repeat: Infinity, ease: "easeInOut" }
        );
      });
    }

    // 3. Animated CloudFolio SVG mark (stroke draw)
    const brandPaths = document.querySelectorAll(".hero-brand-mark path");
    if (brandPaths.length) {
      animate(
        brandPaths,
        { pathLength: [0, 1], opacity: [0.3, 1] },
        { duration: 1.1, delay: stagger(0.15, { startDelay: 0.2 }), ease: [0.22, 1, 0.36, 1] }
      );
    }

    // 4. Automatic feature pill cycling
    const tplLabel = document.getElementById("studio-tpl-label");
    if (tplLabel) {
      const features = [
        "Role-Ready Templates",
        "Live Resume Preview",
        "Instant PDF Export",
        "Community Showcase"
      ];
      let featureIndex = 0;
      setInterval(() => {
        featureIndex = (featureIndex + 1) % features.length;
        const fadeOut = animate(tplLabel, { opacity: [1, 0], y: [0, -5] }, { duration: 0.2, ease: "easeIn" });
        fadeOut.finished.then(() => {
          tplLabel.textContent = features[featureIndex];
          animate(tplLabel, { opacity: [0, 1], y: [5, 0] }, { duration: 0.28, ease: "easeOut" });
        });
      }, 3000);
    }

    // 5. Scroll-triggered section reveals (automatic on scroll)
    document.querySelectorAll(".home-section .section-header").forEach((header) => {
      header.style.opacity = "0";
      inView(header, () => {
        animate(
          header,
          { opacity: [0, 1], y: [16, 0] },
          { duration: 0.55, ease: [0.22, 1, 0.36, 1] }
        );
      }, { amount: 0.2 });
    });

    const featureGrid = document.querySelector(".features-grid");
    if (featureGrid) {
      const cards = featureGrid.querySelectorAll(".feature-card");
      cards.forEach((c) => { c.style.opacity = "0"; });
      inView(featureGrid, () => {
        animate(
          cards,
          { opacity: [0, 1], y: [22, 0] },
          { duration: 0.55, delay: stagger(0.1), ease: [0.22, 1, 0.36, 1] }
        );
      }, { amount: 0.15 });
    }

    const templatesGrid = document.querySelector(".templates-grid");
    if (templatesGrid) {
      const cards = templatesGrid.querySelectorAll(".template-card");
      cards.forEach((c) => { c.style.opacity = "0"; });
      inView(templatesGrid, () => {
        animate(
          cards,
          { opacity: [0, 1], y: [22, 0] },
          { duration: 0.55, delay: stagger(0.09), ease: [0.22, 1, 0.36, 1] }
        );
      }, { amount: 0.12 });
    }

    // 6. Animate dynamically loaded community cards when they appear
    const publicList = document.getElementById("home-public-list");
    if (publicList) {
      const animatePublicCards = () => {
        const cards = publicList.querySelectorAll(".card");
        if (!cards.length) return;
        animate(
          cards,
          { opacity: [0, 1], y: [18, 0] },
          { duration: 0.5, delay: stagger(0.08), ease: [0.22, 1, 0.36, 1] }
        );
      };
      const observer = new MutationObserver(() => {
        animatePublicCards();
      });
      observer.observe(publicList, { childList: true });
    }
  } catch (err) {
    // Fallback: CSS @keyframes in style.css keep hero animations running automatically
    console.warn("Motion library could not load, using CSS animation fallback:", err);
  }
}

initHomeMotion();
