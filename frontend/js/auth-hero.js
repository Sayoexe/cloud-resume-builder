(() => {
  const activeAnimations = [];
  let hasAnimatedStory = false;
  let lastRenderedMode = '';

  function stopActiveAnimations() {
    while (activeAnimations.length) {
      const control = activeAnimations.pop();
      if (control && typeof control.stop === 'function') {
        try {
          control.stop();
        } catch (_) {
          // Ignore already-finished animations
        }
      }
    }
  }

  function trackAnimation(control) {
    if (control) activeAnimations.push(control);
    return control;
  }

  function isChristmasMode() {
    return document.documentElement.getAttribute('data-theme') === 'christmas';
  }

  function renderTypingScene(visual) {
    visual.innerHTML = `
      <div class="typing-stage" aria-hidden="true">
        <div class="typing-glow"></div>

        <svg class="typing-svg" viewBox="0 0 340 170" fill="none" xmlns="http://www.w3.org/2000/svg">
          <!-- Desk surface -->
          <line x1="36" y1="148" x2="304" y2="148" stroke="var(--line-strong)" stroke-width="2" stroke-linecap="round"/>

          <!-- Subtle screen glow toward user -->
          <polygon class="typing-screen-glow" points="256,92 162,72 184,138 242,138" fill="var(--amber-color)" fill-opacity="0.09"/>

          <!-- Person upper body (side profile facing right, shoulders up behind desk) -->
          <g class="typing-person">
            <!-- Back / far arm & hand -->
            <g class="typing-arm-left">
              <path d="M132 104L156 126L194 134" stroke="var(--primary-color)" stroke-opacity="0.72" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
              <g class="typing-hand-left">
                <ellipse cx="198" cy="135" rx="7" ry="4.5" fill="#EAC09E"/>
              </g>
            </g>

            <!-- Shoulders & upper torso resting cleanly at desk edge -->
            <path d="M100 147C100 112 114 90 132 90C147 90 155 104 152 132L148 147H100Z" fill="var(--primary-color)"/>

            <!-- Neck & Head (side profile facing right) -->
            <g class="typing-head">
              <rect x="122" y="76" width="13" height="16" rx="5" fill="#F2C6A0"/>
              <path d="M116 56C116 43 126 36 138 36C148 36 155 44 155 55L158 61L155 64C155 73 148 79 136 79C124 79 116 70 116 56Z" fill="#FCD5B5"/>
              <path d="M113 58C111 43 122 33 138 33C149 33 156 39 156 47C148 44 140 45 134 50C130 54 129 62 124 66C118 66 114 63 113 58Z" fill="#231F20"/>
              <circle cx="147" cy="55" r="2" fill="#1F2421"/>
              <path d="M148 67C150 68 152 68 154 67" stroke="#C97B63" stroke-width="1.6" stroke-linecap="round"/>
            </g>

            <!-- Near arm & hand -->
            <g class="typing-arm-right">
              <path d="M128 106L152 130L190 137" stroke="var(--primary-color)" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
              <g class="typing-hand-right">
                <ellipse cx="195" cy="138" rx="7.5" ry="4.5" fill="#FCD5B5"/>
              </g>
            </g>
          </g>

          <!-- Open Laptop (side profile) -->
          <g class="typing-laptop">
            <rect x="184" y="140" width="64" height="6" rx="3" fill="var(--line-strong)"/>
            <rect x="190" y="138" width="38" height="2.5" rx="1.2" fill="var(--muted)" fill-opacity="0.7"/>
            <path d="M244 142L262 90" stroke="var(--line-strong)" stroke-width="6" stroke-linecap="round"/>
            <path d="M241 139L258 92" stroke="var(--amber-color)" stroke-width="2" stroke-linecap="round"/>
          </g>

          <!-- Small coffee mug on desk -->
          <g class="typing-mug">
            <rect x="276" y="132" width="14" height="15" rx="3" fill="var(--surface-elevated)" stroke="var(--line-strong)" stroke-width="1.8"/>
            <path d="M290 135H293C294.7 135 296 136.3 296 138V140C296 141.7 294.7 143 293 143H290" stroke="var(--line-strong)" stroke-width="1.8"/>
            <path class="typing-steam" d="M281 127C280 124 282 122 281 119M286 127C285 124 287 122 286 119" stroke="var(--muted)" stroke-opacity="0.6" stroke-width="1.4" stroke-linecap="round"/>
          </g>
        </svg>
      </div>
    `;
  }

  function renderDancingSanta(visual) {
    visual.innerHTML = `
      <div class="xmas-santa-stage" aria-hidden="true">
        <div class="xmas-santa-glow"></div>

        <svg class="xmas-santa-svg" viewBox="0 0 360 280" fill="none" xmlns="http://www.w3.org/2000/svg">
          <!-- Twinkling festive stars -->
          <g class="xmas-santa-sparkle xmas-sparkle-1">
            <path d="M38 64L41.5 72.5L50 76L41.5 79.5L38 88L34.5 79.5L26 76L34.5 72.5L38 64Z" fill="#E6B84C"/>
          </g>
          <g class="xmas-santa-sparkle xmas-sparkle-2">
            <path d="M196 36L199 43L206 46L199 49L196 56L193 49L186 46L193 43L196 36Z" fill="#E6B84C"/>
          </g>
          <g class="xmas-santa-sparkle xmas-sparkle-3">
            <circle cx="326" cy="88" r="3.2" fill="#FAF6EE" fill-opacity="0.8"/>
          </g>
          <g class="xmas-santa-sparkle xmas-sparkle-4">
            <circle cx="48" cy="186" r="2.8" fill="#FAF6EE" fill-opacity="0.72"/>
          </g>

          <!-- Ground shadows -->
          <ellipse class="santa-shadow" cx="116" cy="252" rx="52" ry="9" fill="rgba(0, 0, 0, 0.34)"/>
          <ellipse cx="262" cy="252" rx="54" ry="9" fill="rgba(0, 0, 0, 0.32)"/>

          <!-- Christmas Tree beside Santa -->
          <g class="xmas-tree-group">
            <rect x="250" y="216" width="24" height="32" rx="4" fill="#6D4C3D"/>
            <path d="M262 108L198 220H326L262 108Z" fill="#14532D"/>
            <path d="M262 74L208 172H316L262 74Z" fill="#166534"/>
            <path d="M262 44L220 124H304L262 44Z" fill="#15803D"/>

            <path d="M226 116C244 128 280 128 298 116" stroke="#FAF6EE" stroke-opacity="0.35" stroke-width="3" stroke-linecap="round"/>
            <path d="M214 164C238 178 286 178 310 164" stroke="#FAF6EE" stroke-opacity="0.35" stroke-width="3" stroke-linecap="round"/>
            <path d="M204 210C234 226 290 226 320 210" stroke="#FAF6EE" stroke-opacity="0.35" stroke-width="3" stroke-linecap="round"/>

            <circle class="xmas-tree-light xmas-tree-light-1" cx="250" cy="96" r="5" fill="#E6B84C"/>
            <circle class="xmas-tree-light xmas-tree-light-2" cx="274" cy="110" r="5" fill="#DC2626"/>
            <circle class="xmas-tree-light xmas-tree-light-3" cx="238" cy="146" r="5.5" fill="#DC2626"/>
            <circle class="xmas-tree-light xmas-tree-light-1" cx="264" cy="138" r="5" fill="#FAF6EE"/>
            <circle class="xmas-tree-light xmas-tree-light-2" cx="288" cy="154" r="5.5" fill="#E6B84C"/>
            <circle class="xmas-tree-light xmas-tree-light-3" cx="226" cy="194" r="6" fill="#E6B84C"/>
            <circle class="xmas-tree-light xmas-tree-light-1" cx="258" cy="186" r="5.5" fill="#DC2626"/>
            <circle class="xmas-tree-light xmas-tree-light-2" cx="294" cy="196" r="6" fill="#FAF6EE"/>
            <circle class="xmas-tree-light xmas-tree-light-3" cx="272" cy="206" r="5" fill="#E6B84C"/>

            <g class="xmas-tree-star">
              <path d="M262 20L267 33L281 33.5L270 42L274 55L262 47.5L250 55L254 42L243 33.5L257 33L262 20Z" fill="#E6B84C"/>
            </g>

            <g>
              <rect x="216" y="228" width="26" height="22" rx="3" fill="#B91C1C"/>
              <rect x="227" y="228" width="4" height="22" fill="#E6B84C"/>
              <rect x="216" y="237" width="26" height="4" fill="#E6B84C"/>
            </g>
            <g>
              <rect x="282" y="232" width="24" height="18" rx="3" fill="#E6B84C"/>
              <rect x="292" y="232" width="4" height="18" fill="#B91C1C"/>
              <rect x="282" y="239" width="24" height="4" fill="#B91C1C"/>
            </g>
          </g>

          <!-- Big Dancing Santa Claus -->
          <g class="santa-dancer">
            <g class="santa-leg-left">
              <rect x="90" y="198" width="20" height="32" rx="9" fill="#B91C1C"/>
              <path d="M80 226C80 221 84 217 89 217H111V237H84C81.8 237 80 235.2 80 233V226Z" fill="#1F2421"/>
              <rect x="88" y="213" width="24" height="7" rx="3.5" fill="#FAF6EE"/>
            </g>
            <g class="santa-leg-right">
              <rect x="124" y="198" width="20" height="32" rx="9" fill="#B91C1C"/>
              <path d="M123 217H145C150 217 154 221 154 226V233C154 235.2 152.2 237 150 237H123V217Z" fill="#1F2421"/>
              <rect x="122" y="213" width="24" height="7" rx="3.5" fill="#FAF6EE"/>
            </g>
            <g class="santa-arm-left">
              <path d="M77 134C59 124 46 111 36 95" stroke="#C81E2B" stroke-width="20" stroke-linecap="round"/>
              <circle cx="33" cy="92" r="11" fill="#FAF6EE"/>
              <circle cx="43" cy="105" r="10" fill="#FAF6EE"/>
            </g>
            <g class="santa-arm-right">
              <path d="M157 134C175 124 188 111 198 95" stroke="#C81E2B" stroke-width="20" stroke-linecap="round"/>
              <circle cx="201" cy="92" r="11" fill="#FAF6EE"/>
              <circle cx="191" cy="105" r="10" fill="#FAF6EE"/>
            </g>

            <rect x="72" y="122" width="90" height="82" rx="38" fill="#C81E2B"/>
            <rect x="111" y="124" width="12" height="78" rx="6" fill="#FAF6EE"/>
            <rect x="68" y="190" width="98" height="17" rx="8.5" fill="#FAF6EE"/>
            <rect x="71" y="163" width="92" height="13" rx="4" fill="#1F2421"/>
            <rect x="104" y="160" width="26" height="19" rx="4.5" fill="#E6B84C"/>
            <rect x="110" y="165" width="14" height="9" rx="2" fill="#1F2421"/>

            <g class="santa-head">
              <circle cx="117" cy="92" r="28" fill="#FCD5B5"/>
              <circle cx="101" cy="97" r="5" fill="#F28482" fill-opacity="0.55"/>
              <circle cx="133" cy="97" r="5" fill="#F28482" fill-opacity="0.55"/>
              <circle cx="107" cy="87" r="3.3" fill="#1F2421"/>
              <circle cx="127" cy="87" r="3.3" fill="#1F2421"/>
              <path d="M89 96C89 117 101 138 117 138C133 138 145 117 145 96C139 101 129 103 117 103C105 103 95 101 89 96Z" fill="#FAF6EE"/>
              <path d="M117 97C109 97 103 102 98 105C105 107 111 105 117 102C123 105 129 107 136 105C131 102 125 97 117 97Z" fill="#FFFFFF"/>
              <circle cx="117" cy="95" r="5" fill="#E76F51"/>
              <g class="santa-hat">
                <path d="M88 74C91 51 109 37 133 41C146 43.5 157 52 163 65C150 62 141 65 139 73H88V74Z" fill="#C81E2B"/>
                <rect x="85" y="68" width="65" height="13.5" rx="6.75" fill="#FAF6EE"/>
                <circle class="santa-hat-pom" cx="166" cy="66" r="8.5" fill="#FAF6EE"/>
              </g>
            </g>
          </g>
        </svg>
      </div>
    `;
  }

  async function runMotion(mode) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    try {
      const { animate } = await import('https://cdn.jsdelivr.net/npm/motion@latest/+esm');

      if (mode === 'christmas') {
        const dancer = document.querySelector('.santa-dancer');
        if (dancer) {
          trackAnimation(
            animate(dancer, { y: [0, -11, 0, -8, 0], rotate: [-3.5, 3.5, -3.5] }, { duration: 1.3, repeat: Infinity, ease: 'easeInOut' })
          );
        }

        const shadow = document.querySelector('.santa-shadow');
        if (shadow) {
          trackAnimation(
            animate(shadow, { scaleX: [1, 0.84, 1, 0.88, 1], opacity: [0.4, 0.24, 0.4] }, { duration: 1.3, repeat: Infinity, ease: 'easeInOut' })
          );
        }

        const leftArm = document.querySelector('.santa-arm-left');
        if (leftArm) {
          trackAnimation(animate(leftArm, { rotate: [-15, 22, -15] }, { duration: 0.65, repeat: Infinity, ease: 'easeInOut' }));
        }

        const rightArm = document.querySelector('.santa-arm-right');
        if (rightArm) {
          trackAnimation(animate(rightArm, { rotate: [22, -15, 22] }, { duration: 0.65, repeat: Infinity, ease: 'easeInOut' }));
        }

        const leftLeg = document.querySelector('.santa-leg-left');
        if (leftLeg) {
          trackAnimation(animate(leftLeg, { y: [0, -8, 0], rotate: [-6, 5, -6] }, { duration: 0.65, repeat: Infinity, ease: 'easeInOut' }));
        }

        const rightLeg = document.querySelector('.santa-leg-right');
        if (rightLeg) {
          trackAnimation(animate(rightLeg, { y: [-8, 0, -8], rotate: [5, -6, 5] }, { duration: 0.65, repeat: Infinity, ease: 'easeInOut' }));
        }

        const head = document.querySelector('.santa-head');
        if (head) {
          trackAnimation(animate(head, { rotate: [-4, 4, -4] }, { duration: 1.3, repeat: Infinity, ease: 'easeInOut' }));
        }

        const pom = document.querySelector('.santa-hat-pom');
        if (pom) {
          trackAnimation(animate(pom, { y: [0, -4, 0], x: [0, 3, 0] }, { duration: 0.65, repeat: Infinity, ease: 'easeInOut' }));
        }

        const treeStar = document.querySelector('.xmas-tree-star');
        if (treeStar) {
          trackAnimation(animate(treeStar, { scale: [0.92, 1.15, 0.92], rotate: [-4, 4, -4] }, { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }));
        }

        document.querySelectorAll('.xmas-tree-light').forEach((light, idx) => {
          trackAnimation(
            animate(light, { opacity: [0.45, 1, 0.45], scale: [0.88, 1.16, 0.88] }, { duration: 1.4 + (idx % 3) * 0.45, delay: (idx % 4) * 0.25, repeat: Infinity, ease: 'easeInOut' })
          );
        });

        const glow = document.querySelector('.xmas-santa-glow');
        if (glow) {
          trackAnimation(animate(glow, { scale: [0.92, 1.1, 0.92], opacity: [0.45, 0.8, 0.45] }, { duration: 3.6, repeat: Infinity, ease: 'easeInOut' }));
        }

        document.querySelectorAll('.xmas-santa-sparkle').forEach((sparkle, idx) => {
          trackAnimation(animate(sparkle, { scale: [0.75, 1.2, 0.75], opacity: [0.35, 1, 0.35] }, { duration: 2 + idx * 0.4, delay: idx * 0.3, repeat: Infinity, ease: 'easeInOut' }));
        });
        return;
      }

      // Default (Light & Dark): Human typing on laptop
      const leftHand = document.querySelector('.typing-hand-left');
      if (leftHand) {
        trackAnimation(
          animate(leftHand, { y: [0, -5, 1, -4, 0], x: [0, 2, -1, 1, 0] }, { duration: 0.55, repeat: Infinity, ease: 'easeInOut' })
        );
      }

      const rightHand = document.querySelector('.typing-hand-right');
      if (rightHand) {
        trackAnimation(
          animate(rightHand, { y: [-4, 1, -5, 0, -4], x: [0, -2, 1, -1, 0] }, { duration: 0.55, repeat: Infinity, ease: 'easeInOut' })
        );
      }

      const leftArm = document.querySelector('.typing-arm-left');
      if (leftArm) {
        trackAnimation(
          animate(leftArm, { rotate: [-2, 3, -2] }, { duration: 0.55, repeat: Infinity, ease: 'easeInOut' })
        );
      }

      const rightArm = document.querySelector('.typing-arm-right');
      if (rightArm) {
        trackAnimation(
          animate(rightArm, { rotate: [3, -2, 3] }, { duration: 0.55, repeat: Infinity, ease: 'easeInOut' })
        );
      }

      const head = document.querySelector('.typing-head');
      if (head) {
        trackAnimation(
          animate(head, { y: [0, 2, 0], rotate: [-1.5, 1.5, -1.5] }, { duration: 2.6, repeat: Infinity, ease: 'easeInOut' })
        );
      }

      const screenGlow = document.querySelector('.typing-screen-glow');
      if (screenGlow) {
        trackAnimation(
          animate(screenGlow, { opacity: [0.55, 1, 0.55] }, { duration: 2.2, repeat: Infinity, ease: 'easeInOut' })
        );
      }

      const steam = document.querySelector('.typing-steam');
      if (steam) {
        trackAnimation(
          animate(steam, { y: [0, -5, 0], opacity: [0.25, 0.75, 0.25] }, { duration: 2.6, repeat: Infinity, ease: 'easeInOut' })
        );
      }

      const glow = document.querySelector('.typing-glow');
      if (glow) {
        trackAnimation(
          animate(glow, { scale: [0.92, 1.08, 0.92], opacity: [0.4, 0.75, 0.4] }, { duration: 4.5, repeat: Infinity, ease: 'easeInOut' })
        );
      }

      document.querySelectorAll('.typing-spark').forEach((spark, idx) => {
        trackAnimation(
          animate(spark, { y: [0, -5, 0], opacity: [0.35, 0.95, 0.35] }, { duration: 2.8 + idx * 0.5, repeat: Infinity, ease: 'easeInOut' })
        );
      });
    } catch (error) {
      console.warn('Motion.dev could not be loaded for auth visual:', error);
    }
  }

  function syncAuthVisual() {
    const mode = isChristmasMode() ? 'christmas' : 'default';
    if (mode === lastRenderedMode) return;

    lastRenderedMode = mode;
    stopActiveAnimations();

    document.querySelectorAll('[data-auth-visual]').forEach((visual) => {
      if (mode === 'christmas') {
        renderDancingSanta(visual);
      } else {
        renderTypingScene(visual);
      }
    });

    runMotion(mode);
  }

  syncAuthVisual();

  const themeObserver = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.attributeName === 'data-theme') {
        syncAuthVisual();
        break;
      }
    }
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme']
  });
})();
