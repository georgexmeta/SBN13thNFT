# Gift upgrades: minting a gift onto a Clayson

Holders open their Xmas boxes on claysons.xyz, then take an upgrade gift to the Peddler, pick which of their Claysons gets it, and
mint it on Robinhood Chain (`ClaysonUpgrades.sol`). The holder pays the gas, which is a fraction of a cent. The live Claysons contract
is not changed. The upgrade contract only checks `ownerOf`.

## Rules

- **One upgrade per gift.** Each box (wallet, box type, box number) can be minted once.
- **Cat parts never upgrade.** The four severed cat heads and Schrödinger's Cat are the booby traps for not finishing the game.
- **One per slot.** A Clayson has a mask slot (chrome masks and the Silver Clay), a weapon slot (Chrome Machete), a hand slot (Golden Hook)
  and a legendary slot (Golden Clay), so it can't wear two masks.
- **Common only.** Chrome masks and the Golden Clay only fit Common Claysons. Once the Golden Clay makes a Clayson Legendary, it isn't Common any more.
- **Box gifts are fixed.** A box's gift comes from `sha256(seed, wallet, box type, box number)`. The site and the contract run the same maths,
  so reopening a box always shows the same gift, and the shelf always matches what mints. The seed is the block hash of the Dec 24 snapshot
  block, so nobody can choose it.

## Setup (once)

```bash
npm i ethers@6
node tools/upgrades.js commons metadata/claysons-traits-CURRENT.csv   # (CSV from the main branch) writes site/world/commons.json, prints setCommons
node tools/upgrades.js table                                           # prints setGifts and setOdds from the site's gift list
```

1. In Remix, deploy `ClaysonUpgrades` on Robinhood Chain (chain ID 4663) with the Claysons address `0xebeea5e9b5483d53df59da10dd753ee5a33baa19`.
2. Call `setCommons`, `setGifts`, and `setOdds` (kind 0 = Nightmare, kind 1 = Special) with the printed values. Once the hard-staking vault is deployed, call `setVault(vault)` so stakers can still upgrade the Claysons they staked.
3. Paste the contract address into `UPGRADES_CA` in `site/world/page.html` (and regenerate `index.html`).

If a new gift is added to the boxes (like the Queen mask), run `table` again and call `setGifts` again. This must happen before `lockTable`.

## Christmas Eve, right after the 11:55 PM snapshot

```bash
node tools/upgrades.js round site/world/boxes-frozen.json   # writes site/world/upgrades.json, prints root and seed
```

1. Publish the site with `upgrades.json`. From then on every box opens to its fixed gift.
2. Call `setRound(root, seed)`, then `lockTable()`. After that, nobody's gift can change.
3. Call `setOpen(true)` when trading opens (12:01 AM Dec 25), and `setOpen(false)` when it closes.

## Afterwards: the new art

```bash
node tools/upgrades.js pending <contract address>
```

This lists every minted upgrade (token, gift, slot, wallet, tx). Sculpt each new image with the mask at the same 45° right-facing angle
as the Clayson, then update that token's metadata in OpenSea Studio.

## Tests

```bash
npm i solc@0.8.24 ethers@6 ganache@7 @openzeppelin/contracts@5.0.2
node contracts/test/upgrades.test.js
```
