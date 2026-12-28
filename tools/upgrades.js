// Gift upgrades on Robinhood Chain (contracts/ClaysonUpgrades.sol). Needs ethers 6:  npm i ethers@6
//
//   node tools/upgrades.js commons metadata/claysons-traits-CURRENT.csv
//       Writes site/world/commons.json and prints the six numbers to paste into setCommons (once, after deploying).
//
//   node tools/upgrades.js table
//       Prints the setGifts and setOdds arguments from the gift list on the site (run again whenever a gift is added, before lockTable).
//       Cat parts become booby traps (never mint); chrome masks and the Golden Clay are Common-only.
//
//   node tools/upgrades.js round site/world/boxes-frozen.json [--seed 0x...]
//       Run right after the Dec 24 snapshot is published. Uses the same box rule as the site (read from site/world/page.html),
//       takes the snapshot block's hash as the gift seed, and writes upgrades.json to site/world/ and docs/ (the live site) (seed, root, every wallet's boxes and proof).
//       Publish the site, then call setRound(root, seed) and lockTable() on the contract, and setOpen(true) when trading opens.
//       For the test contracts: round <holders.json> --seed 0x... --out upgrades-test.json
//
//   node tools/upgrades.js pending <contract address> [from block] [--json <dir>] [--images <base URL>] [--swap <ClaysonMaskSwap address>]
//       Lists every C1.5 minted so far as CSV (C1.5 id, Clayson, gift, slot, wallet, box, tx): the art still to render with tools/fit_mask.py.
//       With --swap, masks traded on the mask shelf are applied: the last column is the mask worn now, the one before it the mask it was minted with.
//       With --json, also writes each C1.5 token's metadata (<c15 id>.json) pointing at <base URL><c15 id>.png.
const fs = require("fs"), path = require("path"), vm = require("vm"), crypto = require("crypto");
const { keccak256, solidityPacked, getAddress, concat, JsonRpcProvider, Interface } = require("ethers");

const RPC = "https://rpc.mainnet.chain.robinhood.com";
const PAGE = path.join(__dirname, "..", "site", "world", "page.html");
const OUT = path.join(__dirname, "..", "site", "world");
const LIVE = path.join(__dirname, "..", "docs"); // the live site (GitHub Pages serves docs/ on the live branch)
const writeBoth = (name, text) => { for (const d of [OUT, LIVE]) fs.writeFileSync(path.join(d, name), text); };
const SLOTS = ["mask", "weapon", "hand", "legendary"], BOOBY_TRAP = 255;
// Which slot each gift fills on a Clayson. Cat parts are booby traps for not finishing the game: they never upgrade anything.
function slotOf(id) {
  if (/^cat|^schrodinger/.test(id)) return BOOBY_TRAP;
  if (/^mask-/.test(id) || id === "silverclay") return 0;
  if (/^chrome-/.test(id)) return 1;          // chrome weapons (machete, and any chrome hatchet, cleaver or saw added later)
  if (id === "golden-hook") return 2;
  if (id === "goldclay") return 3;
  throw new Error("gift '" + id + "' has no slot yet: add it to slotOf in tools/upgrades.js");
}
const commonOnly = id => id === "goldclay";   // every mask (gold and platinum) fits any Clayson
function table(S) {
  const g = S.GIFTS13;
  return { tier: g.map(x => x[2]), box: g.map(x => x[4] === "n" ? 1 : x[4] === "s" ? 2 : 0), slot: g.map(x => slotOf(x[0])), commonOnly: g.map(x => commonOnly(x[0])),
    odds: [S.ODDS.n, S.ODDS.s],
    gateTiers: S.GATE.map(G => G[2].reduce((m, t) => m | (1 << t), 0)), gateCatX: S.GATE.map(G => G[3]) };
}

// Pull the box rule, the gift table and the odds out of the site, so this script can never drift from what players see.
function site() {
  const src = fs.readFileSync(PAGE, "utf8");
  const grab = (re, what) => { const m = src.match(re); if (!m) throw new Error("couldn't find " + what + " in page.html"); return m[0]; };
  const code = [
    grab(/var PER_BOX=[^\n]*/, "the box rule"),
    grab(/var allocCache=null[^\n]*/, "allocCache"),
    grab(/function alloc\(H\)\{[\s\S]*?allocSrc=H; allocCache=A; return A \}/, "alloc()"),
    grab(/var GIFTS13=\[[\s\S]*?\n  \];/, "GIFTS13"),
    grab(/var ODDS=[^;]*;/, "ODDS"),
    grab(/var GATE=\[\[[^;]*;/, "GATE (the gift story gates, not the lake gates)"),
    grab(/var TEAM_WALLETS=\[[^\]]*\]/, "TEAM_WALLETS") + ";",
  ].join("\n");
  const ctx = {};
  vm.runInNewContext(code + "\nthis.alloc=alloc; this.GIFTS13=GIFTS13; this.ODDS=ODDS; this.GATE=GATE; this.CREATOR_WALLETS=TEAM_WALLETS;", ctx);
  return ctx;
}

// The gift maths, byte for byte the same as rollGift in the contract and rollGiftFor on the site.
// gate: the player's story gate when they opened the box (0 under 70%, 1 for 70-91%, 2 for 92%+ or Krampus beaten), from GATE on the site.
// team: override whether the opener is one of George's wallets (for a sealed box, the opener rather than the earning wallet decides).
function roll(S, seed, wallet, kind, index, gate, team) {
  const buf = Buffer.concat([Buffer.from(seed.slice(2), "hex"), Buffer.from(wallet.slice(2), "hex"), Buffer.from([kind === "s" ? 1 : 0, (index >> 8) & 255, index & 255])]);
  const h = crypto.createHash("sha256").update(buf).digest();
  const top = S.GATE[S.GATE.length - 1], creator = team != null ? team : (S.CREATOR_WALLETS || []).indexOf(wallet.toLowerCase()) >= 0;
  const G = creator ? [0, 0, top[2].filter(t => t > 0), 1] : S.GATE[gate], allow = G[2], w = S.ODDS[kind].map((p, i) => allow.indexOf(i) >= 0 ? (i === 0 ? p * G[3] : p) : 0), total = w.reduce((a, b) => a + b, 0);
  let r = h.readUInt32BE(0) % total, tier = 4;
  for (let i = 0; i < 4; i++) { if (r < w[i]) { tier = i; break; } r -= w[i]; }
  const pick = h.readUInt32BE(4);
  for (let k = tier; k >= 0; k--) {
    if (allow.indexOf(k) < 0) continue;
    const pool = S.GIFTS13.map((g, id) => [g, id]).filter(([g]) => g[2] === k && (!g[4] || g[4] === kind));
    if (pool.length) return pool[pick % pool.length][1];
  }
  return 0;
}

const leaf = (w, n, s) => keccak256(solidityPacked(["address", "uint8", "uint8"], [w, n, s]));
function tree(leaves) {
  let level = [...leaves].sort();
  const layers = [level];
  while (level.length > 1) {
    const next = [];
    for (let i = 0; i < level.length; i += 2) {
      if (i + 1 === level.length) { next.push(level[i]); continue; }
      const [a, b] = [level[i], level[i + 1]].sort();
      next.push(keccak256(concat([a, b])));
    }
    layers.push(level = next);
  }
  return layers;
}
function proof(layers, lf) {
  let idx = layers[0].indexOf(lf);
  const out = [];
  for (const level of layers.slice(0, -1)) {
    const sib = idx ^ 1;
    if (sib < level.length) out.push(level[sib]);
    idx >>= 1;
  }
  return out;
}

function buildRound(holders, seed) {
  const S = site(), A = S.alloc(holders), wallets = {}, leaves = {};
  for (const w of Object.keys(A)) {
    const [n, s] = A[w];
    if (n > 255 || s > 255) throw new Error(w + " has more than 255 boxes");
    const a = getAddress(w).toLowerCase();
    leaves[a] = leaf(getAddress(w), n, s);
  }
  const layers = tree(Object.values(leaves)), root = layers[layers.length - 1][0];
  for (const a of Object.keys(leaves)) { const [n, s] = A[a] || A[Object.keys(A).find(k => k.toLowerCase() === a)]; wallets[a] = [n, s, proof(layers, leaves[a])]; }
  return { S, root, wallets };
}

async function main() {
  const [cmd, arg, ...rest] = process.argv.slice(2);
  if (cmd === "commons") {
    const rows = fs.readFileSync(arg, "utf8").split(/\r?\n/).filter(Boolean);
    const head = rows.shift().split(","), ti = head.indexOf("attributes[Tier]");
    const ids = rows.map(r => r.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map(c => c.replace(/,$/, "")))
      .filter(c => c[ti] === "Common").map(c => +c[0]).sort((a, b) => a - b);
    writeBoth("commons.json", JSON.stringify(ids) + "\n");
    const words = Array(6).fill(0n);
    ids.forEach(id => { words[id >> 8] |= 1n << BigInt(id & 255); });
    console.log(ids.length + " Commons written to site/world/commons.json");
    console.log("setCommons:\n[" + words.map(String).join(",") + "]");
    return;
  }
  if (cmd === "table") {
    const S = site(), T = table(S);
    S.GIFTS13.forEach((x, i) => console.log(String(i).padStart(2), x[0].padEnd(16), "tier " + x[2], ["either box", "Nightmare only", "Special only"][T.box[i]], T.slot[i] === BOOBY_TRAP ? "booby trap" : SLOTS[T.slot[i]] + (T.commonOnly[i] ? ", Common only" : "")));
    console.log("\nsetGifts:\n  tier       " + JSON.stringify(T.tier) + "\n  box        " + JSON.stringify(T.box) + "\n  slot       " + JSON.stringify(T.slot) + "\n  commonOnly " + JSON.stringify(T.commonOnly));
    console.log("setOdds:\n  kind 0 " + JSON.stringify(T.odds[0]) + "\n  kind 1 " + JSON.stringify(T.odds[1]));
    console.log("setGates:\n  tiers " + JSON.stringify(T.gateTiers) + "\n  catX  " + JSON.stringify(T.gateCatX));
    console.log("setAlwaysMask (true):\n  " + JSON.stringify(S.CREATOR_WALLETS));
    return;
  }
  if (cmd === "round") {
    const frozen = JSON.parse(fs.readFileSync(arg, "utf8"));
    let seed = rest.includes("--seed") ? rest[rest.indexOf("--seed") + 1] : null;
    const outName = rest.includes("--out") ? rest[rest.indexOf("--out") + 1] : "upgrades.json";
    if (!seed) {
      if (!frozen.block) throw new Error("boxes-frozen.json has no block number; pass --seed 0x...");
      const b = await new JsonRpcProvider(RPC).getBlock(frozen.block);
      seed = b.hash;
    }
    const { root, wallets } = buildRound(frozen.holders, seed);
    let n = 0, s = 0; for (const w in wallets) { n += wallets[w][0]; s += wallets[w][1]; }
    writeBoth(outName, JSON.stringify({ block: frozen.block || null, seed, root, wallets }) + "\n");
    console.log(`${Object.keys(wallets).length} wallets, ${n} Nightmare + ${s} Special boxes. Wrote site/world/${outName}`);
    console.log("setRound:\n  root " + root + "\n  seed " + seed);
    return;
  }
  if (cmd === "prizes") {
    // George 2026-12-26 1:50 PM ("Keep them claimable"): a round after the leftover round for the 100% players with guaranteed masks still
    // unclaimed, and nobody else, so nothing but those can be minted outside the gift stand's 130 limit. Written into upgrades.json as
    // `next`; the page switches to it by itself at --from. George calls setRound and setWindow after the leftover round has ended.
    //   node tools/upgrades.js prizes 0xabc…,0xdef… --from 2026-12-27T00:00:00-08:00 --until 2026-12-27T23:59:59-08:00
    const cur = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "site", "world", "upgrades.json"), "utf8"));
    const opt = k => rest[rest.indexOf(k) + 1], from = Date.parse(opt("--from")), until = Date.parse(opt("--until"));
    if (!from || !until || until <= from) throw new Error("need --from and --until");
    const ws = arg.toLowerCase().split(","), leaves = {}, wallets = {};
    for (const w of ws) { const A = cur.wallets[w]; if (!A || !A[4]) throw new Error(w + " has no prizes"); leaves[w] = leaf(getAddress(w), A[5] != null ? A[5] : A[0], A[1]); }
    const layers = tree(Object.values(leaves)), root = layers[layers.length - 1][0];
    for (const w of ws) { const A = cur.wallets[w].slice(); A[2] = proof(layers, leaves[w]); wallets[w] = A; }
    cur.next = { root, round2: Object.assign({}, cur.round2, { from, until }), wallets };
    writeBoth("upgrades.json", JSON.stringify(cur) + "\n");
    console.log("setRound:\n  root " + root + "\n  seed " + cur.seed + "\nsetWindow:\n  " + from / 1000 + ", " + until / 1000);
    return;
  }
  if (cmd === "round2") {
    // George 2026-12-25 ("Let's prepare a FCFS"): leftover round, first come, first served, on the SAME seed so sealed boxes and
    // gifts already rolled don't change. Original box wallets drop to [0,0] (nothing more to claim; sealed-box reveals need no proof).
    // Every other snapshot holder gets one box of --kind (n = Nightmare, s = Special). The page stops offering mints once C1.5s minted plus
    // sealed boxes not yet revealed reach --cap (George: at most 130 C1.5; set it a little under 130 as a safety margin).
    //   node tools/upgrades.js round2 site/world/boxes-frozen.json --kind n --cap 126 --from 2026-12-26T00:30:00-08:00 --until 2026-12-26T23:59:59-08:00
    const frozen = JSON.parse(fs.readFileSync(arg, "utf8")), cur = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "site", "world", "upgrades.json"), "utf8"));
    const opt = k => rest.includes(k) ? rest[rest.indexOf(k) + 1] : null, kind = opt("--kind") || "n", cap = +opt("--cap"), from = Date.parse(opt("--from")), until = Date.parse(opt("--until")), per = +(opt("--per") || 1);
    // George 2026-12-26 12:32 AM ("actually 2 per wallet"): --per N gives each round wallet N boxes. Boxes already minted keep their index, so a wallet that minted one can mint exactly one more.
    if (!cap || !from || !until || until <= from) throw new Error("need --cap, --from and --until");
    const leaves = {}, counts = {};
    if (rest.includes("--all")) {
      // George 2026-12-26 12:40 AM ("lets open it to everyone"): every wallet that held a Clayson at the snapshot (--used: original box
      // wallets included) or holds one now (--now), gets --per boxes of --kind. Box slots are used per (wallet, kind, index), so an
      // original wallet's count starts after the last slot it already used: exactly --per more, and old unclaimed boxes don't come back.
      const used = JSON.parse(fs.readFileSync(opt("--used"), "utf8")), now = opt("--now") ? JSON.parse(fs.readFileSync(opt("--now"), "utf8")) : {};
      const k = kind === "s" ? 1 : 0, all = new Set([...Object.keys(frozen.holders), ...Object.keys(now)].map(w => w.toLowerCase()));
      all.delete("0x0000000000000000000000000000000000000000");
      for (const a of all) {
        if (!((frozen.holders[a] || 0) > 0 || (now[a] || 0) > 0)) continue;
        const u = (used[a] && used[a][k]) || [], orig = !!(cur.round2 && cur.wallets[a] && cur.wallets[a][0] + cur.wallets[a][1] === 0);
        const base = orig && u.length ? Math.max(...u) + 1 : 0, c = k ? [0, base + per] : [base + per, 0];
        counts[a] = c; leaves[a] = leaf(getAddress(a), c[0], c[1]);
      }
      // George 2026-12-26 1:27 AM ("if they have 100% they should 100% get their prize") and 1:31 AM ("Anyone whos at 100% allow them to
      // mint 3 more"): --prize w1,w2 (wallets George accepts as 100%) get --prize-n more Nightmare slots that hold a mask, on top of their round boxes.
      // A slot qualifies if its roll is a mask at some story gate; the page mints it straight onto a Clayson at that gate. Slots skipped on the way
      // hold cat parts at every gate, so minting them directly can never give an extra mask. Locked table: Nightmare 58 cat / 42 mask;
      // gates 1 and 2 multiply cat by 1 (total 100), gate 0 by 3 (total 216).
      const pn = +(opt("--prize-n") || 1);
      for (const a of (opt("--prize") || "").toLowerCase().split(",").filter(Boolean)) {
        if (!counts[a]) throw new Error("not in the round: " + a);
        const normal = counts[a][0], u32 = j => require("crypto").createHash("sha256").update(Buffer.concat([Buffer.from(cur.seed.slice(2), "hex"), Buffer.from(a.slice(2), "hex"), Buffer.from([0, j >> 8, j & 255])])).digest().readUInt32BE(0);
        const slots = []; let j = normal;
        while (slots.length < pn) { const u = u32(j); if (u % 100 >= 58) slots.push([j, 2]); else if (u % 216 >= 174) slots.push([j, 0]); j++; }
        counts[a] = [j, 0, normal, slots]; leaves[a] = leaf(getAddress(a), j, 0);
      }
    } else
    for (const w of Object.keys(frozen.holders)) {
      const a = w.toLowerCase(), cw = cur.wallets[a], orig = cur.round2 ? !!(cw && cw[0] + cw[1] === 0) : !!cw, c = orig ? [0, 0] : (kind === "s" ? [0, per] : [per, 0]);
      if (!orig && !(frozen.holders[w] > 0)) continue;
      counts[a] = c; leaves[a] = leaf(getAddress(a), c[0], c[1]);
    }
    const layers = tree(Object.values(leaves)), root = layers[layers.length - 1][0], wallets = {};
    for (const a of Object.keys(leaves)) wallets[a] = (counts[a].length > 2
      // 100% wallets: [normal, 0, proof, normal, prizes, leafCount]. The first number is the ordinary box count so a page cached from before
      // the 100% list (it builds proofs from the first number) can't offer prize or skipped slots as boxes; its proofs simply fail.
      ? [counts[a][2], 0, proof(layers, leaves[a]), counts[a][2], counts[a][3], counts[a][0]]
      : [counts[a][0], counts[a][1], proof(layers, leaves[a])]);
    const n = Object.values(counts).filter(c => c[0] + c[1]).length;
    writeBoth("upgrades.json", JSON.stringify({ block: cur.block, seed: cur.seed, root, round2: { from, until, cap, kind, per }, wallets }) + "\n");
    console.log(`${n} wallets with ${per} ${kind === "s" ? "Special" : "Nightmare"} box(es) each, ${Object.keys(counts).length - n} original wallets set to 0, cap ${cap}.`);
    console.log("setRound:\n  root " + root + "\n  seed " + cur.seed + "  (unchanged)");
    console.log("setWindow:\n  from " + Math.floor(from / 1000) + "\n  until " + Math.floor(until / 1000));
    return;
  }
  if (cmd === "pending") {
    const S = site(), p = new JsonRpcProvider(RPC);
    const I = new Interface(["event Upgraded(uint256 indexed tokenId, uint8 indexed gift, uint8 slot, address indexed wallet, uint8 kind, uint8 index, uint256 c15Id)"]);
    const jsonDir = rest.includes("--json") ? rest[rest.indexOf("--json") + 1] : null, imgBase = rest.includes("--images") ? rest[rest.indexOf("--images") + 1] : "ipfs://<image CID>/";
    if (jsonDir) fs.mkdirSync(jsonDir, { recursive: true });
    const from = rest[0] && !rest[0].startsWith("--") ? +rest[0] : 0, head = await p.getBlockNumber(), SPAN = 9_900_000;
    console.log("c15,clayson,gift,slot,wallet,box,tx,mintedGiftId,giftId");
    // George 2026-12-26: a refitted picture keeps its old versions in <dir>/old/<id>-v<n>.png; the image URL then carries ?v=<n+1>
    // so OpenSea fetches the new picture instead of its cached copy.
    const refitV = (dir, id) => { if (!dir) return ""; let n = 0; while (fs.existsSync(path.join(dir, "old", id + "-v" + (n + 1) + ".png"))) n++; return n ? "?v=" + (n + 1) : ""; };
    // George 2026-12-27: holders trade masks between their own C1.5s (contracts/ClaysonMaskSwap.sol). Each event holds the masks worn after the swap.
    const worn = {}, swapCA = rest.includes("--swap") ? rest[rest.indexOf("--swap") + 1] : null;
    if (swapCA) {
      const W = new Interface(["event MasksSwapped(uint256 indexed a, uint256 indexed b, uint8 maskOnA, uint8 maskOnB)"]);
      for (let a = from; a <= head; a += SPAN)
        for (const l of await p.getLogs({ address: swapCA, topics: [W.getEvent("MasksSwapped").topicHash], fromBlock: a, toBlock: Math.min(head, a + SPAN - 1) })) {
          const e = W.parseLog(l).args; worn[Number(e.a)] = Number(e.maskOnA); worn[Number(e.b)] = Number(e.maskOnB);
        }
    }
    for (let a = from; a <= head; a += SPAN) {
      const logs = await p.getLogs({ address: arg, topics: [I.getEvent("Upgraded").topicHash], fromBlock: a, toBlock: Math.min(head, a + SPAN - 1) });
      for (const l of logs) {
        const e = I.parseLog(l).args;
        const c15 = Number(e.c15Id), minted = S.GIFTS13[Number(e.gift)], g = c15 in worn ? S.GIFTS13[worn[c15]] : minted, finish = /platinum/.test(g[0]) ? "Platinum" : /gold/.test(g[0]) ? "Gold" : "Other";
        if (jsonDir) fs.writeFileSync(path.join(jsonDir, c15 + ".json"), JSON.stringify({ name: "Claysons C1.5 #" + c15,
          description: "Claysons #" + e.tokenId + " wearing " + g[1].replace(/, a .*$/, "") + (g === minted ? "" : ", traded on the mask shelf") + ", minted from a Christmas 2026 gift box. C1.5: the mask updates.",
          image: imgBase + c15 + ".png" + refitV(jsonDir, c15), external_url: "https://claysons.xyz/", attributes: [{ trait_type: "Clayson", value: "#" + e.tokenId }, { trait_type: "Mask", value: g[1].replace(/, a .*$/, "") }, { trait_type: "Finish", value: finish }, { trait_type: "Box", value: Number(e.kind) ? "Lavender" : "Nightmare" }] }, null, 1) + "\n");
        console.log([c15, e.tokenId, JSON.stringify(g[1]), SLOTS[Number(e.slot)], e.wallet, (Number(e.kind) ? "Special " : "Nightmare ") + (Number(e.index) + 1), l.transactionHash, minted[0], g[0]].join(","));
      }
    }
    return;
  }
  console.log("usage: node tools/upgrades.js table | commons <traits.csv> | round <boxes-frozen.json> [--seed 0x..] | pending <contract> [from block]");
}

module.exports = { site, roll, buildRound, leaf, table };
if (require.main === module) main().catch(e => { console.error(e.message || e); process.exit(1); });
