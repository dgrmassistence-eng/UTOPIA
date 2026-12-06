/* UTOPIA · pulsante «Accedi» nella testata. Mostra se sei dentro e porta alla pagina dell'account.
   Legge solo lo stato salvato su questo telefono: nessuna chiamata al server. */
(() => {
  const testata = document.querySelector('.testata');
  if (!testata || location.pathname.startsWith('/accesso')) return;
  const a = document.createElement('a');
  a.href = '/accesso/'; a.className = 'accedi';
  const icona = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>';
  const aggiorna = () => {
    let c = null;
    try { c = JSON.parse(localStorage.getItem('utopia.conto.v1') || 'null'); } catch {}
    const dentro = Boolean(c?.token && c?.chiave);
    a.innerHTML = icona + `<span>${dentro ? 'Account' : c?.email && !c?.token ? 'Rientra' : 'Accedi'}</span>` + (dentro ? '<i class="pallino" aria-hidden="true"></i>' : '');
    a.setAttribute('aria-label', dentro ? `Account: sei dentro come ${c.email}` : 'Accedi o crea un account, facoltativo');
    a.classList.toggle('dentro', dentro);
  };
  aggiorna();
  addEventListener('utopia-conto', aggiorna);
  addEventListener('storage', (e) => { if (e.key === 'utopia.conto.v1') aggiorna(); });
  const tema = testata.querySelector('.tema');
  tema ? testata.insertBefore(a, tema) : testata.append(a);
})();
