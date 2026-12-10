(() => {
const TEMPLATE_STYLES = {
  modern: "css/tpl-tech.css",
  classic: "css/tpl-classic.css",
  creative: "css/tpl-creative.css",
  minimal: "css/tpl-minimal.css"
};

const builderParams = new URLSearchParams(window.location.search);
const editingResumeId = builderParams.get("resumeId");
const builderUser = JSON.parse(localStorage.getItem("currentUser") || "null");
const saveButton = document.getElementById("save-resume-btn");
const builderMessage = document.getElementById("builder-message");
let resumeBeingEdited = null;
let isSavingResume = false;

function getFieldValues() {
  return {
    fullName: document.getElementById("fullName").value.trim(),
    contact: document.getElementById("contact").value.trim(),
    summary: document.getElementById("summary").value.trim(),
    experience: document.getElementById("experience").value.trim(),
    education: document.getElementById("education").value.trim(),
    skills: document.getElementById("skills").value.trim(),
    projects: document.getElementById("projects").value.trim(),
    certifications: document.getElementById("certifications").value.trim(),
    achievements: document.getElementById("achievements").value.trim(),
    languages: document.getElementById("languages").value.trim()
  };
}

function getTemplateId(value) {
  if (Object.prototype.hasOwnProperty.call(TEMPLATE_STYLES, value)) return value;
  const legacyPath = String(value || "").toLowerCase();
  if (legacyPath.includes("classic")) return "classic";
  if (legacyPath.includes("creative")) return "creative";
  if (legacyPath.includes("minimal")) return "minimal";
  return "modern";
}

function setTemplate(templateId) {
  const selectedTemplate = getTemplateId(templateId);
  const stylesheet = document.getElementById("template-css");
  document.getElementById("resumeTemplate").value = selectedTemplate;
  document.getElementById("resume-preview").className =
    `card resume-preview template-${selectedTemplate}`;
  stylesheet.href = TEMPLATE_STYLES[selectedTemplate];
}

function setPreviewText(id, value, sectionId) {
  const element = document.getElementById(id);
  const hasValue = Boolean(value);
  element.textContent = value;
  element.hidden = !hasValue;
  if (sectionId) document.getElementById(sectionId).hidden = !hasValue;
}

function renderSkills(value) {
  const container = document.getElementById("prev-skills");
  container.replaceChildren();
  const skills = value.split(",").map((skill) => skill.trim()).filter(Boolean);
  skills.forEach((skill) => {
    const tag = document.createElement("span");
    tag.className = "resume-skill";
    tag.textContent = skill;
    container.appendChild(tag);
  });
  document.getElementById("section-skills").hidden = skills.length === 0;
}

function updateResume() {
  const fields = getFieldValues();
  const role = document.getElementById("jobProfile").value;
  const hasResumeDetails = Object.values(fields).some(Boolean);

  setPreviewText("prev-name", fields.fullName, null);
  setPreviewText("prev-role", role, null);
  document.getElementById("prev-role").hidden = !hasResumeDetails;
  setPreviewText("prev-contact", fields.contact, null);
  setPreviewText("prev-summary", fields.summary, "section-summary");
  setPreviewText("prev-experience", fields.experience, "section-experience");
  setPreviewText("prev-education", fields.education, "section-education");
  setPreviewText("prev-projects", fields.projects, "section-projects");
  setPreviewText("prev-certifications", fields.certifications, "section-certifications");
  setPreviewText("prev-achievements", fields.achievements, "section-achievements");
  setPreviewText("prev-languages", fields.languages, "section-languages");
  renderSkills(fields.skills);
  document.getElementById("resume-preview-empty").hidden = hasResumeDetails;
  fitPreviewToScreen();
}

function showBuilderMessage(message, type) {
  builderMessage.textContent = message;
  builderMessage.className = `builder-message${type ? ` ${type}` : ""}`;
}

function normalizeFieldValue(value) {
  if (Array.isArray(value)) return value.join(", ");
  return value == null ? "" : String(value);
}

function getStoredField(content, resume, field, legacyFields) {
  if (Object.prototype.hasOwnProperty.call(content, field)) return content[field];
  for (const legacyField of legacyFields) {
    if (Object.prototype.hasOwnProperty.call(resume, legacyField)) return resume[legacyField];
  }
  return "";
}

function hydrateResume(resume) {
  const content = resume.content || {};
  const values = {
    fullName: getStoredField(content, resume, "fullName", ["fullName", "name", "title"]),
    contact: getStoredField(content, resume, "contact", ["contact", "email"]),
    summary: getStoredField(content, resume, "summary", ["summary"]),
    experience: getStoredField(content, resume, "experience", ["experience"]),
    education: getStoredField(content, resume, "education", ["education"]),
    skills: getStoredField(content, resume, "skills", ["skills"]),
    projects: getStoredField(content, resume, "projects", ["projects"]),
    certifications: getStoredField(content, resume, "certifications", ["certifications"]),
    achievements: getStoredField(content, resume, "achievements", ["achievements"]),
    languages: getStoredField(content, resume, "languages", ["languages"])
  };

  Object.entries(values).forEach(([id, value]) => {
    document.getElementById(id).value = normalizeFieldValue(value);
  });

  const role = normalizeFieldValue(resume.role);
  const roleSelect = document.getElementById("jobProfile");
  if (role && !Array.from(roleSelect.options).some((option) => option.value === role)) {
    roleSelect.add(new Option(role, role));
  }
  if (role) roleSelect.value = role;

  document.getElementById("isPublic").checked = resume.isPublic === true;
  const requestedTemplate = builderParams.get("template") || content.template;
  setTemplate(getTemplateId(requestedTemplate));
  updateResume();
}

function fitPreviewToScreen() {
  const preview = document.getElementById("resume-preview");
  if (!preview) return;
  preview.style.zoom = "";
  if (window.innerWidth <= 900) return;

  const maxHeight = Math.max(360, window.innerHeight - 108);
  const naturalHeight = preview.scrollHeight;
  if (naturalHeight > maxHeight) {
    const scale = Math.max(0.58, Number((maxHeight / naturalHeight).toFixed(3)));
    preview.style.zoom = String(scale);
  }
}

async function loadResumeForEditing() {
  if (!editingResumeId) {
    const requestedTemplate = builderParams.get("template");
    if (requestedTemplate) setTemplate(getTemplateId(requestedTemplate));
    updateResume();
    return;
  }

  if (!builderUser || !builderUser.email) {
    window.location.href = "auth.html";
    return;
  }

  saveButton.disabled = true;
  showBuilderMessage("Loading your saved resume...", "");
  try {
    const result = await apiRequest(
      `/resumes/my?ownerEmail=${encodeURIComponent(builderUser.email)}`,
      "GET"
    );
    const resumes = Array.isArray(result) ? result : result.resumes;
    resumeBeingEdited = (Array.isArray(resumes) ? resumes : []).find((resume) =>
      String(resume.resumeId || resume.id) === editingResumeId &&
      String(resume.ownerEmail || "").toLowerCase() === String(builderUser.email).toLowerCase()
    );

    if (!resumeBeingEdited) {
      showBuilderMessage("This resume could not be found in your account. No new resume will be created.", "error");
      return;
    }

    hydrateResume(resumeBeingEdited);
    showBuilderMessage("Editing your existing resume. Saving will update this resume.", "success");
    saveButton.textContent = "Save changes";
  } catch (error) {
    showBuilderMessage(`Unable to load this resume: ${error.message}`, "error");
  } finally {
    saveButton.disabled = false;
  }
}

function buildResumePayload() {
  const fields = getFieldValues();
  const selectedTemplate = document.getElementById("resumeTemplate").value;
  const content = {
    ...(resumeBeingEdited && resumeBeingEdited.content ? resumeBeingEdited.content : {}),
    ...fields,
    template: TEMPLATE_STYLES[selectedTemplate]
  };

  return {
    ownerEmail: builderUser.email,
    owner: builderUser.name || "Student",
    title: fields.fullName || "Untitled Resume",
    role: document.getElementById("jobProfile").value,
    isPublic: document.getElementById("isPublic").checked,
    content
  };
}

function updateLocalResumeCache(resume, resumeId) {
  const resumes = JSON.parse(localStorage.getItem("all_resumes") || "[]");
  const savedResume = {
    ...(resumeBeingEdited || {}),
    ...resume,
    resumeId,
    id: resumeId,
    updatedAt: new Date().toISOString()
  };
  const existingIndex = resumes.findIndex((item) =>
    String(item.resumeId || item.id) === String(resumeId)
  );
  if (existingIndex >= 0) resumes[existingIndex] = savedResume;
  else resumes.unshift({ ...savedResume, createdAt: savedResume.createdAt || savedResume.updatedAt });
  localStorage.setItem("all_resumes", JSON.stringify(resumes));
}

async function saveResume() {
  if (isSavingResume || (editingResumeId && !resumeBeingEdited)) return;
  if (!builderUser || !builderUser.email) {
    window.location.href = "auth.html";
    return;
  }

  isSavingResume = true;
  saveButton.disabled = true;
  showBuilderMessage(editingResumeId ? "Saving your changes..." : "Saving your resume...", "");
  try {
    const payload = buildResumePayload();
    let resumeId = editingResumeId;

    if (editingResumeId) {
      await apiRequest("/resumes/update", "PUT", {
        resumeId: editingResumeId,
        ...payload
      });
    } else {
      const result = await apiRequest("/resumes", "POST", payload);
      const savedResume = result.resume && typeof result.resume === "object"
        ? result.resume
        : null;
      resumeId = result.resumeId || (savedResume && savedResume.resumeId);
      if (!resumeId) throw new Error("The server did not return the saved resume ID.");
      updateLocalResumeCache(savedResume || payload, resumeId);
    }

    if (editingResumeId) {
      updateLocalResumeCache(payload, resumeId);
    }

    showBuilderMessage(editingResumeId ? "Your resume has been updated." : "Your resume has been saved.", "success");
    if (!editingResumeId) {
      window.location.href = "dashboard.html";
    } else {
      resumeBeingEdited = { ...resumeBeingEdited, ...payload, resumeId };
    }
  } catch (error) {
    showBuilderMessage(`Unable to save your resume: ${error.message}`, "error");
  } finally {
    isSavingResume = false;
    saveButton.disabled = false;
  }
}

document.querySelectorAll(".builder-layout input, .builder-layout textarea").forEach((field) => {
  field.addEventListener("input", updateResume);
  if (field.type === "checkbox") field.addEventListener("change", updateResume);
});

document.getElementById("jobProfile").addEventListener("change", updateResume);
document.getElementById("resumeTemplate").addEventListener("change", (event) => {
  setTemplate(event.target.value);
  updateResume();
});
saveButton.addEventListener("click", saveResume);
const atsCheckButton = document.getElementById("ats-check-btn");
if (atsCheckButton) {
  atsCheckButton.addEventListener("click", () => {
    const fields = getFieldValues();
    if (!Object.values(fields).some(Boolean)) {
      showBuilderMessage("Add your resume details first to run an ATS check.", "error");
      return;
    }
    if (typeof window.openAtsModal === "function") {
      window.openAtsModal({
        resumeId: editingResumeId || "",
        title: fields.fullName || "Untitled Resume",
        role: document.getElementById("jobProfile").value,
        content: fields
      });
    }
  });
}
const pdfExportDialog = document.getElementById("pdf-export-dialog");
const pdfAspectSelect = document.getElementById("pdf-aspect-select");

function applyPrintPageSize(sizeValue) {
  let styleEl = document.getElementById("dynamic-print-page-style");
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "dynamic-print-page-style";
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `@media print { @page { size: ${sizeValue || "A4 portrait"}; margin: 12mm; } }`;
}

document.getElementById("download-pdf-btn").addEventListener("click", () => {
  updateResume();
  fitPreviewToScreen();
  const fields = getFieldValues();
  if (!Object.values(fields).some(Boolean)) {
    showBuilderMessage("Add your resume details first, or click Load example to preview PDF export.", "error");
    return;
  }
  if (pdfExportDialog && typeof pdfExportDialog.showModal === "function") {
    pdfExportDialog.showModal();
  } else {
    applyPrintPageSize(pdfAspectSelect ? pdfAspectSelect.value : "A4 portrait");
    window.print();
  }
});

if (pdfExportDialog) {
  pdfExportDialog.addEventListener("close", () => {
    if (pdfExportDialog.returnValue !== "confirm") return;
    const fields = getFieldValues();
    const chosenSize = pdfAspectSelect ? pdfAspectSelect.value : "A4 portrait";
    applyPrintPageSize(chosenSize);
    const preview = document.getElementById("resume-preview");
    if (preview) preview.style.zoom = "";
    const originalTitle = document.title;
    document.title = `${fields.fullName || "Resume"} - CloudFolio Resume`;
    window.print();
    setTimeout(() => {
      document.title = originalTitle;
      fitPreviewToScreen();
    }, 300);
  });
  pdfExportDialog.addEventListener("click", (event) => {
    if (event.target === pdfExportDialog) pdfExportDialog.close("cancel");
  });
}

window.addEventListener("resize", fitPreviewToScreen);

const loadExampleButton = document.getElementById("load-example-btn");
if (loadExampleButton) {
  loadExampleButton.addEventListener("click", () => {
    const exampleValues = {
      fullName: "Aarav Mehta",
      contact: "aarav.mehta@example.com · +91 98204 51120 · Bengaluru · linkedin.com/in/aaravmehta",
      summary:
        "Cloud architect with 7+ years designing resilient multi-region AWS systems, automated CI/CD pipelines, and cost-efficient serverless platforms.",
      experience:
        "Lead Cloud Architect · Horizon FinTech (2023 – Present)\n• Architected active-active AWS ECS & Lambda microservices, cutting p99 latency by 41%.\n• Reduced monthly cloud spend by $28K through reserved capacity and S3 lifecycle tiers.",
      education: "B.Tech in Computer Science · NIT Surathkal (2016 – 2020)",
      skills: "AWS, Terraform, Kubernetes, Node.js, Python, DynamoDB, Docker, CI/CD",
      projects: "CloudFolio Multi-Region Engine — Designed S3 + CloudFront edge routing with automated failover.",
      certifications: "AWS Solutions Architect – Professional\nCertified Kubernetes Administrator (CKA)",
      achievements: "Winner, Cloud Native Summit Hackathon 2024",
      languages: "English (Fluent), Hindi (Native)"
    };
    Object.entries(exampleValues).forEach(([id, value]) => {
      const el = document.getElementById(id);
      if (el) el.value = value;
    });
    updateResume();
    requestAnimationFrame(fitPreviewToScreen);
    showBuilderMessage("Example resume loaded right beside your form. Click Download PDF anytime.", "success");
  });
}

loadResumeForEditing();
})();
