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

const PUBLIC_RESUMES_CACHE_KEY = "cloudfolio_public_resumes_v1";
let publicResumesWarmupPromise = null;

function warmPublicResumesCache() {
  if (publicResumesWarmupPromise) return publicResumesWarmupPromise;
  try {
    if (sessionStorage.getItem(PUBLIC_RESUMES_CACHE_KEY)) return Promise.resolve();
  } catch {
    return Promise.resolve();
  }
  publicResumesWarmupPromise = apiRequest("/resumes/public", "GET")
    .then((data) => {
      const allItems = Array.isArray(data) ? data : (data.resumes || []);
      const publicItems = allItems
        .filter((r) => r && r.isPublic === true)
        .sort((a, b) => {
          const tsA = Date.parse((a && (a.createdAt || a.updatedAt)) || "") || 0;
          const tsB = Date.parse((b && (b.createdAt || b.updatedAt)) || "") || 0;
          return tsB - tsA;
        });
      try {
        sessionStorage.setItem(PUBLIC_RESUMES_CACHE_KEY, JSON.stringify(publicItems));
      } catch {}
    })
    .catch(() => {})
    .finally(() => {
      publicResumesWarmupPromise = null;
    });
  return publicResumesWarmupPromise;
}

function initInstantNavigation() {
  window.navigateSmoothly = (url) => {
    window.location.href = url;
  };

  if (window.location.protocol === "file:") return;

  if (
    typeof HTMLScriptElement !== "undefined"
    && typeof HTMLScriptElement.supports === "function"
    && HTMLScriptElement.supports("speculationrules")
    && !document.querySelector('script[type="speculationrules"][data-cloudfolio]')
  ) {
    const rulesScript = document.createElement("script");
    rulesScript.type = "speculationrules";
    rulesScript.dataset.cloudfolio = "true";
    rulesScript.textContent = JSON.stringify({
      prerender: [
        {
          where: {
            and: [
              { href_matches: "/*.html*" },
              { not: { selector_matches: "[data-no-prerender]" } }
            ]
          },
          eagerness: "moderate"
        },
        {
          urls: ["index.html", "explore.html", "support.html", "templates.html"],
          eagerness: "eager"
        }
      ],
      prefetch: [
        {
          where: { href_matches: "/*.html*" },
          eagerness: "moderate"
        }
      ]
    });
    document.head.appendChild(rulesScript);
  }

  const prefetched = new Set();
  function prefetchLink(anchor) {
    if (!anchor || anchor.hasAttribute("download")) return;
    const rawHref = anchor.getAttribute("href") || "";
    if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:") || rawHref.startsWith("javascript:")) {
      return;
    }
    let resolved;
    try {
      resolved = new URL(anchor.href, window.location.href);
    } catch {
      return;
    }
    if (resolved.origin !== window.location.origin) return;
    const cleanUrl = `${resolved.origin}${resolved.pathname}${resolved.search}`;
    if (resolved.pathname.endsWith("/explore.html") || resolved.pathname.endsWith("explore.html")) {
      warmPublicResumesCache();
    }
    if (prefetched.has(cleanUrl)) return;
    prefetched.add(cleanUrl);
    const link = document.createElement("link");
    link.rel = "prefetch";
    link.as = "document";
    link.href = cleanUrl;
    document.head.appendChild(link);
  }

  ["pointerenter", "focusin", "touchstart"].forEach((evt) => {
    document.addEventListener(evt, (event) => {
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (anchor) prefetchLink(anchor);
    }, { passive: true, capture: true });
  });

  const scheduleWarmup = window.requestIdleCallback || ((cb) => window.setTimeout(cb, 300));
  scheduleWarmup(() => {
    warmPublicResumesCache();
  });
}

function initCustomSelectDropdowns() {
  const selects = [...document.querySelectorAll("select:not([data-native-select]):not([multiple])")];
  if (!selects.length) return;

  function closeAllSelectMenus(except = null) {
    document.querySelectorAll(".ui-select.is-open").forEach((wrap) => {
      if (wrap === except) return;
      wrap.classList.remove("is-open");
      const btn = wrap.querySelector(".ui-select-trigger");
      const menu = wrap.querySelector(".ui-select-menu");
      if (btn) btn.setAttribute("aria-expanded", "false");
      if (menu) {
        menu.hidden = true;
        menu.classList.remove("is-dropup");
      }
    });
  }

  selects.forEach((select) => {
    if (select.dataset.uiSelect === "true") return;
    select.dataset.uiSelect = "true";

    const wrap = document.createElement("div");
    const isCompact = select.classList.contains("compact-input") || Boolean(select.closest(".community-toolbar"));
    wrap.className = `ui-select${isCompact ? " is-compact" : ""}`;
    if (select.style.minWidth) wrap.style.minWidth = select.style.minWidth;

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "ui-select-trigger";
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    const accessibleLabel = select.getAttribute("aria-label")
      || (select.id && document.querySelector(`label[for="${CSS.escape(select.id)}"]`)?.textContent?.trim())
      || "Options";
    trigger.setAttribute("aria-label", accessibleLabel);

    const valueSpan = document.createElement("span");
    valueSpan.className = "ui-select-value";
    const chevron = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    chevron.setAttribute("class", "ui-select-chevron");
    chevron.setAttribute("viewBox", "0 0 24 24");
    chevron.setAttribute("fill", "none");
    chevron.setAttribute("stroke", "currentColor");
    chevron.setAttribute("stroke-width", "2");
    chevron.setAttribute("stroke-linecap", "round");
    chevron.setAttribute("stroke-linejoin", "round");
    chevron.setAttribute("aria-hidden", "true");
    chevron.innerHTML = '<path d="m6 9 6 6 6-6"/>';
    trigger.append(valueSpan, chevron);

    const menu = document.createElement("div");
    menu.className = "ui-select-menu ui-dropdown-content";
    menu.setAttribute("role", "listbox");
    menu.setAttribute("aria-label", accessibleLabel);
    menu.hidden = true;

    select.parentNode.insertBefore(wrap, select);
    select.classList.add("ui-select-native");
    select.tabIndex = -1;
    select.setAttribute("aria-hidden", "true");
    wrap.append(select, trigger, menu);

    function renderOptions() {
      const selectedOption = select.options[select.selectedIndex] || select.options[0];
      valueSpan.textContent = selectedOption ? selectedOption.textContent : "";
      trigger.disabled = Boolean(select.disabled);

      const group = document.createElement("div");
      group.className = "ui-dropdown-group";
      const labelEl = document.createElement("div");
      labelEl.className = "ui-dropdown-label";
      labelEl.textContent = accessibleLabel;
      group.appendChild(labelEl);

      [...select.options].forEach((opt, idx) => {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "ui-dropdown-item";
        item.setAttribute("role", "option");
        item.dataset.optionIndex = String(idx);
        const isSelected = idx === select.selectedIndex;
        item.setAttribute("aria-selected", String(isSelected));
        if (opt.disabled) item.disabled = true;

        const shortcut = idx < 9 ? `<span class="ui-dropdown-shortcut" aria-hidden="true">${idx + 1}</span>` : "";
        item.innerHTML = `
          <svg class="ui-select-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M20 6 9 17l-5-5"/>
          </svg>
          <span>${opt.textContent}</span>
          ${shortcut}
        `;
        item.addEventListener("click", () => {
          if (opt.disabled) return;
          const changed = select.selectedIndex !== idx;
          select.selectedIndex = idx;
          renderOptions();
          closeAllSelectMenus();
          trigger.focus();
          if (changed) {
            select.dispatchEvent(new Event("input", { bubbles: true }));
            select.dispatchEvent(new Event("change", { bubbles: true }));
          }
        });
        group.appendChild(item);
      });

      menu.replaceChildren(group);
    }

    function openMenu() {
      if (trigger.disabled) return;
      renderOptions();
      closeAllSelectMenus(wrap);
      const rect = trigger.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      menu.classList.toggle("is-dropup", spaceBelow < 220 && rect.top > 220);
      menu.hidden = false;
      wrap.classList.add("is-open");
      trigger.setAttribute("aria-expanded", "true");
    }

    trigger.addEventListener("click", () => {
      if (wrap.classList.contains("is-open")) {
        closeAllSelectMenus();
      } else {
        openMenu();
      }
    });

    trigger.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (!wrap.classList.contains("is-open")) openMenu();
        const first = menu.querySelector('.ui-dropdown-item:not(:disabled)');
        first?.focus();
      }
    });

    menu.addEventListener("keydown", (event) => {
      const items = [...menu.querySelectorAll(".ui-dropdown-item:not(:disabled)")];
      if (!items.length) return;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const idx = items.indexOf(document.activeElement);
        const dir = event.key === "ArrowDown" ? 1 : -1;
        items[(idx + dir + items.length) % items.length]?.focus();
        return;
      }
      if (/^[1-9]$/.test(event.key)) {
        const target = items[Number(event.key) - 1];
        if (target) {
          event.preventDefault();
          target.click();
        }
      }
    });

    const valueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
    if (valueDesc && valueDesc.configurable) {
      Object.defineProperty(select, "value", {
        get() { return valueDesc.get.call(this); },
        set(val) {
          valueDesc.set.call(this, val);
          renderOptions();
        }
      });
    }

    select.addEventListener("change", renderOptions);
    select.form?.addEventListener("reset", () => window.setTimeout(renderOptions, 0));

    const observer = new MutationObserver(renderOptions);
    observer.observe(select, { attributes: true, attributeFilter: ["disabled"], childList: true });

    renderOptions();
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".ui-select")) {
      closeAllSelectMenus();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && document.querySelector(".ui-select.is-open")) {
      const openBtn = document.querySelector(".ui-select.is-open .ui-select-trigger");
      closeAllSelectMenus();
      openBtn?.focus();
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initThemeSwitcher();
  initInstantNavigation();
  initCustomSelectDropdowns();
});
