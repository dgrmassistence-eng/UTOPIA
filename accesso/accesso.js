/* UTOPIA · pagina dell'account. */
import { montaConto, servizioPronto, leggiConto } from "../assets/conto.js";
const el = document.getElementById("conto");
montaConto(el, null, { frase: "Scrivi la tua email per entrare o per creare l'account. Lo stesso account vale per Mora, Georgica e Augia." });
if (!leggiConto()) servizioPronto().then((ok) => { if (!ok) { el.classList.add("nascosto"); document.getElementById("spento").classList.remove("nascosto"); } });
