# Lemonade stand: what to paste, in order

Everything is from the **team wallet** (0xc3D6…dC58), which owns both live contracts, on Robinhood Chain (chain ID 4663), in Remix.

## 1. Deploy `ClaysonStand.sol`

Compile with Solidity 0.8.24, optimizer on (200 runs). Constructor values:

| Field | Value |
|---|---|
| upgrades_ | `0xb0b5b51c2137ebfae1200030506b386ae5009f9d` |
| boxes_ | `0xda87c279c296c67ef68f67f9e2b23b214a64233b` |
| cap_ | `126` |
| closesAt_ | `1798358399` (tonight, Dec 26, 11:59:59 PM Pacific) |
| promised_ | see below |

promised_ (the 12 guaranteed masks not claimed yet; each hold ends by itself when its owner mints):

```
["0x8392c09dd524e539bde038b1ab3390f220a2c292a9d4c9928014d1705b66287a","0x033a98d2bb7cc5c4e14ef2b4cd614367137ef2e2ff68b961c4632563265a1aa6","0x4234b6967a2f235909ec3239d626a47c3eb19288cd32c3a45cc7820c5b78333a","0x85d898fe2c40c83da68e16ef523b99c50a1be8fd5c61b3d4ad5aca8c5e3b2bf5","0x86dfd8877ab4c91fa4d59937c9859a8852b0b8c61155aa462573144674692a17","0xa10947e492ad3d37ebdbaf7a7ee0d4f66b6eb87fd3ddbf58c2de4a97cf2779c3","0xe57103288b782b080226432589d0bbbc4b82ba89ee6698591590d94a08ce93ec","0xd9b36133a6f53481ab554251d9083543d827bd066e079ab245e712024573822b","0x24c14823631154f51ea5199dac79fd76a9d699d5e4273d59277e3a0aa858874a","0x8a9d250db327869d36f3ac732d2bc69512f71ab72771d4af8bf9ab7bde72e74a","0x1c5d30f1c7624fd6b874c025e89a905989b770dc41ed23cfdfa5286c5347141b","0x6f616388d5c7fdbf3214b2519874c57814605ddded6082f6c3fefd5153e8a79b"]
```

Deploying opens nothing. Send Claude the new address so it goes into the page (`STAND_CA`).

## 2. After the page is live, open the stand (two calls)

1. On **ClaysonBoxes** `0xda87c279c296c67ef68f67f9e2b23b214a64233b`: `setMinter` = the stand's address
2. On **ClaysonUpgrades** `0xb0b5b51c2137ebfae1200030506b386ae5009f9d`: `setBoxes` = the stand's address

The stand opens on the second call. Do them back to back: between the two, holders' sealed mints and reveals are refused (nothing is lost).

## Later, only if wanted (on the stand)

- Pause or restart: `setPaused` true / false
- Another closing time: `setClosesAt` (unix seconds, 0 = never)
- Another cap: `setCap`. Another set of promised prizes: `setPromised`
- Remove the stand for good: ClaysonBoxes `setMinter` = `0xb0b5b51c2137ebfae1200030506b386ae5009f9d`, then ClaysonUpgrades `setBoxes` = `0xda87c279c296c67ef68f67f9e2b23b214a64233b`

After closing time the stand can stay in place: holders' sealed mints and all reveals keep passing through it.
