// Tests ClaysonUpgrades on an in-process chain, and checks the contract, tools/upgrades.js and claysons.xyz pick the same gift for every box.
//   npm i solc@0.8.24 ethers@6 ganache@7 @openzeppelin/contracts@5.0.2 && node contracts/test/upgrades.test.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const solc = require("solc"), ganache = require("ganache"), { ethers } = require("ethers");
const U = require("../../tools/upgrades.js");

function compile() {
  const OZ = path.dirname(require.resolve("@openzeppelin/contracts/package.json")) + "/";
  const sources = {
    "ClaysonUpgrades.sol": { content: fs.readFileSync(path.join(__dirname, "..", "ClaysonUpgrades.sol"), "utf8") },
    "Mock.sol": { content: "// SPDX-License-Identifier: MIT\npragma solidity ^0.8.24;\ncontract MockClaysons { mapping(uint256=>address) public ownerOf; function set(uint256 id,address a) external { ownerOf[id]=a; } }\ncontract MockVault { mapping(uint256=>address) public stakerOf; function set(uint256 id,address a) external { stakerOf[id]=a; } }" },
  };
  const input = { language: "Solidity", sources, settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "paris", outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } } } };
  const out = JSON.parse(solc.compile(JSON.stringify(input), { import: p => { const m = p.match(/^@openzeppelin\/contracts(@[\d.]+)?\/(.*)$/); return m ? { contents: fs.readFileSync(OZ + m[2], "utf8") } : { error: "not found" }; } }));
  const errs = (out.errors || []).filter(e => e.severity === "error"); if (errs.length) throw new Error(errs.map(e => e.formattedMessage).join("\n"));
  return { up: out.contracts["ClaysonUpgrades.sol"].ClaysonUpgrades, mock: out.contracts["Mock.sol"].MockClaysons, vault: out.contracts["Mock.sol"].MockVault };
}

async function expectRevert(p, reason) {
  try { const r = await p; if (r && r.wait) await r.wait(); } catch (e) { const m = [e.reason, e.shortMessage, e.message, e.revert && e.revert.name].join(" "); assert(m.includes(reason), `expected "${reason}", got "${m}"`); return; }
  throw new Error("expected revert: " + reason);
}

(async () => {
  const C = compile();
  const provider = new ethers.BrowserProvider(ganache.provider({ logging: { quiet: true }, wallet: { totalAccounts: 6 }, chain: { hardfork: "merge" } }));
  const [owner, alice, bob, carol] = await Promise.all([0, 1, 2, 3].map(i => provider.getSigner(i)));
  const mock = await (await new ethers.ContractFactory(C.mock.abi, C.mock.evm.bytecode.object, owner).deploy()).waitForDeployment();
  const up = await (await new ethers.ContractFactory(C.up.abi, C.up.evm.bytecode.object, owner).deploy(await mock.getAddress())).waitForDeployment();

  // Table and Commons from the site, exactly as George would load them.
  const S = U.site(), T = U.table(S);
  await (await up.setGifts(T.tier, T.box, T.slot, T.commonOnly)).wait();
  await (await up.setOdds(0, T.odds[0])).wait(); await (await up.setOdds(1, T.odds[1])).wait();
  const commons = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "site", "world", "commons.json"), "utf8"));
  const words = Array(6).fill(0n); commons.forEach(id => { words[id >> 8] |= 1n << BigInt(id & 255); });
  await (await up.setCommons(words)).wait();
  assert.equal(await up.isCommon(commons[0]), true); assert.equal(await up.isCommon(1), false);
  console.log("ok  gift table, odds and", commons.length, "Commons loaded");

  // 1. The contract and the JS roll agree on every box.
  const seed = ethers.hexlify(ethers.randomBytes(32));
  let checked = 0;
  for (let w = 0; w < 25; w++) {
    const wallet = ethers.Wallet.createRandom().address.toLowerCase();
    for (const kind of ["n", "s"]) for (let i = 0; i < 8; i++) {
      assert.equal(Number(await up.rollGift(seed, wallet, kind === "s" ? 1 : 0, i)), U.roll(S, seed, wallet, kind, i), `roll mismatch ${wallet} ${kind} ${i}`); checked++;
    }
  }
  console.log("ok ", checked, "box rolls match between the contract and the JS");
  fs.writeFileSync(path.join(require("os").tmpdir(), "upgrade-rolls.json"), JSON.stringify({ seed, rolls: [...Array(40)].map((_, k) => { const w = ethers.Wallet.createRandom().address.toLowerCase(), kind = k % 2 ? "s" : "n"; return [w, kind, k % 5, S.GIFTS13[U.roll(S, seed, w, kind, k % 5)][0]]; }) }));

  // Odds sanity: a Nightmare Box gives cat parts about 58% of the time.
  let cats = 0; for (let i = 0; i < 4000; i++) if (T.slot[U.roll(S, seed, "0x" + i.toString(16).padStart(40, "0"), "n", 0)] === 255) cats++;
  assert(cats > 2100 && cats < 2550, "cat odds off: " + cats);

  // 2. Find a seed where alice's boxes hold a booby trap, a Common-only mask, and an any-tier gift.
  const A = { [await alice.getAddress()]: 30, [await bob.getAddress()]: 7 }; // alice: 5 Nightmare + 4 Special, bob: 1 + 1
  const aw = (await alice.getAddress()).toLowerCase();
  let round, gs, sd;
  for (let t = 0; ; t++) {
    sd = ethers.id("seed " + t);
    gs = [...Array(5)].map((_, i) => ["n", i, U.roll(S, sd, aw, "n", i)]).concat([...Array(4)].map((_, i) => ["s", i, U.roll(S, sd, aw, "s", i)]));
    if (gs.some(g => T.slot[g[2]] === 255) && gs.some(g => T.commonOnly[g[2]] && T.slot[g[2]] === 0) && gs.some(g => !T.commonOnly[g[2]] && T.slot[g[2]] !== 255)) break;
  }
  round = U.buildRound(A, sd);
  const [n, s, proof] = round.wallets[aw];
  assert.deepEqual([n, s], [5, 4]);
  await (await up.setRound(round.root, sd)).wait();

  const ua = up.connect(alice), ub = up.connect(bob), uc = up.connect(carol);
  const common = commons[0], common2 = commons[1], notCommon = [...Array(1300)].map((_, i) => i + 1).find(i => !commons.includes(i));
  for (const id of [common, common2, notCommon]) await (await mock.set(id, await alice.getAddress())).wait();
  const K = k => (k === "s" ? 1 : 0);
  const trap = gs.find(g => T.slot[g[2]] === 255), mask = gs.find(g => T.commonOnly[g[2]] && T.slot[g[2]] === 0), any = gs.find(g => !T.commonOnly[g[2]] && T.slot[g[2]] !== 255);

  await expectRevert(ua.mintUpgrade.staticCall(common, K(mask[0]), mask[1], n, s, proof), "upgrades closed");
  await (await up.setOpen(true)).wait();
  await expectRevert(ua.mintUpgrade.staticCall(common, K(mask[0]), mask[1], n, s, proof), "upgrades closed"); // table not locked yet
  await (await up.lockTable()).wait();
  await expectRevert(up.setOdds.staticCall(0, [1, 1, 1, 1, 1]), "locked");
  await expectRevert(uc.setOpen.staticCall(false), "OwnableUnauthorizedAccount");

  await expectRevert(ua.mintUpgrade.staticCall(common, K(trap[0]), trap[1], n, s, proof), "cat parts can't upgrade");
  await expectRevert(ua.mintUpgrade.staticCall(notCommon, K(mask[0]), mask[1], n, s, proof), "Common Claysons only");
  await expectRevert(ua.mintUpgrade.staticCall(common, K(mask[0]), mask[1], n + 1, s, proof), "not in snapshot");
  await expectRevert(ua.mintUpgrade.staticCall(common, 0, n, n, s, proof), "no such box");
  await expectRevert(uc.mintUpgrade.staticCall(common, K(mask[0]), mask[1], n, s, proof), "not in snapshot");
  const bw = (await bob.getAddress()).toLowerCase(), [bn, bs, bp] = round.wallets[bw];
  await expectRevert(ub.mintUpgrade.staticCall(common, 0, 0, bn, bs, bp), "not your Clayson");

  const rc = await (await ua.mintUpgrade(common, K(mask[0]), mask[1], n, s, proof)).wait();
  const ev = up.interface.parseLog(rc.logs[0]);
  assert.equal(Number(ev.args.gift), mask[2]); assert.equal(Number(ev.args.tokenId), common);
  console.log("ok  minted", S.GIFTS13[mask[2]][1], "onto Common #" + common, "for", rc.gasUsed.toString(), "gas");
  await expectRevert(ua.mintUpgrade.staticCall(common2, K(mask[0]), mask[1], n, s, proof), "gift already used");
  const secondMask = gs.find(g => g !== mask && T.slot[g[2]] === 0);
  if (secondMask) await expectRevert(ua.mintUpgrade.staticCall(common, K(secondMask[0]), secondMask[1], n, s, proof), "slot already upgraded");
  const up4 = (await up.upgradesOf(common)).map(Number);
  assert.equal(up4[0], mask[2]); assert.deepEqual(up4.slice(1), [-1, -1, -1]);
  await (await ua.mintUpgrade(notCommon, K(any[0]), any[1], n, s, proof)).wait();
  console.log("ok  minted", S.GIFTS13[any[2]][1], "onto non-Common #" + notCommon);

  // Golden Clay (if it's in the boxes) makes a Common Legendary, after which Common-only masks no longer fit it.
  const gold = T.slot.indexOf(3);
  const sd2 = (() => { for (let t = 0; ; t++) { const x = ethers.id("gold " + t); if ((gold < 0 || U.roll(S, x, bw, "s", 0) === gold) && T.slot[U.roll(S, x, bw, "n", 0)] === 0 && T.commonOnly[U.roll(S, x, bw, "n", 0)]) return x; } })();
  const r2 = U.buildRound(A, sd2), [bn2, bs2, bp2] = r2.wallets[bw];
  await (await up.setRound(r2.root, sd2)).wait();
  await (await mock.set(common2, await bob.getAddress())).wait();
  if (gold >= 0) {
    await (await ub.mintUpgrade(common2, 1, 0, bn2, bs2, bp2)).wait();
    assert.equal(await up.isCommon(common2), false);
    await expectRevert(ub.mintUpgrade.staticCall(common2, 0, 0, bn2, bs2, bp2), "Common Claysons only");
  }
  // A Clayson hard-staked in the vault can still be upgraded by whoever staked it, and nobody else.
  const vault = await (await new ethers.ContractFactory(C.vault.abi, C.vault.evm.bytecode.object, owner).deploy()).waitForDeployment();
  const staked = commons[2], va = await vault.getAddress();
  await (await mock.set(staked, va)).wait(); await (await vault.set(staked, await bob.getAddress())).wait();
  await expectRevert(ub.mintUpgrade.staticCall(staked, 0, 0, bn2, bs2, bp2), "not your Clayson"); // vault not set yet
  await (await up.setVault(va)).wait();
  await expectRevert(ua.mintUpgrade.staticCall(staked, 0, 0, bn2, bs2, bp2), "not in snapshot");
  assert.equal((await up.holderOf(staked)).toLowerCase(), bw);
  await (await ub.mintUpgrade(staked, 0, 0, bn2, bs2, bp2)).wait();
  console.log("ok  staker upgraded #" + staked, "while it sat in the vault");
  console.log(gold >= 0 ? "ok  Golden Clay made #" + common2 + " Legendary; Common-only masks no longer fit it" : "--  no Golden Clay in the boxes right now, skipped that check");
  console.log("\nall contract tests passed");
})().catch(e => { console.error(e); process.exit(1); });
