// =============================================================================
// FORUTFIGUR — figurerna i kapitlet "Halländska förutsättningar" (öppen
// registerdata från SCB och Kolada för riket, länen, Hallands kommuner och
// RegSO-områden).
//
// Sidan innehåller platshållare (KONTRAKT.md i _claude_arbete/forutsattningar):
//   <div class="forut-figur" data-id="alder" data-vy="lan" data-matt="andel_65plus,andel_80plus"></div>
// forutMontera() lägger genast en tom figurram i varje platshållare (så att
// toc.js numrerar figuren på rätt plats redan innan den ritats), hämtar
// ../data/forut/<id>.json när figuren närmar sig skärmen och byter ramen mot
// den färdiga figuren. Figurer i en stängd <details> ritas när den öppnas.
// Indikatorfilen hämtas en gång per sida och delas av alla figurer för den.
//
// Vyerna (data-vy):
//   lan        Över tid: Halland, riket och län utanför storstadslänen.
//              Bland länen: de 21 länen senaste året, sorterade, Halland
//              markerat, riket (och län utanför storstadslänen) som lodräta
//              referenslinjer. Seriebrott: linjen bryts och ett streck markerar.
//   kommun     Diagram: kommunerna senaste året där alla har värde, sorterade,
//              med Halland och riket som referenslinjer. Över tid: en panel per
//              kommun (norr till söder) med Halland som grå linje. Karta:
//              kommunkarta (hlvKarta, utanTest).
//   regso      Karta: RegSO-karta (hlvKarta, utanTest). Diagram: områdena
//              grupperade per kommun och sorterade. data-matt="omradestyp" ger en
//              kategorisk karta med de fem områdestyperna (egen ritfunktion) och
//              diagrammet visar det socioekonomiska indexet.
//   grupp      Grupperna senaste året (lollipop: valt område fyllt, jämförelsen
//              som ihålig ring) och, när grupperna har en tidsserie, Över tid (en panel
//              per grupp). Väljaren Område: Halland (jämförs med riket) eller en
//              kommun (jämförs med Halland). data-grupp anger grupptypen.
//   pyramid    Befolkningspyramid: området som staplar, jämförelsen som kontur.
//   fordelning 100-procentsstaplar: riket, län utanför storstadslänen, Halland
//              och kommunerna senaste året. data-typ anger fördelningen.
// data-matt: ett eller flera mått (kommaseparerade); fler än ett ger en
// måttväxel, det första är förval. Utan data-matt gäller huvudmåttet (det
// första måttet i indikatorfilen).
//
// Grafspråket (samma som hlvFigur.js och hosrapporten):
//   – Region Hallands profilfärger: Halland Grön 1, riket Grå 1, län utanför
//     storstadslänen Blå 1 streckad; kommunerna och områdena är delar av
//     Halland och ritas i Grön 1
//   – tunna linjer, runda punkter med vit ring; långa serier får bara
//     slutpunkten när åren ligger tätt
//   – direktetiketter vid linjeslutet som Our World in Data: sorterade efter
//     värde, centrerade kring linjeändarna, utan krockar, med tunna grå hakar;
//     ingen förklaringsrad för ensamma linjediagram
//   – hårkors och verktygstips bara i panelen man pekar på; tipset läggs
//     bredvid hårkorset och visar värdet, skillnaden mot jämförelsen och
//     förändringen sedan året före
//   – registerdata har varken konfidensintervall eller tester: figurerna säger
//     aldrig "statistiskt säkerställd"
//   – svenska talformat (decimalkomma, hårt mellanslag före %), tabellvy, CSV
//     och SVG-export i alla lägen; kartornas källrad nämner OpenStreetMap
// =============================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { addExportButton } from "../lib/exportSvg.js";
import { skapaRam, TYP, valPill, skapaTooltip, ritbredd, matText } from "../lib/grafRam.js";
import { hlvKarta, laddaKartgeo, KARTKALLA } from "./hlvKarta.js";

// Ritbredd: som hlvFigur (figurrutans inre bredd på desktop, nära den verkliga
// bredden på smala skärmar)
const BREDD = 880;
const ritW = () => { const w = ritbredd(BREDD); return w < BREDD ? ritbredd(780) : w; };
const LOGO = "../logo_farg.svg";
const NBSP = " ";

// ── Färger (Region Hallands grafiska manual, samma konstanter som hlvFigur.js) ──
const FARG = {
  halland: "#00664D",   // Grön 1: Halland och dess delar
  riket: "#83888A",     // Grå 1: riket och andra jämförelser
  ovriga: "#004990",    // Blå 1, streckad: län utanför storstadslänen
  lan: "#83888A",       // övriga län i "Bland länen"
  ink: "#000000",
  grid: "#D6D6D6",      // Grå 2, streckade stödlinjer
  axel: "#000000",
  hake: "#83888A",      // etiketternas hakar
  hover: "#E3F4E2",     // Grön 4, raden man pekar på
  markera: "#FF7E00",   // ytan man pekar på i kartan (som hlvKarta)
  ljus: "#D6D6D6",      // förbindelselinjen mellan område och jämförelse
  pyramid: "#00AB60"    // Grön 2: pyramidens staplar (konturen är svart)
};
const LINJE = { halland: 2, riket: 1.6, ovriga: 1.5, ref: 1.4, streck: "5,4" };
const ETIKETT = { storlek: 13, avstand: 17, rad: 15 };
// Områdestyperna 1–5 (SCB): från stora utmaningar (Röd 1, Gul 1) över blandade
// (Grå 2) till mycket goda förutsättningar (Blå 2, Blå 1)
const TYP_FARG = { 1: "#A51300", 2: "#FF7E00", 3: "#D6D6D6", 4: "#2DB8F6", 5: "#004990" };
// Fördelningarnas färger, per kategori
const KAT_FARG = {
  "0_19": "#C1E8C4", "20_64": "#00AB60", "65plus": "#00664D",
  sverige: "#C1E8C4", europa: "#2DB8F6", ovriga_varlden: "#004990",
  ensam_utan_barn: "#004990", ensam_med_barn: "#2DB8F6", sambo_utan_barn: "#00664D", sambo_med_barn: "#00AB60", ovriga: "#D6D6D6",
  forgymn: "#00664D", gymn: "#C1E8C4", eftergymn_kort: "#A2D9F8", eftergymn_3plus: "#004990", uppgift_saknas: "#D6D6D6",
  typ1: TYP_FARG[1], typ2: TYP_FARG[2], typ3: TYP_FARG[3], typ4: TYP_FARG[4], typ5: TYP_FARG[5]
};
const FORD_TYP = {
  aldersgrupp: { titel: "Befolkningen efter åldersgrupp", sub: "Procent av befolkningen." },
  fodelseregion: { titel: "Befolkningen efter födelseregion", sub: "Procent av befolkningen." },
  hushallstyp: { titel: "Hushållen efter hushållstyp", sub: "Procent av hushållen." },
  utbildningsniva: { titel: "Befolkningen 25–65 år efter utbildningsnivå", sub: "Procent av befolkningen 25–65 år. Uppgift saknas: SCB har ingen uppgift om personens utbildning." },
  omradestyp: { titel: "Befolkningen efter områdestyp", sub: "Procent av befolkningen som bor i områden (RegSO) av varje typ. Typ 1 har störst socioekonomiska utmaningar och typ 5 minst." }
};
const GRUPP_TITEL = { kon: "efter kön", alder: "efter ålder", fodelseland: "efter födelseland",
  fodelseland_kon: "efter födelseland och kön", vistelsetid: "efter tid i Sverige" };
const ENHETER = {
  procent: { suffix: `${NBSP}%`, diff: "procentenheter", axel: null },
  tkr: { suffix: `${NBSP}tkr`, diff: "tkr", axel: "Tusen kronor" },
  dagar: { suffix: `${NBSP}dagar`, diff: "dagar", axel: "Dagar" },
  index: { suffix: "", diff: "enheter", axel: "Index" },
  typ: { suffix: "", diff: "", axel: "Områdestyp" },
  antal: { suffix: "", diff: "", axel: "Antal" }
};
const OVRIGA_TEXT = "län utanför storstadslänen, det vill säga alla län utom Stockholms, Skåne och Västra Götalands län";
const MANADER = ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"];

// ── Hjälpfunktioner ──
const lista = (v) => v == null ? [] : Array.isArray(v) ? v : [v];
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const stor = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const fmtTal = (v, dec = 0) => v == null || !Number.isFinite(+v) ? "–" :
  (+v).toLocaleString("sv-SE", { minimumFractionDigits: dec, maximumFractionDigits: dec });
const datumText = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ""); return m ? `${+m[3]} ${MANADER[+m[2] - 1]} ${m[1]}` : ""; };
const decimaler = (t) => { const s = String(+(+t).toFixed(6)); const i = s.indexOf("."); return i < 0 ? 0 : s.length - i - 1; };
const ochLista = (a) => a.length <= 1 ? (a[0] || "") : `${a.slice(0, -1).join(", ")} och ${a[a.length - 1]}`;
// Namn inne i en mening: "riket" med liten bokstav, andra namn som de är
const iMening = (n) => n === "Riket" ? "riket" : n;
// Etiketternas textfärg: riket och referenser i svart, övriga i seriens färg (mörkad till 4,5:1)
const etikettFarg = (farg, ref = false) => ref || farg === FARG.riket ? FARG.ink : textFarg(farg);
// Länens korta namn på smala skärmar: "Västra Götalands län" -> "Västra Götaland"
const kortLan = (n) => String(n || "").replace(/ län$/, "").replace(/s$/, "");

function klipp(text, maxW, stil) {
  let s = String(text ?? "");
  if (matText(s, stil) <= maxW) return s;
  while (s.length > 1 && matText(s + "…", stil) > maxW) s = s.slice(0, -1);
  return s.trimEnd() + "…";
}
function radbryt(text, maxW, stil) {
  const ord = String(text ?? "").split(/\s+/).filter(Boolean), rader = [];
  let rad = "";
  ord.forEach(o => {
    const prov = rad ? `${rad} ${o}` : o;
    if (rad && matText(prov, stil) > maxW) { rader.push(rad); rad = o; } else rad = prov;
  });
  if (rad) rader.push(rad);
  return rader.map(r => klipp(r, maxW, stil));
}
function luminans(c) {
  const { r, g, b } = d3.rgb(c);
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
// Textfärg för en serie: seriens nyans, mörkad tills kontrasten mot vitt är minst 4,5:1
const textFargCache = new Map();
function textFarg(c) {
  if (textFargCache.has(c)) return textFargCache.get(c);
  const h = d3.hsl(c);
  for (let i = 0; i < 40 && 1.05 / (luminans(h.formatHex()) + 0.05) < 4.5; i++) h.l -= 0.02;
  textFargCache.set(c, h.formatHex());
  return h.formatHex();
}
// Siffra på en stapel: vit på mörka toner, svart på ljusa
const textPa = (c) => (1.05 / (luminans(c) + 0.05) >= (luminans(c) + 0.05) / 0.05 ? "#FFFFFF" : FARG.ink);
const ljusFarg = (c) => luminans(c) > 0.55;

// Punkt: rund, fylld, med vit ring (ljusa fyllningar får en grå kant). hal = ihålig ring.
function markor(g, cx, cy, farg, r, hal = false) {
  return g.append("circle").attr("cx", cx).attr("cy", cy).attr("r", r)
    .attr("fill", hal ? "#FFFFFF" : farg)
    .attr("stroke", hal ? farg : ljusFarg(farg) ? FARG.riket : "#FFFFFF")
    .attr("stroke-width", hal ? 1.5 : ljusFarg(farg) ? 0.9 : 1.25);
}

// Måttets egenskaper och formatterare
function mattInfo(data, id) {
  const m = (data.matt || {})[id] || { etikett: id, kort: id, enhet: "procent", dec: 1, undertitel: "" };
  const e = ENHETER[m.enhet] || ENHETER.procent;
  const dec = Number.isFinite(+m.dec) ? +m.dec : 1;
  const procent = m.enhet === "procent";
  return {
    id, etikett: m.etikett, kort: m.kort, enhet: m.enhet, undertitel: m.undertitel || "", dec, procent, e,
    tabeller: lista(m.tabeller),
    fmt: (v) => fmtTal(v, dec),
    fmtE: (v) => v == null || !Number.isFinite(+v) ? "–" : `${fmtTal(v, dec)}${e.suffix}`,
    fmtD: (v) => {
      if (v == null || !Number.isFinite(+v)) return "–";
      const r = Math.round(Math.abs(v) * 10 ** dec) / 10 ** dec;
      return r === 0 ? "±0" : `${v > 0 ? "+" : "−"}${fmtTal(r, dec)}`;
    },
    tick: (t) => `${fmtTal(t, Math.min(2, decimaler(t)))}${procent ? `${NBSP}%` : ""}`
  };
}

// =============================================================================
// DATAN: index över serierna (en gång per indikatorfil)
// =============================================================================
function forbered(data) {
  if (data._ix) return data._ix;
  ["serie", "regso", "grupper", "fordelning", "pyramid", "omradestyp", "brott", "tabeller", "kommuner"].forEach(k => { data[k] = lista(data[k]); });
  data.matt = data.matt || {};
  Object.values(data.matt).forEach(m => { m.tabeller = lista(m.tabeller); });
  if (data.fordelning_tabeller) Object.keys(data.fordelning_tabeller).forEach(k => { data.fordelning_tabeller[k] = lista(data.fordelning_tabeller[k]); });

  const serie = new Map(), namn = new Map([["00", "Riket"], ["00X", "Län utanför storstadslänen"]]);
  data.serie.forEach(d => {
    const k = `${d.m}|${d.kod}`;
    if (!serie.has(k)) serie.set(k, []);
    serie.get(k).push({ ar: +d.ar, v: +d.v });
    if (!namn.has(d.kod)) namn.set(d.kod, d.namn);
  });
  serie.forEach(a => a.sort((x, y) => x.ar - y.ar));
  const grupper = new Map();
  data.grupper.forEach(d => {
    const k = `${d.m}|${d.typ}|${d.kod}|${d.grupp}`;
    if (!grupper.has(k)) grupper.set(k, []);
    grupper.get(k).push({ ar: +d.ar, v: +d.v });
    if (!namn.has(d.kod)) namn.set(d.kod, d.namn);
  });
  grupper.forEach(a => a.sort((x, y) => x.ar - y.ar));
  const kommuner = data.kommuner.length ? data.kommuner.map(k => ({ kod: String(k.kod), namn: k.namn }))
    : [...new Map(data.serie.filter(d => d.niva === "kommun").map(d => [d.kod, { kod: d.kod, namn: d.namn }])).values()];
  kommuner.forEach(k => namn.set(k.kod, k.namn));
  const lan = [...new Set(data.serie.filter(d => d.niva === "lan").map(d => d.kod))];

  const pts = (m, kod) => serie.get(`${m}|${kod}`) || [];
  const varde = (m, kod, ar) => { const p = pts(m, kod).find(q => q.ar === ar); return p ? p.v : null; };
  const gpts = (m, typ, kod, g) => grupper.get(`${m}|${typ}|${kod}|${g}`) || [];
  const gvarde = (m, typ, kod, g, ar) => { const p = gpts(m, typ, kod, g).find(q => q.ar === ar); return p ? p.v : null; };
  // Namn i figurerna: Halland (inte Hallands län) och kommunernas namn
  const visNamn = (kod) => kod === "13" ? "Halland" : namn.get(kod) || kod;
  data._ix = { pts, varde, gpts, gvarde, namn, visNamn, kommuner, lan };
  return data._ix;
}

// Plats bland länen (1 = högst värde; lika värden får samma plats)
function rang(ix, m, ar) {
  const v = ix.lan.map(k => ix.varde(m, k, ar)).filter(x => x != null);
  return { n: v.length, plats: (kod) => { const x = ix.varde(m, kod, ar); return x == null ? null : 1 + v.filter(y => y > x + 1e-9).length; } };
}

// =============================================================================
// MONTERING
// =============================================================================
const filer = new Map();
function hamta(id) {
  if (!filer.has(id)) {
    const lofte = fetch(`../data/forut/${id}.json`).then(r => { if (!r.ok) throw new Error(`${id}.json: ${r.status}`); return r.json(); });
    lofte.catch(() => filer.delete(id));          // nytt försök nästa gång
    filer.set(id, lofte);
  }
  return filer.get(id);
}

// Tom figurram som håller figurens plats (och numret i toc.js) tills den ritats
function skelett() {
  const d = document.createElement("div");
  d.className = "graf-container hlv-graf forut-graf forut-skelett";
  d.setAttribute("aria-busy", "true");
  d.innerHTML = '<div class="graf-header"><div class="graf-title" style="display:none"></div></div>' +
    '<div class="graf-body"><p class="forut-laddar">Diagrammet laddas …</p></div>';
  return d;
}

export function forutMontera(rot = document) {
  const platser = [...rot.querySelectorAll(".forut-figur[data-id]:not([data-forut])")];
  platser.forEach(el => {
    el.dataset.forut = "vantar";
    if (!el.querySelector(":scope > .graf-container")) el.appendChild(skelett());
  });
  const ladda = (el) => {
    if (el.dataset.forut !== "vantar") return;
    el.dataset.forut = "laddar";
    hamta(el.dataset.id)
      .then(data => {
        const fig = forutFigur(data, Object.assign({}, el.dataset));
        const gammal = el.querySelector(":scope > .graf-container");
        if (gammal) gammal.replaceWith(fig); else el.appendChild(fig);
        el.dataset.forut = "klar";
      })
      .catch(err => {
        el.dataset.forut = "fel";
        const p = document.createElement("p");
        p.className = "hlv-fel";
        p.textContent = `Diagrammet kunde inte laddas (${el.dataset.id}, ${el.dataset.vy || "lan"}).`;
        const kropp = el.querySelector(":scope > .forut-skelett .graf-body");
        if (kropp) kropp.replaceChildren(p); else el.appendChild(p);
        console.error("forutFigur", el.dataset.id, el.dataset.vy, err);
      });
  };
  // Figurer i en stängd <details> ritas när den öppnas (innan dess har de ingen bredd)
  const iDetaljer = (el) => { const d = el.closest("details"); return d && !d.open ? d : null; };
  platser.filter(iDetaljer).forEach(el => iDetaljer(el).addEventListener("toggle", function vid() {
    if (this.open) { this.removeEventListener("toggle", vid); ladda(el); }
  }));
  const synliga = platser.filter(el => !iDetaljer(el));
  if (!("IntersectionObserver" in window)) { synliga.forEach(ladda); return; }
  const io = new IntersectionObserver((poster) => {
    poster.forEach(p => { if (p.isIntersecting) { io.unobserve(p.target); ladda(p.target); } });
  }, { rootMargin: "800px 0px" });
  synliga.forEach(el => io.observe(el));
  if (/^#graf-/.test(location.hash)) platser.forEach(ladda);
}

// =============================================================================
// FIGUREN
// =============================================================================
export function forutFigur(data, ds = {}) {
  const ctx = skapaFigur(data, ds);
  const vy = ds.vy || "lan";
  const allaMatt = Object.keys(data.matt);
  const valda = (ds.matt ? String(ds.matt).split(",").map(s => s.trim()).filter(Boolean) : []).filter(m => data.matt[m]);
  const mattIds = valda.length ? valda : allaMatt.slice(0, 1);
  if (!mattIds.length && !["pyramid", "fordelning"].includes(vy)) return tom(ctx, "Det finns inga mått att visa för indikatorn.");
  if (vy === "lan") vyLan(ctx, mattIds);
  else if (vy === "kommun") vyKommun(ctx, mattIds);
  else if (vy === "regso") (mattIds[0] === "omradestyp" ? vyTyp(ctx) : vyRegso(ctx, mattIds));
  else if (vy === "grupp") vyGrupp(ctx, valda, ds.grupp || "kon");
  else if (vy === "pyramid") vyPyramid(ctx);
  else if (vy === "fordelning") vyFordelning(ctx, ds.typ);
  else tom(ctx, `Okänd vy: ${vy}.`);
  return ctx.ram.node();
}

function tom(ctx, text) {
  ctx.ram.svgWrap.append("p").attr("class", "hlv-tom").text(text);
  return ctx.ram.node();
}

// Ramen, reglagen, förklaringen, tabellen och verktygstipset för en figur
function skapaFigur(data, ds) {
  const ram = skapaRam({ title: "", subtitle: "", caption: "" });
  ram.container.classed("hlv-graf", true).classed("forut-graf", true)
    .attr("data-forut-id", data.id).attr("data-forut-vy", ds.vy || "lan");
  const reglage = ram.header.append("div").attr("class", "hlv-reglage forut-reglage");
  const legendEl = ram.body.insert("div", ".graf-svg-container").attr("class", "hlv-legend").style("display", "none");
  const tabellEl = ram.body.append("div").attr("class", "hlv-tabell").style("display", "none");
  const tooltip = skapaTooltip(ram.body);
  const ctx = { data, ix: forbered(data), ram, reglage, legendEl, tabellEl, tooltip,
    tabell: { rubriker: [], rader: [] }, tabellSynlig: false, karta: null, kartTur: 0, filnamn: data.id };
  ctx.stangKarta = () => { ctx.kartTur++; if (ctx.karta) { ctx.karta.forstor(); ctx.karta = null; } };
  ctx.rensa = () => {
    tooltip.dolj();
    ctx.stangKarta();
    ram.svgWrap.selectAll("*").remove();
    ram.controlsLeft.selectAll("*").remove();
    ram.controlsRight.selectAll("*").remove();
    ram.body.selectAll(".graf-meny").remove();
    ram.container.selectAll(".graf-info-panel").remove();
    ram.tools.selectAll("*").remove();
    ram.container.classed("hlv-kartlage", false);
    reglage.selectAll("*").remove();
    legend(ctx, []);
  };
  return ctx;
}

// Växel med aria-pressed (två till fyra lägen)
function vaxel(ctx, etikett, options, aktiv, onSelect) {
  const g = ctx.reglage.append("div").attr("class", "hlv-reglage-grupp");
  if (etikett) g.append("span").attr("class", "hlv-reglage-etikett").attr("aria-hidden", "true").text(etikett);
  const wrap = g.append("div").attr("class", "graf-segment").attr("role", "group").attr("aria-label", etikett || "Välj visning");
  options.forEach((o, i) => wrap.append("button").attr("type", "button")
    .attr("class", "graf-segment-val" + (i === aktiv ? " aktiv" : ""))
    .attr("aria-pressed", i === aktiv ? "true" : "false").text(o)
    .on("click", () => { if (i !== aktiv) onSelect(i); }));
}
// Väljaren Område (Halland eller en kommun) i nedre raden
function omradesValjare(ctx, omraden, kod, onSelect) {
  if (omraden.length < 2) return;
  valPill(ctx.ram.controlsLeft, { label: "Område", options: omraden.map(o => o.namn),
    activeIndex: Math.max(0, omraden.findIndex(o => o.kod === kod)), body: ctx.ram.body,
    onSelect: (i) => onSelect(omraden[i].kod) });
}

// Förklaring ovanför diagrammet (bara när den behövs: paneler, punkter, staplar)
function legend(ctx, poster) {
  const el = ctx.legendEl;
  el.selectAll("*").remove();
  el.style("display", poster.length ? null : "none");
  poster.forEach(p => {
    const s = el.append("span").attr("class", "hlv-legend-post");
    const linje = p.typ === "linje";
    const sv = s.append("svg").attr("width", linje ? 24 : 12).attr("height", 12).attr("aria-hidden", "true").attr("class", "hlv-ikon");
    if (p.typ === "ruta") sv.append("rect").attr("x", 0.5).attr("y", 0.5).attr("width", 11).attr("height", 11).attr("rx", 2)
      .attr("fill", p.farg).attr("stroke", ljusFarg(p.farg) ? FARG.riket : "none").attr("stroke-width", 0.8);
    else if (linje) {
      sv.append("line").attr("x1", 1).attr("x2", 23).attr("y1", 6).attr("y2", 6).attr("stroke", p.farg)
        .attr("stroke-width", p.bredd || 2).attr("stroke-dasharray", p.streck || null);
      if (p.punkt) markor(sv, 12, 6, p.farg, 3.2);
    } else markor(sv, 6, 6, p.farg, p.typ === "ring" ? 4 : 4.2, p.typ === "ring");
    s.append("span").text(p.namn);
  });
}

function sattTabell(ctx, rubriker, rader) {
  ctx.tabell = { rubriker, rader };
  const el = ctx.tabellEl;
  el.selectAll("*").remove();
  const t = el.append("table").attr("class", "hlv-datatabell");
  t.append("caption").attr("class", "visually-hidden").text(ctx.ram.titleEl.text());
  t.append("thead").append("tr").selectAll("th").data(rubriker).join("th").attr("scope", "col").text(d => d);
  t.append("tbody").selectAll("tr").data(rader).join("tr").selectAll("td").data(r => r).join("td").text(d => d ?? "");
  el.style("display", ctx.tabellSynlig ? null : "none");
}

// Källraden ur indikatorfilens tabeller. matt/dels väljer tabellerna; regso och
// åren filtrerar bort tabeller som inte gäller vyn.
function kallrad(ctx, { matt = null, dels = null, regso = false, ar0 = null, ar1 = null } = {}) {
  const { data } = ctx;
  const alla = data.tabeller || [];
  const valda = dels || (matt && data.matt[matt] ? lista(data.matt[matt].tabeller) : null);
  let t = valda ? alla.filter(x => valda.includes(x.del)) : alla.slice();
  if (!t.length) t = alla.slice();
  const arRegso = (x) => /^regso/.test(x.regioner || "");
  if (!dels) { const f = t.filter(x => regso ? arRegso(x) : !arRegso(x)); if (f.length) t = f; }
  if (ar1 != null) {
    const a0 = ar0 ?? ar1;
    const f = t.filter(x => (x.ar_forsta == null || x.ar_forsta <= ar1) && (x.ar_senaste == null || x.ar_senaste >= a0));
    if (f.length) t = f;
  }
  const unika = [...new Map(t.map(x => [x.id, x])).values()];
  const delar = [];
  const scb = unika.filter(x => x.kalla === "scb"), kol = unika.filter(x => x.kalla === "kolada");
  if (scb.length) delar.push(`SCB, Statistikdatabasen, ${scb.length > 1 ? "tabellerna" : "tabell"} ` +
    ochLista(scb.map(x => `${x.id}${x.uppdaterad ? ` (uppdaterad ${datumText(x.uppdaterad)})` : ""}`)));
  if (kol.length) delar.push(`Kolada (RKA), ${kol.length > 1 ? "nyckeltalen" : "nyckeltal"} ${ochLista(kol.map(x => x.id))}`);
  return `Källa: ${delar.join("; ") || data.kalla || "SCB och Kolada"}.${data.hamtat ? ` Hämtat ${datumText(data.hamtat)}.` : ""} Bearbetning: Region Halland.`;
}

function infoHtml(ctx, mi) {
  const tab = [...new Map((ctx.data.tabeller || []).filter(x => !mi || !mi.tabeller.length || mi.tabeller.includes(x.del)).map(x => [x.id, x])).values()];
  return (mi ? `<p><b>${esc(mi.etikett)}</b></p><p>${esc(mi.undertitel)}.</p>` : "") +
    "<p>Registeruppgifter från SCB och Kolada: inga konfidensintervall och inga statistiska tester. Skillnader beskrivs som högre eller lägre.</p>" +
    (tab.length ? `<ul>${tab.map(x => `<li>${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.id)}</a>` : esc(x.id)} ${esc(x.namn)}` +
      `${x.uppdaterad ? `, uppdaterad ${datumText(x.uppdaterad)}` : ""}${x.nasta ? `, nästa publicering ${datumText(x.nasta)}` : ""}.</li>`).join("")}</ul>` : "");
}

// Export (SVG), tabell och CSV. matt: { width, height } som kan ändras efteråt (kartorna)
function verktyg(ctx, svgNode, { W, H, titel, sub, fot, alt, mi = null, matt = null }) {
  ctx.ram.container.selectAll(".graf-info-panel").remove();
  const opt = { title: titel, subtitle: sub, caption: fot, width: W, height: H, logo: LOGO, altText: alt || `${titel}. ${sub}`, info: infoHtml(ctx, mi) };
  if (matt) ["width", "height"].forEach(k => Object.defineProperty(opt, k, { get: () => matt[k], enumerable: true }));
  addExportButton(ctx.ram.container, svgNode, opt);
  const knappar = ctx.ram.tools.select(".graf-tools-knappar");
  knappar.insert("button", ":first-child").attr("type", "button")
    .attr("class", "graf-ikonknapp").attr("aria-label", "Visa som tabell").attr("data-tip", "Visa tabell")
    .attr("aria-pressed", ctx.tabellSynlig ? "true" : "false")
    .html('<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 9.5v10"/></svg>')
    .on("click", function () { ctx.tabellSynlig = !ctx.tabellSynlig; ctx.tabellEl.style("display", ctx.tabellSynlig ? null : "none"); d3.select(this).attr("aria-pressed", String(ctx.tabellSynlig)); });
  knappar.insert("button", ":first-child").attr("type", "button")
    .attr("class", "graf-ikonknapp").attr("aria-label", "Ladda ner data som CSV").attr("data-tip", "Ladda ner data (CSV)")
    .html('<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M8.5 13h7M8.5 16.5h7"/></svg>')
    .on("click", () => laddaNerCsv(ctx));
}
function laddaNerCsv(ctx) {
  const q = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const txt = [ctx.tabell.rubriker, ...ctx.tabell.rader].map(r => r.map(q).join(";")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + txt], { type: "text/csv;charset=utf-8" }));
  a.download = `${ctx.filnamn}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Rubrik, undertitel och källrad på en gång
function texter(ctx, titel, sub, fot) {
  ctx.ram.setTitle(titel);
  ctx.ram.setSubtitle(sub);
  ctx.ram.setCaption(fot);
}

// ── Verktygstipset: bredvid hårkorset eller raden, aldrig över punkterna ──
function placeraTip(ctx, svgNode, W, ruta, lage = "sida") {
  const node = ctx.tooltip.el.node(), body = ctx.ram.body.node();
  const b = body.getBoundingClientRect(), s = svgNode.getBoundingClientRect();
  const c = ctx.ram.container.node().getBoundingClientRect();
  const k = s.width / W, ox = s.left - b.left, oy = s.top - b.top;
  const x0 = ox + ruta.x0 * k, x1 = ox + ruta.x1 * k, y0 = oy + ruta.y0 * k, y1 = oy + ruta.y1 * k;
  const minX = Math.max(c.left, 0) - b.left + 4, maxX = Math.min(c.right, document.documentElement.clientWidth) - b.left - 4;
  node.style.maxWidth = `${Math.round(Math.min(340, Math.max(220, maxX - minX)))}px`;
  const w = node.offsetWidth, h = node.offsetHeight, luft = 16;
  const minY = Math.max(c.top, 0) - b.top + 4, maxY = Math.min(c.bottom, window.innerHeight) - b.top - 4;
  const hoger = x1 + luft, vanster = x0 - luft - w;
  const farH = hoger + w <= maxX, farV = vanster >= minX;
  let left, top;
  if (lage === "sida" && (farH || farV)) {
    left = farH && (!farV || (x0 + x1) / 2 < (minX + maxX) / 2) ? hoger : vanster;
    top = Math.max(minY, Math.min(maxY - h, (y0 + y1) / 2 - h / 2));
  } else {
    left = Math.max(minX, Math.min(maxX - w, (x0 + x1) / 2 - w / 2));
    const ovan = y0 - luft - h, under = y1 + luft;
    top = ovan >= minY || (under + h > maxY && ovan > minY - h / 2) ? ovan : under;
  }
  node.style.left = `${Math.round(left)}px`;
  node.style.top = `${Math.round(top)}px`;
}
function visaTip(ctx, html, svgNode, W, ruta, lage) {
  ctx.tooltip.visa(html, { x: 0, y: 0 });
  placeraTip(ctx, svgNode, W, ruta, lage);
}
// Tipset som liten tabell (hlvFigurs klasser). kol: kolumnrubriker; rader:
// [{ namn, farg, hal, ruta, fokus, celler: [värde, skillnad …] }] (null = "–")
function tipHtml({ rubrik, under = "", kol = [], rader, fot = "" }) {
  const anv = kol.map((k, i) => k != null && rader.some(r => r.celler[i] != null));
  const th = kol.map((k, i) => anv[i] ? `<th${i === 0 ? ' class="hlv-tt-fokus"' : ""}>${esc(k)}</th>` : "").join("");
  const kropp = rader.map(r => `<tr${r.fokus ? ' class="hlv-tt-rad-fokus"' : ""}><td class="hlv-tt-namn">` +
    (r.farg ? `<span class="hlv-tt-prick${r.hal ? " hlv-tt-prick--hal" : ""}${r.ruta ? " hlv-tt-prick--ruta" : ""}" style="--farg:${r.farg}"></span>` : "") +
    `${esc(r.namn)}</td>` + r.celler.map((c, i) => !anv[i] ? "" : c == null ? `<td class="hlv-tt-tom">–</td>`
      : i === 0 ? `<td${r.fokus ? ' class="hlv-tt-fokus"' : ""}><span class="hlv-tt-v">${c}</span></td>` : `<td class="hlv-tt-diff">${c}</td>`).join("") + `</tr>`).join("");
  return `<div class="hlv-tt"><div class="hlv-tt-rubrik"><span class="hlv-tt-ar">${esc(rubrik)}</span>${under ? `<span class="hlv-tt-under">${esc(under)}</span>` : ""}</div>` +
    `<table class="hlv-tt-tabell"><thead><tr><th></th>${th}</tr></thead><tbody>${kropp}</tbody></table>` +
    (fot ? `<div class="hlv-tt-fot">${fot}</div>` : "") + `</div>`;
}
const REGISTER_FOT = "Registeruppgift: inga konfidensintervall.";
// Undertitelns förklaring av lollipop-diagram med riket som bas (ritaLollipop, bas)
const basText = (vR, enh) => vR == null ? "" :
  ` Linjerna utgår från riket, den heldragna lodräta linjen: åt höger för ${enh} över riket och åt vänster för ${enh} under.`;

// =============================================================================
// SKALOR OCH LINJER
// =============================================================================
// Y-skala: anpassad efter värdena (med brytmärke när den inte börjar på 0); nära
// noll tas nollan med
// Domänen följer stödlinjerna: ändarna är jämna steg, så att den översta och den
// nedersta stödlinjen ligger i plotytans kanter. antal = ungefärligt antal steg.
function yDoman(varden, mi, antal = 5) {
  const v = varden.filter(Number.isFinite);
  if (!v.length) return { dom: [0, 1], avkortad: false, steg: 0.2 };
  let lo = d3.min(v), hi = d3.max(v);
  const minSpann = mi.procent ? 4 : Math.max(Math.abs(hi) * 0.08, 5 * 10 ** -mi.dec);
  if (hi - lo < minSpann) { const m = (lo + hi) / 2; lo = m - minSpann / 2; hi = m + minSpann / 2; }
  const sp = hi - lo;
  lo -= sp * 0.12; hi += sp * 0.06;
  if (lo < 0 || lo < hi * 0.3) lo = 0;
  if (mi.procent) hi = Math.min(hi, 100);
  const steg = d3.tickIncrement(lo, hi, antal) > 0 ? d3.tickIncrement(lo, hi, antal) : 1 / -d3.tickIncrement(lo, hi, antal);
  let a = Math.floor(lo / steg + 1e-9) * steg, b = Math.ceil(hi / steg - 1e-9) * steg;
  a = Math.max(0, +a.toFixed(6)); b = +b.toFixed(6);
  if (mi.procent) b = Math.min(b, 100);
  return { dom: [a, b], avkortad: a > 0, steg };
}
// Årtal på x-axeln: jämna steg som får plats, första och sista året alltid med
function xTicks(ar0, ar1, pw, x) {
  if (ar0 === ar1) return [ar0];
  const steg = [1, 2, 5, 10].find(s => (pw / ((ar1 - ar0) / s + 1)) >= 46) || 10;
  const t = [...new Set([ar0, ...d3.range(Math.ceil(ar0 / steg) * steg, ar1 + 1, steg), ar1])].sort((a, b) => a - b);
  return t.filter(a => a === ar0 || a === ar1 || (Math.abs(x(a) - x(ar0)) >= 38 && Math.abs(x(ar1) - x(a)) >= 38));
}
// Dela serien vid saknade år och vid tidsseriebrott
function segmentera(pts, brott = []) {
  const delar = []; let cur = [];
  pts.forEach((q, i) => {
    const f = pts[i - 1];
    if (f && (q.ar - f.ar > 1 || brott.some(b => f.ar < b && q.ar >= b))) { delar.push(cur); cur = []; }
    cur.push(q);
  });
  if (cur.length) delar.push(cur);
  return delar;
}
// Närmast föregående år med värde, utan tidsseriebrott emellan
function foregaende(pts, ar, brott = []) {
  const f = pts.filter(q => q.ar < ar).pop();
  if (!f || brott.some(b => f.ar < b && ar >= b)) return null;
  return f.ar;
}

// Direktetiketter utan överlapp: sorterade efter värde; etiketter som krockar
// bildar en grupp som centreras kring medelvärdet av sina linjeändar.
// poster: [{ ideal, h }] (h = etikettens höjd); sätter e.y (mitten).
function placeraEtiketter(poster, ovre, nedre) {
  const arr = [...poster].sort((a, b) => a.ideal - b.ideal);
  if (!arr.length) return arr;
  let kl = arr.map(e => ({ e: [e], c: e.ideal, h: e.h }));
  const topp = (k) => k.c - k.h / 2;
  const klamra = (k) => { k.c = k.h > nedre - ovre ? ovre + k.h / 2 : Math.max(ovre + k.h / 2, Math.min(nedre - k.h / 2, k.c)); };
  for (let varv = 0; varv < 200; varv++) {
    kl.forEach(klamra);
    const i = kl.findIndex((b, j) => j > 0 && topp(kl[j - 1]) + kl[j - 1].h > topp(b) + 0.01);
    if (i < 0) break;
    const e = [...kl[i - 1].e, ...kl[i].e];
    kl.splice(i - 1, 2, { e, h: kl[i - 1].h + kl[i].h, c: d3.mean(e, q => q.ideal) });
  }
  kl.forEach(k => { let y = topp(k); k.e.forEach(e => { e.y = y + e.h / 2; y += e.h; }); });
  return arr;
}

// Linjediagram: en panel eller små multiplar med delad skala.
// paneler: [{ titel, saknas, serier: [{ namn, farg, bredd, streck, r, punkter: "alla"|"slut"|"inga", lager, fet, ref, pts }] }]
// tip(panel, ar) -> html. Returnerar { svg, W, H, dom, avkortad } eller null.
function ritaLinjer(ctx, { paneler, mi, W = ritW(), tip, brott = [], xDom = null, etiketter = true, alt = "" }) {
  const smal = W < 600;
  const ensam = paneler.length === 1;
  const alla = paneler.flatMap(p => p.serier.flatMap(s => s.pts));
  if (!alla.length) { ctx.ram.svgWrap.append("p").attr("class", "hlv-tom").text("Uppgift saknas."); return null; }
  const ar0 = xDom ? xDom[0] : d3.min(alla, d => d.ar), ar1 = xDom ? xDom[1] : d3.max(alla, d => d.ar);
  const axelText = ensam ? 13 : 12;
  const { dom, avkortad, steg } = yDoman(alla.map(d => d.v), mi, ensam ? 5 : smal ? 3 : 4);
  const ytF = d3.range(Math.round((dom[1] - dom[0]) / steg) + 1).map(i => +(dom[0] + i * steg).toFixed(6));
  const gutter = (smal ? 8 : 12) + (d3.max(ytF, t => matText(mi.tick(t), { size: axelText })) || 20);
  const etStorlek = smal ? 12 : ETIKETT.storlek, etAvst = smal ? 15 : ETIKETT.avstand, etRad = smal ? 13.5 : ETIKETT.rad;

  // Etikettkolumnen till höger (ensamt diagram): så bred som den bredaste etiketten
  let hoger = smal ? 10 : 14, etRader = null;
  if (etiketter && ensam) {
    const maxB = smal ? 104 : 200;
    etRader = new Map(paneler[0].serier.filter(s => s.pts.length).map(s => [s, radbryt(s.namn, maxB, { size: etStorlek, weight: 700 })]));
    const bred = d3.max([...etRader.values()].flat(), r => matText(r, { size: etStorlek, weight: 700 })) || 40;
    hoger = Math.min(maxB, bred) + 28;
  }
  const enhetH = mi.e.axel ? 20 : 0;
  const titelH = ensam ? 0 : 24, xAxelH = 30, radGap = ensam ? 0 : 16;
  const tillg = W - gutter - hoger;
  const gap = smal ? 14 : 22;
  let cols = 1;
  if (!ensam) {
    const minPw = smal ? 130 : 170;
    for (let c = Math.min(3, paneler.length); c >= 1; c--) if ((tillg - (c - 1) * gap) / c >= minPw) { cols = c; break; }
  }
  const rows = Math.ceil(paneler.length / cols);
  const pw = (tillg - (cols - 1) * gap) / cols;
  const ph = ensam ? Math.max(smal ? 250 : 280, Math.min(400, W * 0.46)) : Math.max(smal ? 120 : 140, Math.min(220, pw * 0.68));
  const arEtikett = (i) => i + cols >= paneler.length;
  const radH = titelH + ph + xAxelH + radGap;
  const topp = enhetH + (ensam ? 12 : 4);
  const H = topp + rows * radH - radGap + 2;
  const marg = ar1 > ar0 ? (ar1 - ar0) * 0.02 : 0.5;
  const x = d3.scaleLinear().domain([ar0 - marg, ar1 + marg]).range([0, pw]);
  const y = d3.scaleLinear().domain(dom).range([ph, 0]);
  const yt = ytF;
  const ticks = xTicks(ar0, ar1, pw, x);
  const pxAr = pw / Math.max(1, ar1 - ar0);
  const lager = (s) => s.lager ?? (s.ref ? 0 : 2);

  const svg = ctx.ram.svgWrap.append("svg").attr("class", "graf-svg").attr("viewBox", `0 0 ${W} ${H}`)
    .attr("preserveAspectRatio", "xMidYMid meet").attr("role", "img").attr("aria-label", alt);
  // Enheten ovanför y-axeln (procent står vid siffrorna)
  if (mi.e.axel) svg.append("text").attr("x", 0).attr("y", 13).attr("font-family", TYP.ui).attr("font-size", 12)
    .attr("fill", FARG.ink).text(mi.e.axel);

  paneler.forEach((p, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    const px = gutter + c * (pw + gap), py = topp + r * radH + titelH;
    const g = svg.append("g").attr("transform", `translate(${px},${py})`);
    if (p.titel) svg.append("text").attr("x", px).attr("y", py - 9).attr("font-family", TYP.ui).attr("font-size", 13)
      .attr("font-weight", 700).attr("fill", FARG.ink).text(klipp(p.titel, pw, { size: 13, weight: 700 }));
    // Bara vågräta stödlinjer, streckade; ingen y-axellinje
    yt.forEach(t => g.append("line").attr("x1", 0).attr("x2", pw).attr("y1", y(t)).attr("y2", y(t))
      .attr("stroke", FARG.grid).attr("stroke-width", 0.8).attr("stroke-dasharray", "4,4").attr("shape-rendering", "crispEdges"));
    if (c === 0) {
      yt.forEach(t => g.append("text").attr("x", -10).attr("y", y(t)).attr("dy", "0.32em").attr("text-anchor", "end")
        .attr("font-family", TYP.ui).attr("font-size", axelText).attr("fill", FARG.ink).style("font-variant-numeric", "tabular-nums").text(mi.tick(t)));
      if (avkortad) g.append("path").attr("d", `M-7,${ph - 3} l4,-4 l4,4 l4,-4`).attr("fill", "none").attr("stroke", FARG.ink).attr("stroke-width", 1.1);
    }
    g.append("line").attr("x1", 0).attr("x2", pw).attr("y1", ph).attr("y2", ph).attr("stroke", FARG.axel).attr("shape-rendering", "crispEdges");
    ticks.forEach(a => {
      g.append("line").attr("x1", x(a)).attr("x2", x(a)).attr("y1", ph).attr("y2", ph + 5).attr("stroke", FARG.axel);
      if (!arEtikett(i)) return;
      const ank = ensam ? "middle" : a === ar0 && ticks.length > 1 ? "start" : a === ar1 && ticks.length > 1 ? "end" : "middle";
      const kortAr = pw < 170 && a !== ar0 && a !== ar1;
      g.append("text").attr("x", x(a) + (ank === "start" ? -3 : ank === "end" ? 3 : 0)).attr("y", ph + 19).attr("text-anchor", ank)
        .attr("font-family", TYP.ui).attr("font-size", axelText).attr("fill", FARG.ink).style("font-variant-numeric", "tabular-nums")
        .text(kortAr ? `’${String(a).slice(2)}` : a);
    });
    // Tidsseriebrott: ett diskret lodrätt streck mellan åren
    const b = brott.filter(a => a > ar0 && a <= ar1);
    b.forEach(a => g.append("line").attr("x1", x(a - 0.5)).attr("x2", x(a - 0.5)).attr("y1", 0).attr("y2", ph)
      .attr("stroke", FARG.riket).attr("stroke-width", 1).attr("stroke-dasharray", "2,3"));
    if (i === 0 && b.length) {
      const txt = "Seriebrott";
      const hx = x(b[b.length - 1] - 0.5) + 5, ryms = hx + matText(txt, { size: 11.5 }) <= pw;
      g.append("text").attr("x", ryms ? hx : x(b[0] - 0.5) - 5).attr("y", 11).attr("text-anchor", ryms ? "start" : "end")
        .attr("font-family", TYP.ui).attr("font-size", 11.5).attr("fill", FARG.ink).text(txt);
    }
    if (p.saknas || !p.serier.some(s => !s.ref && s.pts.length))
      g.append("text").attr("x", pw / 2).attr("y", ph / 2).attr("text-anchor", "middle").attr("font-family", TYP.ui)
        .attr("font-size", 12).attr("fill", FARG.ink).text("Uppgift saknas");

    // Linjer: referens först, fokus överst
    const ordn = [...p.serier].filter(s => s.pts.length).sort((a, b2) => lager(a) - lager(b2));
    ordn.forEach(s => segmentera(s.pts, brott).forEach(del => {
      if (del.length > 1) g.append("path").datum(del).attr("fill", "none").attr("stroke", s.farg).attr("stroke-width", s.bredd)
        .attr("stroke-linejoin", "round").attr("stroke-linecap", s.streck ? "butt" : "round").attr("stroke-dasharray", s.streck || null)
        .attr("d", d3.line().x(q => x(q.ar)).y(q => y(q.v)));
    }));
    // Punkter: varje år när åren ligger glest, annars slutpunkten (och ensamma värden).
    // Små multiplar får bara slutpunkter, utom när serien har få år.
    const glest = pxAr >= (ensam ? 15 : 30);
    ordn.filter(s => s.punkter !== "inga").forEach(s => {
      const sista = s.pts[s.pts.length - 1];
      const ensamma = segmentera(s.pts, brott).filter(d => d.length === 1).flat();
      const visa = s.punkter === "alla" && glest ? s.pts : [...new Set([...ensamma, sista])];
      visa.forEach(q => markor(g, x(q.ar), y(q.v), s.farg, q === sista ? s.r * 1.3 : s.r));
    });

    // Direktetiketter vid linjeslutet (ensamt diagram)
    if (etRader) {
      const poster = ordn.map(s => {
        const q = s.pts[s.pts.length - 1], rader = etRader.get(s) || [s.namn];
        return { s, rader, x: x(q.ar), ideal: y(q.v), h: etAvst + (rader.length - 1) * etRad };
      });
      placeraEtiketter(poster, -topp + 4, ph + 12);
      const lx = Math.max((d3.max(poster, e => e.x) || pw) + 22, pw + 10);
      const et = g.append("g").attr("class", "forut-etiketter");
      poster.forEach(e => {
        const x0 = e.x + (e.s.punkter === "inga" ? 2 : e.s.r * 1.3 + 3);
        et.append("path").attr("d", `M${x0},${e.ideal}H${lx - 9}V${e.y}H${lx - 3}`)
          .attr("fill", "none").attr("stroke", FARG.hake).attr("stroke-width", 0.6);
        const t = et.append("text").attr("font-family", TYP.ui).attr("font-size", etStorlek)
          .attr("font-weight", e.s.fet ? 700 : 400).attr("fill", etikettFarg(e.s.farg, e.s.ref));
        const y0 = e.y - (e.rader.length - 1) * etRad / 2;
        e.rader.forEach((rad, k) => t.append("tspan").attr("x", lx).attr("y", y0 + k * etRad).attr("dy", "0.35em").text(rad));
      });
    }

    // Hårkors och verktygstips bara i den här panelen
    const arLista = [...new Set(p.serier.flatMap(s => s.pts.map(q => q.ar)))].sort((a, b2) => a - b2);
    if (!arLista.length || !tip) return;
    const hair = g.append("line").attr("y1", -4).attr("y2", ph).attr("stroke", FARG.riket).attr("stroke-width", 1)
      .attr("pointer-events", "none").style("display", "none");
    const fokus = g.append("g").attr("pointer-events", "none");
    const visa = (event) => {
      const [mx] = d3.pointer(event);
      const ar = arLista.reduce((bb, a) => Math.abs(x(a) - mx) < Math.abs(x(bb) - mx) ? a : bb, arLista[0]);
      hair.style("display", null).attr("x1", x(ar)).attr("x2", x(ar));
      fokus.selectAll("*").remove();
      ordn.forEach(s => { const q = s.pts.find(d => d.ar === ar); if (q) markor(fokus, x(ar), y(q.v), s.farg, s.ref ? 3 : s.r + 1.6); });
      visaTip(ctx, tip(p, ar), svg.node(), W, { x0: px + x(ar), x1: px + x(ar), y0: py, y1: py + ph }, "sida");
    };
    g.append("rect").attr("class", "forut-fang").attr("x", -6).attr("y", -4).attr("width", pw + 12).attr("height", ph + 8)
      .attr("fill", "transparent").style("cursor", "crosshair")
      .on("pointermove", visa).on("pointerdown", visa)
      .on("pointerleave", () => { hair.style("display", "none"); fokus.selectAll("*").remove(); ctx.tooltip.dolj(); });
  });
  return { svg, W, H, dom, avkortad };
}

// Liggande lollipop (som i kompetensrapporten, lollipopRader.js): en rad per län, kommun,
// område eller grupp. Etiketten står vänsterställd, en stam går från basen till värdet, punkten
// är rund med vit ring och värdet står direkt efter punkten.
//   – Utan bas börjar axeln på noll och stammen går från noll, så att dess längd är värdet.
//   – Med bas (riket) går stammen från rikets linje: åt höger för värden över riket och åt
//     vänster för värden under, så att dess längd är skillnaden mot riket (som stem: "ref" i
//     kompetensrapporten). Axeln omsluter då värdena, eftersom länen ofta ligger inom några
//     procentenheter, och värdet står på den sida av punkten som vetter bort från linjen.
// Har raderna en jämförelse (jmf, grupperna) står den som en ihålig ring på raden och värdena i
// en kolumn till höger, så att ringen inte skymmer dem.
// Täta rader (radH under 22, områdena) får smalare stam, mindre punkt och inga skiljelinjer.
// rader: [{ etikett, v, farg, fet, stor, jmf, rubrik }] (rubrik = gruppens rubrikrad)
// refs: lodräta referenslinjer [{ namn, v, farg, streck, bas }], ovanpå stammarna men under
// punkterna; den med bas: true är basens linje och ritas heldragen med vit kant
function ritaLollipop(ctx, { rader, mi, W = ritW(), refs = [], tip, radH = 30, alt = "", bas = null }) {
  const smal = W < 600, tat = radH < 22;
  const data = rader.filter(r => !r.rubrik && r.v != null);
  if (!data.length) { ctx.ram.svgWrap.append("p").attr("class", "hlv-tom").text("Uppgift saknas."); return null; }
  const etStil = { size: smal || tat ? 12 : 13, weight: 400 }, fetStil = { ...etStil, weight: 700 };
  const vStil = { size: tat ? 11.5 : 12, weight: tat ? 500 : 600 }, vFet = { ...vStil, weight: 700 };
  const pr = tat ? 4.2 : 6;                     // punktens radie
  const maxEt = smal ? 122 : 230;
  const etW = Math.min(maxEt, d3.max(data, r => matText(r.etikett, r.fet ? fetStil : etStil)) || 60);
  const harJmf = data.some(r => r.jmf != null);
  const vardeW = (d3.max(data, r => matText(mi.fmtE(r.v), vFet)) || 30) + pr + 12;
  const giltigaRefs = refs.filter(r => r.v != null && Number.isFinite(r.v));
  const medBas = bas != null && Number.isFinite(bas);
  const b0 = medBas ? bas : 0;
  // x-skalan: från noll, eller med bas omsluten kring värdena och basen
  const varden = [...data.flatMap(r => [r.v, r.jmf]), ...giltigaRefs.map(r => r.v), b0].filter(v => v != null && Number.isFinite(v));
  let lo = d3.min(varden), hi = d3.max(varden);
  if (medBas) {
    const sp = Math.max(hi - lo, mi.procent ? 2 : Math.abs(hi) * 0.04 || 1);
    lo -= sp * 0.06; hi += sp * 0.06;
    if (lo >= 0 && lo < hi * 0.2) lo = 0;
    if (mi.procent) { lo = Math.max(0, lo); hi = Math.min(100, hi); }
  } else { lo = Math.min(0, lo); hi = Math.max(0, hi); }
  // Värden under basen har sitt värde till vänster om punkten, och då behövs plats för det
  const vanster = !harJmf && data.some(r => r.v < b0);
  const mL = etW + 16 + (vanster ? vardeW : 0), mR = vardeW;
  const x = d3.scaleLinear().domain([lo, hi > lo ? hi : lo + 1]).nice(smal ? 4 : 5).range([mL, W - mR]);
  if (mi.procent && x.domain()[1] > 100) x.domain([x.domain()[0], 100]);
  const harNeg = !medBas && lo < 0;
  const x0 = x(b0);
  // Referensernas etiketter ovanför diagrammet, på egna rader när de krockar
  const refStil = { size: 12, weight: 700 };
  const refPos = [];
  giltigaRefs.forEach(r => {
    const txt = `${r.namn} ${mi.fmtE(r.v)}`, w = matText(txt, refStil);
    const cx = Math.max(mL + w / 2, Math.min(W - mR - w / 2 + mR - 4, x(r.v)));
    let rad = 0;
    while (refPos.some(q => q.rad === rad && Math.abs(q.cx - cx) < (q.w + w) / 2 + 10)) rad++;
    refPos.push({ r, txt, w, cx, rad });
  });
  const refRader = refPos.length ? d3.max(refPos, q => q.rad) + 1 : 0;
  const mT = 8 + refRader * 16 + (refRader ? 8 : 0), mB = 30;
  let yy = mT;
  const pos = rader.map((r, i) => {
    if (r.rubrik) { const y0 = yy + (i ? 8 : 0); yy = y0 + 24; return { r, y: y0 + 16 }; }
    const y = yy + radH / 2; yy += radH;
    return { r, y, forst: i === 0 || !!rader[i - 1].rubrik };
  });
  const H = yy + mB;
  const svg = ctx.ram.svgWrap.append("svg").attr("class", "graf-svg").attr("viewBox", `0 0 ${W} ${H}`)
    .attr("preserveAspectRatio", "xMidYMid meet").attr("role", "img").attr("aria-label", alt);
  // Lager: markering, stödlinjer, stammar, referenslinjer, punkter och text
  const hoverG = svg.append("g"), gGrid = svg.append("g"), gStam = svg.append("g"), gRef = svg.append("g"), gRad = svg.append("g");
  x.ticks(smal ? 3 : 5).forEach(t => {   // färre axeltal på smal skärm, så att de inte står tätt
    gGrid.append("line").attr("x1", x(t)).attr("x2", x(t)).attr("y1", mT - 4).attr("y2", H - mB + 4)
      .attr("stroke", FARG.grid).attr("stroke-width", 0.8).attr("stroke-dasharray", "4,4");
    gGrid.append("text").attr("x", x(t)).attr("y", H - 10).attr("text-anchor", "middle").attr("font-family", TYP.ui)
      .attr("font-size", 13).attr("fill", FARG.ink).style("font-variant-numeric", "tabular-nums").text(mi.tick(t));
  });
  // Nollinjen heldragen när värdena går åt båda hållen
  if (harNeg) gGrid.append("line").attr("x1", x0).attr("x2", x0).attr("y1", mT - 4).attr("y2", H - mB + 4)
    .attr("stroke", FARG.axel).attr("stroke-width", 1);
  // Referenslinjerna börjar under etiketterna, så att ingen linje korsar en etikett;
  // etiketten står centrerad över sin linje (rad för rad när de krockar)
  refPos.forEach(q => {
    const ly = 8 + q.rad * 16 + 2, xv = x(q.r.v);
    // Basens linje heldragen med vit kant där den skär stammarna
    if (q.r.bas) gRef.append("line").attr("x1", xv).attr("x2", xv).attr("y1", mT - 4).attr("y2", H - mB + 4)
      .attr("stroke", "#FFFFFF").attr("stroke-width", 5);
    gRef.append("line").attr("x1", xv).attr("x2", xv).attr("y1", mT - 4).attr("y2", H - mB + 4)
      .attr("stroke", q.r.farg).attr("stroke-width", q.r.bas ? 2.2 : 1.4).attr("stroke-dasharray", q.r.bas ? null : q.r.streck || null);
    gRef.append("text").attr("x", q.cx).attr("y", ly).attr("text-anchor", "middle").attr("font-family", TYP.ui)
      .attr("font-size", 12).attr("font-weight", 700).attr("fill", etikettFarg(q.r.farg)).style("font-variant-numeric", "tabular-nums").text(q.txt);
  });
  pos.forEach(({ r, y, forst }) => {
    if (r.rubrik) {
      gRad.append("text").attr("x", 0).attr("y", y).attr("font-family", TYP.ui).attr("font-size", 13).attr("font-weight", 700)
        .attr("fill", FARG.ink).text(r.etikett);
      return;
    }
    const bak = hoverG.append("rect").attr("x", 0).attr("y", y - radH / 2).attr("width", W).attr("height", radH).attr("rx", 4).attr("fill", "transparent");
    // Hårlinje mellan raderna (inte i täta diagram och inte före gruppens första rad)
    if (!tat && !forst) gGrid.append("line").attr("x1", 0).attr("x2", W).attr("y1", y - radH / 2).attr("y2", y - radH / 2)
      .attr("stroke", "#EBEBEB").attr("stroke-width", 1);
    gRad.append("text").attr("x", 0).attr("y", y).attr("dy", "0.35em").attr("text-anchor", "start").attr("font-family", TYP.ui)
      .attr("font-size", etStil.size).attr("font-weight", r.fet ? 700 : 400).attr("fill", r.fet ? textFarg(r.farg) : FARG.ink)
      .text(klipp(r.etikett, etW, r.fet ? fetStil : etStil));
    if (r.v == null) {
      gRad.append("text").attr("x", mL + 4).attr("y", y).attr("dy", "0.35em").attr("font-family", TYP.ui).attr("font-size", 12).text("Uppgift saknas");
      return;
    }
    // Stammen från basen; ljusa färger (områdestyp 3) får en mörkare stam för att synas
    const xv = x(r.v), neg = r.v < b0;
    gStam.append("line").attr("x1", x0).attr("x2", xv).attr("y1", y).attr("y2", y)
      .attr("stroke", ljusFarg(r.farg) ? d3.color(r.farg).darker(0.7).formatHex() : r.farg)
      .attr("stroke-width", tat ? 1.8 : 2.6).attr("stroke-linecap", "round");
    if (r.jmf != null) markor(gRad, x(r.jmf), y, FARG.riket, pr - 0.8, true).attr("stroke-width", 1.8);
    const rp = r.stor ? pr + 1.5 : pr;
    const punkt = markor(gRad, xv, y, r.farg, rp);
    if (!ljusFarg(r.farg)) punkt.attr("stroke-width", tat ? 1.5 : 2);
    // Värdet direkt efter punkten, eller i en kolumn till höger när raden har en jämförelse
    const vx = harJmf ? W - mR + 12 : xv + (neg ? -(rp + 6) : rp + 6);
    gRad.append("text").attr("x", vx).attr("y", y).attr("dy", "0.35em").attr("text-anchor", !harJmf && neg ? "end" : "start")
      .attr("font-family", TYP.ui).attr("font-size", vStil.size).attr("font-weight", r.fet ? 700 : vStil.weight)
      .attr("fill", FARG.ink).attr("stroke", "#FFFFFF").attr("stroke-width", 3).attr("paint-order", "stroke")   // vit kant över referenslinjerna
      .style("font-variant-numeric", "tabular-nums").text(mi.fmtE(r.v));
    if (tip) svg.append("rect").attr("x", 0).attr("y", y - radH / 2).attr("width", W).attr("height", radH).attr("fill", "transparent")
      .on("pointermove pointerdown", () => {
        bak.attr("fill", FARG.hover); punkt.attr("r", rp + 2);
        visaTip(ctx, tip(r), svg.node(), W, { x0: mL, x1: W - mR, y0: y - radH / 2, y1: y + radH / 2 }, "ovanunder");
      })
      .on("pointerleave", () => { bak.attr("fill", "transparent"); punkt.attr("r", rp); ctx.tooltip.dolj(); });
  });
  return { svg, W, H };
}

// =============================================================================
// VY: LAN — över tid och bland länen
// =============================================================================
function vyLan(ctx, mattIds) {
  const st = { lage: "tid", m: mattIds[0] };
  function rita() {
    ctx.rensa();
    const mi = mattInfo(ctx.data, st.m);
    vaxel(ctx, "Visa", ["Över tid", "Bland länen"], st.lage === "tid" ? 0 : 1, (i) => { st.lage = i ? "lan" : "tid"; rita(); });
    if (mattIds.length > 1) vaxel(ctx, "Mått", mattIds.map(m => mattInfo(ctx.data, m).kort), mattIds.indexOf(st.m), (i) => { st.m = mattIds[i]; rita(); });
    ctx.filnamn = `${ctx.data.id}-${st.m}-${st.lage === "tid" ? "over-tid" : "lanen"}`;
    if (st.lage === "tid") lanTid(ctx, mi); else lanLanen(ctx, mi);
  }
  rita();
}

function lanTid(ctx, mi) {
  const { data, ix } = ctx;
  const h = ix.pts(mi.id, "13"), rk = ix.pts(mi.id, "00"), o = ix.pts(mi.id, "00X");
  if (!h.length && !rk.length) return tom(ctx, "Uppgift saknas för Halland och riket.");
  // Från det första året med uppgift för Halland (länen); riket kan ha längre serie
  const start = h.length ? h[0].ar : rk[0].ar;
  const fran = (p) => p.filter(q => q.ar >= start);
  const serier = [
    o.length ? { kod: "00X", namn: "Län utanför storstadslänen", farg: FARG.ovriga, bredd: LINJE.ovriga, streck: LINJE.streck, r: 2.6, punkter: "slut", lager: 1, pts: fran(o) } : null,
    rk.length ? { kod: "00", namn: "Riket", farg: FARG.riket, bredd: LINJE.riket, r: 2.8, punkter: "alla", lager: 2, pts: fran(rk) } : null,
    h.length ? { kod: "13", namn: "Halland", farg: FARG.halland, bredd: LINJE.halland, r: 3.2, punkter: "alla", lager: 3, fet: true, pts: h } : null
  ].filter(s => s && s.pts.length);
  const brott = data.brott.filter(b => b.m === mi.id);
  const brottAr = brott.map(b => +b.ar);
  const alla = serier.flatMap(s => s.pts);
  const ar0 = d3.min(alla, d => d.ar), ar1 = d3.max(alla, d => d.ar);
  const tip = (p, ar) => {
    const ref = serier.find(s => s.kod === "13") || serier[serier.length - 1];
    const fore = foregaende(ref.pts, ar, brottAr);
    const vR = ix.varde(mi.id, "00", ar);
    const rad = (s) => {
      const v = ix.varde(mi.id, s.kod, ar), vf = fore != null ? ix.varde(mi.id, s.kod, fore) : null;
      return { namn: s.namn, farg: s.farg, fokus: s.kod === "13",
        celler: [v == null ? null : mi.fmtE(v), s.kod !== "00" && v != null && vR != null ? mi.fmtD(v - vR) : null, v != null && vf != null ? mi.fmtD(v - vf) : null] };
    };
    const rg = rang(ix, mi.id, ar), plats = rg.plats("13");
    const b = brott.find(x => +x.ar === ar);
    return tipHtml({ rubrik: String(ar), under: mi.kort, kol: ["Värde", "Mot riket", fore != null ? `Sedan ${fore}` : null],
      rader: [...serier].reverse().map(rad),
      fot: [`Skillnader i ${mi.e.diff}.`, plats ? `Halland har plats ${plats} av ${rg.n} bland länen (1 = högst värde).` : null,
        b ? esc(b.text) : null, REGISTER_FOT].filter(Boolean).join(" ") });
  };
  const titel = `${mi.etikett}, Halland och riket ${ar0}–${ar1}`;
  const sista = (s) => s.pts[s.pts.length - 1];
  const alt = `Linjediagram: ${titel}. ` + serier.map(s => `${s.namn} ${mi.fmtE(sista(s).v)} (${sista(s).ar})`).join(", ") + ".";
  ctx.ram.setTitle(titel);
  const res = ritaLinjer(ctx, { paneler: [{ serier }], mi, tip, brott: brottAr, alt });
  if (!res) return;
  const sub = `${mi.undertitel}.` + (o.length ? ` Den streckade linjen är ${OVRIGA_TEXT}.` : "") +
    (res.avkortad ? ` Y-axeln börjar på ${mi.tick(res.dom[0])}.` : "");
  const hSista = h.length ? sista({ pts: h }).ar : null, rSista = rk.length ? sista({ pts: rk }).ar : null;
  const fot = [kallrad(ctx, { matt: mi.id, ar0, ar1 }),
    brott.filter(b => b.ar > ar0 && b.ar <= ar1).map(b => `Seriebrott (lodrätt streck): ${b.text}`).join(" ") || null,
    rk.length && rk[0].ar < start ? `Riket har uppgifter från ${rk[0].ar}; figuren börjar ${start}, det första året med uppgift för länen.` : null,
    hSista && rSista && rSista > hSista ? `Länens uppgifter finns till och med ${hSista}, rikets till och med ${rSista}.` : null
  ].filter(Boolean).join(" ");
  texter(ctx, titel, sub, fot);
  const arLista = [...new Set(alla.map(d => d.ar))].sort((a, b) => a - b);
  sattTabell(ctx, ["År", ...[...serier].reverse().map(s => s.namn)],
    arLista.map(a => [a, ...[...serier].reverse().map(s => { const v = ix.varde(mi.id, s.kod, a); return v == null ? "" : mi.fmt(v); })]));
  verktyg(ctx, res.svg.node(), { W: res.W, H: res.H, titel, sub, fot, alt, mi });
}

function lanLanen(ctx, mi) {
  const { ix } = ctx;
  const arLista = [...new Set(ix.lan.flatMap(k => ix.pts(mi.id, k).map(q => q.ar)))];
  if (!arLista.length) return tom(ctx, "Uppgift saknas för länen.");
  const antal = (a) => ix.lan.filter(k => ix.varde(mi.id, k, a) != null).length;
  const maxN = d3.max(arLista, antal);
  const ar = d3.max(arLista.filter(a => antal(a) === maxN));
  const smal = ritW() < 600;
  const rg = rang(ix, mi.id, ar);
  const rader = ix.lan.map(k => ({ kod: k, namn: ix.namn.get(k), v: ix.varde(mi.id, k, ar) })).filter(r => r.v != null)
    .sort((a, b) => b.v - a.v || a.namn.localeCompare(b.namn, "sv"))
    .map(r => ({ ...r, etikett: smal ? kortLan(r.namn) : r.namn, farg: r.kod === "13" ? FARG.halland : FARG.lan, fet: r.kod === "13", stor: r.kod === "13" }));
  const vR = ix.varde(mi.id, "00", ar), vO = ix.varde(mi.id, "00X", ar), vH = ix.varde(mi.id, "13", ar);
  const refs = [{ namn: "Riket", v: vR, farg: FARG.riket, bas: true }];
  if (vO != null) refs.push({ namn: smal ? "Utanför storstadslänen" : "Län utanför storstadslänen", v: vO, farg: FARG.ovriga, streck: "4,3" });
  const tip = (r) => tipHtml({ rubrik: r.namn, under: String(ar), kol: ["Värde", "Skillnad"],
    rader: [
      { namn: r.namn, farg: r.farg, fokus: true, celler: [mi.fmtE(r.v), null] },
      r.kod !== "13" && vH != null ? { namn: "Halland", farg: FARG.halland, celler: [mi.fmtE(vH), mi.fmtD(r.v - vH)] } : null,
      vR != null ? { namn: "Riket", farg: FARG.riket, celler: [mi.fmtE(vR), mi.fmtD(r.v - vR)] } : null,
      vO != null ? { namn: "Län utanför storstadslänen", farg: FARG.ovriga, celler: [mi.fmtE(vO), mi.fmtD(r.v - vO)] } : null
    ].filter(Boolean),
    fot: `Plats ${rg.plats(r.kod)} av ${rg.n} bland länen (1 = högst värde). Skillnad: ${r.namn} jämfört med raden, i ${mi.e.diff}. ${REGISTER_FOT}` });
  const titel = `${mi.etikett} i länen ${ar}`;
  const alt = `Lollipopdiagram: ${titel}. ` + rader.map(r => `${r.namn} ${mi.fmtE(r.v)}`).join(", ") + `. Riket ${mi.fmtE(vR)}.`;
  ctx.ram.setTitle(titel);
  const res = ritaLollipop(ctx, { rader, mi, refs, tip, radH: smal ? 24 : 26, alt, bas: vR });
  if (!res) return;
  const sub = `${mi.undertitel}, ${ar}. Länen är sorterade efter värde och Halland är markerat.` + basText(vR, "län") +
    (vO != null ? ` Den streckade linjen är ${OVRIGA_TEXT}.` : "") +
    (mi.procent && mi.dec === 0 ? " SCB redovisar andelen i hela procent, så flera län kan ha samma värde." : "");
  const fot = kallrad(ctx, { matt: mi.id, ar0: ar, ar1: ar }) + (rader.length < 21 ? ` Uppgift saknas för ${21 - rader.length} län ${ar}.` : "");
  texter(ctx, titel, sub, fot);
  sattTabell(ctx, ["Län", `Värde ${ar}`, "Plats"], [...rader.map(r => [r.namn, mi.fmt(r.v), rg.plats(r.kod)]),
    ["Riket", mi.fmt(vR), ""], ...(vO != null ? [["Län utanför storstadslänen", mi.fmt(vO), ""]] : [])]);
  verktyg(ctx, res.svg.node(), { W: res.W, H: res.H, titel, sub, fot, alt, mi });
}

// =============================================================================
// VY: KOMMUN — diagram, över tid och karta
// =============================================================================
function vyKommun(ctx, mattIds) {
  const st = { lage: "diagram", m: mattIds[0] };
  const lagen = ["diagram", "tid", "karta"];
  function rita() {
    ctx.rensa();
    const mi = mattInfo(ctx.data, st.m);
    vaxel(ctx, "Visa", ["Diagram", "Över tid", "Karta"], lagen.indexOf(st.lage), (i) => { st.lage = lagen[i]; rita(); });
    if (mattIds.length > 1) vaxel(ctx, "Mått", mattIds.map(m => mattInfo(ctx.data, m).kort), mattIds.indexOf(st.m), (i) => { st.m = mattIds[i]; rita(); });
    ctx.filnamn = `${ctx.data.id}-${st.m}-kommuner-${st.lage}`;
    if (st.lage === "diagram") kommunDiagram(ctx, mi);
    else if (st.lage === "tid") kommunTid(ctx, mi);
    else kommunKarta(ctx, mi);
  }
  rita();
}

// Senaste året där alla kommuner har värde (annars året där flest har det)
function kommunAr(ix, m) {
  const kom = ix.kommuner.map(k => k.kod);
  const arLista = [...new Set(kom.flatMap(k => ix.pts(m, k).map(q => q.ar)))];
  if (!arLista.length) return null;
  const antal = (a) => kom.filter(k => ix.varde(m, k, a) != null).length;
  const maxN = d3.max(arLista, antal);
  const ar = d3.max(arLista.filter(a => antal(a) === maxN));
  const senast = d3.max(arLista);
  const saknas = senast > ar ? kom.filter(k => ix.varde(m, k, senast) == null).map(k => ix.namn.get(k)) : [];
  return { ar, senast, saknas, saknasNu: kom.filter(k => ix.varde(m, k, ar) == null).map(k => ix.namn.get(k)) };
}
function kommunFot(ka) {
  return [ka.saknas.length ? `Uppgift för ${ka.senast} saknas för ${ochLista(ka.saknas)}; figuren visar ${ka.ar}.` : null,
    ka.saknasNu.length ? `Uppgift saknas för ${ochLista(ka.saknasNu)} ${ka.ar}.` : null].filter(Boolean).join(" ");
}

function kommunDiagram(ctx, mi) {
  const { ix } = ctx;
  const ka = kommunAr(ix, mi.id);
  if (!ka) return tom(ctx, "Uppgift saknas för kommunerna.");
  const { ar } = ka;
  const vH = ix.varde(mi.id, "13", ar), vR = ix.varde(mi.id, "00", ar);
  const rader = ix.kommuner.map(k => ({ kod: k.kod, namn: k.namn, etikett: k.namn, v: ix.varde(mi.id, k.kod, ar), farg: FARG.halland }))
    .filter(r => r.v != null).sort((a, b) => b.v - a.v);
  const tip = (r) => {
    const pts = ix.pts(mi.id, r.kod), fore = foregaende(pts, ar), vf = fore != null ? ix.varde(mi.id, r.kod, fore) : null;
    return tipHtml({ rubrik: r.namn, under: String(ar), kol: ["Värde", "Skillnad"],
      rader: [{ namn: r.namn, farg: FARG.halland, fokus: true, celler: [mi.fmtE(r.v), null] },
        vH != null ? { namn: "Halland", farg: FARG.halland, hal: true, celler: [mi.fmtE(vH), mi.fmtD(r.v - vH)] } : null,
        vR != null ? { namn: "Riket", farg: FARG.riket, celler: [mi.fmtE(vR), mi.fmtD(r.v - vR)] } : null].filter(Boolean),
      fot: [`Skillnad: ${r.namn} jämfört med Halland och riket, i ${mi.e.diff}.`,
        vf != null ? `Förändring sedan ${fore}: ${mi.fmtD(r.v - vf)} ${mi.e.diff}.` : null, REGISTER_FOT].filter(Boolean).join(" ") });
  };
  const titel = `${mi.etikett} i Hallands kommuner ${ar}`;
  const alt = `Lollipopdiagram: ${titel}. ` + rader.map(r => `${r.namn} ${mi.fmtE(r.v)}`).join(", ") + `. Halland ${mi.fmtE(vH)}, riket ${mi.fmtE(vR)}.`;
  ctx.ram.setTitle(titel);
  const res = ritaLollipop(ctx, { rader, mi, tip, radH: 34, alt, bas: vR,
    refs: [{ namn: "Halland", v: vH, farg: FARG.halland, streck: "4,3" }, { namn: "Riket", v: vR, farg: FARG.riket, bas: true }] });
  if (!res) return;
  const sub = `${mi.undertitel}, ${ar}. Kommunerna är sorterade efter värde.` + basText(vR, "kommuner") +
    (vH != null ? " Den streckade linjen är Halland." : "");
  const fot = [kallrad(ctx, { matt: mi.id, ar0: ar, ar1: ar }), kommunFot(ka)].filter(Boolean).join(" ");
  texter(ctx, titel, sub, fot);
  sattTabell(ctx, ["Område", `Värde ${ar}`], [...rader.map(r => [r.namn, mi.fmt(r.v)]), ["Halland", mi.fmt(vH)], ["Riket", mi.fmt(vR)]]);
  verktyg(ctx, res.svg.node(), { W: res.W, H: res.H, titel, sub, fot, alt, mi });
}

function kommunTid(ctx, mi) {
  const { ix } = ctx;
  const h = ix.pts(mi.id, "13");
  const start = h.length ? h[0].ar : null;
  const fran = (p) => start == null ? p : p.filter(q => q.ar >= start);
  const paneler = ix.kommuner.map(k => ({ titel: k.namn, kod: k.kod, serier: [
    { namn: "Halland", farg: FARG.riket, bredd: LINJE.ref, r: 0, punkter: "inga", lager: 0, ref: true, pts: h },
    { namn: k.namn, farg: FARG.halland, bredd: 1.8, r: 2.8, punkter: "alla", lager: 3, fet: true, pts: fran(ix.pts(mi.id, k.kod)) }] }));
  const alla = paneler.flatMap(p => p.serier.flatMap(s => s.pts));
  if (!alla.length) return tom(ctx, "Uppgift saknas för kommunerna.");
  const ar0 = d3.min(alla, d => d.ar), ar1 = d3.max(alla, d => d.ar);
  const brottAr = ctx.data.brott.filter(b => b.m === mi.id).map(b => +b.ar);
  const tip = (p, ar) => {
    const pts = ix.pts(mi.id, p.kod), fore = foregaende(pts, ar, brottAr);
    const v = ix.varde(mi.id, p.kod, ar);
    const rad = (kod, namn, farg, fokus, hal) => {
      const x = ix.varde(mi.id, kod, ar), xf = fore != null ? ix.varde(mi.id, kod, fore) : null;
      return { namn, farg, fokus, hal, celler: [x == null ? null : mi.fmtE(x), !fokus && x != null && v != null ? mi.fmtD(v - x) : null, x != null && xf != null ? mi.fmtD(x - xf) : null] };
    };
    return tipHtml({ rubrik: String(ar), under: p.titel, kol: ["Värde", "Skillnad", fore != null ? `Sedan ${fore}` : null],
      rader: [rad(p.kod, p.titel, FARG.halland, true), rad("13", "Halland", FARG.riket, false), rad("00", "Riket", FARG.riket, false, true)],
      fot: `Skillnad: ${p.titel} jämfört med raden, i ${mi.e.diff}. ${REGISTER_FOT}` });
  };
  const titel = `${mi.etikett} i Hallands kommuner ${ar0}–${ar1}`;
  const alt = `Små multiplar: ${titel}, en panel per kommun med Halland som jämförelse.`;
  ctx.ram.setTitle(titel);
  legend(ctx, [{ typ: "linje", farg: FARG.halland, bredd: 1.8, punkt: true, namn: "Kommunen" }, { typ: "linje", farg: FARG.riket, bredd: LINJE.ref, namn: "Halland" }]);
  const res = ritaLinjer(ctx, { paneler, mi, tip, brott: brottAr, xDom: [ar0, ar1], alt });
  if (!res) return;
  const sub = `${mi.undertitel}. En panel per kommun, norr till söder; den grå linjen är Halland.` +
    (res.avkortad ? ` Y-axeln börjar på ${mi.tick(res.dom[0])}.` : "");
  const brott = ctx.data.brott.filter(b => b.m === mi.id && b.ar > ar0 && b.ar <= ar1);
  const fot = [kallrad(ctx, { matt: mi.id, ar0, ar1 }), brott.map(b => `Seriebrott (lodrätt streck): ${b.text}`).join(" ") || null].filter(Boolean).join(" ");
  texter(ctx, titel, sub, fot);
  const arLista = [...new Set(alla.map(d => d.ar))].sort((a, b) => a - b);
  sattTabell(ctx, ["År", ...ix.kommuner.map(k => k.namn), "Halland"],
    arLista.map(a => [a, ...ix.kommuner.map(k => mi.fmt(ix.varde(mi.id, k.kod, a))).map(s => s === "–" ? "" : s), (s => s === "–" ? "" : s)(mi.fmt(ix.varde(mi.id, "13", a)))]));
  verktyg(ctx, res.svg.node(), { W: res.W, H: res.H, titel, sub, fot, alt, mi });
}

// Gemensamma inställningar till hlvKarta för ett register-mått
function kartEnhet(mi) {
  return { enhet: mi.procent ? "procent" : mi.enhet, enhetKort: mi.procent ? null : (mi.e.suffix ? mi.e.suffix.trim() : null),
    enhetDiff: mi.e.diff || "enheter", dec: mi.dec, matt: mi.procent ? "Andel i procent" : (mi.e.axel || mi.kort) };
}

function kommunKarta(ctx, mi) {
  const { ix } = ctx;
  const ka = kommunAr(ix, mi.id);
  if (!ka) return tom(ctx, "Uppgift saknas för kommunerna.");
  const { ar } = ka;
  const vH = ix.varde(mi.id, "13", ar), vR = ix.varde(mi.id, "00", ar);
  const titel = `${mi.etikett} i Hallands kommuner ${ar}`;
  const sub = `${mi.undertitel}, ${ar}. Färgen visar nivån: mörkare är högre.${vR != null ? ` Riket: ${mi.fmtE(vR)}.` : ""}`;
  const fot = [kallrad(ctx, { matt: mi.id, ar0: ar, ar1: ar }), kommunFot(ka)].filter(Boolean).join(" ");
  ctx.ram.setTitle(titel);
  sattTabell(ctx, ["Område", `Värde ${ar}`], [...ix.kommuner.map(k => [k.namn, mi.fmt(ix.varde(mi.id, k.kod, ar))]), ["Halland", mi.fmt(vH)], ["Riket", mi.fmt(vR)]]);
  const tur = ++ctx.kartTur;
  ctx.ram.container.classed("hlv-kartlage", true);
  ctx.ram.svgWrap.append("p").attr("class", "hlv-tom hlv-karta-laddar").text("Kartan laddas …");
  laddaKartgeo().then(geo => {
    if (tur !== ctx.kartTur) return;            // figuren har bytt läge under tiden
    ctx.ram.svgWrap.selectAll(".hlv-karta-laddar").remove();
    const varden = new Map(ix.kommuner.map(k => {
      const v = ix.varde(mi.id, k.kod, ar);
      return [k.namn, v == null ? { v: null, u: true, namn: k.namn, kommun: k.namn } : { v, namn: k.namn, kommun: k.namn }];
    }));
    ctx.karta = hlvKarta(null, {
      ram: ctx.ram, typ: "kommun", geo: geo.kommuner, nyckel: "kommunnamn", varden,
      lan: vH == null ? null : { v: vH, namn: "Halland" }, ...kartEnhet(mi), ar, titel,
      kommunOrdning: ix.kommuner.map(k => k.namn), namnFranVarden: true, underrubrik: sub, kalla: fot, utanTest: true,
      minSteg: mi.dec >= 1 ? 0.2 : 1, altExtra: "Alla värden finns i tabellen (knappen Visa tabell)."
    });
    verktyg(ctx, ctx.karta.exportSvg, { W: ctx.karta.exportMatt.width, H: ctx.karta.exportMatt.height, titel, sub,
      fot: ctx.ram.captionEl.text(), alt: ctx.karta.altText, mi, matt: ctx.karta.exportMatt });
  }).catch(err => {
    if (tur !== ctx.kartTur) return;
    ctx.ram.svgWrap.selectAll(".hlv-karta-laddar").remove();
    ctx.ram.svgWrap.append("p").attr("class", "hlv-fel").text("Kartan kunde inte laddas. Välj Diagram för att se siffrorna.");
    console.error("forutFigur: kartan", ctx.data.id, err);
  });
}

// =============================================================================
// VY: REGSO — karta och diagram
// =============================================================================
const REGSO_TEXT = "Områdena är SCB:s regionala statistikområden (RegSO), 2025 års indelning.";

function vyRegso(ctx, mattIds) {
  const st = { lage: "karta", m: mattIds[0] };
  function rita() {
    ctx.rensa();
    const mi = mattInfo(ctx.data, st.m);
    vaxel(ctx, "Visa", ["Karta", "Diagram"], st.lage === "karta" ? 0 : 1, (i) => { st.lage = i ? "diagram" : "karta"; rita(); });
    if (mattIds.length > 1) vaxel(ctx, "Mått", mattIds.map(m => mattInfo(ctx.data, m).kort), mattIds.indexOf(st.m), (i) => { st.m = mattIds[i]; rita(); });
    ctx.filnamn = `${ctx.data.id}-${st.m}-regso-${st.lage}`;
    if (st.lage === "karta") regsoKarta(ctx, mi); else regsoDiagram(ctx, mi);
  }
  rita();
}

function regsoUnderlag(ctx, mi) {
  const { data, ix } = ctx;
  const rader = data.regso.filter(d => d.m === mi.id);
  if (!rader.length) return null;
  const ar = d3.max(rader, d => +d.ar);
  const r = rader.filter(d => +d.ar === ar).map(d => ({ kod: d.kod, namn: d.namn, kommun: d.kommun, v: +d.v }));
  const ordning = ix.kommuner.map(k => k.namn);
  const grupper = [...ordning, ...[...new Set(r.map(d => d.kommun))].filter(k => !ordning.includes(k))]
    .map(k => ({ kommun: k, rader: r.filter(d => d.kommun === k).sort((a, b) => b.v - a.v) })).filter(g => g.rader.length);
  return { ar, rader: r, grupper, vH: ix.varde(mi.id, "13", ar), vR: ix.varde(mi.id, "00", ar) };
}

function regsoTabell(ctx, mi, u) {
  sattTabell(ctx, ["Kommun", "Område", `Värde ${u.ar}`], [...u.grupper.flatMap(g => g.rader.map(r => [g.kommun, r.namn, mi.fmt(r.v)])),
    ["", "Halland", mi.fmt(u.vH)], ["", "Riket", mi.fmt(u.vR)]]);
}

function regsoKarta(ctx, mi) {
  const u = regsoUnderlag(ctx, mi);
  if (!u) return tom(ctx, "Uppgift saknas för områdena.");
  const titel = `${mi.etikett} i Hallands områden (RegSO) ${u.ar}`;
  const sub = `${mi.undertitel}, ${u.ar}. Färgen visar nivån i området: mörkare är högre.${u.vR != null ? ` Riket: ${mi.fmtE(u.vR)}.` : ""}`;
  // hlvKarta lägger till områdesgränserna (SCB, RegSO 2025) och kustlinjen (OpenStreetMap)
  const fot = kallrad(ctx, { matt: mi.id, regso: true, ar0: u.ar, ar1: u.ar });
  ctx.ram.setTitle(titel);
  regsoTabell(ctx, mi, u);
  const tur = ++ctx.kartTur;
  ctx.ram.container.classed("hlv-kartlage", true);
  ctx.ram.svgWrap.append("p").attr("class", "hlv-tom hlv-karta-laddar").text("Kartan laddas …");
  laddaKartgeo().then(geo => {
    if (tur !== ctx.kartTur) return;
    ctx.ram.svgWrap.selectAll(".hlv-karta-laddar").remove();
    const varden = new Map(u.rader.map(r => [r.kod, { v: r.v, namn: r.namn, kommun: r.kommun }]));
    ctx.karta = hlvKarta(null, {
      ram: ctx.ram, typ: "omrade", geo: geo.regso, nyckel: "regsokod", kommuner: geo.kommuner, orter: geo.orter, varden,
      lan: u.vH == null ? null : { v: u.vH, namn: "Halland" }, ...kartEnhet(mi), ar: u.ar, titel,
      kommunOrdning: ctx.ix.kommuner.map(k => k.namn), namnFranVarden: true, underrubrik: sub, kalla: fot, utanTest: true,
      altExtra: "Alla värden finns i tabellen (knappen Visa tabell)."
    });
    verktyg(ctx, ctx.karta.exportSvg, { W: ctx.karta.exportMatt.width, H: ctx.karta.exportMatt.height, titel, sub,
      fot: ctx.ram.captionEl.text(), alt: ctx.karta.altText, mi, matt: ctx.karta.exportMatt });
  }).catch(err => {
    if (tur !== ctx.kartTur) return;
    ctx.ram.svgWrap.selectAll(".hlv-karta-laddar").remove();
    ctx.ram.svgWrap.append("p").attr("class", "hlv-fel").text("Kartan kunde inte laddas. Välj Diagram för att se siffrorna.");
    console.error("forutFigur: kartan", ctx.data.id, err);
  });
}

function regsoDiagram(ctx, mi) {
  const { ix } = ctx;
  const u = regsoUnderlag(ctx, mi);
  if (!u) return tom(ctx, "Uppgift saknas för områdena.");
  const rader = u.grupper.flatMap(g => [{ rubrik: true, etikett: g.kommun },
    ...g.rader.map(r => ({ ...r, etikett: r.namn, farg: FARG.halland }))]);
  const tip = (r) => {
    const kkod = (ix.kommuner.find(k => k.namn === r.kommun) || {}).kod;
    const vK = kkod ? ix.varde(mi.id, kkod, u.ar) : null;
    return tipHtml({ rubrik: r.namn, under: `${r.kommun}, ${u.ar}`, kol: ["Värde", "Skillnad"],
      rader: [{ namn: "Området", farg: FARG.halland, fokus: true, celler: [mi.fmtE(r.v), null] },
        vK != null ? { namn: r.kommun, farg: FARG.halland, hal: true, celler: [mi.fmtE(vK), mi.fmtD(r.v - vK)] } : null,
        u.vH != null ? { namn: "Halland", farg: FARG.halland, hal: true, celler: [mi.fmtE(u.vH), mi.fmtD(r.v - u.vH)] } : null,
        u.vR != null ? { namn: "Riket", farg: FARG.riket, celler: [mi.fmtE(u.vR), mi.fmtD(r.v - u.vR)] } : null].filter(Boolean),
      fot: `Skillnad: området jämfört med raden, i ${mi.e.diff}. ${REGISTER_FOT}` });
  };
  const titel = `${mi.etikett} i Hallands områden (RegSO) ${u.ar}`;
  const alt = `Lollipopdiagram: ${titel}, ${u.rader.length} områden grupperade per kommun. Halland ${mi.fmtE(u.vH)}, riket ${mi.fmtE(u.vR)}.`;
  ctx.ram.setTitle(titel);
  const res = ritaLollipop(ctx, { rader, mi, tip, radH: 18, alt, bas: u.vR,
    refs: [{ namn: "Halland", v: u.vH, farg: FARG.halland, streck: "4,3" }, { namn: "Riket", v: u.vR, farg: FARG.riket, bas: true }] });
  if (!res) return;
  const sub = `${mi.undertitel}, ${u.ar}. En rad per område, grupperat per kommun (norr till söder) och sorterat efter värde.` +
    basText(u.vR, "områden") + (u.vH != null ? " Den streckade linjen är Halland." : "");
  const fot = `${kallrad(ctx, { matt: mi.id, regso: true, ar0: u.ar, ar1: u.ar })} ${REGSO_TEXT}`;
  texter(ctx, titel, sub, fot);
  regsoTabell(ctx, mi, u);
  verktyg(ctx, res.svg.node(), { W: res.W, H: res.H, titel, sub, fot, alt, mi });
}

// =============================================================================
// VY: REGSO MED OMRÅDESTYP — kategorisk karta och indexdiagram
// =============================================================================
function typNamn(data) {
  const n = new Map(data.fordelning.filter(d => d.typ === "omradestyp").map(d => [+String(d.kat).replace("typ", ""), d.kat_namn]));
  return (t) => n.get(+t) || `Typ ${t}`;
}

function vyTyp(ctx) {
  const st = { lage: "karta" };
  function rita() {
    ctx.rensa();
    vaxel(ctx, "Visa", ["Karta", "Diagram"], st.lage === "karta" ? 0 : 1, (i) => { st.lage = i ? "diagram" : "karta"; rita(); });
    ctx.filnamn = `${ctx.data.id}-regso-${st.lage}`;
    if (!ctx.data.omradestyp.length) return tom(ctx, "Uppgift saknas för områdena.");
    if (st.lage === "karta") typKarta(ctx); else typDiagram(ctx);
  }
  rita();
}

// Verktygstipset för ett område: typen (kort i tabellen, hela namnet under) och indexet
function typTip(r, omrade, kommun, ar, namn) {
  return tipHtml({ rubrik: omrade, under: `${kommun}, ${ar}`, kol: ["Värde"],
    rader: r ? [{ namn: "Områdestyp", farg: TYP_FARG[r.typ], ruta: true, fokus: true, celler: [`Typ ${r.typ}`] },
      { namn: "Socioekonomiskt index", celler: [fmtTal(r.index, 1)] }] : [{ namn: "Områdestyp", celler: [null] }],
    fot: (r ? `<b>${esc(namn(r.typ))}.</b> ` : "") + "Indexet bygger på andelarna med låg ekonomisk standard, med förgymnasial utbildning och med ekonomiskt bistånd eller långvarig arbetslöshet. Ett högre index betyder större socioekonomiska utmaningar." });
}

function typTabell(ctx, namn) {
  const o = ctx.data.omradestyp, ordning = ctx.ix.kommuner.map(k => k.namn);
  const rader = [...o].sort((a, b) => ordning.indexOf(a.kommun) - ordning.indexOf(b.kommun) || b.index - a.index);
  sattTabell(ctx, ["Kommun", "Område", "Områdestyp", "Socioekonomiskt index"],
    rader.map(r => [r.kommun, r.namn, namn(r.typ), fmtTal(r.index, 1)]));
}

function typLegend(ctx, o, namn) {
  legend(ctx, [1, 2, 3, 4, 5].map(t => ({ typ: "ruta", farg: TYP_FARG[t], namn: `${namn(t)} (${o.filter(r => +r.typ === t).length})` })));
}

function typDiagram(ctx) {
  const o = ctx.data.omradestyp, ar = d3.max(o, d => +d.ar), namn = typNamn(ctx.data);
  const mi = mattInfo(ctx.data, "index");
  const ordning = ctx.ix.kommuner.map(k => k.namn);
  const grupper = ordning.map(k => ({ kommun: k, rader: o.filter(r => r.kommun === k).sort((a, b) => b.index - a.index) })).filter(g => g.rader.length);
  const rader = grupper.flatMap(g => [{ rubrik: true, etikett: g.kommun },
    ...g.rader.map(r => ({ ...r, etikett: r.namn, v: +r.index, farg: TYP_FARG[r.typ] }))]);
  const tip = (r) => typTip(r, r.namn, r.kommun, ar, namn);
  const titel = `Socioekonomiskt index i Hallands områden (RegSO) ${ar}`;
  const alt = `Lollipopdiagram: ${titel}, ${o.length} områden grupperade per kommun; färgen visar områdestypen.`;
  ctx.ram.setTitle(titel);
  typLegend(ctx, o, namn);
  const res = ritaLollipop(ctx, { rader, mi, tip, radH: 18, alt });
  if (!res) return;
  const sub = `${mi.undertitel}. En rad per område, grupperat per kommun och sorterat efter indexet; färgen visar SCB:s områdestyp. Siffran inom parentes är antalet områden.`;
  const fot = `${kallrad(ctx, { matt: "index", regso: true })} ${REGSO_TEXT}`;
  texter(ctx, titel, sub, fot);
  typTabell(ctx, namn);
  verktyg(ctx, res.svg.node(), { W: res.W, H: res.H, titel, sub, fot, alt, mi });
}

function typKarta(ctx) {
  const o = ctx.data.omradestyp, ar = d3.max(o, d => +d.ar), namn = typNamn(ctx.data);
  const titel = `Socioekonomisk områdestyp i Hallands områden (RegSO) ${ar}`;
  const sub = `SCB:s områdestyp ${ar}, från typ 1 (stora socioekonomiska utmaningar) till typ 5 (mycket goda socioekonomiska förutsättningar). Siffran inom parentes är antalet områden.`;
  const fot = `${kallrad(ctx, { matt: "omradestyp", regso: true })} ${REGSO_TEXT} ${KARTKALLA.omrade}`;
  texter(ctx, titel, sub, fot);
  typTabell(ctx, namn);
  const tur = ++ctx.kartTur;
  ctx.ram.container.classed("hlv-kartlage", true);
  ctx.ram.svgWrap.append("p").attr("class", "hlv-tom hlv-karta-laddar").text("Kartan laddas …");
  laddaKartgeo().then(geo => {
    if (tur !== ctx.kartTur) return;
    ctx.ram.svgWrap.selectAll(".hlv-karta-laddar").remove();
    const res = ritaTypkarta(ctx, geo, o, namn, ar);
    verktyg(ctx, res.svg.node(), { W: res.W, H: res.H, titel, sub, fot, alt: res.alt, mi: mattInfo(ctx.data, "omradestyp") });
  }).catch(err => {
    if (tur !== ctx.kartTur) return;
    ctx.ram.svgWrap.selectAll(".hlv-karta-laddar").remove();
    ctx.ram.svgWrap.append("p").attr("class", "hlv-fel").text("Kartan kunde inte laddas. Välj Diagram för att se områdena.");
    console.error("forutFigur: typkartan", ctx.data.id, err);
  });
}

// Kategorisk karta: RegSO-ytorna i områdestypens färg, kommungränser ovanpå,
// förklaringen till höger (bred ruta) eller under (smal). Samma projektion som
// hlvKarta. Förklaringen ligger i samma SVG, så att exporten blir komplett.
function ritaTypkarta(ctx, geo, o, namn, ar) {
  const W = ritW(), smal = W < 640;
  const typer = new Map(o.map(r => [r.kod, r]));
  const features = lista(geo.regso && geo.regso.features).filter(f => f && f.geometry);
  const kommuner = lista(geo.kommuner && geo.kommuner.features).filter(f => f && f.geometry);
  const fc = { type: "FeatureCollection", features };
  const [[lon0], [lon1]] = d3.geoBounds(fc);
  const proj = d3.geoTransverseMercator().rotate([-(lon0 + lon1) / 2, 0]).fitSize([1000, 1000], fc);
  const [[bx0, by0], [bx1, by1]] = d3.geoPath(proj).bounds(fc);
  const aspekt = (bx1 - bx0) / (by1 - by0);
  const sidaB = smal ? W : Math.round(Math.max(240, Math.min(300, W * 0.34))), gap = smal ? 0 : 28;
  let M = smal ? W : W - sidaB - gap;
  const Hk = Math.round(Math.min(smal ? 540 : 620, M / aspekt));
  M = Math.round(Math.min(M, Hk * aspekt + 24));
  const mx = smal ? Math.round((W - M) / 2) : 0;
  proj.fitExtent([[mx + 8, 8], [mx + M - 8, Hk - 8]], fc);
  const path = d3.geoPath(proj);

  // Förklaringen: rubrik och en rad per typ (radbruten), antalet områden inom parentes.
  // Under den en lista över områdena av typ 1 och 2, som annars är svåra att se i kartan.
  const legX = smal ? 0 : M + gap, legY0 = smal ? Hk + 18 : 6, legB = smal ? Math.min(W, 420) : sidaB;
  const stil = { size: 12.5, weight: 400 }, fetStil = { size: 12.5, weight: 700 };
  const poster = [1, 2, 3, 4, 5].map(t => ({ t, rader: radbryt(`${namn(t)} (${o.filter(r => +r.typ === t).length})`, legB - 30, stil) }));
  const ordning = ctx.ix.kommuner.map(k => k.namn);
  const utmaning = o.filter(r => +r.typ <= 2)
    .sort((a, b) => a.typ - b.typ || ordning.indexOf(a.kommun) - ordning.indexOf(b.kommun) || b.index - a.index);
  const listRader = utmaning.map(r => ({ r, rader: radbryt(`${r.namn}, ${r.kommun}`, legB - 30, stil) }));
  const legH = 24 + d3.sum(poster, p => p.rader.length * 15 + 8) + (listRader.length ? 30 + d3.sum(listRader, p => p.rader.length * 15 + 5) : 0);
  const H = smal ? legY0 + legH + 4 : Math.max(Hk, legY0 + legH);
  const svg = ctx.ram.svgWrap.append("svg").attr("class", "graf-svg forut-typkarta").attr("viewBox", `0 0 ${W} ${H}`)
    .attr("preserveAspectRatio", "xMidYMid meet");
  const alt = `Karta över Hallands ${features.length} områden (RegSO) efter SCB:s områdestyp ${ar}. ` +
    [1, 2, 3, 4, 5].map(t => `${namn(t)}: ${o.filter(r => +r.typ === t).map(r => r.namn).join(", ") || "inga"}`).join(". ") + ".";
  svg.attr("role", "img").attr("aria-label", alt);
  // Kartan i en egen grupp som kan zoomas; klippt till kartytan så att den inte täcker förklaringen
  const klippId = `forut-klipp-${Math.random().toString(36).slice(2, 8)}`;
  svg.append("clipPath").attr("id", klippId).append("rect").attr("x", mx).attr("y", 0).attr("width", M).attr("height", Hk);
  const kartG = svg.append("g").attr("clip-path", `url(#${klippId})`).append("g");
  const ytor = kartG.append("g").selectAll("path").data(features).join("path")
    .attr("d", path).attr("fill", f => { const r = typer.get(f.properties.regsokod); return r ? TYP_FARG[r.typ] : "#FFFFFF"; })
    .attr("stroke", "#FFFFFF").attr("stroke-width", 0.6).attr("stroke-linejoin", "round").attr("vector-effect", "non-scaling-stroke");
  kartG.append("g").attr("pointer-events", "none").selectAll("path").data(kommuner).join("path")
    .attr("d", path).attr("fill", "none").attr("stroke", "#000000").attr("stroke-width", 0.9).attr("stroke-linejoin", "round")
    .attr("vector-effect", "non-scaling-stroke");
  const hoverG = kartG.append("g").attr("pointer-events", "none");
  // Kommunnamnen i den största delytans mitt (vit kant för läsbarhet); storleken hålls vid zoom
  const etG = kartG.append("g").attr("pointer-events", "none");
  kommuner.forEach(f => {
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    const storst = polys.map(k => ({ type: "Polygon", coordinates: k })).sort((a, b) => path.area(b) - path.area(a))[0];
    const [cx, cy] = path.centroid(storst);
    if (!Number.isFinite(cx)) return;
    etG.append("text").attr("x", cx).attr("y", cy).attr("text-anchor", "middle").attr("dy", "0.35em")
      .attr("font-family", TYP.ui).attr("font-size", 12).attr("font-weight", 700).attr("fill", "#000000")
      .attr("stroke", "#FFFFFF").attr("stroke-width", 3).attr("stroke-linejoin", "round").attr("paint-order", "stroke")
      .text(f.properties.kommunnamn);
  });
  // Förklaringen
  const lg = svg.append("g").attr("transform", `translate(${legX},${legY0})`);
  lg.append("text").attr("x", 0).attr("y", 12).attr("font-family", TYP.ui).attr("font-size", 12.5).attr("font-weight", 700)
    .attr("fill", "#000000").text(`Områdestyp, ${ar}`);
  let ly = 24;
  poster.forEach(p => {
    lg.append("rect").attr("x", 0).attr("y", ly + 1).attr("width", 20).attr("height", 13).attr("rx", 2).attr("fill", TYP_FARG[p.t])
      .attr("stroke", ljusFarg(TYP_FARG[p.t]) ? FARG.riket : "none").attr("stroke-width", 0.8);
    p.rader.forEach((r, i) => lg.append("text").attr("x", 30).attr("y", ly + 11.5 + i * 15).attr("font-family", TYP.ui)
      .attr("font-size", 12.5).attr("fill", "#000000").text(r));
    ly += p.rader.length * 15 + 8;
  });
  const listPoster = [];
  if (listRader.length) {
    ly += 14;
    lg.append("text").attr("x", 0).attr("y", ly + 4).attr("font-family", TYP.ui).attr("font-size", 12.5).attr("font-weight", 700)
      .attr("fill", "#000000").text(klipp("Områden av typ 1 och 2", legB, fetStil));
    ly += 16;
    listRader.forEach(p => {
      const g = lg.append("g").attr("class", "forut-typlista").style("cursor", "pointer");
      g.append("circle").attr("cx", 6).attr("cy", ly + 7).attr("r", 4.5).attr("fill", TYP_FARG[p.r.typ]);
      p.rader.forEach((r, i) => g.append("text").attr("x", 18).attr("y", ly + 11.5 + i * 15).attr("font-family", TYP.ui)
        .attr("font-size", 12.5).attr("fill", "#000000").text(r));
      g.append("rect").attr("x", -2).attr("y", ly - 1).attr("width", legB).attr("height", p.rader.length * 15 + 4).attr("fill", "transparent");
      listPoster.push({ g, kod: p.r.kod });
      ly += p.rader.length * 15 + 5;
    });
  }

  // Zoom: hela länet eller en kommun (väljaren Zooma till i nedre raden)
  let zt = { k: 1, x: 0, y: 0 };
  const satt = (t, ms) => {
    zt = t;
    const tr = `translate(${t.x},${t.y}) scale(${t.k})`;
    (ms ? kartG.transition().duration(ms).attr("transform", tr) : kartG.attr("transform", tr));
    etG.selectAll("text").attr("font-size", 12 / t.k).attr("stroke-width", 3 / t.k);
  };
  const zoomaTill = (kommun) => {
    const f = kommun && kommuner.find(q => q.properties.kommunnamn === kommun);
    if (!f) return satt({ k: 1, x: 0, y: 0 }, 450);
    const [[x0, y0], [x1, y1]] = path.bounds(f);
    const k = Math.min(8, 0.92 / Math.max((x1 - x0) / M, (y1 - y0) / Hk));
    satt({ k, x: mx + M / 2 - k * (x0 + x1) / 2, y: Hk / 2 - k * (y0 + y1) / 2 }, 450);
  };
  const namnK = kommuner.map(f => f.properties.kommunnamn);
  const zval = [null, ...ordning.filter(n => namnK.includes(n)), ...namnK.filter(n => !ordning.includes(n))];
  valPill(ctx.ram.controlsLeft, { label: "Zooma till", options: zval.map(n => n || "Hela länet"), activeIndex: 0, body: ctx.ram.body,
    onSelect: (i) => { ctx.tooltip.dolj(); hoverG.selectAll("*").remove(); zoomaTill(zval[i]); } });

  // Verktygstips och markering
  const tip = (f) => {
    const r = typer.get(f.properties.regsokod);
    return typTip(r, f.properties.regsonamn, f.properties.kommunnamn, ar, namn);
  };
  const markera = (f) => {
    hoverG.selectAll("*").remove();
    [["#FFFFFF", 4.4], [FARG.markera, 2.4]].forEach(([c, w]) => hoverG.append("path").attr("d", path(f)).attr("fill", "none")
      .attr("stroke", c).attr("stroke-width", w).attr("stroke-linejoin", "round").attr("vector-effect", "non-scaling-stroke"));
    const [[x0, y0], [x1, y1]] = path.bounds(f);
    const ruta = { x0: x0 * zt.k + zt.x, x1: x1 * zt.k + zt.x, y0: y0 * zt.k + zt.y, y1: y1 * zt.k + zt.y };
    visaTip(ctx, tip(f), svg.node(), W, ruta, "sida");
  };
  const slapp = () => { hoverG.selectAll("*").remove(); ctx.tooltip.dolj(); };
  ytor.style("cursor", "pointer").on("pointermove", (e, f) => markera(f)).on("pointerdown", (e, f) => markera(f)).on("pointerleave", slapp);
  listPoster.forEach(p => {
    const f = features.find(q => q.properties.regsokod === p.kod);
    if (f) p.g.on("pointerenter", () => markera(f)).on("pointerdown", () => markera(f)).on("pointerleave", slapp);
  });
  return { svg, W, H, alt };
}

// =============================================================================
// VY: GRUPP — grupperna senaste året och över tid
// =============================================================================
const gruppNyckel = (g) => {
  const fod = /^Utrikes/.test(g) ? 1 : 0;
  const tal = (String(g).match(/(\d+)/) || [])[1];
  return [fod, tal == null ? -1 : +tal, /Män/.test(g) ? 1 : 0];
};
const gruppSort = (a, b) => { const x = gruppNyckel(a), y = gruppNyckel(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };
// Rubrikens början: måttet och grupperingen ("Sysselsättningsgrad efter kön"), utan upprepning
// när måttets etikett redan nämner grupperingen ("… efter tid i Sverige")
const gruppTitel = (mi, typ) => {
  const t = GRUPP_TITEL[typ] || "";
  return t && !mi.etikett.includes(t) ? `${mi.etikett}${mi.etikett.includes(",") ? "," : ""} ${t}` : mi.etikett;
};
const gruppEtikett = (g) => g.includes("|") ? g.split("|").map((d, i) => i ? d.toLowerCase() : d).join(", ") : g;

function vyGrupp(ctx, valda, typ) {
  const { data, ix } = ctx;
  const harTyp = (m) => data.grupper.some(d => d.m === m && d.typ === typ);
  let mlist = valda.filter(harTyp);
  if (!mlist.length) mlist = Object.keys(data.matt).filter(harTyp).slice(0, 1);   // utan data-matt: första måttet med grupperna
  if (!mlist.length) return tom(ctx, "Grupperna finns inte för indikatorn.");
  const st = { m: mlist[0], kod: "13", lage: "ar" };
  function rita() {
    ctx.rensa();
    const mi = mattInfo(data, st.m);
    const rader = data.grupper.filter(d => d.m === st.m && d.typ === typ);
    const omraden = [{ kod: "13", namn: "Halland" }, ...ix.kommuner.filter(k => rader.some(d => d.kod === k.kod))];
    if (!omraden.some(o => o.kod === st.kod)) st.kod = "13";
    const jmf = st.kod === "13" ? "00" : "13";
    const grupper = [...new Set(rader.filter(d => d.kod === st.kod).map(d => d.grupp))].sort(gruppSort);
    const arLista = [...new Set(rader.filter(d => d.kod === st.kod).map(d => +d.ar))].sort((a, b) => a - b);
    const harTid = arLista.length > 1;
    if (!harTid) st.lage = "ar";
    if (harTid) vaxel(ctx, "Visa", ["Senaste året", "Över tid"], st.lage === "ar" ? 0 : 1, (i) => { st.lage = i ? "tid" : "ar"; rita(); });
    if (mlist.length > 1) vaxel(ctx, "Mått", mlist.map(m => mattInfo(data, m).kort), mlist.indexOf(st.m), (i) => { st.m = mlist[i]; rita(); });
    omradesValjare(ctx, omraden, st.kod, (kod) => { st.kod = kod; rita(); });
    ctx.filnamn = `${data.id}-${st.m}-${typ}-${st.lage === "ar" ? "senaste" : "over-tid"}`;
    const g = { mi, typ, kod: st.kod, jmf, grupper, arLista, namn: ix.visNamn(st.kod), jmfNamn: ix.visNamn(jmf) };
    if (!grupper.length) return tom(ctx, "Uppgift saknas för grupperna i området.");
    if (st.lage === "ar") gruppAr(ctx, g); else gruppTid(ctx, g);
  }
  rita();
}

function gruppAr(ctx, g) {
  const { ix } = ctx;
  const { mi, typ, kod, jmf } = g;
  const ar = d3.max(g.grupper.flatMap(gr => ix.gpts(mi.id, typ, kod, gr).map(q => q.ar)));
  const vAlla = ix.varde(mi.id, kod, ar), vAllaJ = ix.varde(mi.id, jmf, ar);
  const rad = (gr, etikett) => ({ grupp: gr, etikett, v: ix.gvarde(mi.id, typ, kod, gr, ar), jmf: ix.gvarde(mi.id, typ, jmf, gr, ar), farg: FARG.halland });
  let rader;
  if (typ === "fodelseland_kon") {
    const huvud = [...new Set(g.grupper.map(gr => gr.split("|")[0]))];
    rader = huvud.flatMap(h => [{ rubrik: true, etikett: h }, ...g.grupper.filter(gr => gr.split("|")[0] === h).map(gr => rad(gr, gr.split("|")[1] || gr))]);
  } else rader = g.grupper.map(gr => rad(gr, gruppEtikett(gr)));
  const tip = (r) => {
    const rR = kod !== "13" ? ix.gvarde(mi.id, typ, "00", r.grupp, ar) : null;
    return tipHtml({ rubrik: gruppEtikett(r.grupp), under: `${mi.kort}, ${ar}`, kol: ["Värde", "Skillnad"],
      rader: [{ namn: g.namn, farg: FARG.halland, fokus: true, celler: [mi.fmtE(r.v), null] },
        { namn: g.jmfNamn, farg: FARG.riket, hal: true, celler: [r.jmf == null ? null : mi.fmtE(r.jmf), r.jmf == null ? null : mi.fmtD(r.v - r.jmf)] },
        rR != null ? { namn: "Riket", farg: FARG.riket, hal: true, celler: [mi.fmtE(rR), mi.fmtD(r.v - rR)] } : null,
        vAlla != null ? { namn: `${g.namn}, alla`, farg: FARG.halland, celler: [mi.fmtE(vAlla), mi.fmtD(r.v - vAlla)] } : null].filter(Boolean),
      fot: `Skillnad: ${g.namn} jämfört med raden, i ${mi.e.diff}. ${REGISTER_FOT}` });
  };
  const titel = `${gruppTitel(mi, typ)}, ${g.namn} och ${iMening(g.jmfNamn)} ${ar}`;
  const alt = `Lollipopdiagram: ${titel}. ` + rader.filter(r => !r.rubrik).map(r => `${gruppEtikett(r.grupp)}: ${g.namn} ${mi.fmtE(r.v)}, ${g.jmfNamn} ${mi.fmtE(r.jmf)}`).join("; ") + ".";
  ctx.ram.setTitle(titel);
  legend(ctx, [{ typ: "punkt", farg: FARG.halland, namn: g.namn }, { typ: "ring", farg: FARG.riket, namn: g.jmfNamn }]);
  const refs = vAlla != null ? [{ namn: `${g.namn}, alla`, v: vAlla, farg: FARG.halland, streck: "4,3" }] : [];
  const res = ritaLollipop(ctx, { rader, mi, tip, refs, radH: 34, alt });
  if (!res) return;
  const sub = `${mi.undertitel}, ${ar}. Fylld punkt: ${g.namn}; ihålig ring: ${iMening(g.jmfNamn)}.` +
    (vAlla != null ? ` Den streckade linjen är alla i ${g.namn}.` : "");
  const fot = kallrad(ctx, { matt: mi.id, ar0: ar, ar1: ar });
  texter(ctx, titel, sub, fot);
  sattTabell(ctx, ["Grupp", `${g.namn} ${ar}`, `${g.jmfNamn} ${ar}`], [...rader.filter(r => !r.rubrik).map(r => [gruppEtikett(r.grupp), mi.fmt(r.v), mi.fmt(r.jmf)]),
    ...(vAlla != null ? [["Alla", mi.fmt(vAlla), mi.fmt(vAllaJ)]] : [])]);
  verktyg(ctx, res.svg.node(), { W: res.W, H: res.H, titel, sub, fot, alt, mi });
}

function gruppTid(ctx, g) {
  const { ix } = ctx;
  const { mi, typ, kod, jmf } = g;
  // Från det första året med uppgift för området (riket har ofta en längre serie)
  const start = d3.min(g.grupper.flatMap(gr => ix.gpts(mi.id, typ, kod, gr).map(q => q.ar)));
  const paneler = g.grupper.map(gr => ({ titel: gruppEtikett(gr), grupp: gr, serier: [
    { namn: g.jmfNamn, farg: FARG.riket, bredd: LINJE.riket, r: 2.4, punkter: "alla", lager: 1, pts: ix.gpts(mi.id, typ, jmf, gr).filter(q => start == null || q.ar >= start) },
    { namn: g.namn, farg: FARG.halland, bredd: 1.9, r: 2.9, punkter: "alla", lager: 3, fet: true, pts: ix.gpts(mi.id, typ, kod, gr) }] }));
  const alla = paneler.flatMap(p => p.serier.flatMap(s => s.pts));
  const ar0 = d3.min(alla, d => d.ar), ar1 = d3.max(alla, d => d.ar);
  const tip = (p, ar) => {
    const pts = ix.gpts(mi.id, typ, kod, p.grupp), fore = foregaende(pts, ar);
    const v = ix.gvarde(mi.id, typ, kod, p.grupp, ar);
    const rad = (k, namn, farg, fokus, hal) => {
      const x = ix.gvarde(mi.id, typ, k, p.grupp, ar), xf = fore != null ? ix.gvarde(mi.id, typ, k, p.grupp, fore) : null;
      return { namn, farg, fokus, hal, celler: [x == null ? null : mi.fmtE(x), !fokus && x != null && v != null ? mi.fmtD(v - x) : null, x != null && xf != null ? mi.fmtD(x - xf) : null] };
    };
    return tipHtml({ rubrik: String(ar), under: p.titel, kol: ["Värde", "Skillnad", fore != null ? `Sedan ${fore}` : null],
      rader: [rad(kod, g.namn, FARG.halland, true), rad(jmf, g.jmfNamn, FARG.riket, false), kod !== "13" ? rad("00", "Riket", FARG.riket, false, true) : null].filter(Boolean),
      fot: `Skillnad: ${g.namn} jämfört med raden, i ${mi.e.diff}. ${REGISTER_FOT}` });
  };
  const titel = `${gruppTitel(mi, typ)}, ${g.namn} och ${iMening(g.jmfNamn)} ${ar0}–${ar1}`;
  const alt = `Små multiplar: ${titel}, en panel per grupp.`;
  ctx.ram.setTitle(titel);
  legend(ctx, [{ typ: "linje", farg: FARG.halland, bredd: 1.9, punkt: true, namn: g.namn }, { typ: "linje", farg: FARG.riket, bredd: LINJE.riket, punkt: true, namn: g.jmfNamn }]);
  const res = ritaLinjer(ctx, { paneler, mi, tip, xDom: [ar0, ar1], alt });
  if (!res) return;
  const sub = `${mi.undertitel}. En panel per grupp; den gröna linjen är ${g.namn} och den grå ${iMening(g.jmfNamn)}.` +
    (res.avkortad ? ` Y-axeln börjar på ${mi.tick(res.dom[0])}.` : "");
  const fot = kallrad(ctx, { matt: mi.id, ar0, ar1 });
  texter(ctx, titel, sub, fot);
  const arLista = [...new Set(alla.map(d => d.ar))].sort((a, b) => a - b);
  const f = (v) => v == null ? "" : mi.fmt(v);
  sattTabell(ctx, ["Grupp", "År", g.namn, g.jmfNamn], g.grupper.flatMap(gr => arLista.map(a => [gruppEtikett(gr), a,
    f(ix.gvarde(mi.id, typ, kod, gr, a)), f(ix.gvarde(mi.id, typ, jmf, gr, a))])).filter(r => r[2] !== "" || r[3] !== ""));
  verktyg(ctx, res.svg.node(), { W: res.W, H: res.H, titel, sub, fot, alt, mi });
}

// =============================================================================
// VY: PYRAMID — befolkningen efter ålder och kön
// =============================================================================
function vyPyramid(ctx) {
  const { data, ix } = ctx;
  if (!data.pyramid.length) return tom(ctx, "Uppgift saknas för befolkningspyramiden.");
  const st = { kod: "13" };
  function rita() {
    ctx.rensa();
    const omraden = [{ kod: "13", namn: "Halland" }, ...ix.kommuner.filter(k => data.pyramid.some(d => String(d.kod) === k.kod))];
    omradesValjare(ctx, omraden, st.kod, (kod) => { st.kod = kod; rita(); });
    ctx.filnamn = `${data.id}-pyramid-${st.kod}`;
    ritaPyramid(ctx, st.kod, st.kod === "13" ? "00" : "13");
  }
  rita();
}

function ritaPyramid(ctx, kod, jmf) {
  const { data, ix } = ctx;
  const omr = data.pyramid.filter(d => String(d.kod) === kod), jm = data.pyramid.filter(d => String(d.kod) === jmf);
  if (!omr.length) return tom(ctx, "Uppgift saknas för området.");
  const ar = omr[0].ar, namn = ix.visNamn(kod), jmfNamn = ix.visNamn(jmf);
  const aldrar = [...new Map(omr.map(d => [d.ordning, d.alder])).entries()].sort((a, b) => b[0] - a[0]);   // äldst överst
  const hamta = (rad, kon, ord) => (rad.find(d => d.kon === kon && d.ordning === ord) || {});
  const W = ritW(), smal = W < 600;
  const bandH = smal ? 17 : 19, mitt = smal ? 48 : 60, mT = 28, mB = 34;
  const halv = (W - mitt) / 2 - (smal ? 18 : 22);          // plats för den yttersta siffran på axeln
  const maxV = d3.max([...omr, ...jm], d => +d.andel) || 1;
  const x = d3.scaleLinear().domain([0, maxV * 1.04]).nice(4).range([0, halv]);
  const H = mT + aldrar.length * bandH + mB;
  const cv = W / 2 - mitt / 2, ch = W / 2 + mitt / 2;      // vänster halvans högra kant, höger halvans vänstra kant
  const sidor = [{ kon: "Män", x0: cv, dir: -1 }, { kon: "Kvinnor", x0: ch, dir: 1 }];
  const svg = ctx.ram.svgWrap.append("svg").attr("class", "graf-svg").attr("viewBox", `0 0 ${W} ${H}`).attr("preserveAspectRatio", "xMidYMid meet");
  const titel = `Befolkningen efter ålder och kön, ${namn} och ${iMening(jmfNamn)} ${ar}`;
  const alt = `Befolkningspyramid: ${titel}. Staplarna visar ${namn}, konturen ${iMening(jmfNamn)}.`;
  svg.attr("role", "img").attr("aria-label", alt);
  const hoverG = svg.append("g");
  // Stödlinjer och axel
  const ticks = x.ticks(smal ? 3 : 4);
  sidor.forEach(s => ticks.forEach(t => {
    const px = s.x0 + s.dir * x(t);
    svg.append("line").attr("x1", px).attr("x2", px).attr("y1", mT - 2).attr("y2", H - mB + 4)
      .attr("stroke", t === 0 ? FARG.axel : FARG.grid).attr("stroke-width", t === 0 ? 1 : 0.8).attr("stroke-dasharray", t === 0 ? null : "4,4");
    svg.append("text").attr("x", px).attr("y", H - 12).attr("text-anchor", "middle").attr("font-family", TYP.ui).attr("font-size", smal ? 12 : 13)
      .attr("fill", FARG.ink).style("font-variant-numeric", "tabular-nums").text(`${fmtTal(t, decimaler(t))}${NBSP}%`);
  }));
  svg.append("text").attr("x", cv - halv).attr("y", 15).attr("font-family", TYP.ui).attr("font-size", 13).attr("font-weight", 700).attr("fill", FARG.ink).text("Män");
  svg.append("text").attr("x", ch + halv).attr("y", 15).attr("text-anchor", "end").attr("font-family", TYP.ui).attr("font-size", 13).attr("font-weight", 700).attr("fill", FARG.ink).text("Kvinnor");
  // Staplarna (området) och konturen (jämförelsen)
  aldrar.forEach(([ord, alder], i) => {
    const y0 = mT + i * bandH;
    sidor.forEach(s => {
      const v = +hamta(omr, s.kon, ord).andel;
      if (!Number.isFinite(v)) return;
      const w = x(v);
      svg.append("rect").attr("x", s.dir < 0 ? s.x0 - w : s.x0).attr("y", y0 + 1.5).attr("width", w).attr("height", bandH - 3).attr("fill", FARG.pyramid);
    });
    svg.append("text").attr("x", W / 2).attr("y", y0 + bandH / 2).attr("dy", "0.35em").attr("text-anchor", "middle").attr("font-family", TYP.ui)
      .attr("font-size", smal ? 11.5 : 12).attr("fill", FARG.ink).style("font-variant-numeric", "tabular-nums").text(String(alder).replace(/\s*år$/, ""));
  });
  if (jm.length) sidor.forEach(s => {
    let d = "";
    aldrar.forEach(([ord], i) => {
      const v = +hamta(jm, s.kon, ord).andel;
      const px = s.x0 + s.dir * x(Number.isFinite(v) ? v : 0), y0 = mT + i * bandH, y1 = y0 + bandH;
      d += i === 0 ? `M${s.x0},${y0}H${px}V${y1}` : `H${px}V${y1}`;
    });
    d += `H${s.x0}`;
    svg.append("path").attr("d", d).attr("fill", "none").attr("stroke", "#000000").attr("stroke-width", 1.3).attr("stroke-linejoin", "miter");
  });
  // Verktygstips per åldersgrupp
  aldrar.forEach(([ord, alder], i) => {
    const y0 = mT + i * bandH;
    const bak = hoverG.append("rect").attr("x", 0).attr("y", y0).attr("width", W).attr("height", bandH).attr("fill", "transparent");
    svg.append("rect").attr("x", 0).attr("y", y0).attr("width", W).attr("height", bandH).attr("fill", "transparent")
      .on("pointermove pointerdown", () => {
        bak.attr("fill", FARG.hover);
        const rader = ["Kvinnor", "Män"].map(kon => {
          const a = hamta(omr, kon, ord), b = hamta(jm, kon, ord);
          return { namn: kon, celler: [a.andel != null ? `${fmtTal(a.andel, 2)}${NBSP}%` : null, b.andel != null ? `${fmtTal(b.andel, 2)}${NBSP}%` : null,
            a.andel != null && b.andel != null ? (Math.abs(a.andel - b.andel) < 0.005 ? "±0" : `${a.andel > b.andel ? "+" : "−"}${fmtTal(Math.abs(a.andel - b.andel), 2)}`) : null] };
        });
        const ak = hamta(omr, "Kvinnor", ord).antal, am = hamta(omr, "Män", ord).antal;
        visaTip(ctx, tipHtml({ rubrik: alder, under: String(ar), kol: [namn, jmfNamn, "Skillnad"], rader,
          fot: `Procent av hela befolkningen; skillnad i procentenheter.${ak != null && am != null ? ` I ${namn}: ${fmtTal(ak)} kvinnor och ${fmtTal(am)} män.` : ""}` }),
        svg.node(), W, { x0: 0, x1: W, y0, y1: y0 + bandH }, "ovanunder");
      })
      .on("pointerleave", () => { bak.attr("fill", "transparent"); ctx.tooltip.dolj(); });
  });
  legend(ctx, [{ typ: "ruta", farg: FARG.pyramid, namn: `${namn} (staplar)` }, { typ: "linje", farg: "#000000", bredd: 1.3, namn: `${jmfNamn} (kontur)` }]);
  const sub = `Procent av hela befolkningen i området; kvinnor och män i alla åldrar är tillsammans 100 procent. Staplarna är ${namn}, konturen ${iMening(jmfNamn)}.`;
  const fot = kallrad(ctx, { dels: ["alder"], ar0: ar, ar1: ar });
  texter(ctx, titel, sub, fot);
  const f2 = (d) => d && d.andel != null ? fmtTal(d.andel, 2) : "";
  sattTabell(ctx, ["Ålder", `Män, ${namn}`, `Kvinnor, ${namn}`, `Män, ${jmfNamn}`, `Kvinnor, ${jmfNamn}`, `Antal män, ${namn}`, `Antal kvinnor, ${namn}`],
    [...aldrar].reverse().map(([ord, alder]) => [alder, f2(hamta(omr, "Män", ord)), f2(hamta(omr, "Kvinnor", ord)), f2(hamta(jm, "Män", ord)), f2(hamta(jm, "Kvinnor", ord)),
      fmtTal(hamta(omr, "Män", ord).antal), fmtTal(hamta(omr, "Kvinnor", ord).antal)]));
  verktyg(ctx, svg.node(), { W, H, titel, sub, fot, alt, mi: null });
}

// =============================================================================
// VY: FORDELNING — 100-procentsstaplar
// =============================================================================
function vyFordelning(ctx, typ0) {
  const { data, ix } = ctx;
  const typer = [...new Set(data.fordelning.map(d => d.typ))];
  const typ = typ0 && typer.includes(typ0) ? typ0 : typer[0];
  ctx.rensa();
  if (!typ) return tom(ctx, "Fördelningen finns inte för indikatorn.");
  ctx.filnamn = `${data.id}-${typ}`;
  const rader = data.fordelning.filter(d => d.typ === typ);
  const ar = rader[0].ar;
  const kats = [...new Map(rader.map(d => [d.kat, { kat: d.kat, namn: d.kat_namn, ordning: +d.ordning }])).values()].sort((a, b) => a.ordning - b.ordning);
  const farg = (k) => KAT_FARG[k] || "#83888A";
  const omraden = [{ kod: "00", namn: "Riket" }, { kod: "00X", namn: "Län utanför storstadslänen" }, { kod: "13", namn: "Halland", fet: true },
    ...ix.kommuner.map(k => ({ ...k, kommun: true }))].filter(o => rader.some(d => String(d.kod) === o.kod));
  const v = (kod, kat) => { const d = rader.find(x => String(x.kod) === kod && x.kat === kat); return d ? +d.v : null; };
  const W = ritW(), smal = W < 600;
  const etStil = { size: smal ? 12 : 12.5, weight: 400 };
  const etB = smal ? 100 : 190;
  const etRader = new Map(omraden.map(o => [o.kod, radbryt(o.namn, etB, o.fet ? { ...etStil, weight: 700 } : etStil)]));
  const barH = smal ? 22 : 24, gap = 10, mL = etB + 12, mR = 6, mT = 4, mB = 30;
  let yy = mT;
  const pos = omraden.map((o, i) => {
    if (o.kommun && !(omraden[i - 1] || {}).kommun) yy += 12;      // luft före kommunerna
    const y = yy; yy += barH + gap; return { o, y };
  });
  const H = yy - gap + mB;
  const x = d3.scaleLinear().domain([0, 100]).range([mL, W - mR]);
  const svg = ctx.ram.svgWrap.append("svg").attr("class", "graf-svg").attr("viewBox", `0 0 ${W} ${H}`).attr("preserveAspectRatio", "xMidYMid meet");
  const ft = FORD_TYP[typ] || { titel: typ, sub: "" };
  const titel = `${ft.titel}, riket, Halland och kommunerna ${ar}`;
  const alt = `Staplar som summerar till 100 procent: ${titel}. ` + omraden.map(o => `${o.namn}: ` + kats.map(k => `${k.namn} ${fmtTal(v(o.kod, k.kat), 0)} procent`).join(", ")).join(". ") + ".";
  svg.attr("role", "img").attr("aria-label", alt);
  [0, 25, 50, 75, 100].forEach(t => {
    svg.append("line").attr("x1", x(t)).attr("x2", x(t)).attr("y1", mT - 2).attr("y2", H - mB + 4).attr("stroke", FARG.grid).attr("stroke-width", 0.8).attr("stroke-dasharray", "4,4");
    svg.append("text").attr("x", x(t)).attr("y", H - 10).attr("text-anchor", t === 0 ? "start" : t === 100 ? "end" : "middle").attr("font-family", TYP.ui)
      .attr("font-size", 13).attr("fill", FARG.ink).style("font-variant-numeric", "tabular-nums").text(`${t}${NBSP}%`);
  });
  const segStil = { size: smal ? 11.5 : 12, weight: 700 };
  pos.forEach(({ o, y }) => {
    const rd = etRader.get(o.kod);
    const t = svg.append("text").attr("font-family", TYP.ui).attr("font-size", etStil.size).attr("font-weight", o.fet ? 700 : 400).attr("fill", o.fet ? FARG.halland : FARG.ink);
    rd.forEach((r, k) => t.append("tspan").attr("x", mL - 10).attr("y", y + barH / 2 + (k - (rd.length - 1) / 2) * 13.5).attr("dy", "0.35em").attr("text-anchor", "end").text(r));
    let acc = 0;
    kats.forEach(k => {
      const val = v(o.kod, k.kat);
      if (val == null) return;
      const x0 = x(acc), x1 = x(Math.min(100, acc + val)); acc += val;
      const seg = svg.append("rect").attr("x", x0).attr("y", y).attr("width", Math.max(0, x1 - x0)).attr("height", barH)
        .attr("fill", farg(k.kat)).attr("stroke", "#FFFFFF").attr("stroke-width", 1);
      const txt = fmtTal(val, 0), med = `${txt}${NBSP}%`;
      const lbl = matText(med, segStil) + 8 <= x1 - x0 ? med : matText(txt, segStil) + 6 <= x1 - x0 ? txt : null;
      if (lbl) svg.append("text").attr("x", (x0 + x1) / 2).attr("y", y + barH / 2).attr("dy", "0.35em").attr("text-anchor", "middle")
        .attr("font-family", TYP.ui).attr("font-size", segStil.size).attr("font-weight", 700).attr("fill", textPa(farg(k.kat)))
        .attr("pointer-events", "none").style("font-variant-numeric", "tabular-nums").text(lbl);
      seg.style("cursor", "default").on("pointermove pointerdown", () => {
        // Kontur runt delen man pekar på, i ett eget lager ovanpå (siffran i delen syns kvar)
        markG.selectAll("*").remove();
        markG.append("rect").attr("x", x0 + 0.75).attr("y", y + 0.75).attr("width", Math.max(0, x1 - x0 - 1.5)).attr("height", barH - 1.5)
          .attr("fill", "none").attr("stroke", FARG.ink).attr("stroke-width", 1.5);
        const kol = [o.namn, ...(o.kod !== "13" ? ["Halland"] : []), ...(o.kod !== "00" ? ["Riket"] : [])];
        const html = tipHtml({ rubrik: o.namn, under: String(ar), kol,
          rader: kats.map(kk => ({ namn: kk.namn, farg: farg(kk.kat), ruta: true, fokus: kk.kat === k.kat,
            celler: [fmtTal(v(o.kod, kk.kat), 1) + `${NBSP}%`, ...(o.kod !== "13" ? [fmtTal(v("13", kk.kat), 1) + `${NBSP}%`] : []),
              ...(o.kod !== "00" ? [fmtTal(v("00", kk.kat), 1) + `${NBSP}%`] : [])] })),
          fot: "Procent; varje område summerar till 100 procent." });
        visaTip(ctx, html, svg.node(), W, { x0, x1, y0: y, y1: y + barH }, "ovanunder");
      }).on("pointerleave", () => { markG.selectAll("*").remove(); ctx.tooltip.dolj(); });
    });
  });
  const markG = svg.append("g").attr("pointer-events", "none");
  legend(ctx, kats.map(k => ({ typ: "ruta", farg: farg(k.kat), namn: k.namn })));
  const sub = `${ft.sub}${omraden.some(o => o.kod === "00X") ? ` Län utanför storstadslänen: alla län utom Stockholms, Skåne och Västra Götalands län.` : ""}`;
  const dels = data.fordelning_tabeller ? data.fordelning_tabeller[typ] : null;
  const fot = kallrad(ctx, { dels: dels && dels.length ? dels : null, ar0: ar, ar1: ar });
  texter(ctx, titel, sub, fot);
  sattTabell(ctx, ["Område", ...kats.map(k => k.namn)], omraden.map(o => [o.namn, ...kats.map(k => fmtTal(v(o.kod, k.kat), 1))]));
  verktyg(ctx, svg.node(), { W, H, titel, sub, fot, alt, mi: null });
}
