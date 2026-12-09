// Builds public/tickers.js, the long tail of the stock picker, from Nasdaq's
// public screener download (every US-listed stock, with names and market caps).
//
//   curl -A "Mozilla/5.0" "https://api.nasdaq.com/api/screener/stocks?tableonly=true&limit=25&offset=0&download=true" -o /tmp/screener.json
//   node tools/build-tickers.mjs /tmp/screener.json
//
// New listings are added and every stock already in the file is kept. The
// server also refreshes the list itself once a day (see tickerlist.js), so
// this is only needed to update the copy saved in the repo.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const T = require('../tickerlist.js');

const src = process.argv[2];
if (!src) { console.error('usage: node tools/build-tickers.mjs screener.json'); process.exit(1); }
const rows = JSON.parse(fs.readFileSync(src, 'utf8')).data.rows;

const here = path.dirname(fileURLToPath(import.meta.url));
const dest = path.join(here, '..', 'public', 'tickers.js');
let previous = [];
try { previous = T.parse(fs.readFileSync(dest, 'utf8')); } catch (e) {}
const fresh = T.fromScreener(rows, process.env.MIN_CAP ? Number(process.env.MIN_CAP) : undefined);
const list = T.merge(fresh, previous);
fs.writeFileSync(dest, T.render(list, new Date().toISOString().slice(0, 10)));
const old = new Set(previous.map(t => t[0]));
console.log(`${list.length} stocks (${list.filter(t => !old.has(t[0])).length} new) -> ${path.relative(process.cwd(), dest)} (${(fs.statSync(dest).size / 1024).toFixed(0)} KB)`);
