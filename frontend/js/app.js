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
  if (window.location.protocol === "file:") {
    window.navigateSmoothly = (url) => {
      window.location.href = url;
    };
    return;
  }

  const htmlCache = new Map();
  const scriptCache = new Map();
  const loadedOnceLibs = new Set();
  const loadedStyles = new Set();
  let navCounter = 0;

  document.querySelectorAll('head link[rel="stylesheet"][href]').forEach((link) => {
    try {
      const u = new URL(link.href, window.location.href);
      loadedStyles.add(`${u.pathname}${u.search}`);
    } catch {}
  });
  document.querySelectorAll('script[src]').forEach((sc) => {
    try {
      const u = new URL(sc.src, window.location.href);
      if (u.pathname.endsWith("/public-resumes.js") || u.pathname.endsWith("/home-motion.js")) {
        loadedOnceLibs.add(`${u.pathname}${u.search}`);
      }
    } catch {}
  });

  function isShellNode(node) {
    if (!(node instanceof Element)) return false;
    const id = node.id;
    if (
      id === "site-nav-root"
      || id === "site-copyright"
      || id === "christmas-snow-canvas"
      || id === "app-toast-region"
    ) {
      return true;
    }
    return node.tagName === "SCRIPT";
  }

  function isShellScriptUrl(pathname) {
    return pathname.endsWith("/app.js") || pathname.endsWith("/navbar.js");
  }

  function preloadHtml(url) {
    let resolved;
    try {
      resolved = new URL(url, window.location.href);
    } catch {
      return Promise.reject(new Error("Invalid URL"));
    }
    const cleanUrl = `${resolved.origin}${resolved.pathname}${resolved.search}`;
    if (resolved.pathname.endsWith("/explore.html") || resolved.pathname.endsWith("explore.html")) {
      warmPublicResumesCache();
    }
    if (htmlCache.has(cleanUrl)) return htmlCache.get(cleanUrl);
    const promise = fetch(cleanUrl, { credentials: "same-origin", cache: "no-cache" })
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load ${cleanUrl}`);
        return res.text();
      })
      .catch((err) => {
        htmlCache.delete(cleanUrl);
        throw err;
      });
    htmlCache.set(cleanUrl, promise);
    return promise;
  }

  function ensureStylesLoaded(nextDoc, baseUrl) {
    const stylePromises = [];
    nextDoc.querySelectorAll('head link[rel="stylesheet"][href]').forEach((link) => {
      const rawHref = link.getAttribute("href");
      if (!rawHref) return;
      let resolved;
      try {
        resolved = new URL(rawHref, baseUrl);
      } catch {
        return;
      }
      const key = `${resolved.pathname}${resolved.search}`;
      if (loadedStyles.has(key)) {
        if (link.id && !document.getElementById(link.id)) {
          const existing = [...document.head.querySelectorAll('link[rel="stylesheet"]')].find((el) => {
            try {
              const u = new URL(el.href, window.location.href);
              return `${u.pathname}${u.search}` === key;
            } catch {
              return false;
            }
          });
          if (existing) existing.id = link.id;
        }
        return;
      }
      loadedStyles.add(key);

      const newLink = document.createElement("link");
      newLink.rel = "stylesheet";
      if (link.id) newLink.id = link.id;
      newLink.href = resolved.href;
      stylePromises.push(new Promise((resolve) => {
        newLink.addEventListener("load", resolve, { once: true });
        newLink.addEventListener("error", resolve, { once: true });
        window.setTimeout(resolve, 1200);
      }));
      document.head.appendChild(newLink);
    });
    return Promise.all(stylePromises);
  }

  async function runPageScripts(nextDoc, baseUrl) {
    const scripts = [...nextDoc.querySelectorAll("body script")];
    for (const oldScript of scripts) {
      const src = oldScript.getAttribute("src");
      if (src) {
        let resolved;
        try {
          resolved = new URL(src, baseUrl);
        } catch {
          continue;
        }
        if (isShellScriptUrl(resolved.pathname)) continue;
        const key = `${resolved.pathname}${resolved.search}`;

        if (resolved.pathname.endsWith("/home-motion.js")) {
          if (loadedOnceLibs.has(key)) {
            if (typeof window.initHomeMotion === "function") window.initHomeMotion();
            continue;
          }
          loadedOnceLibs.add(key);
          await new Promise((resolve) => {
            const s = document.createElement("script");
            s.type = "module";
            s.src = resolved.href;
            s.onload = resolve;
            s.onerror = resolve;
            document.body.appendChild(s);
          });
          continue;
        }

        if (resolved.pathname.endsWith("/public-resumes.js")) {
          if (loadedOnceLibs.has(key)) continue;
          loadedOnceLibs.add(key);
          await new Promise((resolve) => {
            const s = document.createElement("script");
            s.src = resolved.href;
            s.onload = resolve;
            s.onerror = resolve;
            document.body.appendChild(s);
          });
          continue;
        }

        if (!scriptCache.has(resolved.href)) {
          scriptCache.set(
            resolved.href,
            fetch(resolved.href, { credentials: "same-origin" }).then((r) => r.text())
          );
        }
        try {
          const code = await scriptCache.get(resolved.href);
          (0, eval)(`${code}\n//# sourceURL=${resolved.href}`);
        } catch (err) {
          console.error(`Failed to run ${resolved.href}:`, err);
        }
      } else {
        const inlineCode = oldScript.textContent || "";
        if (!inlineCode.trim()) continue;
        try {
          (0, eval)(inlineCode);
        } catch (err) {
          console.error("Failed to run inline page script:", err);
        }
      }
    }
  }

  async function navigateInAppShell(targetUrl, { pushState = true } = {}) {
    const thisNav = ++navCounter;
    let resolved;
    try {
      resolved = new URL(targetUrl, window.location.href);
    } catch {
      window.location.href = targetUrl;
      return;
    }

    try {
      const html = await preloadHtml(resolved.href);
      if (thisNav !== navCounter) return;

      const nextDoc = new DOMParser().parseFromString(html, "text/html");
      const requiresAuth = nextDoc.body && nextDoc.body.dataset.authRequired === "true";
      if (requiresAuth) {
        let user = null;
        try {
          user = JSON.parse(localStorage.getItem("currentUser") || "null");
        } catch {}
        if (!user || !user.email) {
          const redirectTarget = (nextDoc.body && nextDoc.body.dataset.authRedirect) || "auth.html";
          navigateInAppShell(redirectTarget, { pushState: true });
          return;
        }
      }

      await ensureStylesLoaded(nextDoc, resolved.href);
      if (thisNav !== navCounter) return;

      document.title = nextDoc.title || document.title;
      Object.keys(document.body.dataset).forEach((k) => delete document.body.dataset[k]);
      if (nextDoc.body) {
        Object.entries(nextDoc.body.dataset).forEach(([k, v]) => {
          document.body.dataset[k] = v;
        });
      }

      // Preserve shell nodes (#site-nav-root, #site-copyright, snow canvas, toast region) completely untouched
      [...document.body.childNodes].forEach((node) => {
        if (!isShellNode(node)) {
          node.remove();
        }
      });

      const insertBeforeTarget = document.getElementById("app-toast-region") || null;
      const fragment = document.createDocumentFragment();
      if (nextDoc.body) {
        [...nextDoc.body.childNodes].forEach((node) => {
          if (!isShellNode(node)) {
            fragment.appendChild(document.importNode(node, true));
          }
        });
      }
      document.body.insertBefore(fragment, insertBeforeTarget);

      if (pushState) {
        window.history.pushState({ appShellUrl: resolved.href }, "", resolved.href);
        if (!Array.isArray(window.__appHistoryStack)) {
          window.__appHistoryStack = [window.location.href];
        } else if (window.__appHistoryStack[window.__appHistoryStack.length - 1] !== resolved.href) {
          window.__appHistoryStack.push(resolved.href);
        }
      }

      if (typeof window.syncNavbarForUrl === "function") {
        window.syncNavbarForUrl(resolved.href);
      }

      initCustomSelectDropdowns();

      if (resolved.hash) {
        const hashTarget = document.getElementById(resolved.hash.slice(1));
        if (hashTarget) {
          hashTarget.scrollIntoView({ behavior: "instant" });
        } else {
          window.scrollTo({ top: 0, behavior: "instant" });
        }
      } else {
        window.scrollTo({ top: 0, behavior: "instant" });
      }

      await runPageScripts(nextDoc, resolved.href);
    } catch (err) {
      console.warn("App-shell navigation fallback:", err);
      window.location.href = resolved.href;
    }
  }

  window.navigateSmoothly = (url) => {
    navigateInAppShell(url, { pushState: true });
  };

  window.history.replaceState({ appShellUrl: window.location.href }, "", window.location.href);
  window.__appHistoryStack = [window.location.href];

  window.addEventListener("popstate", () => {
    navigateInAppShell(window.location.href, { pushState: false });
  });

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (!anchor) return;
    if (anchor.hasAttribute("download") || anchor.hasAttribute("data-no-pjax")) return;
    const target = (anchor.getAttribute("target") || "").toLowerCase();
    if (target && target !== "_self") return;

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
    if (
      resolved.pathname === window.location.pathname
      && resolved.search === window.location.search
      && resolved.hash
    ) {
      return;
    }

    event.preventDefault();
    navigateInAppShell(resolved.href, { pushState: true });
  });

  ["pointerenter", "focusin", "touchstart"].forEach((evt) => {
    document.addEventListener(evt, (event) => {
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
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
      preloadHtml(resolved.href).catch(() => {});
    }, { passive: true, capture: true });
  });

  const scheduleWarmup = window.requestIdleCallback || ((cb) => window.setTimeout(cb, 250));
  scheduleWarmup(() => {
    warmPublicResumesCache();
    ["index.html", "explore.html", "support.html", "templates.html"].forEach((page) => {
      preloadHtml(page).catch(() => {});
    });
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

  if (!document.__uiSelectGlobalListeners) {
    document.__uiSelectGlobalListeners = true;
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
}

document.addEventListener("DOMContentLoaded", () => {
  initThemeSwitcher();
  initInstantNavigation();
  initCustomSelectDropdowns();
});
