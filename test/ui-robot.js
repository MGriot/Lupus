// Paste into the console of the host page: plays whole one-device games by tapping at random.
// Returns the number of games, the screens seen, and any missing text or dead end.
window.robot = async ({ kind, lang, rules = 'twisted', games = 20, people = 9 }) => {
  const real = Date.now.bind(Date);
  window.skew = window.skew ?? 0;
  Date.now = () => real() + window.skew;
  const q = (s) => document.querySelector(s), all = (s) => [...document.querySelectorAll(s)];
  const out = { kind, lang, games: 0, steps: 0, screens: {}, wins: {}, problems: [] };
  const onError = (e) => out.problems.push('error: ' + e.message);
  window.addEventListener('error', onError);
  const look = () => {
    const text = q('#app').innerText + q('#sheet').innerText;
    const bad = text.match(/undefined|\[object|NaN|\bnull\b|\{\w+\}|\b(?:task|news|nar|pass|ctl|ev|story|phase|vote|choose|out|role|diary|gift|end|setup|lobby|err|one|presets|teams|roleSetup|settings|turn|ballot|rules|tut|home)\.\w+/);
    if (bad) out.problems.push(`text "${bad[0]}" on ${q('.top h1')?.textContent}`);
    if (document.documentElement.scrollWidth > innerWidth + 1) out.problems.push('too wide: ' + q('.top h1')?.textContent);
  };
  q('[data-x=settings]').click(); q(`[data-do=lang][data-x=${lang}]`).click(); look(); q('#sheet [data-do=closeSheet]').click();
  for (let n = 0; n < games; n++) {
    q('[data-x=single]').click();
    q(`[data-do=rules][data-x=${rules}]`).click();
    q(`[data-do=narrator][data-x=${kind === 'pass' ? 'app' : 'me'}]`)?.click();
    q('[data-x=names]').click();
    while (all('[data-in=names]').length < people) q('[data-do=addName]').click();
    while (all('[data-in=names]').length > people) q('[data-do=dropName]').click();
    all('[data-in=names]').forEach((i, k) => { i.value = ['Alessandra', 'Bo', 'Massimiliano Ro', 'Dea', 'Élodie', 'Franz', 'Gaia', 'Hugo', 'Iris', 'Leo', 'Mia', 'Noa'][k] ?? 'P' + k; i.dispatchEvent(new Event('input', { bubbles: true })); });
    q('[data-do=toRoles]').click();
    const presets = all('[data-do=preset]'), choice = presets[n % presets.length].dataset.x; // every ready-made match, then the hand-made one
    q(`[data-do=preset][data-x=${choice}]`).click();
    q(`[data-do=ballot][data-x=${['open', 'count', 'secret'][n % 3]}]`)?.click();
    look();
    out.presets = { ...out.presets, [choice]: 1 };
    if (q('[data-do=startSingle]').disabled) { out.problems.push('cannot start ' + choice); break; }
    q('[data-do=startSingle]').click();
    let guard = 0;
    while (!q('[data-do=again]')) {
      if (++guard > 3000) { out.problems.push('stuck: ' + q('#app').innerText.slice(0, 200)); break; }
      window.skew += 5000;
      out.steps++;
      const where = `${q('.top h1')?.textContent.replace(/\d+/, '#')}${q('.big-card h2') ? ' *' + q('.big-card h2').textContent : ''}`;
      if (!all('[data-in]').length) out.screens[q('.big-card h2') ? '*' + q('.big-card h2').textContent : where] = 1;
      look();
      const taps = all('#app button.card, #app [data-do=oneSel], #app [data-do=oneOk]:not(:disabled), #app [data-do=oneSkip], #app [data-do=tokenRound], #app [data-do=confirmPick]:not(:disabled), #app [data-do=offer], #app [data-do=heal], #app [data-do=gift], #app [data-do=bite], #app [data-do=mode], #app [data-do^=count], #app [data-do=lastOk]:not(:disabled), #app [data-do=vengeOk]:not(:disabled)').filter((b) => b.dataset.x !== '-1');
      const go = q('.big-card .main') ?? q('footer .main:not(:disabled)') ?? all('footer .btn:not(:disabled)').at(-1);
      if (Math.random() < 0.04 && q('.top .right [data-do=sheet]')) { const sheets = all('.top .right [data-do=sheet]'); sheets[Math.floor(Math.random() * sheets.length)].click(); look(); q('#sheet [data-do=closeSheet]').click(); }
      if (Math.random() < 0.2) window.onNative({ t: 'redraw' }); // calls of a one-night game follow the clock
      else if (taps.length && (!go || Math.random() < 0.6)) taps[Math.floor(Math.random() * taps.length)].click();
      else if (go) go.click();
      else window.onNative({ t: 'redraw' }); // the waiting time is over: virtual time gives no timer
    }
    look();
    if (!q('[data-do=again]')) break;
    q('.top .right [data-do=sheet]').click(); look(); q('#sheet [data-do=closeSheet]').click();
    out.wins[q('.winner').textContent] = (out.wins[q('.winner').textContent] ?? 0) + 1;
    out.games++;
    q('[data-do=quit]').click();
    await new Promise((r) => setTimeout(r));
  }
  window.removeEventListener('error', onError);
  out.problems = [...new Set(out.problems)].slice(0, 12);
  out.screens = Object.keys(out.screens).filter((s) => !['Alessandra', 'Bo', 'Massimiliano Ro', 'Dea', 'Élodie', 'Franz', 'Gaia', 'Hugo', 'Iris'].includes(s)).join(' | ');
  return out;
};
