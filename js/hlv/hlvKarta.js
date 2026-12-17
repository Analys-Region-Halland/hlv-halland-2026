// =============================================================================
// HLVKARTA — koropletkarta (D3, SVG) för områden i länet (RegSO) och kommuner.
//
// Modulen är fristående från indikatorfilerna: den får färdiga värden per yta
// och ritar dem. Samma modul används för RegSO-kartan (95 områden, zoom), för
// kommunkartan (6 ytor, namn och värde på kartan) och kan matas med
// värden utan konfidensintervall och tester (utanTest).
//
//   const karta = hlvKarta(el, {
//     geo,            // GeoJSON (FeatureCollection) med ytorna
//     nyckel,         // egenskapen i geo som matchar nycklarna i varden
//                     //   (standard "regsokod"; kommunkartan t.ex. "kommunnamn")
//     namnFalt,       // egenskapen med ytans namn (standard "regsonamn")
//     namnFranVarden, // true = namnen i varden går före geofilens (samma namn
//                     //   som i figurens tabell)
//     kommunFalt,     // egenskapen med kommunens namn (standard "kommunnamn")
//     kommuner,       // GeoJSON med kommungränserna (ritas ovanpå); null = inga
//     orter,          // [{ namn, lon, lat, inv, centralort }] tätorter för orientering
//     varden,         // Map, objekt eller lista: kod → { v, l, h, n, u, o, utfall, d, namn, kommun }
//                     //   v      värdet (null/saknas = ingen redovisad siffra)
//                     //   l, h   95 % konfidensintervall
//                     //   n      antal svarande
//                     //   u      true = undertryckt (för få svarande)
//                     //   o      true = osäker skattning (nämns i verktygstipset)
//                     //   utfall "hogre" | "lagre" | "ingen" | "ej": testet mot
//                     //          länet ur steg 12. Kartan påstår aldrig själv att en
//                     //          skillnad är säkerställd; den läser bara utfall.
//                     //   d      skillnad mot länet (annars v − lan.v)
//                     //   namn, kommun  reserv när geo saknar namnen
//     lan,            // { v, l, h, namn } länets värde (jämförelsen); null = ingen
//     enhet,          // "procent" (standard) eller annat; procent ger "%" och
//                     //   "procentenheter", annars enhetKort ("p") och "poäng"
//     enhetKort, enhetDiff, dec,   // valfria: "p", "poäng", antal decimaler
//     matt,           // förklaringens rubrik, t.ex. "Andel i procent"
//     ar,             // år i texterna
//     titel, underrubrik, // underrubrik null = "<matt>, <population>, <ar>. …"
//     population,     // t.ex. "16–84 år" i den automatiska underrubriken
//     kalla, kallaExtra, // källraden; kallaExtra läggs efter källan
//     kartkalla,      // står sist; standard KARTKALLA.omrade/.kommun (SCB och
//                     //   © OpenStreetMap-bidragsgivare för kustlinjen)
//     typ,            // "omrade" (standard) eller "kommun": namn och värde på
//                     //   ytorna, grön bock vid säkerställd skillnad, ingen zoom
//     kommunOrdning,  // kommunernas namn norr–söder för zoomknapparna
//                     //   (standard: ordnade efter läge, norr först)
//     klasser,        // egna klassgränser, t.ex. [75, 80, 85, 90], eller en
//                     //   annan kartas karta.klasser; standard: jämna tal som
//                     //   delar värdena i högst fyra klasser (se nedan)
//     minSteg,        // minsta klassbredd (standard: KI-bredden / 4)
//     zoom,           // false = ingen zoom (kommunkartan har aldrig zoom)
//     enhetNamn,      // { en: "område", flera: "områden" }
//     minN,           // gränsen för att redovisa en siffra (HLV: data.min_n_regso);
//                     //   ger "För få svarande, färre än 50" i förklaring och tips
//     osakerN,        // gränsen för osäker skattning (HLV: data.osaker_n, 100);
//                     //   ytor med o = true nämns i tipset och i en rad i förklaringen
//     ram,            // befintlig ram (skapaRam) att rita i; då läggs inga
//                     //   verktyg till och anroparen sköter exportknappen
//     logo, info,     // logotyp och html till infoknappen (egen ram)
//     altExtra,       // mening som läggs sist i den beskrivande aria-texten
//     utanTest        // true = värden utan konfidensintervall och tester:
//                     //   tips, förklaring och aria-text nämner aldrig säkerställdhet
//                     //   eller KI, och ytor utan värde heter "Uppgift saknas"
//   });
//   karta.node        figurens rot (.graf-container)
//   karta.klasser     { granser, farger } – kan ges till en annan karta
//                     //   (t.ex. kommunkartan) så att skalorna blir lika
//   karta.exportSvg   SVG-nod för exportknappen (karta + förklaring, uppdateras
//                     //   vid varje zoom)
//   karta.exportMatt  { width, height } för addExportButton
//   karta.zoomaTill(kommunnamn | null)
//   karta.forstor()   tar bort kartan och dess verktygstips ur ramen
//
// laddaKartgeo(bas = "../data/") hämtar geofilerna en gång per sida (ett löfte
// som delas av alla kartor): { regso, kommuner, orter }.
//
// hlvKartvarden(data, "regso" | "kommun") gör om en indikatorfil
// (data/ind/<id>.json) till { varden, lan, ar, kommunOrdning } för hlvKarta.
// kartKlasser(varden, { enhet }) ger klasserna utan att rita, t.ex. för att
// kommunkartan ska få RegSO-kartans skala.
//
// Designreglerna:
//   – fyllningen visar nivån i högst fyra klasser med jämna gränser (steg 1,
//     2, 5, 10 …, aldrig fler decimaler än värdena och aldrig smalare än en
//     fjärdedel av det typiska konfidensintervallet; därför kan det bli färre
//     klasser när områdena ligger nära varandra; gränserna täcker också
//     spannet, så att ändklasserna inte sväljer värden långt utanför, se
//     jamnaKlasser). Klassen räknas på det
//     avrundade värdet, så att "75 %" i verktygstipset aldrig får färgen för
//     "under 75". Kommunkartan bör få RegSO-kartans klasser (opt.klasser),
//     så att samma färg betyder samma nivå i båda kartorna
//   – en nyans (Region Hallands gröna), ljus till mörk: neutral mot
//     polariteten, eftersom högt är bra för vissa indikatorer och dåligt för
//     andra. Stegen är kontrollerade med _claude_arbete/karta/farger.mjs
//     (ljushet, grannsteg ≥ 8 ΔE även vid nedsatt färgseende)
//   – säkerställd skillnad mot länet: kraftig mörk kontur med vit kant (syns på
//     alla steg) och listan "Skiljer sig från länet" bredvid kartan med grön
//     bock, som i rapportens tabeller. Kommunkartan: grön bock vid namnet
//   – för få svarande: vit yta med grå diagonala streck (mönstret, inte bara
//     färgen, skiljer ytan från det ljusaste steget)
//   – tunna linjer som inte växer vid zoom; kommungränser ovanpå. En etikett
//     per plats: hela länet visar bara kommunnamnen, inzoomat visas tätorterna
//     (fler ju närmare man zoomar) och kommunnamnet bara där ingen ort med
//     samma namn syns; inga krockar
//   – kommunkartan har till höger en kompakt lista norr till söder med värde,
//     95 % KI och grön bock, och länet som jämförelserad
//   – zoom med knappar, dra och nyp. Mushjulet zoomar bara med Ctrl (annars
//     rullar sidan); på pekskärm rullar ett finger sidan tills kartan är
//     inzoomad. prefers-reduced-motion ger zoom utan animering
//   – ytan man pekar på får en orange kontur (förväxlas inte med den mörka
//     för säkerställd skillnad); verktygstipset läggs bredvid ytan (eller
//     ovanför/under pekaren när det inte får plats) så att det inte täcker
//     det man pekar på. Pekskärm: tryck på en yta, tryck utanför stänger
//   – breda rutor: karta till vänster, förklaring, zoomval och lista till
//     höger; smala rutor: zoomval ovanför, förklaring och lista under
// =============================================================================

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { addExportButton } from "../lib/exportSvg.js";
import { skapaRam, TYP, skapaTooltip, matText } from "../lib/grafRam.js";

// ── Färger (Region Hallands grafiska manual, 2026-12-08) ──
// Fyra klasser i manualens gröna toner: Grön 4, Grön 3, Grön 2, Grön 1
export const KARTFARGER = ["#E3F4E2", "#C1E8C4", "#00AB60", "#00664D"];
const MAX_KLASSER = KARTFARGER.length;
// Vilka steg som används när det blir färre än fyra klasser
const STEG_INDEX = { 1: [2], 2: [1, 3], 3: [1, 2, 3], 4: [0, 1, 2, 3] };
const INGEN = { bas: "#FFFFFF", streck: "#83888A" };
const INK = "#000000";
const TEXT = "#000000";
const MJUK = "#000000";
const GRANS_OMRADE = "#FFFFFF";
const GRANS_KOMMUN = "#000000";
const SAK_FARG = "#00664D";
const MARKERA = "#FF7E00";   // ytan man pekar på (Gul 1)
const JAMNA = [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000];
const FA_YTOR = 12;   // högst så många ytor med värde = "få": då måste klasserna täcka spannet (jamnaKlasser)
const LOGO ="../logo_farg.svg";
// Kartkällan som alltid står sist i källraden (kan bytas med opt.kartkalla)
export const KARTKALLA = {
  omrade: "Områdesgränser: SCB (RegSO 2025). Kustlinje: © OpenStreetMap-bidragsgivare.",
  kommun: "Kommungränser: SCB. Kustlinje: © OpenStreetMap-bidragsgivare."
};
let raknare = 0;

const fmtTal = (v, dec = 0) => v == null || Number.isNaN(+v) ? "–" :
  (+v).toLocaleString("sv-SE", { minimumFractionDigits: dec, maximumFractionDigits: dec });
const lista = (v) => v == null ? [] : Array.isArray(v) ? v : [v];
const SAK = { hogre: "högre", lagre: "lägre" };
const arSak = (u) => u === "hogre" || u === "lagre";
const reduceraRorelse = () => typeof window !== "undefined" && window.matchMedia &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// =============================================================================
// KLASSER: jämna gränser som delar värdena i högst `max` klasser
// =============================================================================
// Gränserna är jämna multiplar av ett steg (1, 2, 2,5, 5, 10 …) och ligger
// inom värdenas spann; ändklasserna är öppna ("under 80", "90 eller mer").
// Bland stegen väljs det som fördelar ytorna jämnast (minst andel i den
// största klassen), med en liten straffavgift för 2,5-steg (mindre runda tal).
// Stegen är aldrig mindre än minSteg (standard: en fjärdedel av det typiska
// konfidensintervallet) och har aldrig fler decimaler än värdena.
// Täckningskravet nedan och straffet för tomma klasser gäller bara när högst
// FA_YTOR ytor har värde (kommunkartorna). Med fler ytor (RegSO) gäller den
// tidigare regeln: enstaka extremvärden, ofta brus från små områden, får inte
// styra klassbredden (de syns i verktygstipset och i listan över skillnader).
// Gränserna ska täcka spannet: lägsta gränsen ligger högst `tackning` steg
// (standard 1,5) över minsta värdet och högsta gränsen högst lika långt under
// största värdet, så att de öppna ändklasserna inte sväljer värden långt utanför
// de inre klasserna. Ett steg som skulle kräva fler än max − 1 gränser för att
// täcka spannet går därför bort och steget blir större; det gäller särskilt
// värden utan konfidensintervall (få värden, litet minSteg), där det
// annars blev t.ex. 21, 22, 23, 24 för värden mellan 14 och 28. Klasser utan
// värden straffas, så att få värden inte delas i fler klasser än de fyller
// (tre till fem). Täckningskravet släpps bara som reserv när inget steg klarar
// det (tackning = Infinity).
export function jamnaKlasser(varden, { max = 5, minSteg = 0, maxDec = 2, tackning = 1.5 } = {}) {
  const v = varden.filter(x => x != null && Number.isFinite(+x)).map(Number).sort((a, b) => a - b);
  if (v.length < 2 || v[0] === v[v.length - 1]) return { granser: [], steg: null };
  const lo = v[0], hi = v[v.length - 1], maxG = max - 1;
  const fa = v.length <= FA_YTOR;
  const fordelning = (g) => {
    const n = new Array(g.length + 1).fill(0);
    v.forEach(x => n[d3.bisectRight(g, x)]++);
    return n;
  };
  let bast = null;
  for (const s of JAMNA) {
    // Gränserna får inte ha fler decimaler än värdena (inte "87,5" när värdena är heltal)
    if (s < minSteg || +s.toFixed(maxDec) !== s) continue;
    const forsta = Math.floor(lo / s + 1e-9) + 1, sista = Math.ceil(hi / s - 1e-9) - 1;
    const alla = d3.range(forsta, sista + 1).map(i => +(i * s).toFixed(6));
    if (!alla.length) continue;
    let kandidater = [];
    if (fa) {
      // Fönster av högst maxG intilliggande gränser vars ändar ligger inom `tackning` steg från spannets ändar
      for (let i = 0; i < alla.length; i++) {
        if (alla[i] > lo + tackning * s + 1e-9) break;
        for (let j = i + 1; j <= Math.min(alla.length, i + maxG); j++)
          if (alla[j - 1] >= hi - tackning * s - 1e-9) kandidater.push(alla.slice(i, j));
      }
    } else {
      // Många ytor: fönster var som helst i spannet (extremvärden får inte styra klassbredden)
      kandidater = alla.length <= maxG ? [alla] : d3.range(0, alla.length - maxG + 1).map(i => alla.slice(i, i + maxG));
    }
    kandidater.forEach(g => {
      const n = fordelning(g);
      let poang = d3.max(n) / v.length + (String(s).includes("25") ? 0.04 : 0) + (g.length < 2 ? 0.25 : 0);
      if (fa) poang += 0.2 * n.filter(x => x === 0).length - 0.001 * g.length;   // vid lika poäng: fler klasser
      if (!bast || poang < bast.poang - 1e-9) bast = { granser: g, steg: s, poang };
    });
    if (alla.length <= 1) break;   // större steg ger bara färre klasser
  }
  if (!bast && fa && tackning < Infinity) return jamnaKlasser(varden, { max, minSteg, maxDec, tackning: Infinity });
  return bast ? { granser: bast.granser, steg: bast.steg } : { granser: [], steg: null };
}

// Geofilerna hämtas en gång per sida och bara när en karta ska visas.
// Ger { regso, kommuner, orter }. bas = sökvägen till data/ från sidan.
const geoLoften = new Map();
export function laddaKartgeo(bas = "../data/") {
  if (!geoLoften.has(bas)) {
    const hamta = (f) => fetch(bas + f).then(r => { if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); });
    const lofte = Promise.all([hamta("halland-regso.geojson"), hamta("halland-kommuner-ny.geojson"), hamta("hero-orter.json").catch(() => [])])
      .then(([regso, kommuner, orter]) => ({ regso, kommuner, orter }));
    lofte.catch(() => geoLoften.delete(bas));      // nytt försök nästa gång
    geoLoften.set(bas, lofte);
  }
  return geoLoften.get(bas);
}

// Klasserna som en karta skulle få för dessa värden, utan att rita den. Ger
// kommunkartan RegSO-kartans skala: klasser: kartKlasser(regso.varden)
export function kartKlasser(varden, { enhet = "procent", dec = null, minSteg = null } = {}) {
  const andel = enhet === "procent", d = dec ?? (andel ? 0 : 1);
  const poster = (varden instanceof Map ? [...varden.values()] : Array.isArray(varden) ? varden : Object.values(varden || {}))
    .filter(p => p && !p.u && p.v != null && Number.isFinite(+p.v));
  if (poster.length < 2) return null;
  const b = d3.median(poster.filter(p => p.l != null && p.h != null), p => p.h - p.l);
  const ms = minSteg ?? (b ? Math.max(andel ? 1 : 0.1, b / 4) : (andel ? 2 : 0.2));
  const { granser } = jamnaKlasser(poster.map(p => +(+p.v).toFixed(d)), { max: MAX_KLASSER, minSteg: ms, maxDec: d });
  return { granser, farger: (STEG_INDEX[granser.length + 1] || STEG_INDEX[MAX_KLASSER]).map(i => KARTFARGER[i]) };
}

// =============================================================================
// Indikatorfil → värden för kartan
// =============================================================================
// gt: grupptypen för kommunerna och länet, "Totalt" (16–84 år) eller "Totalt 16+"
// (alla från 16 år, som inte testas och därför saknar utfall)
export function hlvKartvarden(data, niva = "regso", gt = "Totalt") {
  const sk = lista(data.skattningar), te = lista(data.tester), om = lista(data.omraden);
  const ordning = lista(data.kommuner_ordning);
  const omNamn = new Map(om.map(o => [o.kod, o]));
  const motLan = (x) => ["kommun", "omrade", "snitt"].includes(x.t);
  const rader = niva === "regso" ? sk.filter(d => d.gt === "RegSO")
    : sk.filter(d => d.gt === gt && d.g === "Totalt" && ordning.includes(d.geo));
  const ar = d3.max(rader, d => d.ar);
  const testAr = d3.max(te.filter(x => x.niva === niva && motLan(x)), x => x.ar);
  const tester = new Map(te.filter(x => x.niva === niva && motLan(x) && x.ar === testAr).map(x => [x.g, x]));
  const varden = new Map();
  rader.filter(d => d.ar === ar).forEach(d => {
    const kod = niva === "regso" ? d.g : d.geo;
    const t = gt === "Totalt" ? tester.get(kod) : null;
    varden.set(kod, {
      v: d.u ? null : d.v, l: d.u ? null : d.l, h: d.u ? null : d.h, n: d.u ? null : d.n, u: !!d.u, o: !!d.o,
      utfall: t ? t.u : null, d: t && t.d != null ? t.d : null,
      namn: niva === "regso" ? (omNamn.get(kod) || {}).namn : kod,
      kommun: niva === "regso" ? (omNamn.get(kod) || {}).kommun : kod
    });
  });
  const l = sk.find(d => d.ar === ar && d.geo === "Halland" && d.gt === gt && d.g === "Totalt");
  return { varden, ar, kommunOrdning: ordning, enhet: data.enhet,
    lan: l && !l.u ? { v: l.v, l: l.l, h: l.h, n: l.n, namn: "Halland" } : null };
}

// =============================================================================
// Hjälpfunktioner för geometrin
// =============================================================================
// Ytans "mittpunkt" för etiketter: den punkt i den största delytan som ligger
// längst från kanten (grovt rutnät, sedan förfining). Räknas i bildpunkter.
function etikettPunkt(feature, projektion) {
  const polys = feature.geometry.type === "Polygon" ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  let bast = null, bastYta = -1;
  polys.forEach(p => {
    const ring = p[0].map(c => projektion(c)).filter(Boolean);
    const yta = Math.abs(d3.polygonArea(ring));
    if (yta > bastYta) { bastYta = yta; bast = ring; }
  });
  if (!bast || bast.length < 3) return null;
  // Glesa ut långa kustlinjer för avståndsberäkningen
  const steg = Math.max(1, Math.floor(bast.length / 400));
  const r = bast.filter((p, i) => i % steg === 0);
  const avst = (x, y) => {
    let m = Infinity;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ax, ay] = r[j], [bx, by] = r[i];
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
      const qx = ax + t * dx - x, qy = ay + t * dy - y;
      m = Math.min(m, qx * qx + qy * qy);
    }
    return Math.sqrt(m);
  };
  const [[x0, y0], [x1, y1]] = [[d3.min(bast, p => p[0]), d3.min(bast, p => p[1])], [d3.max(bast, p => p[0]), d3.max(bast, p => p[1])]];
  let best = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, d: -1 };
  let cx = best.x, cy = best.y, bw = x1 - x0, bh = y1 - y0;
  for (let varv = 0; varv < 3; varv++) {
    const N = varv ? 8 : 16;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const x = cx - bw / 2 + bw * i / N, y = cy - bh / 2 + bh * j / N;
      if (!d3.polygonContains(bast, [x, y])) continue;
      const d = avst(x, y);
      if (d > best.d) best = { x, y, d };
    }
    cx = best.x; cy = best.y; bw /= 4; bh /= 4;
  }
  return best.d < 0 ? { x: d3.mean(bast, p => p[0]), y: d3.mean(bast, p => p[1]), d: 0 } : best;
}

// Grön bock (statistiskt säkerställd), samma tecken som i rapportens tabeller
function bock(g, cx, cy, r = 6) {
  const b = g.append("g").attr("transform", `translate(${cx},${cy})`);
  b.append("circle").attr("r", r).attr("fill", SAK_FARG).attr("stroke", "#fff").attr("stroke-width", 1.2);
  b.append("path").attr("d", `M${-r * 0.45},${r * 0.02} L${-r * 0.1},${r * 0.36} L${r * 0.48},${-r * 0.34}`)
    .attr("fill", "none").attr("stroke", "#fff").attr("stroke-width", r * 0.3).attr("stroke-linecap", "round").attr("stroke-linejoin", "round");
  return b;
}
const BOCK_SVG = '<svg class="hlv-karta-bock" viewBox="-7 -7 14 14" width="13" height="13" aria-hidden="true"><circle r="6.4" fill="#00664D"/><path d="M-2.8,0.1 L-0.6,2.3 L3,-2.1" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// Radbryt text till en given bredd (mätt med canvas)
function radbryt(text, bredd, stil) {
  const ord = String(text).split(/\s+/), rader = [];
  let rad = "";
  ord.forEach(o => {
    const prov = rad ? `${rad} ${o}` : o;
    if (rad && matText(prov, stil) > bredd) { rader.push(rad); rad = o; } else rad = prov;
  });
  if (rad) rader.push(rad);
  return rader;
}
const krockar = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

// =============================================================================
// KARTAN
// =============================================================================
export function hlvKarta(el, opt = {}) {
  const uid = `hlvk${++raknare}`;
  const typ = opt.typ === "kommun" ? "kommun" : "omrade";
  const arKommun = typ === "kommun";
  const nyckel = opt.nyckel || (arKommun ? "kommunkod" : "regsokod");
  const namnFalt = opt.namnFalt || (arKommun ? "kommunnamn" : "regsonamn");
  const kommunFalt = opt.kommunFalt || "kommunnamn";
  const andel = (opt.enhet || "procent") === "procent";
  const dec = opt.dec ?? (andel ? 0 : 1);
  const poang = /^po[äa]ng/i.test(opt.enhet || "");
  const enhetKort = andel ? " %" : (opt.enhetKort != null ? ` ${opt.enhetKort}` : poang ? " p" : "");
  const enhetDiff = opt.enhetDiff || (andel ? "procentenheter" : "poäng");
  const fmtV = (v) => fmtTal(v, dec);
  const fmtVE = (v) => `${fmtTal(v, dec)}${enhetKort}`;
  const fmtDiff = (v) => { const r = Math.round(Math.abs(v) * 10 ** dec) / 10 ** dec; return r === 0 ? "±0" : `${v > 0 ? "+" : "−"}${fmtTal(r, dec)}`; };
  const enhetNamn = { ...(arKommun ? { en: "kommun", flera: "kommuner", ingen: "Ingen kommun" } : { en: "område", flera: "områden", ingen: "Inget område" }),
    ...(opt.enhetNamn || {}) };
  const osakerN = opt.osakerN ?? 100;
  const minN = opt.minN ?? null;     // gränsen för att redovisa en siffra (ur datan)
  // utanTest: värden som varken har konfidensintervall eller tester.
  // Då nämns aldrig säkerställdhet eller konfidensintervall, och ytor utan
  // värde heter "Uppgift saknas" i stället för "för få svarande".
  const utanTest = !!opt.utanTest;
  const saknasText = utanTest ? "Uppgift saknas." : null;
  const lan = opt.lan && opt.lan.v != null ? opt.lan : null;
  const ar = opt.ar ?? "";
  const matt = opt.matt || (andel ? "Andel i procent" : poang ? "Medelvärde, poäng" : "Värde");

  // ── Värden: Map kod → post ──
  const varden = new Map();
  const inVarden = opt.varden instanceof Map ? [...opt.varden.entries()]
    : Array.isArray(opt.varden) ? opt.varden.map(d => [d.kod, d])
    : Object.entries(opt.varden || {});
  inVarden.forEach(([k, d]) => varden.set(String(k), d));
  const features = lista(opt.geo && opt.geo.features).filter(f => f && f.geometry);
  const ytor = features.map(f => {
    const p = f.properties || {};
    const kod = String(p[nyckel]);
    const d = varden.get(kod) || null;
    const harV = d && !d.u && d.v != null && Number.isFinite(+d.v);
    const namn = opt.namnFranVarden ? (d && d.namn) || p[namnFalt] || kod : p[namnFalt] || (d && d.namn) || kod;
    return { f, kod, d, harV, namn, kommun: p[kommunFalt] || (d && d.kommun) || "",
      utfall: d ? d.utfall : null };
  });
  const medV = ytor.filter(y => y.harV);
  const avrunda = (v) => +(+v).toFixed(dec);
  // Minsta klassbredd: en fjärdedel av ytornas typiska konfidensintervall, så
  // att färgskillnader inte blir mindre än osäkerheten tål (utan KI: 2 %-enheter
  // eller 0,2)
  function minStegKi() {
    const b = d3.median(medV.filter(y => y.d.l != null && y.d.h != null), y => y.d.h - y.d.l);
    return b ? Math.max(andel ? 1 : 0.1, b / 4) : (andel ? 2 : 0.2);
  }

  // ── Klasser och färger ──
  const klassInfo = opt.klasser
    ? { granser: (Array.isArray(opt.klasser) ? opt.klasser : opt.klasser.granser).slice().sort((a, b) => a - b) }
    : jamnaKlasser(medV.map(y => avrunda(y.d.v)), { max: MAX_KLASSER, minSteg: opt.minSteg ?? minStegKi(), maxDec: dec });
  const granser = klassInfo.granser;
  const nKlass = granser.length + 1;
  const farger = (opt.klasser && opt.klasser.farger) || (STEG_INDEX[nKlass] || STEG_INDEX[MAX_KLASSER]).map(i => KARTFARGER[i]);
  const stegGrans = granser.length > 1 ? granser[1] - granser[0] : (granser.length ? Math.max(1, Math.abs(granser[0]) * 0.1) : 1);
  const gransDec = Math.max(0, ...granser.map(g => { const s = String(g); const i = s.indexOf("."); return i < 0 ? 0 : s.length - i - 1; }));
  const fmtG = (g) => fmtTal(g, Math.min(2, gransDec));
  const klassFor = (v) => d3.bisectRight(granser, avrunda(v));
  const fargFor = (v) => farger[Math.min(farger.length - 1, klassFor(v))];
  const klassText = (i) => i === 0 ? `under ${fmtG(granser[0])}` : i === granser.length ? `${fmtG(granser[i - 1])} eller mer`
    : `${fmtG(granser[i - 1])}–${fmtG(granser[i])}`;
  const sakYtor = ytor.filter(y => y.harV && arSak(y.utfall));
  const utanV = ytor.filter(y => !y.harV);

  // ── Ramen ──
  const egenRam = !opt.ram;
  const ram = opt.ram || skapaRam({ title: opt.titel || "", subtitle: "", caption: "" });
  ram.container.classed("hlv-graf", true).classed("hlv-karta-graf", true);
  const forst = [matt, opt.population, ar].filter(Boolean).join(", ");
  const underrubrik = opt.underrubrik ?? (arKommun
    ? `${forst}. Grön bock: kommunen skiljer sig statistiskt säkerställt från länet.`
    : `${forst}. Kraftig kontur: statistiskt säkerställd skillnad mot länet. Streckat: för få svarande för att redovisa.`);
  ram.setSubtitle(underrubrik);
  // Kartkällan står alltid med (kusten kommer från OpenStreetMap)
  const kartkalla = opt.kartkalla ?? (arKommun ? KARTKALLA.kommun : KARTKALLA.omrade);
  ram.setCaption([opt.kalla, opt.kallaExtra, kartkalla].filter(Boolean).join(" "));
  const tooltip = skapaTooltip(ram.body);
  if (egenRam && el) { el.innerHTML = ""; el.appendChild(ram.node()); }

  // Beskrivning för skärmläsare (kartan är role="img"; tabellen under
  // figuren är det fullständiga textalternativet)
  const altText = (() => {
    const delar = [`Karta över ${ytor.length} ${arKommun ? "kommuner" : enhetNamn.flera} i Halland.`,
      [opt.titel, `${matt.toLowerCase()}${ar ? ` ${ar}` : ""}`].filter(Boolean).join(", ") + "."];
    if (nKlass > 1) delar.push(`Färgen visar nivån i ${nKlass} klasser: ${d3.range(nKlass).map(klassText).join(", ")}.`);
    if (lan) delar.push(`Länet: ${fmtVE(lan.v)}.`);
    if (!utanTest) delar.push(sakYtor.length
      ? `Statistiskt säkerställd skillnad mot länet: ${sakYtor.map(y => `${y.namn} (${SAK[y.utfall]}, ${fmtVE(y.d.v)})`).join(", ")}.`
      : `${enhetNamn.ingen} skiljer sig statistiskt säkerställt från länet.`);
    if (utanTest) delar.push(medV.map(y => `${y.namn} ${fmtVE(y.d.v)}`).join(", ") + ".");
    if (utanV.length) delar.push(utanTest ? `Uppgift saknas för ${utanV.map(y => y.namn).join(" och ")}.`
      : `${utanV.length} ${utanV.length === 1 ? enhetNamn.en : enhetNamn.flera} har för få svarande för att redovisas.`);
    if (opt.altExtra) delar.push(opt.altExtra);
    return delar.join(" ");
  })();

  // ── Exporten: en fristående SVG med kartan och förklaringen ──
  const NS = "http://www.w3.org/2000/svg";
  const exportNod = document.createElementNS(NS, "svg");
  const exportMatt = { width: 880, height: 600 };
  let exportOpt = null;

  // ── Tillstånd ──
  let senastW = 0, valdKommun = null, transform = d3.zoomIdentity, ritad = null, stangd = false;

  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => {
    const w = innerBredd();
    if (w > 0 && Math.abs(w - senastW) > 2) { clearTimeout(ro.t); ro.t = setTimeout(rita, senastW ? 120 : 0); }
  }) : null;
  function innerBredd() {
    const n = ram.svgWrap.node(); if (!n || !n.isConnected) return 0;
    const cs = getComputedStyle(n);
    return Math.floor(n.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
  }
  if (ro) ro.observe(ram.svgWrap.node());
  requestAnimationFrame(() => { if (!senastW && innerBredd() > 0) rita(); });
  // Etiketterna mäts med canvas: rita om när typsnitten har laddats
  if (typeof document !== "undefined" && document.fonts && document.fonts.status !== "loaded") {
    document.fonts.ready.then(() => { if (senastW) rita(); });
  }

  // ===========================================================================
  function rita() {
    if (stangd) return;
    const W = innerBredd();
    if (W < 120) return;
    senastW = W;
    tooltip.dolj();
    ram.svgWrap.selectAll(".hlv-karta").remove();

    // ── Projektionen: transversal Mercator kring ytornas mittmeridian ──
    const geoAlla = { type: "FeatureCollection", features };
    const [[lon0], [lon1]] = d3.geoBounds(geoAlla);
    const proj = d3.geoTransverseMercator().rotate([-(lon0 + lon1) / 2, 0]);
    proj.fitSize([1000, 1000], geoAlla);
    const [[bx0, by0], [bx1, by1]] = d3.geoPath(proj).bounds(geoAlla);
    const aspekt = (bx1 - bx0) / (by1 - by0);          // bredd / höjd

    // ── Layout ──
    const bred = W >= 640;
    const sidaB = bred ? Math.round(Math.max(232, Math.min(300, W * 0.34))) : W;
    const gap = bred ? 28 : 0;
    const maxH = arKommun ? (bred ? 500 : 460) : (bred ? 620 : 540);
    let M = bred ? W - sidaB - gap : W;
    let H = Math.round(Math.min(maxH, M / aspekt));
    M = Math.round(Math.min(M, H * aspekt + 24));
    const pad = arKommun ? 10 : 8;
    proj.fitExtent([[pad, pad], [M - pad, H - pad]], geoAlla);
    const path = d3.geoPath(proj);
    // Bara de större delytorna (skärgården i Kungsbacka har många små öar):
    // konturer och markeringar ritas inte runt öar under minPx bildpunkter²
    // eller under `andel` av ytans största del, så att de inte blir grötiga
    const huvuddelCache = new Map();
    const huvuddelar = (f, andel = 0.04, minPx = 14) => {
      if (!f.geometry || f.geometry.type !== "MultiPolygon") return f;
      const nyck = `${andel}|${minPx}`;
      let c = huvuddelCache.get(f); if (!c) huvuddelCache.set(f, c = new Map());
      if (c.has(nyck)) return c.get(nyck);
      const delar = f.geometry.coordinates.map(k => ({ k, a: path.area({ type: "Polygon", coordinates: k }) }));
      const max = d3.max(delar, d => d.a);
      const kvar = delar.filter(d => d.a >= Math.max(minPx, max * andel)).map(d => d.k);
      const ut = { type: "Feature", properties: f.properties,
        geometry: { type: "MultiPolygon", coordinates: kvar.length ? kvar : [delar.find(d => d.a === max).k] } };
      c.set(nyck, ut);
      return ut;
    };

    const wrap = ram.svgWrap.append("div").attr("class", `hlv-karta ${bred ? "hlv-karta--bred" : "hlv-karta--smal"}${arKommun ? " hlv-karta--kommun" : ""}`);
    if (bred) wrap.style("grid-template-columns", `${M}px minmax(0, 1fr)`).style("column-gap", `${gap}px`);
    const sida = wrap.append("div").attr("class", "hlv-karta-sida");
    const kartyta = wrap.insert("div", ".hlv-karta-sida").attr("class", "hlv-karta-kartyta").style("width", bred ? `${M}px` : null);
    const zoomval = !arKommun && opt.zoom !== false
      ? (bred ? sida : wrap.insert("div", ".hlv-karta-kartyta")).append("div").attr("class", "hlv-karta-zoomval") : null;

    const svg = kartyta.append("svg").attr("class", "graf-svg hlv-karta-svg")
      .attr("viewBox", `0 0 ${M} ${H}`).attr("width", M).attr("height", H)
      .attr("role", "img").attr("aria-label", altText)
      .style("touch-action", "pan-y");
    const defs = svg.append("defs");
    const monster = defs.append("pattern").attr("id", `${uid}-ingen`).attr("patternUnits", "userSpaceOnUse")
      .attr("width", 5).attr("height", 5).attr("patternTransform", "rotate(45)");
    monster.append("rect").attr("width", 5).attr("height", 5).attr("fill", INGEN.bas);
    monster.append("line").attr("x1", 0.6).attr("x2", 0.6).attr("y1", 0).attr("y2", 5).attr("stroke", INGEN.streck).attr("stroke-width", 1.1);
    defs.append("clipPath").attr("id", `${uid}-klipp`).append("rect").attr("width", M).attr("height", H);

    // Genomskinlig yta som fångar dra/zoom utanför ytorna (skippas i exporten)
    svg.append("rect").attr("class", "hlv-karta-fang").attr("width", M).attr("height", H).attr("fill", "transparent");
    const klipp = svg.append("g").attr("clip-path", `url(#${uid}-klipp)`);
    const lager = klipp.append("g").attr("class", "hlv-karta-lager");
    const ns = { "vector-effect": "non-scaling-stroke" };
    const fyll = (y) => y.harV ? fargFor(y.d.v) : `url(#${uid}-ingen)`;

    const ytaSel = lager.append("g").attr("class", "hlv-karta-ytor").selectAll("path").data(ytor).join("path")
      .attr("d", y => path(y.f)).attr("fill", fyll).attr("data-kod", y => y.kod)
      .attr("stroke", arKommun ? "#FFFFFF" : GRANS_OMRADE).attr("stroke-width", arKommun ? 1.2 : 0.6)
      .attr("stroke-linejoin", "round").attr("vector-effect", ns["vector-effect"]);
    // Kommungränserna ovanpå områdena
    if (!arKommun && opt.kommuner) {
      lager.append("g").attr("class", "hlv-karta-kommungranser").selectAll("path").data(lista(opt.kommuner.features)).join("path")
        .attr("d", f => path(huvuddelar(f, 0.002, 10))).attr("fill", "none").attr("stroke", GRANS_KOMMUN)
        .attr("stroke-width", 0.9).attr("stroke-linejoin", "round").attr("vector-effect", ns["vector-effect"]).attr("pointer-events", "none");
    } else if (arKommun) {
      lager.append("g").selectAll("path").data(features).join("path").attr("d", f => path(huvuddelar(f, 0.002, 10))).attr("fill", "none").attr("stroke", GRANS_KOMMUN)
        .attr("stroke-width", 0.7).attr("vector-effect", ns["vector-effect"]).attr("pointer-events", "none");
    }
    // Säkerställd skillnad: vit kant under en mörk kontur (syns på alla steg)
    if (!arKommun) {
      const sakG = lager.append("g").attr("class", "hlv-karta-sak").attr("pointer-events", "none");
      sakYtor.forEach(y => {
        const d = path(huvuddelar(y.f));
        sakG.append("path").attr("d", d).attr("fill", "none").attr("stroke", "#FFFFFF").attr("stroke-width", 3.6)
          .attr("stroke-linejoin", "round").attr("vector-effect", ns["vector-effect"]);
        sakG.append("path").attr("d", d).attr("fill", "none").attr("stroke", INK).attr("stroke-width", 1.7)
          .attr("stroke-linejoin", "round").attr("vector-effect", ns["vector-effect"]);
      });
    }
    const hoverG = lager.append("g").attr("class", "hlv-karta-hover").attr("pointer-events", "none");
    const etiketter = svg.append("g").attr("class", "hlv-karta-etiketter").attr("pointer-events", "none");

    // ── Etikettpunkter (i projektionens bildpunkter, före zoom) ──
    const kommunFeat = arKommun ? features : lista(opt.kommuner && opt.kommuner.features);
    const kommunPunkt = new Map(kommunFeat.map(f => [(f.properties || {})[kommunFalt] || (f.properties || {})[namnFalt], etikettPunkt(f, proj)]));
    const orter = lista(opt.orter).filter(o => o && o.lon != null && o.lat != null)
      .map(o => ({ ...o, p: proj([+o.lon, +o.lat]), inv: +(o.inv ?? o.folkmangd ?? 0) }))
      .filter(o => o.p && o.p[0] >= 0 && o.p[0] <= M && o.p[1] >= 0 && o.p[1] <= H)
      .sort((a, b) => (b.centralort === true) - (a.centralort === true) || b.inv - a.inv);
    let omradePunkt = null;   // räknas först när man zoomar in

    // ── Kommunkartan: namn och värde i en liten bricka på varje yta ──
    if (arKommun) {
      const brickor = svg.append("g").attr("class", "hlv-karta-brickor").attr("pointer-events", "none");
      const placerade = [];
      // Störst först (de har mest plats att flytta på sig)
      [...ytor].sort((a, b) => path.area(b.f) - path.area(a.f)).forEach(y => {
        const p = kommunPunkt.get(y.namn) || etikettPunkt(y.f, proj);
        if (!p) return;
        const varde = y.harV ? fmtVE(y.d.v) : utanTest ? "uppgift saknas" : "för få svar";
        const sak = y.harV && arSak(y.utfall);
        const wN = matText(y.namn, { size: 11.5, weight: 700 }) * 1.04 + (sak ? 16 : 0);
        const wV = matText(varde, { size: y.harV ? 14 : 11, weight: y.harV ? 700 : 400 }) * 1.04;
        const bw = Math.max(wN, wV) + 14, bh = 36;
        // Brickorna får inte krocka: pröva lägen runt mittpunkten, helst inne i kommunen
        const lagen = [[0, 0], [0, -22], [0, 22], [-24, 0], [24, 0], [0, -40], [0, 40], [-24, -22], [24, 22], [-24, 22], [24, -22]];
        const ruta = ([dx, dy]) => ({ x0: p.x + dx - bw / 2 - 2, x1: p.x + dx + bw / 2 + 2, y0: p.y + dy - bh / 2 - 2, y1: p.y + dy + bh / 2 + 2 });
        const iYtan = ([dx, dy]) => d3.geoContains(y.f, proj.invert([p.x + dx, p.y + dy]));
        const fri = (l) => { const r = ruta(l); return r.x0 >= 0 && r.x1 <= M && r.y0 >= 0 && r.y1 <= H && !placerade.some(q => krockar(q, r)); };
        const l = lagen.find(q => fri(q) && iYtan(q)) || lagen.find(fri) || [0, 0];
        placerade.push(ruta(l));
        const g = brickor.append("g").attr("transform", `translate(${Math.round(p.x + l[0] - bw / 2)},${Math.round(p.y + l[1] - bh / 2)})`);
        g.append("rect").attr("width", bw).attr("height", bh).attr("rx", 5).attr("fill", "#FFFFFF")
          .attr("stroke", "#D6D6D6").attr("stroke-width", 0.8);
        if (sak) bock(g, 7 + 5.5, 13, 5.5);
        g.append("text").attr("x", 7 + (sak ? 16 : 0)).attr("y", 16).attr("font-family", TYP.ui).attr("font-size", 11.5)
          .attr("font-weight", 700).attr("fill", TEXT).text(y.namn);
        g.append("text").attr("x", 7).attr("y", 30).attr("font-family", TYP.ui).attr("font-size", y.harV ? 14 : 11)
          .attr("font-weight", y.harV ? 700 : 400).attr("fill", y.harV ? INK : MJUK).style("font-variant-numeric", "tabular-nums").text(varde);
      });
    }

    // ── Etiketter för orientering (områdeskartan): kommunnamn och tätorter,
    // utan krockar. Räknas om vid zoom; texten behåller sin storlek. ──
    function ritaEtiketter() {
      if (arKommun) return;
      etiketter.selectAll("*").remove();
      const t = transform, k = t.k;
      // +/−-knapparna ligger uppe till höger i kartytan
      const upptagna = zoomPa ? [{ x0: M - 40, x1: M, y0: 0, y1: 74 }] : [];
      const inom = (b) => b.x0 >= 2 && b.y0 >= 2 && b.x1 <= M - 2 && b.y1 <= H - 2;
      const ledig = (b) => inom(b) && !upptagna.some(u => krockar(u, b));
      const halo = (s) => s.attr("stroke", "#FFFFFF").attr("stroke-width", 3).attr("stroke-linejoin", "round")
        .attr("paint-order", "stroke");
      // En etikett per plats: hela länet visar bara kommunnamnen (centralorten
      // heter oftast som kommunen). Inzoomat visas tätorterna, centralorterna
      // först och fler ju mer man zoomar; kommunnamnet står då bara kvar där
      // ingen ort med samma namn syns (t.ex. Hylte, vars centralort är Hyltebruk)
      const minInv = k < 1.5 ? Infinity : k < 2.5 ? 3500 : k < 4.5 ? 1200 : 400;
      const ortStil = (o) => ({ size: o.centralort || o.inv >= 20000 ? 12 : 11, weight: o.centralort ? 700 : 400 });
      const ortLista = k < 1.5 ? [] : orter.filter(o => o.centralort || o.inv >= minInv);
      const placeradeOrter = [];
      ortLista.forEach(o => {
        const [x, y] = t.apply(o.p);
        if (x < 0 || x > M || y < 0 || y > H) return;
        const st = ortStil(o), w = matText(o.namn, st) * 1.06 + 1, h = st.size;
        const prick = { x0: x - 3, x1: x + 3, y0: y - 3, y1: y + 3 };
        if (!ledig(prick)) return;
        const lagen = [
          { tx: x + 6, ty: y + h * 0.35, anchor: "start", b: { x0: x + 5, x1: x + 7 + w, y0: y - h * 0.6, y1: y + h * 0.5 } },
          { tx: x - 6, ty: y + h * 0.35, anchor: "end", b: { x0: x - 7 - w, x1: x - 5, y0: y - h * 0.6, y1: y + h * 0.5 } },
          { tx: x, ty: y - 6, anchor: "middle", b: { x0: x - w / 2 - 1, x1: x + w / 2 + 1, y0: y - 6 - h, y1: y - 4 } },
          { tx: x, ty: y + 6 + h * 0.8, anchor: "middle", b: { x0: x - w / 2 - 1, x1: x + w / 2 + 1, y0: y + 4, y1: y + 7 + h } }
        ];
        const l = lagen.find(q => ledig(q.b));
        if (!l) return;
        upptagna.push(prick, l.b);
        placeradeOrter.push({ o, x, y, l, st });
      });
      // Kommunnamnet ska inte hamna tätt intill orten med samma namn
      const sammaNamn = new Map(placeradeOrter.map(q => [String(q.o.namn).toUpperCase(), q.l.b]));
      const nara = (b, txt) => { const o = sammaNamn.get(txt); if (!o) return false;
        return krockar(b, { x0: o.x0 - 30, x1: o.x1 + 30, y0: o.y0 - 22, y1: o.y1 + 22 }); };
      // Kommunnamn: feta, i kommunens inre (inga versaler, grafiska manualen).
      // Jämförelsen med ortnamnen görs fortfarande skiftlägesoberoende.
      const kommunEt = [];
      if (k < 5) kommunPunkt.forEach((p, namn) => {
        if (!p || !namn || sammaNamn.has(String(namn).toUpperCase())) return;
        const [x, y] = t.apply([p.x, p.y]);
        const txt = String(namn);
        const w = matText(txt, { size: 12, weight: 700 }) * 1.04, h = 12;
        for (const dy of [0, -16, 16, -32, 32, -48, 48]) {
          const b = { x0: x - w / 2 - 2, x1: x + w / 2 + 2, y0: y + dy - h / 2 - 2, y1: y + dy + h / 2 + 2 };
          if (ledig(b) && !nara(b, txt.toUpperCase())) { upptagna.push(b); kommunEt.push({ txt, x, y: y + dy }); break; }
        }
      });
      // Områdesnamn när man har zoomat in så att de får plats i ytan
      const omradeEt = [];
      if (k >= 3) {
        if (!omradePunkt) omradePunkt = new Map(ytor.map(y => [y.kod, etikettPunkt(y.f, proj)]));
        ytor.forEach(y => {
          const p = omradePunkt.get(y.kod); if (!p) return;
          const [x, yy] = t.apply([p.x, p.y]);
          const w = matText(y.namn, { size: 10.5, weight: 400 });
          if (p.d * k * 2 < Math.min(w * 0.75, 70) || x < 0 || x > M || yy < 0 || yy > H) return;
          const b = { x0: x - w / 2 - 1, x1: x + w / 2 + 1, y0: yy - 7, y1: yy + 6 };
          if (ledig(b)) { upptagna.push(b); omradeEt.push({ txt: y.namn, x, y: yy }); }
        });
      }
      omradeEt.forEach(e => halo(etiketter.append("text").attr("x", e.x).attr("y", e.y + 3.5).attr("text-anchor", "middle")
        .attr("font-family", TYP.ui).attr("font-size", 10.5).attr("font-style", "italic").attr("fill", MJUK)).text(e.txt));
      kommunEt.forEach(e => halo(etiketter.append("text").attr("x", e.x).attr("y", e.y + 4.2).attr("text-anchor", "middle")
        .attr("font-family", TYP.ui).attr("font-size", 12).attr("font-weight", 700)
        .attr("fill", TEXT)).text(e.txt));
      placeradeOrter.forEach(({ o, x, y, l, st }) => {
        etiketter.append("circle").attr("cx", x).attr("cy", y).attr("r", o.centralort ? 2.6 : 2.1)
          .attr("fill", INK).attr("stroke", "#FFFFFF").attr("stroke-width", 1.1);
        halo(etiketter.append("text").attr("x", l.tx).attr("y", l.ty).attr("text-anchor", l.anchor)
          .attr("font-family", TYP.ui).attr("font-size", st.size).attr("font-weight", st.weight).attr("fill", INK)).text(o.namn);
      });
    }

    // ── Verktygstips: bredvid ytan, aldrig över den ──
    function tipHtml(y) {
      const d = y.d;
      const under = `${arKommun ? "" : `${esc(y.kommun)}${ar ? ", " : ""}`}${ar}`;
      const rubrik = `<div class="hlv-tt-rubrik"><span class="hlv-tt-ar">${esc(y.namn)}</span>${under ? `<span class="hlv-tt-under">${under}</span>` : ""}</div>`;
      if (!y.harV) {
        const txt = saknasText || `För få svarande för att redovisa en siffra${minN ? ` (färre än ${fmtTal(minN)})` : ""}.`;
        return `<div class="hlv-tt">${rubrik}<div class="hlv-karta-tt-tom">${txt}</div>` +
          (lan ? `<div class="hlv-tt-fot">Länet: ${fmtVE(lan.v)}.</div>` : "") + `</div>`;
      }
      const ki = d.l != null && d.h != null ? `<span class="hlv-tt-ki">${fmtV(d.l)}–${fmtV(d.h)}</span>` : "";
      const egen = arKommun ? "Kommunen" : "Området";
      const rader = `<tr><td class="hlv-tt-namn"><span class="hlv-tt-prick hlv-tt-prick--ruta" style="--farg:${fargFor(d.v)}"></span>${egen}</td>` +
        `<td class="hlv-tt-fokus"><span class="hlv-tt-v">${fmtVE(d.v)}</span>${ki}</td></tr>` +
        (lan ? `<tr><td class="hlv-tt-namn">${esc(lan.namn || "Länet")}</td><td><span class="hlv-tt-v hlv-tt-v--mjuk">${fmtVE(lan.v)}</span>` +
          (lan.l != null && lan.h != null ? `<span class="hlv-tt-ki">${fmtV(lan.l)}–${fmtV(lan.h)}</span>` : "") + `</td></tr>` : "");
      const diff = d.d != null ? d.d : (lan ? d.v - lan.v : null);
      const test = arSak(y.utfall) ? `<span class="hlv-karta-tt-sak">${BOCK_SVG}statistiskt säkerställt ${SAK[y.utfall]} än länet</span>`
        : y.utfall === "ingen" ? "ingen statistiskt säkerställd skillnad mot länet"
        : "skillnaden är inte testad";
      const fot = utanTest ? [
        diff != null ? `Skillnad mot länet: <b>${fmtDiff(diff)}</b> ${enhetDiff}.` : null,
        "Inga konfidensintervall och inga tester."
      ].filter(Boolean).join(" ") : [
        diff != null ? `Skillnad mot länet: <b>${fmtDiff(diff)}</b> ${enhetDiff}; ${test}.` : null,
        "Små siffror: 95 % konfidensintervall.",
        d.n != null ? `${fmtTal(d.n)} svarande.` : null,
        d.o ? `<b>Färre än ${fmtTal(osakerN)} svarande: siffran är mer osäker.</b>` : null
      ].filter(Boolean).join(" ");
      return `<div class="hlv-tt">${rubrik}<table class="hlv-tt-tabell"><thead><tr><th></th><th>${ar || "Värde"}</th></tr></thead>` +
        `<tbody>${rader}</tbody></table><div class="hlv-tt-fot">${fot}</div></div>`;
    }
    // bara_sida: lyckas bara om tipset får plats till höger eller vänster om rutan
    function placeraTip(ruta, baraSida = false, foredraVanster = false) {
      const node = tooltip.el.node(), body = ram.body.node();
      const b = body.getBoundingClientRect(), c = ram.container.node().getBoundingClientRect();
      const vw = document.documentElement.clientWidth, vh = window.innerHeight;
      const minX = Math.max(c.left, 0) - b.left + 4, maxX = Math.min(c.right, vw) - b.left - 4;
      const minY = Math.max(c.top, 0) - b.top + 4, maxY = Math.min(c.bottom, vh) - b.top - 4;
      node.style.maxWidth = `${Math.round(Math.min(320, Math.max(200, maxX - minX)))}px`;
      const w = node.offsetWidth, h = node.offsetHeight, luft = 12;
      const x0 = ruta.left - b.left, x1 = ruta.right - b.left, y0 = ruta.top - b.top, y1 = ruta.bottom - b.top;
      const hoger = x1 + luft, vanster = x0 - luft - w;
      // foredraVanster: tipset får inte läggas till höger (där listan ligger)
      const farH = !foredraVanster && hoger + w <= maxX, farV = vanster >= minX;
      let left, top;
      // Bred ruta: helst till vänster om ytan; annars ovanför eller under
      // den inom kartkolumnen; först sist till höger, över förklaringen
      const kartH = svg.node().getBoundingClientRect().right - b.left;
      const ovanY = y0 - luft - h, underY = y1 + luft;
      const vertikalt = bred && !farV && kartH - minX >= w && (ovanY >= minY || underY + h <= maxY);
      if (vertikalt) {
        left = Math.max(minX, Math.min(kartH - w, (x0 + x1) / 2 - w / 2));
        top = ovanY >= minY ? ovanY : underY;
      } else if (farH || farV) {
        left = bred ? (farV ? vanster : hoger)
          : farH && (!farV || (x0 + x1) / 2 < (minX + maxX) / 2) ? hoger : vanster;
        top = Math.max(minY, Math.min(maxY - h, (y0 + y1) / 2 - h / 2));
      } else if (baraSida) {
        return false;
      } else {
        left = Math.max(minX, Math.min(maxX - w, (x0 + x1) / 2 - w / 2));
        const ovan = y0 - luft - h, under = y1 + luft;
        top = ovan >= minY ? ovan : (under + h <= maxY ? under : Math.max(minY, ovan));
      }
      node.style.left = `${Math.round(left)}px`;
      node.style.top = `${Math.round(top)}px`;
      return true;
    }
    let aktivYta = null, drar = false;
    function markera(y) {
      hoverG.selectAll("*").remove();
      aktivYta = y;
      if (!y) return;
      const d = path(huvuddelar(y.f));
      // Markeringen är orange (profilens), så att den inte förväxlas med den
      // mörka konturen för säkerställd skillnad
      hoverG.append("path").attr("d", d).attr("fill", "none").attr("stroke", "#FFFFFF").attr("stroke-width", 4.4)
        .attr("stroke-linejoin", "round").attr("vector-effect", "non-scaling-stroke");
      hoverG.append("path").attr("d", d).attr("fill", "none").attr("stroke", MARKERA).attr("stroke-width", 2.4)
        .attr("stroke-linejoin", "round").attr("vector-effect", "non-scaling-stroke");
    }
    function visaTip(y, event) {
      if (y !== aktivYta || tooltip.el.style("display") === "none") {
        markera(y);
        tooltip.visa(tipHtml(y), { x: 0, y: 0 });
      }
      const yr = ytaSel.filter(q => q === y).node().getBoundingClientRect();
      const kr = svg.node().getBoundingClientRect();
      // Helst bredvid hela ytan; går inte det (stora ytor, smal skärm) läggs
      // tipset vid pekaren, ovanför eller under den
      const ytan = { left: Math.max(yr.left, kr.left), right: Math.min(yr.right, kr.right), top: Math.max(yr.top, kr.top), bottom: Math.min(yr.bottom, kr.bottom) };
      const pekare = event && event.clientX != null
        ? { left: event.clientX - 12, right: event.clientX + 12, top: event.clientY - 14, bottom: event.clientY + 14 } : null;
      // Från listan (ingen pekare i kartan): helst till vänster, bort från listan
      const franLista = !event && bred;
      if (!placeraTip(ytan, true, franLista)) {
        const storYta = ytan.right - ytan.left > 60 || ytan.bottom - ytan.top > 60;
        placeraTip(pekare && storYta ? pekare : ytan, false, franLista);
      }
    }
    function doljTip() { tooltip.dolj(); markera(null); }
    ytaSel.on("pointermove", (event, y) => { if (!drar && event.pointerType === "mouse") visaTip(y, event); })
      .on("pointerdown", (event, y) => { if (event.pointerType !== "mouse") visaTip(y, event); })
      .on("pointerleave", (event) => { if (event.pointerType === "mouse") doljTip(); });
    svg.on("pointerleave.tip", (event) => { if (event.pointerType === "mouse") doljTip(); });

    // ── Zoom ──
    let zoom = null, flyttad = false;
    // Tryck på tom yta i kartan stänger tipset
    svg.on("pointerdown.tip", (event) => { if (event.target === svg.node() || event.target.classList.contains("hlv-karta-fang")) doljTip(); });
    const zoomPa = !arKommun && opt.zoom !== false;
    const hint = zoomPa ? kartyta.append("div").attr("class", "hlv-karta-hint").attr("aria-hidden", "true")
      .text("Zooma med Ctrl + rullning, nyp eller knapparna") : null;
    let hintTimer = null;
    const visaHint = () => { hint.classed("synlig", true); clearTimeout(hintTimer); hintTimer = setTimeout(() => hint.classed("synlig", false), 1500); };
    function zoomaRuta([[x0, y0], [x1, y1]], { maxK = 8, animera = true } = {}) {
      const k = Math.max(1, Math.min(maxK, 0.88 / Math.max((x1 - x0) / M, (y1 - y0) / H)));
      // zoom.transform håller inte kartan inom ramen själv: begränsa här, så
      // att den inte hoppar vid nästa drag
      const t = zoom.constrain()(d3.zoomIdentity.translate(M / 2 - k * (x0 + x1) / 2, H / 2 - k * (y0 + y1) / 2).scale(k),
        [[0, 0], [M, H]], zoom.translateExtent());
      if (!animera || reduceraRorelse()) svg.call(zoom.transform, t);
      else svg.transition().duration(750).ease(d3.easeCubicInOut).call(zoom.transform, t);
    }
    function zoomaKommun(namn, animera = true) {
      valdKommun = namn;
      uppdateraZoomval();
      if (!zoom) return;
      if (!namn) return animera && !reduceraRorelse() ? svg.transition().duration(750).ease(d3.easeCubicInOut).call(zoom.transform, d3.zoomIdentity)
        : svg.call(zoom.transform, d3.zoomIdentity);
      const f = kommunFeat.find(q => (q.properties || {})[kommunFalt] === namn);
      if (f) zoomaRuta(path.bounds(f), { animera });
    }
    if (zoomPa) {
      zoom = d3.zoom().scaleExtent([1, 16]).extent([[0, 0], [M, H]]).translateExtent([[0, 0], [M, H]])
        // Ctrl + mushjul: ett hack (deltaY ≈ 100) ger ×1,5; nyp på styrplatta
        // (små deltaY med ctrlKey) förstärks som i d3:s standard
        .wheelDelta((e) => -e.deltaY * (e.deltaMode === 1 ? 0.05 : e.deltaMode ? 1 : 0.002) * (Math.abs(e.deltaY) >= 40 ? 2.9 : 10))
        .filter((event) => {
          if (event.type === "wheel") { if (!event.ctrlKey) { visaHint(); return false; } return true; }
          if (event.type === "touchstart") return event.touches.length >= 2 || transform.k > 1.01;
          return (!event.ctrlKey || event.type === "wheel") && !event.button;
        })
        // Tipset stängs först när kartan faktiskt flyttas (ett tryck ger också
        // en mousedown, som startar en zoomgest utan rörelse)
        .on("start", (event) => { flyttad = false; if (event.sourceEvent && event.sourceEvent.type !== "wheel") drar = true; })
        .on("zoom", (event) => {
          if (event.sourceEvent) flyttad = true;
          transform = event.transform;
          lager.attr("transform", transform);
          monster.attr("patternTransform", `rotate(45) scale(${1 / transform.k})`);
          ritaEtiketter();
          if (event.sourceEvent) doljTip();
        })
        .on("end", (event) => {
          drar = false;
          svg.style("touch-action", transform.k > 1.01 ? "none" : "pan-y");
          if (flyttad && valdKommun !== null) { valdKommun = null; uppdateraZoomval(); }
          if (transform.k <= 1.01 && valdKommun === null) uppdateraZoomval(true);
          byggExport();
        });
      svg.call(zoom).on("dblclick.zoom", null);
      // +/−
      const pm = kartyta.append("div").attr("class", "hlv-karta-pm");
      const steg = (f) => reduceraRorelse() ? svg.call(zoom.scaleBy, f) : svg.transition().duration(300).call(zoom.scaleBy, f);
      pm.append("button").attr("type", "button").attr("class", "graf-ikonknapp").attr("aria-label", "Zooma in")
        .html('<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>')
        .on("click", () => steg(1.8));
      pm.append("button").attr("type", "button").attr("class", "graf-ikonknapp").attr("aria-label", "Zooma ut")
        .html('<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14"/></svg>')
        .on("click", () => steg(1 / 1.8));
    }

    // ── Zoomval: Hela länet + en knapp per kommun (norr till söder) ──
    let zoomKnappar = null;
    function uppdateraZoomval(hela = false) {
      if (!zoomKnappar) return;
      zoomKnappar.attr("aria-pressed", d => String(d === valdKommun && (d !== null || hela || transform.k <= 1.01)));
      // Smal ruta: rulla raden så att den valda knappen syns (utan att rulla sidan)
      const vald = zoomKnappar.filter(function () { return this.getAttribute("aria-pressed") === "true"; }).node();
      const rad = vald && vald.parentNode;
      if (rad && rad.scrollWidth > rad.clientWidth) {
        const l = vald.offsetLeft - rad.offsetLeft, r = l + vald.offsetWidth;
        if (l < rad.scrollLeft) rad.scrollLeft = Math.max(0, l - 24);
        else if (r > rad.scrollLeft + rad.clientWidth) rad.scrollLeft = r - rad.clientWidth + 24;
      }
    }
    if (zoomval) {
      zoomval.append("div").attr("class", "hlv-karta-rubrik").attr("id", `${uid}-zoomrubrik`).text("Zooma till");
      const namnK = kommunFeat.map(f => (f.properties || {})[kommunFalt]).filter(Boolean);
      const ordning = lista(opt.kommunOrdning).filter(n => namnK.includes(n));
      const norrSoder = namnK.filter(n => !ordning.includes(n))
        .sort((a, b) => (kommunPunkt.get(a) || { y: 0 }).y - (kommunPunkt.get(b) || { y: 0 }).y);
      const val = [null, ...ordning, ...norrSoder];
      const rad = zoomval.append("div").attr("class", "hlv-karta-zoomknappar").attr("role", "group").attr("aria-labelledby", `${uid}-zoomrubrik`);
      zoomKnappar = rad.selectAll("button").data(val).join("button").attr("type", "button").attr("class", "hlv-karta-val")
        .text(d => d === null ? "Hela länet" : d)
        .on("click", (event, d) => zoomaKommun(d));
      uppdateraZoomval(true);
    }

    // ── Förklaringen ──
    const legendB = bred ? sidaB : Math.min(W, 420);
    const legendEl = sida.append("div").attr("class", "hlv-karta-legend");
    const legendSvg = ritaLegend(legendEl, legendB);

    // ── Lista: områden som skiljer sig statistiskt säkerställt från länet ──
    if (!arKommun) {
      const listEl = sida.append("div").attr("class", "hlv-karta-lista");
      listEl.append("div").attr("class", "hlv-karta-rubrik").text("Skiljer sig från länet");
      if (!sakYtor.length) {
        listEl.append("p").attr("class", "hlv-karta-tom").text(`${enhetNamn.ingen} skiljer sig statistiskt säkerställt från länet${ar ? ` ${ar}` : ""}.`);
      }
      [["hogre", "Högre än länet"], ["lagre", "Lägre än länet"]].forEach(([u, rubrik]) => {
        const poster = sakYtor.filter(y => y.utfall === u).sort((a, b) => u === "hogre" ? b.d.v - a.d.v : a.d.v - b.d.v);
        if (!poster.length) return;
        listEl.append("div").attr("class", "hlv-karta-underrubrik").text(rubrik);
        const ul = listEl.append("ul");
        const MAX = 8;
        poster.slice(0, MAX).forEach(y => {
          const b = ul.append("li").append("button").attr("type", "button").attr("class", "hlv-karta-post")
            .attr("aria-label", `${y.namn}, ${y.kommun}: ${fmtVE(y.d.v)}, statistiskt säkerställt ${SAK[u]} än länet. Visa på kartan.`);
          b.append("span").attr("class", "hlv-karta-post-ikon").html(BOCK_SVG);
          const namn = b.append("span").attr("class", "hlv-karta-post-namn");
          namn.append("span").text(y.namn);
          namn.append("span").attr("class", "hlv-karta-post-kommun").text(y.kommun);
          b.append("span").attr("class", "hlv-karta-post-varde").text(fmtVE(y.d.v));
          const visa = () => { const yr = ytaSel.filter(q => q === y).node(); if (yr) visaTip(y, null); };
          b.on("mouseenter focus", visa).on("mouseleave blur", doljTip)
            .on("click", () => {
              if (zoom) {
                valdKommun = null; uppdateraZoomval();
                const [[x0, y0], [x1, y1]] = path.bounds(y.f);
                const m = Math.max(x1 - x0, y1 - y0) * 1.6;
                zoomaRuta([[x0 - m, y0 - m], [x1 + m, y1 + m]], { maxK: 6 });
                setTimeout(() => visaTip(y, null), reduceraRorelse() ? 30 : 800);
              } else visa();
            });
        });
        if (poster.length > MAX) ul.append("li").attr("class", "hlv-karta-fler").text(`och ${poster.length - MAX} till (se tabellen)`);
      });
    }

    // ── Kommunkartan: kompakt lista norr till söder med värde, 95 % KI och
    // grön bock vid säkerställd skillnad; länet som jämförelserad sist ──
    if (arKommun) {
      const listEl = sida.append("div").attr("class", "hlv-karta-lista hlv-karta-kommunlista");
      const huvud = listEl.append("div").attr("class", "hlv-karta-listhuvud");
      huvud.append("span").attr("class", "hlv-karta-rubrik").text(`${enhetNamn.flera.charAt(0).toUpperCase()}${enhetNamn.flera.slice(1)}, norr till söder`);
      if (ytor.some(q => q.harV && q.d.l != null && q.d.h != null))
        huvud.append("span").attr("class", "hlv-karta-listki").attr("aria-hidden", "true").text("95 % KI");
      const ordn = lista(opt.kommunOrdning);
      const pos = (q) => { const i = ordn.indexOf(q.namn); return i >= 0 ? i : 1000 + ((kommunPunkt.get(q.namn) || {}).y || 0); };
      const ul = listEl.append("ul");
      const radInnehall = (b, namn, v, l, h, sak) => {
        b.append("span").attr("class", "hlv-karta-post-ikon").html(sak ? BOCK_SVG : '<span class="hlv-karta-bock-plats"></span>');
        b.append("span").attr("class", "hlv-karta-post-namn").append("span").text(namn);
        b.append("span").attr("class", "hlv-karta-post-ki").text(v != null && l != null && h != null ? `${fmtV(l)}–${fmtV(h)}` : "");
        b.append("span").attr("class", "hlv-karta-post-varde").text(v != null ? fmtVE(v) : "–");
      };
      [...ytor].sort((a, b) => pos(a) - pos(b)).forEach(y => {
        const sak = y.harV && arSak(y.utfall);
        const b = ul.append("li").append("button").attr("type", "button").attr("class", "hlv-karta-post")
          .attr("aria-label", `${y.namn}: ${y.harV ? `${fmtVE(y.d.v)}${y.d.l != null && y.d.h != null ? `, 95 % konfidensintervall ${fmtV(y.d.l)}–${fmtV(y.d.h)}` : ""}` : utanTest ? "uppgift saknas" : "för få svarande"}` +
            `${sak ? `, statistiskt säkerställt ${SAK[y.utfall]} än länet` : ""}.`);
        radInnehall(b, y.namn, y.harV ? y.d.v : null, y.harV ? y.d.l : null, y.harV ? y.d.h : null, sak);
        b.on("mouseenter focus", () => visaTip(y, null)).on("mouseleave blur", doljTip).on("click", () => visaTip(y, null));
      });
      if (lan) {
        const li = ul.append("li").attr("class", "hlv-karta-post-lan").append("div").attr("class", "hlv-karta-post");
        radInnehall(li, `${lan.namn || "Halland"} (länet)`, lan.v, lan.l, lan.h, false);
      }
    }

    // ── Exporten: karta + förklaring sida vid sida ──
    function byggExport() {
      while (exportNod.firstChild) exportNod.removeChild(exportNod.firstChild);
      const lb = Math.min(legendB, 300), lh = +legendSvg.attr("height");
      const eW = M + 28 + lb, eH = Math.max(H, lh);
      exportNod.setAttribute("viewBox", `0 0 ${eW} ${eH}`);
      [...svg.node().childNodes].forEach(n => exportNod.appendChild(n.cloneNode(true)));
      const g = document.createElementNS(NS, "g");
      g.setAttribute("transform", `translate(${M + 28},0)`);
      [...legendSvg.node().childNodes].forEach(n => g.appendChild(n.cloneNode(true)));
      exportNod.appendChild(g);
      exportMatt.width = eW; exportMatt.height = eH;
      if (exportOpt) { exportOpt.width = eW; exportOpt.height = eH; }
    }

    // ── Första läget ──
    if (zoom) {
      if (valdKommun) zoomaKommun(valdKommun, false);
      else svg.call(zoom.transform, d3.zoomIdentity);
    } else ritaEtiketter();
    if (!zoom) byggExport();

    if (egenRam && !exportOpt && opt.verktyg !== false) {
      exportOpt = { title: opt.titel || "karta", subtitle: underrubrik, caption: ram.captionEl.text(),
        width: exportMatt.width, height: exportMatt.height, logo: opt.logo || LOGO, altText, info: opt.info || null };
      addExportButton(ram.container, exportNod, exportOpt);
    }
    // addExportButton sätter role/aria på den första .graf-svg: behåll kartans text
    svg.attr("role", "img").attr("aria-label", altText);
    ritad = { zoomaKommun };
  }

  // ===========================================================================
  // FÖRKLARINGEN (SVG, så att den följer med exporten)
  // ===========================================================================
  function ritaLegend(mal, B) {
    const s = mal.append("svg").attr("class", "hlv-karta-legend-svg").attr("aria-hidden", "true");
    const bw = Math.min(B, 300);
    let y = 0;
    s.append("text").attr("x", 0).attr("y", 13).attr("font-family", TYP.ui).attr("font-size", 12.5).attr("font-weight", 700)
      .attr("fill", INK).text(`${matt}${ar ? `, ${ar}` : ""}`);
    y = 22;
    // Stegen med klassgränserna under och länets nivå ovanför
    const n = nKlass, sw = (bw - (n - 1) * 2) / n;
    const xFor = (v) => {
      // läget inom klassen (de öppna ändklasserna får ett steg i bredd)
      const i = klassFor(v);
      const lo = i === 0 ? (granser[0] ?? v) - stegGrans : granser[i - 1];
      const hi = i === granser.length ? (granser[granser.length - 1] ?? v) + stegGrans : granser[i];
      const f = Math.max(0.04, Math.min(0.96, (avrunda(v) - lo) / ((hi - lo) || 1)));
      return i * (sw + 2) + f * sw;
    };
    if (lan && n > 1) {
      const lx = xFor(lan.v);
      const txt = `Länet ${fmtVE(lan.v)}`;
      const tw = matText(txt, { size: 11.5, weight: 700 });
      const tx = Math.max(tw / 2, Math.min(bw - tw / 2, lx));
      s.append("text").attr("x", tx).attr("y", y + 10).attr("text-anchor", "middle").attr("font-family", TYP.ui)
        .attr("font-size", 11.5).attr("font-weight", 700).attr("fill", INK).text(txt);
      s.append("path").attr("d", `M${lx - 4.5},${y + 14} L${lx + 4.5},${y + 14} L${lx},${y + 19.5} Z`).attr("fill", INK);
      y += 22;
    }
    d3.range(n).forEach(i => s.append("rect").attr("x", i * (sw + 2)).attr("y", y).attr("width", sw).attr("height", 13)
      .attr("rx", i === 0 || i === n - 1 ? 2 : 0).attr("fill", farger[i]));
    if (lan && n > 1) s.append("line").attr("x1", xFor(lan.v)).attr("x2", xFor(lan.v)).attr("y1", y - 1).attr("y2", y + 14)
      .attr("stroke", INK).attr("stroke-width", 1.4);
    granser.forEach((g, i) => s.append("text").attr("x", (i + 1) * (sw + 2) - 1).attr("y", y + 27).attr("text-anchor", "middle")
      .attr("font-family", TYP.ui).attr("font-size", 11.5).attr("fill", TEXT).style("font-variant-numeric", "tabular-nums").text(fmtG(g)));
    if (n === 1 && medV.length) s.append("text").attr("x", 0).attr("y", y + 27).attr("font-family", TYP.ui).attr("font-size", 11.5)
      .attr("fill", TEXT).text("Alla ytor i samma klass");
    y += 42;
    // Symbolerna
    const post = (ritaSymbol, text) => {
      const rader = radbryt(text, bw - 30, { size: 12, weight: 400 });
      ritaSymbol(s.append("g").attr("transform", `translate(0,${y})`));
      rader.forEach((r, i) => s.append("text").attr("x", 30).attr("y", y + 10.5 + i * 15).attr("font-family", TYP.ui)
        .attr("font-size", 12).attr("fill", TEXT).text(r));
      y += Math.max(18, rader.length * 15 + 5);
    };
    if (arKommun) {
      if (ytor.some(q => q.harV && arSak(q.utfall))) post(g => bock(g, 9, 6.5, 6), "Statistiskt säkerställd skillnad mot länet");
    } else if (sakYtor.length) {
      post(g => {
        g.append("rect").attr("x", 2).attr("y", 0.5).attr("width", 18).attr("height", 12).attr("rx", 1.5).attr("fill", farger[Math.floor(n / 2)])
          .attr("stroke", "#FFFFFF").attr("stroke-width", 3.4);
        g.append("rect").attr("x", 2).attr("y", 0.5).attr("width", 18).attr("height", 12).attr("rx", 1.5).attr("fill", "none")
          .attr("stroke", INK).attr("stroke-width", 1.7);
      }, "Kraftig kontur: statistiskt säkerställd skillnad mot länet");
    }
    if (utanV.length) {
      post(g => {
        const p = s.select(`#${uid}-legmonster`).empty()
          ? s.append("defs").append("pattern").attr("id", `${uid}-legmonster`).attr("patternUnits", "userSpaceOnUse")
            .attr("width", 5).attr("height", 5).attr("patternTransform", "rotate(45)") : null;
        if (p) { p.append("rect").attr("width", 5).attr("height", 5).attr("fill", INGEN.bas);
          p.append("line").attr("x1", 0.6).attr("x2", 0.6).attr("y1", 0).attr("y2", 5).attr("stroke", INGEN.streck).attr("stroke-width", 1.1); }
        g.append("rect").attr("x", 2).attr("y", 0.5).attr("width", 18).attr("height", 12).attr("rx", 1.5)
          .attr("fill", `url(#${uid}-legmonster)`).attr("stroke", "#D6D6D6").attr("stroke-width", 0.8);
      }, utanTest ? `Uppgift saknas (${utanV.length} ${utanV.length === 1 ? enhetNamn.en : enhetNamn.flera})`
        : `För få svarande${minN ? `, färre än ${fmtTal(minN)}` : ""} (${utanV.length} ${utanV.length === 1 ? enhetNamn.en : enhetNamn.flera})`);
    }
    // Osäkra skattningar: bara en diskret rad (verktygstipset säger det per yta)
    const osakra = ytor.filter(q => q.harV && q.d.o).length;
    if (osakra) {
      const txt = `${osakra} ${osakra === 1 ? enhetNamn.en : enhetNamn.flera} har ${minN ? `${fmtTal(minN)}–${fmtTal(osakerN - 1)}` : `färre än ${fmtTal(osakerN)}`} svarande: siffran är mer osäker (se verktygstipset).`;
      radbryt(txt, bw, { size: 11.5 }).forEach((r, i) => s.append("text").attr("x", 0).attr("y", y + 9 + i * 14)
        .attr("font-family", TYP.ui).attr("font-size", 11.5).attr("fill", MJUK).text(r));
      y += radbryt(txt, bw, { size: 11.5 }).length * 14 + 6;
    }
    s.attr("width", bw).attr("height", y).attr("viewBox", `0 0 ${bw} ${y}`);
    return s;
  }

  return {
    node: ram.node(),
    ram,
    klasser: { granser: granser.slice(), farger: farger.slice() },
    exportSvg: exportNod,
    exportMatt,
    altText,
    zoomaTill(namn) { if (ritad) ritad.zoomaKommun(namn || null); else valdKommun = namn || null; },
    // Tar bort kartan ur ramen (t.ex. när figuren växlar till diagrammet)
    forstor() {
      stangd = true;
      if (ro) ro.disconnect();
      tooltip.dolj(); tooltip.el.remove();
      ram.svgWrap.selectAll(".hlv-karta").remove();
    }
  };
}
