# Claysons C1.5: minting a masked Clayson from a gift

Holders open their Xmas boxes on claysons.xyz, then take an upgrade gift to the Peddler, pick which of their Claysons gets it, and
mint it on Robinhood Chain (`ClaysonUpgrades.sol`). Each mint creates a new token in the **Claysons C1.5** collection: that Clayson wearing
the mask. The original Clayson stays untouched in the holder's wallet. Only wallets with boxes in the Christmas Eve snapshot can mint, which
means 6+ Claysons. The holder pays the gas, which is a fraction of a cent. The live Claysons contract is not changed.

## Rules

- **One upgrade per gift.** Each box (wallet, box type, box number) can be minted once.
- **Cat parts never upgrade.** The four severed cat heads and Schrödinger's Cat are the booby traps.
- **One mask per Clayson.** Gold and Platinum masks fill the mask slot and fit any Clayson. The contract also has weapon, hand and
  legendary slots, plus a Common-only flag, for gifts that may come back later (the Golden Clay used both).
- **Story gates.** What a box can hold depends on how far the player got, as on the site (`GATE`): under 70% it's cat parts or Gold,
  with cat parts three times as likely. From 70 to 91% it's cat parts or Gold. At 92% and up, or once Krampus is beaten, it's cat parts,
  Gold or Platinum. The site sends the player's gate with the mint.
- **Box gifts are fixed.** A box's gift comes from `sha256(seed, wallet, box type, box number)`, weighted by the gate's odds. The site and the
  contract run the same maths, so the shelf always matches what mints. The seed is the block hash of the Dec 24 snapshot block, so nobody can choose it.
- **Known limit:** story progress only exists in the player's browser, so the chain can't check it. Someone who edits their browser, or
  calls the contract directly, can claim the top gate. They still only get what their own boxes roll, and each box mints only once.

## Sealed boxes: mint now, reveal later

A holder can mint an unopened box as a **Claysons Gift Box** NFT (`ClaysonBoxes.sol`) instead of opening it. The box can be kept, sold or
moved. Whoever holds it can reveal it later. If it holds a mask, they pick one of their Claysons and get a C1.5 of it wearing the mask.
Cat parts just burn the box. A box can be minted as a sealed box or opened and minted as a C1.5, never both.

- What's inside is fixed by the wallet that earned the box, the box type and the box number. The odds come from the revealer's story gate.
- Because the seed is public, anyone who knows how can work out what's inside a sealed box before it's revealed. Robinhood Chain
  has no secure on-chain randomness to hide it.
- Reveals only work while `setRevealOpen(true)` is on, for example on Friday the 13th, Aug 2027.

## Setup (once)

```bash
npm i ethers@6
node tools/upgrades.js commons metadata/claysons-traits-CURRENT.csv   # (CSV from the main branch) writes site/world/commons.json, prints setCommons
node tools/upgrades.js table                                           # prints setGifts, setOdds and setGates from the site
```

1. In Remix, deploy `ClaysonUpgrades` on Robinhood Chain (chain ID 4663) with: the Claysons address `0xebeea5e9b5483d53df59da10dd753ee5a33baa19`, the C1.5 metadata base (for example `https://claysons.xyz/c15/`, or `ipfs://<CID>/` later), your royalty wallet, and `1000` (10%).
2. Call `setCommons`, `setGifts`, `setOdds` (kind 0 = Nightmare, kind 1 = Special) and `setGates` with the printed values. Once the hard-staking vault is deployed, call `setVault(vault)` so stakers can still upgrade the Claysons they staked.
3. Deploy `ClaysonBoxes` with the box metadata base (it serves `nightmare.json` and `special.json`), your royalty wallet and `1000`. Call
   `setMinter(<ClaysonUpgrades address>)` on it and `setBoxes(<ClaysonBoxes address>)` on ClaysonUpgrades.
4. Paste the addresses into `UPGRADES_CA` and `BOXES_CA` (and `VAULT_CA` once staking is live) in `site/world/page.html`, then regenerate `index.html`.

If a new gift is added to the boxes (like the Queen mask), run `table` again and call `setGifts` again. This must happen before `lockTable`.

## Test run before holders (George's personal wallet)

1. Deploy a second, throwaway pair of contracts the same way: `ClaysonUpgrades` (name it whatever you like in your notes; on chain it's still
   "Claysons C1.5") and `ClaysonBoxes`. Load the same table, odds, gates, Commons and `setAlwaysMask`. Then call
   `setRound(0x074724a43feab94e1e601bc0e347cc9899d68b132a1fe15c610e47272a186d00, 0xd0dd45c064c6a547c245862040e6b36ae5aead0a550f7de894568e9ad40f478c)`,
   `lockTable()`, `setOpen(true)` and `setRevealOpen(true)`, with no `setWindow`. That root is `site/world/upgrades-test.json`: your personal
   wallet with 8 Nightmare and 7 Special boxes, all masks.
2. Paste the test addresses into `TEST_UPGRADES_CA` and `TEST_BOXES_CA` in `page.html`, publish, and open `claysons.xyz/world/?c15test`.
   Test mode skips the Christmas Day wait, sends mints to the test contracts and keeps its own save, so your real boxes aren't touched.
3. What it leaves behind: the test C1.5 and Gift Box tokens stay on chain in two separate test collections. They don't touch the 1,300
   Claysons or the live contracts. You can hide those collections on OpenSea. The real launch uses the fresh pair deployed Wednesday.

## Wednesday evening: deploy

Do the setup above, then call `setWindow(1798186500, 1798271999)` (Christmas Day, 12:15 AM to 11:59:59 PM Pacific) and `setOpen(true)`.
Minting then opens and closes by itself. Leave `setRevealOpen` off until the night sealed boxes may be opened.

## Christmas Eve: between the 11:55 PM snapshot and 12:15 AM

The snapshot task publishes `site/world/boxes-frozen.json` at about 12:00 to 12:05 AM. Then:

```bash
node tools/upgrades.js round site/world/boxes-frozen.json   # writes site/world/upgrades.json, prints root and seed (under a minute)
```

1. Publish the site with `upgrades.json`. From then on, every box opens to its fixed gift.
2. Call `setRound(root, seed)`, then `lockTable()`. That's two transactions from the owner wallet, a few seconds each.
3. Nothing else is needed. The mint window opens at 12:15 AM.

## Afterwards: the new art (C1.5)

```bash
node tools/upgrades.js pending <contract address>
python3 tools/fit_mask.py <token art> <mask render> <platinum|gold> <out.png>   # GEMINI_API_KEY, about 4 cents a render
```

`pending` lists every C1.5 minted (C1.5 id, Clayson, gift, wallet, tx). With `--json <dir> --images <base URL>` it also writes each
C1.5 token's metadata. Upload the fitted images and JSON, point `setBaseURI` at the folder, and OpenSea refreshes the collection. For each one, `fit_mask.py` puts the mask on that Clayson's own art. The mask is
turned 45° right with the head and scaled to the face. The hair, hats, crowns, pose and background are kept. The mask renders are in
`xmas-gifts/platinum-masks` and `xmas-gifts/gold-masks` in the project files. Check each render (rerun with `--seed` if a mask comes out
front-facing or too big), and save it as `<C1.5 id>.png`. Fit tests on four reference Claysons are in
`c15-mask-fit/` in the project files.

## Tests

```bash
npm i solc@0.8.24 ethers@6 ganache@7 @openzeppelin/contracts@5.0.2
node contracts/test/upgrades.test.js
```

## Unwanted Gifts Stand: boxes for the public (Dec 27)

`ClaysonStand.sol` gives any wallet one sealed Nightmare Box: free with a Clayson that hasn't had its free box yet, otherwise for `price` in ETH,
paid straight to the team wallet. It becomes the minter of `ClaysonBoxes` and passes `ClaysonUpgrades`' own mints, burns and reads through, so
neither live contract changes. Boxes are unlimited; the stand closes, and refuses to let boxes be opened, once C1.5s plus unclaimed guaranteed
masks reach 130. Values and calls are in `DEPLOY-STAND.md`; the page reads the address from `STAND_CA` and hides the stand while it's empty.
Share link: `claysons.xyz/#stand`. `tools/upgrades.js prizes` builds the follow-on round for unclaimed guaranteed masks (`next` in upgrades.json).
