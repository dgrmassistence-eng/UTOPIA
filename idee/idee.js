/* Proponi un'idea: compone l'email (o la proposta su GitHub) con quello che hai scritto. Il sito non salva niente. */
/* Indirizzo a cui arrivano le proposte: vuoto finché non è deciso quale pubblicare. */
const INDIRIZZO = "";
const modulo = document.getElementById("proposta");
const errore = document.getElementById("errore");
const github = document.getElementById("github");

function testo() {
  const d = new FormData(modulo);
  const lavoro = String(d.get("lavoro") || "").trim();
  const problema = String(d.get("problema") || "").trim();
  const soluzione = String(d.get("soluzione") || "").trim();
  return { lavoro, problema, soluzione,
    corpo: `Lavoro: ${lavoro}\n\nCosa mi fa perdere tempo:\n${problema}\n\nCome mi piacerebbe che funzionasse:\n${soluzione || "-"}\n` };
}

function aggiornaGithub() {
  const t = testo();
  const titolo = t.problema ? `Idea: ${t.problema.slice(0, 70)}` : "Idea per un nuovo strumento";
  github.href = "https://github.com/dgrmassistence-eng/UTOPIA/issues/new?" +
    new URLSearchParams({ title: titolo, body: t.corpo, labels: "idea" }).toString();
}

modulo.addEventListener("input", aggiornaGithub);
modulo.addEventListener("submit", (e) => {
  e.preventDefault();
  const t = testo();
  if (!t.lavoro || !t.problema) { errore.classList.remove("nascosto"); return; }
  errore.classList.add("nascosto");
  const oggetto = `Idea per UTOPIA (${t.lavoro})`;
  if (INDIRIZZO) {
    location.href = `mailto:${INDIRIZZO}?subject=${encodeURIComponent(oggetto)}&body=${encodeURIComponent(t.corpo)}`;
  } else if (navigator.share) {
    navigator.share({ title: oggetto, text: t.corpo }).catch(() => {});
  } else {
    location.href = github.href;
  }
});
aggiornaGithub();
if (INDIRIZZO) document.getElementById("spiega").textContent = "Il pulsante apre la tua app di posta con il messaggio già scritto: controlli e invii tu. Il sito non salva e non riceve niente.";
