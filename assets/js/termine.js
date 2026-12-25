// Live-Status aus SimplyBook. Antwortet der Server nicht, bleibt alles wie gebaut.
(() => {
  const pt = document.documentElement.lang.startsWith("pt");
  const wort = pt ? "Esgotado" : "Sold out";
  const alle = [...document.querySelectorAll("[data-termin]")];
  const planFeld = document.getElementById("karten-plan");
  if (!alle.length && !planFeld) return;
  const rot = "display:block;color:#8b1e1e;font-weight:600;letter-spacing:.3px;text-transform:uppercase;";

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
    knopf.dataset.voll = "ja";
  }

  // Sind alle Kurse voll, wird der Button zur Anfrage für den nächsten Kurs
  function warteliste() {
    const knoepfe = [...document.querySelectorAll(".workshop-book-btn[data-termin]")];
    if (!knoepfe.length || knoepfe.some((k) => !k.dataset.voll)) return;
    const kursname = document.querySelector("h1")?.textContent.trim().replace(/\s+/g, " ") || "";
    const betreff = (pt ? "Avisar-me do próximo curso: " : "Notify me about the next course: ") + kursname;
    const text = pt
      ? "Olá,\n\nGostaria de receber um aviso quando houver novas datas para este curso.\n\nNome:\nNúmero de pessoas:\nDias preferidos:\n\nObrigado/a!"
      : "Hello,\n\nPlease let me know when there are new dates for this course.\n\nName:\nNumber of people:\nPreferred days:\n\nThank you!";
    for (const k of knoepfe) {
      k.insertAdjacentHTML("beforebegin", `<p style="${rot}text-align:center;margin:1rem 0 .75rem">${wort}</p>`);
      k.textContent = pt ? "Avisar-me do próximo curso" : "Notify me about the next course";
      k.href = `mailto:info@puraceramica.pt?subject=${encodeURIComponent(betreff)}&body=${encodeURIComponent(text)}`;
      k.removeAttribute("target");
      k.removeAttribute("aria-disabled");
    }
    const hinweis = knoepfe[0].closest(".workshop-booking-section")?.querySelector(".booking-note");
    if (hinweis) hinweis.hidden = true;
  }

  // Karten auf Startseite und Übersicht: nur wenn kein Termin mehr frei ist
  function karten(termine) {
    if (!planFeld) return;
    for (const [url, liste] of Object.entries(JSON.parse(planFeld.textContent))) {
      const status = liste.map((t) => termine[t]).filter((s) => s !== "zu");
      if (!status.length || status.some((s) => s !== "voll")) continue;
      for (const preis of document.querySelectorAll(`a[href="${url}"] :is(.hp-card-meta, .meta, .wh-sp-meta)`))
        preis.insertAdjacentHTML("beforeend", `<span style="${rot}font-size:.75rem;margin-top:.3rem">${wort}</span>`);
    }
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
      warteliste();
      karten(d.termine);
    })
    .catch(() => {});
})();
