'use strict';
// The stock picker's long list, built from Nasdaq's public screener download
// (every US-listed stock, with names and market caps). Shared by
// tools/build-tickers.mjs, which writes public/tickers.js, and by server.js,
// which refreshes the list once a day so a new listing (an IPO) is offered
// without anyone rerunning the tool (Dec 9 2026).

const MIN_CAP = 100e6;   // below this it is mostly shells and SPACs

// Not a company's common stock: warrants, units, rights, preferreds, notes,
// closed-end funds, blank-check vehicles. Anyone who wants these can still
// type the symbol; they just are not offered.
const SKIP = /\b(warrants?|units?|rights?|preferred|preference|notes?|debentures?|bonds?|ETF|ETN|fund|investors trust|income trust|term trust|shares? of beneficial (interest|ownership)|acquisition|SPAC|(income|utility|equity|dividend|opportunit\w*|strateg\w*|municipal|global|total return|premium|tax|senior|floating|convertible|high yield|allocation|multi-asset|real assets|term) (\w+ )?trust|depositary shares?,? each representing .*preferred)\b/i;

// Nasdaq writes "Aveanna Healthcare Holdings Inc. Common Stock"; the picker
// wants "Aveanna Healthcare Holdings".
function cleanName(raw) {
  let n = String(raw || '').replace(/\s+/g, ' ').trim();
  const cls = n.match(/\bClass ([A-Z])\b/);
  // Everything from the share-class or share-type words onward is boilerplate.
  n = n.replace(/\s*[-–]?\s*\bClass [A-Z]\b.*$/, '');
  n = n.replace(/\s*\b(American Depositary Shares?|American Depository Shares?|Depositary Shares?|Depository Shares?|Ordinary Shares?|Common Shares?|Common Stock|Capital Stock|Subordinate Voting Shares?|Limited Voting Shares?|Voting Shares?|Voting|(New York|NY) Registry Shares?|Registry Shares?|Shares?|Stock|Common)\b.*$/i, '');
  n = n.replace(/\s*\(?\beach\b.*$/i, '').replace(/\s*\brepresenting\b.*$/i, '');
  n = n.replace(/\s*\((The|New)\)/gi, '').replace(/\s+\bNEW\b$/i, '').replace(/\s+\bNew\b$/, '');
  n = n.replace(/[,\s]+$/, '');
  // corporate suffixes, possibly several ("Holdings Inc.", "Group plc")
  for (let i = 0; i < 3; i++) {
    n = n.replace(/[,\s]+(Inc\.?|Incorporated|Corp\.?|Corporation|Co\.?|Company|Ltd\.?|Limited|LLC|L\.?P\.?|plc|PLC|N\.?V\.?|S\.?A\.?|A\.?G\.?|SE|S\.?p\.?A\.?|AB|ASA|Oyj|Bhd|PBC)\.?$/i, '').trim();
    n = n.replace(/\s+(and|&)$/i, '').trim();
  }
  n = n.replace(/[,\s.]+$/, '').trim();
  if (cls && !/\(Class [A-Z]\)$/.test(n)) n += ` (Class ${cls[1]})`;
  return n;
}

// Screener rows -> [[symbol, name], ...], biggest first: the picker shows the
// first eight matches, and "A" should surface Apple-sized companies first.
function fromScreener(rows, minCap) {
  const min = minCap == null ? MIN_CAP : minCap, out = [], seen = new Set();
  for (const r of rows || []) {
    const cap = Number(r && r.marketCap || 0);
    if (!(cap >= min) || SKIP.test(r.name)) continue;
    // Twelve Data writes share classes with a dot: BRK/B is BRK.B
    const sym = String(r.symbol).trim().replace(/\//g, '.').replace(/\^.*$/, '');
    if (!/^[A-Z]{1,5}(\.[A-Z])?$/.test(sym) || seen.has(sym)) continue;
    const name = cleanName(r.name);
    if (!name) continue;
    seen.add(sym);
    out.push({ sym, name, cap });
  }
  out.sort((a, b) => b.cap - a.cap);
  return out.map(t => [t.sym, t.name]);
}

// Adds what is new and keeps every stock already offered, after the fresh
// ones: a company that shrank below the size cut, or that Nasdaq briefly
// left out, stays findable. (A delisted one simply shows no data.)
function merge(fresh, previous) {
  const seen = new Set(fresh.map(t => t[0]));
  return fresh.concat((previous || []).filter(t => Array.isArray(t) && t[0] && !seen.has(t[0])));
}

function render(list, day) {
  return `// Generated from Nasdaq's screener download on ${day} (tickerlist.js).
// US-listed common stocks with a market cap of at least $${Math.round(MIN_CAP / 1e6)}M, biggest first,
// then every stock offered before that has since dropped out of the download.
// app.js merges this behind its own short list. Do not edit by hand.
window.TICKER_LIST = [
${list.map(t => JSON.stringify(t)).join(',\n')}
];
`;
}

// Reads a public/tickers.js body back into a list.
function parse(raw) {
  const w = {};
  new Function('window', raw)(w);
  return Array.isArray(w.TICKER_LIST) ? w.TICKER_LIST : [];
}

module.exports = { MIN_CAP, SKIP, cleanName, fromScreener, merge, render, parse };
