(() => {
  const root = "/roxjaya/";
  const html = document.documentElement;
  const enabled = html.dataset.coachPreview === "true";
  // The Desk is password-locked (server/desk-lock.js): the server refuses
  // Desk pages without the HttpOnly session and sets this readable hint
  // cookie beside it so the toolbar only shows for a signed-in coach.
  const signedIn = /(?:^|;\s*)desk_roxjaya_on=1(?:;|$)/.test(document.cookie);
  const params = new URLSearchParams(location.search);
  const asked = params.get("audience");
  const remember = (key, value) => {
    try {
      if (value) sessionStorage.setItem(key, "1");
      else sessionStorage.removeItem(key);
    } catch {
      return;
    }
  };
  const recalled = (key) => {
    try {
      return sessionStorage.getItem(key) === "1";
    } catch {
      return false;
    }
  };
  if (!signedIn) {
    remember("roxjaya-coach", false);
    remember("roxjaya-preview", false);
  } else if (asked === "coach") {
    remember("roxjaya-coach", true);
    remember("roxjaya-preview", false);
  } else if (asked === "public") remember("roxjaya-preview", true);
  // Logged-out visitors (no coach session in this tab) always get the
  // public site: no Desk, no preview banner, no rewritten links.
  const audience =
    enabled &&
    signedIn &&
    asked !== "public" &&
    (asked === "coach" ||
      (recalled("roxjaya-coach") && !recalled("roxjaya-preview")))
      ? "coach"
      : "public";
  const previewing =
    enabled && audience === "public" && recalled("roxjaya-preview");
  html.dataset.previewAudience = audience;
  // Coach landing = the public homepage with The Desk toolbar above it —
  // the pitch needs the shopfront first, tools one click away. Today is
  // reachable from the toolbar, not forced as the landing view.
  if (audience === "public" && html.dataset.coachPage === "true") {
    location.replace(`${root}?audience=public`);
    return;
  }
  if (
    audience === "public" &&
    /\/planner(?:\.html|\/)$/.test(location.pathname) &&
    params.get("view") === "coach"
  ) {
    const url = new URL(location.href);
    url.searchParams.set("view", "client");
    location.replace(url.href);
    return;
  }
  const publicLink = (anchor) => {
    if (!previewing || !anchor || anchor.hasAttribute("data-coach-link"))
      return;
    const raw = anchor.getAttribute("href");
    if (!raw || raw.startsWith("#")) return;
    try {
      const url = new URL(raw, location.href);
      if (url.origin !== location.origin || !url.pathname.startsWith(root))
        return;
      url.searchParams.set("audience", "public");
      if (/\/planner(?:\.html|\/)$/.test(url.pathname))
        url.searchParams.set("view", "client");
      anchor.href = url.href;
    } catch {
      return;
    }
  };
  const addSignIn = () => {
    const head = document.querySelector("header.masthead");
    if (!head || head.querySelector(".desk-signin")) return;
    const open = document.createElement("button");
    open.type = "button";
    open.className = "desk-signin";
    open.textContent = "Coach";
    open.setAttribute("aria-haspopup", "dialog");
    const dialog = document.createElement("dialog");
    dialog.className = "desk-signin-dialog";
    dialog.setAttribute("aria-labelledby", "desk-signin-title");
    dialog.innerHTML = `
      <form class="desk-signin-form">
        <h2 id="desk-signin-title">The Desk</h2>
        <p>Coach sign-in</p>
        <label for="desk-signin-password">Password</label>
        <input id="desk-signin-password" name="password" type="password"
          autocomplete="current-password" required />
        <p class="desk-signin-msg" role="alert"></p>
        <div class="desk-signin-actions">
          <button type="button" class="desk-signin-cancel">Cancel</button>
          <button type="submit" class="desk-signin-go">Open the Desk</button>
        </div>
      </form>`;
    const form = dialog.querySelector("form");
    const msg = dialog.querySelector(".desk-signin-msg");
    const go = dialog.querySelector(".desk-signin-go");
    open.addEventListener("click", () => {
      msg.textContent = "";
      dialog.showModal();
      dialog.querySelector("input").focus();
    });
    dialog
      .querySelector(".desk-signin-cancel")
      .addEventListener("click", () => dialog.close());
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      go.disabled = true;
      msg.textContent = "";
      try {
        const res = await fetch(`${root}desk/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            password: new FormData(form).get("password"),
          }),
        });
        if (res.ok) {
          location.href = `${root}?audience=coach`;
          return;
        }
        const data = await res.json().catch(() => ({}));
        msg.textContent = data.error || "That password didn't work.";
      } catch {
        msg.textContent = "Couldn't reach the server — try again.";
      }
      go.disabled = false;
      form.reset();
      dialog.querySelector("input").focus();
    });
    head.append(open);
    document.body.append(dialog);
  };
  const ready = () => {
    const home =
      location.pathname === root || location.pathname === `${root}index.html`;
    if (enabled && !signedIn && home) addSignIn();
    const head = document.querySelector("header.masthead");
    if (
      enabled &&
      signedIn &&
      home &&
      audience === "public" &&
      !previewing &&
      head
    ) {
      const desk = document.createElement("a");
      desk.className = "desk-signin";
      desk.href = `${root}?audience=coach`;
      desk.textContent = "Desk";
      head.append(desk);
    }
    // Coach-homepage links stay on /?audience=coach — that IS the coach
    // landing now (homepage + toolbar). Nothing rewrites to today.html.
    if (previewing && !document.querySelector("[data-public-preview]")) {
      const banner = document.createElement("aside"),
        text = document.createElement("span"),
        back = document.createElement("a");
      banner.className = "public-preview-banner";
      banner.dataset.publicPreview = "true";
      banner.setAttribute("aria-label", "Public-site preview controls");
      text.textContent =
        "Public-site preview · This is the athlete-facing experience.";
      back.textContent = "Back to coach view";
      back.href = `${root}?audience=coach`;
      back.setAttribute("data-coach-link", "");
      banner.append(text, back);
      document.body.prepend(banner);
    }
    document.querySelectorAll("[data-coach-view]").forEach((bar) => {
      const button = bar.querySelector(".coach-view-toggle");
      if (!button) return;
      const actions = bar.querySelector(".coach-view-actions");
      const leadsLink = actions?.querySelector('a[href*="leads.html"]');
      if (
        actions &&
        leadsLink &&
        !actions.querySelector('a[href*="clients.html"]')
      ) {
        const clientsLink = document.createElement("a");
        clientsLink.href = `${root}clients.html?audience=coach`;
        clientsLink.dataset.coachLink = "";
        clientsLink.textContent = "Clients";
        leadsLink.after(clientsLink);
      }
      if (actions && !actions.querySelector('a[href*="tour.html"]')) {
        const tourLink = document.createElement("a");
        tourLink.href = `${root}tour.html?audience=coach`;
        tourLink.dataset.coachLink = "";
        tourLink.textContent = "Tour";
        actions.append(tourLink);
      }
      if (actions && !actions.querySelector('a[href*="today.html"]')) {
        const todayLink = document.createElement("a");
        todayLink.href = `${root}today.html?audience=coach`;
        todayLink.dataset.coachLink = "";
        todayLink.textContent = "Today";
        if (location.pathname.endsWith("/today.html")) {
          todayLink.setAttribute("aria-current", "page");
          todayLink.style.background = "var(--desk-accent, var(--pink))";
          todayLink.style.color = "var(--paper, #0d0d12)";
          todayLink.style.fontWeight = "900";
        }
        actions.prepend(todayLink);
      }
      if (actions && !actions.querySelector("a[data-support-link]")) {
        const supportLink = document.createElement("a");
        supportLink.href = `mailto:chris@station9studio.co.uk?subject=${encodeURIComponent("The Desk — something not working")}&body=${encodeURIComponent(`Page: ${location.pathname}${location.search}\nWhat happened: `)}`;
        supportLink.dataset.coachLink = "";
        supportLink.dataset.supportLink = "";
        supportLink.textContent = "Support";
        actions.append(supportLink);
      }
      if (actions) {
        const order = [
          "today.html",
          "planner.html",
          "agency-bookings.html",
          "clients.html",
          "leads.html",
          "manage-programmes.html",
          "manage-videos.html",
          "money/",
          "campaigns.html",
          "tour.html",
        ];
        const labels = [
          "Today",
          "Bookings",
          "Events",
          "Clients",
          "Leads",
          "Programmes",
          "Content",
          "Finance",
          "Campaigns",
          "Tour",
        ];
        order.forEach((page, index) => {
          let link = actions.querySelector(`a[href*="/${page}"]`);
          if (!link) {
            link = document.createElement("a");
            link.href = `${root}${page}?audience=coach${page === "planner.html" ? "&view=coach" : ""}`;
            link.dataset.coachLink = "";
            link.textContent = labels[index];
          }
          actions.append(link);
        });
        const support = actions.querySelector("[data-support-link]");
        if (support) actions.append(support);
        if (signedIn && !actions.querySelector("[data-desk-lock]")) {
          const lock = document.createElement("a");
          lock.href = root;
          lock.dataset.coachLink = "";
          lock.dataset.deskLock = "";
          lock.textContent = "Lock the Desk";
          lock.addEventListener("click", async (event) => {
            event.preventDefault();
            await fetch(`${root}desk/logout`, {
              method: "POST",
              credentials: "same-origin",
            }).catch(() => null);
            remember("roxjaya-coach", false);
            remember("roxjaya-preview", false);
            try {
              localStorage.removeItem("roxjaya.coach.key");
            } catch {
              /* storage unavailable */
            }
            location.href = root;
          });
          actions.append(lock);
        }
      }
      const setExpanded = (expanded) => {
        bar.dataset.coachExpanded = String(expanded);
        button.setAttribute("aria-expanded", String(expanded));
        button.textContent = expanded ? "Hide tools" : "Show tools";
      };
      const mobile = matchMedia("(max-width: 800px)");
      setExpanded(!mobile.matches);
      button.addEventListener("click", () =>
        setExpanded(bar.dataset.coachExpanded !== "true"),
      );
      mobile.addEventListener("change", () => setExpanded(!mobile.matches));
    });
    document.querySelectorAll("a[href]").forEach(publicLink);
    document.addEventListener("click", (event) =>
      publicLink(event.target.closest("a[href]")),
    );
    document.addEventListener("auxclick", (event) =>
      publicLink(event.target.closest("a[href]")),
    );
    if (!document.querySelector('script[src$="nav.js"]')) {
      const navScript = document.createElement("script");
      navScript.src = `${root}nav.js`;
      document.body.append(navScript);
    }
  };
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", ready, { once: true });
  else ready();
})();
