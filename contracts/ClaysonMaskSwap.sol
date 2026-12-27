// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Claysons mask exchange: two masked Claysons (C1.5s) trade masks (George 2026-12-27: "could we create a mask exchange between two masked Clayson?").
//
//   * swap(a, b)            you hold both: the masks change places in one transaction.
//   * offer(mine, theirs)   somebody else holds the other one: ask them for a trade. Nothing changes until they accept.
//     accept(mine, theirs, theirMask)
//
// The live C1.5 contract is not touched and needs no setup call: it never changes which gift a token was minted with, so this contract keeps the
// masks that have moved and maskOf() is the answer to "which mask does this C1.5 wear now". Tokens never leave their wallets and nothing is
// approved: holding the C1.5 at the moment of the swap is what counts. The new pictures are rendered from the MasksSwapped events and published at
// the same claysons.xyz/c15/ addresses. Masks only ever change places, so the number of each mask stays the same.
//
// A mask can be swapped while its C1.5 is listed for sale, so a buyer should check maskOf() right before paying.
// Deploy on Robinhood Chain (chain ID 4663) with the ClaysonUpgrades address 0xb0b5b51c2137ebfae1200030506b386ae5009f9d.

interface IC15 {
    function ownerOf(uint256 id) external view returns (address);                                                     // reverts if there is no such C1.5
    function c15(uint256 id) external view returns (uint16 clayson, uint8 gift);
    function gifts(uint256 gift) external view returns (uint8 tier, uint8 box, uint8 slot, bool commonOnly);
}

contract ClaysonMaskSwap {
    struct Offer { address from; uint8 mask; uint8 forMask; }   // who asked, and the two masks as they were then

    IC15 public immutable c15;
    address public owner;
    bool public open = true;
    mapping(uint256 => uint256) private moved;                      // C1.5 id => gift id + 1, only for masks that have moved
    mapping(uint256 => mapping(uint256 => Offer)) public offers;    // offered C1.5 id => wanted C1.5 id => offer

    event MasksSwapped(uint256 indexed a, uint256 indexed b, uint8 maskOnA, uint8 maskOnB);   // the masks they wear after the swap
    event Offered(uint256 indexed mine, uint256 indexed theirs, address indexed from, uint8 mask, uint8 forMask);
    event OfferCancelled(uint256 indexed mine, uint256 indexed theirs);

    modifier onlyOwner() { require(msg.sender == owner, "not the owner"); _; }

    constructor(address c15_) { c15 = IC15(c15_); owner = msg.sender; }

    /// The gift id of the mask this C1.5 wears now (same ids as ClaysonUpgrades.gifts).
    function maskOf(uint256 id) public view returns (uint8 gift) {
        uint256 m = moved[id];
        if (m != 0) return uint8(m - 1);
        c15.ownerOf(id);
        (, gift) = c15.c15(id);
    }

    /// Swap the masks of two C1.5s you hold.
    function swap(uint256 a, uint256 b) external {
        require(c15.ownerOf(a) == msg.sender && c15.ownerOf(b) == msg.sender, "not your C1.5");
        _swap(a, b);
    }

    /// Ask the holder of `theirs` to trade masks with your `mine`. It lapses if either mask changes or you no longer hold `mine`.
    function offer(uint256 mine, uint256 theirs) external {
        require(open, "exchange closed");
        require(c15.ownerOf(mine) == msg.sender, "not your C1.5");
        (uint8 m, uint8 t) = _check(mine, theirs);
        offers[mine][theirs] = Offer(msg.sender, m, t);
        emit Offered(mine, theirs, msg.sender, m, t);
    }

    function cancel(uint256 mine, uint256 theirs) external {
        require(offers[mine][theirs].from == msg.sender, "not your offer");
        delete offers[mine][theirs];
        emit OfferCancelled(mine, theirs);
    }

    /// Accept the offer made with `theirs` for your `mine`. `theirMask` is the mask you were shown, so it can't be changed under you.
    function accept(uint256 mine, uint256 theirs, uint8 theirMask) external {
        require(c15.ownerOf(mine) == msg.sender, "not your C1.5");
        require(offerStands(theirs, mine), "no such offer");
        require(offers[theirs][mine].mask == theirMask, "their mask changed");
        delete offers[theirs][mine];
        _swap(mine, theirs);
    }

    /// True while the offer can still be accepted.
    function offerStands(uint256 mine, uint256 theirs) public view returns (bool) {
        Offer memory o = offers[mine][theirs];
        return o.from != address(0) && c15.ownerOf(mine) == o.from && maskOf(mine) == o.mask && maskOf(theirs) == o.forMask;
    }

    function _swap(uint256 a, uint256 b) internal {
        require(open, "exchange closed");
        (uint8 ma, uint8 mb) = _check(a, b);
        moved[a] = uint256(mb) + 1;
        moved[b] = uint256(ma) + 1;
        emit MasksSwapped(a, b, mb, ma);
    }

    function _check(uint256 a, uint256 b) internal view returns (uint8 ma, uint8 mb) {
        ma = maskOf(a);
        mb = maskOf(b);
        require(ma != mb, "same mask");       // also covers a == b
        (, , uint8 sa, ) = c15.gifts(ma);
        (, , uint8 sb, ) = c15.gifts(mb);
        require(sa == 0 && sb == 0, "masks only");
    }

    function setOpen(bool o) external onlyOwner { open = o; }
    function setOwner(address o) external onlyOwner { require(o != address(0), "no owner"); owner = o; }
}
