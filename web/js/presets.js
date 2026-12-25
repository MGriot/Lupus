// Ready-made matches for any rules and number of players. Used by the den and by one-device games.
import { MAX_PLAYERS, ROLE_IDS, limits, minPlayers, roleProblems, suggestRoles } from './rules.js';
import { NIGHT_IDS, NIGHT_MAX, NIGHT_MIN, nightPresets, nightProblems } from './night-rules.js';

export const RULES = ['classic', 'twisted', 'one'];
export const minFor = (rules) => (rules === 'one' ? NIGHT_MIN : minPlayers(rules === 'twisted'));
export const maxPlayersFor = (rules) => (rules === 'one' ? NIGHT_MAX : MAX_PLAYERS);
export const roleIds = (rules) => (rules === 'one' ? NIGHT_IDS : ROLE_IDS);

function classicPresets(n) {
  const usual = suggestRoles(n);
  const make = (extra, wolves = usual.wolf) => {
    const c = { ...Object.fromEntries(ROLE_IDS.map((r) => [r, 0])), wolf: wolves, seer: 1, guard: 1, ...extra };
    return { ...c, villager: n - ROLE_IDS.reduce((a, r) => a + (r === 'villager' ? 0 : c[r]), 0) };
  };
  const { wolfMax, neutralMax } = limits(n);
  const all = [
    { id: 'usual', level: n < 9 ? 1 : 2, roles: usual, ok: true },
    { id: 'simple', level: 1, roles: make({}), ok: n >= 9 },
    { id: 'spirits', level: 2, roles: make({ medium: 1, mayor: 1 }), ok: n >= 7 },
    { id: 'lovers', level: 2, roles: make({ cupid: 1 }), ok: n >= 6 && neutralMax >= 1 },
    { id: 'council', level: 2, roles: make({ mayor: 2, medium: 1 }), ok: n >= 9 },
    { id: 'pack', level: 3, roles: make({ medium: n >= 9 ? 1 : 0, mayor: n >= 9 ? 1 : 0 }, usual.wolf + 1), ok: usual.wolf + 1 <= wolfMax },
  ];
  const seen = new Set();
  return all.filter((p) => {
    const key = JSON.stringify(p.roles);
    if (!p.ok || seen.has(key) || roleProblems(p.roles, n).length) return false;
    seen.add(key);
    return true;
  }).map(({ ok, ...p }) => p);
}

export const presetsFor = (rules, n) => (rules === 'one' ? nightPresets(n) : n >= minFor(rules) && n <= MAX_PLAYERS ? classicPresets(n) : []);

const spans = {};
/** For how many players a ready-made match exists: [[from, to], …]. */
export function spanOf(rules, id) {
  return spans[rules + id] ??= Array.from({ length: maxPlayersFor(rules) - minFor(rules) + 1 }, (_, i) => minFor(rules) + i)
    .filter((n) => presetsFor(rules, n).some((p) => p.id === id))
    .reduce((out, n) => { if (out.length && out[out.length - 1][1] === n - 1) out[out.length - 1][1] = n; else out.push([n, n]); return out; }, []);
}

/**
 * What will be played with this choice. An unknown preset falls back to the first one for n players.
 * @param {{preset?:string|null, roles?:object|null}} choice preset id, or 'custom' with its own roles
 */
export function resolve(rules, n, choice = {}) {
  const presets = presetsFor(rules, n);
  if (choice.preset === 'custom' && choice.roles) {
    const roles = { ...Object.fromEntries(roleIds(rules).map((r) => [r, 0])), ...choice.roles };
    return { preset: 'custom', roles, draw: null, presets, problems: rules === 'one' ? nightProblems(roles, n) : roleProblems(roles, n) };
  }
  const p = presets.find((x) => x.id === choice.preset) ?? presets[0];
  return { preset: p?.id ?? null, roles: p?.roles ?? null, draw: p?.draw ?? null, presets, problems: p ? [] : [n < minFor(rules) ? 'few' : 'many'] };
}
/** Where a hand-made match starts from: the current preset, or something sensible for a random one. */
export const customFrom = (rules, n, now) => ({ preset: 'custom', roles: { ...(now.roles ?? presetsFor(rules, n)[0].roles) } });
