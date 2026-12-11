// Per-race Indonesian top-20 results renderer (tap-to-open division lists).
// Reads /roxjaya/data/race-results.json using the page's data-race-key attribute.
(function () {
  const root = document.getElementById("race-results-root");
  if (!root) return;
  const raceKey = root.getAttribute("data-race-key");
  if (!raceKey) return;

  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  fetch("/roxjaya/data/race-results.json?v=20261211", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      const race = data && data.races && data.races[raceKey];
      if (!race) {
        root.innerHTML =
          '<p class="lead">Hasil race belum tersedia. Cek lagi sebentar lagi ya.</p>';
        return;
      }

      const updatedEl = document.getElementById("race-updated");
      if (updatedEl && data.updated) updatedEl.textContent = data.updated;

      const noteEl = document.getElementById("race-dina-note");
      if (noteEl && race.dina_note) noteEl.textContent = race.dina_note;

      const statusEl = document.getElementById("race-status-banner");
      if (statusEl) {
        if (race.status_note) {
          statusEl.textContent = race.status_note;
          statusEl.hidden = false;
        } else {
          statusEl.hidden = true;
        }
      }

      const officialLink = document.getElementById("race-official-link");
      if (officialLink && race.official_url) {
        officialLink.href = race.official_url;
      }

      const divs = Array.isArray(race.divisions) ? race.divisions : [];
      root.innerHTML = divs
        .map((div, idx) => {
          const rows = Array.isArray(div.results)
            ? div.results.slice(0, 20)
            : [];
          const fastest = rows[0] ? `${rows[0].time} · ${rows[0].athlete}` : "";
          const tableRows = rows
            .map(
              (r, i) => `
              <tr>
                <td class="race-rank">${i + 1}</td>
                <td class="race-athlete">
                  ${esc(r.athlete)}
                  ${r.badge ? `<span class="race-badge">${esc(r.badge)}</span>` : ""}
                </td>
                <td class="race-ag">${esc(r.ag || "")}</td>
                <td class="race-time">${esc(r.time)}</td>
              </tr>`,
            )
            .join("");

          return `
            <details class="race-div-card" id="div-${esc(div.id)}"${idx === 0 ? " open" : ""}>
              <summary class="race-div-summary">
                <span class="race-div-title">
                  <strong>${esc(div.label)}</strong>
                  <span class="race-div-count">Top ${rows.length} atlet Indonesia</span>
                </span>
                ${fastest ? `<span class="race-div-fastest">${esc(fastest)}</span>` : ""}
              </summary>
              <div class="race-div-body">
                <div class="race-table-wrap">
                  <table class="race-table">
                    <thead>
                      <tr>
                        <th scope="col">#</th>
                        <th scope="col">Atlet</th>
                        <th scope="col">Kategori / AG</th>
                        <th scope="col">Waktu</th>
                      </tr>
                    </thead>
                    <tbody>${tableRows}</tbody>
                  </table>
                </div>
                ${
                  div.official_url
                    ? `<p class="race-div-foot"><a href="${esc(div.official_url)}" target="_blank" rel="noopener">Lihat hasil resmi ${esc(div.label)} (filter Indonesia) ↗</a></p>`
                    : ""
                }
              </div>
            </details>`;
        })
        .join("");
    })
    .catch(() => {
      root.innerHTML =
        '<p class="lead">Gagal memuat daftar hasil. Coba muat ulang halaman.</p>';
    });
})();
