# Hard staking: the Diamond-Hand Dock

Holders lock Claysons in `ClaysonVault.sol` from Fri Jan 1 to Fri Aug 13, 2027 (00:00 Pacific). They earn Clay points
and a monthly share of half the creator royalties, paid in WETH on the 13th through `ClaysonRewards.sol`. The full design
is in the "Claysons hard staking flywheel" doc.

## Contracts

- **ClaysonVault** holds staked Claysons. A holder stakes by sending a Clayson to the vault themselves:
  `safeTransferFrom(holder, vault, id, abi.encode(lock))` on the Claysons contract, with lock 0 = Campfire (can leave after 13 days) or
  1 = Diamond-Hand. No approval is needed. The Claysons transfer validator (0x721C…42e3) blocks contracts from pulling tokens
  with `transferFrom`, but lets holders send their own, and lets the vault send a token it holds back out. Diamond-Hand is locked to Aug 13 (`unstake(ids, true)` breaks the lock and is recorded as a forfeit).
  `upgradeLock(ids)` turns Campfire into Diamond-Hand. Reads: `stakerOf`, `holderOf`, `stakedBy(wallet)`, `stakeOf`, `totalStaked`.
  The owner can pause new stakes, `release()` every lock in an emergency, and `rescue` a Clayson sent here by mistake.
  The owner can never move a staked Clayson to anyone but its staker.
- **ClaysonRewards** pays WETH from a monthly Merkle root of cumulative totals, so holders can claim monthly or once at the end.
  Unclaimed WETH can only be taken back after `withdrawAfter`, which can only move later.
- **ClaysonUpgrades** (gift upgrades) accepts staked Claysons through its `setVault` and `holderOf`.

## Wednesday deploy (Dec 23), from Remix on Robinhood Chain (chain ID 4663)

Deploy everything from the team wallet `0xc3D6A3f1e0A8B875287De4Da44FE3AF37a95dC58`. The deployer becomes the owner of both contracts, and the same wallet owns ClaysonUpgrades, so it can call `setVault`. The royalties already arrive there as WETH, so it also funds `setRoot` each month. It is excluded from the staker royalty share, which doesn't affect being the owner.

1. Deploy `ClaysonVault` with `claysons_ = 0xebeea5e9b5483d53df59da10dd753ee5a33baa19`, `start_ = 1798790400` (Jan 1 2027, 00:00 PST),
   `end_ = 1818140400` (Aug 13 2027, 00:00 PDT). Nobody can stake before the start time.
2. Deploy `ClaysonRewards` with `weth_ = 0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73` (Robinhood Chain L2 WETH, per docs.robinhood.com/chain/contracts) and `withdrawAfter_ = 1825916400` (Nov 10 2027, 11 PM Pacific, about 90 days after the finale).
3. On ClaysonUpgrades, call `setVault(<vault address>)`.
4. Put the vault address and its deploy block in `staking/config.json`, `VAULT_CA` in `site/world/page.html`, and add project wallets to `exclude`.

## Every month on the 13th

```bash
npm i ethers@6
node tools/staking.js sync                 # vault events -> staking/events.json
# add that month's Staker Pool (half the creator royalties received) to "pools" in staking/config.json
node tools/staking.js payout 2027-02-13    # writes staking/rewards.json, prints the root and how much WETH to send
```

Then on ClaysonRewards: approve WETH, call `setRoot(root, amount)`, and publish `staking/rewards.json` with the site so holders
can claim. `node tools/staking.js clay` writes everyone's Clay balance to `staking/clay.json` for the site (run it daily).

## Tests

```bash
npm i solc@0.8.24 ethers@6 ganache@7 @openzeppelin/contracts@5.0.2
node contracts/test/vault.test.js          # vault and rewards contracts
node contracts/test/staking-math.test.js   # Clay, monthly shares, forfeits, Finale Chest
```

## Burning and drowning a staked Clayson

The vault can't burn or drown anything. A holder unties first, then sacrifices or drowns from their wallet. Untying to
drown carries a 90% fee (George, December 28): if the same wallet sends that Clayson to the lake within 24 hours of
untying, it keeps 10% of that month's share and 10% of the Finale Chest weight earned up to that day. The other 90% is
forfeited to the Finale Chest. Months already paid are never taken back. Untying to burn follows the normal
lock rules, so a Diamond-Hand Clayson untied to be sacrificed forfeits that month's share and its Finale Chest. The script
reads the lake address from `lake` in `staking/config.json`; `exits` can list more contracts. No vault change is needed.

## Lake Pool

Each month the Staker Pool splits 60% to stakers by weight, 20% to the Finale Chest and 20% to the Lake Pool (George's
choice, December 28). On August 13 the Lake Pool is paid to the wallets that drowned Claysons, by time spent under,
counted only up to August 13. Set `lake` in `staking/config.json` to the ClaysonLake address once it's deployed (and
`lakeFromBlock` to its deploy block); `sync` then saves its Drowned and TakenBack events to `staking/lake.json`. If
nobody drowned anything, the Lake Pool joins the Finale Chest. Strays sent with a plain transfer emit no Drowned event
and earn nothing.

## Reward order

Burning first, drowning second, the cemetery last (George, December 28). Drowned Claysons earn MUDD points, not Clay
(George, December 29; rate set January 2): 4,000 MUDD a day while under, written by `clay` to `staking/clay.json` under `mudd`, from
`staking/lake.json`. They also get their Lake Pool share in WETH on August 13. Burial earns grave tokens and never WETH.
It isn't in this script yet, because no trustworthy record of a tended grave exists.

## What the royalties actually pay

From November 28 to December 28, 2026, Claysons traded about 0.34 ETH in all: 0.172 WETH across 179 Claysons and about
0.167 ETH across 139 more. The team wallet received 0.0093 WETH in creator fees from the WETH sales, and the ETH sales
couldn't be traced. C1.5 had no sales. At that pace, half the royalties (the Staker Pool) comes to roughly 0.005 to
0.017 ETH a month, before the 60/20/20 split. So WETH is a bonus with no set amount: points (Clay) and art are the
rewards that never run dry. The site and game should never promise a WETH amount.

## Returns on August 13

MUDD stops counting at August 13, 00:00 Pacific, even for Claysons taken back later. After that,
`node tools/staking.js returns <announced block hash>` writes `staking/returns.json`: each drowned Clayson's token, MUDD,
level (Deep 872,500+, Middle 250,000 to 872,499, Shallows under 250,000, matching DEPTHS on the page; George, January 2) and rare finish number, if any. The 13 rare finishes are
drawn among Deep Claysons with one entry per 65,000 lake MUDD (lake-game MUDD never counts), at most one per Clayson; the same hash always gives the same draw.
The picture job draws every wet and finished picture from this list, and shows the finish 13 hours after TakenBack.

## Earning by holding, boosts and games

- **C1.5s** earn by being held from January 1: weight = the original's rarity x 4, which gets Clay (10 per weight a day)
  and a monthly royalty share. Selling one during a month forfeits that month's share for it. `sync` saves C1.5
  transfers and originals to `staking/c15.json` (`c15` in the config).
- **Sent to Hell** (`hell` in the config): 1,300 Clay once to the burning wallet, from `Sacrificed`, then 65 Clay a day
  to whoever holds each NFT. No royalty share. Saved to `staking/hell.json`.
- **Bonfire boosts:** Ember costs 650 Clay for 1.25x, Blaze costs 1,300 Clay for 1.5x, on one staked Clayson while it
  stays staked. Rows go in `staking/boosts.jsonl` as `{"time","wallet","id","tier"}`. A boost the wallet can't afford at
  that moment is ignored.
- **Games and grave tokens:** rows in `staking/games.jsonl` as `{"wallet","day","kind","amount"}`, capped at 13 Clay a
  day per wallet across all games.
- Both ledgers must come from a server that checked each row. Nothing in a browser counts.
- **Live counter:** `clay.json` carries `rate`, each wallet's Clay a day at `asOf`, and the dock ticks the balance up
  every second from it.

## Game MUDD and the Clayson 2.0 freeze list

George, January 2: a Clayson 2.0 needs 1,300,000 MUDD, gathered by that one Clayson (no pooling by wallet), one 2.0 at most.
Game MUDD comes only from the save script's server-stamped Visits tab (`staking/visits.json`, `[{wallet, day, game}]`) and
its Graves tab (`staking/graves.json`, the tab's rows as written, dated by its server-written `at` column, never the signed Time line). Nothing is read from a save.

- **Graves:** candle 1,300, flowers 2,600, clean 2,600 for each Pacific day the wallet did that job, from the burial day
  (at most 6,500 a day). One visit tends all of a wallet's graves; a grave counts only while that wallet owns the Clayson.
- **Lake game:** 3,000 a day for each drowned Clayson, on each day its drowner played `lake` while it was under. It counts
  toward the 2.0, never toward depth or the rare entries.
- Both stop after August 12, the last Pacific day before the freeze.

`node tools/staking.js mint` writes `staking/mint.json` at the freeze: token, wallet, source, lake, lakeGame, grave, total,
and whether it reached 1,300,000. A later time can be passed for a preview. The Visits rows prove a wallet showed up on a day,
not that a person did: a bot that posts every day is still counted.
