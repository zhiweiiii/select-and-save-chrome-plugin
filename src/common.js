// Shared utility methods for popup and background (ES module)
export function safeParseTime(s) {
  const t = Date.parse(s);
  return isNaN(t) ? 0 : t;
}

// Use Intl.DateTimeFormat to produce YYYY-MM-DD HH:mm:ss
export function formatTime(ts) {
  const d = new Date(ts);
  if (!(d instanceof Date) || isNaN(d.getTime())) {
    const s = String(ts || '');
    return s.replace(/\.\d{3}Z?$/, '').replace('T', ' ');
  }
  const dateStr = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(d);
  const timeStr = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  }).format(d);
  return `${dateStr} ${timeStr}`;
}

export function normalizeText(s) {
  return (s || '').trim().replace(/\s+/g, ' ');
}

export function findDuplicateIndex(arr, entry) {
  const norm = normalizeText(entry.text).toLowerCase();
  const url = entry.url || '';
  for (let i = 0; i < arr.length; i++) {
    const e = arr[i];
    if (normalizeText(e.text).toLowerCase() === norm && (e.url || '') === url) return i;
  }
  return -1;
}

export function sortByTimeDesc(arr) {
  const list = Array.isArray(arr) ? arr.slice() : [];
  list.sort((a, b) => {
    const ta = safeParseTime(a && a.time);
    const tb = safeParseTime(b && b.time);
    return tb - ta;
  });
  return list;
}