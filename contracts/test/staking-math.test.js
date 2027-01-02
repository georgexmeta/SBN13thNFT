// Checks the Clay, monthly share and Finale Chest maths in tools/staking.js on made-up events.
//   npm i ethers@6 && node contracts/test/staking-math.test.js
const assert = require("assert"), { ethers } = require("ethers");
const S = require("../../tools/staking.js");
const [JAN1, FEB13, MAR13] = S.BOUNDS, END = S.BOUNDS.at(-1), DAY = 86400;
const rarity = { 1: 1, 2: 1, 3: 1, 4: 3, 5: 1 };   // 4 is a Legendary
const A = "0x00000000000000000000000000000000000000aa", B = "0x00000000000000000000000000000000000000bb", G = "0x00000000000000000000000000000000000000cc";
const ev = [
  { time: JAN1, type: "stake", wallet: A, id: 1, lock: 1 },             // A: one Common, Diamond-Hand all season
  { time: JAN1, type: "stake", wallet: B, id: 4, lock: 0 },             // B: Legendary on Campfire, leaves in March
  { time: JAN1, type: "stake", wallet: G, id: 5, lock: 1 },             // G: project wallet, excluded from royalties
  { time: MAR13 + 5 * DAY, type: "unstake", wallet: B, id: 4, lock: 0, broke: false },
];

// Clay: a Diamond Common earns 20 a day for the whole season.
let sim = S.simulate(ev, rarity, END);
const days = (END - JAN1) / DAY;
assert(Math.abs(sim.clay[A] - 20 * days) < 1e-6, "A clay " + sim.clay[A]);
assert(Math.abs(sim.clay[B] - 30 * (MAR13 + 5 * DAY - JAN1) / DAY) < 1e-6, "B clay");
console.log(`ok  Diamond Common earns ${Math.round(sim.clay[A])} Clay over ${days} days`);

// Set bonus: 3 staked in one wallet earn 10% more each.
const three = [1, 2, 3].map(id => ({ time: JAN1, type: "stake", wallet: A, id, lock: 0 }));
assert(Math.abs(S.simulate(three, rarity, JAN1 + DAY).clay[A] - 33) < 1e-6);
console.log("ok  set bonus at 3 staked");

// Royalties: 1 WETH pool each month.
const pools = Object.fromEntries(S.PAYDAYS.map(d => [d, "1"]));
let { owed, chest } = S.payouts(S.simulate(ev, rarity, FEB13), pools, [G], 0);
// Feb 13: A weight 2/day, B 3/day, G excluded: A gets 2/5 and B 3/5 of 0.6.
assert.equal(ethers.formatEther(owed[A]), "0.24"); assert.equal(ethers.formatEther(owed[B]), "0.36");
assert.equal(owed[G], undefined); assert.equal(ethers.formatEther(chest), "0.2");
console.log("ok  Feb 13: 60% split by weight, project wallet left out, 20% to the chest");

// March 13 to April 13: B leaves on Mar 18 and forfeits that month to the chest.
({ owed, chest } = S.payouts(S.simulate(ev, rarity, S.BOUNDS[3]), pools, [G], 2));
const aprDays = (S.BOUNDS[3] - MAR13) / DAY, marA = 0.6 * 2 * aprDays / (2 * aprDays + 3 * 5);    // A's weight over (A + B's forfeited weight)
assert(Math.abs(Number(ethers.formatEther(owed[A])) - (0.24 + 0.6 * 2 / 5 + marA)) < 1e-9);
assert.equal(ethers.formatEther(owed[B]), "0.72");   // Feb and Mar paid, April forfeited
console.log("ok  leaving early forfeits only the month it happened in");

// Finale: everything left in the chest goes to A, the only non-project Diamond staker still in at the end.
sim = S.simulate(ev, rarity, END);
({ owed, chest } = S.payouts(sim, pools, [G], 6));
const total = Object.values(owed).reduce((a, b) => a + b, 0n);
assert(Number(ethers.formatEther(7n * 10n ** 18n - total)) < 1e-9, "all 7 WETH paid out, got " + ethers.formatEther(total));
console.log("ok  Aug 13: the Finale Chest pays out, all", ethers.formatEther(total), "WETH distributed");


// Drown exit: B (Diamond) unties in March to drown it, and keeps 10% of what a broken lock forfeits.
{
  const ev2 = [
    { time: JAN1, type: "stake", wallet: A, id: 1, lock: 1 },
    { time: JAN1, type: "stake", wallet: B, id: 2, lock: 1 },
    { time: MAR13 + 5 * DAY, type: "unstake", wallet: B, id: 2, lock: 1, broke: true, exit: true },
  ];
  const sim2 = S.simulate(ev2, rarity, END), broken = S.simulate(ev2.map(e => ({ ...e, exit: undefined })), rarity, END);
  const bMar = broken.periods[2].forfeit;
  assert(bMar > 0 && !broken.finale[B], "a plain broken lock, or untying to burn, forfeits it all");
  assert(Math.abs(sim2.periods[2].weight[B] - 0.1 * bMar) < 1e-9 && Math.abs(sim2.periods[2].forfeit - 0.9 * bMar) < 1e-9, "10% of the month kept");
  const kept = sim2.finale[B] / sim2.finale[A], want = 0.1 * (MAR13 + 5 * DAY - JAN1) / (END - JAN1);
  assert(Math.abs(kept - want) < 1e-9, "10% of the Finale weight kept");
  console.log("ok  untying to drown keeps 10% of that month's share and Finale weight; 90% is forfeited");
}

// Lake Pool: 20% of each month's pool, paid on Aug 13 to drowned Claysons by time under, capped at Aug 13.
{
  const C = "0x00000000000000000000000000000000000000ce", D = "0x00000000000000000000000000000000000000dd";
  const lake = S.lakeWeights([
    { time: JAN1 + 28 * DAY, type: "drown", wallet: C, id: 7 },
    { time: JAN1 + 28 * DAY, type: "drown", wallet: G, id: 8 },        // project wallet: left out
    { time: MAR13, type: "drown", wallet: D, id: 9 },
    { time: END + 30 * DAY, type: "return", wallet: C, id: 7 },        // late return: days after Aug 13 don't count
  ]);
  assert.equal(lake[C], END - (JAN1 + 28 * DAY)); assert.equal(lake[D], END - MAR13);
  const r = S.payouts(S.simulate(ev, rarity, END), pools, [G], 6, lake);
  assert.equal(ethers.formatEther(r.lakePool), "1.4");
  const share = Number(ethers.formatEther(r.owed[D])) / 1.4, want = (END - MAR13) / ((END - MAR13) + (END - JAN1 - 28 * DAY));
  assert(Math.abs(share - want) < 1e-9 && r.owed[G] === undefined, "lake split by time under");
  const paid = Object.values(r.owed).reduce((a, b) => a + b, 0n);
  assert(Number(ethers.formatEther(7n * 10n ** 18n - paid)) < 1e-9, "all 7 WETH paid with the lake");
  console.log("ok  Aug 13: the Lake Pool pays drowned Claysons by time under, capped at Aug 13");
  const lm = S.lakeMudd([{ time: JAN1, type: "drown", wallet: C, id: 7 }], JAN1 + 10 * DAY);
  assert(Math.abs(lm[C] - 40000) < 1e-6, "4,000 MUDD a day while drowned");
  const mt = S.muddByToken([{ time: JAN1, type: "drown", wallet: C, id: 7 }, { time: JAN1, type: "drown", wallet: C, id: 8 }], JAN1 + 10 * DAY);
  assert(Math.abs(mt[7] - 40000) < 1e-6 && Math.abs(mt[8] - 40000) < 1e-6, "MUDD counted per Clayson, not pooled by wallet");
  console.log("ok  drowned Claysons earn 4,000 MUDD a day each, counted per Clayson");
  const dr = [];
  for (let i = 0; i < 20; i++) dr.push({ time: JAN1 + i * 0.2 * DAY, type: "drown", wallet: C, id: 100 + i });
  dr.push({ time: END - 10 * DAY, type: "drown", wallet: C, id: 200 });
  dr.push({ time: END + 5 * DAY, type: "return", wallet: C, id: 100 });   // taken back late: MUDD still frozen at Aug 13
  const seed = ethers.id("announced block"), r1 = S.returns(dr, seed), r2 = S.returns(dr, seed);
  assert.deepEqual(r1, r2, "same seed, same draw");
  assert.equal(r1.filter(r => r.rare).length, 13); assert(r1.every(r => !r.rare || r.level === "Deep"));
  assert.equal(r1.find(r => r.tokenId === 200).level, "Shallows");
  assert.equal(r1.find(r => r.tokenId === 100).mudd, Math.floor((END - JAN1) / DAY * 4000));
  console.log("ok  returns frozen at Aug 13: levels by MUDD, 13 rare finishes drawn among Deep from the seed");
}
// C1.5s earn by being held; selling one mid-month forfeits that month's share for it.
{
  const Z = "0x0000000000000000000000000000000000000000", X = "0x00000000000000000000000000000000000000e1", Y = "0x00000000000000000000000000000000000000e2";
  const tr = [
    { time: JAN1 - DAY, from: Z, to: X, id: 1 },                 // minted before the season: counts from Jan 1
    { time: MAR13 + 5 * DAY, from: X, to: Y, id: 1 },            // sold mid-March
  ];
  const h = S.held(tr, () => 4, S.BOUNDS[3]);
  assert(Math.abs(h.periods[0].weight[X] - 4 * (FEB13 - JAN1) / DAY) < 1e-9, "Feb weight for the holder");
  assert(!h.periods[2].weight[X] && h.periods[2].forfeit > 0, "seller forfeits the month of the sale");
  assert(Math.abs(h.periods[2].weight[Y] - 4 * (S.BOUNDS[3] - MAR13 - 5 * DAY) / DAY) < 1e-9, "buyer earns from the sale");
  assert(Math.abs(h.total[X] - 4 * (MAR13 + 5 * DAY - JAN1) / DAY) < 1e-9, "Clay is kept for the time held");
  const sim = S.withC15(S.simulate([], rarity, S.BOUNDS[3]), h);
  const { owed } = S.payouts(sim, pools, [], 1);
  assert(Number(ethers.formatEther(owed[X])) > 0.59, "a C1.5 alone takes the whole monthly share");
  console.log("ok  C1.5s earn by being held; selling mid-month forfeits that month");
}
// Bonfire boosts cost Clay, need enough Clay, and raise the weight.
{
  const ev3 = [{ time: JAN1, type: "stake", wallet: A, id: 1, lock: 1 }];
  const early = S.simulate(ev3, rarity, FEB13, { boosts: [{ time: JAN1 + DAY, wallet: A, id: 1, tier: "blaze" }] });
  assert(!early.boosts[0].ok, "can't boost before having 1,300 Clay");
  const t = JAN1 + 70 * DAY, base = S.simulate(ev3, rarity, END);
  const b = S.simulate(ev3, rarity, END, { boosts: [{ time: t, wallet: A, id: 1, tier: "blaze" }] });
  assert(b.boosts[0].ok);
  const extra = 2 * 0.5 * (END - t) / DAY * 10;                // Common Diamond weight 2, +50%, 10 Clay per weight
  assert(Math.abs(b.clay[A] - (base.clay[A] + extra - 1300)) < 1e-6, "boost adds weight and spends 1,300 Clay");
  console.log("ok  Bonfire boosts spend Clay and raise the weight while staked");
  assert(Math.abs(base.rate[A] || 0) < 1e-9 && Math.abs(S.simulate(ev3, rarity, FEB13).rate[A] - 20) < 1e-9, "live rate: 20 Clay a day for a Diamond Common, 0 after Aug 13");
  console.log("ok  the dock's live counter rate matches the staking weight");
}
// Game Clay is capped per wallet per day.
{
  const g = S.gameClay([{ wallet: A, day: 1, kind: "game", amount: 10 }, { wallet: A, day: 1, kind: "grave", amount: 6 }, { wallet: A, day: 2, kind: "grave", amount: 2 }]);
  assert.equal(g[A.toLowerCase()], 13 + 2);
  console.log("ok  game and grave Clay capped at 13 a day per wallet");
  const rows = [{ wallet: A, day: 20000, kind: "candle", amount: 1 }, { wallet: A, day: 20000, kind: "candle", amount: 1 }, { wallet: A, day: 20001, kind: "candle", amount: 1 }];
  assert.equal(S.candleMudd(rows)[A.toLowerCase()], 2); assert.equal(S.gameClay(rows)[A.toLowerCase()], undefined);
  console.log("ok  candle rows never count as Clay (candle MUDD is switched off)");
}
{
  const C = "0x00000000000000000000000000000000000000ce", D2 = "0x00000000000000000000000000000000000000d2";
  // Visits rows, as the save script writes them. A buried Jan 1; B's Clayson 7 belongs to someone else now.
  const V = (wallet, day, game) => ({ wallet, day, game });
  const visits = [V(A, "2027-01-01", "candle"), V(A, "2027-01-01", "candle"), V(A, "2027-01-01", "flowers"), V(A, "2027-01-03", "clean"),
    V(A, "2026-12-31", "clean"), V(A, "2027-01-02", "lake"), V(B, "2027-01-02", "candle"), V(A, "2027-08-13", "candle"),
    V(D2, "2027-01-01", "candle"), V(D2, "2027-01-02", "flowers"), { wallet: D2, "day (Pacific)": "2027-01-03", game: "clean" }];
  const graves = S.graveRows([
    { wallet: A, what: "bury", claysons: "no. 5", at: "2027-01-01T09:00:00Z" },
    // signed as Jan 1 but reached the sheet Jan 3: counts from Jan 3, so earlier visits can't be claimed
    { wallet: D2, what: "bury", claysons: "no. 9", at: "2027-01-03T18:00:00Z", "signed text": "Claysons cabin\nAction: bury\nWallet: d\nDetail: #9\nTime: 2027-01-01T09:00:00Z" },
    { wallet: B, what: "bury", claysons: "no. 6 no. 7", at: "2027-01-01T08:00:00Z" },
  ]);
  assert.equal(graves.length, 4);
  const g = S.graveMudd(graves, visits, END, id => id === 7 ? "0xsold" : id === 9 ? D2 : (id === 5 ? A : B));
  assert.equal(g.byGrave[5], 1300 + 2600 + 2600); assert.equal(g.byGrave[6], 1300); assert.equal(g.byGrave[7], undefined); assert.equal(g.byGrave[9], 2600);
  console.log("ok  grave MUDD counts only Visits rows: 1,300 / 2,600 / 2,600 once a day from burial, while the wallet owns it");
  // Lake game: C drowned 40 on Jan 2 and 41 on Jan 5, took 41 back Jan 8. C played Jan 2, 4, 6, 9 (and twice on Jan 6).
  const dr = [{ time: JAN1 + DAY + 3600, type: "drown", wallet: C, id: 40 }, { time: JAN1 + 4 * DAY, type: "drown", wallet: C, id: 41 }, { time: JAN1 + 7 * DAY, type: "return", wallet: C, id: 41 }];
  const lv = ["2027-01-02", "2027-01-04", "2027-01-06", "2027-01-06", "2027-01-09"].map(d => V(C, d, "lake"));
  const lg = S.lakeGameMudd(dr, lv);
  assert.equal(lg[40], 4 * 3000); assert.equal(lg[41], 1 * 3000);
  const ml = S.mintList(dr, graves, visits.concat(lv), END, id => id === 7 ? "0xsold" : (id === 5 ? A : B));
  const r40 = ml.find(r => r.tokenId === 40);
  assert.equal(r40.total, r40.lake + 12000); assert.equal(r40.reached, false); assert.equal(r40.source, "lake+lakeGame");
  // Depth and rare entries ignore the lake game: the returns list still goes by lake MUDD alone.
  assert.equal(S.returns(dr, ethers.id("x")).find(r => r.tokenId === 40).mudd, r40.lake);
  console.log("ok  lake game pays 3,000 a day per drowned Clayson while under; freeze list per Clayson, not pooled");
  // A Clayson drowned Jan 1 whose drowner plays the lake game every day reaches 1,300,000.
  const every = []; for (let t = JAN1; t < END; t += DAY) every.push(V(C, new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date(t * 1000)), "lake"));
  assert(S.mintList([{ time: JAN1, type: "drown", wallet: C, id: 50 }], [], every)[0].reached);
}
console.log("all staking maths tests passed");
