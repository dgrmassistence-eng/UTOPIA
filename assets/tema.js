/* UTOPIA · interruttore Giorno/Notte. Da includere nelle app (Mora, Georgica, Augia) dopo la testata.
   Senza scelta salvata segue il sistema. Al sole: Giorno (bianco pieno, testo nero, bordi più netti). */
(() => {
  const K = 'utopia-tema', root = document.documentElement;
  const salvato = (() => { try { return localStorage.getItem(K); } catch { return null; } })();
  if (salvato) root.dataset.tema = salvato;
  const testata = document.querySelector('.testata');
  if (!testata) return;
  const sole = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const luna = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>';
  const scuro = () => (root.dataset.tema || (matchMedia('(prefers-color-scheme: light)').matches ? 'giorno' : 'notte')) === 'notte';
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'tema';
  const aggiorna = () => {
    const n = scuro();
    b.innerHTML = n ? sole : luna;
    b.setAttribute('aria-label', n ? 'Passa al tema Giorno, per il sole' : 'Passa al tema Notte');
    document.querySelectorAll('meta[name=theme-color]').forEach((m) => m.setAttribute('content', n ? '#0A0A0A' : '#FFFFFF'));
  };
  b.addEventListener('click', () => {
    root.dataset.tema = scuro() ? 'giorno' : 'notte';
    try { localStorage.setItem(K, root.dataset.tema); } catch {}
    aggiorna();
  });
  aggiorna();
  testata.append(b);
})();
