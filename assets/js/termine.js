// Live-Status aus SimplyBook. Antwortet der Server nicht, bleibt alles wie gebaut.
(() => {
  const pt = document.documentElement.lang.startsWith("pt");
  const wort = pt ? "Esgotado" : "Sold out";
  const alle = [...document.querySelectorAll("[data-termin]")];
  if (!alle.length) return;

  function terminFeld(el, status) {
    const [, datum, start] = el.dataset.termin.split("|");
    const input = el.querySelector("input");
    if (status === "zu") { input?.remove(); el.remove(); return; }
    if (status === "voll" && input) {
      input.remove();
      el.classList.replace("available", "sold-out");
      el.querySelector(".date-instructor")?.remove();
      el.querySelector(".date-text").insertAdjacentHTML("afterend", `<span class="sold-badge">${wort}</span>`);
    }
    if (status === "frei" && !input) {
      const radio = Object.assign(document.createElement("input"), { type: "radio", name: "workshop-date", value: datum });
      radio.dataset.time = start;
      radio.dataset.end = el.dataset.end;
      radio.addEventListener("change", () => window.updateBookingLink?.());
      el.prepend(radio);
      el.classList.replace("sold-out", "available");
      el.querySelector(".sold-badge")?.remove();
    }
  }

  function kalender(el, status) {
    if (status === "zu") { el.remove(); return; }
    const marke = el.querySelector(".event-sold-out");
    if (status === "frei") marke?.remove();
    if (status === "voll" && !marke) {
      el.querySelector(".calendar-event-title, .upcoming-event-content > a")
        ?.insertAdjacentHTML("afterend", `<span class="event-sold-out">${wort}</span>`);
    }
  }

  function kurs(knopf, status) {
    if (status !== "voll") return;
    knopf.removeAttribute("href");
    knopf.setAttribute("aria-disabled", "true");
    knopf.textContent = wort;
  }

  // Vorauswahl und „nächster freier Termin“ passend zum neuen Stand
  function aufraeumen() {
    const bereich = document.querySelector(".month-switcher");
    if (!bereich) return;
    const felder = [...bereich.querySelectorAll(".date-block.available")].filter(f => !f.hidden && f.querySelector("input:not(:disabled)"));
    if (!bereich.querySelector("input:checked") && felder[0]) {
      const monat = felder[0].closest(".month-panel");
      if (monat && !monat.classList.contains("active")) {
        [...bereich.querySelectorAll(".month-tab")].find(t => (t.getAttribute("onclick") || "").includes(monat.id.replace("month-", "")))?.click();
      }
      felder[0].querySelector("input").checked = true;
      window.updateBookingLink?.();
    }
    let zeile = document.querySelector(".next-free-date");
    if (!felder[0] || !bereich.querySelector(".sold-out")) { zeile?.remove(); return; }
    if (!zeile) {
      zeile = document.createElement("p");
      zeile.className = "next-free-date";
      bereich.after(zeile);
    }
    const [, datum, start] = felder[0].dataset.termin.split("|");
    const tag = new Intl.DateTimeFormat(pt ? "pt-PT" : "en-GB", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" })
      .format(new Date(datum + "T12:00:00Z"));
    zeile.innerHTML = `${pt ? "Próxima data disponível:" : "Next available date:"} <strong>${tag}, ${start}–${felder[0].dataset.end}</strong>`;
    zeile.dataset.pcExpiry = `${datum}T${felder[0].dataset.end}:00`;
  }

  fetch("/api/termine.php")
    .then(r => r.ok ? r.json() : null)
    .then(d => {
      if (!d?.ok) return;
      for (const el of alle) {
        const status = d.termine[el.dataset.termin];
        if (!status) continue;
        if (el.matches(".date-block")) terminFeld(el, status);
        else if (el.matches(".workshop-book-btn")) kurs(el, status);
        else kalender(el, status);
      }
      aufraeumen();
    })
    .catch(() => {});
})();
