const API_BASE_URL = "https://ph3hucq54e.execute-api.ap-south-1.amazonaws.com/prod";
const API_KEY = "Gkas5cuiM4qBlSfYhMn588Yai4m7i5k2eMKHf7kg";

async function apiRequest(endpoint, method = "GET", body = null) {
  const options = {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-api-key": API_KEY
    }
  };

  if (body) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, options);
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || data.message || "Request failed");
  }
  return data;
}

/* =========================================================
   Theme System: Midnight Gold, Light, and Aurora modes
   ========================================================= */
const THEME_STORAGE_KEY = "cloudfolio_theme";
const LEGACY_THEME_STORAGE_KEY = "cloudresume_theme";
const VALID_THEMES = ["light", "dark", "aurora"];

function getSavedTheme() {
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  if (VALID_THEMES.includes(saved)) return saved;

  const legacySaved = localStorage.getItem(LEGACY_THEME_STORAGE_KEY);
  localStorage.removeItem(LEGACY_THEME_STORAGE_KEY);
  if (VALID_THEMES.includes(legacySaved)) {
    localStorage.setItem(THEME_STORAGE_KEY, legacySaved);
    return legacySaved;
  }
  return "dark";
}

function applyTheme(theme) {
  const nextTheme = VALID_THEMES.includes(theme) ? theme : "dark";
  document.documentElement.setAttribute("data-theme", nextTheme);
  localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
  localStorage.removeItem(LEGACY_THEME_STORAGE_KEY);

  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) {
    themeColor.setAttribute(
      "content",
      getComputedStyle(document.documentElement).getPropertyValue("--bg-color").trim()
    );
  }

  document.querySelectorAll(".theme-btn[data-theme-choice]").forEach((btn) => {
    const isActive = btn.getAttribute("data-theme-choice") === nextTheme;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
  });
}

function initThemeSwitcher() {
  applyTheme(getSavedTheme());
  document.querySelectorAll(".theme-btn[data-theme-choice]").forEach((btn) => {
    btn.addEventListener("click", () => {
      applyTheme(btn.getAttribute("data-theme-choice"));
    });
  });
}

document.addEventListener("DOMContentLoaded", initThemeSwitcher);
