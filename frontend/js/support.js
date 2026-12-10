(() => {
  const faqList = document.getElementById("help-faq-list");
  if (!faqList) return;

  function setFaqExpanded(button, expanded) {
    const panelId = button.getAttribute("aria-controls");
    const panel = panelId && document.getElementById(panelId);
    if (!panel) return;

    button.setAttribute("aria-expanded", String(expanded));
    panel.setAttribute("aria-hidden", String(!expanded));
    panel.inert = !expanded;
  }

  faqList.addEventListener("click", (event) => {
    const button = event.target.closest(".support-faq-question");
    if (!button) return;
    setFaqExpanded(button, button.getAttribute("aria-expanded") !== "true");
  });
})();
