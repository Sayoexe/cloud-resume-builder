document.addEventListener("DOMContentLoaded", () => {
  const toggleButton = document.getElementById("toggleDevelopersBtn");
  const developersPanel = document.getElementById("developersPanel");

  if (!toggleButton || !developersPanel) {
    return;
  }

  toggleButton.addEventListener("click", () => {
    const isOpen = developersPanel.classList.toggle("is-open");
    toggleButton.setAttribute("aria-expanded", String(isOpen));
    developersPanel.setAttribute("aria-hidden", String(!isOpen));
  });
});
