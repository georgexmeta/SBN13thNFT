// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Claysons lemonade stand (George 2026-12-26: "free mint for public, if the public wants a box"): anyone can mint one sealed Nightmare Box for free.
//
// ClaysonBoxes only takes mints from one address, its minter, and ClaysonUpgrades only mints to listed wallets. So the stand sits between the two:
//   * ClaysonBoxes.setMinter(stand)     the stand mints the public's boxes
//   * ClaysonUpgrades.setBoxes(stand)   listed holders' sealed mints and everyone's reveals pass straight through the stand, unchanged
// Neither live contract is replaced, and stand boxes are ordinary Claysons Gift Boxes: same collection, same picture, opened at the dock the same way.
//
// Limits: one stand box per wallet, a closing time, and the round's cap. C1.5s minted + boxes still sealed + promised prizes not yet claimed never
// goes over `cap` because of the stand. A box that turns out to be cat parts is burned, so its spot comes back.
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
    function totalSupply() external view returns (uint256);
    function minter() external view returns (address);
}

interface IUpgrades {
    function totalSupply() external view returns (uint256);
    function used(bytes32 key) external view returns (bool);
    function boxes() external view returns (address);
}

contract ClaysonStand {
    IGiftBoxes public immutable boxes;
    IUpgrades public immutable upgrades;
    address public owner;
    bool public paused;
    uint64 public closesAt;                  // unix seconds; 0 = no closing time
    uint256 public cap;                      // most C1.5s there can be: minted + still sealed + held back
    uint256 public poured;                   // boxes given out by the stand
    mapping(address => bool) public served;  // one box per wallet
    bytes32[] public promised;               // keccak(wallet, kind, index) of prizes that must stay available, as in ClaysonUpgrades.used

    event Poured(uint256 indexed boxId, address indexed wallet);

    modifier onlyOwner() { require(msg.sender == owner, "not the owner"); _; }
    modifier onlyUpgrades() { require(msg.sender == address(upgrades), "only ClaysonUpgrades"); _; }

    constructor(address upgrades_, address boxes_, uint256 cap_, uint64 closesAt_, bytes32[] memory promised_) {
        owner = msg.sender;
        upgrades = IUpgrades(upgrades_);
        boxes = IGiftBoxes(boxes_);
        cap = cap_;
        closesAt = closesAt_;
        promised = promised_;
    }

    // ---- the public ----

    /// Mint one sealed Nightmare Box, free. One per wallet, while there are spots.
    function mintFree() external returns (uint256 boxId) {
        require(msg.sender == tx.origin, "wallets only");
        require(isOpen(), "stand closed");
        require(!served[msg.sender], "one per wallet");
        require(left() > 0, "all gone");
        served[msg.sender] = true;
        poured++;
        address label = address(uint160(uint256(keccak256(abi.encodePacked(blockhash(block.number - 1), block.timestamp, msg.sender, boxes.minted())))));
        boxId = boxes.mint(msg.sender, label, 0, 0);
        emit Poured(boxId, msg.sender);
    }

    /// Open means wired up to both contracts, not paused, and before closing time.
    function isOpen() public view returns (bool) {
        return !paused && (closesAt == 0 || block.timestamp <= closesAt) && boxes.minter() == address(this) && upgrades.boxes() == address(this);
    }

    /// Boxes the stand can still give out.
    function left() public view returns (uint256) {
        uint256 taken = upgrades.totalSupply() + boxes.totalSupply() + heldBack();
        return taken >= cap ? 0 : cap - taken;
    }

    /// Promised prizes that haven't been claimed yet. Each one stops counting as soon as its holder mints it.
    function heldBack() public view returns (uint256 n) {
        for (uint256 i = 0; i < promised.length; i++) if (!upgrades.used(promised[i])) n++;
    }

    // ---- passing through for ClaysonUpgrades (its `boxes` contract is this one) ----

    function mint(address to, address wallet, uint8 kind, uint8 index) external onlyUpgrades returns (uint256) { return boxes.mint(to, wallet, kind, index); }
    function burn(uint256 id) external onlyUpgrades { boxes.burn(id); }
    function ownerOf(uint256 id) external view returns (address) { return boxes.ownerOf(id); }
    function boxOf(uint256 id) external view returns (address wallet, uint8 kind, uint8 index) { return boxes.boxOf(id); }

    // ---- owner ----

    function setPaused(bool p) external onlyOwner { paused = p; }
    function setClosesAt(uint64 t) external onlyOwner { closesAt = t; }
    function setCap(uint256 c) external onlyOwner { cap = c; }
    function setPromised(bytes32[] calldata keys) external onlyOwner { promised = keys; }
    function setOwner(address o) external onlyOwner { require(o != address(0), "no owner"); owner = o; }
}
