// Claysons hard staking: Clay points, monthly royalty shares and the Finale Chest, worked out from ClaysonVault's events.
//
//   npm i ethers@6
//   node tools/staking.js sync               reads the vault's events from Robinhood Chain into staking/events.json
//   node tools/staking.js clay [time]        writes staking/clay.json: every wallet's Clay earned so far
//   node tools/staking.js payout 2027-02-13  writes staking/rewards.json (root + proofs) for ClaysonRewards.setRoot
//
// Inputs in staking/config.json:
//   vault        ClaysonVault address
//   fromBlock    block the vault was deployed in
//   exclude      project-owned wallets: they earn Clay but get no royalty share
//   pools        { "2027-02-13": "0.05", ... }  that month's Staker Pool in WETH (half the creator royalties received)
//   exits        extra contracts that count as an honorable exit; the lake (drowning) contract always counts.
//                Burns do not: George, Dec 28, "no to unstaking a burn, yes if its drowned".
//
// Rules (see the "Claysons hard staking flywheel" doc):
//   daily weight = rarity (Common 1, Uncommon 1.25, Rare 1.5, Epic 2, Legendary 3) x lock (Campfire 1, Diamond-Hand 2)
//                  x set bonus on the wallet's whole stake (3+: 1.1, 7+: 1.2, 13+: 1.3)
//   Clay = 10 per point of daily weight, counted to the second
//   each month 60% of the pool is split by weight earned in that month; 20% goes to the Finale Chest and 20% to the Lake Pool
//   the Lake Pool is paid on Aug 13 to drowned Claysons' wallets by seconds spent under, counted up to Aug 13 (see lakeWeights)
//   a Clayson that leaves the vault before Aug 13 forfeits its share of the month it left in, to the Finale Chest
//   the Finale Chest is split on Aug 13 by Diamond-Hand weight of the Claysons still staked at the end
//   drown exit: a Clayson untied and then drowned by the same wallet within 24 hours keeps 10% (DROWN_KEEP) of that
//   month's share and of the Finale Chest weight it earned up to the exit; the other 90% is forfeited as usual.
const fs = require("fs"), path = require("path");
const { ethers } = require("ethers");

const RPC = "https://rpc.mainnet.chain.robinhood.com";
const DIR = path.join(__dirname, "..", "staking");
// Season bounds and payout days, 00:00 Pacific: Jan 1, then the 13th of Feb to Aug 2027.
const BOUNDS = [1798790400, 1802505600, 1804924800, 1807599600, 1810191600, 1812870000, 1815462000, 1818140400];
const PAYDAYS = ["2027-02-13", "2027-03-13", "2027-04-13", "2027-05-13", "2027-06-13", "2027-07-13", "2027-08-13"];
const START = BOUNDS[0], END = BOUNDS.at(-1);
const RARITY = { "Common": 1, "Uncommon": 1.25, "Rare": 1.5, "Epic": 2, "Legendary 1/1": 3 };
const CLAY_PER_WEIGHT_DAY = 10, MONTHLY_SHARE = 0.60, LAKE_SHARE = 0.20;
// Untying to drown (George, Dec 28): a 90% fee on what a normal early exit would forfeit, so the holder keeps 10% of that
// month's share and of the Finale Chest weight earned so far. The 90% goes to the Finale Chest like any forfeit.
const DROWN_KEEP = 0.10;
// Reward order (George, Dec 28): burning first, drowning second, the cemetery last. Drowned Claysons earn MUDD points
// (George, Dec 29), not Clay: 8 MUDD a day while under, plus their Lake Pool share in WETH on Aug 13.
const MUDD_PER_DAY = 8;

const LAKE_ABI = ["event Drowned(address indexed wallet, uint256 indexed tokenId)", "event TakenBack(address indexed wallet, uint256 indexed tokenId)"];
const VAULT_ABI = [
  "event Staked(address indexed wallet, uint256 indexed tokenId, uint8 lock)",
  "event LockUpgraded(address indexed wallet, uint256 indexed tokenId)",
  "event Unstaked(address indexed wallet, uint256 indexed tokenId, uint8 lock, bool brokeLock)",
];

function setBonus(n) { return n >= 13 ? 1.3 : n >= 7 ? 1.2 : n >= 3 ? 1.1 : 1; }

function rarities(csvPath = path.join(__dirname, "..", "metadata", "claysons-traits-CURRENT.csv")) {
  const lines = fs.readFileSync(csvPath, "utf8").trim().split(/\r?\n/);
  const out = {};
  for (const line of lines.slice(1)) {
    const id = Number(line.split(",")[0]);
    const tier = Object.keys(RARITY).find(t => line.includes("," + t + ","));
    if (!tier) throw new Error("no tier for token " + id);
    out[id] = RARITY[tier];
  }
  return out;
}

// Replays the events up to `until` and integrates weight over time.
// events: [{ time, type: "stake"|"upgrade"|"unstake", wallet, id, lock, broke }] sorted by time (then log order).
function simulate(events, rarity, until = END) {
  const live = new Map();            // id -> { wallet, diamond, since, contrib: [per period], finale }
  const count = new Map();           // wallet -> staked count
  const clay = {};                   // wallet -> Clay
  const periods = BOUNDS.slice(1).map(() => ({ weight: {}, forfeit: 0 }));
  const finale = {};                 // wallet -> Diamond weight of Claysons still staked at the end
  const finaleOpen = new Map();      // id -> running Diamond weight for the Finale Chest
  let now = START;

  const advance = to => {
    to = Math.min(to, until, END);
    while (now < to) {
      const p = BOUNDS.findIndex(b => b > now) - 1;
      const step = Math.min(to, BOUNDS[p + 1]) - now;
      for (const [id, s] of live) {
        const w = rarity[id] * (s.diamond ? 2 : 1) * setBonus(count.get(s.wallet)) * step / 86400;
        clay[s.wallet] = (clay[s.wallet] || 0) + w * CLAY_PER_WEIGHT_DAY;
        s.contrib[p] = (s.contrib[p] || 0) + w;
        if (s.diamond) finaleOpen.set(id, (finaleOpen.get(id) || 0) + w);
      }
      now += step;
    }
  };
  const period = t => BOUNDS.findIndex(b => b > t) - 1;
  const settle = (id, s, leftEarly, t, keep = 0) => {
    s.contrib.forEach((w, p) => {
      if (w === undefined) return;
      if (leftEarly && p === period(t)) {                          // forfeited weight, valued per month below
        periods[p].forfeit += w * (1 - keep);
        if (keep) periods[p].weight[s.wallet] = (periods[p].weight[s.wallet] || 0) + w * keep;
      } else periods[p].weight[s.wallet] = (periods[p].weight[s.wallet] || 0) + w;
    });
    if (leftEarly) finaleOpen.delete(id);
  };
  const exited = {};                 // wallet -> Finale weight kept by drown exits

  for (const e of events) {
    if (e.time >= until) break;
    advance(Math.max(e.time, START));
    if (e.type === "stake") {
      live.set(e.id, { wallet: e.wallet, diamond: e.lock === 1, since: e.time, contrib: [] });
      count.set(e.wallet, (count.get(e.wallet) || 0) + 1);
    } else if (e.type === "upgrade") {
      live.get(e.id).diamond = true;
    } else if (e.type === "unstake") {
      const s = live.get(e.id);
      live.delete(e.id);
      count.set(s.wallet, count.get(s.wallet) - 1);
      if (e.exit && e.time < END) {    // untied to drown: keeps DROWN_KEEP of what a normal early exit forfeits
        if (finaleOpen.has(e.id)) exited[s.wallet] = (exited[s.wallet] || 0) + finaleOpen.get(e.id) * DROWN_KEEP;
        settle(e.id, s, true, e.time, DROWN_KEEP);
      } else settle(e.id, s, e.time < END, e.time);
    }
  }
  advance(until);
  if (until >= END) for (const w in exited) finale[w] = (finale[w] || 0) + exited[w];
  for (const [id, s] of live) {
    settle(id, s, false, now);
    if (until >= END && finaleOpen.has(id)) finale[s.wallet] = (finale[s.wallet] || 0) + finaleOpen.get(id);
  }
  return { clay, periods, finale, now };
}

// WETH owed per wallet through payday `upto` (index into PAYDAYS), cumulative, in wei.
// Lake weights: drowns = [{ time, type: "drown" | "return", wallet, id }] from ClaysonLake's Drowned and TakenBack events.
// Each drowned Clayson earns its drowning wallet one unit per second under, stopping at its return or at END.
function lakeWeights(drowns, until = END) {
  const under = new Map(), w = {};
  const stop = (id, t) => { const d = under.get(id); if (!d) return; const s = Math.min(t, until, END) - d.time; if (s > 0) w[d.wallet] = (w[d.wallet] || 0) + s; under.delete(id); };
  for (const e of [...drowns].sort((a, b) => a.time - b.time)) {
    if (e.type === "drown") under.set(e.id, { wallet: e.wallet.toLowerCase(), time: e.time });
    else stop(e.id, e.time);
  }
  for (const id of [...under.keys()]) stop(id, Infinity);
  return w;
}

// MUDD per drowned Clayson (tokenId -> MUDD): this is what sets its return tier and raffle entries.
// A Clayson taken back and drowned again starts over, matching drownedAt in ClaysonLake.
function muddByToken(drowns, until = END) {
  const under = new Map(), out = {};
  for (const e of [...drowns].sort((a, b) => a.time - b.time)) {
    if (e.type === "drown") { under.set(e.id, e.time); out[e.id] = 0; }
    else if (under.has(e.id)) { out[e.id] = Math.max(0, Math.min(e.time, until, END) - under.get(e.id)) / 86400 * MUDD_PER_DAY; under.delete(e.id); }
  }
  for (const [id, t] of under) out[id] = Math.max(0, Math.min(until, END) - t) / 86400 * MUDD_PER_DAY;
  return out;
}

// Return list, frozen at END (Aug 13, 00:00 Pacific): token, MUDD, level, and the 13 rare finishes drawn among Deep
// Claysons with one entry per 130 MUDD, from `seed` (a block hash announced in advance). Same seed, same result.
const LEVELS = [[1300, "Deep"], [500, "Middle"], [0, "Shallows"]], RARE = 13, MUDD_PER_ENTRY = 130;
function returns(drowns, seed) {
  const mudd = muddByToken(drowns, END);
  const list = Object.entries(mudd).map(([id, m]) => ({ tokenId: Number(id), mudd: Math.floor(m), level: LEVELS.find(([t]) => m >= t)[1], rare: null }));
  const pool = list.filter(r => r.level === "Deep").map(r => ({ r, n: Math.floor(r.mudd / MUDD_PER_ENTRY) })).filter(x => x.n > 0);
  let h = seed;
  for (let k = 1; k <= RARE && pool.length; k++) {
    h = ethers.keccak256(ethers.concat([h, ethers.toBeHex(k, 32)]));
    const total = pool.reduce((a, x) => a + x.n, 0);
    let pick = Number(BigInt(h) % BigInt(total));
    const i = pool.findIndex(x => (pick -= x.n) < 0);
    pool[i].r.rare = k;                // rare finish #k
    pool.splice(i, 1);                 // one rare finish per Clayson
  }
  return list.sort((a, b) => a.tokenId - b.tokenId);
}

// MUDD for drowned Claysons by wallet, for display: MUDD_PER_DAY for each day under, up to `until` (and never past END).
function lakeMudd(drowns, until) {
  const w = lakeWeights(drowns, until), out = {};
  for (const a in w) out[a] = w[a] / 86400 * MUDD_PER_DAY;
  return out;
}

function payouts(sim, pools, exclude, upto, lake = {}) {
  const ex = new Set(exclude.map(a => a.toLowerCase()));
  const owed = {}, add = (w, v) => { owed[w] = (owed[w] || 0n) + v; };
  let chest = 0n, lakePool = 0n;
  for (let p = 0; p <= upto; p++) {
    const pool = ethers.parseEther(String(pools[PAYDAYS[p]] || "0"));
    const monthly = pool * BigInt(MONTHLY_SHARE * 100) / 100n, toLake = pool * BigInt(LAKE_SHARE * 100) / 100n;
    lakePool += toLake;
    chest += pool - monthly - toLake;
    const per = sim.periods[p];
    const eligible = Object.entries(per.weight).filter(([w]) => !ex.has(w.toLowerCase()));
    const total = eligible.reduce((a, [, v]) => a + v, 0) + per.forfeit;
    if (total === 0) { chest += monthly; continue; }
    const scale = 10n ** 12n;
    let paid = 0n;
    for (const [w, v] of eligible) { const amt = monthly * BigInt(Math.floor(v / total * 1e12)) / scale; add(w, amt); paid += amt; }
    chest += monthly - paid;      // forfeits and rounding dust
  }
  if (upto === PAYDAYS.length - 1) {
    const drowned = Object.entries(lake).filter(([w]) => !ex.has(w.toLowerCase()));
    const lakeTotal = drowned.reduce((a, [, v]) => a + v, 0);
    if (lakeTotal === 0) chest += lakePool;         // nobody drowned: the lake joins the Finale Chest
    else for (const [w, v] of drowned) add(w.toLowerCase(), lakePool * BigInt(Math.floor(v / lakeTotal * 1e12)) / 10n ** 12n);
    const eligible = Object.entries(sim.finale).filter(([w]) => !ex.has(w.toLowerCase()));
    const total = eligible.reduce((a, [, v]) => a + v, 0);
    for (const [w, v] of eligible) add(w, chest * BigInt(Math.floor(v / total * 1e12)) / 10n ** 12n);
  }
  return { owed, chest, lakePool };
}

// OpenZeppelin-style Merkle tree over (wallet, cumulative) leaves, matching ClaysonRewards.leaf.
function rewardTree(cumulative) {
  const coder = ethers.AbiCoder.defaultAbiCoder();
  const leafOf = (w, v) => ethers.keccak256(ethers.keccak256(coder.encode(["address", "uint256"], [w, v])));
  const entries = Object.entries(cumulative).map(([w, v]) => [ethers.getAddress(w), BigInt(v)]);
  let level = entries.map(([w, v]) => leafOf(w, v)).sort();
  const layers = [level];
  while (level.length > 1) {
    const next = [];
    for (let i = 0; i < level.length; i += 2) {
      if (i + 1 === level.length) { next.push(level[i]); continue; }
      const [a, b] = [level[i], level[i + 1]].sort();
      next.push(ethers.keccak256(ethers.concat([a, b])));
    }
    layers.push(level = next);
  }
  const root = layers.at(-1)[0] || ethers.ZeroHash;
  const proof = w => {
    const e = entries.find(([a]) => a === ethers.getAddress(w)); if (!e) return null;
    let idx = layers[0].indexOf(leafOf(...e)); const out = [];
    for (const lv of layers.slice(0, -1)) { if ((idx ^ 1) < lv.length) out.push(lv[idx ^ 1]); idx >>= 1; }
    return out;
  };
  return { root, proof, entries };
}

async function sync(cfg) {
  const provider = new ethers.JsonRpcProvider(RPC);
  const vault = new ethers.Contract(cfg.vault, VAULT_ABI, provider);
  const head = await provider.getBlockNumber(), out = [], times = {};
  for (let from = cfg.fromBlock; from <= head; from += 50000) {
    const to = Math.min(head, from + 49999);
    const logs = await vault.queryFilter("*", from, to);
    for (const l of logs) {
      if (!times[l.blockNumber]) times[l.blockNumber] = (await provider.getBlock(l.blockNumber)).timestamp;
      const a = l.args, base = { time: times[l.blockNumber], block: l.blockNumber, log: l.index, wallet: a.wallet.toLowerCase(), id: Number(a.tokenId) };
      if (l.eventName === "Staked") out.push({ ...base, type: "stake", lock: Number(a.lock) });
      if (l.eventName === "LockUpgraded") out.push({ ...base, type: "upgrade" });
      if (l.eventName === "Unstaked") out.push({ ...base, type: "unstake", lock: Number(a.lock), broke: a.brokeLock });
    }
  }
  out.sort((x, y) => x.block - y.block || x.log - y.log);
  // Honorable exits: after an unstake, the same wallet drowns the Clayson (sends it to the lake) within 24 hours.
  // Untying to burn (sacrifice) is a normal early exit and forfeits as usual.
  const NFT = "0xebeea5e9b5483d53df59da10dd753ee5a33baa19", TR = ethers.id("Transfer(address,address,uint256)");
  const exits = new Set([...(cfg.lake ? [cfg.lake] : []), ...(cfg.exits || [])].map(a => a.toLowerCase()));
  if (!exits.size) return out;
  for (const e of out.filter(x => x.type === "unstake")) {
    const fromBlock = e.block, toBlock = head;
    const logs = await provider.getLogs({ address: NFT, topics: [TR, ethers.zeroPadValue(e.wallet, 32), null, ethers.toBeHex(e.id, 32)], fromBlock, toBlock });
    for (const l of logs) {
      const to = ("0x" + l.topics[2].slice(26)).toLowerCase(), t = times[l.blockNumber] || (times[l.blockNumber] = (await provider.getBlock(l.blockNumber)).timestamp);
      if (exits.has(to) && t - e.time <= 86400) { e.exit = true; break; }
    }
  }
  return out;
}

module.exports = { simulate, payouts, lakeWeights, lakeMudd, muddByToken, returns, rewardTree, rarities, setBonus, BOUNDS, PAYDAYS };

if (require.main === module) (async () => {
  const [cmd, arg] = process.argv.slice(2);
  const cfg = JSON.parse(fs.readFileSync(path.join(DIR, "config.json"), "utf8"));
  const eventsFile = path.join(DIR, "events.json");
  if (cmd === "sync") {
    const ev = await sync(cfg);
    fs.writeFileSync(eventsFile, JSON.stringify(ev, null, 1));
    if (cfg.lake) {
      const provider = new ethers.JsonRpcProvider(RPC), lake = new ethers.Contract(cfg.lake, LAKE_ABI, provider);
      const head = await provider.getBlockNumber(), out = [], times = {};
      for (let from = cfg.lakeFromBlock || cfg.fromBlock; from <= head; from += 50000) {
        for (const l of await lake.queryFilter("*", from, Math.min(head, from + 49999))) {
          if (l.eventName !== "Drowned" && l.eventName !== "TakenBack") continue;
          const t = times[l.blockNumber] || (times[l.blockNumber] = (await provider.getBlock(l.blockNumber)).timestamp);
          out.push({ time: t, type: l.eventName === "Drowned" ? "drown" : "return", wallet: l.args.wallet.toLowerCase(), id: Number(l.args.tokenId) });
        }
      }
      fs.writeFileSync(path.join(DIR, "lake.json"), JSON.stringify(out, null, 1));
      console.log(out.length, "lake events saved");
    }
    return console.log(ev.length, "vault events saved");
  }
  const events = JSON.parse(fs.readFileSync(eventsFile, "utf8")), rarity = rarities();
  if (cmd === "clay") {
    const t = arg ? Number(arg) : Math.floor(Date.now() / 1000), sim = simulate(events, rarity, t);
    const lakeFile = path.join(DIR, "lake.json"), floor = o => Object.fromEntries(Object.entries(o).map(([w, c]) => [w, Math.floor(c)]));
    const clay = floor(sim.clay), mudd = fs.existsSync(lakeFile) ? floor(lakeMudd(JSON.parse(fs.readFileSync(lakeFile, "utf8")), t)) : {};
    const muddTokens = fs.existsSync(lakeFile) ? floor(muddByToken(JSON.parse(fs.readFileSync(lakeFile, "utf8")), t)) : {};
    fs.writeFileSync(path.join(DIR, "clay.json"), JSON.stringify({ asOf: sim.now, clay, mudd, muddTokens }, null, 1));
    return console.log(Object.keys(clay).length, "wallets earning Clay");
  }
  if (cmd === "returns") {
    if (!/^0x[0-9a-fA-F]{64}$/.test(arg || "")) throw new Error("usage: returns <announced block hash>");
    const list = returns(JSON.parse(fs.readFileSync(path.join(DIR, "lake.json"), "utf8")), arg);
    fs.writeFileSync(path.join(DIR, "returns.json"), JSON.stringify({ frozenAt: END, seed: arg, list }, null, 1));
    return console.log(list.length, "drowned Claysons,", list.filter(r => r.rare).length, "rare finishes");
  }
  if (cmd === "payout") {
    const upto = PAYDAYS.indexOf(arg); if (upto < 0) throw new Error("payday must be one of " + PAYDAYS.join(", "));
    const sim = simulate(events, rarity, BOUNDS[upto + 1]);
    const lakeFile = path.join(DIR, "lake.json");
    const lake = fs.existsSync(lakeFile) ? lakeWeights(JSON.parse(fs.readFileSync(lakeFile, "utf8"))) : {};
    const { owed, chest, lakePool } = payouts(sim, cfg.pools, cfg.exclude || [], upto, lake);
    const t = rewardTree(owed);
    const prevFile = path.join(DIR, "rewards.json");
    const prevTotal = fs.existsSync(prevFile) ? BigInt(JSON.parse(fs.readFileSync(prevFile, "utf8")).total) : 0n;
    const total = Object.values(owed).reduce((a, b) => a + b, 0n);
    const claims = Object.fromEntries(t.entries.map(([w, v]) => [w.toLowerCase(), { cumulative: v.toString(), proof: t.proof(w) }]));
    fs.writeFileSync(prevFile, JSON.stringify({ payday: arg, root: t.root, total: total.toString(), chest: chest.toString(), claims }, null, 1));
    console.log(`payday ${arg}: ${t.entries.length} wallets, root ${t.root}`);
    console.log(`send ${ethers.formatEther(total - prevTotal)} WETH with setRoot (total ${ethers.formatEther(total)}); Finale Chest so far ${ethers.formatEther(chest)}, Lake Pool so far ${ethers.formatEther(lakePool)}`);
  }
})().catch(e => { console.error(e); process.exit(1); });
