function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getResumeTimestamp(resume) {
  const raw = resume && (resume.createdAt || resume.updatedAt);
  const ts = raw ? Date.parse(raw) : NaN;
  return Number.isNaN(ts) ? 0 : ts;
}

async function fetchPublicResumes() {
  try {
    const data = await apiRequest("/resumes/public", "GET");
    const allItems = Array.isArray(data) ? data : (data.resumes || []);
    const publicItems = allItems.filter((r) => r && r.isPublic !== false);
    publicItems.sort((a, b) => getResumeTimestamp(b) - getResumeTimestamp(a));
    localStorage.setItem("public_resumes_cache", JSON.stringify(publicItems));
    return publicItems;
  } catch (err) {
    console.error("Failed to load public resumes from AWS:", err);
    const cached = JSON.parse(localStorage.getItem("public_resumes_cache") || "[]");
    return cached.filter((r) => r && r.isPublic !== false);
  }
}

function buildPublicCardHtml(r) {
  const resumeId = r.resumeId || r.id;
  const content = r.content || {};
  const rawSkills = (r.skills || content.skills || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 4);
  const skillTags = rawSkills
    .map((s) => `<span class="skill-tag">${escapeHtml(s)}</span>`)
    .join("");
  const views = Number(r.views) || 0;

  return `
    <article class="card public-card">
      <div>
        <div class="public-card-top">
          <div>
            <h3>${escapeHtml(r.title || r.name || "Untitled Resume")}</h3>
            <div class="public-card-role">${escapeHtml(r.role || "Role")}</div>
          </div>
          <span class="badge badge-neutral">ATS ${Number(r.score) || 0}/100</span>
        </div>
        <p class="public-card-meta">By ${escapeHtml(r.owner || r.ownerEmail || "Member")}</p>
        ${skillTags ? `<div class="skill-tags">${skillTags}</div>` : ""}
      </div>
      <div class="public-card-footer">
        <span class="muted" style="font-size:13px;">${views} ${views === 1 ? "view" : "views"}</span>
        <button class="btn btn-outline btn-sm" onclick="viewResume('${escapeHtml(resumeId)}')">View resume</button>
      </div>
    </article>
  `;
}

function closeViewerModal() {
  const backdrop = document.getElementById("viewer-modal-backdrop");
  if (backdrop) backdrop.classList.remove("open");
}

function initViewerModalEvents() {
  const backdrop = document.getElementById("viewer-modal-backdrop");
  if (backdrop) {
    backdrop.addEventListener("click", (e) => {
      if (e.target.id === "viewer-modal-backdrop") closeViewerModal();
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeViewerModal();
  });
}

async function openPublicResumeModal(r, allResumes, onViewUpdated) {
  if (!r) return;
  const content = r.content || {};
  const backdrop = document.getElementById("viewer-modal-backdrop");
  const modal = document.getElementById("viewer-modal");
  if (!backdrop || !modal) return;

  const skillsList = (r.skills || content.skills || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  modal.innerHTML = `
    <div class="modal-header">
      <div>
        <h2 id="modal-resume-title">${escapeHtml(r.title || r.name || "Untitled Resume")}</h2>
        <p class="modal-meta">${escapeHtml(r.role || "Role")} · ${escapeHtml(r.contact || content.contact || "No contact provided")} · Views: <strong id="resume-view-count">${Number(r.views) || 0}</strong></p>
      </div>
      <button class="btn btn-outline btn-sm" onclick="closeViewerModal()">Close</button>
    </div>
    <div class="modal-section">
      <h4>Summary</h4>
      <p>${escapeHtml(r.summary || content.summary || "No summary provided.")}</p>
    </div>
    <div class="modal-section">
      <h4>Skills</h4>
      ${skillsList.length ? `<div class="skill-tags">${skillsList.map((s) => `<span class="skill-tag">${escapeHtml(s)}</span>`).join("")}</div>` : "<p>No skills listed.</p>"}
    </div>
    <div class="modal-section">
      <h4>Projects &amp; Experience</h4>
      <p>${escapeHtml(r.projects || content.projects || "No projects listed.")}</p>
    </div>
    <div class="modal-section" style="margin-bottom:0;">
      <h4>Education</h4>
      <p>${escapeHtml(r.education || content.education || "No education listed.")}</p>
    </div>
  `;

  backdrop.classList.add("open");

  try {
    await apiRequest("/resumes/view", "POST", {
      resumeId: r.resumeId || r.id
    });
    r.views = (Number(r.views) || 0) + 1;
    const viewCountEl = modal.querySelector("#resume-view-count");
    if (viewCountEl) viewCountEl.textContent = r.views;
    if (Array.isArray(allResumes)) {
      localStorage.setItem("public_resumes_cache", JSON.stringify(allResumes));
    }
    if (typeof onViewUpdated === "function") onViewUpdated();
  } catch (err) {
    console.warn("Could not update resume view count:", err.message);
  }
}
