const TEMPLATE_OPTIONS = {
  modern: {
    name: "Modern Professional",
    description: "Contemporary structure for corporate, graduate, and technology roles."
  },
  classic: {
    name: "Classic Professional",
    description: "A formal serif layout for traditional corporate and administrative careers."
  },
  creative: {
    name: "Creative Portfolio",
    description: "Expressive typography and a subtle color panel for creative professionals."
  },
  minimal: {
    name: "Elegant Minimal",
    description: "Quiet details and generous whitespace for a refined, versatile resume."
  }
};

const templateQuery = new URLSearchParams(window.location.search);
const editingResumeId = templateQuery.get("resumeId");
const previewModal = document.getElementById("template-preview-modal");
const previewContent = document.getElementById("template-preview-content");
let previewTemplateId = null;

if (editingResumeId) {
  document.getElementById("template-gallery-message").textContent =
    "Choose a design for your existing resume. Your saved details will load in the builder and remain unchanged until you save.";
}

function openTemplatePreview(templateId) {
  const option = TEMPLATE_OPTIONS[templateId];
  const card = document.querySelector(`[data-template-card="${templateId}"]`);
  const thumbnail = card && card.querySelector(".template-thumb");
  if (!option || !thumbnail) return;

  previewTemplateId = templateId;
  document.getElementById("template-preview-title").textContent = option.name;
  document.getElementById("template-preview-description").textContent = option.description;
  previewContent.replaceChildren(thumbnail.cloneNode(true));
  previewContent.querySelector(".template-thumb").classList.add("is-expanded");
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

previewModal.addEventListener("click", (event) => {
  if (event.target === previewModal) closeTemplatePreview();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeTemplatePreview();
});
