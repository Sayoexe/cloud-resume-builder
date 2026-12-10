(() => {
  const scenes = {
    login: {
      state: 'Draft updated',
      initials: 'AM',
      name: 'Alex Morgan',
      role: 'Product designer',
      progress: '84%',
      progressValue: '84%',
      caption: 'Profile strength'
    },
    register: {
      state: 'Workspace draft',
      initials: 'YN',
      name: 'Your name',
      role: 'Professional headline',
      progress: '01 / 04',
      progressValue: '28%',
      caption: 'Getting started'
    }
  };

  function renderWorkspace(visual) {
    const scene = scenes[visual.dataset.authVisual];
    if (!scene) {
      throw new Error(`Unknown authentication workspace scene: ${visual.dataset.authVisual}`);
    }

    visual.innerHTML = `
      <div class="resume-workspace">
        <div class="workspace-window-bar">
          <span class="workspace-window-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M7 3.75h7l4 4v12.5H7a2 2 0 0 1-2-2v-12.5a2 2 0 0 1 2-2Z"></path>
              <path d="M14 3.75v4h4M8.5 12h7M8.5 15.5h5"></path>
            </svg>
          </span>
          <span class="workspace-window-label">Resume workspace</span>
          <span class="workspace-save-state"><i aria-hidden="true"></i>${scene.state}</span>
        </div>

        <div class="workspace-layout">
          <article class="workspace-paper">
            <header class="workspace-profile">
              <span class="workspace-avatar" aria-hidden="true">${scene.initials}</span>
              <span class="workspace-profile-copy">
                <strong>${scene.name}</strong>
                <small>${scene.role}</small>
              </span>
              <span class="workspace-template">EDITORIAL</span>
            </header>

            <section class="workspace-section workspace-experience">
              <h2><span>01</span>Experience</h2>
              <div class="workspace-timeline">
                <div class="workspace-timeline-entry">
                  <i aria-hidden="true"></i>
                  <p><strong>Product Designer</strong><small>Northstar Studio · 2022—Now</small></p>
                </div>
                <div class="workspace-timeline-entry">
                  <i aria-hidden="true"></i>
                  <p><strong>UX Designer</strong><small>Fieldwork · 2019—2022</small></p>
                </div>
              </div>
            </section>

            <section class="workspace-section workspace-education">
              <h2><span>02</span>Education</h2>
              <p class="workspace-education-line"><strong>Interaction Design</strong><small>Pacific Arts University</small></p>
            </section>

            <section class="workspace-section workspace-skills">
              <h2><span>03</span>Core strengths</h2>
              <div class="workspace-paper-skills">
                <span>Product strategy</span>
                <span>Prototyping</span>
                <span>Leadership</span>
              </div>
            </section>

            <section class="workspace-section workspace-project">
              <h2><span>04</span>Selected project</h2>
              <p class="workspace-project-line"></p>
            </section>
          </article>

          <aside class="workspace-inspector">
            <p class="workspace-inspector-label workspace-inspector-profile-heading">Profile strength</p>
            <div class="workspace-progress-ring" style="--profile-progress: ${scene.progressValue}">
              <span>${scene.progress}</span>
            </div>
            <p class="workspace-progress-caption">${scene.caption}</p>
            <div class="workspace-inspector-divider"></div>
            <p class="workspace-inspector-label workspace-inspector-skills-heading">Key strengths</p>
            <div class="workspace-skill workspace-skill-one">
              <span>Product thinking</span>
              <i style="--skill-level: 92%"></i>
            </div>
            <div class="workspace-skill workspace-skill-two">
              <span>Prototyping</span>
              <i style="--skill-level: 78%"></i>
            </div>
            <div class="workspace-skill workspace-skill-three">
              <span>Leadership</span>
              <i style="--skill-level: 68%"></i>
            </div>
            <div class="workspace-inspector-note">
              <span aria-hidden="true">+</span>
              <span>Make every detail count</span>
            </div>
          </aside>
        </div>
      </div>
    `;
  }

  document.querySelectorAll('[data-auth-visual]').forEach(renderWorkspace);
})();
