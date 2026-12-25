import it from './lang/it.js';
import en from './lang/en.js';
import es from './lang/es.js';
import fr from './lang/fr.js';
import de from './lang/de.js';

const LANGS = { it, en, es, fr, de };
export const LOCALES = { it: 'it-IT', en: 'en-GB', es: 'es-ES', fr: 'fr-FR', de: 'de-DE' };
let current = 'it';

export const lang = () => current;
export function setLang(id) {
  current = LANGS[id] ? id : 'en';
  try { localStorage.setItem('lupus.lang', current); } catch { /* private mode */ }
  document.documentElement.lang = current;
}
/** The language chosen before on this device, otherwise the first one its browser asks for. */
export function detectLang() {
  let saved = null;
  try { saved = localStorage.getItem('lupus.lang'); } catch { /* private mode */ }
  setLang(saved ?? (navigator.languages ?? [navigator.language ?? '']).map((l) => l.slice(0, 2).toLowerCase()).find((l) => LANGS[l]) ?? 'en');
}

export const find = (key, l = current) => key.split('.').reduce((o, k) => o?.[k], LANGS[l]);
export function join(names) {
  return names.length < 2 ? names[0] ?? '' : names.slice(0, -1).join(', ') + ` ${find('and')} ` + names[names.length - 1];
}
/** Text for a key. {names} lists are joined and {role} ids are translated. */
export function t(key, p = {}, variant = 0) {
  let s = find(key);
  if (Array.isArray(s)) s = s[variant % s.length];
  if (typeof s !== 'string') return key;
  return s.replace(/\{(\w+)\}/g, (_, k) => {
    const v = p[k];
    if (Array.isArray(v)) return join(v);
    if (k === 'role' && v) return find(`role.${v}.name`) ?? v;
    return v ?? '';
  });
}
/** The story line of a view; event cards use the event's own name and text. */
export function storyText(story) {
  if (!story) return '';
  if (story.k.startsWith('ev_')) { const e = find('ev.' + story.k.slice(3)); return `${e.name}. ${e.text}`; }
  return t('story.' + story.k, story.p, story.v);
}
export const languages = LANGS;
