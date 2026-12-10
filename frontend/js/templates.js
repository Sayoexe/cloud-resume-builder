(() => {
const TEMPLATE_OPTIONS = {
  modern: {
    name: "Modern Executive",
    description: "Space Grotesk typography with an executive banner and two-column split for tech and leadership roles.",
    sample: {
      fullName: "Aarav Mehta",
      role: "Senior Cloud Architect",
      contact: "aarav.mehta@example.com · Bengaluru · linkedin.com/in/aaravmehta",
      summary:
        "Cloud architect with 7+ years designing resilient AWS systems and automated CI/CD pipelines.",
      experience:
        "Lead Cloud Architect · Horizon FinTech (2023 – Present)\n• Architected multi-region ECS & Lambda services, cutting p99 latency by 41%.",
      education:
        "B.Tech in Computer Science · NIT Surathkal",
      skills: "AWS, Terraform, Kubernetes, Python, CI/CD"
    }
  },
  classic: {
    name: "Classic Heritage",
    description: "Playfair Display serif typography with double accent rules for finance, law, and executive roles.",
    sample: {
      fullName: "Aarav Mehta",
      role: "VP, Corporate Strategy",
      contact: "aarav.mehta@example.com · New York · linkedin.com/in/aaravmehta",
      summary:
        "Finance and strategy executive advising leadership teams on capital allocation and global expansion.",
      experience:
        "VP, Strategy · Sterling Capital Group (2022 – Present)\n• Directed $420M acquisition diligence and post-merger integration.",
      education:
        "MBA · Columbia Business School",
      skills: "Corporate Strategy, M&A Valuation, Financial Modeling, Risk Governance"
    }
  },
  creative: {
    name: "Creative Studio",
    description: "Outfit display typography with a bold accent spine and timeline markers for designers and creators.",
    sample: {
      fullName: "Aarav Mehta",
      role: "Principal Product Designer",
      contact: "aarav.mehta@example.com · San Francisco · aaravmehta.design",
      summary:
        "Product and brand designer crafting intuitive interfaces, cohesive design systems, and clear storytelling.",
      experience:
        "Principal Designer · Atelier Interactive (2023 – Present)\n• Redesigned the flagship web studio, lifting user activation by 34%.",
      education:
        "B.F.A. in Communication Design · RISD",
      skills: "Design Systems, Figma, Typography, Prototyping, Brand Identity"
    }
  },
  minimal: {
    name: "Elegant Minimal",
    description: "IBM Plex architectural two-column rows with generous whitespace and crisp hairline dividers.",
    sample: {
      fullName: "Aarav Mehta",
      role: "Staff Frontend Engineer",
      contact: "aarav.mehta@example.com · London · github.com/aaravmehta",
      summary:
        "Frontend systems engineer focused on web performance, accessible UI primitives, and clean architecture.",
      experience:
        "Staff Frontend Engineer · Monolith Labs (2022 – Present)\n• Reduced core bundle size by 58% and achieved 99/100 Core Web Vitals.",
      education:
        "M.Sc. in Human-Computer Interaction · UCL",
      skills: "TypeScript, CSS Architecture, Accessibility, Web Performance"
    }
  }
};

const templateQuery = new URLSearchParams(window.location.search);
const editingResumeId = templateQuery.get("resumeId");
const previewModal = document.getElementById("template-preview-modal");
const previewContent = document.getElementById("template-preview-content");
const downloadSampleButton = document.getElementById("preview-download-pdf");
let previewTemplateId = null;

const templateGalleryMessage = document.getElementById("template-gallery-message");
if (editingResumeId && templateGalleryMessage) {
  templateGalleryMessage.textContent =
    "Choose a design for your existing resume. Your saved details will load in the builder and remain unchanged until you save.";
}

function buildSection(id, title, bodyEl) {
  const section = document.createElement("section");
  section.className = "resume-section";
  section.id = id;
  const heading = document.createElement("h2");
  heading.textContent = title;
  section.append(heading, bodyEl);
  return section;
}

function buildTextParagraph(text) {
  const p = document.createElement("p");
  p.textContent = text;
  return p;
}

function createDemoResumeElement(templateId) {
  const option = TEMPLATE_OPTIONS[templateId];
  const sample = option.sample;

  const sheet = document.createElement("article");
  sheet.className = `resume-preview template-${templateId}`;

  const header = document.createElement("header");
  header.className = "resume-heading";
  const name = document.createElement("h1");
  name.textContent = sample.fullName;
  const role = document.createElement("p");
  role.className = "role";
  role.textContent = sample.role;
  const contact = document.createElement("p");
  contact.className = "contact";
  contact.textContent = sample.contact;
  header.append(name, role, contact);

  const sections = document.createElement("div");
  sections.className = "resume-sections";

  const skillsList = document.createElement("div");
  skillsList.className = "skills-list";
  sample.skills.split(",").map((s) => s.trim()).filter(Boolean).forEach((skill) => {
    const tag = document.createElement("span");
    tag.className = "resume-skill";
    tag.textContent = skill;
    skillsList.appendChild(tag);
  });

  sections.append(
    buildSection("section-summary", "Summary", buildTextParagraph(sample.summary)),
    buildSection("section-experience", "Experience", buildTextParagraph(sample.experience)),
    buildSection("section-education", "Education", buildTextParagraph(sample.education)),
    buildSection("section-skills", "Skills", skillsList)
  );

  sheet.append(header, sections);
  return sheet;
}

function mountDemoThumbnails() {
  document.querySelectorAll("[data-demo-mount]").forEach((mount) => {
    const templateId = mount.dataset.demoMount;
    if (!TEMPLATE_OPTIONS[templateId]) return;
    const demoSheet = createDemoResumeElement(templateId);
    demoSheet.classList.add("template-demo-mini");
    mount.replaceChildren(demoSheet);

    const open = () => openTemplatePreview(templateId);
    mount.addEventListener("click", open);
    mount.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        open();
      }
    });
  });
}

function openTemplatePreview(templateId) {
  const option = TEMPLATE_OPTIONS[templateId];
  if (!option) return;

  previewTemplateId = templateId;
  document.getElementById("template-preview-title").textContent = option.name;
  document.getElementById("template-preview-description").textContent = option.description;

  const fullDemo = createDemoResumeElement(templateId);
  fullDemo.classList.add("template-demo-full");
  previewContent.replaceChildren(fullDemo);
  previewModal.classList.add("open");
}

function closeTemplatePreview() {
  if (previewModal) previewModal.classList.remove("open");
  previewTemplateId = null;
}

function selectTemplate(templateId) {
  if (!TEMPLATE_OPTIONS[templateId]) return;

  const query = new URLSearchParams({ template: templateId });
  if (editingResumeId) query.set("resumeId", editingResumeId);
  const url = `builder.html?${query.toString()}`;
  if (typeof window.navigateSmoothly === "function") {
    window.navigateSmoothly(url);
  } else {
    window.location.href = url;
  }
}

function downloadSamplePdf() {
  if (!previewTemplateId || !TEMPLATE_OPTIONS[previewTemplateId]) return;
  const option = TEMPLATE_OPTIONS[previewTemplateId];
  const originalTitle = document.title;
  document.title = `${option.sample.fullName} - ${option.name} Sample`;
  document.body.classList.add("printing-template-preview");
  window.print();
  setTimeout(() => {
    document.body.classList.remove("printing-template-preview");
    document.title = originalTitle;
  }, 300);
}

mountDemoThumbnails();

document.querySelectorAll("[data-preview-template]").forEach((button) => {
  button.addEventListener("click", () => openTemplatePreview(button.dataset.previewTemplate));
});

document.querySelectorAll("[data-select-template]").forEach((button) => {
  button.addEventListener("click", () => selectTemplate(button.dataset.selectTemplate));
});

document.querySelectorAll("[data-close-template-preview]").forEach((button) => {
  button.addEventListener("click", closeTemplatePreview);
});

const previewSelectBtn = document.getElementById("preview-select-template");
if (previewSelectBtn) {
  previewSelectBtn.addEventListener("click", () => {
    if (previewTemplateId) selectTemplate(previewTemplateId);
  });
}

if (downloadSampleButton) {
  downloadSampleButton.addEventListener("click", downloadSamplePdf);
}

if (previewModal) {
  previewModal.addEventListener("click", (event) => {
    if (event.target === previewModal) closeTemplatePreview();
  });
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeTemplatePreview();
});

const requestedPreview = templateQuery.get("preview");
if (requestedPreview && TEMPLATE_OPTIONS[requestedPreview]) {
  openTemplatePreview(requestedPreview);
}
})();
