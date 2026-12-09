// Reser läsnavigeringen för en delrapport.
// Anropas en gång per kapitelsida (via en OJS-cell i index.qmd).
// - en slank topbar som visar var läsaren befinner sig:
//   KAPITEL › AVSNITT › INDIKATOR · NIVÅ (kapitlet i accentfärgen, resten nedtonat)
// - en fast SIDOMENY till vänster (breda skärmar): hela rapportens kapitel,
//   aktuellt kapitel som en ruta i accentfärgen och under den innehållsträdet
//   i tre nivåer (byggTrad): bara det aktiva avsnittet visar sina underrubriker och
//   bara den aktiva underrubriken sin tredje nivå; en ledlinje visar läget; länk till
//   nästa/föregående kapitel
// - på smala skärmar: samma träd i topbarens utfällbara meny och en segmenterad
//   positions-bar (en ruta per avsnitt)
//
// Trädets tre nivåer beror på sektionen (steg/16_exportera.R, steg/09_forutsattningar.R):
// - Data och resultat (.hlv-resultat, enkätkapitel med analystexter): sektion › avsnitt
//   (h3.hlv-avsnitt) › indikator (h4 i .hlv-indikator). Länken går till indikatorns h4, och
//   indikatorn är aktiv så länge läsraden är inne i behållaren .hlv-indikator. Nivåerna står
//   inte i menyn. Brödsmulan: KAPITEL › Data och resultat › Avsnitt · Indikator.
// - Halländska förutsättningar och enkätkapitel utan analystexter: avsnitt (h2-sektion) ›
//   indikator (h3 i .hlv-indikator) › nivå (.hlv-niva med kortnamn i data-kort, och Utforska själv).
// - Övriga sektioner (Sammanfattning, Bakgrund och teori, Analys och slutsatser, Källor): sina h3,
//   utan tredje nivå.

// - källhänvisningarna i löptexten, "(Folkhälsomyndigheten 2025)", blir numrerade och
//   klickbara, och källförteckningen läggs i en utfällbar ram (js/lib/kallhanvisningar.js,
//   samma modul som i Kompetens i Halland 2027)

// (Synpunktsformuläret från kapitelrapport används inte i HLV-rapporten.)

import { lankaKallhanvisningar } from "./lib/kallhanvisningar.js";

function h(tag, attrs = {}, ...barn) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null) continue;
    if (k === "class") el.className = v;
    else el.setAttribute(k, v);
  }
  for (const b of barn.flat()) {
    if (b == null) continue;
    el.appendChild(typeof b === "string" ? document.createTextNode(b) : b);
  }
  return el;
}

const tva = (n) => String(n).padStart(2, "0");
const klamp = (v) => Math.max(0, Math.min(1, v));
const kapNamn = (k) => `${tva(k.nummer)} ${k.titel}`;

// Ren textetikett ur en rubrik (klona, kapa ev. Quarto-ankarlänkar)
function rubrikText(el, fallback) {
  if (!el) return fallback;
  const klon = el.cloneNode(true);
  klon.querySelectorAll("a").forEach((a) => a.remove());
  return klon.textContent.trim() || fallback;
}

// Kapitlets id = mappnamnet i sökvägen (…/befolkning/index.html → "befolkning")
function kapitelId() {
  const delar = location.pathname.split("/").filter(Boolean).filter((d) => !/\.html?$/i.test(d));
  return delar[delar.length - 1] || "";
}

// Figurens stabila id (grafgalleriet och djuplänkar): "graf-" + titelns slug.
const slugga = (t) => t.toLowerCase()
  .replace(/[åä]/g, "a").replace(/ö/g, "o").replace(/é/g, "e")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
const arKarta = (el) => !!el.querySelector("iframe, .kr-karta-ram, .maplibregl-map, .mapboxgl-map, .kr-zonkarta, .tk-karta");

// Flyttar ut figurtitel/undertitel/källa till en rapport-bildtext UNDER rutan
// ("Figur N. …") och numrerar löpande per kapitel (steppern = en figur). Körs
// om via en observer eftersom OJS monterar figurerna asynkront. Varje figur
// får ett id (graf-<slug>) och data-figur/data-figtyp för grafgalleriet.
function numreraFigurer(root, { vidFlush = null } = {}) {
  const sattText = (el, txt) => { if (el && el.textContent !== txt) el.textContent = txt; };
  let obs = null;

  // Numret följer figurens plats i dokumentet, inte ritordningen. Figurerna ritas först när
  // de rullas in i bild (eller när "Utforska själv" öppnas), och numret får inte ändras när
  // figurer längre upp ritas i efterhand. Därför räknas även platser som ännu är tomma.
  const PLATS = ".hlv-figur[data-id]";
  const arEnhet = (el) => el.classList.contains("graf-stepper") || !el.closest(".graf-stepper");

  const flush = () => {
    if (obs) obs.disconnect();
    const enheter = [...root.querySelectorAll(".graf-stepper, .graf-container")].filter(arEnhet);
    const platser = [...root.querySelectorAll(`${PLATS}, .graf-stepper, .graf-container`)]
      .filter((el) => (el.matches(PLATS) ? !el.parentElement.closest(PLATS) : arEnhet(el) && !el.closest(PLATS)));
    const nummer = new Map(platser.map((el, i) => [el, i]));

    enheter.forEach((enhet, lopnr) => {
      const i = nummer.get(enhet.closest(PLATS) || enhet) ?? lopnr;
      const titel = (enhet.querySelector(".graf-title")?.textContent || "").trim();

      let cap = enhet.nextElementSibling;
      if (!cap || !cap.classList.contains("kr-figurtext")) {
        cap = document.createElement("figcaption");
        cap.className = "kr-figurtext";
        ["num", "titel"].forEach((k) =>
          cap.appendChild(Object.assign(document.createElement("span"), { className: "kr-figurtext-" + k }))
        );
        enhet.insertAdjacentElement("afterend", cap);
      }
      // Bildtexten upprepar inte diagramrubriken: när figuren visar samma rubrik (alla diagram,
      // även kartor med rubrik) står bara "Figur N."
      // (titeln hämtas ur .graf-title; synligheten prövas inte, så att figurer i stängda
      // utfällbara block får samma bildtext som när de öppnas)
      const rubrikFinns = !!titel && !!enhet.querySelector(".graf-title");
      const titelP = rubrikFinns ? "" : (titel && !/[.!?:]$/.test(titel) ? titel + "." : titel);
      sattText(cap.querySelector(".kr-figurtext-num"), `Figur ${i + 1}.`);
      sattText(cap.querySelector(".kr-figurtext-titel"), titelP);
      if (enhet.dataset.figur !== String(i + 1)) enhet.dataset.figur = String(i + 1);
      if (!enhet.id && titel) {
        let id = "graf-" + slugga(titel), n = 2;
        while (document.getElementById(id)) id = "graf-" + slugga(titel) + "-" + n++;
        enhet.id = id;
        enhet.style.scrollMarginTop = "90px";
      }
      const typ = arKarta(enhet) ? "karta" : "graf";
      if (enhet.dataset.figtyp !== typ) enhet.dataset.figtyp = typ;
    });
    if (vidFlush) vidFlush(enheter);
    if (obs) obs.observe(root, { childList: true, subtree: true });
  };

  flush();
  let vantar = false;
  obs = new MutationObserver(() => {
    if (vantar) return;
    vantar = true;
    requestAnimationFrame(() => { vantar = false; flush(); });
  });
  obs.observe(root, { childList: true, subtree: true });
}

// ── Figurlänkar och grafvy ──
// Figurernas id sätts först när OJS har ritat dem, så webbläsarens egen
// ankarhoppning (#graf-…) missar. Hoppa dit när figuren dyker upp och
// markera den kort. ?grafvy=<id> (grafgalleriets visare) visar BARA den
// figuren: allt annat döljs med CSS (html.kr-grafvy) och föräldrakedjan
// nollställs, så att figuren behåller kapitlets accent och stil.
function figurLankar() {
  const grafvyId = new URLSearchParams(location.search).get("grafvy");
  if (grafvyId) document.documentElement.classList.add("kr-grafvy");
  let hoppat = false, klar = false;
  return (enheter) => {
    if (grafvyId && !klar) {
      const mal = enheter.find((e) => e.id === grafvyId);
      if (!mal) return;
      klar = true;
      mal.classList.add("kr-grafvy-mal");
      const cap = mal.nextElementSibling;
      if (cap && cap.classList.contains("kr-figurtext")) cap.classList.add("kr-grafvy-cap");
      for (let el = mal.parentElement; el && el !== document.documentElement; el = el.parentElement) el.classList.add("kr-grafvy-kedja");
      window.scrollTo(0, 0);
      // vänta en bildruta så att grafen hunnit rita klart innan visaren tonar in
      requestAnimationFrame(() => setTimeout(() => {
        try { parent.postMessage({ kr: "graf-klar", id: grafvyId }, "*"); } catch (_) { /* */ }
      }, 250));
      return;
    }
    if (hoppat || grafvyId || !/^#graf-/.test(location.hash)) return;
    const mal = enheter.find((e) => "#" + e.id === decodeURIComponent(location.hash));
    if (!mal) return;
    hoppat = true;
    setTimeout(() => {
      mal.scrollIntoView({ block: "center", behavior: "smooth" });
      mal.classList.add("kr-figur-markerad");
      setTimeout(() => mal.classList.remove("kr-figur-markerad"), 2400);
    }, 300);
  };
}

// ── Innehållsträdet: avsnitt › underrubrik › tredje nivå ──
// (underrubrik › tredje nivå = indikator › nivå, eller i Data och resultat avsnitt › indikator)
// Byggs två gånger ur samma data: i sidomenyn (breda skärmar) och i topbarens utfällbara
// meny (smala skärmar), så att båda visar samma sak. Utfällningen är progressiv: bara det
// aktiva avsnittet visar sina underrubriker och bara den aktiva underrubriken sin tredje nivå
// (.ar-oppen, CSS). Längs det aktiva avsnittets underrubriker löper en tunn ledlinje som
// fylls i kapitlets färg ned till den punkt i menyn som motsvarar läsraden.
// Raderna är vanliga ankarlänkar; den djupaste aktiva raden har aria-current.
function byggTrad(data, klass) {
  const fall = (...barn) => h("div", { class: "kr-trad-fall" }, h("div", { class: "kr-trad-fall-inre" }, ...barn));
  const rot = h("ol", { class: "kr-trad " + klass });
  const avsnitt = data.map((d) => {
    const li = h("li", { class: "kr-trad-avsnitt" });
    const a = h("a", { class: "kr-trad-lank kr-trad-lank--avsnitt", href: "#" + d.id },
      h("span", { class: "kr-trad-num" }, d.nr), h("span", { class: "kr-trad-text" }, d.titel));
    li.appendChild(a);
    const ind = d.subs.map((s) => {
      const rad = h("li", { class: "kr-trad-ind" });
      const la = h("a", { class: "kr-trad-lank kr-trad-lank--ind", href: "#" + s.id }, s.titel);
      rad.appendChild(la);
      const niv = s.under.map((n) => {
        const nl = h("a", { class: "kr-trad-lank kr-trad-lank--niva", href: "#" + n.id }, n.kort);
        return { li: h("li", { class: "kr-trad-niva" }, nl), a: nl };
      });
      let ol = null;
      if (niv.length) {
        ol = h("ol", { class: "kr-trad-nivaer" }, niv.map((n) => n.li));
        rad.appendChild(fall(ol));
      }
      return { li: rad, a: la, niv, ol };
    });
    let lista = null, fyll = null;
    if (ind.length) {
      fyll = h("span", { class: "kr-trad-fyll" });
      lista = h("ol", { class: "kr-trad-indikatorer" }, ind.map((x) => x.li));
      li.appendChild(fall(h("span", { class: "kr-trad-linje", "aria-hidden": "true" }, fyll), lista));
    }
    rot.appendChild(li);
    return { li, a, ind, lista, fyll };
  });

  let si0 = -2, sj0 = -2, nj0 = -2;
  let djupast = null;
  const markera = (el, pa, djup) => {
    el.classList.toggle("ar-pa", pa);
    el.classList.toggle("ar-aktiv", djup);
    if (djup) el.setAttribute("aria-current", "location"); else el.removeAttribute("aria-current");
    if (djup) djupast = el;
  };
  return {
    el: rot,
    // Aktiv position: avsnitt si, indikator sj (-1 = ingen), nivå nj (-1 = ingen).
    // Returnerar true när något fälls ut eller ihop (layouten ändras under en stund).
    settAktiv(si, sj, nj) {
      if (si === si0 && sj === sj0 && nj === nj0) return false;
      const fallerOm = si !== si0 || sj !== sj0;
      si0 = si; sj0 = sj; nj0 = nj; djupast = null;
      avsnitt.forEach((g, i) => {
        const pa = i === si;
        g.li.classList.toggle("ar-oppen", pa);
        markera(g.a, pa, pa && sj < 0);
        g.ind.forEach((x, j) => {
          const paI = pa && j === sj;
          x.li.classList.toggle("ar-oppen", paI);
          markera(x.a, paI, paI && nj < 0);
          x.niv.forEach((n, k) => markera(n.a, paI && k === nj, paI && k === nj));
        });
      });
      return fallerOm;
    },
    // Ledlinjen: läget i dokumentet (scrollspyns ankare) blir en punkt i menyn. Varje ankare
    // motsvarar en rad i menyn, och läsarens väg genom ankarets del av sidan (f) blir vägen
    // genom radens höjd, så att punkten alltid står vid den aktiva raden.
    settLinje(ank) {
      const g = avsnitt[si0];
      if (!g || !g.lista || !ank) return;
      const bas = g.lista.getBoundingClientRect().top;
      let r = null;
      if (ank.typ === "ind") r = g.ind[ank.j]?.a.getBoundingClientRect();
      else if (ank.typ === "niv") r = g.ind[ank.j]?.niv[ank.k]?.li.getBoundingClientRect();
      else if (ank.typ === "efter") { const b = g.ind[ank.j]?.ol?.getBoundingClientRect(); if (b) r = { top: b.bottom, bottom: b.bottom }; }
      const y = r ? (r.top - bas) + ank.f * (r.bottom - r.top) : 0;
      const t = Math.max(0, Math.round(y * 2) / 2) + "px";
      if (g.fyll.style.height !== t) g.fyll.style.height = t;
    },
    aktivRad: () => djupast
  };
}

// ── Sidomeny (vänster) ──
// Bygger rapportens kapitellista (ur data/kapitel.json) med aktuellt kapitel som en ruta
// och under den innehållsträdet (byggTrad). Returnerar krokar som scrollspyn anropar.
function byggSidnav(data, kapitel, aktuelltId) {
  const nav = h("nav", { class: "kr-sidnav", "aria-label": "Innehåll" });
  const trad = byggTrad(data, "kr-trad--sidnav");
  const avsnitt = trad.el;

  nav.appendChild(h("a", { class: "kr-sidnav-rapport", href: "../" }, "Hälsa på lika villkor – Halland"));
  // HLV-rapporten har inget överblicks-, graf- eller kartgalleri; länka till metoden i stället
  nav.appendChild(h("a", { class: "kr-sidnav-galleri", href: "../metod/" },
    h("span", { class: "kr-sidnav-galleri-ikon kr-sidnav-galleri-ikon--graf", "aria-hidden": "true" }), "Om undersökningen och metoden"));

  const lista = h("div", { class: "kr-sidnav-kapitel" });
  let fore = null, nasta = null;
  if (kapitel && kapitel.length) {
    const idx = kapitel.findIndex((k) => k.id === aktuelltId);
    // Kapitlen står i nummerordning (kapitel.json), utan delrubriker
    kapitel.forEach((k, i) => {
      const ar = k.id === aktuelltId;
      // Aktuellt kapitel: en ruta i kapitlets accentfärg med "Kapitel 04" och titeln,
      // och under den kapitlets avsnitt och indikatorer. Övriga kapitel är vanliga rader.
      const rad = ar
        ? h("a", { class: "kr-sidnav-kap kr-sidnav-aktuellt ar-aktiv", href: "#", "aria-current": "page" },
            h("span", { class: "kr-sidnav-aktuellt-etikett" }, `Kapitel ${tva(k.nummer ?? i + 1)}`),
            h("span", { class: "kr-sidnav-aktuellt-titel" }, k.titel))
        : h("a", { class: "kr-sidnav-kap", href: `../${k.id}/` },
            h("span", { class: "kr-sidnav-num" }, tva(k.nummer ?? i + 1)),
            h("span", { class: "kr-sidnav-text" }, k.titel));
      if (ar) rad.addEventListener("click", (e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); });
      lista.appendChild(rad);
      if (ar) lista.appendChild(avsnitt);
    });
    if (idx > 0) fore = kapitel[idx - 1];
    if (idx >= 0 && idx < kapitel.length - 1) nasta = kapitel[idx + 1];
    if (idx < 0) lista.appendChild(avsnitt);   // okänt kapitel: visa bara avsnitten
  } else {
    lista.appendChild(avsnitt);
  }
  nav.appendChild(lista);

  if (fore || nasta) {
    const fot = h("div", { class: "kr-sidnav-fot" });
    if (nasta) fot.appendChild(h(
      "a", { class: "kr-sidnav-steg", href: `../${nasta.id}/` },
      h("span", { class: "kr-sidnav-steg-etikett" }, "Nästa kapitel"),
      h("span", { class: "kr-sidnav-steg-titel" }, kapNamn(nasta))
    ));
    if (fore) fot.appendChild(h(
      "a", { class: "kr-sidnav-steg kr-sidnav-steg--fore", href: `../${fore.id}/` },
      h("span", { class: "kr-sidnav-steg-etikett" }, "Föregående"),
      h("span", { class: "kr-sidnav-steg-titel" }, kapNamn(fore))
    ));
    nav.appendChild(fot);
  }

  // Håll den aktiva raden synlig i menyns egen rullyta (aldrig dokumentet). Måste menyn rulla
  // står kapitelrutan helst kvar överst, så länge den aktiva raden ryms under den; annars
  // hamnar raden en bit ovanför mitten.
  const visaRad = (el) => {
    if (!el || !nav.clientHeight) return;
    const n = nav.getBoundingClientRect(), r = el.getBoundingClientRect();
    const iMenyn = (x) => x - n.top + nav.scrollTop;
    const topp = iMenyn(r.top), botten = topp + r.height;
    const synTopp = nav.scrollTop + 72, synBotten = nav.scrollTop + nav.clientHeight - 96;
    if (topp >= synTopp && botten <= synBotten) return;
    const ruta = nav.querySelector(".kr-sidnav-aktuellt");
    const rutaTopp = ruta ? iMenyn(ruta.getBoundingClientRect().top) - 16 : -1;
    const mal = rutaTopp >= 0 && botten <= rutaTopp + nav.clientHeight - 96 ? rutaTopp : topp - nav.clientHeight * 0.38;
    nav.scrollTo({ top: Math.max(0, mal), behavior: lugn() ? "auto" : "smooth" });
  };

  return {
    el: nav,
    trad,
    visaAktiv: () => visaRad(trad.aktivRad())
  };
}

// Läsaren har bett om mindre rörelse: inga mjuka rullningar
const lugn = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const idUrHash = (x) => { try { return decodeURIComponent((x || "").slice(1)); } catch (_) { return ""; } };

// Figurerna ritas först när de närmar sig skärmen, så sidan kan växa ovanför målet efter ett
// hopp. Rikta därför in målet några gånger till, tills läsaren själv rullar. Marginalen under
// topbaren kommer ur CSS (scroll-padding-top på html och scroll-margin-top på målet).
function riktaIn(el) {
  let avbruten = false;
  const avbryt = () => { avbruten = true; };
  ["wheel", "touchmove", "keydown", "mousedown"].forEach((t) => window.addEventListener(t, avbryt, { once: true, passive: true }));
  el.scrollIntoView({ block: "start" });
  [150, 500, 1100, 2000].forEach((ms) => setTimeout(() => { if (!avbruten) el.scrollIntoView({ block: "start" }); }, ms));
}
// Går till ett mål på sidan: Utforska själv öppnas, och målet riktas in tills sidan har satt sig
function gaTill(el) {
  if (!el) return;
  if (el.matches("details.hlv-utforska")) el.open = true;
  requestAnimationFrame(() => riktaIn(el));
}

// ── Djuplänkar och Utforska själv ──
// Sidan kan laddas med ett ankare (#…-kon, #…-utforska): målet riktas in när figurerna ovanför
// har ritats, och Utforska själv öppnas. Länkar i texten till Utforska själv öppnar blocket.
// (Figurlänkarna #graf-… sköts av figurLankar, eftersom figurernas id sätts först när de ritas.)
function djuplankar(rapport) {
  const mal = (id) => {
    const el = id && !/^graf-/.test(id) && document.getElementById(id);
    return el && rapport.contains(el) ? el : null;
  };
  gaTill(mal(idUrHash(location.hash)));
  window.addEventListener("hashchange", () => {
    const el = mal(idUrHash(location.hash));
    if (el && el.matches("details.hlv-utforska")) gaTill(el);
  });
  // Klick på en länk som redan pekar på adressens ankare ger ingen hashchange.
  // Länkens adress kan vara fullständig (Quarto skriver om den), så jämför sidan och läs ankaret.
  rapport.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a || !a.hash || a.pathname !== location.pathname || a.host !== location.host) return;
    const el = mal(idUrHash(a.hash));
    if (!el || !el.matches("details.hlv-utforska")) return;
    e.preventDefault();
    try { history.pushState(null, "", a.hash); } catch (_) { /* */ }
    gaTill(el);
  });
}

// Klick i innehållsträdet: webbläsaren går till ankaret som vanligt (adressen, fokusordningen),
// och målet riktas sedan in tills figurerna ovanför har ritats. Utforska själv öppnas.
function tradKlick(trad) {
  trad.el.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("a.kr-trad-lank");
    if (!a) return;
    const el = document.getElementById(idUrHash(a.hash));
    if (el) gaTill(el);
  });
}

// ── Tabeller som går att rulla i sidled ──
// Märker rutan med ar-rullbar när tabellen är bredare än rutan (och ar-rullat när läsaren
// rullat), och lägger in en liten rad "Rulla tabellen i sidled →" som CSS visar under 640 px.
// Tabellerna ligger i stängda rader (<details>, "Statistiska tester"): i en stängd rad har
// de ingen bredd, så de mäts om när raden öppnas.
function rullbaraTabeller(rapport) {
  const ruta = [...rapport.querySelectorAll(".hlv-sig-rull")];
  if (!ruta.length) return;
  const mata = (r) => r.classList.toggle("ar-rullbar", r.scrollWidth > r.clientWidth + 1);
  ruta.forEach((r) => {
    if (!r.nextElementSibling || !r.nextElementSibling.classList.contains("hlv-rull-tips")) {
      const tips = document.createElement("p");
      tips.className = "hlv-rull-tips";
      tips.textContent = "Rulla tabellen i sidled →";
      r.insertAdjacentElement("afterend", tips);
    }
    r.addEventListener("scroll", () => { if (r.scrollLeft > 4) r.classList.add("ar-rullat"); }, { passive: true });
    mata(r);
  });
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver((poster) => poster.forEach((p) => mata(p.target.closest(".hlv-sig-rull") || p.target)));
    ruta.forEach((r) => { ro.observe(r); const t = r.querySelector("table"); if (t) ro.observe(t); });
  }
  window.addEventListener("resize", () => ruta.forEach(mata), { passive: true });
  // toggle bubblar inte, men når förfäderna i fångstfasen
  rapport.addEventListener("toggle", (e) => {
    const d = e.target;
    if (!(d instanceof HTMLDetailsElement) || !d.open) return;
    requestAnimationFrame(() => d.querySelectorAll(".hlv-sig-rull").forEach(mata));
  }, true);
}

// Kapitlets nummer och titel ur sidan: överraden ("04 · Levnadsvanor") och h1.
function kapitelPaSidan(rapport) {
  const kicker = rapport.querySelector(".kr-rapport-kicker");
  const m = kicker && (kicker.textContent.match(/Kapitel\s+(\d+)/i) || kicker.textContent.match(/^\s*(\d+)\s*·/));
  const h1 = rapport.querySelector(".kr-rapport-hero h1") || rapport.querySelector("h1");
  return { nr: m ? tva(+m[1]) : "", titel: rubrikText(h1, document.title || "") };
}

// Tredje nivån i trädet är en lista med { el, geo, id, kort }: el är länkens mål, geo det element
// vars läge avgör när raden är aktiv, kort radens text.
//
// Indikatorns nivåer (Halländska förutsättningar och kapitel utan analystexter): nivåavdelningarna
// (.hlv-niva med id och kortnamnet i data-kort) och sist Utforska själv, i dokumentordning. Bara
// indikatorer i en behållare (.hlv-indikator) har nivåer, och en ensam nivå visas inte i menyn.
function nivaerFor(h3) {
  const omslag = h3.closest(".hlv-indikator");
  if (!omslag || omslag.querySelector("h3") !== h3) return [];
  const n = [...omslag.querySelectorAll(".hlv-niva[id][data-kort], details.hlv-utforska[id][data-kort]")]
    .map((el) => ({ el, geo: el, id: el.id, kort: el.dataset.kort.trim() }))
    .filter((x) => x.kort);
  return n.length > 1 ? n : [];
}

// Avsnittets indikatorer i Data och resultat: behållarna (.hlv-indikator) mellan avsnittets h3
// och nästa avsnitts h3. Länken går till indikatorns rubrik (h4), och raden är aktiv så länge
// läsraden är inne i behållaren (geo), alltså tills läsaren har passerat hela indikatorn.
function indikatorerFor(h3, nastaH3, behallare) {
  const efter = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  return behallare
    .filter((b) => efter(h3, b) && (!nastaH3 || efter(b, nastaH3)))
    .map((b) => {
      const h4 = b.querySelector("h4.kr-rapport-underrubrik");
      return h4 && h4.id ? { el: h4, geo: b, id: h4.id, kort: rubrikText(h4, h4.id), ind: true } : null;
    })
    .filter(Boolean);
}

export function byggToc() {
  const rapport = document.querySelector(".kr-rapport");
  if (!rapport || rapport.dataset.toc) return;
  const sektioner = [...rapport.querySelectorAll(".kr-rapport-sektion")];
  if (!sektioner.length) return;
  rapport.dataset.toc = "1";

  const accent = getComputedStyle(rapport).getPropertyValue("--accent").trim();

  // ── Avsnittsdata (id + titel + underrubriker) ──
  // Ett avsnitt med klassen .kr-rapport-onumrerad (t.ex. källförteckningen)
  // räknas inte in i numreringen, varken i CSS-räknaren eller här.
  // I Data och resultat (.hlv-resultat) är underrubrikerna avsnitten (h3.hlv-avsnitt) och
  // tredje nivån deras indikatorer; annars är underrubrikerna sektionens h3 och tredje nivån
  // indikatorns nivåer (bara när h3:an är en indikator i en .hlv-indikator).
  let lopnr = 0;
  const data = sektioner.map((sek, i) => {
    let id = sek.id;
    if (!id) { id = `sektion-${i + 1}`; sek.id = id; }
    const onumrerad = sek.classList.contains("kr-rapport-onumrerad");
    const titel = rubrikText(sek.querySelector("h2"), `Avsnitt ${i + 1}`);
    const resultat = sek.classList.contains("hlv-resultat");
    const h3or = [...sek.querySelectorAll(resultat ? "h3.hlv-avsnitt" : "h3")];
    const behallare = resultat ? [...sek.querySelectorAll(".hlv-indikator")] : [];
    const subs = h3or.map((h3, j) => {
      let sid = h3.id;
      if (!sid) { sid = `${id}-h3-${j + 1}`; h3.id = sid; }
      const under = resultat ? indikatorerFor(h3, h3or[j + 1], behallare) : nivaerFor(h3);
      return { el: h3, id: sid, titel: rubrikText(h3, `Del ${j + 1}`), under };
    });
    if (!onumrerad) lopnr += 1;
    return { sek, id, titel, nr: onumrerad ? "" : tva(lopnr), onumrerad, subs };
  });

  // Platt rubriklista i dokumentordning för scrollspy: h2, dess h3:or, nästa h2 …
  const flat = [];
  data.forEach((d, si) => {
    flat.push({ el: d.sek.querySelector("h2") || d.sek, si, sub: -1 });
    d.subs.forEach((s, sj) => flat.push({ el: s.el, si, sub: sj }));
  });

  // ── Meny (utfällbar innehållsförteckning i topbaren, smala skärmar) ──
  // Samma träd som sidomenyn, utfällt där läsaren är.
  const menyTrad = byggTrad(data, "kr-trad--meny");
  tradKlick(menyTrad);
  const meny = h("nav", { class: "kr-rapport-meny", id: "kr-rapport-meny", "aria-label": "Innehåll i kapitlet" }, menyTrad.el);

  // ── Toppbar (övre raden) ──
  // Brödsmulan: KAPITEL › AVSNITT › INDIKATOR · NIVÅ, i Data och resultat
  // KAPITEL › Data och resultat › AVSNITT · INDIKATOR. Kapitlet står alltid först (i
  // accentfärgen), resten nedtonat; sista ledet bara när läsaren är inne i en nivåavdelning
  // (eller en indikator).
  // Kapitlets nummer och titel läses ur sidan (överraden "04 · Levnadsvanor" och h1)
  // och stäms av mot kapitel.json när den har hämtats.
  const kap = kapitelPaSidan(rapport);
  const kapNum = h("span", { class: "kr-rapport-topbar-num" }, kap.nr);
  const kapTitel = h("span", { class: "kr-rapport-topbar-kaptitel" }, kap.titel);
  const nuKap = h("span", { class: "kr-rapport-topbar-kap" }, kapNum, kapTitel);
  const nuAvsnitt = h("span", { class: "kr-rapport-topbar-avsnitt" });
  const nuSub = h("span", { class: "kr-rapport-topbar-sub" });
  const nuNiva = h("span", { class: "kr-rapport-topbar-niva" });
  const toggle = h(
    "button",
    { class: "kr-rapport-topbar-toggle", type: "button", "aria-expanded": "false", "aria-controls": "kr-rapport-meny", "aria-label": "Visa innehåll" },
    nuKap, nuAvsnitt, nuSub, nuNiva,
    h("span", { class: "kr-rapport-topbar-chevron" }, "▾")
  );
  const hoger = h("div", { class: "kr-rapport-topbar-hoger" }, toggle, meny);
  // På smala skärmar står bara pilen kvar, så att brödsmulan får plats
  const tillbaka = h("a", { class: "kr-rapport-topbar-tillbaka", href: "../", "aria-label": "Alla kapitel" },
    "←", h("span", { class: "kr-rapport-topbar-tillbaka-text" }, " Alla kapitel"));

  // ── Segmenterad positions-bar (en ruta per avsnitt, smala skärmar) ──
  const segFyll = [];
  const segEl = [];
  const segbar = h("div", { class: "kr-rapport-segbar" });
  data.forEach((d) => {
    const fyll = h("span", { class: "kr-rapport-seg-fyll" });
    const tip = h(
      "span", { class: "kr-rapport-seg-tip" },
      h("span", { class: "kr-rapport-seg-tip-num" }, d.nr),
      d.titel
    );
    const seg = h("button", { class: "kr-rapport-seg", type: "button", "aria-label": `Gå till ${d.titel}` }, fyll, tip);
    seg.addEventListener("click", () => {
      const y = d.sek.getBoundingClientRect().top + window.scrollY - 70;
      window.scrollTo({ top: y, behavior: "smooth" });
    });
    segbar.appendChild(seg);
    segEl.push(seg);
    segFyll.push(fyll);
  });

  const bar = h(
    "div",
    { class: "kr-rapport-topbar" },
    h("div", { class: "kr-rapport-topbar-inner" }, tillbaka, hoger),
    segbar
  );
  if (accent) bar.style.setProperty("--accent", accent);
  document.body.appendChild(bar);
  document.body.classList.add("har-topbar"); // ger innehållet plats under baren

  // Öppna/stäng menyn
  let oppen = false;
  const settOppen = (v) => {
    oppen = v;
    bar.classList.toggle("ar-meny", v);
    toggle.setAttribute("aria-expanded", String(v));
    // Den öppna menyn visar läsarens plats: den aktiva raden rullas in i menyns mitt
    const rad = v && menyTrad.aktivRad();
    if (rad) {
      const m = meny.getBoundingClientRect(), r = rad.getBoundingClientRect();
      meny.scrollTop += (r.top - m.top) - (meny.clientHeight - r.height) / 2;
    }
  };
  toggle.addEventListener("click", (e) => { e.stopPropagation(); settOppen(!oppen); });
  document.addEventListener("click", () => oppen && settOppen(false));
  meny.addEventListener("click", (e) => { if (e.target.closest("a")) settOppen(false); else e.stopPropagation(); });
  meny.addEventListener("keydown", (e) => { if (e.key === "Escape") { settOppen(false); toggle.focus(); } });

  // Brödsmulan i topbaren; hela vägen står också i knappens title (namnen kan vara avkortade)
  const sattText = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  const visaPlats = (avsnittText, indText, nivaText) => {
    sattText(kapNum, kap.nr);
    sattText(kapTitel, kap.titel);
    sattText(nuAvsnitt, avsnittText);
    sattText(nuSub, indText);
    sattText(nuNiva, nivaText);
    const hela = [[kap.nr, kap.titel].filter(Boolean).join(" "), avsnittText, indText].filter(Boolean).join(" › ") + (nivaText ? " · " + nivaText : "");
    if (toggle.title !== hela) toggle.title = hela;
  };

  // ── Scrollspy ──
  // Läsraden ligger TROSKEL px under fönstrets överkant. Aktivt avsnitt och aktiv underrubrik =
  // sista rubriken (h2, h3) ovanför läsraden; aktiv rad i tredje nivån = den sista vars element
  // (geo: nivåavdelningen, eller i Data och resultat indikatorns behållare) börjar ovanför
  // läsraden, och ingen när läsaren har passerat den sista (efter nivåerna: indikatorns
  // metodruta; efter indikatorerna: nästa avsnitt).
  // Ovanför första avsnittet (kapitlets inledning) är inget avsnitt aktivt.
  const TROSKEL = 120;
  const ovanfor = (el) => el.getBoundingClientRect().top - TROSKEL <= 0;
  let aktivSi = -2;
  let sidnav = null;
  const trad = () => (sidnav ? [menyTrad, sidnav.trad] : [menyTrad]);

  // Ankaret för ledlinjen: den del av det aktiva avsnittet som läsraden står i (avsnittets
  // inledning, en underrubriks början, en rad i tredje nivån, eller resten efter den sista)
  // och hur långt läsraden har kommit genom den delen (f, 0–1).
  const ankare = (si, sj) => {
    const d = data[si];
    const a = [{ typ: "start", top: d.sek.getBoundingClientRect().top }];
    d.subs.forEach((s, j) => {
      a.push({ typ: "ind", j, top: s.el.getBoundingClientRect().top });
      if (j === sj && s.under.length) {
        s.under.forEach((n, k) => a.push({ typ: "niv", j, k, top: n.geo.getBoundingClientRect().top }));
        a.push({ typ: "efter", j, top: s.under[s.under.length - 1].geo.getBoundingClientRect().bottom });
      }
    });
    let k = 0;
    a.forEach((x, i) => { if (x.top - TROSKEL <= 0) k = i; });
    const nasta = k + 1 < a.length ? a[k + 1].top : d.sek.getBoundingClientRect().bottom;
    return { ...a[k], f: klamp((TROSKEL - a[k].top) / Math.max(1, nasta - a[k].top)) };
  };

  // Medan menyerna fälls ut eller ihop flyttar sig raderna: följ med en stund, och visa
  // sedan den aktiva raden i sidomenyns rullyta.
  let senaste = null, foljTill = 0, foljer = false, forraNyckel = "";
  const linjer = () => { if (senaste) trad().forEach((t) => t.settLinje(senaste)); };
  const folj = () => {
    foljTill = performance.now() + 420;
    if (foljer) return;
    foljer = true;
    const steg = () => {
      linjer();
      if (performance.now() < foljTill) requestAnimationFrame(steg);
      else { foljer = false; if (sidnav) sidnav.visaAktiv(); }
    };
    requestAnimationFrame(steg);
  };

  const spy = () => {
    let idx = -1;
    for (let i = 0; i < flat.length; i++) if (ovanfor(flat[i].el)) idx = i;
    const fore = idx < 0;
    const f = fore ? null : flat[idx];
    const si = fore ? -1 : f.si;
    const sj = fore ? -1 : f.sub;
    const d = fore ? null : data[si];
    const niv = sj >= 0 ? d.subs[sj].under : [];
    let nj = -1;
    niv.forEach((n, k) => { if (ovanfor(n.geo)) nj = k; });
    if (nj === niv.length - 1 && nj >= 0 && niv[nj].geo.getBoundingClientRect().bottom - TROSKEL <= 0) nj = -1;

    let fallerOm = false;
    trad().forEach((t) => { if (t.settAktiv(si, sj, nj)) fallerOm = true; });
    if (si !== aktivSi) {
      aktivSi = si;
      segEl.forEach((s, i) => s.classList.toggle("ar-aktiv", i === si));
    }
    senaste = fore ? null : ankare(si, sj);
    linjer();
    const nyckel = `${si}/${sj}/${nj}/${!!sidnav}`;
    if (nyckel !== forraNyckel) {
      forraNyckel = nyckel;
      if (fallerOm) folj();
      else if (sidnav && !foljer) sidnav.visaAktiv();
    }

    // Sista ledet är en nivå (kort namn, kortas aldrig) eller i Data och resultat en indikator
    // (kan vara lång och kortas med ellips, .ar-ind)
    nuNiva.classList.toggle("ar-ind", nj >= 0 && !!niv[nj].ind);
    visaPlats(fore ? "" : d.titel, sj >= 0 ? d.subs[sj].titel : "", nj >= 0 ? niv[nj].kort : "");
  };

  // ── Läsprogress per avsnitt (segbar, smala skärmar; i menyerna visar ledlinjen läget) ──
  // Fyll = hur långt läsraden (TROSKEL) passerat genom avsnittet. Sista avsnittet
  // hinner aldrig scrollas så att läsraden når dess botten, så där skalar vi om
  // intervallet [0, max-möjlig] → [0, 1] så det fylls jämnt 0→100% till sidans slut.
  const fyllSeg = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const y = window.scrollY;
    data.forEach((d, i) => {
      const rect = d.sek.getBoundingClientRect();
      const topDoc = rect.top + y;
      let f;
      if (i === data.length - 1) {
        const intraMax = (max + TROSKEL - topDoc) / rect.height;
        const intraNu = (y + TROSKEL - topDoc) / rect.height;
        f = intraMax > 0 ? klamp(intraNu / intraMax) : klamp(intraNu);
      } else {
        f = klamp((TROSKEL - rect.top) / rect.height);
      }
      segFyll[i].style.width = (f * 100) + "%";
    });
  };

  // ── Sidomeny (vänster) ──
  // Kapitellistan hämtas ur data/kapitel.json; går det inte visas bara
  // kapitlets egna avsnitt.
  const resSidnav = (kapitel) => {
    const k = kapitel && kapitel.find((x) => x.id === kapitelId());
    if (k) { kap.nr = tva(k.nummer); kap.titel = k.titel; }
    sidnav = byggSidnav(data, kapitel, kapitelId());
    tradKlick(sidnav.trad);
    if (accent) sidnav.el.style.setProperty("--accent", accent);
    document.body.appendChild(sidnav.el);
    document.body.classList.add("har-sidnav");
    spy();
    fyllSeg();
  };
  fetch("../data/kapitel.json")
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => resSidnav(j && j.kapitel ? j.kapitel : null))
    .catch(() => resSidnav(null));

  let ko = false;
  const vidScroll = () => {
    if (ko) return;
    ko = true;
    requestAnimationFrame(() => { ko = false; spy(); fyllSeg(); });
  };
  window.addEventListener("scroll", vidScroll, { passive: true });
  window.addEventListener("resize", vidScroll, { passive: true });
  spy();
  fyllSeg();

  // Källhänvisningar i löptexten blir numrerade länkar till källan (js/lib/kallhanvisningar.js)
  lankaKallhanvisningar(rapport);
  numreraFigurer(rapport, { vidFlush: figurLankar() });
  djuplankar(rapport);
  rullbaraTabeller(rapport);
  // initSynpunkter(rapport);
}
