const TEMPLATE_OPTIONS = {
  modern: {
    name: "Modern Executive",
    description: "Maroon & gold executive banner with a two-column split for technology, product, and leadership roles.",
    sample: {
      fullName: "Aarav Mehta",
      role: "Senior Cloud & Platform Architect",
      contact: "aarav.mehta@example.com · +91 98204 51120 · Bengaluru · linkedin.com/in/aaravmehta",
      summary:
        "Cloud architect with 7+ years designing resilient multi-region AWS systems, automated CI/CD pipelines, and cost-efficient serverless platforms serving 4M+ monthly active users.",
      experience:
        "Lead Cloud Architect · Horizon FinTech (2023 – Present)\n• Architected active-active AWS ECS & Lambda microservices, cutting p99 latency by 41%.\n• Reduced monthly cloud spend by $28K through reserved capacity and S3 lifecycle tiers.\n\nCloud Systems Engineer · Veridian Labs (2020 – 2023)\n• Built Terraform infrastructure modules and zero-downtime deployment workflows.",
      education:
        "B.Tech in Computer Science\nNIT Surathkal · 2016 – 2020 (CGPA 9.1)",
      skills: "AWS, Terraform, Kubernetes, Node.js, Python, DynamoDB, Docker, CI/CD",
      projects:
        "CloudFolio Multi-Region Engine — Designed S3 + CloudFront edge routing with automated failover.",
      certifications:
        "AWS Solutions Architect – Professional\nCertified Kubernetes Administrator (CKA)",
      achievements:
        "Winner, Cloud Native Summit Hackathon 2024 · Authored internal FinOps playbook.",
      languages: "English (Fluent), Hindi (Native)"
    }
  },
  classic: {
    name: "Classic Heritage",
    description: "Formal Georgia serif typography with double gold rules for finance, law, academia, and executive roles.",
    sample: {
      fullName: "Eleanor Vance",
      role: "Vice President, Corporate Strategy",
      contact: "eleanor.vance@example.com · (212) 555-0184 · New York, NY · linkedin.com/in/eleanorvance",
      summary:
        "Strategic finance and M&A executive with 10 years advising Fortune 500 boards on capital allocation, post-merger integration, and international market expansion.",
      experience:
        "Vice President, Strategy · Sterling Capital Group (2022 – Present)\n• Directed $420M cross-border acquisition diligence and 100-day operational integration.\n• Presented quarterly portfolio performance and risk briefings to the Board of Directors.\n\nSenior Associate · Meridian Advisory Partners (2018 – 2022)\n• Led financial modeling and commercial due diligence across 14 enterprise transactions.",
      education:
        "Master of Business Administration (MBA)\nColumbia Business School · 2016 – 2018\n\nB.A. in Economics, Magna Cum Laude · Yale University",
      skills: "Corporate Strategy, M&A Valuation, Financial Modeling, Board Reporting, Risk Governance",
      projects:
        "2025 Global Treasury Modernization — Consolidated 11 regional liquidity workflows into a single governance framework.",
      certifications: "Chartered Financial Analyst (CFA)",
      achievements: "Dealmaker of the Year Finalist (2024) · Published in Harvard Business Review.",
      languages: "English (Native), French (Professional)"
    }
  },
  creative: {
    name: "Creative Studio",
    description: "Bold maroon spine, editorial header, and gold timeline markers for designers, writers, and brand builders.",
    sample: {
      fullName: "Maya Lin",
      role: "Principal Product & Brand Designer",
      contact: "maya.lin@example.com · mayalin.design · San Francisco, CA · @mayalinstudio",
      summary:
        "Multidisciplinary product and brand designer crafting tactile digital experiences, cohesive design systems, and editorial storytelling for consumer and AI startups.",
      experience:
        "Principal Designer · Atelier Interactive (2023 – Present)\n• Reimagined the flagship web studio and motion system, lifting user activation by 34%.\n• Mentored a cross-functional team of 6 product designers and brand illustrators.\n\nSenior UI/UX Designer · Kestrel Media (2020 – 2023)\n• Built a 180-component accessible design system shared across web, iOS, and Android.",
      education:
        "B.F.A. in Communication Design\nRhode Island School of Design (RISD) · 2015 – 2019",
      skills: "Design Systems, Figma, Motion Choreography, Brand Identity, Typography, Prototyping",
      projects:
        "Lumina Editorial Kit — Open-source typography & color token library adopted by 12,000+ creators.",
      certifications: "Nielsen Norman Group UX Master Certification",
      achievements: "AIGA Design Annual Honoree · Featured in Communication Arts 2024.",
      languages: "English (Native), Mandarin (Conversational)"
    }
  },
  minimal: {
    name: "Elegant Minimal",
    description: "Architectural two-column Swiss rows, generous whitespace, and crisp hairline dividers for any profession.",
    sample: {
      fullName: "Julian Ross",
      role: "Staff Frontend Systems Engineer",
      contact: "julian@ross.dev · London, UK · github.com/julianross",
      summary:
        "Frontend systems engineer focused on web performance, accessible component primitives, and zero-bloat browser architectures.",
      experience:
        "Staff Frontend Engineer · Monolith Labs (2022 – Present)\n• Reduced core bundle size by 58% and improved Core Web Vitals to 99/100 across 12 apps.\n• Designed keyboard-first, WCAG AAA compliant UI primitives.\n\nUI Engineer · Northstar Digital (2019 – 2022)\n• Delivered real-time collaborative canvas editors in TypeScript and WebGL.",
      education:
        "M.Sc. in Human-Computer Interaction\nUniversity College London (UCL) · 2018 – 2019",
      skills: "TypeScript, CSS Architecture, Web Performance, Accessibility, Design Tokens, Vanilla JS",
      projects:
        "Gridline CSS — Lightweight 2KB Swiss layout utility used in production editorial sites.",
      certifications: "W3C Web Accessibility Specialist (WAS)",
      achievements: "Speaker at CSS Day Amsterdam 2024.",
      languages: "English (Native), German (Intermediate)"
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
    buildSection("section-summary", "Professional Summary", buildTextParagraph(sample.summary)),
    buildSection("section-experience", "Work Experience", buildTextParagraph(sample.experience)),
    buildSection("section-education", "Education", buildTextParagraph(sample.education)),
    buildSection("section-skills", "Skills", skillsList),
    buildSection("section-projects", "Projects", buildTextParagraph(sample.projects)),
    buildSection("section-certifications", "Certifications", buildTextParagraph(sample.certifications)),
    buildSection("section-achievements", "Achievements", buildTextParagraph(sample.achievements)),
    buildSection("section-languages", "Languages", buildTextParagraph(sample.languages))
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
  previewModal.classList.remove("open");
  previewTemplateId = null;
}

function selectTemplate(templateId) {
  if (!TEMPLATE_OPTIONS[templateId]) return;

  const query = new URLSearchParams({ template: templateId });
  if (editingResumeId) query.set("resumeId", editingResumeId);
  window.location.href = `builder.html?${query.toString()}`;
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

document.getElementById("preview-select-template").addEventListener("click", () => {
  if (previewTemplateId) selectTemplate(previewTemplateId);
});

if (downloadSampleButton) {
  downloadSampleButton.addEventListener("click", downloadSamplePdf);
}

previewModal.addEventListener("click", (event) => {
  if (event.target === previewModal) closeTemplatePreview();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeTemplatePreview();
});

const requestedPreview = templateQuery.get("preview");
if (requestedPreview && TEMPLATE_OPTIONS[requestedPreview]) {
  openTemplatePreview(requestedPreview);
}
