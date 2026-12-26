// Regal mit Filtern, Buchungsleiste am Handy
(() => {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const kopf = $(".main-header"), li = $$(".ps .gi li"), mehr = $(".ps .mehr"), fb = $$(".ps .fl button"), st = $(".ps .st");
  const pt = document.documentElement.lang === "pt";
  const euro = v => "€" + (pt ? v.toFixed(2).replace(".", ",").replace(",00", "") : v.toFixed(2).replace(".00", ""));
  let f = "", alle = false;

  const mass = () => { if (kopf) $(".ps").style.setProperty("--kopf", kopf.offsetHeight - 1 + "px"); };
  function zeigen() {
    const sp = getComputedStyle($(".ps .gi")).gridTemplateColumns.split(" ").length, max = sp * (sp < 3 ? 5 : 3), preise = [];
    li.forEach(l => {
      const ok = !f || l.dataset.k === f;
      if (ok) preise.push(+l.dataset.p);
      l.hidden = !ok || (!f && !alle && preise.length > max);
    });
    mehr.hidden = !!f || alle;
    st.textContent = `${preise.length} ${st.dataset.pecas}` + (f ? `, ${st.dataset.de} ${euro(Math.min(...preise))} ${st.dataset.a} ${euro(Math.max(...preise))}` : "");
    fb.forEach(b => b.setAttribute("aria-pressed", b.dataset.f === f));
  }
  const zumRegal = () => scrollTo({ top: $(".ps .rk").getBoundingClientRect().bottom + scrollY - (kopf ? kopf.offsetHeight : 0), behavior: "instant" });

  fb.forEach(b => b.addEventListener("click", () => {
    f = b.dataset.f; alle = false; zeigen();
    history.replaceState(null, "", "#" + b.dataset.hash);
    const leiste = b.parentElement;
    leiste.scrollTo({ left: b.offsetLeft - (leiste.clientWidth - b.offsetWidth) / 2, behavior: "smooth" });
    if (scrollY > $(".ps .rk").getBoundingClientRect().bottom + scrollY - (kopf ? kopf.offsetHeight : 0)) zumRegal();
  }));
  mehr.addEventListener("click", () => { alle = true; zeigen(); });

  // Direkter Link zu einer Kategorie, z. B. experiencias.html#canecas
  function ausLink() {
    const b = fb.find(x => x.dataset.f && x.dataset.hash === decodeURIComponent(location.hash.slice(1)));
    if (!b) return;
    f = b.dataset.f; zeigen(); zumRegal();
    b.parentElement.scrollLeft = b.offsetLeft - (b.parentElement.clientWidth - b.offsetWidth) / 2;
  }
  mass(); zeigen(); ausLink();
  addEventListener("load", () => { mass(); ausLink(); }, { once: true });
  addEventListener("hashchange", ausLink);
  addEventListener("resize", () => { mass(); zeigen(); });

  // Handy-Menü schließen, wenn man darin auf "Peças e preços" tippt
  $$('.nav-links a[href*="#pecas"]').forEach(a => a.addEventListener("click", e => {
    e.preventDefault();
    if ($(".nav-links").classList.contains("active")) $("#hamburger").click();
    fb[0].click();
    $("#pecas").scrollIntoView();
  }));

  let oben = true, ende = false;
  const leiste = $(".ps .lei"), schalten = () => leiste.classList.toggle("an", !oben && !ende);
  new IntersectionObserver(e => { oben = e[0].isIntersecting || e[0].boundingClientRect.top > 0; schalten(); }).observe($(".ps .he .kn"));
  new IntersectionObserver(e => { ende = e[0].isIntersecting || e[0].boundingClientRect.top < 0; schalten(); }).observe($(".ps .en"));
})();
