(() => {
  const root = document.getElementById("site-nav-root");
  if (!root) return;

  const currentPage = window.location.pathname.split("/").pop().toLowerCase();
  const isHomePage = currentPage === "" || currentPage === "index.html";
  const isAuthPage = ["auth.html", "login.html", "register.html"].includes(currentPage);
  const requiresAuth = document.body.dataset.authRequired === "true";
  const authRedirect = document.body.dataset.authRedirect || "auth.html";

  function getCurrentUser() {
    try {
      const user = JSON.parse(localStorage.getItem("currentUser") || "null");
      return user && typeof user.email === "string" && user.email ? user : null;
    } catch (error) {
      console.error("Could not read the current session:", error);
      return null;
    }
  }

  function hasCurrentUser() {
    return Boolean(getCurrentUser());
  }

  const AUTH_PAGES = new Set(["auth.html", "login.html", "register.html"]);

  function isAuthUrl(urlStr) {
    try {
      const page = new URL(urlStr, window.location.href).pathname.split("/").pop().toLowerCase();
      return AUTH_PAGES.has(page);
    } catch {
      return false;
    }
  }

  function enforcePageAccess() {
    if (requiresAuth && !hasCurrentUser()) {
      window.location.replace(authRedirect);
      return;
    }
    if (isAuthPage && hasCurrentUser()) {
      window.location.replace("dashboard.html");
    }
  }

  window.addEventListener("pageshow", enforcePageAccess);
  window.addEventListener("storage", (event) => {
    if (event.key !== "currentUser") return;
    if (requiresAuth && !hasCurrentUser()) {
      window.location.replace(authRedirect);
      return;
    }
    window.location.reload();
  });

  enforcePageAccess();
  if (requiresAuth && !hasCurrentUser()) return;

  const isAuthenticated = !isAuthPage && hasCurrentUser();
  const icons = {
    dashboard: '<path d="M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z"/>',
    resumes: '<path d="M8 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3"/><path d="M9 15h3l8-8a2.1 2.1 0 0 0-3-3l-8 8zM16 5l3 3"/>',
    feedback: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/>',
    support: '<path d="M4 13v-2a8 8 0 0 1 16 0v2"/><path d="M4 13h3v6H6a2 2 0 0 1-2-2v-4Zm16 0h-3v6h1a2 2 0 0 0 2-2v-4ZM9 20h4"/>',
    account: '<circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/>',
    home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1z"/>',
    community: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    login: '<path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>',
    register: '<circle cx="9" cy="8" r="4"/><path d="M3 21v-2a6 6 0 0 1 12 0v2M19 8v6M22 11h-6"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>'
  };

  function icon(name) {
    return `<svg class="nav-item-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${icons[name]}</svg>`;
  }

  const PAGE_LABELS = {
    "": "Home",
    "index.html": "Home",
    "dashboard.html": "My Resumes",
    "explore.html": "Community",
    "my-account.html": "My Account",
    "support.html": "Support",
    "feedback.html": "Feedback",
    "templates.html": "Templates",
    "builder.html": "Resume Builder",
    "login.html": "Log in",
    "register.html": "Create account",
    "auth.html": "Account"
  };

  function getPageName(urlOrPath) {
    const clean = String(urlOrPath || "").split(/[?#]/)[0].split("/").pop().toLowerCase();
    return clean;
  }

  function getPageLabel(page) {
    return PAGE_LABELS[page] || "CloudFolio";
  }

  function menuLink(label, href, iconName, shortcut = "") {
    const linkPage = getPageName(href);
    const isActive = linkPage === currentPage || (currentPage === "" && linkPage === "index.html");
    const shortcutHtml = shortcut ? `<span class="ui-dropdown-shortcut" aria-hidden="true">${shortcut}</span>` : "";
    return `<a class="ui-dropdown-item nav-menu-link${isActive ? " is-active" : ""}" role="menuitem" href="${href}"${isActive ? ' aria-current="page"' : ""}>${icon(iconName)}<span>${label}</span>${shortcutHtml}</a>`;
  }

  function menuGroup(label, items) {
    return `
      <div class="ui-dropdown-group" role="group" aria-label="${label}">
        <div class="ui-dropdown-label">${label}</div>
        ${items.join("")}
      </div>
    `;
  }

  const menuSeparator = '<div class="ui-dropdown-separator" role="separator"></div>';

  const menuContent = isAuthenticated
    ? [
        menuGroup("Workspace", [
          menuLink("Home", "index.html", "home", "Alt+H"),
          menuLink("My Resumes", "dashboard.html#my-list", "resumes", "Alt+R"),
          menuLink("Community", "explore.html", "community", "Alt+C")
        ]),
        menuSeparator,
        menuGroup("My Account", [
          menuLink("My Account", "my-account.html", "account", "Alt+A"),
          menuLink("Support", "support.html", "support", "Alt+S"),
          menuLink("Feedback", "feedback.html", "feedback", "Alt+F")
        ]),
        menuSeparator,
        `<button class="ui-dropdown-item nav-menu-link is-danger nav-logout" role="menuitem" type="button" data-nav-logout>${icon("logout")}<span>Log out</span><span class="ui-dropdown-shortcut" aria-hidden="true">Alt+Q</span></button>`
      ].join("")
    : [
        menuGroup("Explore", [
          menuLink("Home", "index.html", "home", "Alt+H"),
          menuLink("Community", "explore.html", "community", "Alt+C"),
          menuLink("Support", "support.html", "support", "Alt+S")
        ]),
        menuSeparator,
        menuGroup("Account", [
          menuLink("Log in", "login.html", "login", "Alt+L"),
          menuLink("Create account", "register.html", "register", "Alt+N")
        ])
      ].join("");

  root.innerHTML = `
    <nav class="site-nav" aria-label="Primary navigation">
      <div class="nav-brand-group">
  <button class="nav-back-button" type="button"
          id="nav-back-button"
          aria-label="Go back"
          title="Go back"
          ${isHomePage ? "hidden" : ""}>
    <svg viewBox="0 0 24 24" fill="none"
         stroke="currentColor"
         stroke-width="2"
         stroke-linecap="round"
         stroke-linejoin="round"
         aria-hidden="true">
      <path d="M19 12H5M12 19l-7-7 7-7"/>
    </svg>
  </button>

  <a class="nav-brand" href="index.html" aria-label="CloudFolio home">
    <svg class="brand-logo" viewBox="0 0 160 40" aria-hidden="true">
      <g transform="translate(2 0)" fill="none" stroke="var(--primary-color)" stroke-linecap="round" stroke-linejoin="round" stroke-width="2">
        <path d="M8.2 18.1a5.2 5.2 0 0 1 5.2-5.2h.5a6.8 6.8 0 0 1 12.9-1.6 4.9 4.9 0 0 1 2.4 9.5H13.4a5.2 5.2 0 0 1-5.2-2.7Z"/>
        <path d="M14.5 20.5h9.7l5 5v10H14.5z" fill="var(--card-bg)"/>
        <path d="M24.2 20.5v5h5M18 29h7M18 32h5" stroke="var(--amber-color)"/>
      </g>
      <text x="49" y="26" fill="var(--text-main)" font-family="'Fraunces', Segoe UI, sans-serif" font-size="19" font-weight="800" letter-spacing="-0.5">CloudFolio</text>
    </svg>
  </a>
</div>
      <div class="nav-actions">
        <div class="theme-switcher" role="group" aria-label="Color theme">
          <button type="button" class="theme-btn" data-theme-choice="light" title="Light mode" aria-label="Light theme">☀<span class="theme-label">Light</span></button>
          <button type="button" class="theme-btn" data-theme-choice="dark" title="Dark mode" aria-label="Dark theme">☾<span class="theme-label">Dark</span></button>
          <button type="button" class="theme-btn" data-theme-choice="christmas" title="Christmas mode" aria-label="Christmas theme">❄<span class="theme-label">Xmas</span></button>
        </div>
        ${isAuthenticated ? '<a href="templates.html" class="btn btn-sm nav-new-resume" aria-label="Create a new resume"><span aria-hidden="true">+</span><span class="nav-new-resume-label">New resume</span></a>' : ""}
        <button class="nav-menu-toggle" type="button" aria-label="Open navigation menu" aria-expanded="false" aria-controls="site-nav-menu">
          <svg class="nav-menu-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false">
            <path d="M4 6h16M4 12h16M4 18h16"/>
          </svg>
        </button>
      </div>
      <div class="nav-dropdown ui-dropdown-content" id="site-nav-menu" role="menu" aria-label="Navigation menu" aria-hidden="true" inert>
        ${menuContent}
      </div>
    </nav>
    <dialog class="logout-dialog" aria-labelledby="logout-dialog-title" aria-describedby="logout-dialog-description">
      <form class="logout-dialog-card" method="dialog">
        <span class="eyebrow">CloudFolio account</span>
        <h2 id="logout-dialog-title">Log out?</h2>
        <p id="logout-dialog-description">You’ll need to log in again to access your resumes.</p>
        <div class="logout-dialog-actions">
          <button class="btn btn-outline" type="submit" value="cancel">Stay signed in</button>
          <button class="btn logout-confirm" type="submit" value="confirm">Log out</button>
        </div>
      </form>
    </dialog>
  `;

  const activeTheme = document.documentElement.getAttribute("data-theme") || "dark";
  root.querySelectorAll(".theme-btn[data-theme-choice]").forEach((btn) => {
    const isActive = btn.getAttribute("data-theme-choice") === activeTheme;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
  });

  const backButton = root.querySelector("#nav-back-button");

if (backButton) {
  backButton.addEventListener("click", () => {
    const loggedIn = hasCurrentUser();
    const stack = Array.isArray(window.__appHistoryStack) ? window.__appHistoryStack : [];
    for (let i = stack.length - 2; i >= 0; i -= 1) {
      const candidate = stack[i];
      if (loggedIn && isAuthUrl(candidate)) continue;
      stack.length = i + 1;
      if (typeof window.navigateSmoothly === "function") {
        window.navigateSmoothly(candidate);
      } else {
        window.location.href = candidate;
      }
      return;
    }

    const previousPage = document.referrer;
    if (previousPage) {
      try {
        const parsed = new URL(previousPage);
        if (parsed.origin === window.location.origin && !(loggedIn && isAuthUrl(previousPage))) {
          window.history.back();
          return;
        }
      } catch (error) {
        console.warn("Could not read previous page:", error);
      }
    }

    const fallbackUrl = loggedIn ? "dashboard.html" : "index.html";
    if (typeof window.navigateSmoothly === "function") {
      window.navigateSmoothly(fallbackUrl);
    } else {
      window.location.href = fallbackUrl;
    }
  });
}
const menuToggle = root.querySelector(".nav-menu-toggle");
  const menu = root.querySelector(".nav-dropdown");
  const logoutDialog = root.querySelector(".logout-dialog");

  function setMenuOpen(open, focusFirstItem) {
    menu.classList.toggle("is-open", open);
    menu.setAttribute("aria-hidden", String(!open));
    menu.inert = !open;
    menuToggle.setAttribute("aria-expanded", String(open));
    menuToggle.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
    if (open && focusFirstItem) {
      menu.querySelector(".nav-menu-link")?.focus();
    }
  }

  menuToggle.addEventListener("click", () => {
    setMenuOpen(menuToggle.getAttribute("aria-expanded") !== "true", false);
  });

  menuToggle.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setMenuOpen(true, true);
    }
  });

  menu.addEventListener("click", (event) => {
    const logoutButton = event.target.closest("[data-nav-logout]");
    if (logoutButton) {
      setMenuOpen(false, false);
      logoutDialog.showModal();
      return;
    }
    if (event.target.closest("a")) setMenuOpen(false, false);
  });

  menu.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const items = [...menu.querySelectorAll(".nav-menu-link")];
    const currentIndex = items.indexOf(document.activeElement);
    const direction = event.key === "ArrowDown" ? 1 : -1;
    const nextIndex = (currentIndex + direction + items.length) % items.length;
    event.preventDefault();
    items[nextIndex]?.focus();
  });

  document.addEventListener("click", (event) => {
    if (!menu.contains(event.target) && !menuToggle.contains(event.target)) {
      setMenuOpen(false, false);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menuToggle.getAttribute("aria-expanded") === "true") {
      setMenuOpen(false, false);
      menuToggle.focus();
      return;
    }

    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (document.querySelector("dialog[open]")) return;

    const key = event.key.toLowerCase();
    const shortcutMap = isAuthenticated
      ? {
          h: "index.html",
          r: "dashboard.html#my-list",
          c: "explore.html",
          a: "my-account.html",
          s: "support.html",
          f: "feedback.html"
        }
      : {
          h: "index.html",
          c: "explore.html",
          s: "support.html",
          l: "login.html",
          n: "register.html"
        };

    if (isAuthenticated && key === "q") {
      event.preventDefault();
      setMenuOpen(false, false);
      logoutDialog.showModal();
      return;
    }

    if (shortcutMap[key]) {
      event.preventDefault();
      setMenuOpen(false, false);
      if (typeof window.navigateSmoothly === "function") {
        window.navigateSmoothly(shortcutMap[key]);
      } else {
        window.location.href = shortcutMap[key];
      }
    }
  });

  function ensureCopyrightForPage(hideOnHome) {
    let copyrightEl = document.getElementById("site-copyright");
    if (!copyrightEl) {
      copyrightEl = document.createElement("div");
      copyrightEl.id = "site-copyright";
      copyrightEl.className = "site-copyright no-print";
      copyrightEl.setAttribute("aria-label", "Copyright Cloudfolio");
      copyrightEl.textContent = "© Cloudfolio";
      document.body.appendChild(copyrightEl);
    }
    copyrightEl.hidden = Boolean(hideOnHome);
  }

  window.syncNavbarForUrl = (nextUrl) => {
    try {
      const parsed = new URL(nextUrl, window.location.href);
      const nextPage = parsed.pathname.split("/").pop().toLowerCase();
      const nextIsHome = nextPage === "" || nextPage === "index.html";
      if (backButton) backButton.hidden = nextIsHome;
      ensureCopyrightForPage(nextIsHome);

      menu.querySelectorAll("a.nav-menu-link").forEach((link) => {
        const linkPage = getPageName(link.getAttribute("href"));
        const active = linkPage === nextPage || (nextPage === "" && linkPage === "index.html");
        link.classList.toggle("is-active", active);
        if (active) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      });

      setMenuOpen(false, false);
    } catch {}
  };

  logoutDialog.addEventListener("close", () => {
    menuToggle.focus();
    if (logoutDialog.returnValue !== "confirm") return;
    localStorage.removeItem("currentUser");
    localStorage.removeItem("all_resumes");
    window.location.replace("login.html");
  });

  logoutDialog.addEventListener("click", (event) => {
    if (event.target === logoutDialog) logoutDialog.close("cancel");
  });

  ensureCopyrightForPage(isHomePage);

})();
