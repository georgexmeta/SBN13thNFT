# Claysons final metadata

Copied from the Claysons backup (`claysons-backup/metadata/`, exported 3 Dec 2026). The wallet allowlist was left out on purpose because this repo is public.

| File | What it is |
|---|---|
| `claysons-traits-CURRENT.csv` | **The live, correct OpenSea metadata.** 1,300 rows, token IDs 1 to 1300, tiers 464 Common / 400 Uncommon / 293 Rare / 130 Epic / 13 Legendary 1/1. Includes the post-reveal fixes. |
| `claysons-traits-REVEAL-2026-11-20.csv` | The metadata as uploaded at reveal on 20 Nov 2026 (matches the `claysons-traits.csv` checksum in `SHA256SUMS.txt`). |
| `post-reveal-metadata-changes.csv` | The 83 trait changes between the reveal CSV and the current CSV (tokenID, trait, was, now). |
| `claysons-traits-FINAL-2026-11-16.xlsx` | Trait counts spreadsheet. |
| `RARITY.md`, `RARITY-v2.md`, `TRAITS-current.md` | Rarity and trait notes. |
| `UPLOAD-CHECKLIST.md`, `SHA256SUMS.txt` | Reveal upload checklist and checksums of the final export. |

Note: the older `output/collection-v2` JSONs in this repo are pre-Claysons "SBN13th #N" metadata and are out of date. Use the CSVs here.
