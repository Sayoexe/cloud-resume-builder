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

    // 2. Fanned back resume sheets -> entrance & gentle autonomous fanning
    const backLeft = document.querySelector(".sheet-back-left");
    const backRight = document.querySelector(".sheet-back-right");
    if (backLeft) {
      const enterL = animate(
        backLeft,
        { opacity: [0, 0.85], x: [-15, -44], y: [20, 10], rotate: [-2, -9] },
        { duration: 0.8, delay: 0.16, ease: [0.22, 1, 0.36, 1] }
      );
      enterL.finished.then(() => {
        animate(
          backLeft,
          { x: [-44, -54, -44], y: [10, 4, 10], rotate: [-9, -12, -9] },
          { duration: 7, repeat: Infinity, ease: "easeInOut" }
        );
      });
    }
    if (backRight) {
      const enterR = animate(
        backRight,
        { opacity: [0, 0.85], x: [15, 46], y: [20, 14], rotate: [2, 8] },
        { duration: 0.8, delay: 0.22, ease: [0.22, 1, 0.36, 1] }
      );
      enterR.finished.then(() => {
        animate(
          backRight,
          { x: [46, 56, 46], y: [14, 6, 14], rotate: [8, 11, 8] },
          { duration: 7.4, repeat: Infinity, ease: "easeInOut" }
        );
      });
    }

    // 3. Front crafted resume sheet -> continuous levitation
    const frontSheet = document.querySelector(".sheet-front");
    if (frontSheet) {
      const enterF = animate(
        frontSheet,
        { opacity: [0, 1], scale: [0.92, 1], y: [24, 0] },
        { duration: 0.75, delay: 0.1, ease: [0.22, 1, 0.36, 1] }
      );
      enterF.finished.then(() => {
        animate(
          frontSheet,
          { y: [0, -9, 0], rotate: [0, 0.7, 0, -0.5, 0] },
          { duration: 6.4, repeat: Infinity, ease: "easeInOut" }
        );
      });
    }

    // 4. Staggered skill tags inside the front resume sheet
    const craftTags = document.querySelectorAll(".craft-tags .craft-tag");
    if (craftTags.length) {
      animate(
        craftTags,
        { opacity: [0, 1], scale: [0.86, 1], y: [8, 0] },
        { duration: 0.45, delay: stagger(0.08, { startDelay: 0.35 }), ease: [0.22, 1, 0.36, 1] }
      );
    }

    // 5. Automatic template style pill cycling (Modern -> Classic -> Creative -> Minimal)
    const tplLabel = document.getElementById("studio-tpl-label");
    if (tplLabel) {
      const templates = ["Modern", "Classic", "Creative", "Minimal"];
      let tplIndex = 0;
      setInterval(() => {
        tplIndex = (tplIndex + 1) % templates.length;
        const fadeOut = animate(
          tplLabel,
          { opacity: [1, 0], y: [0, -5], scale: [1, 0.94] },
          { duration: 0.2, ease: "easeIn" }
        );
        fadeOut.finished.then(() => {
          tplLabel.textContent = templates[tplIndex];
          animate(
            tplLabel,
            { opacity: [0, 1], y: [5, 0], scale: [0.94, 1] },
            { duration: 0.3, ease: [0.22, 1, 0.36, 1] }
          );
        });
      }, 2800);
    }

    // 7. Scroll-triggered section reveals (automatic on scroll)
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

    // 8. Animate dynamically loaded community cards when they appear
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
