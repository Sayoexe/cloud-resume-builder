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

function getCachedPublicResumes() {
  try {
    const raw = sessionStorage.getItem("cloudfolio_public_resumes_v1");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function fetchPublicResumes() {
  try {
    const data = await apiRequest("/resumes/public", "GET");
    const allItems = Array.isArray(data) ? data : (data.resumes || []);
    const publicItems = allItems.filter((r) => r && r.isPublic === true);
    publicItems.sort((a, b) => getResumeTimestamp(b) - getResumeTimestamp(a));
    localStorage.removeItem("public_resumes_cache");
    try {
      sessionStorage.setItem("cloudfolio_public_resumes_v1", JSON.stringify(publicItems));
    } catch {}
    return publicItems;
  } catch (err) {
    console.error("Failed to load public resumes from AWS:", err);
    localStorage.removeItem("public_resumes_cache");
    const cached = getCachedPublicResumes();
    if (cached) return cached;
    showToast("Public resumes could not be refreshed. Please try again.", "error");
    return [];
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
  const modal = document.getElementById("viewer-modal");
  if (modal) modal.replaceChildren();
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
  if (!r || r.isPublic !== true) return;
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
    ${r.isPublic === true ? `
      <section class="feedback-section" aria-labelledby="public-feedback-heading">
        <h3 id="public-feedback-heading">Share feedback</h3>
        <p class="feedback-intro">Offer a helpful suggestion to the resume owner.</p>
        <form class="feedback-form" id="resume-feedback-form" data-resume-id="${escapeHtml(r.resumeId || r.id || "")}" novalidate>
          <div>
            <label for="feedback-visitor-name">Your name <span class="muted">(optional)</span></label>
            <input id="feedback-visitor-name" name="visitorName" type="text" maxlength="80" autocomplete="name" placeholder="Name or leave blank">
          </div>
          <fieldset class="feedback-rating">
            <legend>Rating</legend>
            <div class="star-rating" role="radiogroup" aria-label="Rate this resume from 1 to 5 stars">
              <input id="feedback-rating-5" name="rating" type="radio" value="5" required><label for="feedback-rating-5" title="5 stars" aria-label="5 stars">★</label>
              <input id="feedback-rating-4" name="rating" type="radio" value="4"><label for="feedback-rating-4" title="4 stars" aria-label="4 stars">★</label>
              <input id="feedback-rating-3" name="rating" type="radio" value="3"><label for="feedback-rating-3" title="3 stars" aria-label="3 stars">★</label>
              <input id="feedback-rating-2" name="rating" type="radio" value="2"><label for="feedback-rating-2" title="2 stars" aria-label="2 stars">★</label>
              <input id="feedback-rating-1" name="rating" type="radio" value="1"><label for="feedback-rating-1" title="1 star" aria-label="1 star">★</label>
            </div>
          </fieldset>
          <div>
            <label for="feedback-comment">Written feedback</label>
            <textarea id="feedback-comment" name="comment" maxlength="2000" required placeholder="Share a constructive suggestion"></textarea>
          </div>
          <button class="btn" type="submit">Submit feedback</button>
          <p class="feedback-message" id="public-feedback-message" role="status" aria-live="polite"></p>
        </form>
      </section>
    ` : ""}
  `;

  backdrop.classList.add("open");
  initPublicFeedbackForm(modal);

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

function initPublicFeedbackForm(modal) {
  const form = modal.querySelector("#resume-feedback-form");
  if (!form) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = form.querySelector("#public-feedback-message");
    const submitButton = form.querySelector('button[type="submit"]');
    const formData = new FormData(form);
    const rating = formData.get("rating");
    const comment = String(formData.get("comment") || "").trim();
    if (!rating) {
      message.textContent = "Choose a star rating before submitting.";
      message.className = "feedback-message error";
      showToast(message.textContent, "error");
      return;
    }
    if (!comment) {
      message.textContent = "Write a short suggestion before submitting.";
      message.className = "feedback-message error";
      showToast(message.textContent, "error");
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Submitting...";
    message.textContent = "";
    message.className = "feedback-message";

    try {
      await apiRequest("/resumes/feedback", "POST", {
        resumeId: form.dataset.resumeId,
        visitorName: formData.get("visitorName"),
        rating: Number(rating),
        comment
      });
      form.reset();
      closeViewerModal();
      showToast("Feedback submitted!", "success");
    } catch (error) {
      const resumeIsPrivate = error.status === 403;
      message.textContent = resumeIsPrivate
        ? "This resume is no longer public. Feedback is closed."
        : error.message;
      message.className = "feedback-message error";
      showToast(message.textContent, "error");
      if (resumeIsPrivate) {
        form.querySelectorAll("input, textarea, button").forEach((control) => {
          control.disabled = true;
        });
        submitButton.textContent = "Feedback closed";
        closeViewerModal();
      }
    } finally {
      if (!form.querySelector("input:disabled, textarea:disabled")) {
        submitButton.disabled = false;
        submitButton.textContent = "Submit feedback";
      }
    }
  });
}
