// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Claysons gift upgrades: a holder mints the gift from one of their Xmas boxes onto the Clayson they choose.
//
// How a gift is decided (the same maths runs on claysons.xyz, so the shelf and the chain always agree):
//   h    = sha256(seed ‖ wallet ‖ kind ‖ index)       kind 0 = Nightmare Box, 1 = Special Box; index = 0 for the wallet's first box of that kind
//   tier = first 4 bytes of h, mod the total of the box's odds for the tiers the player's story gate allows, walked through those odds
//   gift = next 4 bytes of h, mod the size of that tier's pool (falling to a lower allowed tier if the pool is empty)
// Story gates (George 2026-12-21): 0 = under 70% of the story (cat parts or gold, cat parts 3x as likely), 1 = 70-91% (cat parts or gold),
// 2 = 92% and up or Krampus beaten (cat parts, gold or platinum). Story progress lives in the player's browser, so the gate is passed in by
// the site when minting and can't be checked on chain: a player who edits their browser could claim gate 2.
// The seed is the block hash of the Dec 24 snapshot block, so nobody (George included) can pick it, and reopening a box always gives the same gift.
//
// Rules (George 2026-12-21):
//   * one upgrade per gift: every (wallet, box kind, box index) can be minted once
//   * cat parts (the four severed cat heads and Schrodinger's Cat) are booby traps and can't be minted
//   * each Clayson has one slot per upgrade type (mask, weapon, hand, legendary), so it can't wear two masks
//   * gifts marked commonOnly (none right now; the Golden Clay was) only go on Common Claysons, and a Clayson made Legendary is no longer Common
//
// Box allocations (wallet -> Nightmare count, Special count) are a Merkle root built by tools/upgrades.js from the frozen snapshot.
// The live Claysons contract is not touched: this contract only reads ownerOf. George renders the new art from the Upgraded events
// (tools/upgrades.js pending) and updates the token's metadata.
// Deploy from Remix on Robinhood Chain (chain ID 4663) with the Claysons address 0xebeea5e9b5483d53df59da10dd753ee5a33baa19.

import "@openzeppelin/contracts@5.0.2/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts@5.0.2/token/common/ERC2981.sol";
import "@openzeppelin/contracts@5.0.2/access/Ownable.sol";
import "@openzeppelin/contracts@5.0.2/utils/cryptography/MerkleProof.sol";

interface IClaysons {
    function ownerOf(uint256 tokenId) external view returns (address);
}

interface IClaysonBoxes {
    function mint(address to, address wallet, uint8 kind, uint8 index) external returns (uint256);
    function burn(uint256 id) external;
    function ownerOf(uint256 id) external view returns (address);
    function boxOf(uint256 id) external view returns (address wallet, uint8 kind, uint8 index);
}

interface IClaysonVault {
    function stakerOf(uint256 tokenId) external view returns (address);   // address(0) when not staked
}

/// Claysons C1.5: every mint creates a new token in the C1.5 collection, the holder's chosen Clayson wearing the mask from their box.
/// The original Clayson is untouched and stays in their wallet; the C1.5 token records which Clayson and which gift it came from.
contract ClaysonUpgrades is ERC721, ERC2981, Ownable {
    uint8 public constant SLOT_MASK = 0;
    uint8 public constant SLOT_WEAPON = 1;
    uint8 public constant SLOT_HAND = 2;
    uint8 public constant SLOT_LEGEND = 3;
    uint8 public constant BOOBY_TRAP = 255;     // cat parts: no slot, never minted

    struct Gift {
        uint8 tier;        // 0 common .. 4 legendary
        uint8 box;         // 0 either box, 1 Nightmare only, 2 Special only
        uint8 slot;        // SLOT_* or BOOBY_TRAP
        bool commonOnly;   // only fits a Common Clayson
    }

    IClaysons public immutable claysons;
    Gift[] public gifts;                         // same order as GIFTS13 on claysons.xyz
    uint16[5][2] public odds;                    // [kind][tier], set from ODDS on the site
    uint8[3] public gateTiers;                   // per story gate: bitmask of allowed tiers (bit t = tier t)
    uint8[3] public gateCatX;                    // per story gate: multiplier on the cat-parts (tier 0) odds
    mapping(address => bool) public alwaysMask;  // George 2026-12-22: his team and personal wallets' boxes always hold a mask (top gate, no cat parts)
    bytes32 public root;                         // Merkle root of (wallet, nightmare, special)
    bytes32 public seed;                         // block hash of the snapshot block
    bool public open;                            // upgrades can be minted (also only inside the mint window, if one is set)
    uint64 public mintFrom;                      // George 2026-12-22: Christmas Day 12:15 AM to 11:59 PM Pacific (setWindow; 0 = no limit)
    uint64 public mintUntil;
    bool public tableLocked;                     // gifts and odds can no longer change
    address public vault;                        // hard-staking vault: its stakers can upgrade the Claysons they staked
    IClaysonBoxes public boxes;                  // sealed gift boxes minted as NFTs (ClaysonBoxes)
    bool public revealOpen;                      // sealed boxes can be revealed

    mapping(bytes32 => bool) public used;                        // keccak(wallet, kind, index) => minted
    mapping(uint256 => mapping(uint8 => uint8)) internal fitted; // tokenId => slot => gift id + 1
    uint256[6] public commons;                                   // bitmap of Common token IDs (1..1300)

    struct C15 { uint16 clayson; uint8 gift; }
    mapping(uint256 => C15) public c15;          // C1.5 token id => the Clayson it was made from and the gift it wears
    uint256 public totalSupply;
    string private baseURI;                      // ipfs://<CID>/ or https://claysons.xyz/c15/, + <id>.json
    string private contractMeta;

    event Upgraded(uint256 indexed tokenId, uint8 indexed gift, uint8 slot, address indexed wallet, uint8 kind, uint8 index, uint256 c15Id);
    event Round(bytes32 root, bytes32 seed);
    event BoxMinted(uint256 indexed boxId, address indexed wallet, uint8 kind, uint8 index);
    event BoxRevealed(uint256 indexed boxId, uint8 indexed gift, uint256 tokenId, uint256 c15Id);   // tokenId and c15Id are 0 for cat parts

    constructor(address claysons_, string memory baseURI_, address royaltyReceiver, uint96 royaltyBps)
        ERC721("Claysons C1.5", "CLAY15") Ownable(msg.sender)
    {
        claysons = IClaysons(claysons_);
        baseURI = baseURI_;
        _setDefaultRoyalty(royaltyReceiver, royaltyBps);   // 1000 = 10%, same as Claysons
        // The gift table and odds are loaded from claysons.xyz with setGifts and setOdds (tools/upgrades.js table prints the calls),
        // then frozen with lockTable before the boxes open.
    }

    // ---- minting ----

    /// Mint the gift in box `index` of `kind` (0 Nightmare, 1 Special) onto Clayson `tokenId`.
    /// `nightmare`, `special` and `proof` come from upgrades.json on claysons.xyz.
    function mintUpgrade(uint256 tokenId, uint8 kind, uint8 index, uint8 gate, uint8 nightmare, uint8 special, bytes32[] calldata proof) external {
        bytes32 key = _claim(kind, index, nightmare, special, proof);
        require(gate < 3, "bad story gate");
        require(holderOf(tokenId) == msg.sender, "not your Clayson");
        uint8 id = rollGift(seed, msg.sender, kind, index, gate);
        require(gifts[id].slot != BOOBY_TRAP, "cat parts can't upgrade");
        used[key] = true;
        uint256 c15Id = _fit(tokenId, id);
        emit Upgraded(tokenId, id, gifts[id].slot, msg.sender, kind, index, c15Id);
    }

    /// Mint box `index` of `kind` as a sealed box NFT instead of opening it. It can be revealed later onto a Clayson (revealBox).
    function mintBox(uint8 kind, uint8 index, uint8 nightmare, uint8 special, bytes32[] calldata proof) external returns (uint256 boxId) {
        require(address(boxes) != address(0), "no boxes contract");
        bytes32 key = _claim(kind, index, nightmare, special, proof);
        used[key] = true;
        boxId = boxes.mint(msg.sender, msg.sender, kind, index);
        emit BoxMinted(boxId, msg.sender, kind, index);
    }

    /// Reveal a sealed box you hold. The opener's story gate sets the odds (same game rules as opening a box); a mask becomes a C1.5 of Clayson `tokenId`.
    /// Cat parts just burn the box and mint nothing (tokenId is ignored then).
    function revealBox(uint256 boxId, uint256 tokenId, uint8 gate) external {
        require(revealOpen && tableLocked, "reveals closed");
        require(gate < 3, "bad story gate");
        require(boxes.ownerOf(boxId) == msg.sender, "not your box");
        (address w, uint8 kind, uint8 index) = boxes.boxOf(boxId);
        // George 2026-12-22: the opener's own game decides: their story gate sets the odds, and only George's wallets always get a mask.
        uint8 id = _roll(seed, w, kind, index, gate, alwaysMask[msg.sender]);
        boxes.burn(boxId);
        if (gifts[id].slot == BOOBY_TRAP) { emit BoxRevealed(boxId, id, 0, 0); return; }
        require(holderOf(tokenId) == msg.sender, "not your Clayson");
        uint256 c15Id = _fit(tokenId, id);
        emit Upgraded(tokenId, id, gifts[id].slot, msg.sender, kind, index, c15Id);
        emit BoxRevealed(boxId, id, tokenId, c15Id);
    }

    // Checks shared by minting a gift and minting a sealed box; returns the box's key in `used`.
    function _claim(uint8 kind, uint8 index, uint8 nightmare, uint8 special, bytes32[] calldata proof) internal view returns (bytes32 key) {
        require(open && tableLocked, "upgrades closed");
        require(block.timestamp >= mintFrom && (mintUntil == 0 || block.timestamp <= mintUntil), "outside the mint window");
        require(kind < 2, "bad box kind");
        require(index < (kind == 0 ? nightmare : special), "no such box");
        require(MerkleProof.verifyCalldata(proof, root, leaf(msg.sender, nightmare, special)), "not in snapshot");
        key = keccak256(abi.encodePacked(msg.sender, kind, index));
        require(!used[key], "gift already used");
    }

    // Fit gift `id` onto Clayson `tokenId` and mint the C1.5 token for the caller.
    function _fit(uint256 tokenId, uint8 id) internal returns (uint256 c15Id) {
        Gift memory g = gifts[id];
        require(fitted[tokenId][g.slot] == 0, "slot already upgraded");
        if (g.commonOnly) require(isCommon(tokenId), "Common Claysons only");
        fitted[tokenId][g.slot] = id + 1;
        c15Id = ++totalSupply;
        c15[c15Id] = C15(uint16(tokenId), id);
        _safeMint(msg.sender, c15Id);
    }

    // ---- views ----

    /// Who may upgrade a Clayson: its owner, or whoever staked it if it sits in the staking vault.
    function holderOf(uint256 tokenId) public view returns (address) {
        address o = claysons.ownerOf(tokenId);
        if (o == vault && vault != address(0)) return IClaysonVault(vault).stakerOf(tokenId);
        return o;
    }

    function leaf(address wallet, uint8 nightmare, uint8 special) public pure returns (bytes32) {
        return keccak256(abi.encodePacked(wallet, nightmare, special));
    }

    function giftOf(address wallet, uint8 kind, uint8 index, uint8 gate) public view returns (uint8) {
        return rollGift(seed, wallet, kind, index, gate);
    }

    function rollGift(bytes32 seed_, address wallet, uint8 kind, uint8 index, uint8 gate) public view returns (uint8) {
        return _roll(seed_, wallet, kind, index, gate, alwaysMask[wallet]);
    }

    // team: the opener is one of George's wallets, so the box holds a mask (top gate without cat parts).
    function _roll(bytes32 seed_, address wallet, uint8 kind, uint8 index, uint8 gate, bool team) internal view returns (uint8) {
        bytes32 h = sha256(abi.encodePacked(seed_, wallet, kind, uint16(index)));
        uint8 allow = team ? gateTiers[2] & 0xFE : gateTiers[gate];
        uint256[5] memory w;
        uint256 total;
        for (uint256 t = 0; t < 5; t++) {
            if ((allow >> t) & 1 == 1) w[t] = t == 0 ? uint256(odds[kind][t]) * gateCatX[gate] : odds[kind][t];
            total += w[t];
        }
        require(total > 0, "no odds");
        uint256 r = uint32(bytes4(h)) % total;
        uint256 tier;
        for (tier = 0; tier < 4; tier++) {
            if (r < w[tier]) break;
            r -= w[tier];
        }
        uint256 pick = uint32(bytes4(h << 32));
        for (uint256 k = tier + 1; k > 0; k--) {
            if ((allow >> (k - 1)) & 1 == 0) continue;
            uint256 n = _pool(uint8(k - 1), kind, type(uint256).max);
            if (n > 0) return uint8(_pool(uint8(k - 1), kind, pick % n));
        }
        return 0;
    }

    function isCommon(uint256 tokenId) public view returns (bool) {
        if (tokenId == 0 || tokenId > 1536) return false;
        if (fitted[tokenId][SLOT_LEGEND] != 0) return false;
        return (commons[tokenId >> 8] >> (tokenId & 255)) & 1 == 1;
    }

    /// The gift id fitted in each slot of a Clayson (mask, weapon, hand, legendary), or -1 for an empty slot.
    function upgradesOf(uint256 tokenId) external view returns (int16[4] memory out) {
        for (uint8 s = 0; s < 4; s++) out[s] = int16(uint16(fitted[tokenId][s])) - 1;
    }

    function giftCount() external view returns (uint256) { return gifts.length; }

    function tokenURI(uint256 id) public view override returns (string memory) {
        _requireOwned(id);
        return string.concat(baseURI, Strings.toString(id), ".json");
    }
    function contractURI() external view returns (string memory) { return contractMeta; }
    function supportsInterface(bytes4 id) public view override(ERC721, ERC2981) returns (bool) { return super.supportsInterface(id); }

    // ---- owner ----

    function setRound(bytes32 root_, bytes32 seed_) external onlyOwner { root = root_; seed = seed_; emit Round(root_, seed_); }
    function setOpen(bool o) external onlyOwner { open = o; }
    /// Minting gifts and sealed boxes only works between these times (unix seconds). Christmas Day 2026: 1798186500, 1798271999.
    function setWindow(uint64 from, uint64 until) external onlyOwner { mintFrom = from; mintUntil = until; }
    function setVault(address v) external onlyOwner { vault = v; }
    function setBoxes(address b) external onlyOwner { boxes = IClaysonBoxes(b); }
    /// Sealed boxes can be revealed only while this is on (George: unopened gifts wait for Friday the 13th, Aug 2027).
    function setRevealOpen(bool o) external onlyOwner { revealOpen = o; }
    /// C1.5 metadata: each token's JSON (image = the fitted render, name "Claysons C1.5 #<id>", Clayson and mask traits) lives at baseURI<id>.json.
    function setBaseURI(string calldata u) external onlyOwner { baseURI = u; emit BatchMetadataUpdate(1, type(uint256).max); }
    function setContractURI(string calldata u) external onlyOwner { contractMeta = u; }
    function setRoyalty(address r, uint96 bps) external onlyOwner { _setDefaultRoyalty(r, bps); }

    event BatchMetadataUpdate(uint256 fromTokenId, uint256 toTokenId);   // EIP-4906, so OpenSea refreshes after new art
    function setCommons(uint256[6] calldata bits) external onlyOwner { commons = bits; }

    /// Replace the whole gift table, in the same order as GIFTS13 on the site. tools/upgrades.js table prints these four lists.
    function setGifts(uint8[] calldata tier, uint8[] calldata box, uint8[] calldata slot, bool[] calldata commonOnly) external onlyOwner {
        require(!tableLocked, "locked");
        require(tier.length == box.length && box.length == slot.length && slot.length == commonOnly.length, "length mismatch");
        delete gifts;
        for (uint256 i = 0; i < tier.length; i++) _gift(tier[i], box[i], slot[i], commonOnly[i]);
    }
    function setOdds(uint8 kind, uint16[5] calldata w) external onlyOwner { require(!tableLocked, "locked"); odds[kind] = w; }
    /// Story gates, from GATE on the site: allowed-tier bitmasks and cat-parts multipliers for gates 0, 1, 2.
    function setGates(uint8[3] calldata tiers, uint8[3] calldata catX) external onlyOwner { require(!tableLocked, "locked"); gateTiers = tiers; gateCatX = catX; }
    /// Wallets whose boxes always hold a mask, from CREATOR_WALLETS on the site (tools/upgrades.js table prints them).
    function setAlwaysMask(address[] calldata w, bool on) external onlyOwner { require(!tableLocked, "locked"); for (uint256 i = 0; i < w.length; i++) alwaysMask[w[i]] = on; }
    /// Freeze the gift table and odds before boxes open, so nobody's gift can change afterwards.
    function lockTable() external onlyOwner { require(gifts.length > 0, "no gifts"); tableLocked = true; }

    // ---- internal ----

    function _gift(uint8 tier, uint8 box, uint8 slot, bool commonOnly) internal {
        require(tier < 5 && box < 3 && (slot < 4 || slot == BOOBY_TRAP), "bad gift");
        gifts.push(Gift(tier, box, slot, commonOnly));
    }

    // With want == max: the pool size. Otherwise: the id of the want-th gift in the pool.
    function _pool(uint8 tier, uint8 kind, uint256 want) internal view returns (uint256) {
        uint256 n;
        for (uint256 i = 0; i < gifts.length; i++) {
            Gift memory g = gifts[i];
            if (g.tier != tier || (g.box != 0 && g.box != kind + 1)) continue;
            if (n == want) return i;
            n++;
        }
        return n;
    }
}
