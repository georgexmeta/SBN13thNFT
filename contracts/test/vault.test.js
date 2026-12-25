// Tests ClaysonVault and ClaysonRewards on an in-process chain.
//   npm i solc@0.8.24 ethers@6 ganache@7 @openzeppelin/contracts@5.0.2 && node contracts/test/vault.test.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const solc = require("solc"), ganache = require("ganache"), { ethers } = require("ethers");
const S = require("../../tools/staking.js");

function compile() {
  const OZ = path.dirname(require.resolve("@openzeppelin/contracts/package.json")) + "/";
  const read = f => ({ content: fs.readFileSync(path.join(__dirname, "..", f), "utf8") });
  const mocks = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import "@openzeppelin/contracts@5.0.2/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts@5.0.2/token/ERC20/ERC20.sol";
// Like the live Claysons transfer validator: a contract may move a token only if it is the token's owner (holders can push, contracts can't pull).
contract MockClaysons is ERC721 { constructor() ERC721("Claysons", "CLAY") {} function mint(address to, uint256 id) external { _mint(to, id); }
  function _update(address to, uint256 id, address auth) internal override returns (address) { address from = _ownerOf(id); if (from != address(0) && msg.sender != from && msg.sender.code.length > 0) revert("validator: caller must be whitelisted"); return super._update(to, id, auth); } }
contract MockWETH is ERC20 { constructor() ERC20("WETH", "WETH") {} function mint(address to, uint256 v) external { _mint(to, v); } }`;
  const sources = { "ClaysonVault.sol": read("ClaysonVault.sol"), "ClaysonRewards.sol": read("ClaysonRewards.sol"), "Mocks.sol": { content: mocks } };
  const input = { language: "Solidity", sources, settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "paris", outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } } } };
  const out = JSON.parse(solc.compile(JSON.stringify(input), { import: p => { const m = p.match(/^@openzeppelin\/contracts(@[\d.]+)?\/(.*)$/); return m ? { contents: fs.readFileSync(OZ + m[2], "utf8") } : { error: "not found" }; } }));
  const errs = (out.errors || []).filter(e => e.severity === "error"); if (errs.length) throw new Error(errs.map(e => e.formattedMessage).join("\n"));
  const c = (f, n) => out.contracts[f][n];
  return { vault: c("ClaysonVault.sol", "ClaysonVault"), rewards: c("ClaysonRewards.sol", "ClaysonRewards"), nft: c("Mocks.sol", "MockClaysons"), weth: c("Mocks.sol", "MockWETH") };
}

// Reverts are checked with staticCall: ganache drops the revert reason when ethers estimates gas from a non-default account.
async function expectRevert(fn, args, reason) {
  try { await fn.staticCall(...args); } catch (e) { const m = [e.reason, e.shortMessage, e.message, e.revert && e.revert.name].join(" "); assert(m.includes(reason), `expected "${reason}", got "${m}"`); return; }
  throw new Error("expected revert: " + reason);
}

(async () => {
  const C = compile();
  const t0 = Math.floor(Date.now() / 1000);
  const start = t0 + 1000, end = start + 225 * 86400;
  const chain = ganache.provider({ logging: { quiet: true }, wallet: { totalAccounts: 6 }, chain: { hardfork: "merge", time: new Date(t0 * 1000), vmErrorsOnRPCResponse: true } });
  const provider = new ethers.BrowserProvider(chain);
  const warp = async to => { await provider.send("evm_setTime", ["0x" + (to * 1000).toString(16)]); await provider.send("evm_mine", []); };
  const [owner, alice, bob, carol] = await Promise.all([0, 1, 2, 3].map(i => provider.getSigner(i)));
  const deploy = async (a, ...args) => (await new ethers.ContractFactory(a.abi, a.evm.bytecode.object, owner).deploy(...args)).waitForDeployment();
  const nft = await deploy(C.nft), vault = await deploy(C.vault, await nft.getAddress(), start, end);
  const V = await vault.getAddress();
  for (const [who, ids] of [[alice, [1, 2, 3]], [bob, [4, 5]], [carol, [6]]]) {
    for (const id of ids) await (await nft.mint(await who.getAddress(), id)).wait();
  }
  const A = await alice.getAddress(), B = await bob.getAddress();
  const coder = ethers.AbiCoder.defaultAbiCoder(), SAFE = "safeTransferFrom(address,address,uint256,bytes)";
  // Staking = the holder sends each Clayson to the vault with the lock in the data field.
  const stake = (who, ids, lock) => ({ staticCall: async () => { for (const id of ids) await nft.connect(who)[SAFE].staticCall(await who.getAddress(), V, id, coder.encode(["uint8"], [lock])); }, send: async () => { for (const id of ids) await (await nft.connect(who)[SAFE](await who.getAddress(), V, id, coder.encode(["uint8"], [lock]))).wait(); } });

  // 1. Nothing before Jan 1.
  await expectRevert(stake(alice, [1], 0), [], "staking opens Jan 1");
  await warp(start + 1);
  console.log("ok  staking closed before the start time");

  // 2. Stake, owner records, lists.
  await stake(alice, [1, 2], 0).send();
  await stake(alice, [3], 1).send();
  await stake(bob, [4], 1).send();
  assert.equal(await nft.ownerOf(1), V);
  assert.equal(await vault.stakerOf(1), A);
  assert.equal(await vault.holderOf(1), A);
  assert.equal(await vault.holderOf(5), B);
  assert.equal(await vault.stakerOf(5), ethers.ZeroAddress);
  assert.deepEqual((await vault.stakedBy(A)).map(Number).sort(), [1, 2, 3]);
  assert.equal(await vault.totalStaked(), 4n);
  await expectRevert(stake(bob, [6], 0), [], "ERC721InsufficientApproval");
  await expectRevert(stake(bob, [5], 2), [], "bad lock");
  // A contract can't pull a Clayson (the live validator blocks it), so staking never needs an approval.
  console.log("ok  staking by sending to the vault records the staker, lists and counts");

  // 3. Campfire waits 13 days; Diamond needs breakLock; nobody else can unstake.
  await expectRevert(vault.connect(alice).unstake, [[1], false], "Campfire stakes stay 13 days");
  await expectRevert(vault.connect(bob).unstake, [[1], true], "not your stake");
  await expectRevert(vault.connect(alice).unstake, [[3], false], "Diamond-Hand is locked until Aug 13");
  await warp(start + 14 * 86400);
  await (await vault.connect(alice).unstake([1], false)).wait();
  assert.equal(await nft.ownerOf(1), A);
  assert.deepEqual((await vault.stakedBy(A)).map(Number).sort(), [2, 3]);
  const r = await (await vault.connect(bob).unstake([4], true)).wait();
  const ev = r.logs.map(l => { try { return vault.interface.parseLog(l); } catch { return null; } }).find(e => e && e.name === "Unstaked");
  assert.equal(ev.args.brokeLock, true);
  assert.equal(await nft.ownerOf(4), B);
  console.log("ok  Campfire 13-day minimum, Diamond-Hand break is recorded");

  // 4. Upgrade a lock, one way only.
  await (await vault.connect(alice).upgradeLock([2])).wait();
  await expectRevert(vault.connect(alice).upgradeLock, [[2]], "already Diamond-Hand");
  await expectRevert(vault.connect(alice).unstake, [[2], false], "Diamond-Hand is locked");
  console.log("ok  Campfire upgrades to Diamond-Hand and can't go back");

  // 5. Pause stops staking only; safeTransfer is refused; rescue can't touch staked ones.
  await (await vault.setPaused(true)).wait();
  await expectRevert(stake(bob, [5], 0), [], "staking paused");
  await (await vault.setPaused(false)).wait();
  await expectRevert(vault.rescue, [2, await owner.getAddress()], "staked Claysons only go back");
  await (await nft.connect(carol).transferFrom(await carol.getAddress(), V, 6)).wait();
  await (await vault.rescue(6, await carol.getAddress())).wait();
  assert.equal(await nft.ownerOf(6), await carol.getAddress());
  await expectRevert(vault.connect(bob).release, [], "OwnableUnauthorizedAccount");
  await expectRevert(vault.connect(bob).onERC721Received, [B, B, 5, "0x"], "Claysons only");
  await expectRevert(nft.connect(owner).transferFrom, [B, V, 5], "ERC721InsufficientApproval");
  console.log("ok  pause, hook only from Claysons, rescue only for unstaked strays");

  // 6. Season end: everything unlocks without forfeits, staking closes.
  await warp(end + 1);
  await expectRevert(stake(bob, [5], 0), [], "season is over");
  const r2 = await (await vault.connect(alice).unstake([2, 3], false)).wait();
  assert(r2.logs.map(l => { try { return vault.interface.parseLog(l); } catch { return null; } }).filter(e => e && e.name === "Unstaked").every(e => !e.args.brokeLock));
  assert.equal(await vault.totalStaked(), 0n);
  console.log("ok  Aug 13 unlocks every stake with no forfeit");

  // 7. Rewards: cumulative Merkle claims, two rounds, no double pay, owner locked out until the window ends.
  const weth = await deploy(C.weth), rewards = await deploy(C.rewards, await weth.getAddress(), end + 90 * 86400);
  const R = await rewards.getAddress();
  await (await weth.mint(await owner.getAddress(), ethers.parseEther("10"))).wait();
  await (await weth.approve(R, ethers.MaxUint256)).wait();
  let t = S.rewardTree({ [A]: ethers.parseEther("0.3"), [B]: ethers.parseEther("0.1") });
  await (await rewards.setRoot(t.root, ethers.parseEther("0.4"))).wait();
  await (await rewards.connect(alice).claim(ethers.parseEther("0.3"), t.proof(A))).wait();
  await expectRevert(rewards.connect(alice).claim, [ethers.parseEther("0.3"), t.proof(A)], "nothing to claim");
  await expectRevert(rewards.connect(bob).claim, [ethers.parseEther("0.3"), t.proof(A)], "bad proof");
  t = S.rewardTree({ [A]: ethers.parseEther("0.5"), [B]: ethers.parseEther("0.25") });
  await (await rewards.setRoot(t.root, ethers.parseEther("0.35"))).wait();
  await (await rewards.connect(alice).claim(ethers.parseEther("0.5"), t.proof(A))).wait();
  await (await rewards.connect(bob).claim(ethers.parseEther("0.25"), t.proof(B))).wait();
  assert.equal(await weth.balanceOf(A), ethers.parseEther("0.5"));
  assert.equal(await weth.balanceOf(B), ethers.parseEther("0.25"));
  await expectRevert(rewards.withdrawUnclaimed, [await owner.getAddress()], "claim window still open");
  await expectRevert(rewards.setWithdrawAfter, [0], "can only move later");
  console.log("ok  monthly cumulative claims pay the difference once");

  console.log("all vault and rewards tests passed");
})().catch(e => { console.error(e); process.exit(1); });
