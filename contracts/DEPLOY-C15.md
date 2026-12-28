# C1.5 deploy sheet: every value to paste, in order

You need Remix (remix.ethereum.org), the **team wallet** (0xc3D6…dC58) on Robinhood Chain (chain ID 4663) with a little ETH for gas, and
the two contract files from this folder: `ClaysonUpgrades.sol` and `ClaysonBoxes.sol`. In Remix, compile with Solidity 0.8.24 and the optimizer on (200 runs).
**Wallets:** the team wallet deploys both pairs and makes every setup call (sections A1–A4, B and C), because it owns the contracts. Only the test mints in A5 come from your personal wallet (0xe7d8…7041).
Every number below already matches the site. If a mask or the odds change before you lock, rerun `node tools/upgrades.js table` for fresh values.

Royalty wallet used below: the team wallet **0xc3d6a3f1e0a8b875287de4da44fe3af37a95dc58** at 10%. Swap in another address if you prefer.

## A. Test pair (do this first). Team wallet, except step 5

**1. Deploy ClaysonUpgrades** with constructor arguments:

| claysons_ | baseURI_ | royaltyReceiver | royaltyBps |
|---|---|---|---|
| 0xebeea5e9b5483d53df59da10dd753ee5a33baa19 | https://claysons.xyz/c15/ | 0xc3d6a3f1e0a8b875287de4da44fe3af37a95dc58 | 1000 |

**2. Deploy ClaysonBoxes** with: baseURI_ `https://claysons.xyz/boxes/`, royaltyReceiver `0xc3d6a3f1e0a8b875287de4da44fe3af37a95dc58`, royaltyBps `1000`.

**3. On ClaysonBoxes:** `setMinter` = the ClaysonUpgrades address from step 1. `setContractURI` = `https://claysons.xyz/boxes/collection.json`

**4. On ClaysonUpgrades,** call these in order:

- `setContractURI`: `https://claysons.xyz/c15/collection.json`
- `setBoxes`: the ClaysonBoxes address from step 2
- `setGifts`, four lists:
  - tier `[0,0,0,0,0,3,3,3,3,3,3,3,3,3,3,3,3,3,2,2,2,2,2,2,2,2,2,2,2,2,2]`
  - box `[0,0,0,0,1,2,2,2,2,2,2,2,2,2,2,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1]`
  - slot `[255,255,255,255,255,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]`
  - commonOnly `[false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false]`
- `setOdds`: kind `0`, w `[58,0,42,0,0]`
- `setOdds`: kind `1`, w `[20,0,0,80,0]`
- `setGates`: tiers `[5,5,13]`, catX `[3,1,1]`
- `setAlwaysMask`: w `["0xc3d6a3f1e0a8b875287de4da44fe3af37a95dc58","0xe7d8a2c008a24c9877447df0876af436ab217041"]`, on `true`
- `setCommons` (optional: no gift is Common-only right now): `[73353392007637323116090844646497128928043165391683160407425635059392566951936,81430392361776169484936351998306126986823237481820248928893384616507014746208,78278316030713209163107117588019398926629200168153187504738943276840399188048,89558063291321741319518504185178853535000632407224061441091136923624153467061,57927494151761559212406357934552023374957397257147517754647237978119179619488,33413]`
- `setRound`: root `0x074724a43feab94e1e601bc0e347cc9899d68b132a1fe15c610e47272a186d00`, seed `0xd0dd45c064c6a547c245862040e6b36ae5aead0a550f7de894568e9ad40f478c`
- `lockTable`
- `setOpen`: `true`
- `setRevealOpen`: `true`

**5. Personal wallet:** first, send me both test addresses. I'll put them into `TEST_UPGRADES_CA` and `TEST_BOXES_CA` and publish. Then open **claysons.xyz/world/?c15test**
with your **personal wallet** connected. You'll have 8 Nightmare and 7 Special test boxes, all masks. Open a couple, mint a C1.5, mint a sealed box, and reveal it.

## B. Real pair (Wednesday evening). Team wallet

Repeat steps 1 to 4 on a fresh pair, with these changes:

- **Skip** `setRound` and `lockTable`. They come later.
- **Keep** `setRevealOpen` `true` (George 2026-12-23: sealed boxes can be revealed at the dock on Christmas Day). It's safe to call in the evening: a reveal needs a minted box, boxes can only be minted inside the window, and reveals also need `lockTable`.
- **Add** `setWindow`: from `1798186500`, until `1798271999` (Christmas Day, 12:15 AM to 11:59:59 PM Pacific).
- Call `setOpen` `true`. With the window set, nothing can mint before 12:15 AM.

Send me both addresses. I'll put them into `UPGRADES_CA` and `BOXES_CA` and publish.

## C. Christmas Eve, after the 11:55 PM snapshot (about 12:05 AM)

I run `node tools/upgrades.js round site/world/boxes-frozen.json`, publish `upgrades.json`, and send you the two values. From the **team wallet**, you call on the real ClaysonUpgrades:

- `setRound`: root, seed (from my message)
- `lockTable`

That's everything. Minting opens by itself at 12:15 AM and closes at 11:59 PM.

## Later (team wallet)

- Reveals have no end time in the contract: sealed boxes stay revealable after Christmas Day until you call `setRevealOpen` `false`.
- Once the staking vault is live: `setVault` = vault address.

## C1.5 pictures

- The test C1.5 contract must use its own folder, so its tokens don't share files with the real C1.5 contract's tokens. From the team wallet, on the test ClaysonUpgrades (0x18e3…4558), call `setBaseURI` with `https://claysons.xyz/c15test/`. Do this before the first test reveal. The real contract keeps `https://claysons.xyz/c15/`.
- `.github/workflows/c15-art.yml` runs every 10 minutes. For each new C1.5 it writes `<id>.json` and renders `<id>.png` with `tools/c15_art.sh`, which fits the minted mask onto that Clayson's art with Gemini. Then it pushes the files to the live site's `docs/c15/` (real) or `docs/c15test/` (test). It needs the repository secret `GEMINI_API_KEY`, and the workflow file must be on the default branch, because GitHub only runs scheduled jobs from there.
- To render by hand: `GEMINI_API_KEY=… tools/c15_art.sh <contract> c15`.
