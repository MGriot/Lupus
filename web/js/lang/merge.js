/** The one-night texts live in their own files and are merged in here, section by section. */
export const merge = (a, b) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])]
  .map((k) => [k, k in a && k in b ? merge(a[k], b[k]) : b[k] ?? a[k]]));
