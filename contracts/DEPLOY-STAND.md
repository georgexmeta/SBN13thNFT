# Unwanted Gifts Stand (second version): what to paste, in order

This replaces the first stand (0x07023f12723670411baa4da73d207c6444edb509), which was never connected. Leave that one alone: never use its address below.

Everything is from the **team wallet** (0xc3D6…dC58) on Robinhood Chain (chain ID 4663), in Remix.

## 1. Deploy `ClaysonStand.sol`

Compile with Solidity 0.8.24, optimizer on (200 runs). Constructor values:

| Field | Value |
|---|---|
| upgrades_ | `0xb0b5b51c2137ebfae1200030506b386ae5009f9d` |
| boxes_ | `0xda87c279c296c67ef68f67f9e2b23b214a64233b` |
| cap_ | `130` |
| opensAt_ | `1798358400` (12:00 AM Pacific, Dec 27) |
| closesAt_ | `0` (no closing time: it closes when every mask is spoken for) |
| price_ | `3200000000000000` (0.0032 ETH, about $5 at $1,576 per ETH on Dec 26) |
| payout_ | `0xc3d6a3f1e0a8b875287de4da44fe3af37a95dc58` (team wallet, paid in the same transaction) |
| promised_ | below |

```
["0xb94681c5fe979c0803f3c49c52ddbb5275e3b62e1d4b92b7aa4d2afcba7a51d2","0x359460012c2167b8187487482e0968540a6798dc7e90fe22c52cfe0932123212","0x8392c09dd524e539bde038b1ab3390f220a2c292a9d4c9928014d1705b66287a","0x033a98d2bb7cc5c4e14ef2b4cd614367137ef2e2ff68b961c4632563265a1aa6","0x4234b6967a2f235909ec3239d626a47c3eb19288cd32c3a45cc7820c5b78333a","0x77fc344eb700a1633f754482f9cecd4d59933fd66f4ad9d7a38f929a68c19dd0","0x85d898fe2c40c83da68e16ef523b99c50a1be8fd5c61b3d4ad5aca8c5e3b2bf5","0x86dfd8877ab4c91fa4d59937c9859a8852b0b8c61155aa462573144674692a17","0xa10947e492ad3d37ebdbaf7a7ee0d4f66b6eb87fd3ddbf58c2de4a97cf2779c3","0x0d11562028087c20bf92b09362600ac86230ba34af35352be31e263460feabfe","0xe57103288b782b080226432589d0bbbc4b82ba89ee6698591590d94a08ce93ec","0xd9b36133a6f53481ab554251d9083543d827bd066e079ab245e712024573822b","0x24c14823631154f51ea5199dac79fd76a9d699d5e4273d59277e3a0aa858874a","0x8a9d250db327869d36f3ac732d2bc69512f71ab72771d4af8bf9ab7bde72e74a","0x1c5d30f1c7624fd6b874c025e89a905989b770dc41ed23cfdfa5286c5347141b","0x6f616388d5c7fdbf3214b2519874c57814605ddded6082f6c3fefd5153e8a79b"]
```

promised_ is the 12 guaranteed masks not claimed yet, plus 4 ordinary boxes the same players could still turn into masks. Holding all 16 is what
keeps the total at 130 if their claims are extended. Each hold ends by itself when that box is used.

Send Claude the new address so it goes into the page.

## 2. After the page is live, any time before midnight (two calls, back to back)

1. On **ClaysonBoxes** `0xda87c279c296c67ef68f67f9e2b23b214a64233b`: `setMinter` = the new stand's address
2. On **ClaysonUpgrades** `0xb0b5b51c2137ebfae1200030506b386ae5009f9d`: `setBoxes` = the new stand's address

The stand opens by itself at 12:00 AM Pacific.

## 3. After midnight, any time on Dec 27: keep the guaranteed masks claimable (George 1:50 PM)

On **ClaysonUpgrades** `0xb0b5b51c2137ebfae1200030506b386ae5009f9d`, after 12:00 AM and in this order:

1. `setRound`: root `0x84ebf90816537b8aec46e4b3ba03d521eb3edb0f31a59a54fffad8158b2429a1`, seed `0xfb849ad3a8fd9dbfbbb0d0a4e3c073e4f28901ab330a4911b85197a2ba6d80e3`
2. `setWindow`: from `1798358400`, until `1798444799` (Dec 27, 11:59:59 PM Pacific)

Not before midnight: `setRound` drops everyone but the four players with guaranteed masks from the list. The page switches over by itself.

## Later (on the stand)

- Price: `setPrice` in wei (0.001 ETH = 1000000000000000)
- Pause or restart: `setPaused`. Hours: `setHours` (opens, closes; closes 0 = never)
- Release the held masks if they expire: `setPromised` = `[]`
- Where payments go: `setPayout`

**Keep the stand connected, even after it sells out.** It is what stops boxes from making more than 130 C1.5s. And don't reopen ClaysonUpgrades'
mint window (`setWindow`) with the full holders' list: mints straight from that list don't pass through the stand and could go past 130.
