// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Claysons staking rewards: the monthly royalty share and the Finale Chest, paid in WETH on Robinhood Chain.
//
// Each month (on the 13th) the owner sends that month's WETH here and posts a new Merkle root.
// Every leaf is (wallet, cumulative): the total a wallet has earned over the whole season so far.
// A claim pays the difference between that total and what the wallet already claimed, so a holder
// can claim every month or once at the end, and an old proof can never pay twice.
// tools/staking.js builds the roots and proofs from ClaysonVault's events.
//
// Deploy from Remix on Robinhood Chain with weth_ = 0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73 (Robinhood Chain L2 WETH).

import "@openzeppelin/contracts@5.0.2/access/Ownable.sol";
import "@openzeppelin/contracts@5.0.2/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts@5.0.2/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts@5.0.2/utils/cryptography/MerkleProof.sol";

contract ClaysonRewards is Ownable {
    using SafeERC20 for IERC20;

    IERC20 public immutable weth;
    bytes32 public root;
    uint256 public round;                       // how many roots have been posted
    uint256 public withdrawAfter;               // the owner can take back unclaimed WETH only after this time
    mapping(address => uint256) public claimed; // wallet => WETH claimed so far

    event Root(uint256 indexed round, bytes32 root, uint256 funded);
    event Claimed(address indexed wallet, uint256 amount, uint256 cumulative);
    event WithdrawAfter(uint256 time);

    constructor(address weth_, uint256 withdrawAfter_) Ownable(msg.sender) {
        require(weth_ != address(0), "no WETH address");
        weth = IERC20(weth_);
        withdrawAfter = withdrawAfter_;
    }

    function leaf(address wallet, uint256 cumulative) public pure returns (bytes32) {
        return keccak256(bytes.concat(keccak256(abi.encode(wallet, cumulative))));
    }

    /// What `wallet` can claim now, given its cumulative total and proof from rewards.json.
    function claimable(address wallet, uint256 cumulative, bytes32[] calldata proof) external view returns (uint256) {
        if (!MerkleProof.verifyCalldata(proof, root, leaf(wallet, cumulative))) return 0;
        return cumulative > claimed[wallet] ? cumulative - claimed[wallet] : 0;
    }

    function claim(uint256 cumulative, bytes32[] calldata proof) external {
        require(MerkleProof.verifyCalldata(proof, root, leaf(msg.sender, cumulative)), "bad proof");
        uint256 already = claimed[msg.sender];
        require(cumulative > already, "nothing to claim");
        claimed[msg.sender] = cumulative;
        weth.safeTransfer(msg.sender, cumulative - already);
        emit Claimed(msg.sender, cumulative - already, cumulative);
    }

    // ---- owner ----

    /// Post the month's root. Send `amount` WETH in the same call (approve this contract first), or 0 if it was sent already.
    function setRoot(bytes32 root_, uint256 amount) external onlyOwner {
        if (amount > 0) weth.safeTransferFrom(msg.sender, address(this), amount);
        root = root_;
        round++;
        emit Root(round, root_, amount);
    }

    /// The unclaimed-WETH date can only move later, never earlier.
    function setWithdrawAfter(uint256 time) external onlyOwner {
        require(time >= withdrawAfter, "can only move later");
        withdrawAfter = time;
        emit WithdrawAfter(time);
    }

    /// After the claim window closes, take back whatever nobody claimed.
    function withdrawUnclaimed(address to) external onlyOwner {
        require(block.timestamp >= withdrawAfter, "claim window still open");
        weth.safeTransfer(to, weth.balanceOf(address(this)));
    }
}
