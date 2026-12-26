// Original line drawings, 48x48.
const wrap = (body, cls = 'icon') => `<svg class="${cls}" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ICONS = {
  wolf: '<path d="M8 8l9 8h14l9-8-2 18-9 10-5 5-5-5-9-10z"/><path d="M17 24l4 2M31 24l-4 2M22 35h4"/>',
  shut: '<path d="M5 21c5 8 12 12 19 12s14-4 19-12"/><path d="M10 28l-4 5M18 32l-2 6M30 32l2 6M38 28l4 5"/>',
  villager: '<path d="M7 23L24 9l17 14"/><path d="M12 20v19h24V20"/><path d="M20 39V28h8v11"/>',
  seer: '<path d="M4 24s8-12 20-12 20 12 20 12-8 12-20 12S4 24 4 24z"/><circle cx="24" cy="24" r="6"/><path d="M24 4v3M24 41v3"/>',
  guard: '<path d="M24 5l15 6v11c0 11-7 17-15 21C16 39 9 33 9 22V11z"/><path d="M24 14v18M16 22h16"/>',
  medium: '<path d="M18 42h12M20 42V22M28 42V22"/><path d="M20 22h8"/><path d="M24 17c-5-4-1-8 0-12 1 4 5 8 0 12z"/>',
  mayor: '<path d="M24 6v4M14 42h20M17 42c0-8-7-10-7-20a14 14 0 0128 0c0 10-7 12-7 20"/><path d="M24 17l2 4 5 .6-3.600 3.400.900 5L24 27.600 19.700 30l.900-5-3.600-3.400 5-.6z"/>',
  cupid: '<path d="M24 40S7 30 7 18a8.500 8.500 0 0117-3 8.500 8.500 0 0117 3c0 12-17 22-17 22z"/><path d="M11 37l26-26M37 11h-6M37 11v6"/>',
  nAlpha: '<path d="M8 14l9 8h14l9-8-2 15-9 9-5 4-5-4-9-9z"/><path d="M17 28l4 2M31 28l-4 2"/><path d="M16 12V5l4 3 4-4 4 4 4-3v7z"/>',
  nMystic: '<path d="M8 14l9 8h14l9-8-2 15-9 9-5 4-5-4-9-9z"/><path d="M17 28l4 2M31 28l-4 2"/><path d="M24 4l1.800 4.200L30 10l-4.200 1.800L24 16l-1.800-4.200L18 10l4.200-1.800z"/>',
  nDream: '<path d="M8 14l9 8h14l9-8-2 15-9 9-5 4-5-4-9-9z"/><path d="M15 29q3 3 6 0M27 29q3 3 6 0"/><path d="M27 5h8l-8 9h8"/>',
  nMinion: '<path d="M8 42c1-10 7-15 16-15s15 5 16 15"/><circle cx="24" cy="18" r="9"/><path d="M16 12L12 4M32 12l4-8M20 18h.1M28 18h.1"/>',
  nSentinel: '<path d="M12 6v36M6 12l6-7 6 7"/><path d="M30 14l11 4v8c0 8-5 12-11 15-6-3-11-7-11-15v-8z"/>',
  nDoppel: '<circle cx="18" cy="16" r="7"/><path d="M6 40c0-9 5-13 12-13s12 4 12 13"/><path d="M29 9.500a7 7 0 010 13M34 28c5 2 8 6 8 12" stroke-dasharray="3 4"/>',
  nMason: '<path d="M10 40L24 8l14 32"/><path d="M9 18l15 14 15-14"/><circle cx="24" cy="8" r="2.500"/>',
  nApprentice: '<path d="M6 26s7-11 18-11 18 11 18 11"/><path d="M12 32q12 7 24 0"/><circle cx="24" cy="25" r="4.500"/><path d="M24 5v4M12 8l2 4M36 8l-2 4"/>',
  nInvestigator: '<circle cx="20" cy="20" r="13"/><path d="M30 30l12 12"/><path d="M14 20c2-4 10-4 12 0-2 4-10 4-12 0z"/>',
  nRobber: '<path d="M5 18c12-5 26-5 38 0-1 10-6 14-11 14-4 0-5-4-8-4s-4 4-8 4c-5 0-10-4-11-14z"/><path d="M13 21l7 3M35 21l-7 3"/>',
  nWitch: '<path d="M5 37c12 5 26 5 38 0-4-3-7-4-9-5L27 6 15 13l4 3-5 16c-3 1-6 3-9 5z"/><path d="M15 28c6 3 12 3 18 0"/>',
  nTrouble: '<path d="M7 16h28l-7-8M41 32H13l7 8"/>',
  nIdiot: '<path d="M40 24a16 16 0 11-5-11.600"/><path d="M36 4v9h-9"/><path d="M18 21h.1M29 21h.1M17 28q7 7 14 0"/>',
  nAura: '<circle cx="24" cy="24" r="5"/><circle cx="24" cy="24" r="12" stroke-dasharray="6 5"/><circle cx="24" cy="24" r="19" stroke-dasharray="3 6"/>',
  nDrunk: '<path d="M10 16h22v24H10z"/><path d="M32 21h5a4 4 0 014 4v6a4 4 0 01-4 4h-5M17 23v10M25 23v10"/><path d="M9 16c0-5 5-7 8-5 2-5 10-5 11 0 4-1 6 2 5 5"/>',
  nInsomniac: '<path d="M4 26s8-11 20-11 20 11 20 11-8 11-20 11S4 26 4 26z"/><circle cx="24" cy="26" r="5"/><path d="M12 41q12 5 24 0M9 12l3 4M39 12l-3 4M24 6v4"/>',
  nRevealer: '<path d="M7 12h18v28H7z"/><path d="M29 10l12 3-6 27-6-1.500"/><path d="M16 21l1.500 3.500L21 26l-3.500 1.500L16 31l-1.500-3.500L11 26l3.500-1.500z"/>',
  nCurator: '<path d="M10 42h28M14 42v-6h20v6"/><path d="M17 8h14v7c0 8-3 11-7 13-4-2-7-5-7-13z"/><path d="M24 28v8M17 11h-6c0 6 2 9 7 9M31 11h6c0 6-2 9-7 9"/>',
  nHunter: '<path d="M12 6c18 6 24 18 24 36"/><path d="M12 6L36 42" stroke-width="1.200"/><path d="M8 38l28-28M36 10h-8M36 10v8M8 38v-6M8 38h6"/>',
  nBodyguard: '<path d="M24 5l15 6v11c0 11-7 17-15 21C16 39 9 33 9 22V11z"/><circle cx="24" cy="19" r="4.500"/><path d="M16 32c1-5 4-7 8-7s7 2 8 7"/>',
  nPrince: '<path d="M8 36L5 14l11 9 8-15 8 15 11-9-3 22z"/><path d="M9 42h30"/>',
  nTanner: '<path d="M24 5v8"/><path d="M24 13c-8 0-9 6-9 6l-8 3 4 7 5-2-2 15h20l-2-15 5 2 4-7-8-3s-1-6-9-6z"/><path d="M20 33h8" stroke-dasharray="2 3"/>',
  back: '<path d="M29 10L15 24l14 14"/>',
  book: '<path d="M24 12c-4-3-10-4-16-3v28c6-1 12 0 16 3 4-3 10-4 16-3V9c-6-1-12 0-16 3zM24 12v28"/>',
  mask: '<path d="M8 12c10-4 22-4 32 0 0 14-5 24-16 26C13 36 8 26 8 12z"/><path d="M15 21h6M27 21h6"/>',
  event: '<path d="M27 5L11 27h11l-3 16 18-24H25z"/>',
  gear: '<circle cx="24" cy="24" r="6.500"/><path d="M24 5v6M24 37v6M5 24h6M37 24h6M10.600 10.600l4.200 4.200M33.200 33.200l4.200 4.200M37.400 10.600l-4.200 4.200M14.800 33.200l-4.200 4.200"/><circle cx="24" cy="24" r="13"/>',
  close: '<path d="M12 12l24 24M36 12L12 36"/>',
};
Object.assign(ICONS, { nWolf: ICONS.wolf, nVillager: ICONS.villager, nSeer: ICONS.seer });
for (const r of ['Minion', 'Apprentice', 'Witch', 'Hunter', 'Mason', 'Prince', 'Tanner']) ICONS[r.toLowerCase()] = ICONS['n' + r];
export const icon = (name, cls) => wrap(ICONS[name] ?? '', cls);

/** Home picture: a village under a huge moon. */
export const scene = `<svg class="scene" viewBox="0 0 480 220" aria-hidden="true">
<circle cx="240" cy="112" r="92" fill="var(--moon)"/><circle cx="205" cy="82" r="13" fill="var(--bg)" opacity=".08"/><circle cx="272" cy="70" r="8" fill="var(--bg)" opacity=".08"/><circle cx="286" cy="118" r="18" fill="var(--bg)" opacity=".07"/>
<path d="M178 164c0-20 6-34 20-42 12-7 24-9 32-18l12-15-3-14 11 7 27-27 6 3-1 6-15 20c-3 5-3 9-4 15-2 14-8 22-9 34l1 31h-13l-4-25-14 4-8 21h-14l4-17c-6 3-9 9-9 17z" fill="var(--bg)"/>
<path d="M0 220v-44c60-22 110-14 160-22s120-10 170 4 100 2 150 20v42z" fill="var(--panel)"/>
<g fill="var(--bg)"><path d="M62 190v-24l16-14 16 14v24zM112 194v-18l12-11 12 11v18zM350 192v-26l18-15 18 15v26zM404 196v-18l13-12 13 12v18z"/></g>
<g fill="var(--accent)"><path d="M73 172h9v9h-9zM120 180h7v7h-7zM363 172h9v10h-9zM413 183h7v7h-7z"/></g></svg>`;
