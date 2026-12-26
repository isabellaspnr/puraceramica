 module.exports = function (eleventyConfig) {

    // Workshop-Termine automatisch nach Monat gruppieren
  eleventyConfig.addFilter("workshopMonths", function (sessions, language = "en") {
    if (!Array.isArray(sessions)) return [];

    const monthNames = {
      en: [
        "January", "February", "March", "April",
        "May", "June", "July", "August",
        "September", "October", "November", "December"
      ],
      pt: [
        "Janeiro", "Fevereiro", "Março", "Abril",
        "Maio", "Junho", "Julho", "Agosto",
        "Setembro", "Outubro", "Novembro", "Dezembro"
      ]
    };

    const weekdayNames = {
      en: ["Sun.", "Mon.", "Tue.", "Wed.", "Thu.", "Fri.", "Sat."],
      pt: ["Dom.", "Seg.", "Ter.", "Qua.", "Qui.", "Sex.", "Sáb."]
    };

   const today = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Lisbon",
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
}).format(new Date());

const sorted = [...sessions]
  .filter((session) => session.date && session.date >= today)
  .sort((a, b) => a.date.localeCompare(b.date));

    const groups = [];

    sorted.forEach((session) => {
      const [year, month, day] = session.date.split("-").map(Number);
      const monthKey = `${year}-${String(month).padStart(2, "0")}`;

      let group = groups.find((item) => item.key === monthKey);

      if (!group) {
        group = {
          key: monthKey,
          label: monthNames[language][month - 1],
          year,
          sessions: []
        };

        groups.push(group);
      }

      const date = new Date(Date.UTC(year, month - 1, day));
      const weekday = weekdayNames[language][date.getUTCDay()];

      group.sessions.push({
        ...session,
        displayDate:
          `${weekday} ${String(day).padStart(2, "0")}.` +
          `${String(month).padStart(2, "0")}.`
      });
    });

    return groups;
  });

  // Preis: €18,50 (PT) oder €18.50 (EN), ohne Nachkommastellen bei glatten Preisen
  eleventyConfig.addFilter("euro", (v, lang) => {
    const s = Number(v).toFixed(2).replace(".00", "");
    return "€" + (lang === "pt" ? s.replace(".", ",") : s);
  });

  eleventyConfig.addPassthroughCopy("src/assets");

  eleventyConfig.addPassthroughCopy("src/.htaccess");

  eleventyConfig.addPassthroughCopy("src/robots.txt");

  // Live-Termine aus SimplyBook
  eleventyConfig.addPassthroughCopy("src/api/termine.php");
  const serviceId = (url) => (String(url || "").match(/service\/(\d+)/) || [])[1] || "";
  eleventyConfig.addFilter("serviceId", serviceId);
  eleventyConfig.addFilter("terminPlan", function (allWorkshops) {
    const heute = new Date().toISOString().slice(0, 10), plan = [];
    for (const w of Object.values(allWorkshops || {})) {
      for (const s of w?.dates || []) plan.push({ service: serviceId(w.booking?.url), date: s.date, start: s.start });
      for (const c of w?.cohorts || []) plan.push({ service: serviceId(c.booking?.url), date: c.startDate, start: c.sessions[0].start });
    }
    return plan.filter((p) => p.service && p.date >= heute);
  });

  eleventyConfig.addFilter("kartenPlan", function (allWorkshops, lang) {
    const heute = new Date().toISOString().slice(0, 10), karten = {};
    for (const w of Object.values(allWorkshops || {})) {
      const url = w?.[lang]?.url;
      if (!url) continue;
      const termine = [
        ...(w.dates || []).map((s) => [serviceId(w.booking?.url), s.date, s.start]),
        ...(w.cohorts || []).map((c) => [serviceId(c.booking?.url), c.startDate, c.sessions[0].start]),
      ].filter((t) => t[0] && t[1] >= heute).map((t) => t.join("|"));
      if (termine.length) karten[url] = termine;
    }
    return karten;
  });

  // Fortlaufende Wochen ab der aktuellen Woche bis zum letzten Termin
  eleventyConfig.addFilter("kalender", function (events, lang) {
    const zeit = (tag) => new Date(`${tag}T12:00:00Z`), iso = (d) => d.toISOString().slice(0, 10);
    const text = (d, opt) => new Intl.DateTimeFormat(lang === "pt" ? "pt-PT" : "en-GB", { ...opt, timeZone: "UTC" }).format(d);
    const start = zeit(iso(new Date()));
    start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
    const letzter = events.length ? events[events.length - 1].date : "", wochen = [];
    for (const d = new Date(start); iso(d) <= letzter; ) {
      const woche = { start: iso(d), tage: [] };
      for (let i = 0; i < 7; i++, d.setUTCDate(d.getUTCDate() + 1)) {
        const erster = d.getUTCDate() === 1;
        woche.tage.push({
          date: iso(d),
          kurz: erster ? text(d, { day: "numeric", month: "long" }) : String(d.getUTCDate()),
          lang: text(d, { weekday: "long", day: "numeric", month: "long" }),
          events: events.filter((e) => e.date === iso(d)),
        });
      }
      wochen.push(woche);
    }
    const monate = [...new Set(events.filter((e) => e.date >= iso(start)).map((e) => e.date.slice(0, 7)))]
      .map((key) => ({ key, label: text(zeit(`${key}-01`), { month: "long" }) }));
    const wochentage = lang === "pt" ? ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"] : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    return { wochen, monate, wochentage };
  });

  eleventyConfig.addPassthroughCopy("src/sitemap.xml");

  eleventyConfig.addFilter("workshopInstructors", function (sessions, instructorData) {
  if (!Array.isArray(sessions) || !instructorData) return [];

  const seen = new Set();

  return sessions
    .map(session => session.instructor)
    .filter(Boolean)
    .filter(instructorId => {
      if (seen.has(instructorId)) return false;

      seen.add(instructorId);
      return true;
    })
    .map(instructorId => instructorData[instructorId])
    .filter(Boolean);
});

  eleventyConfig.addFilter(
    "relatedWorkshops",
    function (allWorkshops, currentWorkshopId, limit = 3) {
      if (!allWorkshops || !currentWorkshopId) return [];

      const current = allWorkshops[currentWorkshopId];
      if (!current) return [];

      return Object.values(allWorkshops)
        .filter(workshop => workshop && workshop.id !== currentWorkshopId)
        .map(workshop => {
          let score = 0;

          if (workshop.medium === current.medium) score += 2;
          if (workshop.type === current.type) score += 1;
          if (workshop.level === current.level) score += 1;

          return {
            workshop,
            score
          };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map(item => item.workshop);
    }
  );

  eleventyConfig.addFilter("workshopDate", function (dateString, lang = "en") {
  if (!dateString) return "";

  const date = new Date(`${dateString}T12:00:00Z`);

  return new Intl.DateTimeFormat(
    lang === "pt" ? "pt-PT" : "en-GB",
    {
      weekday: "short",
      day: "numeric",
      month: "long",
      timeZone: "UTC"
    }
  ).format(date);
});

eleventyConfig.addFilter("workshopMonthName", function (dateString, lang = "en") {
  if (!dateString) return "";

  const date = new Date(`${dateString}T12:00:00Z`);

  return new Intl.DateTimeFormat(
    lang === "pt" ? "pt-PT" : "en-GB",
    {
      month: "long",
      timeZone: "UTC"
    }
  ).format(date);
});



// Alle Workshop-Termine für What's On / Kalender zusammenführen
eleventyConfig.addFilter("workshopEvents", function (allWorkshops, lang = "en") {
  if (!allWorkshops) return [];

  const events = [];

  const now = new Date();

const lisbonParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Lisbon",
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
}).formatToParts(now);

const part = (type) =>
  lisbonParts.find((item) => item.type === type)?.value;

const today = `${part("year")}-${part("month")}-${part("day")}`;

  Object.values(allWorkshops).forEach((workshop) => {
    if (!workshop) return;

    const t = workshop[lang] || workshop.en;
    if (!t) return;

    const workshopUrl = t.url || (workshop.en && workshop.en.url);

    // Normale einzelne Workshop-Termine
    if (Array.isArray(workshop.dates)) {
      workshop.dates.forEach((session) => {
        if (!session.date || session.date < today.slice(0, 7) + "-01") return;
        events.push({
          workshopId: workshop.id,
          title: t.title,
          shortTitle: t.shortTitle || t.title,
          pageTag: t.pageTag || "",
          url: workshopUrl,

          type: workshop.type,
          format: workshop.format,
          calendarCategory: workshop.calendarCategory || "default",

          date: session.date,
          start: session.start,
          end: session.end,

          instructor: session.instructor || null,
language:
  session.language ||
  t.languageLabel ||
  null,
          sessionLabel: session.label || null,
          soldOut: session.soldOut === true,
          serviceId: serviceId(workshop.booking?.url),

          cohortId: null,
          cohortLabel: null,
          isCohortStart: false
        });
      });
    }

    // Mehrteilige Kurse / Cohorts
    if (Array.isArray(workshop.cohorts)) {
      workshop.cohorts.forEach((cohort) => {
        if (!Array.isArray(cohort.sessions)) return;

        cohort.sessions.forEach((session) => {
         if (!session.date || session.date < today.slice(0, 7) + "-01") return;

           events.push({
            workshopId: workshop.id,
            title: t.title,
            shortTitle: t.shortTitle || t.title,
            pageTag: t.pageTag || "",
            url: workshopUrl,

            type: workshop.type,
            format: workshop.format,

            date: session.date,
            start: session.start,
            end: session.end,

            instructor:
              session.instructor ||
              cohort.instructor ||
              null,

           language:
  session.language ||
  cohort.language ||
  t.languageLabel ||
  null,

            sessionLabel: session.label || null,
          soldOut: session.soldOut === true,
          serviceId: serviceId(cohort.booking?.url),

            cohortId: cohort.id || null,
            cohortLabel: cohort.label || null,

            isCohortStart:
              session.date === cohort.startDate
          });
        });
      });
    }
  });

  return events.sort((a, b) => {
    const dateCompare = a.date.localeCompare(b.date);

    if (dateCompare !== 0) {
      return dateCompare;
    }

    const timeCompare =
      (a.start || "").localeCompare(b.start || "");

    if (timeCompare !== 0) {
      return timeCompare;
    }

    return a.title.localeCompare(b.title);
  });
});


// Für den öffentlichen Kalender:
// normale Workshops vollständig,
// bei Cohorts nur den buchbaren Starttermin anzeigen
eleventyConfig.addFilter("bookableWorkshopEvents", function (events) {
  if (!Array.isArray(events)) return [];

  return events.filter((event) => {
    if (!event.cohortId) return true;

    return event.isCohortStart;
  });
});


// Events in Monatskalender umwandeln
eleventyConfig.addFilter(
  "workshopCalendarMonths",
  function (events, lang = "en") {
    if (!Array.isArray(events)) return [];

    const groups = new Map();

    events.forEach((event) => {
      if (!event.date) return;

      const [year, month, day] =
        event.date.split("-").map(Number);

      const key =
        `${year}-${String(month).padStart(2, "0")}`;

      if (!groups.has(key)) {
        groups.set(key, {
          key,
          year,
          month,
          events: []
        });
      }

      groups.get(key).events.push({
        ...event,
        day
      });
    });

    return [...groups.values()]
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((group) => {

        const firstDate = new Date(
          Date.UTC(group.year, group.month - 1, 1)
        );

        const daysInMonth = new Date(
          Date.UTC(group.year, group.month, 0)
        ).getUTCDate();

        // Montag = erster Kalendertag
        const firstWeekday =
          (firstDate.getUTCDay() + 6) % 7;

        const monthLabel =
          new Intl.DateTimeFormat(
            lang === "pt" ? "pt-PT" : "en-GB",
            {
              month: "long",
              year: "numeric",
              timeZone: "UTC"
            }
          ).format(firstDate);

        const cells = [];

        // Leere Felder vor dem 1. des Monats
        for (let i = 0; i < firstWeekday; i++) {
          cells.push(null);
        }

        // Echte Kalendertage
        for (let day = 1; day <= daysInMonth; day++) {

          const date =
            `${group.year}-` +
            `${String(group.month).padStart(2, "0")}-` +
            `${String(day).padStart(2, "0")}`;

          cells.push({
            day,
            date,
            events: group.events
              .filter((event) => event.date === date)
              .sort((a, b) =>
                (a.start || "").localeCompare(
                  b.start || ""
                )
              )
          });
        }

        return {
          ...group,
          label: monthLabel,
          cells
        };
      });
  }
);

// Monats-Events für die mobile Ansicht in Wochen gruppieren
eleventyConfig.addFilter("workshopMonthWeeks", function (month, lang = "en") {
  if (!month || !Array.isArray(month.events)) return [];

  const year = month.year;
  const monthNumber = month.month;

  const daysInMonth = new Date(
    Date.UTC(year, monthNumber, 0)
  ).getUTCDate();

  const monthName = new Intl.DateTimeFormat(
    lang === "pt" ? "pt-PT" : "en-GB",
    {
      month: "long",
      timeZone: "UTC"
    }
  ).format(
    new Date(Date.UTC(year, monthNumber - 1, 1))
  );

  const weeks = [];

  let startDay = 1;
  let weekIndex = 0;

  while (startDay <= daysInMonth) {

    const startDateObject = new Date(
      Date.UTC(year, monthNumber - 1, startDay)
    );

    // Monday = 0
    const weekday =
      (startDateObject.getUTCDay() + 6) % 7;

    const daysUntilSunday = 7 - weekday;

    const endDay = Math.min(
      daysInMonth,
      startDay + daysUntilSunday - 1
    );

    const startDate =
      `${year}-` +
      `${String(monthNumber).padStart(2, "0")}-` +
      `${String(startDay).padStart(2, "0")}`;

    const endDate =
      `${year}-` +
      `${String(monthNumber).padStart(2, "0")}-` +
      `${String(endDay).padStart(2, "0")}`;

    const weekEvents = month.events
      .filter((event) =>
        event.date >= startDate &&
        event.date <= endDate
      )
      .sort((a, b) => {
        const dateCompare =
          a.date.localeCompare(b.date);

        if (dateCompare !== 0) {
          return dateCompare;
        }

        return (a.start || "").localeCompare(
          b.start || ""
        );
      });

    weeks.push({
      key: `${month.key}-week-${weekIndex}`,
      label:
        startDay === endDay
          ? `${startDay} ${monthName}`
          : `${startDay}–${endDay} ${monthName}`,
      startDay,
      endDay,
      events: weekEvents
    });

    startDay = endDay + 1;
    weekIndex++;
  }

  return weeks;
});

// Nächster freier Termin, sobald ein kommender Termin ausgebucht ist
eleventyConfig.addFilter("nextFreeSession", function (sessions) {
  if (!Array.isArray(sessions)) return null;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
  const upcoming = sessions
    .filter((s) => s.date && s.date >= today)
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  if (!upcoming.some((s) => s.soldOut)) return null;
  return upcoming.find((s) => !s.soldOut) || null;
});

eleventyConfig.addFilter("money", function (value) {
  return Number(value).toFixed(2);
});

  // Bestehende .html-URLs während der Migration beibehalten
  eleventyConfig.addGlobalData("permalink", () => {
    return (data) =>
      `${data.page.filePathStem}.${data.page.outputFileExtension}`;
  });

  return {

    dir: {

      input: "src",

      includes: "_includes",

      output: "_site"

    },

    htmlTemplateEngine: "njk",

    markdownTemplateEngine: "njk",

    templateFormats: ["html", "njk", "md"]

  };

};