const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

async function initHomeMotion() {
  if (prefersReducedMotion) return;

  try {
    const { animate, stagger, inView } = await import("https://cdn.jsdelivr.net/npm/motion@latest/+esm");
    document.documentElement.classList.add("motion-js");

    // 1. Fanned back resume sheets -> gentle autonomous floating (no post-paint opacity reset)
    const backLeft = document.querySelector(".sheet-back-left");
    const backRight = document.querySelector(".sheet-back-right");
    if (backLeft) {
      animate(
        backLeft,
        { x: [-44, -54, -44], y: [10, 4, 10], rotate: [-9, -12, -9] },
        { duration: 7, repeat: Infinity, ease: "easeInOut" }
      );
    }
    if (backRight) {
      animate(
        backRight,
        { x: [46, 56, 46], y: [14, 6, 14], rotate: [8, 11, 8] },
        { duration: 7.4, repeat: Infinity, ease: "easeInOut" }
      );
    }

    // 2. Front crafted resume sheet -> continuous levitation
    const frontSheet = document.querySelector(".sheet-front");
    if (frontSheet) {
      animate(
        frontSheet,
        { y: [0, -9, 0], rotate: [0, 0.7, 0, -0.5, 0] },
        { duration: 6.4, repeat: Infinity, ease: "easeInOut" }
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

window.initHomeMotion = initHomeMotion;
initHomeMotion();
