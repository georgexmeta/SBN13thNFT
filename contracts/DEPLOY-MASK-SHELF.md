# Mask shelf: deploy steps

`ClaysonMaskSwap.sol` lets a holder swap the masks of two C1.5s in their own wallet. The live contracts need no calls or changes.

1. In Remix, open `ClaysonMaskSwap.sol` and compile with Solidity 0.8.24, optimizer on (200 runs).
2. Connect the **team wallet** (0xc3D6…dC58) on Robinhood Chain (chain ID 4663).
3. Deploy `ClaysonMaskSwap` with `c15_` = `0xb0b5b51c2137ebfae1200030506b386ae5009f9d`.
4. Put the new address into `SWAP_CA` in `site/world/page.html`, regenerate `index.html`, run `site/tools/sync_docs.sh` and publish.
   The shelf then appears in the Peddler's room (share link: claysons.xyz/#swap), and the picture job starts following swaps.

To close the shelf, call `setOpen(false)`. Swaps already made stay as they are.

After a swap, the picture job (`tools/c15_art.sh`) renders both C1.5s with their new masks, updates their metadata and refreshes OpenSea.
`docs/c15/<id>.mask` records which mask the published picture shows. Old pictures are kept in `docs/c15/old/`, and a C1.5 that gets an earlier
mask back gets its earlier picture back too.

Tests: `contracts/test/maskswap.fork.test.js`, on a fork of the live chain.
