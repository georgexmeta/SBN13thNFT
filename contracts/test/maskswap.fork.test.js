// Tests ClaysonMaskSwap against a fork of the live chain, with the real C1.5 contract and real holders (nothing is sent to the real chain).
//   npm i solc@0.8.24 ethers@6 ganache@7 && node contracts/test/maskswap.fork.test.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const solc = require("solc"), ganache = require("ganache"), { ethers } = require("ethers");
const RPC = "https://rpc.mainnet.chain.robinhood.com", C15 = "0xb0b5b51c2137ebfae1200030506b386ae5009f9d";
const A = 35, B = 58;   // Platinum Owl and Golden Plague Doctor, George's example pair (two different holders on Dec 27)

async function reverts(fn, args, why) {
  try { await fn.staticCall(...args); } catch (e) { const m = [e.reason, e.shortMessage, e.message].join(" "); assert(m.includes(why), `expected "${why}", got "${m}"`); return; }
  throw new Error("expected revert: " + why);
}

(async () => {
  const file = "ClaysonMaskSwap.sol";
  const out = JSON.parse(solc.compile(JSON.stringify({ language: "Solidity", sources: { [file]: { content: fs.readFileSync(path.join(__dirname, "..", file), "utf8") } },
    settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "paris", outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } } } })));
  const errs = (out.errors || []).filter(e => e.severity === "error"); if (errs.length) throw new Error(errs.map(e => e.formattedMessage).join("\n"));
  const art = out.contracts[file].ClaysonMaskSwap;

  const abi = ["function ownerOf(uint256) view returns(address)", "function transferFrom(address,address,uint256)", "function c15(uint256) view returns(uint16,uint8)"];
  const live = new ethers.Contract(C15, abi, new ethers.JsonRpcProvider(RPC));
  const alice = await live.ownerOf(A), bob = await live.ownerOf(B); assert.notEqual(alice, bob, "the pair now has one holder: pick another pair");
  const provider = new ethers.BrowserProvider(ganache.provider({ logging: { quiet: true }, fork: { url: RPC }, wallet: { unlockedAccounts: [alice, bob], totalAccounts: 2 }, chain: { hardfork: "shanghai" } }), undefined, { cacheTimeout: -1 });
  const george = await provider.getSigner(0), stranger = await provider.getSigner(1);
  for (const to of [alice, bob]) await provider.send("evm_setAccountBalance", [to, "0xde0b6b3a7640000"]);
  const a = await provider.getSigner(alice), b = await provider.getSigner(bob), ok = async p => (await p).wait();

  const x = await (await new ethers.ContractFactory(art.abi, art.evm.bytecode.object, george).deploy(C15)).waitForDeployment();
  const c15 = new ethers.Contract(C15, abi, provider), masks = async () => [Number(await x.maskOf(A)), Number(await x.maskOf(B))];
  assert.deepEqual(await masks(), [17, 20]);

  // two holders: one offers, the other accepts
  await reverts(x.connect(a).swap, [A, B], "not your C1.5");
  await reverts(x.connect(stranger).offer, [A, B], "not your C1.5");
  await reverts(x.connect(b).accept, [B, A, 17], "no such offer");
  await ok(x.connect(a).offer(A, B));
  assert.deepEqual(await masks(), [17, 20]);
  await reverts(x.connect(stranger).accept, [B, A, 17], "not your C1.5");
  await reverts(x.connect(b).accept, [B, A, 5], "their mask changed");
  await reverts(x.connect(stranger).cancel, [A, B], "not your offer");
  await ok(x.connect(a).cancel(A, B));
  await reverts(x.connect(b).accept, [B, A, 17], "no such offer");
  await ok(x.connect(a).offer(A, B));
  await ok(x.connect(b).accept(B, A, 17));
  assert.deepEqual(await masks(), [20, 17]);
  await reverts(x.connect(b).accept, [B, A, 17], "no such offer");   // one use

  // an offer lapses when the offered C1.5 is sold; then one holder has both and swaps straight back
  await ok(x.connect(a).offer(A, B));
  await ok(c15.connect(a).transferFrom(alice, bob, A));
  await reverts(x.connect(b).accept, [B, A, 20], "no such offer");
  await ok(x.connect(b).swap(A, B));
  assert.deepEqual(await masks(), [17, 20]);

  // the same C1.5 twice, one that doesn't exist, closed exchange, only the owner closes it
  await reverts(x.connect(b).swap, [A, A], "same mask");
  await reverts(x.connect(b).swap, [A, 9999], "revert");
  await reverts(x.connect(stranger).setOpen, [false], "not the owner");
  await ok(x.connect(george).setOpen(false));
  await reverts(x.connect(b).swap, [A, B], "exchange closed");

  // the live contract still records what was minted, and the tokens never moved because of a swap
  assert.equal(Number((await c15.c15(A))[1]), 17); assert.equal(await c15.ownerOf(B), bob);
  console.log("ok: ClaysonMaskSwap, on a fork of the live chain");
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
