// Hyrox the UK news page. Renders racetoframe/data/news.json — items only get there
// when Gregor & Hattie taps Publish on the Coach's desk. No fetching of other sites here.
(function () {
  const list = document.getElementById("news-list");
  if (!list) return;

  function esc(s) {
    return String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  }

  function when(iso) {
    const d = new Date(String(iso || ""));
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  function host(url) {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  }

  function safeLink(value) {
    if (!value) return "";
    try {
      const url = new URL(value, location.origin);
      return url.protocol === "https:" ||
        (url.origin === location.origin && url.protocol === location.protocol)
        ? url.href
        : "";
    } catch {
      return "";
    }
  }

  function render(items) {
    if (!items.length) {
      list.innerHTML =
        '<li class="event"><time>Soon</time><div><p>Nothing published yet — new items land most weeks during the season.</p></div></li>';
      return;
    }
    list.innerHTML = items
      .map((n, i) => {
        const src = safeLink(n.source)
          ? `<a href="${esc(safeLink(n.source))}" rel="noopener nofollow" target="_blank">${esc(n.sourceName || host(n.source) || "Source")} ↗</a>`
          : "";
        const take = n.take
          ? `<p class="news-take"><strong>Gregor & Hattie's take:</strong> ${esc(n.take)}${n.takeStatus === "draft-for-review" ? '<small class="take-status">Editorial draft for coach review</small>' : ""}</p>`
          : "";
        const guide = safeLink(n.link)
          ? `<p class="news-src"><a href="${esc(safeLink(n.link))}">${esc(n.linkLabel || "Race guide →")}</a></p>`
          : "";
        return `<li class="event reveal" data-i="${i}"><time datetime="${esc(n.date || "")}">${n.dateLabel ? `${esc(n.dateLabel)}<br />` : ""}${esc(when(n.date))}</time><div><p class="eyebrow">${n.type === "editorial" ? "Training note" : "News briefing"}</p><h4>${esc(n.title)}</h4><p>${esc(n.summary)}</p>${take}${guide}<p class="news-src">${src}<button class="share-btn" type="button">Share</button></p></div></li>`;
      })
      .join("");
    window.revealScan?.();
    list.querySelectorAll(".share-btn").forEach((btn) =>
      btn.addEventListener("click", () => {
        const n = items[Number(btn.closest("li").dataset.i)];
        window.roxShare?.(btn, {
          title: n.title,
          text: `${n.title} — ${n.take || n.summary}`,
          url: `${location.origin}/racetoframe/news/`,
        });
      }),
    );
  }

  fetch("/racetoframe/data/news.json", { cache: "no-cache" })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error("load"))))
    .then((json) => {
      const today = new Date().toISOString().slice(0, 10);
      const items = (Array.isArray(json?.items) ? json.items : [])
        .filter(
          (n) =>
            n && n.title && n.summary && (!n.date || String(n.date) <= today),
        )
        .sort((a, b) => String(b.date).localeCompare(String(a.date)));
      render(items);
    })
    .catch(() => {
      list.innerHTML =
        '<li class="event"><time>Hmm</time><div><p>News failed to load — try again in a bit.</p></div></li>';
    });
})();
