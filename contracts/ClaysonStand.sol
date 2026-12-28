// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Claysons lemonade stand: anyone can mint one sealed Nightmare Box (George 2026-12-26: "its free for Clayson holders, but if you don't own any
// Claysons the box will be $5"). Holders show a Clayson and pay nothing; each Clayson is good for one free box, so it can't be passed around for more.
// Everyone else pays `price` in ETH, which goes straight to `payout` in the same transaction. The stand never holds any money.
//
// ClaysonBoxes only takes mints from one address, its minter, and ClaysonUpgrades only mints to listed wallets. So the stand sits between the two:
//   * ClaysonBoxes.setMinter(stand)     the stand mints the public's boxes
//   * ClaysonUpgrades.setBoxes(stand)   listed holders' sealed mints and everyone's reveals pass straight through the stand, unchanged
// Neither live contract is replaced, and stand boxes are ordinary Claysons Gift Boxes: same collection, same picture, opened at the dock the same way.
//
// Limits (George 2026-12-26: "Stand stays open until we have completed 130 1.5 Claysons so boxes remain unlimited but masks do not"):
//   * boxes: one per wallet, no total. The stand closes by itself once every mask is spoken for.
//   * masks: C1.5s never go over `cap` through a box. ClaysonUpgrades burns a box here while opening it, and the stand refuses that burn when
//     C1.5s minted + promised prizes not yet claimed have reached `cap`. A refused opening costs nothing: the box stays sealed in its wallet.
//   * ClaysonUpgrades.mintUpgrade (listed holders minting a gift straight onto a Clayson) doesn't touch boxes, so the stand can't stop it. It only
//     works inside ClaysonUpgrades' mint window, so the 130 is certain as long as that window stays shut, or everything still mintable is `promised`.
//   * The story level is a number the site sends to ClaysonUpgrades, so the key, the games and the odds they set are enforced by the site only.
//
// What's inside a box is rolled by ClaysonUpgrades from the box's recorded wallet. Stand boxes record a made-up address instead of the minter's, so
// nobody can prepare wallets in advance that would get a mask. This chain has no secure randomness: a determined person can still simulate a mint.
//
// To take the stand away for good: ClaysonBoxes.setMinter(<ClaysonUpgrades>) and ClaysonUpgrades.setBoxes(<ClaysonBoxes>).

interface IGiftBoxes {
    function mint(address to, address wallet, uint8 kind, uint8 index) external returns (uint256);
    function burn(uint256 id) external;
    function ownerOf(uint256 id) external view returns (address);
    function boxOf(uint256 id) external view returns (address wallet, uint8 kind, uint8 index);
    function minted() external view returns (uint256);
    function minter() external view returns (address);
}

interface IUpgrades {
    function totalSupply() external view returns (uint256);
    function used(bytes32 key) external view returns (bool);
    function boxes() external view returns (address);
    function holderOf(uint256 tokenId) external view returns (address);   // the owner, or whoever staked it
}

contract ClaysonStand {
    IGiftBoxes public immutable boxes;
    IUpgrades public immutable upgrades;
    address public owner;
    bool public paused;
    uint64 public opensAt;                   // unix seconds
    uint64 public closesAt;                  // unix seconds; 0 = no closing time
    uint256 public cap;                      // most C1.5s there can be
    uint256 public poured;                   // boxes given out by the stand
    uint256 public price;                    // wei, for wallets without a Clayson to show
    address payable public payout;           // where payments go
    mapping(address => bool) public served;  // one box per wallet
    mapping(uint256 => bool) public claysonUsed; // Claysons that already got their free box
    bytes32[] public promised;               // keccak(wallet, kind, index) of prizes that must stay available, as in ClaysonUpgrades.used

    event Poured(uint256 indexed boxId, address indexed wallet, uint256 claysonId, uint256 paid);   // claysonId is 0 for a paid box

    modifier onlyOwner() { require(msg.sender == owner, "not the owner"); _; }
    modifier onlyUpgrades() { require(msg.sender == address(upgrades), "only ClaysonUpgrades"); _; }

    constructor(address upgrades_, address boxes_, uint256 cap_, uint64 opensAt_, uint64 closesAt_, uint256 price_, address payable payout_, bytes32[] memory promised_) {
        require(price_ > 0 && payout_ != address(0), "bad price or payout");
        owner = msg.sender;
        upgrades = IUpgrades(upgrades_);
        boxes = IGiftBoxes(boxes_);
        cap = cap_;
        opensAt = opensAt_;
        closesAt = closesAt_;
        price = price_;
        payout = payout_;
        promised = promised_;
    }

    // ---- the public ----

    /// Free for holders: show a Clayson you hold (or staked) that hasn't been used for a free box yet.
    function mintFree(uint256 claysonId) external returns (uint256) {
        require(!claysonUsed[claysonId], "Clayson already used");
        require(upgrades.holderOf(claysonId) == msg.sender, "not your Clayson");
        claysonUsed[claysonId] = true;
        return _pour(claysonId);
    }

    /// For everyone else: send exactly `price`.
    function mintPaid() external payable returns (uint256 boxId) {
        require(msg.value == price, "wrong price");
        boxId = _pour(0);
        (bool ok, ) = payout.call{value: msg.value}("");
        require(ok, "payment failed");
    }

    function _pour(uint256 claysonId) internal returns (uint256 boxId) {
        require(msg.sender == tx.origin, "wallets only");
        require(isOpen(), "stand closed");
        require(!served[msg.sender], "one per wallet");
        require(masksLeft() > 0, "all gone");
        served[msg.sender] = true;
        poured++;
        address label = address(uint160(uint256(keccak256(abi.encodePacked(blockhash(block.number - 1), block.timestamp, msg.sender, boxes.minted())))));
        boxId = boxes.mint(msg.sender, label, 0, 0);
        emit Poured(boxId, msg.sender, claysonId, msg.value);
    }

    /// The first of `ids` that gets `wallet` a free box, or 0 if none does.
    function freeClayson(address wallet, uint256[] calldata ids) external view returns (uint256) {
        for (uint256 i = 0; i < ids.length; i++) {
            if (claysonUsed[ids[i]]) continue;
            try upgrades.holderOf(ids[i]) returns (address h) { if (h == wallet) return ids[i]; } catch {}
        }
        return 0;
    }

    /// Open means wired up to both contracts, not paused, and between opening and closing time (if any).
    function isOpen() public view returns (bool) {
        return !paused && block.timestamp >= opensAt && (closesAt == 0 || block.timestamp <= closesAt) && boxes.minter() == address(this) && upgrades.boxes() == address(this);
    }

    /// Masks that boxes can still turn into.
    function masksLeft() public view returns (uint256) {
        uint256 taken = upgrades.totalSupply() + heldBack();
        return taken >= cap ? 0 : cap - taken;
    }

    /// Promised prizes that haven't been claimed yet. Each one stops counting as soon as its holder mints it.
    function heldBack() public view returns (uint256 n) {
        for (uint256 i = 0; i < promised.length; i++) if (!upgrades.used(promised[i])) n++;
    }

    // ---- passing through for ClaysonUpgrades (its `boxes` contract is this one) ----

    function mint(address to, address wallet, uint8 kind, uint8 index) external onlyUpgrades returns (uint256) { return boxes.mint(to, wallet, kind, index); }
    /// A box is burned here while it's being opened. Refused once every mask is spoken for, which undoes the whole opening.
    function burn(uint256 id) external onlyUpgrades {
        require(masksLeft() > 0, "every mask is taken");
        boxes.burn(id);
    }
    function ownerOf(uint256 id) external view returns (address) { return boxes.ownerOf(id); }
    function boxOf(uint256 id) external view returns (address wallet, uint8 kind, uint8 index) { return boxes.boxOf(id); }

    // ---- owner ----

    function setPaused(bool p) external onlyOwner { paused = p; }
    function setHours(uint64 opens, uint64 closes) external onlyOwner { opensAt = opens; closesAt = closes; }
    function setPrice(uint256 p) external onlyOwner { require(p > 0, "no price"); price = p; }
    function setPayout(address payable a) external onlyOwner { require(a != address(0), "no payout"); payout = a; }
    function setCap(uint256 c) external onlyOwner { cap = c; }
    function setPromised(bytes32[] calldata keys) external onlyOwner { promised = keys; }
    function setOwner(address o) external onlyOwner { require(o != address(0), "no owner"); owner = o; }
}
