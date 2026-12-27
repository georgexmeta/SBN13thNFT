// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Claysons mask shelf: a holder swaps the masks of two masked Claysons (C1.5s) they own (George 2026-12-27: "NOT amongst each others but the
// masks they already own").
//
// Both C1.5s must be in the wallet that sends the swap, and the masks change places in one transaction. There are no offers, fees or approvals, and
// the tokens never leave the wallet. Masks only ever change places, so the number of each mask stays the same.
//
// The live C1.5 contract is not touched and needs no setup call. It keeps recording the mask each token was minted with, so maskOf() here is the
// answer to "which mask does this C1.5 wear now". The new pictures and metadata are made from that and published at the same claysons.xyz/c15/
// addresses (tools/upgrades.js pending).
//
// A mask can be swapped while its C1.5 is listed for sale, so a buyer should check maskOf() right before paying.
// Deploy on Robinhood Chain (chain ID 4663) with the ClaysonUpgrades address 0xb0b5b51c2137ebfae1200030506b386ae5009f9d.

interface IC15 {
    function ownerOf(uint256 id) external view returns (address);   // reverts if there is no such C1.5
    function totalSupply() external view returns (uint256);
    function c15(uint256 id) external view returns (uint16 clayson, uint8 gift);
    function gifts(uint256 gift) external view returns (uint8 tier, uint8 box, uint8 slot, bool commonOnly);
}

contract ClaysonMaskSwap {
    IC15 public immutable c15;
    address public owner;
    bool public open = true;
    mapping(uint256 => uint256) private moved;   // C1.5 id => gift id + 1, only for masks that have moved

    event MasksSwapped(uint256 indexed a, uint256 indexed b, uint8 maskOnA, uint8 maskOnB);   // the masks they wear after the swap

    modifier onlyOwner() { require(msg.sender == owner, "not the owner"); _; }

    constructor(address c15_) { c15 = IC15(c15_); owner = msg.sender; }

    /// Swap the masks of two C1.5s you hold.
    function swap(uint256 a, uint256 b) external {
        require(open, "shelf closed");
        require(c15.ownerOf(a) == msg.sender && c15.ownerOf(b) == msg.sender, "not your C1.5");
        uint8 ma = maskOf(a);
        uint8 mb = maskOf(b);
        require(ma != mb, "same mask");   // also covers a == b
        require(_isMask(ma) && _isMask(mb), "masks only");
        moved[a] = uint256(mb) + 1;
        moved[b] = uint256(ma) + 1;
        emit MasksSwapped(a, b, mb, ma);
    }

    /// The gift id of the mask this C1.5 wears now (same ids as ClaysonUpgrades.gifts).
    function maskOf(uint256 id) public view returns (uint8 gift) {
        uint256 m = moved[id];
        if (m != 0) return uint8(m - 1);
        c15.ownerOf(id);
        (, gift) = c15.c15(id);
    }

    /// Every C1.5 a wallet holds, with the Clayson it was made from and the mask it wears now. For the site; not meant to be called on chain.
    function masksOf(address wallet) external view returns (uint256[] memory ids, uint256[] memory claysons, uint256[] memory masks) {
        uint256 total = c15.totalSupply();
        uint256[] memory all = new uint256[](total);
        uint256 n;
        for (uint256 id = 1; id <= total; id++) {
            try c15.ownerOf(id) returns (address o) { if (o == wallet) all[n++] = id; } catch {}
        }
        ids = new uint256[](n);
        claysons = new uint256[](n);
        masks = new uint256[](n);
        for (uint256 i = 0; i < n; i++) {
            ids[i] = all[i];
            (claysons[i], ) = c15.c15(all[i]);
            masks[i] = maskOf(all[i]);
        }
    }

    function _isMask(uint8 gift) internal view returns (bool) {
        (, , uint8 slot, ) = c15.gifts(gift);
        return slot == 0;
    }

    function setOpen(bool o) external onlyOwner { open = o; }
    function setOwner(address o) external onlyOwner { require(o != address(0), "no owner"); owner = o; }
}
