/** @OnlyCurrentDoc Limits the script to its own sheet. */
// Claysons cloud saves (George 2026-12-24): free, wallet-tied game saves for claysons.xyz. No gas, no contract.
// Runs as a Google Apps Script web app attached to its own Google Sheet, separate from the check-in sheet.
// Setup: new Google Sheet > Extensions > Apps Script > paste this whole file > Deploy > New deployment > Web app,
// "Execute as: Me", "Who has access: Anyone" > copy the /exec URL into SAVE_URL in site/world/page.html.
//
// Every request carries the wallet's signature of the "save progress" message, checked here, so nobody can read or
// overwrite another wallet's save. The game itself runs in the player's browser, so a save is only as trustworthy as
// the browser that sent it: never pay out or mint from this sheet alone.
var MAX_DATA = 40000, MAX_AGE_DAYS = 400;
var HEAD = ['wallet', 'saved at', 'story %', 'objectives of 13', 'good karma', 'bad karma', 'keys', 'krampus beaten', 'save id', 'save data'];

function doGet() { return out({ ok: true, about: 'Claysons saves' }) }

function doPost(e) {
  try {
    var q = JSON.parse(e.postData.contents), w = String(q.wallet || '').toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(w)) return out({ ok: false, err: 'wallet' });
    if (!allowed(w, String(q.msg || ''), String(q.sig || ''))) return out({ ok: false, err: 'sig' });
    if (q.op === 'load') return out(load(w));
    if (q.op === 'save') return out(save(w, q));
    if (q.op === 'visit') return out(visit(w, String(q.game || '')));
    if (q.op === 'grave') return out(grave(w, q.oath || {}));
    return out({ ok: false, err: 'op' });
  } catch (x) { return out({ ok: false, err: 'server' }) }
}
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON) }

function sheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), s = ss.getSheetByName('Saves');
  if (!s) { s = ss.insertSheet('Saves'); s.appendRow(HEAD); s.setFrozenRows(1) }
  return s;
}
function rowOf(s, w) { var c = s.getRange('A:A').createTextFinder(w).matchEntireCell(true).findNext(); return c ? c.getRow() : 0 }
function read(s, r) {
  if (!r) return { ok: true, id: '', data: null };
  var v = s.getRange(r, 1, 1, HEAD.length).getValues()[0];
  return { ok: true, id: String(v[8]), at: new Date(v[1]).getTime(), sum: { pct: v[2], keys: v[6] }, data: JSON.parse(v[9]) };
}
function load(w) { var s = sheet(); return read(s, rowOf(s, w)) }

// George 2026-12-28: before a save is replaced by one that is further back in the story (or by the player's own pick of two games),
// the old row goes to the "Backups" tab. Each wallet keeps its last 3. A failed backup never stops the save.
var KEEP = 3;
function backup(w, old) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet(), b = ss.getSheetByName('Backups');
    if (!b) { b = ss.insertSheet('Backups'); b.appendRow(HEAD.concat('replaced at')); b.setFrozenRows(1) }
    b.appendRow(old.concat(new Date()));
    var rows = b.getRange('A:A').createTextFinder(w).matchEntireCell(true).findAll().map(function (c) { return c.getRow() });
    if (rows.length > KEEP) b.deleteRow(Math.min.apply(null, rows));
  } catch (x) { console.error(x) }
}

// base is the save id this browser last saw. If another device saved since, nothing is overwritten unless force is set.
function save(w, q) {
  if (!q.data || typeof q.data !== 'object' || Array.isArray(q.data)) return { ok: false, err: 'data' };
  var d = JSON.stringify(q.data); if (d.length > MAX_DATA) return { ok: false, err: 'size' };
  var id = String(q.id || ''); if (!/^s[0-9a-z]{8,40}$/.test(id)) return { ok: false, err: 'id' };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var s = sheet(), r = rowOf(s, w), cur = read(s, r);
    if (r && !q.force && cur.id !== String(q.base || '')) { cur.ok = false; cur.err = 'conflict'; return cur }
    var u = q.sum || {}, row = [w, new Date(), num(u.pct), num(u.done), num(u.good), num(u.bad), num(u.keys), u.won ? 'yes' : 'no', id, d];
    if (r && (q.force || cur.sum.pct - num(u.pct) >= 5)) backup(w, s.getRange(r, 1, 1, HEAD.length).getValues()[0]);
    if (r) s.getRange(r, 1, 1, row.length).setValues([row]); else s.appendRow(row);
    SpreadsheetApp.flush();
    return { ok: true, id: id, at: row[1].getTime() };
  } finally { lock.releaseLock() }
}

// ---- Daily visits and graves (George 2027-01-02). MUDD counts toward a mint, so what earned it is written here with this server's clock
// and never read out of a save. A visit can't be claimed for a day that has passed, or twice. What this can't tell is a person from a
// script that turns up every day, so whatever pays from it still has to check who owns the Clayson on chain.
// "Visits": one row per wallet, game and Pacific day. Add a game by adding its name to GAMES.
var GAMES = ['candle', 'flowers', 'clean', 'lake'], LAST_DAY = '2027-08-12';
function tab(name, head) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), s = ss.getSheetByName(name);
  if (!s) { s = ss.insertSheet(name); s.appendRow(head); s.setFrozenRows(1) }
  return s;
}
function visit(w, game) {
  if (GAMES.indexOf(game) < 0) return { ok: false, err: 'game' };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var now = new Date(), day = Utilities.formatDate(now, 'America/Los_Angeles', 'yyyy-MM-dd'), key = [w, day, game].join(' ');
    if (day > LAST_DAY) return { ok: false, err: 'over' };
    var cache = CacheService.getScriptCache(), s = tab('Visits', ['visit', 'wallet', 'day (Pacific)', 'game', 'at']);
    if (!cache.get(key)) { if (!rowOf(s, key)) { s.appendRow([key, w, day, game, now]); SpreadsheetApp.flush() } cache.put(key, '1', 21600) }
    return { ok: true, day: day, game: game };
  } finally { lock.releaseLock() }
}
// "Graves": one row per signed burial, dig-up or opened coffin. The newest row for a Clayson says where it is. Sending the same one again changes nothing.
function grave(w, o) {
  var msg = String(o.msg || ''), sig = String(o.sig || '').toLowerCase(), L = msg.split('\n'), what = (String(L[1]).match(/^Action: (bury|dig up|open coffin)$/) || [])[1];
  var ids = (String(L[3]).match(/^Detail: (#\d{1,4}(?: #\d{1,4})*)$/) || [])[1], t = Date.parse((String(L[4]).match(/^Time: (.+)$/) || [])[1]), now = new Date();
  if (msg.length > 9000 || L.length !== 5 || L[0] !== 'Claysons cabin' || L[2] !== 'Wallet: ' + w || !what || !ids) return { ok: false, err: 'oath' };
  // burials signed before this script knew about them are sent in late; the others are always fresh
  if (!(t < now.getTime() + 864e5 && t > (what === 'bury' ? Date.parse('2027-01-01T08:00:00Z') : now.getTime() - 864e5))) return { ok: false, err: 'oath' };
  if (!/^0x[0-9a-f]{130}$/.test(sig) || signer(msg, sig) !== w) return { ok: false, err: 'oath' };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    // the signed text, not the signature, is what makes a row new: one text can be signed in more than one valid way
    var key = hex(keccak(utf8(msg))), s = tab('Graves', ['record', 'at', 'wallet', 'what', 'claysons', 'signed text', 'signature']);
    if (!rowOf(s, key)) { s.appendRow([key, now, w, what, ids.replace(/#/g, 'no. '), msg, sig]); SpreadsheetApp.flush() }
    return { ok: true, what: what };
  } finally { lock.releaseLock() }
}

function num(n) { n = Math.floor(Number(n)); return n >= 0 && n < 1e6 ? n : 0 }

// ---- Signature check: the message must be the site's own save message for this wallet, signed by this wallet ----
function allowed(w, msg, sig) {
  var L = msg.split('\n');
  if (L[0] !== 'Claysons cabin' || L[1] !== 'Action: save progress' || L[2] !== 'Wallet: ' + w) return false;
  var t = Date.parse((L[L.length - 1].match(/^Time: (.+)$/) || [])[1]), now = Date.now();
  if (!(t > now - MAX_AGE_DAYS * 864e5 && t < now + 864e5)) return false;
  if (!/^0x[0-9a-f]{130}$/i.test(sig) || msg.length > 600) return false;
  var cache = CacheService.getScriptCache(), key = 'ok:' + hex(keccak(utf8(w + msg + sig.toLowerCase())));
  if (cache.get(key)) return true;
  if (signer(msg, sig) !== w) return false;
  cache.put(key, '1', 21600); return true;
}
function utf8(s) { var u = unescape(encodeURIComponent(s)), a = []; for (var i = 0; i < u.length; i++) a.push(u.charCodeAt(i)); return a }
function hex(a) { return a.map(function (b) { return ('0' + b.toString(16)).slice(-2) }).join('') }

// Apps Script's editor can't parse BigInt literals such as 1n, so the numbers are made here.
var B0 = BigInt(0), B1 = BigInt(1), B2 = BigInt(2), B3 = BigInt(3), B4 = BigInt(4), B7 = BigInt(7), B8 = BigInt(8), B32 = BigInt(32), B64 = BigInt(64), B255 = BigInt(255), B256 = BigInt(256), B977 = BigInt(977);
function keccak(bytes) {
  var M = (B1 << B64) - B1, S = [], i, j, x, y, r, t, off, C = [], RATE = 136;
  for (i = 0; i < 25; i++) S.push(B0);
  var p = bytes.slice(); p.push(1); while (p.length % RATE) p.push(0); p[p.length - 1] |= 128;
  function rol(v, n) { n = BigInt(n); return n ? ((v << n) | (v >> (B64 - n))) & M : v }
  for (off = 0; off < p.length; off += RATE) {
    for (i = 0; i < RATE / 8; i++) { t = B0; for (j = 7; j >= 0; j--) t = (t << B8) | BigInt(p[off + i * 8 + j]); S[i] ^= t }
    var R = 1;
    for (r = 0; r < 24; r++) {
      for (x = 0; x < 5; x++) C[x] = S[x] ^ S[x + 5] ^ S[x + 10] ^ S[x + 15] ^ S[x + 20];
      for (x = 0; x < 5; x++) { t = C[(x + 4) % 5] ^ rol(C[(x + 1) % 5], 1); for (y = 0; y < 25; y += 5) S[x + y] ^= t }
      x = 1; y = 0; t = S[1];
      for (i = 0; i < 24; i++) { var Y = (2 * x + 3 * y) % 5; x = y; y = Y; var k = S[x + 5 * y]; S[x + 5 * y] = rol(t, ((i + 1) * (i + 2) / 2) % 64); t = k }
      for (y = 0; y < 25; y += 5) { var a = S.slice(y, y + 5); for (x = 0; x < 5; x++) S[x + y] = a[x] ^ (~a[(x + 1) % 5] & M & a[(x + 2) % 5]) }
      for (j = 0; j < 7; j++) { if (R & 1) S[0] ^= B1 << BigInt((1 << j) - 1); R = (R << 1) ^ ((R >> 7) * 0x171) }
    }
  }
  var o = []; for (i = 0; i < 4; i++) for (j = 0; j < 8; j++) o.push(Number((S[i] >> BigInt(8 * j)) & B255));
  return o;
}

// secp256k1 public key recovery (personal_sign, 65-byte signatures from ordinary wallets)
function signer(msg, sig) {
  var P = (B1 << B256) - (B1 << B32) - B977, N = BigInt('0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141');
  var G = [BigInt('0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798'), BigInt('0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8'), B1];
  function mod(a, m) { a %= m; return a < B0 ? a + m : a }
  function inv(a, m) { var x = B0, y = B1, b = m; a = mod(a, m); while (a) { var q = b / a, t = b - q * a; b = a; a = t; t = x - q * y; x = y; y = t } return mod(x, m) }
  function pow(a, e) { var r = B1; while (e) { if (e & B1) r = r * a % P; a = a * a % P; e >>= B1 } return r }
  function dbl(p) { if (!p[2] || !p[1]) return [B0, B1, B0]; var X = p[0], Y = p[1], a = Y * Y % P, s = B4 * X * a % P, m = B3 * X * X % P, x = mod(m * m - B2 * s, P); return [x, mod(m * (s - x) - B8 * a * a, P), B2 * Y * p[2] % P] }
  function add(p, q) {
    if (!p[2]) return q; if (!q[2]) return p;
    var a = p[2] * p[2] % P, b = q[2] * q[2] % P, u = p[0] * b % P, v = q[0] * a % P, s = p[1] * b % P * q[2] % P, t = q[1] * a % P * p[2] % P;
    if (u === v) return s === t ? dbl(p) : [B0, B1, B0];
    var h = mod(v - u, P), r = mod(t - s, P), hh = h * h % P, hhh = h * hh % P, c = u * hh % P, x = mod(r * r - hhh - B2 * c, P);
    return [x, mod(r * (c - x) - s * hhh, P), h * p[2] % P * q[2] % P];
  }
  function mul(p, k) { var r = [B0, B1, B0]; while (k) { if (k & B1) r = add(r, p); p = dbl(p); k >>= B1 } return r }
  var h = sig.slice(2), r = BigInt('0x' + h.slice(0, 64)), s = BigInt('0x' + h.slice(64, 128)), v = parseInt(h.slice(128), 16);
  if (v >= 27) v -= 27; if (v > 1 || !r || !s || r >= N || s >= N) return '';
  var y2 = (r * r % P * r + B7) % P, y = pow(y2, (P + B1) / B4); if (y * y % P !== y2) return '';
  if (Number(y & B1) !== v) y = P - y;
  var m = utf8(msg), z = BigInt('0x' + hex(keccak(utf8('\x19Ethereum Signed Message:\n' + m.length).concat(m)))), ri = inv(r, N);
  var Q = add(mul(G, mod(-z * ri, N)), mul([r, y, B1], s * ri % N)); if (!Q[2]) return '';
  var zi = inv(Q[2], P), z2 = zi * zi % P, b = (Q[0] * z2 % P).toString(16).padStart(64, '0') + (Q[1] * z2 % P * zi % P).toString(16).padStart(64, '0'), k = [];
  for (var i = 0; i < 128; i += 2) k.push(parseInt(b.slice(i, i + 2), 16));
  return '0x' + hex(keccak(k)).slice(24);
}
