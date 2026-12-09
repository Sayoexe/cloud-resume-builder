(() => {
  const searchForm = document.getElementById("support-search-form");
  const searchInput = document.getElementById("help-search");
  const clearFilterButton = document.getElementById("clear-help-filter");
  const results = document.getElementById("support-results");
  const categoryGrid = document.getElementById("help-categories");
  const faqList = document.getElementById("help-faq-list");
  const emptyResults = document.getElementById("support-empty-results");
  const contactForm = document.getElementById("support-contact-form");
  const formStatus = document.getElementById("support-form-status");

  if (
    !searchForm ||
    !searchInput ||
    !clearFilterButton ||
    !results ||
    !categoryGrid ||
    !faqList ||
    !emptyResults ||
    !contactForm ||
    !formStatus
  ) {
    return;
  }

  const categories = [...categoryGrid.querySelectorAll("[data-support-category]")];
  const faqItems = [...faqList.querySelectorAll(".support-faq-item")];
  let activeCategory = "";

  function updateHelpResults() {
    const query = searchInput.value.trim().toLocaleLowerCase();
    const visibleFaqs = faqItems.filter((item) => {
      const matchesCategory = !activeCategory || item.dataset.supportCategory === activeCategory;
      const searchableText = `${item.textContent} ${item.dataset.keywords || ""}`.toLowerCase();
      const matchesQuery = !query || searchableText.includes(query);
      return matchesCategory && matchesQuery;
    });

    faqItems.forEach((item) => {
      item.hidden = !visibleFaqs.includes(item);
    });

    categories.forEach((card) => {
      const categoryMatches = !activeCategory || card.dataset.supportCategory === activeCategory;
      const contentMatches = !query || card.textContent.toLowerCase().includes(query);
      const hasMatchingAnswer = visibleFaqs.some(
        (item) => item.dataset.supportCategory === card.dataset.supportCategory
      );
      card.hidden = !categoryMatches || !(contentMatches || hasMatchingAnswer);
      card.setAttribute(
        "aria-pressed",
        String(card.dataset.supportCategory === activeCategory && Boolean(activeCategory))
      );
    });

    emptyResults.hidden = visibleFaqs.length > 0;
    clearFilterButton.hidden = !query && !activeCategory;
    if (query || activeCategory) {
      results.textContent = `${visibleFaqs.length} ${visibleFaqs.length === 1 ? "answer" : "answers"} found.`;
    } else {
      results.textContent = "Browse all help topics and answers.";
    }
  }

  function setFaqExpanded(button, expanded) {
    const panelId = button.getAttribute("aria-controls");
    const panel = panelId && document.getElementById(panelId);
    if (!panel) return;

    button.setAttribute("aria-expanded", String(expanded));
    panel.setAttribute("aria-hidden", String(!expanded));
    panel.inert = !expanded;
  }

  searchInput.addEventListener("input", () => {
    activeCategory = "";
    updateHelpResults();
  });

  searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    updateHelpResults();
  });

  clearFilterButton.addEventListener("click", () => {
    searchInput.value = "";
    activeCategory = "";
    updateHelpResults();
    searchInput.focus();
  });

  categoryGrid.addEventListener("click", (event) => {
    const card = event.target.closest("[data-support-category]");
    if (!card) return;

    activeCategory = card.dataset.supportCategory || "";
    searchInput.value = "";
    updateHelpResults();
    const firstAnswer = faqItems.find(
      (item) => item.dataset.supportCategory === activeCategory
    );
    if (firstAnswer) {
      const question = firstAnswer.querySelector(".support-faq-question");
      if (question) setFaqExpanded(question, true);
    }
    document.getElementById("support-faq").scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start"
    });
  });

  faqList.addEventListener("click", (event) => {
    const button = event.target.closest(".support-faq-question");
    if (!button) return;
    setFaqExpanded(button, button.getAttribute("aria-expanded") !== "true");
  });

  contactForm.addEventListener("input", (event) => {
    const field = event.target;
    if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)) return;
    if (field.checkValidity()) field.removeAttribute("aria-invalid");
    formStatus.textContent = "";
    formStatus.className = "support-form-status";
  });

  contactForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const fields = [...contactForm.querySelectorAll("input, select, textarea")];
    fields.forEach((field) => {
      if (field.checkValidity()) field.removeAttribute("aria-invalid");
      else field.setAttribute("aria-invalid", "true");
    });

    if (!contactForm.checkValidity()) {
      formStatus.textContent = "Please complete each field with a valid name, email, subject, category, and message.";
      formStatus.className = "support-form-status is-error";
      contactForm.reportValidity();
      const firstInvalidField = fields.find((field) => !field.checkValidity());
      if (firstInvalidField) firstInvalidField.focus();
      return;
    }

    formStatus.textContent = "Your details are valid, but support submission is not configured. Your message was not sent or saved.";
    formStatus.className = "support-form-status is-notice";
  });

  updateHelpResults();
})();
