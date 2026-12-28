// Tests ClaysonUpgrades on an in-process chain, and checks the contract, tools/upgrades.js and claysons.xyz pick the same gift for every box.
//   npm i solc@0.8.24 ethers@6 ganache@7 @openzeppelin/contracts@5.0.2 && node contracts/test/upgrades.test.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const solc = require("solc"), ganache = require("ganache"), { ethers } = require("ethers");
const U = require("../../tools/upgrades.js");

function compile() {
  const OZ = path.dirname(require.resolve("@openzeppelin/contracts/package.json")) + "/";
  const sources = {
    "ClaysonUpgrades.sol": { content: fs.readFileSync(path.join(__dirname, "..", "ClaysonUpgrades.sol"), "utf8") },
    "ClaysonBoxes.sol": { content: fs.readFileSync(path.join(__dirname, "..", "ClaysonBoxes.sol"), "utf8") },
    "Mock.sol": { content: "// SPDX-License-Identifier: MIT\npragma solidity ^0.8.24;\ncontract MockClaysons { mapping(uint256=>address) public ownerOf; function set(uint256 id,address a) external { ownerOf[id]=a; } }\ncontract MockVault { mapping(uint256=>address) public stakerOf; function set(uint256 id,address a) external { stakerOf[id]=a; } }" },
  };
  const input = { language: "Solidity", sources, settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "paris", outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } } } };
  const out = JSON.parse(solc.compile(JSON.stringify(input), { import: p => { const m = p.match(/^@openzeppelin\/contracts(@[\d.]+)?\/(.*)$/); return m ? { contents: fs.readFileSync(OZ + m[2], "utf8") } : { error: "not found" }; } }));
  const errs = (out.errors || []).filter(e => e.severity === "error"); if (errs.length) throw new Error(errs.map(e => e.formattedMessage).join("\n"));
  return { up: out.contracts["ClaysonUpgrades.sol"].ClaysonUpgrades, mock: out.contracts["Mock.sol"].MockClaysons, vault: out.contracts["Mock.sol"].MockVault, boxes: out.contracts["ClaysonBoxes.sol"].ClaysonBoxes };
}

async function expectRevert(p, reason) {
  try { const r = await p; if (r && r.wait) await r.wait(); } catch (e) { const m = [e.reason, e.shortMessage, e.message, e.revert && e.revert.name].join(" "); assert(m.includes(reason), `expected "${reason}", got "${m}"`); return; }
  throw new Error("expected revert: " + reason);
}

(async () => {
  const C = compile();
  const provider = new ethers.BrowserProvider(ganache.provider({ logging: { quiet: true }, wallet: { totalAccounts: 6 }, chain: { hardfork: "merge" } }));
  const [owner, alice, bob, carol, dave] = await Promise.all([0, 1, 2, 3, 4].map(i => provider.getSigner(i)));
  const mock = await (await new ethers.ContractFactory(C.mock.abi, C.mock.evm.bytecode.object, owner).deploy()).waitForDeployment();
  const up = await (await new ethers.ContractFactory(C.up.abi, C.up.evm.bytecode.object, owner).deploy(await mock.getAddress(), "ipfs://c15/", await owner.getAddress(), 1000)).waitForDeployment();

  // Part A: the site's own gift table, odds and story gates, exactly as George would load them, roll the same on chain and in JS.
  const S = U.site(), T = U.table(S);
  const load = async (c, T) => {
    await (await c.setGifts(T.tier, T.box, T.slot, T.commonOnly)).wait();
    await (await c.setOdds(0, T.odds[0])).wait(); await (await c.setOdds(1, T.odds[1])).wait();
    await (await c.setGates(T.gateTiers, T.gateCatX)).wait();
  };
  const site = await (await new ethers.ContractFactory(C.up.abi, C.up.evm.bytecode.object, owner).deploy(await mock.getAddress(), "ipfs://c15/", await owner.getAddress(), 1000)).waitForDeployment();
  await load(site, T);
  const seed = ethers.hexlify(ethers.randomBytes(32));
  let checked = 0;
  for (let w = 0; w < 12; w++) {
    const wallet = ethers.Wallet.createRandom().address.toLowerCase();
    for (const kind of ["n", "s"]) for (let i = 0; i < 6; i++) for (let g = 0; g < 3; g++) {
      assert.equal(Number(await site.rollGift(seed, wallet, kind === "s" ? 1 : 0, i, g)), U.roll(S, seed, wallet, kind, i, g), `roll mismatch ${wallet} ${kind} ${i} gate ${g}`); checked++;
    }
  }
  console.log("ok ", checked, "box rolls match between the contract and the JS, across all 3 story gates");
  // George's wallets: every box holds a mask (Gold in Nightmare, Platinum in Special), at any story gate, on chain and in JS alike.
  await (await site.setAlwaysMask(S.CREATOR_WALLETS, true)).wait();
  for (const cw0 of S.CREATOR_WALLETS) for (const kind of ["n", "s"]) for (let i = 0; i < 8; i++) for (let g = 0; g < 3; g++) {
    const js = U.roll(S, seed, cw0, kind, i, g);
    assert.equal(Number(await site.rollGift(seed, cw0, kind === "s" ? 1 : 0, i, g)), js, "creator roll mismatch");
    assert.notEqual(T.slot[js], 255, "creator box gave cat parts"); assert.equal(S.GIFTS13[js][2], kind === "s" ? 3 : 2);
  }
  console.log("ok  George's two wallets always get a mask: Gold from Nightmare, Platinum from Special, at every gate");
  fs.writeFileSync(path.join(require("os").tmpdir(), "upgrade-rolls.json"), JSON.stringify({ seed, rolls: [...Array(60)].map((_, k) => { const w = ethers.Wallet.createRandom().address.toLowerCase(), kind = k % 2 ? "s" : "n", g = k % 3; return [w, kind, k % 5, g, S.GIFTS13[U.roll(S, seed, w, kind, k % 5, g)][0]]; }) }));
  // Story gates: under 70% only cat parts or gold, never the top tier; at the top gate the top tier shows up.
  const tierCount = (kind, g) => { const c = [0, 0, 0, 0, 0]; for (let i = 0; i < 3000; i++) c[S.GIFTS13[U.roll(S, seed, "0x" + i.toString(16).padStart(40, "0"), kind, 0, g)][2]]++; return c; };
  const g0 = tierCount("n", 0), g2 = tierCount("s", 2);
  assert.equal(g0[3], 0, "gate 0 gave a top-tier gift"); assert(g2[3] > 0, "gate 2 never gave a top-tier gift");
  console.log("ok  gate 0 Nightmare tiers", JSON.stringify(g0), "| gate 2 Special tiers", JSON.stringify(g2));

  // Part B: the minting rules, on a small table that has every kind of gift (cat parts, a Common-only mask, an any-Clayson mask, a Common-only Legendary).
  const R = { tier: [0, 1, 2, 3], box: [0, 0, 0, 2], slot: [255, 0, 0, 3], commonOnly: [false, true, false, true], odds: [[25, 25, 25, 25, 0], [25, 25, 25, 25, 0]], gateTiers: [3, 7, 15], gateCatX: [3, 1, 1] };
  await load(up, R);
  const SR = { GIFTS13: [["cat", "Cat parts", 0], ["mask-c", "Common-only mask", 1], ["mask-a", "Any-Clayson mask", 2], ["goldclay", "Legendary clay", 3, 0, "s"]], ODDS: { n: R.odds[0], s: R.odds[1] }, GATE: [[0, 70, [0, 1], 3], [70, 92, [0, 1, 2], 1], [92, 101, [0, 1, 2, 3], 1]] };
  const commons = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "site", "world", "commons.json"), "utf8"));
  const words = Array(6).fill(0n); commons.forEach(id => { words[id >> 8] |= 1n << BigInt(id & 255); });
  await (await up.setCommons(words)).wait();
  assert.equal(await up.isCommon(commons[0]), true); assert.equal(await up.isCommon(1), false);
  const GATE = 2;

  // 2. Find a seed where alice's boxes hold a booby trap, a Common-only mask, and an any-tier gift.
  const A = { [await alice.getAddress()]: 30, [await bob.getAddress()]: 7 }; // alice: 5 Nightmare + 4 Special, bob: 1 + 1
  const aw = (await alice.getAddress()).toLowerCase();
  let round, gs, sd;
  for (let t = 0; ; t++) {
    sd = ethers.id("seed " + t);
    gs = [...Array(5)].map((_, i) => ["n", i, U.roll(SR, sd, aw, "n", i, GATE)]).concat([...Array(4)].map((_, i) => ["s", i, U.roll(SR, sd, aw, "s", i, GATE)]));
    if (gs.some(g => R.slot[g[2]] === 255) && gs.some(g => R.commonOnly[g[2]] && R.slot[g[2]] === 0) && gs.some(g => !R.commonOnly[g[2]] && R.slot[g[2]] === 0)) break;
  }
  round = U.buildRound(A, sd);
  const [n, s, proof] = round.wallets[aw];
  assert.deepEqual([n, s], [5, 4]);
  await (await up.setRound(round.root, sd)).wait();

  const ua = up.connect(alice), ub = up.connect(bob), uc = up.connect(carol);
  const common = commons[0], common2 = commons[1], notCommon = [...Array(1300)].map((_, i) => i + 1).find(i => !commons.includes(i));
  for (const id of [common, common2, notCommon]) await (await mock.set(id, await alice.getAddress())).wait();
  const K = k => (k === "s" ? 1 : 0);
  const trap = gs.find(g => R.slot[g[2]] === 255), mask = gs.find(g => R.commonOnly[g[2]] && R.slot[g[2]] === 0), any = gs.find(g => !R.commonOnly[g[2]] && R.slot[g[2]] === 0);

  await expectRevert(ua.mintUpgrade.staticCall(common, K(mask[0]), mask[1], GATE, n, s, proof), "upgrades closed");
  await (await up.setOpen(true)).wait();
  await expectRevert(ua.mintUpgrade.staticCall(common, K(mask[0]), mask[1], GATE, n, s, proof), "upgrades closed"); // table not locked yet
  await (await up.lockTable()).wait();
  await expectRevert(up.setOdds.staticCall(0, [1, 1, 1, 1, 1]), "locked");
  const now = (await provider.getBlock("latest")).timestamp;
  await (await up.setWindow(now + 3600, now + 7200)).wait();
  await expectRevert(ua.mintUpgrade.staticCall(common, K(mask[0]), mask[1], GATE, n, s, proof), "outside the mint window");
  await (await up.setWindow(now - 60, now + 86400)).wait();
  await expectRevert(ua.mintUpgrade.staticCall(common, K(mask[0]), mask[1], 3, n, s, proof), "bad story gate");
  await expectRevert(uc.setOpen.staticCall(false), "OwnableUnauthorizedAccount");

  await expectRevert(ua.mintUpgrade.staticCall(common, K(trap[0]), trap[1], GATE, n, s, proof), "cat parts can't upgrade");
  await expectRevert(ua.mintUpgrade.staticCall(notCommon, K(mask[0]), mask[1], GATE, n, s, proof), "Common Claysons only");
  await expectRevert(ua.mintUpgrade.staticCall(common, K(mask[0]), mask[1], GATE, n + 1, s, proof), "not in snapshot");
  await expectRevert(ua.mintUpgrade.staticCall(common, 0, n, GATE, n, s, proof), "no such box");
  await expectRevert(uc.mintUpgrade.staticCall(common, K(mask[0]), mask[1], GATE, n, s, proof), "not in snapshot");
  const bw = (await bob.getAddress()).toLowerCase(), [bn, bs, bp] = round.wallets[bw];
  await expectRevert(ub.mintUpgrade.staticCall(common, 0, 0, GATE, bn, bs, bp), "not your Clayson");

  const rc = await (await ua.mintUpgrade(common, K(mask[0]), mask[1], GATE, n, s, proof)).wait();
    const ev2 = rc.logs.map(l => { try { return up.interface.parseLog(l); } catch (e) { return null; } }).find(e => e && e.name === "Upgraded");
  assert.equal(Number(ev2.args.gift), mask[2]); assert.equal(Number(ev2.args.tokenId), common);
  // The mint creates C1.5 token #1 for alice; her original Clayson stays hers.
  assert.equal(Number(ev2.args.c15Id), 1); assert.equal(await up.ownerOf(1), await alice.getAddress());
  const c = await up.c15(1); assert.equal(Number(c.clayson), common); assert.equal(Number(c.gift), mask[2]);
  assert.equal(await up.tokenURI(1), "ipfs://c15/1.json"); assert.equal(await mock.ownerOf(common), await alice.getAddress());
  const [, roy] = await up.royaltyInfo(1, 10000); assert.equal(Number(roy), 1000);
  console.log("ok  minted the", SR.GIFTS13[mask[2]][1], "onto Common #" + common, "for", rc.gasUsed.toString(), "gas");
  await expectRevert(ua.mintUpgrade.staticCall(common2, K(mask[0]), mask[1], GATE, n, s, proof), "gift already used");
  const secondMask = gs.find(g => g !== mask && R.slot[g[2]] === 0);
  if (secondMask) await expectRevert(ua.mintUpgrade.staticCall(common, K(secondMask[0]), secondMask[1], GATE, n, s, proof), "slot already upgraded");
  const up4 = (await up.upgradesOf(common)).map(Number);
  assert.equal(up4[0], mask[2]); assert.deepEqual(up4.slice(1), [-1, -1, -1]);
  await (await ua.mintUpgrade(notCommon, K(any[0]), any[1], GATE, n, s, proof)).wait();
  console.log("ok  minted the", SR.GIFTS13[any[2]][1], "onto non-Common #" + notCommon);

  // Golden Clay (if it's in the boxes) makes a Common Legendary, after which Common-only masks no longer fit it.
  const gold = R.slot.indexOf(3);
  const sd2 = (() => { for (let t = 0; ; t++) { const x = ethers.id("gold " + t); if (U.roll(SR, x, bw, "s", 0, GATE) === gold && R.slot[U.roll(SR, x, bw, "n", 0, GATE)] === 0 && R.commonOnly[U.roll(SR, x, bw, "n", 0, GATE)]) return x; } })();
  const r2 = U.buildRound(A, sd2), [bn2, bs2, bp2] = r2.wallets[bw];
  await (await up.setRound(r2.root, sd2)).wait();
  await (await mock.set(common2, await bob.getAddress())).wait();
  if (gold >= 0) {
    await (await ub.mintUpgrade(common2, 1, 0, GATE, bn2, bs2, bp2)).wait();
    assert.equal(await up.isCommon(common2), false);
    await expectRevert(ub.mintUpgrade.staticCall(common2, 0, 0, GATE, bn2, bs2, bp2), "Common Claysons only");
  }
  // A Clayson hard-staked in the vault can still be upgraded by whoever staked it, and nobody else.
  const vault = await (await new ethers.ContractFactory(C.vault.abi, C.vault.evm.bytecode.object, owner).deploy()).waitForDeployment();
  const staked = commons[2], va = await vault.getAddress();
  await (await mock.set(staked, va)).wait(); await (await vault.set(staked, await bob.getAddress())).wait();
  await expectRevert(ub.mintUpgrade.staticCall(staked, 0, 0, GATE, bn2, bs2, bp2), "not your Clayson"); // vault not set yet
  await (await up.setVault(va)).wait();
  await expectRevert(ua.mintUpgrade.staticCall(staked, 0, 0, GATE, bn2, bs2, bp2), "not in snapshot");
  assert.equal((await up.holderOf(staked)).toLowerCase(), bw);
  await (await ub.mintUpgrade(staked, 0, 0, GATE, bn2, bs2, bp2)).wait();
  console.log("ok  staker upgraded #" + staked, "while it sat in the vault");
  console.log(gold >= 0 ? "ok  Golden Clay made #" + common2 + " Legendary; Common-only masks no longer fit it" : "--  no Golden Clay in the boxes right now, skipped that check");
  // Sealed boxes: mint a box as an NFT, move it, reveal it later onto a Clayson the holder picks.
  const cw = (await carol.getAddress()).toLowerCase(), dw = await dave.getAddress();
  const A3 = { [await carol.getAddress()]: 13, [dw]: 6 };       // carol: 2 Nightmare + 1 Special
  const sd3 = (() => { for (let t = 0; ; t++) { const x = ethers.id("box " + t); if (R.slot[U.roll(SR, x, cw, "n", 0, GATE)] === 0 && R.slot[U.roll(SR, x, cw, "n", 1, GATE)] === 255) return x; } })();
  const r3 = U.buildRound(A3, sd3), [cn, cs, cp] = r3.wallets[cw];
  await (await up.setRound(r3.root, sd3)).wait();
  await expectRevert(uc.mintBox.staticCall(0, 0, cn, cs, cp), "no boxes contract");
  const bx = await (await new ethers.ContractFactory(C.boxes.abi, C.boxes.evm.bytecode.object, owner).deploy("ipfs://boxes/", await owner.getAddress(), 1000)).waitForDeployment();
  await (await bx.setMinter(await up.getAddress())).wait(); await (await up.setBoxes(await bx.getAddress())).wait();
  await expectRevert(bx.connect(carol).mint.staticCall(cw, cw, 0, 0), "not the minter");
  await (await uc.mintBox(0, 0, cn, cs, cp)).wait();
  await (await uc.mintBox(0, 1, cn, cs, cp)).wait();
  assert.deepEqual((await bx.boxesOf(cw)).map(Number), [1, 2]); assert.equal(await bx.tokenURI(1), "ipfs://boxes/nightmare.json");
  await expectRevert(uc.mintBox.staticCall(0, 0, cn, cs, cp), "gift already used");
  await expectRevert(uc.mintUpgrade.staticCall(commons[3], 0, 0, GATE, cn, cs, cp), "gift already used");
  await expectRevert(up.connect(dave).revealBox.staticCall(1, commons[3], GATE), "reveals closed");
  await (await up.setRevealOpen(true)).wait();
  await (await bx.connect(carol).transferFrom(cw, dw, 1)).wait();             // boxes can be sold before reveal
  await (await mock.set(commons[3], dw)).wait();
  await expectRevert(uc.revealBox.staticCall(1, commons[3], GATE), "not your box");
  await expectRevert(up.connect(dave).revealBox.staticCall(1, commons[0], GATE), "not your Clayson");
  const supply = Number(await up.totalSupply());
  await (await up.connect(dave).revealBox(1, commons[3], GATE)).wait();
  const cid = supply + 1, c3 = await up.c15(cid);
  assert.equal(await up.ownerOf(cid), dw); assert.equal(Number(c3.clayson), commons[3]); assert.equal(Number(c3.gift), U.roll(SR, sd3, cw, "n", 0, GATE, false));
  assert.equal(Number(await bx.balanceOf(dw)), 0);
  await (await uc.revealBox(2, 0, GATE)).wait();                                 // cat parts: the box burns, nothing mints
  assert.equal(Number(await up.totalSupply()), cid); assert.equal(Number(await bx.totalSupply()), 0);
  // A box earned by an ordinary wallet, revealed by one of George's wallets, always holds a mask; the opener decides, not the earner.
  await expectRevert(up.setAlwaysMask.staticCall([dw], true), "locked");
  console.log("ok  sealed boxes: minted, sold, revealed onto the buyer's Clayson as C1.5 #" + cid + "; a cat-parts box burns and mints nothing");
  console.log("\nall contract tests passed");
})().catch(e => { console.error(e); process.exit(1); });
