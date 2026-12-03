# CLAYSONS: Complete Project Handoff

Written 3 December 2026 for George, so a new AI assistant can pick up the Claysons project exactly where we left it.

**Deadline: George's access to this Claude account ends on 25 December 2026.** Download everything you want to keep (this file, the backup zip and the full-size art zips in section 6) before then. The GitHub repo is not affected and stays available afterwards.

---

## 0. How to use this file (start here)

1. Download **CLAYSONS-HANDOFF.md** (this file) and **claysons-backup-2026-12-03.zip**.
2. Start a new chat with your new assistant and upload both. Then paste this:

> "I'm George, creator of the Claysons NFT collection. This is the full handoff from my previous assistant. Read CLAYSONS-HANDOFF.md first, then the notes in the zip's `assistant-notes/` folder. Follow my standing rules in section 3 every time. My code lives in the GitHub repo georgexmeta/SBN13thNFT (website on branch claude/project-thread-ii3b5r)."

3. If the new assistant can use GitHub, give it access to **georgexmeta/SBN13thNFT**. Everything, including this file, is in the repo (see section 12).

**Important:** the GitHub repo is currently **public**. It holds no passwords or private keys, but anyone can read it. You can switch it to private in GitHub under Settings, then Danger Zone, then Change visibility.

---

## 1. The project in one paragraph

**Claysons** is a 1,300-piece NFT profile-picture collection of grotesque, disfigured horror slashers in a **3D claymation look** (matte plasticine, studio light, pressed-clay backdrops). It started as "SBN13th / SBNJasonNFT". It minted out on **13 Nov 2026** on **OpenSea (Studio Drop) on Robinhood Chain**. The art was revealed around **20 Nov 2026** (you confirmed the reveal was complete), followed by a post-reveal fix round on 25 and 26 Nov. Since then we built **claysons.xyz**, an interactive clay cabin game for holders, plus Black Friday promos, a holiday Nightmare Box gift and a Christmas box tally. Your long-term target is the **next Friday the 13th: 13 Aug 2027**.

---

## 2. Key facts and links

| Item | Value |
|---|---|
| Collection | Claysons, 1,300 tokens, IDs 1 to 1300, items named "Claysons #N" |
| Marketplace | https://opensea.io/collection/claysons (OpenSea Studio) |
| Chain | Robinhood Chain (ERC721 proxy, made with OpenSea Studio) |
| Contract | `0xebeea5e9b5483d53df59da10dd753ee5a33baa19` (name "Clayson") |
| Creator earnings | 5%, paid to your Brave wallet |
| Your wallets | Brave `0xc3d6a3f1e0a8b875287de4da44fe3af37a95dc58` (13 team mints), personal `0xe7d8a2c008a24c9877447df0876af436ab217041` (44 Claysons on 29 Nov) |
| Website | https://claysons.xyz (domain on GoDaddy, hosted free on GitHub Pages) |
| X (Twitter) | x.com/Clayson13th |
| Instagram | @georgexmeta |
| Code | GitHub `georgexmeta/SBN13thNFT` |
| Public chain RPC | rpc.mainnet.chain.robinhood.com (send a User-Agent header, about 10 calls per batch or it rate-limits) |
| Transfer validator | Limit Break `0x721c008f…42e3` (OpenSea royalty enforcement). Direct wallet transfers work. Some operator contracts revert. |

**Launch details (13 Nov 2026):** Team stage of 13 mints (Claysons #1 to #13), then an Allowlist stage at 3 per wallet for 2,103 wallets (`launch/allowlist/claysons-wl-holders.csv`). It sold out.

**Holders:** 615 on 15 Nov, 510 on 25 Nov, 476 on 29 Nov. Snapshots are in `holders/`.

**Superseded, ignore:** the old Remix contracts (0xBCB9…48B6, 0xd354…7d88), the old Netlify mint page and the friend render kits.

---

## 3. George's standing rules (the new assistant must follow these)

### How George likes to work
- George decides; give one clear recommendation instead of a long list of options.
- **Always quote the Gemini cost before spending.** Ask first for anything over about $2. Trust George's billing screen over estimates. Credits ran out (HTTP 402) many times, so work in small, confirmed batches.
- Fix only the pieces George names. Don't run whole-collection scans that lead to batch offers unless he asks.
- **Never post, list or send anything for George.** He posts on X and does OpenSea himself. Draft copy; he publishes.
- Show before/after images for art changes. Wait for his "perfect" or "much better" before treating something as final.
- When George says "pause", stop that work completely until he says resume.
- Plain, friendly language. George is the owner, not a programmer.

### Art and IP rules (very important; takedown risk)
- **Everything is original.** Never copy another NFT collection, and never draw an ape.
- **Horror homages only, never copies.** Never use the names, signature looks or logos of film characters: no Jason chevrons or the Jason name, Michael Myers, Ghostface, Chucky, Leatherface, Freddy, Pinhead/Hellraiser, Jigsaw/Billy, Pennywise, Joker, Art the Clown, Candyman, Us, Jeepers Creepers, Annabelle, Samara, M3GAN, Tiffany, Pearl, Valak, Resident Evil (Umbrella, Tyrant, Nemesis), Evil Dead's Necronomicon, Patrick Bateman, Pokémon, Slipknot band masks and so on.
- **No real brand logos** (designer-bag homages use our own patterns). **No text or lettering in the art.** One exception: the "TICKETS" sign on the Killer Circus booth stays.
- Never a child in a violent or sexualised context. Women are adults; wording like "adult woman, modest dress" avoids Gemini refusals.

### The Clayson look
- 3D claymation: matte plasticine, studio light, pressed-clay backdrop. The finish target is George's "peak clay" bull PFPs (finish only, never the bulls or ClayStop branding).
- Head turned about **45° to the viewer's right**. Keep George's original lumpy silhouette.
- Framing: mid-thigh up, torso and head. **No legs or feet.**
- Held weapon in the **right fist in front of the chest, knuckles to the viewer**. Exceptions: chainsaws, spears, pitchforks, shovels and saw weed whackers may be two-handed. Twin pistols on the clowns.
- **Free hand is never limp.** It holds an Off Hand item (a rusty hook prosthetic, a weapon on the shoulder, a book, and so on) or is a curled claw.
- Hands match the face's skin tone.
- No long hair; short female hair only. Skull heads have no ears. Doll and porcelain masks cover the eyes. Caps and hats sit on a normal skull with no bulging cranium. Never any hat or hood on a Cone Skull.
- Fish Hook means ONE single hook. Hollow Grey Face means empty sockets.
- **Final-finish recipe:** after any Gemini edit, run the local "clay polish" (`launch/polish-preview/polish.py`). Chained edits go soft, so for small fixes composite one edit onto the original.

---

## 4. Collection breakdown (published, final)

**Tiers:** Common 464, Uncommon 400, Rare 293, Epic 130, Legendary 1/1 13 (total 1,300).

**Published trait categories (OpenSea CSV columns):** Tier, Type, Body, Head, Skin, Hair, Face, Head Detail, Weapon, Off Hand, Gear, Backpack, Clothing, Backdrop, Splatter. Legendaries show "1 of 1" for each trait.

**The current, correct metadata file is** `launch/post-reveal-audit-2026-11-25/claysons-traits-fixed.csv` (in the zip as `metadata/claysons-traits-CURRENT.csv`). It uses Windows (CRLF) line endings, so keep them when editing.

**Women:** about 416 female Claysons (around 32%). 118 that were listed as women but drawn as men were redrawn as women on 25 Nov.

### The 13 Legendary 1/1s (current token IDs)

| Token | Name | Short description |
|---|---|---|
| #1 | Old Gilded | Hulking cyborg brute, full gold goalie mask (no chevrons), blue-flame chrome machete, chrome axe, twin air tanks, space shuttle (team wallet) |
| #3 | Diamond Wraith | Black hooded cloak, yelling diamond skull, bloody chrome knife, flip phone (team wallet; George said keep as is) |
| #13 | The Sleeper Below | (team wallet) |
| #69 | Scorched Doll | Burned killer toy doll, rust-brown dungarees and cream turtleneck, holds "The Book of the Dead", Toy Store After Hours backdrop |
| #408 | The Retro Slasher | Retro-toy look: purple beanie, half mask with dots, tattered purple jumpsuit, gold chains, gold machete and axe, pixel cabin |
| #435 | The Prom Queen | Bloody telekinetic prom queen |
| #451 | The Overseer | Adult woman AI hologram villainess, red light, laser lattice, Digital Soul Prison backdrop. Also the narrator of the campfire story. |
| #535 | The Grieving Mother | Golden-brown curls, powder-blue sweater, Book of the Dead |
| #656 | Madame Mortis | Goth femme fatale, blade nails, white lace gown |
| #706 | The Harvester | Backwoods chainsaw butcher, patchwork hide mask, leather apron |
| #721 | The Collector | Your own figure: mask-ball ("Clayson Master Ball") and golden axe, collector's pin vest |
| #1054 | The Trial Puppet | Female puppet on a red tricycle, Static Tape backdrop |
| #1300 | The Night Broker | 80s Wall Street killer, pinstripe suit under a bloody raincoat, chrome sledge-axe, penthouse skyline (your wallet minted the last one) |

The CSV description says the creator's wallets hold Legendary #1, #3 and #13.

### Signature trait families (details in `collection/TRAITS-current.md` and `ai-pipeline/RARITY-v2.md`)
Masks (hockey half-masks in Rusted, Gold and Chrome, burlap and pig masks, gas masks in 3 styles, Weeping Four-Eye, nail-studded, Carved Ear-to-Ear Grin and more), scene backdrops (Killer Circus, Insane Asylum, Jail Cell, Meat Freezer, Blood Moon woods, Chapel Altar, Specimen Tank Lab and others), blade finishes (Rusted, Bloody, Clean, Chrome, Gold), Off Hand hooks (Rusty, Steel, Bloody, Gold, Chrome), Blade Nails for women (Bloody, Gold, Chrome, Diamond), zombie skins, lab mutations, ritual-order robes, puzzle boxes, neck chains, backpacks (including 3 one-off designer bags), Body builds (Big Boy, Uber, Feminine Slender, Lunch Lady) and the Splatter levels (Light, Mild, Wild, Crazy, Slaughter).

---

## 5. How the art was made (render pipeline)

1. **Traits to prompts:** Python scripts in the repo (`generator/v2.py`, `generator/prompts.py`) build every token's traits and an image prompt. `generator/locked_attrs.json` freezes the final traits.
2. **Images:** **Google Gemini image models** on George's own Gemini API key and credits, sent through the **Gemini Batch API** for about 50% savings (`generator/batch_generate.py submit / poll / status`). Models used: gemini-3-pro-image (best), gemini-3.1-flash-image (cheap edits), gemini-2.5-flash-image. Image edits cost about $0.04 to $0.14 each; batch renders about $0.07.
3. **Reference images:** George's master reference and mask references (`clay-test/` in the zip).
4. **Post-processing:** splatter overlay on plain backdrops (`generator/splatter.py`), then the clay polish pass.
5. **Export:** `generator/opensea_csv.py` builds the OpenSea CSV and images, with token swaps applied (team Legendaries moved to #1, #3, #13, #1300, and so on).
6. **QA:** full visual scans for extra arms, weapons not gripped, wrong facing, masks off the face, text in the art, scale and style drift. Vision scans: set thinking low or off, or the cost multiplies.

**Lessons learned**
- Gemini refuses some prompts (PROHIBITED_CONTENT). Soften words like "victims" or "cruel".
- "Rotate" edits don't work; a 2x2 turnaround sheet does.
- The shared project folder silently dropped files over about 500 MB, so keep zips under 400 MB and verify checksums.
- Your Gemini key has image, music (Lyria) and voice (TTS) models, but **no Veo video**.

**A new assistant will need its own access to your Gemini API key.** The old one was stored inside this Claude environment and is not in this backup. Create or copy your key in Google AI Studio (aistudio.google.com) and give it to the new tool's secret settings. Never paste it into chat or into GitHub.

---

## 6. Where the art files live

| What | Where |
|---|---|
| Final 1,300 full-size PNGs (reveal) | Claude project files `launch/export-2026-11-18/` (8 zips of about 270 MB each, plus SHA256SUMS.txt and UPLOAD-CHECKLIST.md). **Download these before you lose access.** |
| Post-reveal fixes (184 edited images) | `launch/post-reveal-audit-2026-11-25/claysons-edits-FINAL-184.zip` (302 MB). These replace the matching reveal images. |
| Copy of all 1,300 (512px) | GitHub repo, branch `claude/project-thread-ii3b5r`, folder `docs/art/N.jpg`. Also live at claysons.xyz/art/N.jpg. |
| Small-image zip | `launch/export-2026-11-18/claysons-images-small.zip` (75 MB) |
| Mosaic and preview sheets | `ai-pipeline/completed/sheets-all-1300/` and `collection/` |
| The art is on OpenSea too | Each token's image on opensea.io/collection/claysons |

The full-size zips are too big for this backup zip (about 2.4 GB). Download them from the project files panel separately.

---

## 7. Reveal and marketing done

- **Pre-reveal video** (VHS silhouette loop): `prereveal/prereveal.mp4`
- **Reveal:** clean art PNGs uploaded through OpenSea Studio CSV, with no video. Completed around 20 Nov.
- **VHS reveal clips:** 13-second static pop-scare clips for every token, made as social content. The zips were deleted to save space; rebuild for free with `launch/vhs-reveal/vhs_reveal13.py`.
- **Reveal content:** "The reveal is happening" lake trailer, door breakthrough video, sneak peeks, tier graphics, "I know what you minted" (`launch/reveal-content/`)
- **Campfire story voiceover** narrated by The Overseer (Gemini TTS, voice Achernar): `launch/reveal-content/campfire-story/`
- **Artist #1301:** your personal clay cat artist piece, NOT part of the collection and never on chain (`artist-1301/`)
- **Black Friday 2026** (27 to 30 Nov): 4 approved graphics and X post copy (`launch/black-friday/`, `black-friday/`)
- **Brand (1 Dec):** CLAYSONS matte clay wordmark plus a "C" icon with hockey-mask eyes, on black. Files in `brand/`. OpenSea and X are updated.
- **Trait explorer** (mobile browse page): https://claude.ai/artifact/PQE3u5jATfLJthDe8nDGx1 (a Claude page, which may disappear with this account). The rebuild kit is in `explorer/`.

---

## 8. Holiday Nightmare Box and Christmas drop

- **The Nightmare Box** is a holiday gift for holders. The final design is a **lavender box wrapped in chains with a padlock**, spinning counterclockwise in 3D. It was built from George's Hunyuan3D mesh, painted with Gemini and rendered in Blender. Files: `holiday-box/redesign/nightmare-box-lavender-spin-13s.mp4 / .gif / -transparent.webm` plus a transparent still.
- **Box rule (George, 29 Nov):** every holder with **3 or more** Claysons gets **1 Nightmare Box per 3 held**, plus **1 Special Box per 7 held**. For example, 14 held gets 4 + 2.
- **Latest tally** (on-chain, 29 Nov, 476 holders): 73 wallets qualify, for **171 Nightmare + 45 Special = 216 boxes** including your team wallets. File: `holders/box-tally-2026-11-29.csv`. **Re-run the snapshot right before the airdrop**, because holders change.
- Airdrop tip: send directly from the owner wallet (direct transfers pass the validator). Check which wallet owns a token before sending. The #396 send failed because the app signed with the wrong wallet.
- On the website: the Nightmare Box is the **striped** box (no tentacles) and the Special Box is the **lavender** box.

---

## 9. claysons.xyz: the interactive clay cabin game

**Live** at https://claysons.xyz. The source is the repo branch `claude/project-thread-ii3b5r`, published from the `docs/` folder by GitHub Pages. The working copy is `site/world/`; after every change run `site/tools/sync_docs.sh`, commit and push. When replacing an image, keep the name and bump `?v=N` in the page, or visitors see old cached art.

**Style:** #721-style lavender layered relief clay, a puffy clay UI (Fredoka font), warm candlelit interiors, a dark decrepit cabin, stop-motion movement at 12 poses per second, and snow from 1 Dec to 6 Jan. Scenes follow the visitor's time of day (dawn, day, dusk, night).

**World map (George's geography rule):** a cabin by a lake. Facing the cabin, the **right trail goes to the woods** (the lake is on the player's left) and the **left trail goes through dead trees to the art studio**. Every lakeside view must match where it stands. The camp and the reeds see the **back** of the cabin.

**Rooms and features:**
- **Living room:** the rug lifts to show angry clay eyes, a goalie mask above the boarded back door, the artist's portrait (flip it for his bio), and a peephole view of the lake and dock.
- **Peddler's room:** "Roll the Bones" 3D clay dice (13 rolls a day), roulette (13 spins a day) and the box check-in.
- **Christmas tree room:** opening boxes needs keys. Off it is the **parlour**, with detective spots and a daily advent door.
- **Haunted 90s TV and VCR:** power button; channel 00 is "Clay Market" with the last live sales from the chain; channel 3 plays the VCR (pick your tape and see your Clayson); 8 clay infomercials; channel 13 is a 50-question horror quiz.
- **Live chain data:** owners.json, new-sale toasts site-wide.
- **Karma:** good and bad karma. Careful searches give good, rough ones give bad. 13 bad karma means death. 7 hidden clay pumpkins wipe bad karma.
- **Lake:** closed with a chain, padlock and "LAKE IS CLOSED" sign; the sign comes down automatically on **2 Jan 2027**. Lore: after the holidays the Clayson sinks to the lake bottom until **Friday 13 Aug 2027** (dock countdown).
- **Krampus** (original folklore goat-demon) is the killer. He creeps closer across the lake as you find clues and bad karma grows.
- **Final fight:** the Legendary **Blue Flame Machete**, 13 hits against Krampus.
- **Music:** Lyria themes outside and inside.

**Current story order (live 2 to 3 Dec):**
1. Cabin intro card: the artist and his clays, missing for a month (backstory only, no waiting).
2. Woods: "The woodshed" in the clearing; pull the axe from the chopping block.
3. Left trail: the art studio is boarded shut. Chop in with the axe and find the artist's body (hatchet in the head; weekly murder mystery with 4 weapon versions, 13 searches, resets Fridays).
4. Only after the body: the keys open. Key 1 is the porch (Nightmare Box key, hidden at the mask spot); Key 2 is the woods hollow log via the scarecrow hunt (lake key); Key 3 is the detective after winning the case with 10+ good karma (Special Box key). The trail back to the woods and the 3-turn cobblestone path tree open too.
5. **Endings:** (1) 99%+ story plus 3 keys plus 13 good karma at the dock means the machete fight with Krampus; (2) under 99% at the dock gives a one-time chance gift box (in-game items only); (3) 13 bad karma means death, and the text names your wrong turns.

**Never promise real prizes in the game.** Karma and items live in the visitor's browser only.

---

## 10. Open items (where we stopped)

1. **Wallet log Google Sheet:** pending George. Note: George lost access to the Gmail account tied to the old Claude account (3 Dec), so use a different Google account for this sheet. The site is ready to log check-ins (wallet, where, held, karma, keys) to a Google Sheet, but needs your **Apps Script "/exec" web-app URL**. Steps: open a Google Sheet, go to Extensions, then Apps Script, paste `website/checkin/claysons-checkins.gs` (in the zip), Deploy as a Web app (Anyone), copy the /exec URL, then set `CHECKIN_URL` in the site's page.html and sync, commit and push.
2. **Stop-motion sitcom-intro parody** ("Bad Friends"-style 90s intro starring the Legendaries): **paused and waiting on you.** 19 front A-pose images are done (`intro-parody/for-3d/`, also on your Mac at `~/Desktop/CLAYSON_FINAL/intro-for-3d/`). The Overseer test shot is done end to end. **Owed:** 18 more Hunyuan3D-2.1 .glb meshes from you, then paint, rig, pose, sets, song (Lyria about $1) and the final edit. Plan: https://claude.ai/artifact/Ax4eP9h7VeFL1EEYTP1f35. Scripts: `intro-parody/source/`.
3. **Krampus 3D:** you were choosing preview A or B (`website/krampus/`).
4. **Christmas airdrop:** re-snapshot holders, then send boxes (needs the box contract address and which app you'll use).
5. **IPFS pinning of the art and per-token pages** (claysons.xyz/clayson/N): offered, not started. Pinata is connected.
6. **Smaller site questions:** move the "Under the tree" hiding spot off the fireplace; clay trees in the open-lake images (about $0.28).
7. **Phase 2 ideas for Friday 13 Aug 2027:** holder drop, Legendary lore, claymation shorts, figurines, burn/merge mutation, Halloween 2027, merch, IRL masks for holders around the Slipknot SF show on 15 Aug 2027 (our original masks only, no band names), 3 body models per gender.
8. **Website docs/art numbering check:** an earlier note flagged that docs/art might not match the published swaps for #69/#96 and #721/#1300. Spot-check those 4 on claysons.xyz.

---

## 11. What's in the backup zip

| Folder | Contents |
|---|---|
| `CLAYSONS-HANDOFF.md` | This file |
| `assistant-notes/` | The previous assistant's full project memory (17 notes with every decision, date and gotcha). Give these to the new assistant. |
| `metadata/` | Current OpenSea CSV, the reveal CSV, the metadata change log, the trait spreadsheet, RARITY and TRAITS docs, allowlist |
| `holders/` | Holder snapshots, box tally, airdrop lists, your wallet lists |
| `brand/` | Logo, icon, title, OG image |
| `references/` | Your clay master references (the look every render matched) |
| `prompts/` | All 1,300 image prompts (prompts-1300.csv) |
| `marketing/` | Black Friday graphics and copy, reveal post copy, pre-reveal still, banners, 1/1 lineup |
| `holiday-box/` | Final lavender Nightmare Box spin and still |
| `website/` | Check-in Apps Script, trivia, music, Krampus previews, the site deploy zip |
| `intro-parody/` | Plan notes and source scripts |
| `explorer/` | Trait explorer rebuild kit |
| `code/` | A snapshot of the whole GitHub repo source (generator, site, tools), without the bulk art |

---

## 12. GitHub repo map (georgexmeta/SBN13thNFT)

| Branch | What it holds |
|---|---|
| `claude/project-thread-ii3b5r` | **Most complete.** The live website (docs/ = claysons.xyz, site/world, site/tools), plus the full generator. |
| `claude/project-thread-37fc1c` | Default branch: the art generator and pipeline (generator/, output/ manifests). |
| `claude/project-thread-9tnou9` | Reveal token swaps (#69/#96) |
| `claude/project-thread-fmtbpc` | Trait explorer build script |
| `claude/project-thread-gou0e9` | Pre-reveal video scripts |
| `claude/project-thread-rlt8a7` | This handoff (`HANDOFF/` folder) |

No branch holds passwords, private keys or API keys.

---

## 13. Timeline

- **12 Nov:** concept, 2D cartoon generator, then the switch to 3D claymation. George's Gemini references became the master look. Pre-reveal video approved.
- **13 Nov:** OpenSea Studio drop on Robinhood Chain. **Minted out.**
- **14 to 16 Nov:** traits expanded (women, clowns, lab experiments, ritual order, scene backdrops and more), 13 Legendaries finalised, all 1,300 rendered with Gemini Batch.
- **17 to 19 Nov:** QA of all 1,300, one-by-one review with George, tier names finalised, clay polish, final lock export.
- **20 Nov:** **reveal** (clean PNGs), VHS clips and trailers, campfire story.
- **24 to 26 Nov:** Nightmare Box 3D gift, Black Friday promo, post-reveal audit (90 trait fixes, 118 women redrawn, arm and weapon fixes, 184 final edits).
- **26 Nov to 3 Dec:** claysons.xyz cabin world. Domain bought 28 Nov and live the same day; then TV, dice, karma, mystery, keys, Krampus, snow, endings and the story order.
- **29 Nov:** Christmas box tally (216 boxes); sitcom intro parody started, then paused.
- **1 Dec:** new brand logo and icon.
- **3 Dec:** this handoff.
