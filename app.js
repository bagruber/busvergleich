// Als gewöhnliches Skript eingebunden, deshalb in einer Funktion: Auf moosburg.eu laufen
// weitere Skripte auf derselben Seite, mit denen sich keine Namen überschneiden sollen.
(function () {
const d = window.BUSVERGLEICH
const H = d.rahmen.h
const zahl = (n, stellen = 0) => n.toLocaleString('de-DE', { maximumFractionDigits: stellen, minimumFractionDigits: stellen })
const minute = (m) => `:${String(m % 60).padStart(2, '0')}`

// ---------- kleine Helfer ----------
function el(tag, attrs = {}, ...kinder) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) k === 'text' ? (e.textContent = v) : e.setAttribute(k, v)
  e.append(...kinder)
  return e
}
function svg(tag, attrs = {}, text) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
  if (text !== undefined) e.textContent = text
  return e
}
const tipp = document.getElementById('tipp')
function zeigeTipp(ev, titel, zeilen) {
  tipp.replaceChildren(el('b', { text: titel }), ...zeilen.map((z) => el('div', { text: z })))
  tipp.hidden = false
  const b = tipp.getBoundingClientRect()
  tipp.style.left = `${Math.min(ev.clientX + 14, innerWidth - b.width - 8)}px`
  tipp.style.top = `${Math.max(8, ev.clientY - b.height - 12)}px`
}
const versteckeTipp = () => (tipp.hidden = true)
const hell = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return 0.299 * r + 0.587 * g + 0.114 * b > 150
}

// ---------- Daten je Zelle ----------
const zellen = d.zellen.map(([x, y, ew, flexM, linieM, netzMofr, netzSa, fuss, flex, ...bus]) => ({ x, y, ew, flexM, linieM, netzM: { mofr: netzMofr, sa: netzSa }, fuss, flex, bus }))
const einwohner = zellen.reduce((s, z) => s + z.ew, 0)
const anteil = (fn) => zellen.filter(fn).reduce((s, z) => s + z.ew, 0) / einwohner
const median = (wert) => {
  let summe = 0
  for (const z of [...zellen].sort((a, b) => wert(a) - wert(b))) { summe += z.ew; if (summe >= einwohner / 2) return wert(z) }
}

// ---------- Klassen ----------
// Fußweg: eine Farbe, hell = nah, dunkel = weit
const FUSSWEG = {
  grenzen: [150, 300, 500, 1000],
  namen: ['bis 150 m', '150 bis 300 m', '300 bis 500 m', '500 bis 1.000 m', 'über 1.000 m'],
  farben: ['#b6d5f8', '#6aabf1', '#257de0', '#1757ac', '#0e3d7e'],
}
// Bus gegen Fußweg: blau = Bus schneller, rot = Bus langsamer, grau = etwa gleich
const DIFFERENZ = {
  grenzen: [-10, -5, -2, 2, 5, 10],
  namen: ['über 10 min schneller', '5 bis 10 min schneller', '2 bis 5 min schneller', 'etwa gleich', '2 bis 5 min langsamer', '5 bis 10 min langsamer', 'über 10 min langsamer'],
  farben: ['#0f4a96', '#257de0', '#84b9f3', '#cfcfcf', '#f2b3b1', '#e2504f', '#9c1c1e'],
}
// Wer in Gehweite des Bahnhofs wohnt, braucht dorthin keinen Bus. Diese Zellen tragen
// ihre Klassenfarbe, aber als kleines Feld: In voller Größe wären sie die dunkelsten der
// Karte. Kleiner statt blasser, weil ein aufgehelltes Dunkelrot wie die Klasse
// "2 bis 5 min langsamer" aussähe. Im Anteilsbalken zählen sie mit, er zeigt alle Einwohner.
const NAH = { name: 'Bahnhof in höchstens 10 Minuten zu Fuß', gilt: (z) => z.fuss <= 10 }
const klasse = (k, wert) => { const i = k.grenzen.findIndex((g) => wert <= g); return i < 0 ? k.grenzen.length : i }

// ---------- Karte ----------
// sicht ist der Kartenausschnitt in Kartenmetern (y von Süden). Alle Karten teilen ihn,
// damit sich die Paare vergleichen lassen. ausschnitt nennt die Voreinstellung, solange
// niemand verschoben oder vergrößert hat.
const VOLL = { x: 0, y: 0, ...d.rahmen }
const zustand = { ausschnitt: 'kern', sicht: { ...d.ausschnitt }, tag: 'mofr', weg: 'zumZugNachMuenchen', feld: 'gleich' }

// Variante zum Testen: Kantenlänge eines Felds nach der Zahl der Menschen darin.
// gleich:    jedes Feld voll, nur die in Bahnhofsnähe klein (bisherige Darstellung)
// flaeche:   Fläche proportional zu den Einwohnern, voll ab 150
// flaeche60: dasselbe, voll schon ab 60. Für die meisten Felder bleibt Fläche gleich
//            Menschen, die Karte wird aber nicht so licht.
// log:       Kante proportional zum Logarithmus, dünn bewohnte Felder bleiben besser sichtbar
const VOLL_AB = { flaeche: 150, flaeche60: 60, log: 150 }
function kante(ew, nah) {
  if (zustand.feld === 'gleich') return nah ? 40 : 96
  const voll = VOLL_AB[zustand.feld]
  const e = Math.min(ew, voll)
  return zustand.feld === 'log' ? (96 * Math.log(e)) / Math.log(voll) : Math.max(14, 96 * Math.sqrt(e / voll))
}
const pfad = (zuege) => zuege.map((p) => { let s = ''; for (let i = 0; i < p.length; i += 2) s += `${i ? 'L' : 'M'}${p[i]} ${H - p[i + 1]}`; return s }).join('')
const GRUND = { fluss: pfad(d.wasser.fluss), kanal: pfad(d.wasser.kanal), haupt: pfad(d.strassen.haupt), neben: pfad(d.strassen.neben), bahn: pfad(d.bahn), grenze: pfad([d.grenze]) + 'Z' }
const haltNach = (name) => d.halte.find((h) => h.name === name)
const ORTE = { Thonstetten: 'Thonstetten', Aich: 'Mitte', Pfrombach: 'St. Margaretenstraße', Moos: 'Moos', Oberambach: 'Oberambach', Kirchamper: 'Kirchamper', Grünseiboldsdorf: 'Grünseiboldsdorf' }

function karte({ titel, zusatz, wert, klassen, flexPunkte, linien, regional, tippZeilen, ausnahme }) {
  const raus = (z) => ausnahme?.gilt(z)
  const a = zustand.sicht
  const px = a.w / 520 // Kartenmeter je Bildpunkt bei üblicher Breite
  const s = svg('svg', { class: 'karte', viewBox: viewBox(a), role: 'img', 'aria-label': `Karte: ${titel}. Die Verteilung steht im Balken darunter.` })
  const strich = (dAttr, farbe, breite, strichelung) =>
    s.append(svg('path', { d: dAttr, fill: 'none', stroke: farbe, 'stroke-width': breite, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round', ...(strichelung ? { 'stroke-dasharray': strichelung } : { 'stroke-linecap': 'round' }) }))
  strich(GRUND.fluss, 'var(--karte-wasser)', 7)
  strich(GRUND.kanal, 'var(--karte-wasser)', 3)

  const g = svg('g')
  zellen.forEach((z, i) => {
    const k = kante(z.ew, raus(z))
    // Kleine Felder bekommen die ganze Zelle als unsichtbare Fläche für den Zeiger
    if (k < 96) g.append(svg('rect', { x: z.x - 48, y: H - z.y - 48, width: 96, height: 96, fill: 'transparent', 'data-i': i }))
    g.append(svg('rect', { class: 'zelle', x: z.x - k / 2, y: H - z.y - k / 2, width: k, height: k, fill: klassen.farben[klasse(klassen, wert(z))], 'data-i': i }))
  })
  g.addEventListener('pointermove', (ev) => {
    const z = zellen[ev.target.dataset.i]
    if (z) zeigeTipp(ev, klassen.namen[klasse(klassen, wert(z))], [`rund ${z.ew} Einwohner in diesem Hektar`, ...tippZeilen(z), ...(raus(z) ? [ausnahme.name] : [])])
  })
  g.addEventListener('pointerleave', versteckeTipp)
  s.append(g)

  if (ausnahme && zustand.feld !== 'gleich') strich(pfad(d.gehzone), 'var(--text)', 1.5, '5 4')
  strich(GRUND.neben, 'var(--karte-strasse)', 0.8)
  strich(GRUND.haupt, 'var(--karte-strasse)', 1.6)
  // Bahn als helle Stücke auf dunklem Band, Grenze blass: Beide sollen sich von den
  // grauen Linien der Regionalbusse unterscheiden.
  strich(GRUND.bahn, 'var(--karte-bahn)', 3)
  strich(GRUND.bahn, 'var(--karte-grund)', 1.4, '7 7')
  strich(GRUND.grenze, 'var(--linie-achse)', 1)

  const text = (x, y, inhalt, leise) => s.append(svg('text', { x, y: H - y, 'font-size': 13 * px, 'stroke-width': 3 * px, class: leise ? 'leise' : '' }, inhalt))
  const punkt = (h, r, fuellung, rand, zeile) => {
    const c = svg('circle', { cx: h.x, cy: H - h.y, r: r * px, fill: fuellung, stroke: rand, 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke' })
    c.addEventListener('pointermove', (ev) => zeigeTipp(ev, h.name, [zeile ?? (h.linien.length ? `Linie ${h.linien.join(' und ')}` : regional && h.imNetz[zustand.tag] ? `Regionalbus, ${zustand.tag === 'mofr' ? 'werktags' : 'samstags'} ${h.regionalbus[zustand.tag]} Fahrten zum Bahnhof` : 'FLEX-Haltepunkt')]))
    c.addEventListener('pointerleave', versteckeTipp)
    s.append(c)
  }
  if (flexPunkte)
    for (const h of d.halte.filter((h) => h.flex)) {
      if (!h.linien.length) { punkt(h, 2.2, 'var(--text)', 'var(--flaeche)'); continue }
      // heute FLEX-Haltepunkt, künftig auch Linienhalt: Ring des Linienhalts um den FLEX-Punkt
      const zeile = `FLEX-Haltepunkt, künftig Halt der Linie ${h.linien.join(' und ')}`
      punkt(h, 3.6, 'var(--flaeche)', 'var(--text)', zeile)
      punkt(h, 1.5, 'var(--text)', 'none', zeile)
    }
  if (linien) {
    if (regional) strich(pfad(d.regionallinien[zustand.tag]), 'var(--text-leise)', 1.5)
    for (const l of d.linien) strich(pfad([l]), 'var(--text)', 2.5)
    if (regional) for (const h of d.halte.filter((h) => h.imNetz[zustand.tag] && !h.linien.length)) punkt(h, 2.8, 'var(--text-leise)', 'var(--flaeche)')
    for (const h of d.halte.filter((h) => h.linien.length)) punkt(h, 3.6, 'var(--flaeche)', 'var(--text)')
    if (a.w < 7000) {
      const a682 = haltNach('TSV Moosburg')
      const a684 = haltNach('Westerbergstraße 42')
      text(a682.x + 9 * px, a682.y - 4 * px, '682')
      text(a684.x - 8 * px, a684.y + 12 * px, '684')
    }
  }
  const bahnhof = haltNach('Bahnhof')
  if (!linien && !flexPunkte) punkt(bahnhof, 3.6, 'var(--flaeche)', 'var(--text)')
  text(bahnhof.x - 62 * px, bahnhof.y + 5 * px, 'Bahnhof')
  if (a.w >= 7000) for (const [ort, name] of Object.entries(ORTE)) { const h = haltNach(name); text(h.x + 8 * px, h.y + 14 * px, ort, true) }

  // Verteilung der Einwohner auf die Klassen: Legende und Tabellenersatz der Karte
  const teile = klassen.namen.map((name, i) => ({ name, farbe: klassen.farben[i], p: anteil((z) => klasse(klassen, wert(z)) === i) }))
  const balken = el('div', { class: 'anteile', role: 'img', 'aria-label': teile.map((t) => `${t.name}: ${zahl(100 * t.p, 1)} Prozent der Einwohner`).join('; ') })
  for (const t of teile) {
    if (t.p === 0) continue
    const teil = el('span', { style: `flex: ${t.p} 1 0; background: ${t.farbe}; color: ${hell(t.farbe) ? '#0b0b0b' : '#fff'}` })
    if (t.p >= 0.09) teil.textContent = `${zahl(100 * t.p)} %`
    teil.addEventListener('pointermove', (ev) => zeigeTipp(ev, `${zahl(100 * t.p, 1)} % der Einwohner`, [t.name]))
    teil.addEventListener('pointerleave', versteckeTipp)
    balken.append(teil)
  }
  bedienbar(s)
  const stufe = (zeichen, name, faktor) => {
    const b = el('button', { type: 'button', 'aria-label': name, text: zeichen })
    b.addEventListener('click', () => {
      // Die Karten werden neu gezeichnet; der Fokus soll auf dem Knopf derselben Karte bleiben
      const i = [...document.querySelectorAll('.kartenrahmen')].indexOf(b.closest('.kartenrahmen'))
      zoome(faktor)
      sichtFertig()
      document.querySelectorAll('.kartenrahmen')[i]?.querySelector(`[aria-label="${name}"]`)?.focus()
    })
    return b
  }
  const rahmen = el('div', { class: 'kartenrahmen' }, s, el('div', { class: 'zoom' }, stufe('+', 'Karte vergrößern', 1 / 1.6), stufe('−', 'Karte verkleinern', 1.6)))
  return el('figure', {}, el('figcaption', {}, titel, el('small', { text: zusatz })), rahmen, balken)
}

// ---------- Karte bewegen ----------
const viewBox = (a) => `${a.x} ${H - a.y - a.h} ${a.w} ${a.h}`
// Hält den Ausschnitt im Kartenrahmen und zwischen 600 m Breite und der ganzen Karte
function begrenze(s) {
  const seite = s.h / s.w
  const w = Math.max(600, Math.min(s.w, VOLL.w, VOLL.h / seite))
  const h = w * seite
  return { w, h, x: Math.max(0, Math.min(s.x, VOLL.w - w)), y: Math.max(0, Math.min(s.y, VOLL.h - h)) }
}
// Während einer Bewegung ändert sich nur der Ausschnitt aller Karten ...
function setzeSicht(neu) {
  zustand.sicht = begrenze(neu)
  for (const k of document.querySelectorAll('svg.karte')) k.setAttribute('viewBox', viewBox(zustand.sicht))
}
// ... danach werden sie neu gezeichnet, damit Haltezeichen und Schrift zum Maßstab passen
function sichtFertig() {
  zustand.ausschnitt = null
  for (const k of document.querySelectorAll('[data-schalter="ausschnitt"] button')) k.setAttribute('aria-pressed', 'false')
  zeichneKarten()
}
// Vergrößert oder verkleinert um einen Kartenpunkt, ohne Angabe um die Mitte
function zoome(faktor, mx, my) {
  const a = zustand.sicht
  mx ??= a.x + a.w / 2
  my ??= a.y + a.h / 2
  setzeSicht({ w: a.w * faktor, h: a.h * faktor, x: mx - (mx - a.x) * faktor, y: my - (my - a.y) * faktor })
}
let nachRad
function bedienbar(s) {
  let zug = null
  s.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return
    zug = { x: ev.clientX, y: ev.clientY, sicht: zustand.sicht, bewegt: false }
    s.setPointerCapture(ev.pointerId)
  })
  s.addEventListener('pointermove', (ev) => {
    if (!zug) return
    if (!zug.bewegt && Math.hypot(ev.clientX - zug.x, ev.clientY - zug.y) < 4) return
    zug.bewegt = true
    versteckeTipp()
    const m = zug.sicht.w / s.getBoundingClientRect().width // Kartenmeter je Bildpunkt
    setzeSicht({ ...zug.sicht, x: zug.sicht.x - (ev.clientX - zug.x) * m, y: zug.sicht.y + (ev.clientY - zug.y) * m })
  })
  const ende = () => {
    const bewegt = zug?.bewegt
    zug = null
    if (bewegt) sichtFertig()
  }
  s.addEventListener('pointerup', ende)
  s.addEventListener('pointercancel', ende)
  // Das Rad allein rollt weiter die Seite. Mit Strg (so meldet sich auch die Spreizgeste
  // am Touchpad) vergrößert es die Karte um die Stelle unter dem Zeiger.
  s.addEventListener('wheel', (ev) => {
    if (!ev.ctrlKey && !ev.metaKey) return
    ev.preventDefault()
    const r = s.getBoundingClientRect()
    const a = zustand.sicht
    zoome(Math.exp(ev.deltaY * 0.004), a.x + ((ev.clientX - r.left) / r.width) * a.w, a.y + (1 - (ev.clientY - r.top) / r.height) * a.h)
    clearTimeout(nachRad)
    nachRad = setTimeout(sichtFertig, 250)
  }, { passive: false })
}

// Legende der Zeichen, in der Reihenfolge der genannten Arten
const ZEICHEN = { flex: 'FLEX-Haltepunkt', beides: 'FLEX-Haltepunkt und künftig Linienhalt', linie: 'Halt der Linie 682 oder 684', linienweg: 'Linie 682 und 684', regional: 'Regionalbus-Halt', regionalweg: 'Regionalbus-Linie' }
const zeichen = (arten) => el('ul', { class: 'legende' }, ...arten.map((art) => el('li', {}, el('i', { class: `${art.endsWith('weg') ? 'strich' : 'halt'} ${art}` }), ZEICHEN[art])))

// Legende der Feldgrößen, nur in der Variante nach Einwohnern
function groessen() {
  if (zustand.feld === 'gleich') return ''
  const ul = el('ul', { class: 'legende' }, el('li', { text: 'Einwohner im Feld:' }))
  const voll = VOLL_AB[zustand.feld]
  for (const ew of [5, 30, voll]) {
    const k = (kante(ew) / 96) * 18
    ul.append(el('li', {}, el('i', { class: 'feld', style: `width:${k}px; height:${k}px` }), ew === voll ? `${ew} und mehr` : String(ew)))
  }
  return ul
}

function legende(klassen, vorsatz, ausnahme) {
  const ul = el('ul', { class: 'legende' })
  if (vorsatz) ul.append(el('li', { text: vorsatz }))
  klassen.namen.forEach((n, i) => ul.append(el('li', {}, el('i', { style: `background:${klassen.farben[i]}` }), n)))
  if (ausnahme) ul.append(zustand.feld === 'gleich' ? el('li', {}, el('i', { class: 'klein' }), `kleines Feld: ${ausnahme.name}`) : el('li', {}, el('i', { class: 'zone' }), `umrandet: ${ausnahme.name}`))
  return ul
}

function zeichneFussweg() {
  const tag = zustand.tag
  const samstag = tag === 'sa'
  const flex = d.halte.filter((h) => h.flex).length
  const linie = d.halte.filter((h) => h.linien.length).length
  const dazu = d.halte.filter((h) => h.imNetz[tag] && !h.linien.length).length
  document.getElementById('fussweg-text').textContent =
    `FLEX: ${flex} Haltepunkte, täglich. Linien 682 und 684: ${linie} Halte${samstag ? ', samstags alle zwei Stunden' : ''}. ` +
    `Dazu ${dazu} Regionalbus-Halte mit mindestens ${d.annahmen.minFahrten} Fahrten je Richtung. Gemessen auf dem Wegenetz, nicht in Luftlinie.`
  const tippZeilen = (z) => [`zum FLEX-Haltepunkt: ${zahl(z.flexM)} m`, `zum nächsten Halt der Linien 682/684: ${zahl(z.linieM)} m`, `mit Regionalbus ${samstag ? 'am Samstag' : 'am Werktag'}: ${zahl(z.netzM[tag])} m`]
  document.getElementById('karten-fussweg').replaceChildren(
    karte({ titel: 'Heute: FLEX', zusatz: `jeden Tag, ${flex} Haltepunkte, Median ${zahl(median((z) => z.flexM))} m`, wert: (z) => z.flexM, klassen: FUSSWEG, flexPunkte: true, tippZeilen }),
    karte({ titel: 'Geplant: Linien 682 und 684, dazu Regionalbus', zusatz: `${tagName()}, ${linie} und ${dazu} Halte, Median ${zahl(median((z) => z.netzM[tag]))} m`, wert: (z) => z.netzM[tag], klassen: FUSSWEG, linien: true, regional: true, tippZeilen }),
    legende(FUSSWEG, 'Fußweg zum nächsten Halt:'),
    groessen(),
    zeichen(['flex', 'beides', 'linie', 'linienweg', 'regional', 'regionalweg']),
  )
}

// ---------- Bus oder zu Fuß ----------
const WEG = {
  zumZugNachMuenchen: { richtung: 'zumZug', ziel: 'München direkt', zuege: 'abNachMuenchen', satz: 'zum Zug nach München' },
  zumZugNachLandshut: { richtung: 'zumZug', ziel: 'Landshut', zuege: 'abNachLandshut', satz: 'zum Zug nach Landshut' },
  vomZugAusMuenchen: { richtung: 'vomZug', ziel: 'aus München direkt', zuege: 'anAusMuenchen', satz: 'vom Zug aus München nach Hause' },
  vomZugAusLandshut: { richtung: 'vomZug', ziel: 'aus Landshut', zuege: 'anAusLandshut', satz: 'vom Zug aus Landshut nach Hause' },
}
const tagName = () => (zustand.tag === 'mofr' ? 'Montag bis Freitag' : 'Samstag')
const busSpalte = () => d.wege.indexOf(`${zustand.tag}.${zustand.weg}`)

function zeichneTuer() {
  const i = busSpalte()
  const w = WEG[zustand.weg]
  const fern = anteil((z) => !NAH.gilt(z))
  const langsamer = anteil((z) => !NAH.gilt(z) && z.bus[i] >= z.fuss) / fern
  document.getElementById('tuer-text').textContent =
    `Ganzer Weg ${w.satz}, ${zustand.tag === 'mofr' ? 'Montag bis Freitag' : 'am Samstag'}, gegen den Fußweg zum Bahnhof. ` +
    `${zustand.feld === 'gleich' ? 'Kleine Felder' : 'Umrandet'}: höchstens 10 Minuten zu Fuß (${zahl(100 * (1 - fern))} % der Einwohner). ` +
    `Von den übrigen sind ${zahl(100 * langsamer)} % mit dem Bus nicht schneller. Der FLEX-Wert ist eine Untergrenze ohne Vorbuch- und Wartezeit.`
  const tippZeilen = (z) => [`zu Fuß zum Bahnhof: ${zahl(z.fuss)} min`, `FLEX, mindestens: ${zahl(z.flex)} min`, `Bus nach Fahrplan: ${zahl(z.bus[i])} min`]
  document.getElementById('karten-tuer').replaceChildren(
    karte({ titel: 'Heute: FLEX gegen Fußweg', zusatz: 'Untergrenze, jeden Tag gleich', wert: (z) => z.flex - z.fuss, klassen: DIFFERENZ, tippZeilen, ausnahme: NAH }),
    karte({ titel: 'Geplant: Linien und Regionalbus gegen Fußweg', zusatz: `${w.satz}, ${tagName()}`, wert: (z) => z.bus[i] - z.fuss, klassen: DIFFERENZ, linien: true, regional: true, tippZeilen, ausnahme: NAH }),
    legende(DIFFERENZ, 'Bus gegenüber dem Fußweg:', NAH),
    groessen(),
    zeichen(['linie', 'linienweg', 'regional', 'regionalweg']),
  )
}

// ---------- Taktuhr ----------
function zeichneTakt() {
  const w = WEG[zustand.weg]
  const hin = w.richtung === 'zumZug'
  const t = d.takt[zustand.tag]
  const jeMinute = new Map()
  for (const [m, linie] of t.zuege[w.zuege]) {
    const e = jeMinute.get(m % 60) ?? { n: 0, linien: new Set() }
    e.n++
    e.linien.add(linie)
    jeMinute.set(m % 60, e)
  }
  const max = Math.max(...[...jeMinute.values()].map((e) => e.n))
  document.getElementById('takt-titel').textContent = hin ? 'Wann kommt der Bus an, wann fährt der Zug?' : 'Wann kommt der Zug an, wann fährt der Bus?'
  document.getElementById('takt-text').textContent =
    `Jede Linie fährt ${zustand.tag === 'mofr' ? 'stündlich' : 'alle zwei Stunden'}, immer zur selben Minute. ${d.annahmen.umstieg} Minuten zum Umsteigen. ` +
    'Uhr und Wartezeiten zeigen nur die Linien 682 und 684.'

  const M = 205
  const R = 112
  const s = svg('svg', { viewBox: `-75 0 ${2 * M + 150} ${2 * M}`, role: 'img', 'aria-label': 'Minutenuhr mit Bus- und Zugzeiten am Bahnhof; die Werte stehen in der Liste daneben.' })
  const ort = (m, r) => { const w = (m / 60) * 2 * Math.PI - Math.PI / 2; return [M + r * Math.cos(w), M + r * Math.sin(w)] }
  s.append(svg('circle', { cx: M, cy: M, r: R, fill: 'none', stroke: 'var(--linie-achse)', 'stroke-width': 1 }))
  for (let m = 0; m < 60; m += 5) {
    const [x1, y1] = ort(m, R - (m % 15 ? 3 : 6))
    const [x2, y2] = ort(m, R)
    s.append(svg('line', { x1, y1, x2, y2, stroke: 'var(--linie-achse)', 'stroke-width': 1 }))
  }
  const beschriftet = [...jeMinute].filter(([, e]) => e.n >= Math.max(3, max / 3)).map(([m]) => m)
  for (const m of [0, 15, 30, 45]) {
    if (beschriftet.some((b) => Math.min((b - m + 60) % 60, (m - b + 60) % 60) < 5)) continue
    const [x, y] = ort(m, R + 22)
    s.append(svg('text', { x, y: y + 4, 'text-anchor': 'middle' }, minute(m)))
  }

  // Züge: Strahl nach außen, Länge nach Anzahl über den Tag
  for (const [m, e] of jeMinute) {
    const laenge = 8 + 48 * (e.n / max)
    const [x1, y1] = ort(m, R + 5)
    const [x2, y2] = ort(m, R + 5 + laenge)
    const strahl = svg('line', { x1, y1, x2, y2, stroke: 'var(--reihe-zug)', 'stroke-width': 5, 'stroke-linecap': 'round' })
    const zeile = `${e.n} ${e.n === 1 ? 'Zug' : 'Züge'} (${[...e.linien].sort().join(', ')})`
    strahl.addEventListener('pointermove', (ev) => zeigeTipp(ev, `Minute ${minute(m)}`, [zeile]))
    strahl.addEventListener('pointerleave', versteckeTipp)
    s.append(strahl)
    if (beschriftet.includes(m)) {
      const [x, y] = ort(m, R + 5 + laenge + 14)
      const anker = m % 30 < 3 || m % 30 > 27 ? 'middle' : m < 30 ? 'start' : 'end'
      const t = svg('text', { x, y: y + 4, 'text-anchor': anker })
      t.append(svg('tspan', { class: 'stark' }, minute(m)), svg('tspan', {}, ` · ${e.n} Züge`))
      s.append(t)
    }
  }
  // Busse: Punkt auf dem Ring, Beschriftung innen. Liegen zwei Busse wenige Minuten
  // auseinander, teilen sie sich einen Beschriftungsblock, sonst überdecken sich die Texte.
  const busse = t.busse.map((b) => ({ linie: b.linie, m: hin ? b.an : b.ab })).sort((x, y) => x.m - y.m)
  const bloecke = []
  for (const b of busse) {
    const letzter = bloecke.at(-1)
    if (letzter && b.m - letzter.at(-1).m <= 4) letzter.push(b)
    else bloecke.push([b])
  }
  for (const block of bloecke) {
    for (const b of block) {
      const [x, y] = ort(b.m, R)
      s.append(svg('circle', { cx: x, cy: y, r: 7, fill: 'var(--reihe-bus)', stroke: 'var(--flaeche)', 'stroke-width': 2 }))
    }
    const mitte = block.reduce((sum, b) => sum + b.m, 0) / block.length
    const [tx, ty] = ort(mitte, R - 40)
    block.forEach((b, i) => {
      const zeile = svg('text', { x: tx, y: ty + 4 + 15 * (i - (block.length - 1) / 2), 'text-anchor': 'middle' })
      zeile.append(svg('tspan', { class: 'stark' }, b.linie), svg('tspan', {}, ` ${minute(b.m)}`))
      s.append(zeile)
    })
  }

  const gruppen = d.umstieg[zustand.tag][w.richtung]
  const liste = el('ul', { class: 'takt-liste' })
  for (const b of t.busse) {
    const g = gruppen.find((g) => g.gruppe === (hin ? `${b.linie} aus ${b.aus}` : `${b.linie} nach ${b.nach}`))
    const k = g.ziele[w.ziel]
    liste.append(el('li', {},
      el('div', {}, el('b', { text: `Linie ${b.linie} ${hin ? `von ${b.aus}` : `nach ${b.nach}`}` }), el('div', { text: `${hin ? 'an' : 'ab'} Bahnhof zur Minute ${minute(hin ? b.an : b.ab)}` })),
      el('span', { text: k.anzahl ? `im Mittel ${zahl(k.mittel)} min bis zum ${hin ? 'Zug' : 'Bus'}` : 'kein Anschluss' }),
    ))
  }
  const schluessel = el('ul', { class: 'legende' },
    el('li', {}, el('i', { style: 'background:var(--reihe-bus); border-radius:50%' }), hin ? 'Bus kommt an' : 'Bus fährt ab'),
    el('li', {}, el('i', { class: 'strich', style: 'background:var(--reihe-zug)' }), `Zug ${hin ? 'fährt ab' : 'kommt an'}, Länge nach Anzahl am Tag`),
  )
  document.getElementById('takt').replaceChildren(el('div', {}, s, schluessel), liste)
}

// ---------- Wartezeit je Haltegruppe ----------
// "682 aus Schwimmbad + 684 aus Schwimmbad" → "682 und 684 von Schwimmbad"
function gruppenName(gruppe) {
  const teile = gruppe.split(' + ').map((t) => t.match(/^(\d+) (aus|nach) (.+)$/))
  return `${teile.map((t) => t[1]).join(' und ')} ${teile[0][2] === 'aus' ? 'von' : 'nach'} ${teile[0][3]}`
}
function zeichneWarten() {
  const w = WEG[zustand.weg]
  const hin = w.richtung === 'zumZug'
  const gruppen = d.umstieg[zustand.tag][w.richtung]
  const stufen = d.annahmen.histogrammStufen
  const achse = [...stufen.map((s, i) => (i ? `${s}` : `bis ${s}`)), `${stufen.at(-1)}+`]
  const max = Math.max(...gruppen.flatMap((g) => g.ziele[w.ziel].histogramm))
  document.getElementById('warten-titel').textContent = hin ? 'Wie lange wartet man am Bahnhof auf den Zug?' : 'Wie lange wartet man am Bahnhof auf den Bus?'
  document.getElementById('warten-text').textContent = hin
    ? 'Je Busankunft der nächste Zug. Wo beide Linien halten, zählt der Bus, der besser passt.'
    : 'Je Zugankunft der nächste Bus, gleich welcher Linie.'

  const B = 260
  const HOEHE = 132
  const unten = 104
  const oben = 10
  const schritt = (B - 30) / achse.length
  const figuren = gruppen.map((g) => {
    const k = g.ziele[w.ziel]
    const s = svg('svg', { viewBox: `0 0 ${B} ${HOEHE}`, role: 'img', 'aria-label': `Verteilung der Wartezeit für ${g.gruppe}; Werte in der Tabelle.` })
    for (const anteilY of [0.5, 1]) { const y = unten - anteilY * (unten - oben); s.append(svg('line', { x1: 26, x2: B, y1: y, y2: y, stroke: 'var(--linie-fein)' })) }
    s.append(svg('text', { x: 20, y: oben + 4, 'text-anchor': 'end' }, max))
    s.append(svg('text', { x: 20, y: unten + 4, 'text-anchor': 'end' }, 0))
    k.histogramm.forEach((n, i) => {
      const x = 30 + i * schritt + (schritt - 16) / 2
      const h = (n / max) * (unten - oben)
      if (n) {
        const r = Math.min(4, h)
        const balken = svg('path', { class: 'balken', tabindex: 0, fill: 'var(--reihe-bus)', d: `M${x} ${unten}V${unten - h + r}q0 ${-r} ${r} ${-r}h${16 - 2 * r}q${r} 0 ${r} ${r}V${unten}Z` })
        const zeigen = (ev) => zeigeTipp(ev.clientX ? ev : { clientX: balken.getBoundingClientRect().x, clientY: balken.getBoundingClientRect().y }, `${n} ${n === 1 ? 'Verbindung' : 'Verbindungen'}`, [i === 0 ? 'Wartezeit bis 10 Minuten' : i === stufen.length ? 'Wartezeit über 60 Minuten' : `Wartezeit über ${stufen[i - 1]} bis ${stufen[i]} Minuten`])
        balken.addEventListener('pointermove', zeigen)
        balken.addEventListener('focus', zeigen)
        balken.addEventListener('pointerleave', versteckeTipp)
        balken.addEventListener('blur', versteckeTipp)
        s.append(balken)
      }
      s.append(svg('text', { x: x + 8, y: unten + 16, 'text-anchor': 'middle' }, achse[i]))
    })
    s.append(svg('line', { x1: 26, x2: B, y1: unten, y2: unten, stroke: 'var(--linie-achse)' }))
    const wert = k.anzahl ? `im Mittel ${zahl(k.mittel)} min, Median ${zahl(k.median)} min` : 'kein Anschluss im Betriebsfenster'
    return el('figure', {}, el('figcaption', {}, gruppenName(g.gruppe), el('small', { text: g.halte.join(', ') })), el('p', { class: 'wert', text: wert }), s)
  })
  document.getElementById('warten').replaceChildren(...figuren)

  const kopf = el('tr', {}, el('th', { text: 'Halte' }), ...achse.map((a) => el('th', { text: `${a} min` })), el('th', { text: 'Mittel' }), el('th', { text: 'Median' }), el('th', { text: 'ohne Anschluss' }))
  const zeilen = gruppen.map((g) => {
    const k = g.ziele[w.ziel]
    return el('tr', {}, el('td', { text: `${gruppenName(g.gruppe)}: ${g.halte.join(', ')}` }), ...k.histogramm.map((n) => el('td', { text: n })), el('td', { text: k.anzahl ? zahl(k.mittel, 1) : '–' }), el('td', { text: k.anzahl ? k.median : '–' }), el('td', { text: k.ohneAnschluss }))
  })
  document.getElementById('warten-tabelle').replaceChildren(el('table', {}, el('thead', {}, kopf), el('tbody', {}, ...zeilen)))
}

// ---------- Kennzahlen und Methode ----------
function zeichneKennzahlen() {
  const i = d.wege.indexOf('mofr.zumZugNachMuenchen')
  const fern = (z) => !NAH.gilt(z)
  // mittlere Wartezeit je Linienast, ohne die Gruppen mit beiden Linien
  const warten = d.umstieg.mofr.zumZug.filter((g) => !g.gruppe.includes(' + ')).map((g) => g.ziele['München direkt'].mittel)
  const ohneBus = d.ortsteile.filter((o) => o.fahrten.mofr[0] === 0)
  const eintraege = [
    [`${zahl(median((z) => z.flexM))} m → ${zahl(median((z) => z.netzM.mofr))} m`, 'Fußweg zum nächsten Halt, Median'],
    [`${zahl(100 * anteil((z) => z.flexM > 500), 1)} % → ${zahl(100 * anteil((z) => z.netzM.mofr > 500))} %`, 'wohnen weiter als 500 m vom nächsten Halt'],
    [`${zahl(Math.min(...warten))} bis ${zahl(Math.max(...warten))} min`, 'Warten am Bahnhof auf den Zug nach München, je nach Linie'],
    [`${zahl((100 * anteil((z) => fern(z) && z.bus[i] >= z.fuss)) / anteil(fern))} %`, 'sind mit dem Bus nicht schneller am Münchner Zug als zu Fuß. Gezählt ist, wer mehr als 10 Gehminuten vom Bahnhof wohnt.'],
    [zahl(ohneBus.reduce((n, o) => n + o.ew, 0)), `Einwohner ohne Bus zum Bahnhof: ${ohneBus.map((o) => o.ort).join(', ')}`],
  ]
  document.getElementById('kennzahlen').replaceChildren(...eintraege.map(([wert, text]) => el('div', {}, el('dt', { text: wert }), el('dd', { text }))))
}

function zeichneMethode() {
  const a = d.annahmen
  const eintraege = [
    ['Einwohner', `Zensus 2022, 100-Meter-Gitter: ${zahl(einwohner)} Menschen in ${zahl(zellen.length)} Zellen.`],
    ['Fußweg', `Kürzester Weg im Wegenetz von OpenStreetMap, ${zahl(a.gehenMJeMin * 0.06, 1)} km/h.`],
    ['FLEX', `Haltepunkte laut MVV, November 2026. Fahrzeit geschätzt: Straßenweg zum Bahnhof bei ${zahl(a.flexMJeMin * 0.06)} km/h. Betriebsdaten fehlen.`],
    ['Linien 682 und 684', 'Fahrplantabellen der Planung. Halte an den gleichnamigen heutigen Haltepunkten, Verlauf dazwischen genähert.'],
    ['Regionalbus', `Fahrplan 2026 laut MVV, für 2028 unverändert angenommen. Beim Fußweg zählt ein Halt ab ${a.minFahrten} Fahrten je Richtung und Tag.`],
    ['Züge', 'Fahrplan bis 12.12.2026 laut MVV. Nach München zählt nur, was ohne Umstieg fährt.'],
    ['Umstieg', `${a.umstieg} Minuten. Gezählt sind die Betriebsstunden des FLEX: werktags 5 bis 22 Uhr, samstags 6 bis 22 Uhr.`],
    ['Nicht gemessen', 'Gepäck, Wetter, eingeschränkte Mobilität.'],
    ['Karte', '© OpenStreetMap-Mitwirkende, ODbL.'],
  ]
  document.getElementById('methode').replaceChildren(...eintraege.flatMap(([b, t]) => [el('dt', { text: b }), el('dd', { text: t })]))
}

// ---------- Ortsteile ----------
function zeichneOrtsteile() {
  document.getElementById('ortsteile-text').textContent = 'Die Linien 682 und 684 bleiben in der Kernstadt. In den Ortsteilen fährt dann nur noch der Regionalbus.'
  const paar = ([hin, zurueck]) => (hin + zurueck ? `${hin} / ${zurueck}` : 'keine')
  const kopf = el('tr', {}, ...['Ortsteil', 'Einwohner', 'Regionalbus', 'Mo–Fr', 'Samstag', 'Sonntag', 'Fußweg zum nächsten Halt'].map((t) => el('th', { text: t })))
  const zeilen = d.ortsteile.map((o) =>
    el('tr', {}, el('td', { text: o.ort }), el('td', { text: zahl(o.ew) }), el('td', { text: o.linien.length ? o.linien.join(', ') : 'keiner' }), el('td', { text: paar(o.fahrten.mofr) }), el('td', { text: paar(o.fahrten.sa) }), el('td', { text: paar(o.fahrten.so) }), el('td', { text: `${zahl(o.haltM)} m` })),
  )
  document.getElementById('ortsteile').replaceChildren(el('thead', {}, kopf), el('tbody', {}, ...zeilen))
}

// ---------- Schalter ----------
function zeichneKarten() {
  zeichneFussweg()
  zeichneTuer()
}
function zeichne() {
  zeichneKarten()
  zeichneTakt()
  zeichneWarten()
}
for (const knopf of document.querySelectorAll('.schalter button'))
  knopf.addEventListener('click', () => {
    const gruppe = knopf.parentElement.dataset.schalter
    zustand[gruppe] = knopf.dataset.wert
    if (gruppe === 'ausschnitt') zustand.sicht = zustand.ausschnitt === 'kern' ? { ...d.ausschnitt } : { ...VOLL }
    for (const k of document.querySelectorAll(`[data-schalter="${gruppe}"] button`)) k.setAttribute('aria-pressed', k.dataset.wert === zustand[gruppe])
    zeichne()
  })
zeichneKennzahlen()
zeichneOrtsteile()
zeichneMethode()
zeichne()
})()
