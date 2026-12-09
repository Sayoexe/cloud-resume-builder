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

  const route = endpoint.split("?")[0];
  if (
    route === "/resumes"
    || route === "/resumes/update"
    || route === "/resumes/visibility"
    || route === "/resumes/delete"
    || route === "/resumes/my"
    || route.startsWith("/resumes/feedback")
    || route === "/account"
    || route.startsWith("/account/")
  ) {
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
   Theme System: Midnight Gold, Light, and Christmas modes
   ========================================================= */
const THEME_STORAGE_KEY = "cloudfolio_theme";
const LEGACY_THEME_STORAGE_KEY = "cloudresume_theme";
const VALID_THEMES = ["light", "dark", "christmas"];

let snowAnimationId = null;
let snowResizeHandler = null;

function stopChristmasSnow() {
  if (snowAnimationId !== null) {
    cancelAnimationFrame(snowAnimationId);
    snowAnimationId = null;
  }
  if (snowResizeHandler) {
    window.removeEventListener("resize", snowResizeHandler);
    snowResizeHandler = null;
  }
  const existing = document.getElementById("christmas-snow-canvas");
  if (existing) existing.remove();
}

function startChristmasSnow() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (document.getElementById("christmas-snow-canvas")) return;

  const canvas = document.createElement("canvas");
  canvas.id = "christmas-snow-canvas";
  canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  let width = 0;
  let height = 0;
  let flakes = [];

  function createFlake(randomY) {
    const isGold = Math.random() < 0.14;
    return {
      x: Math.random() * width,
      y: randomY ? Math.random() * height : -10,
      radius: 1 + Math.random() * 2.3,
      speedY: 0.18 + Math.random() * 0.42,
      drift: (Math.random() - 0.5) * 0.16,
      swayAmp: 0.14 + Math.random() * 0.24,
      swayPhase: Math.random() * Math.PI * 2,
      alpha: 0.28 + Math.random() * 0.58,
      color: isGold ? "230, 184, 76" : "250, 246, 238"
    };
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const targetCount = Math.min(110, Math.max(45, Math.floor((width * height) / 16000)));
    if (flakes.length < targetCount) {
      while (flakes.length < targetCount) flakes.push(createFlake(true));
    } else if (flakes.length > targetCount) {
      flakes.length = targetCount;
    }
  }

  resize();
  snowResizeHandler = resize;
  window.addEventListener("resize", snowResizeHandler);

  let frame = 0;
  function tick() {
    frame += 0.008;
    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      f.y += f.speedY;
      f.x += f.drift + Math.sin(frame + f.swayPhase) * f.swayAmp;

      if (f.y > height + 10) {
        flakes[i] = createFlake(false);
      } else if (f.x < -10) {
        f.x = width + 10;
      } else if (f.x > width + 10) {
        f.x = -10;
      }

      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${f.color}, ${f.alpha})`;
      ctx.fill();
    }

    snowAnimationId = requestAnimationFrame(tick);
  }

  snowAnimationId = requestAnimationFrame(tick);
}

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

  if (nextTheme === "christmas") {
    startChristmasSnow();
  } else {
    stopChristmasSnow();
  }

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
