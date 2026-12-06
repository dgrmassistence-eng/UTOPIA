/* UTOPIA · menu a tendina sul nome dello strumento in testata: passa da uno strumento all'altro.
   Nell'app porta alle altre app, nella pagina di presentazione alle altre pagine.
   Senza JavaScript resta il link di sempre alla pagina dello strumento. */
(() => {
  const marca = document.querySelector('.testata a.marca');
  if (!marca) return;
  const P = [
    { nome: 'Mora', cosa: 'Attese al carico e allo scarico', app: '/attese/', pagina: '/mora/', icona: '/assets/icone/attese.svg' },
    { nome: 'Georgica', cosa: 'Quaderno di campagna', app: '/quaderno/', pagina: '/georgica/', icona: '/assets/icone/quaderno.svg' },
    { nome: 'Augia', cosa: 'Registro rifiuti e RENTRI', app: '/rifiuti/', pagina: '/augia/', icona: '/assets/icone/rifiuti.svg' },
  ];
  const qui = location.pathname;
  const corrente = P.find((p) => qui.startsWith(p.app) || qui.startsWith(p.pagina));
  if (!corrente) return;
  const inApp = qui.startsWith(corrente.app);

  const box = document.createElement('div');
  box.className = 'cambia';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'marca';
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-controls', 'menu-strumenti');
  btn.setAttribute('aria-label', `${corrente.nome}. Cambia strumento`);
  btn.innerHTML = marca.innerHTML +
    '<svg class="giu" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

  const pannello = document.createElement('div');
  pannello.className = 'strumenti';
  pannello.id = 'menu-strumenti';
  pannello.hidden = true;
  pannello.innerHTML =
    '<ul>' + P.map((p) => {
      const io = p === corrente;
      return `<li><a href="${inApp ? p.app : p.pagina}"${io ? ' aria-current="page"' : ''}>` +
        `<img src="${p.icona}" alt="" width="40" height="40"><span><b>${p.nome}</b><small>${p.cosa}</small></span>` +
        (io ? '<i>Sei qui</i>' : '') + '</a></li>';
    }).join('') + '</ul>' +
    '<p class="piede-menu">' + (inApp ? `<a href="${corrente.pagina}">Cos'è ${corrente.nome}</a>` : '') +
    '<a href="/#strumenti">Tutti gli strumenti</a></p>';

  marca.replaceWith(box);
  box.append(btn, pannello);

  const apri = (si) => {
    pannello.hidden = !si;
    btn.setAttribute('aria-expanded', String(si));
  };
  btn.addEventListener('click', () => apri(pannello.hidden));
  document.addEventListener('click', (e) => { if (!box.contains(e.target)) apri(false); });
  document.addEventListener('focusin', (e) => { if (!box.contains(e.target)) apri(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !pannello.hidden) { apri(false); btn.focus(); }
  });
})();
