// Gör källhänvisningarna i löptexten till numrerade, klickbara hänvisningar.
//
// Källförteckningen (.kr-rapport-kallor-lista i kapitlets _kallor.qmd) är den enda
// platsen där en källa beskrivs. Varje post börjar med "Namn (år)." och har en länk.
// Modulen läser posterna, letar upp hänvisningarna i kapitlets text och ersätter dem
// med nummer (se "Numrerade hänvisningar" nedan). Ett kort med hela referensen och
// länken visas när pekaren hålls över numret, och ett klick öppnar källan i en ny flik.
// En post utan länk leder i stället till sin rad i källförteckningen.
//
// Skrivsätt som känns igen i källfilerna:
//   (Riksbanken 2025a)                  hela "Riksbanken 2025a" blir länk
//   (SCB 2026a; Tillväxtverket 2026a)   en länk per källa
//   (Reglab 2014, 2018)                 "Reglab 2014" och "2018" blir var sin länk
//   (IFAU 2017, s. 30)                  sidhänvisningen står kvar som text
//   Riksbanken (2025a) visar att ...    hela "Riksbanken (2025a)" blir länk
//   Riksbankens (2025a) bedömning ...   genitiv-s går bra
//   Reglab (2014, 2018)                 åren blir var sin länk
//   (Thelin och Urbas 2025)             posten "Thelin, M. och Urbas, A. (2025)."
//   (Şahin m.fl. 2014)                  poster med tre eller fler författare
//
// Inget skrivs för hand i kapitelfilerna: en hänvisning blir länk så snart posten finns
// i källförteckningen. Förteckningen läggs sist i en utfällbar ram (se ramaIn nedan). Kontrollen _claude_arbete/kontroll-kallor.mjs använder samma
// tolkning och rapporterar hänvisningar som saknar post och poster som aldrig används.

const AR = "\\d{4}[a-z]?|u\\.å\\.";
const BOKSTAV = "\\p{L}\\p{N}";

const slugga = (t) => t.toLowerCase()
  .replace(/[åä]/g, "a").replace(/ö/g, "o").replace(/[éè]/g, "e").replace(/ş/g, "s")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const escapa = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// "Thelin, M. och Urbas, A." → ["Thelin och Urbas"]
// "Şahin, A., Song, J., Topa, G. och Violante, G. L." → ["Şahin, Song, Topa och Violante", "Şahin m.fl."]
// "Riksbanken" → ["Riksbanken"]
export function namnvarianter(namn) {
  const utanInitialer = namn
    .replace(/,\s(?:[A-ZÅÄÖÉ]\.(?:\s|-)?)+/g, " ")
    .replace(/\s+,/g, ",").replace(/\s+/g, " ").replace(/,$/, "").trim();
  const varianter = [utanInitialer];
  const forfattare = utanInitialer.split(/,\s|\soch\s|\s&\s/).filter(Boolean);
  if (forfattare.length >= 3) varianter.push(`${forfattare[0]} m.fl.`);
  return varianter;
}

// Tolkar en post i källförteckningen. Returnerar null när posten inte börjar med "Namn (år)".
export function tolkaPost(text) {
  const m = text.trim().match(new RegExp(`^(.+?)\\s\\((${AR})\\)`, "u"));
  if (!m) return null;
  return { namn: m[1].trim(), ar: m[2], nycklar: namnvarianter(m[1].trim()).map((n) => `${n} ${m[2]}`) };
}

// Mönstret som hittar "Namn år" och "Namn (år" för de namn som finns i förteckningen.
// Längre namn prövas först, så att "Tillväxtverket och SCB" går före "SCB".
export function hanvisningsMonster(namn) {
  const alt = [...new Set(namn)].sort((a, b) => b.length - a.length).map(escapa).join("|");
  return new RegExp(`(?<![${BOKSTAV}])(${alt})(s?)\\s(\\()?(${AR})(?![${BOKSTAV}])`, "gu");
}

const FLER_AR = new RegExp(`(,\\s|\\soch\\s)(\\d{4}[a-z]?)(?![${BOKSTAV}])`, "uy");

// Hittar hänvisningarna i en textsträng. `finns(nyckel)` avgör om källan finns.
// Returnerar [{ start, slut, nyckel }] i stigande ordning, utan överlapp.
export function hittaHanvisningar(text, monster, finns) {
  const traffar = [];
  monster.lastIndex = 0;
  let m;
  while ((m = monster.exec(text))) {
    const [hela, namn, , parentes, ar] = m;
    const nyckel = `${namn} ${ar}`;
    let slut = m.index + hela.length;
    if (finns(nyckel)) {
      if (parentes && text[slut] === ")") traffar.push({ start: m.index, slut: slut + 1, nyckel });
      else if (parentes) traffar.push({ start: slut - ar.length, slut, nyckel });
      else traffar.push({ start: m.index, slut, nyckel });
    }
    // Fler år efter samma namn: "Reglab 2014, 2018" eller "Reglab (2014 och 2018)"
    for (;;) {
      FLER_AR.lastIndex = slut;
      const f = FLER_AR.exec(text);
      if (!f) break;
      const n2 = `${namn} ${f[2]}`;
      slut = FLER_AR.lastIndex;
      if (finns(n2)) traffar.push({ start: slut - f[2].length, slut, nyckel: n2 });
    }
    monster.lastIndex = Math.max(monster.lastIndex, slut);
  }
  return traffar;
}

// ── Numrerade hänvisningar ──
//
// Hänvisningarna skrivs i källfilerna som ovan, men visas som nummer i hakparentes,
// upphöjda efter ordet: källorna numreras i den ordning de först nämns i kapitlet, och
// källförteckningen sist i kapitlet ordnas och numreras på samma sätt.
//
//   ... arbetslösa under året (Arbetsförmedlingen 2026c).   →  ... under året[1].
//   ... sammansättning (Arbetsförmedlingen 2024; Riksbanken 2025a)  →  ... sammansättning[2, 3]
//   Riksbanken (2025a) visar att ...                         →  Riksbanken[3] visar att ...
//   Konjunkturinstitutet (2023, 2026) förklarar ...          →  Konjunkturinstitutet[4, 5] förklarar ...
//   (se Riksbanken 2025a)                                    →  (se Riksbanken[3])
//
// En parentes som bara innehåller hänvisningar ersätts helt av numren. Står hänvisningen
// i en parentes med annan text behålls namnet. Namnet i löpande text behålls alltid,
// eftersom det hör till meningen. Pekaren över ett nummer visar ett kort med hela
// referensen och länken; ett klick öppnar källan i en ny flik.

const SKILJE = /^[\s;,]*(?:(?:och|samt)\s[\s;,]*)?$/u;

// Delar en textsträng i text och hänvisningar. En hänvisning är { nyckel, namn? }, där
// namn är källans namn när det står i samma del ("Riksbanken 2025a").
// Returnerar en lista med enstaka tecken och hänvisningsobjekt.
export function delaIHanvisningar(text, traffar) {
  const delar = [];
  const lagg = (s) => { for (const c of s) delar.push(c); };
  let pos = 0;
  for (const { start, slut, nyckel } of traffar) {
    if (start < pos) continue;
    lagg(text.slice(pos, start));
    const s = text.slice(start, slut);
    if (/^(?:\d|u\.å\.)/.test(s)) delar.push({ nyckel });                 // bara året
    else if (s.endsWith(")")) {                                            // Namn (år)
      const i = s.lastIndexOf("(");
      lagg(s.slice(0, i)); delar.push("("); delar.push({ nyckel }); delar.push(")");
    } else delar.push({ nyckel, namn: s.replace(/\s\S+$/, "") });        // Namn år
    pos = slut;
  }
  lagg(text.slice(pos));

  // Parenteser som bara innehåller hänvisningar blir en grupp: { grupp: [nycklar] }.
  // Mellanslaget före parentesen tas bort, så att numret sitter direkt efter ordet.
  const ut = [];
  for (let i = 0; i < delar.length; i++) {
    if (delar[i] === "(") {
      let j = i + 1;
      const nycklar = []; let skilje = ""; let ren = true;
      for (; j < delar.length && delar[j] !== ")"; j++) {
        const d = delar[j];
        if (d === "(") { ren = false; break; }
        if (typeof d === "string") skilje += d;
        else { if (!SKILJE.test(skilje)) { ren = false; break; } skilje = ""; nycklar.push(d.nyckel); }
      }
      if (ren && j < delar.length && nycklar.length && /^\s*$/.test(skilje)) {
        while (ut.length && typeof ut[ut.length - 1] === "string" && /\s/.test(ut[ut.length - 1])) ut.pop();
        ut.push({ grupp: nycklar });
        i = j;
        continue;
      }
    }
    ut.push(delar[i]);
  }
  return ut;
}

// ── Webbläsardelen ──

const HOPPA_OVER = "a, script, style, svg, button, summary, h1, h2, h3, .kr-rapport-kallor-lista, .cell-output, .observablehq, .graf-ram, .kr-rapport-bildtext, .kr-kallnr";

const kortaUrl = (url) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

export function lankaKallhanvisningar(rapport) {
  const lista = rapport.querySelector(".kr-rapport-kallor-lista");
  if (!lista || rapport.dataset.kallor) return;
  rapport.dataset.kallor = "1";

  // Läs posterna: nyckel → { url, referens, id, p, nr }
  const kallor = new Map();
  const poster = [];
  const namn = [];
  lista.querySelectorAll(":scope > p").forEach((p) => {
    const referens = p.textContent.replace(/\s+/g, " ").trim();
    const post = tolkaPost(referens);
    if (!post) return;
    // Flödessidan (rapport/) har flera kapitel med egna källförteckningar: id:t får kapitlets prefix
    if (!p.id) p.id = `${rapport.dataset.kapitel ? rapport.dataset.kapitel + "-" : ""}kalla-${slugga(post.nycklar[0])}`;
    const lank = p.querySelector("a[href]");
    const uppgift = { url: lank ? lank.href : null, referens, id: p.id, p, nr: 0 };
    poster.push(uppgift);
    post.nycklar.forEach((k) => {
      if (!kallor.has(k)) kallor.set(k, uppgift);
      namn.push(k.slice(0, k.length - post.ar.length - 1));
    });
  });
  if (!kallor.size) return;

  const monster = hanvisningsMonster(namn);
  const vandrare = document.createTreeWalker(rapport, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (!n.nodeValue.trim() || n.parentElement.closest(HOPPA_OVER))
      ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
  });
  const noder = [];
  while (vandrare.nextNode()) noder.push(vandrare.currentNode);

  // Numren delas ut i den ordning källorna först nämns
  let nasta = 1;
  const nummer = (k) => { if (!k.nr) k.nr = nasta++; return k.nr; };

  const nrLank = (k) => {
    const a = document.createElement("a");
    a.className = "kr-kallhanvisning";
    a.textContent = String(nummer(k));
    a.dataset.kalla = k.id;
    a.setAttribute("aria-label", `Källa ${k.nr}: ${k.referens}`);
    if (k.url) { a.href = k.url; a.target = "_blank"; a.rel = "noopener"; }
    else a.href = `#${k.id}`;
    return a;
  };
  const upphojd = (nycklar) => {
    const sup = document.createElement("sup");
    sup.className = "kr-kallnr";
    sup.append("[");
    // Samma källa två gånger i en parentes visas en gång
    [...new Set(nycklar.map((n) => kallor.get(n)))].forEach((k, i) => {
      if (i) sup.append(", ");
      sup.appendChild(nrLank(k));
    });
    sup.append("]");
    return sup;
  };

  noder.forEach((nod) => {
    const text = nod.nodeValue;
    const traffar = hittaHanvisningar(text, monster, (k) => kallor.has(k));
    if (!traffar.length) return;
    const frag = document.createDocumentFragment();
    let buf = "";
    const tom = () => { if (buf) { frag.appendChild(document.createTextNode(buf)); buf = ""; } };
    for (const d of delaIHanvisningar(text, traffar)) {
      if (typeof d === "string") { buf += d; continue; }
      if (d.namn) buf += d.namn;
      tom();
      frag.appendChild(upphojd(d.grupp || [d.nyckel]));
    }
    tom();
    nod.parentNode.replaceChild(frag, nod);
  });

  // Källförteckningen i samma ordning och med samma nummer. Poster som inte nämns i
  // texten (kontroll-kallor.mjs rapporterar dem) hamnar sist, utan nummer.
  const ordning = [...poster.filter((k) => k.nr).sort((a, b) => a.nr - b.nr), ...poster.filter((k) => !k.nr)];
  ordning.forEach((k) => {
    if (k.nr) {
      const nr = document.createElement("span");
      nr.className = "kr-kalla-nr";
      nr.textContent = `${k.nr}.`;
      k.p.prepend(nr);
      k.p.classList.add("kr-kalla-numrerad");
    }
    lista.appendChild(k.p);
  });

  ramaIn(lista, poster.length);
  initKallkort(rapport, poster);
}

// ── Källförteckningen i en utfällbar ram ──
//
// Robin 2026-12-03: förteckningen i en ram med mindre text, som läsaren fäller ut och som
// inte är bredare än löptexten. Avsnittets rubrik ("Källor") flyttas in i raden som fäller
// ut ramen, så att menyn hittar den som förut. Utan skript visas förteckningen öppen.
// En länk till en post i förteckningen (numret för en källa utan egen länk, "Till
// källförteckningen" i kortet eller en adress med #post) fäller ut ramen först.

function ramaIn(lista, antal) {
  if (lista.closest("details.kr-kallor")) return;
  const rubrik = lista.closest(".kr-rapport-sektion")?.querySelector("h2");
  const ram = document.createElement("details");
  ram.className = "kr-kallor";
  const rad = document.createElement("summary");
  if (rubrik) rad.appendChild(rubrik);
  else rad.append("Källor");
  const n = document.createElement("span");
  n.className = "kr-kallor-antal";
  n.textContent = `(${antal})`;
  rad.appendChild(n);
  lista.before(ram);
  ram.append(rad, lista);
  fallUtVidLank();
}

let lyssnarPaLankar = false;
function fallUtVidLank() {
  if (lyssnarPaLankar) return;
  lyssnarPaLankar = true;
  const fallUt = (id, rulla) => {
    if (!id) return;
    let mal = null;
    try { mal = document.getElementById(decodeURIComponent(id)); } catch { return; }
    const ram = mal?.closest("details.kr-kallor");
    if (!ram || ram.open) return;
    ram.open = true;
    if (rulla) mal.scrollIntoView({ block: "center" });
  };
  // Fångas innan länken följs, så att posten syns när sidan rullar dit
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.("a[href*='#']");
    if (!a) return;
    const url = new URL(a.getAttribute("href"), location.href);
    if (url.pathname === location.pathname) fallUt(url.hash.slice(1), false);
  }, true);
  window.addEventListener("hashchange", () => fallUt(location.hash.slice(1), true));
  fallUt(location.hash.slice(1), true);
  // Utskriften tar med hela förteckningen
  window.addEventListener("beforeprint", () => {
    document.querySelectorAll("details.kr-kallor").forEach((d) => { d.open = true; });
  });
}

// ── Kortet som visas när pekaren hålls över ett nummer ──

function initKallkort(rapport, poster) {
  const perId = new Map(poster.map((k) => [k.id, k]));
  const kort = document.createElement("div");
  kort.className = "kr-kallkort";
  kort.setAttribute("role", "tooltip");
  kort.hidden = true;
  document.body.appendChild(kort);

  let aktiv = null;
  let stangTimer = 0;
  let oppnaTimer = 0;
  let senastePekare = "mouse";

  const fyll = (k) => {
    kort.replaceChildren();
    const rubrik = document.createElement("div");
    rubrik.className = "kr-kallkort-nr";
    rubrik.textContent = `Källa ${k.nr}`;
    const ref = document.createElement("div");
    ref.className = "kr-kallkort-ref";
    // Referensen som i förteckningen, utan nummer och utan den korta länken på slutet
    const kopia = k.p.cloneNode(true);
    kopia.querySelectorAll(".kr-kalla-nr").forEach((n) => n.remove());
    kopia.querySelectorAll("a[href]").forEach((a) => a.remove());
    ref.innerHTML = kopia.innerHTML.trim().replace(/[\s.]*$/, ".");
    kort.append(rubrik, ref);
    if (k.url) {
      const a = document.createElement("a");
      a.className = "kr-kallkort-lank";
      a.href = k.url; a.target = "_blank"; a.rel = "noopener";
      a.textContent = kortaUrl(k.url);
      a.title = k.url;
      kort.appendChild(a);
    }
    const till = document.createElement("a");
    till.className = "kr-kallkort-lista";
    till.href = `#${k.id}`;
    till.textContent = "Till källförteckningen";
    till.addEventListener("click", stang);
    kort.appendChild(till);
  };

  const placera = (lank) => {
    const r = lank.getBoundingClientRect();
    kort.style.left = "0px"; kort.style.top = "0px";
    const b = kort.offsetWidth, h = kort.offsetHeight;
    const marg = 12;
    let x = r.left + r.width / 2 - b / 2;
    x = Math.max(marg, Math.min(x, document.documentElement.clientWidth - b - marg));
    const under = r.bottom + 8 + h < window.innerHeight || r.top - 8 - h < 0;
    const y = under ? r.bottom + 8 : r.top - 8 - h;
    kort.style.left = `${x + window.scrollX}px`;
    kort.style.top = `${y + window.scrollY}px`;
    kort.classList.toggle("kr-kallkort--ovan", !under);
  };

  function oppna(lank) {
    clearTimeout(stangTimer);
    const k = perId.get(lank.dataset.kalla);
    if (!k) return;
    if (aktiv !== lank) {
      if (aktiv) aktiv.classList.remove("kr-kallhanvisning--aktiv");
      aktiv = lank;
      lank.classList.add("kr-kallhanvisning--aktiv");
      fyll(k);
    }
    kort.hidden = false;
    placera(lank);
  }
  function stang() {
    clearTimeout(oppnaTimer);
    kort.hidden = true;
    if (aktiv) aktiv.classList.remove("kr-kallhanvisning--aktiv");
    aktiv = null;
  }
  const stangSnart = () => { clearTimeout(oppnaTimer); clearTimeout(stangTimer); stangTimer = setTimeout(stang, 220); };

  const lankFran = (e) => e.target.closest?.("a.kr-kallhanvisning[data-kalla]");

  rapport.addEventListener("pointerover", (e) => {
    senastePekare = e.pointerType || "mouse";
    const l = lankFran(e);
    if (!l || senastePekare === "touch") return;
    clearTimeout(stangTimer); clearTimeout(oppnaTimer);
    oppnaTimer = setTimeout(() => oppna(l), aktiv ? 0 : 120);
  });
  rapport.addEventListener("pointerout", (e) => {
    const l = lankFran(e);
    if (l && !l.contains(e.relatedTarget) && !kort.contains(e.relatedTarget)) stangSnart();
  });
  rapport.addEventListener("pointerdown", (e) => { senastePekare = e.pointerType || "mouse"; });
  // På pekskärm visar första trycket kortet; länken i kortet öppnar källan
  rapport.addEventListener("click", (e) => {
    const l = lankFran(e);
    if (!l || senastePekare !== "touch") return;
    if (aktiv !== l || kort.hidden) { e.preventDefault(); oppna(l); }
  });
  rapport.addEventListener("focusin", (e) => { const l = lankFran(e); if (l) oppna(l); });
  rapport.addEventListener("focusout", (e) => {
    if (lankFran(e) && !kort.contains(e.relatedTarget)) stangSnart();
  });

  kort.addEventListener("pointerenter", () => clearTimeout(stangTimer));
  kort.addEventListener("pointerleave", stangSnart);
  kort.addEventListener("focusout", (e) => { if (!kort.contains(e.relatedTarget) && e.relatedTarget !== aktiv) stangSnart(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !kort.hidden) { const l = aktiv; stang(); l?.focus(); } });
  document.addEventListener("pointerdown", (e) => {
    if (!kort.hidden && !kort.contains(e.target) && !lankFran(e)) stang();
  });
  window.addEventListener("resize", () => { if (aktiv && !kort.hidden) placera(aktiv); }, { passive: true });
}
