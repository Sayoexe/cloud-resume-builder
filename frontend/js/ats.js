(() => {
  const ACTION_VERBS = [
    "achieved", "analyzed", "architected", "automated", "built", "collaborated",
    "created", "delivered", "designed", "developed", "directed", "drove",
    "engineered", "enhanced", "established", "executed", "improved", "increased",
    "launched", "led", "managed", "mentored", "migrated", "optimized",
    "orchestrated", "reduced", "resolved", "scaled", "spearheaded", "streamlined"
  ];

  const ROLE_KEYWORDS = {
    "Software / Cloud Engineer": [
      "aws", "cloud", "docker", "kubernetes", "python", "javascript",
      "terraform", "ci/cd", "api", "database", "git", "linux"
    ],
    "Business / Management Analyst": [
      "analysis", "strategy", "sql", "excel", "stakeholder", "kpi",
      "reporting", "process", "forecasting", "dashboard", "requirements", "agile"
    ]
  };

  const STOP_WORDS = new Set([
    "about", "above", "after", "again", "against", "all", "also", "among", "and",
    "any", "are", "around", "because", "been", "before", "being", "below",
    "between", "both", "but", "can", "could", "did", "does", "doing", "done",
    "during", "each", "either", "ensure", "experience", "for", "from", "further",
    "good", "great", "have", "having", "her", "here", "hers", "herself", "him",
    "himself", "his", "how", "into", "its", "itself", "job", "just", "knowledge",
    "like", "looking", "make", "many", "more", "most", "must", "need", "new",
    "not", "now", "off", "once", "only", "other", "our", "ours", "out", "over",
    "own", "role", "same", "should", "skills", "some", "strong", "such", "team",
    "than", "that", "the", "their", "theirs", "them", "themselves", "then",
    "there", "these", "they", "this", "those", "through", "under", "until",
    "using", "very", "want", "was", "well", "were", "what", "when", "where",
    "which", "while", "who", "whom", "why", "will", "with", "work", "working",
    "would", "years", "you", "your", "yours"
  ]);

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function extractResumeFields(resume) {
    const content = (resume && resume.content && typeof resume.content === "object")
      ? resume.content
      : {};
    const pick = (key, fallbackKey) => String(
      content[key]
      ?? (resume && resume[key])
      ?? (fallbackKey && resume && resume[fallbackKey])
      ?? ""
    ).trim();

    return {
      resumeId: String((resume && (resume.resumeId || resume.id)) || "").trim(),
      title: pick("fullName", "title") || "Untitled Resume",
      role: String((resume && resume.role) || "").trim(),
      contact: pick("contact", "email"),
      summary: pick("summary"),
      experience: pick("experience"),
      education: pick("education"),
      skills: pick("skills"),
      projects: pick("projects"),
      certifications: pick("certifications"),
      achievements: pick("achievements"),
      languages: pick("languages")
    };
  }

  function extractKeywordsFromText(text) {
    const tokens = String(text || "")
      .toLowerCase()
      .match(/[a-z][a-z0-9+#./-]{1,}/g) || [];
    const counts = new Map();
    tokens.forEach((token) => {
      const cleaned = token.replace(/^[.-]+|[.-]+$/g, "");
      if (cleaned.length < 3 || STOP_WORDS.has(cleaned)) return;
      counts.set(cleaned, (counts.get(cleaned) || 0) + 1);
    });
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14)
      .map(([word]) => word);
  }

  function evaluateResumeAts(resume, jobDescription = "") {
    const fields = extractResumeFields(resume);
    const fullText = [
      fields.title,
      fields.role,
      fields.contact,
      fields.summary,
      fields.experience,
      fields.education,
      fields.skills,
      fields.projects,
      fields.certifications,
      fields.achievements
    ].join("\n").toLowerCase();

    const checks = [];
    let score = 0;

    // 1. Contact Info (15 pts)
    const hasEmail = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(fields.contact);
    const hasPhoneOrLink = /(\+?\d[\d\s()-]{6,}|linkedin|github|http|\.com|\.dev)/i.test(fields.contact);
    const contactPts = (hasEmail ? 8 : 0) + (hasPhoneOrLink ? 7 : 0);
    score += contactPts;
    checks.push({
      label: "Contact information",
      passed: contactPts === 15,
      detail: contactPts === 15
        ? "Email and phone/profile link detected."
        : "Include both a valid email address and phone number or LinkedIn URL."
    });

    // 2. Summary (15 pts)
    const summaryWords = fields.summary ? fields.summary.split(/\s+/).filter(Boolean).length : 0;
    const summaryPts = summaryWords >= 15 ? 15 : summaryWords >= 6 ? 8 : 0;
    score += summaryPts;
    checks.push({
      label: "Professional summary",
      passed: summaryPts === 15,
      detail: summaryPts === 15
        ? `Clear summary (${summaryWords} words).`
        : "Write a 15+ word summary highlighting your role and strengths."
    });

    // 3. Experience, action verbs & measurable impact (25 pts)
    const expWords = fields.experience ? fields.experience.split(/\s+/).filter(Boolean).length : 0;
    const hasMetrics = /\d+%|\$\d+|\d+\s*(years?|yrs?|months?|users?|clients?|projects?|x\b)/i.test(
      `${fields.experience} ${fields.projects} ${fields.achievements}`
    );
    const hasActionVerbs = ACTION_VERBS.some((verb) =>
      new RegExp(`\\b${verb}\\b`, "i").test(`${fields.experience} ${fields.projects}`)
    );
    const expPts = (expWords >= 12 ? 12 : expWords > 0 ? 6 : 0)
      + (hasActionVerbs ? 7 : 0)
      + (hasMetrics ? 6 : 0);
    score += expPts;
    checks.push({
      label: "Experience & measurable impact",
      passed: expPts >= 20,
      detail: expPts >= 20
        ? "Includes strong action verbs and quantifiable results."
        : "Add action verbs (e.g., Built, Led, Reduced) and measurable numbers (%, $, counts)."
    });

    // 4. Skills (20 pts)
    const skillsList = fields.skills
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const skillsPts = skillsList.length >= 5 ? 20 : skillsList.length >= 3 ? 12 : skillsList.length >= 1 ? 6 : 0;
    score += skillsPts;
    checks.push({
      label: "ATS-scannable skills",
      passed: skillsPts === 20,
      detail: skillsPts === 20
        ? `${skillsList.length} comma-separated skills listed.`
        : "List at least 5 relevant comma-separated skills."
    });

    // 5. Education & Projects (15 pts)
    const eduPts = fields.education ? 8 : 0;
    const projPts = (fields.projects || fields.certifications) ? 7 : 0;
    score += eduPts + projPts;
    checks.push({
      label: "Education & projects",
      passed: eduPts + projPts === 15,
      detail: eduPts + projPts === 15
        ? "Education and project/certification details are present."
        : "Include both Education and at least one Project or Certification."
    });

    // 6. Keyword Match (10 pts)
    const trimmedJd = String(jobDescription || "").trim();
    const targetKeywords = trimmedJd
      ? extractKeywordsFromText(trimmedJd)
      : (ROLE_KEYWORDS[fields.role] || ROLE_KEYWORDS["Software / Cloud Engineer"]);

    const matchedKeywords = [];
    const missingKeywords = [];
    targetKeywords.forEach((keyword) => {
      if (fullText.includes(keyword.toLowerCase())) {
        matchedKeywords.push(keyword);
      } else {
        missingKeywords.push(keyword);
      }
    });

    const matchRatio = targetKeywords.length
      ? matchedKeywords.length / targetKeywords.length
      : 0;
    const keywordPts = Math.round(matchRatio * 10);
    score += keywordPts;
    checks.push({
      label: trimmedJd ? "Job description keyword match" : "Role keyword coverage",
      passed: matchRatio >= 0.5,
      detail: `${matchedKeywords.length} of ${targetKeywords.length} target keywords matched.`
    });

    const boundedScore = Math.max(0, Math.min(100, Math.round(score)));
    const rating = boundedScore >= 80
      ? { label: "ATS Ready", tone: "good" }
      : boundedScore >= 55
        ? { label: "Needs Polish", tone: "fair" }
        : { label: "Needs Work", tone: "low" };

    return {
      fields,
      score: boundedScore,
      rating,
      checks,
      matchedKeywords,
      missingKeywords,
      usingJobDescription: Boolean(trimmedJd)
    };
  }

  function ensureAtsDialog() {
    let dialog = document.getElementById("ats-dialog");
    if (dialog) return dialog;

    dialog = document.createElement("dialog");
    dialog.id = "ats-dialog";
    dialog.className = "ats-dialog";
    dialog.setAttribute("aria-labelledby", "ats-dialog-title");
    dialog.innerHTML = `
      <div class="ats-dialog-card">
        <div class="ats-dialog-header">
          <div>
            <span class="eyebrow">ATS Resume Check</span>
            <h2 id="ats-dialog-title">ATS Score</h2>
            <p class="ats-dialog-subtitle" id="ats-dialog-subtitle"></p>
          </div>
          <button class="btn btn-outline btn-sm" type="button" data-ats-close>Close</button>
        </div>

        <div class="ats-score-banner" id="ats-score-banner">
          <div class="ats-score-value-wrap">
            <span class="ats-score-value" id="ats-score-value">0%</span>
            <span class="ats-score-badge" id="ats-score-badge">Needs Work</span>
          </div>
          <div class="ats-score-bar" aria-hidden="true">
            <div class="ats-score-bar-fill" id="ats-score-bar-fill"></div>
          </div>
        </div>

        <div class="ats-jd-box">
          <label for="ats-jd-input">Target job description (optional)</label>
          <div class="ats-jd-controls">
            <textarea id="ats-jd-input" rows="2" placeholder="Paste a job description to check keyword match..."></textarea>
            <button class="btn btn-outline btn-sm" type="button" id="ats-analyze-btn">Analyze Match</button>
          </div>
        </div>

        <div class="ats-checklist" id="ats-checklist"></div>

        <div class="ats-keywords-section" id="ats-keywords-section"></div>

        <div class="ats-dialog-actions">
          <a class="btn btn-outline btn-sm" id="ats-edit-link" href="builder.html" hidden>Edit Resume</a>
          <button class="btn btn-sm" type="button" data-ats-close>Done</button>
        </div>
      </div>
    `;
    document.body.appendChild(dialog);

    dialog.querySelectorAll("[data-ats-close]").forEach((button) => {
      button.addEventListener("click", () => dialog.close());
    });
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });

    return dialog;
  }

  function renderAtsResults(dialog, resume, jobDescription) {
    const analysis = evaluateResumeAts(resume, jobDescription);
    const { fields, score, rating, checks, matchedKeywords, missingKeywords, usingJobDescription } = analysis;

    dialog.querySelector("#ats-dialog-title").textContent = fields.title;
    dialog.querySelector("#ats-dialog-subtitle").textContent = fields.role || "Resume ATS Analysis";
    dialog.querySelector("#ats-score-value").textContent = `${score}%`;

    const badge = dialog.querySelector("#ats-score-badge");
    badge.textContent = rating.label;
    badge.className = `ats-score-badge is-${rating.tone}`;

    const fill = dialog.querySelector("#ats-score-bar-fill");
    fill.style.width = `${score}%`;
    fill.className = `ats-score-bar-fill is-${rating.tone}`;

    dialog.querySelector("#ats-checklist").innerHTML = checks.map((item) => `
      <div class="ats-check-item ${item.passed ? "is-pass" : "is-warn"}">
        <span class="ats-check-mark" aria-hidden="true">${item.passed ? "✓" : "!"}</span>
        <div>
          <strong>${escapeHtml(item.label)}</strong>
          <p>${escapeHtml(item.detail)}</p>
        </div>
      </div>
    `).join("");

    const keywordsContainer = dialog.querySelector("#ats-keywords-section");
    const matchedHtml = matchedKeywords.length
      ? matchedKeywords.map((kw) => `<span class="ats-kw is-matched">${escapeHtml(kw)}</span>`).join("")
      : '<span class="muted">None matched yet</span>';
    const missingHtml = missingKeywords.length
      ? missingKeywords.slice(0, 8).map((kw) => `<span class="ats-kw is-missing">${escapeHtml(kw)}</span>`).join("")
      : '<span class="muted">Great keyword coverage</span>';

    keywordsContainer.innerHTML = `
      <div class="ats-kw-group">
        <h3>${usingJobDescription ? "Matched Job Keywords" : "Matched Role Keywords"}</h3>
        <div class="ats-kw-list">${matchedHtml}</div>
      </div>
      <div class="ats-kw-group">
        <h3>Suggested Keywords to Add</h3>
        <div class="ats-kw-list">${missingHtml}</div>
      </div>
    `;

    const editLink = dialog.querySelector("#ats-edit-link");
    if (fields.resumeId && !window.location.pathname.endsWith("builder.html")) {
      editLink.href = `builder.html?resumeId=${encodeURIComponent(fields.resumeId)}`;
      editLink.hidden = false;
    } else {
      editLink.hidden = true;
    }
  }

  function openAtsModal(resume) {
    if (!resume) return;
    const dialog = ensureAtsDialog();
    const jdInput = dialog.querySelector("#ats-jd-input");
    const analyzeButton = dialog.querySelector("#ats-analyze-btn");

    jdInput.value = "";
    renderAtsResults(dialog, resume, "");

    analyzeButton.onclick = () => {
      renderAtsResults(dialog, resume, jdInput.value);
    };

    if (!dialog.open) {
      dialog.showModal();
    }
  }

  window.evaluateResumeAts = evaluateResumeAts;
  window.openAtsModal = openAtsModal;
})();
