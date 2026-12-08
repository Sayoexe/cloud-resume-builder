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

  if (endpoint.startsWith("/resumes/feedback")) {
    const currentUser = JSON.parse(localStorage.getItem("currentUser") || "null");
    if (currentUser && typeof currentUser.sessionToken === "string") {
      options.headers.Authorization = `Bearer ${currentUser.sessionToken}`;
    }
  }

  if (body) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, options);
  const data = await response.json();

  if (!response.ok) {
    const error = new Error(data.error || data.message || "Request failed");
    error.status = response.status;
    throw error;
  }
  return data;
}

function showToast(message, type = "success", duration = 4000) {
  let region = document.getElementById("app-toast-region");
  if (!region) {
    region = document.createElement("div");
    region.id = "app-toast-region";
    region.className = "toast-region";
    region.setAttribute("aria-live", "polite");
    region.setAttribute("aria-relevant", "additions");
    document.body.appendChild(region);
  }

  const toast = document.createElement("div");
  const variant = type === "error" ? "error" : "success";
  toast.className = `app-toast app-toast-${variant}`;
  toast.setAttribute("role", variant === "error" ? "alert" : "status");
  toast.textContent = String(message);
  region.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add("is-visible"));

  window.setTimeout(() => {
    toast.classList.remove("is-visible");
    window.setTimeout(() => toast.remove(), 220);
  }, duration);
}

/* =========================================================
   Theme System: Midnight Gold and Light modes
   ========================================================= */
const THEME_STORAGE_KEY = "cloudfolio_theme";
const LEGACY_THEME_STORAGE_KEY = "cloudresume_theme";
const VALID_THEMES = ["light", "dark"];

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
