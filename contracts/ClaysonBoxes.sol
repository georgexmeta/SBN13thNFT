// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Claysons Gift Boxes: a sealed Xmas box minted as its own NFT (George 2026-12-22: "mint the box, reveal later").
// Only ClaysonUpgrades can mint a box (from a holder's snapshot allocation) or burn one (when its owner reveals it onto a Clayson).
// A box can be sold or moved before it's revealed; whoever holds it reveals it, under the same game rules: they need the box's key in
// the game, and their own story % sets the odds (George 2026-12-22). The roll uses the earning wallet, box type and number with the snapshot seed.
// Deploy from Remix on Robinhood Chain, then call setMinter(<ClaysonUpgrades address>) here and setBoxes(<this address>) there.

import "@openzeppelin/contracts@5.0.2/token/ERC721/extensions/ERC721Enumerable.sol";
import "@openzeppelin/contracts@5.0.2/token/common/ERC2981.sol";
import "@openzeppelin/contracts@5.0.2/access/Ownable.sol";

contract ClaysonBoxes is ERC721Enumerable, ERC2981, Ownable {
    struct Box { address wallet; uint8 kind; uint8 index; }   // kind 0 Nightmare (black and white), 1 Special (lavender)
    mapping(uint256 => Box) public boxOf;
    address public minter;
    uint256 public minted;
    string private baseURI;                   // + nightmare.json or special.json: every sealed box of a kind looks the same
    string private contractMeta;

    constructor(string memory baseURI_, address royaltyReceiver, uint96 royaltyBps)
        ERC721("Claysons Gift Boxes", "CBOX") Ownable(msg.sender)
    {
        baseURI = baseURI_;
        _setDefaultRoyalty(royaltyReceiver, royaltyBps);
    }

    modifier onlyMinter() { require(msg.sender == minter, "not the minter"); _; }

    function mint(address to, address wallet, uint8 kind, uint8 index) external onlyMinter returns (uint256 id) {
        id = ++minted;
        boxOf[id] = Box(wallet, kind, index);
        _safeMint(to, id);
    }

    function burn(uint256 id) external onlyMinter { _burn(id); }

    /// The token IDs of every sealed box a wallet holds.
    function boxesOf(address owner_) external view returns (uint256[] memory out) {
        out = new uint256[](balanceOf(owner_));
        for (uint256 i = 0; i < out.length; i++) out[i] = tokenOfOwnerByIndex(owner_, i);
    }

    function tokenURI(uint256 id) public view override returns (string memory) {
        _requireOwned(id);
        return string.concat(baseURI, boxOf[id].kind == 0 ? "nightmare.json" : "special.json");
    }
    function contractURI() external view returns (string memory) { return contractMeta; }

    function setMinter(address m) external onlyOwner { minter = m; }
    function setBaseURI(string calldata u) external onlyOwner { baseURI = u; }
    function setContractURI(string calldata u) external onlyOwner { contractMeta = u; }
    function setRoyalty(address r, uint96 bps) external onlyOwner { _setDefaultRoyalty(r, bps); }

    function supportsInterface(bytes4 id) public view override(ERC721Enumerable, ERC2981) returns (bool) { return super.supportsInterface(id); }
}
