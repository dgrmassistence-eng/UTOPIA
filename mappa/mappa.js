/* UTOPIA · mappa — mostra i punti dei timbri su una mappa servita da UTOPIA stessa.
   Stile, caratteri, simboli e pezzi di mappa arrivano tutti da questo sito: nessun servizio esterno vede dove sei.
   Dati © OpenStreetMap (ODbL) tramite Protomaps; disegno con MapLibre GL JS (BSD-3). */
import { Map, Marker, NavigationControl, Popup } from "/assets/mappa/maplibre-gl.mjs";
import { leggiPunti, cerchio, limiti } from "/mappa/punti.js";
import { filtroImportanti, filtroAltri, iconaImportante, tipoLuogo } from "/mappa/luoghi.js";

const $ = (id) => document.getElementById(id);
const avviso = (t) => { $("avviso").textContent = t; $("avviso").hidden = !t; };
const SENZA_RETE = "La mappa ha bisogno della rete. I timbri restano salvati sul telefono.";
const punti = leggiPunti(location.search);
if (punti.length) $("titolo").textContent = punti.length === 1 ? punti[0].nome : `${punti.length} timbri`;

// «Torna indietro» riporta alla pagina di prima, se era di questo sito.
$("torna").addEventListener("click", (e) => {
  try {
    if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1) { e.preventDefault(); history.back(); }
  } catch { /* resta il link */ }
});

async function avvia() {
  // Stessi colori del sito: mappa grigia con il tema Giorno, scura con il tema Notte (predefinito, come in assets/tema.js).
  const notte = (() => { try { const t = localStorage.getItem("utopia-tema"); if (t) return t === "notte"; } catch { /* nessuna scelta salvata */ } return !matchMedia("(prefers-color-scheme: light)").matches; })();
  const stile = await (await fetch(`/assets/mappa/stile-${notte ? "notte" : "giorno"}.json`)).json();
  const o = location.origin;
  stile.glyphs = o + stile.glyphs;
  stile.sprite = Array.isArray(stile.sprite) ? stile.sprite.map((s) => ({ ...s, url: o + s.url })) : o + stile.sprite;
  stile.sources.protomaps.tiles = stile.sources.protomaps.tiles.map((t) => o + t);
  const mappa = new Map({ container: "mappa", style: stile, center: [12.5, 42.1], zoom: 4.6, minZoom: 4, maxZoom: 18, attributionControl: { compact: false } });
  window.__mappa = mappa; // usato dalle prove automatiche
  mappa.getCanvas().setAttribute("aria-label", punti.length ? "Mappa con i punti dei timbri" : "Mappa");
  mappa.addControl(new NavigationControl({ showCompass: false }), "top-right");
  if (punti.length === 1) mappa.jumpTo({ center: [punti[0].lon, punti[0].lat], zoom: 16 });
  else if (punti.length > 1) mappa.fitBounds(limiti(punti), { padding: 70, maxZoom: 17, duration: 0 });
  let erroriMappa = 0;
  mappa.on("error", (e) => {
    if (e && e.sourceId === "protomaps" && (++erroriMappa >= 3 || !navigator.onLine)) avviso(SENZA_RETE);
    console.warn("mappa:", e && e.error ? e.error.message : e);
  });
  mappa.on("load", () => {
    aggiungiLuoghi(mappa, notte);
    const conRaggio = punti.filter((p) => p.acc > 0);
    if (conRaggio.length) {
      mappa.addSource("precisione", { type: "geojson", data: { type: "FeatureCollection", features: conRaggio.map((p) => ({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [cerchio(p.lat, p.lon, p.acc)] } })) } });
      mappa.addLayer({ id: "precisione", type: "fill", source: "precisione", paint: { "fill-color": "#d98c4a", "fill-opacity": 0.18 } });
      mappa.addLayer({ id: "precisione-bordo", type: "line", source: "precisione", paint: { "line-color": "#b8692e", "line-width": 1.5 } });
    }
    for (const p of punti) {
      const el = document.createElement("div");
      el.className = "punto";
      el.title = `${p.nome} · precisione ±${p.acc} m`;
      el.append(document.createElement("i"), Object.assign(document.createElement("b"), { textContent: p.nome }));
      new Marker({ element: el, anchor: "left", offset: [-11, 0] }).setLngLat([p.lon, p.lat]).addTo(mappa);
    }
  });
}

/* Icone dei luoghi importanti che lo stile non ha: cerchio colorato con un disegno bianco (doppia risoluzione). */
const lettera = (t, px) => (g) => { g.font = `700 ${px}px Archivo, system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, 22, 23.5); };
const pompa = (g, colore) => {
  g.fillRect(13, 12, 12, 20); g.fillRect(11, 31, 16, 3);
  g.fillStyle = colore; g.fillRect(15.5, 15, 7, 5); g.fillStyle = "#fff";
  g.lineWidth = 2.5; g.beginPath(); g.moveTo(25, 17); g.lineTo(29, 17); g.lineTo(29, 27); g.lineTo(31.5, 27); g.stroke();
};
const scudo = (g) => {
  g.beginPath(); g.moveTo(22, 10.5); g.lineTo(31, 14); g.lineTo(30, 23); g.quadraticCurveTo(28, 30, 22, 33.5);
  g.quadraticCurveTo(16, 30, 14, 23); g.lineTo(13, 14); g.closePath(); g.fill();
};
const DISEGNI = [
  ["luogo-carburante", "#1F6F5C", pompa], ["luogo-parcheggio", "#2563A8", lettera("P", 25)],
  ["luogo-ospedale", "#C0392B", lettera("H", 24)], ["luogo-farmacia", "#1C7136", lettera("+", 32)], ["luogo-polizia", "#1F3A68", scudo],
];
function icona(colore, disegno) {
  const c = document.createElement("canvas"); c.width = c.height = 44;
  const g = c.getContext("2d");
  g.beginPath(); g.arc(22, 22, 19.5, 0, 2 * Math.PI); g.fillStyle = colore; g.fill();
  g.lineWidth = 2.5; g.strokeStyle = "#fff"; g.stroke();
  g.fillStyle = "#fff"; g.strokeStyle = "#fff"; disegno(g, colore);
  return g.getImageData(0, 0, 44, 44);
}

/* Luoghi: i più utili a chi guida con icona e nome; gli altri come punti, toccandoli si legge il nome. */
function aggiungiLuoghi(mappa, notte) {
  for (const [nome, colore, disegno] of DISEGNI) if (!mappa.hasImage(nome)) mappa.addImage(nome, icona(colore, disegno), { pixelRatio: 2 });
  const { layers: strati, sprite } = mappa.getStyle();
  const primaScritta = strati.find((l) => l.type === "symbol")?.id; // i punti stanno sotto tutte le scritte
  const primiNomi = strati.find((l) => l.id.startsWith("places_"))?.id; // i nomi di città e quartieri restano sopra le icone
  const prefisso = Array.isArray(sprite) && sprite.some((s) => s.id === "luoghi") ? "luoghi:" : "";
  mappa.addLayer({ id: "luoghi-altri", type: "circle", source: "protomaps", "source-layer": "pois", minzoom: 15, filter: filtroAltri,
    paint: { "circle-radius": 3.5, "circle-color": notte ? "#7C7C7C" : "#8C8C8C", "circle-stroke-width": 1.2, "circle-stroke-color": notte ? "#161616" : "#FFFFFF" } }, primaScritta);
  mappa.addLayer({ id: "luoghi-importanti", type: "symbol", source: "protomaps", "source-layer": "pois", minzoom: 12, filter: filtroImportanti,
    layout: { "icon-image": iconaImportante(prefisso), "text-field": ["coalesce", ["get", "name:it"], ["get", "name"], ""], "text-font": ["Noto Sans Medium"],
      "text-size": 12, "text-offset": [0, 1.1], "text-anchor": "top", "text-optional": true, "text-max-width": 9 },
    paint: { "text-color": notte ? "#E0E0E0" : "#2B2B2B", "text-halo-color": notte ? "#0A0A0A" : "#FFFFFF", "text-halo-width": 1.5 } }, primiNomi);
  const vicino = (p) => {
    const r = 16; // i punti sono piccoli: vale il luogo più vicino al dito
    const trovati = mappa.queryRenderedFeatures([[p.x - r, p.y - r], [p.x + r, p.y + r]], { layers: ["luoghi-importanti", "luoghi-altri"] });
    const d = (f) => { const q = mappa.project(f.geometry.coordinates); return (q.x - p.x) ** 2 + (q.y - p.y) ** 2; };
    return trovati.length ? trovati.reduce((a, b) => (d(b) < d(a) ? b : a)) : null;
  };
  mappa.on("click", (e) => {
    const f = vicino(e.point); if (!f) return;
    const nome = f.properties["name:it"] || f.properties.name, tipo = tipoLuogo(f.properties.kind);
    const box = document.createElement("div");
    box.append(Object.assign(document.createElement("b"), { textContent: nome || tipo || "Luogo" }));
    if (nome && tipo) box.append(Object.assign(document.createElement("span"), { textContent: tipo }));
    new Popup({ closeButton: false, offset: 12, maxWidth: "260px" }).setLngLat(f.geometry.coordinates).setDOMContent(box).addTo(mappa);
  });
  mappa.on("mousemove", (e) => { mappa.getCanvas().style.cursor = vicino(e.point) ? "pointer" : ""; });
}

if (!navigator.onLine) avviso(SENZA_RETE);
avvia().catch((e) => { avviso("Non riesco ad aprire la mappa. Riprova con la rete."); console.error(e); });
