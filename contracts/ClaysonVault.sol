// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Claysons hard staking: the Diamond-Hand Dock at Camp Diamond-Hand Lake.
//
// One season: from `start` (Fri Jan 1 2027, 00:00 Pacific) to `end` (Fri Aug 13 2027, 00:00 Pacific).
// Holders lock Claysons here with one of two locks:
//   Campfire      can leave 13 days after staking (or any time once the season ends)
//   Diamond-Hand  locked until `end`; can break the lock early, which forfeits that month's royalty share and the Finale Chest
//
// This contract only holds the Claysons and records who staked what, when, and with which lock.
// Clay points, the monthly royalty shares and the Finale Chest are worked out off-chain from its events
// (tools/staking.js) and paid by ClaysonRewards.sol. The owner can never move a staked Clayson:
// every staked token can only go back to the wallet that staked it.
//
// Deploy from Remix on Robinhood Chain (chain ID 4663) with
//   claysons_ = 0xebeea5e9b5483d53df59da10dd753ee5a33baa19, start_ = 1798790400, end_ = 1818140400

import "@openzeppelin/contracts@5.0.2/access/Ownable.sol";

interface IClaysons {
    function transferFrom(address from, address to, uint256 tokenId) external;  // used only to send a token the vault holds back out
    function ownerOf(uint256 tokenId) external view returns (address);
}

contract ClaysonVault is Ownable {
    uint8 public constant CAMPFIRE = 0;
    uint8 public constant DIAMOND = 1;
    uint256 public constant CAMPFIRE_MIN = 13 days;

    struct Stake {
        address staker;   // address(0) = not staked
        uint8 lock;       // CAMPFIRE or DIAMOND
        uint40 since;     // when it was staked
        uint40 lockedAt;  // when it became Diamond-Hand (0 for Campfire)
    }

    IClaysons public immutable claysons;
    uint256 public immutable start;
    uint256 public immutable end;

    bool public paused;     // stops new stakes only; unstaking always works
    bool public released;   // emergency: every lock is lifted and anyone can take their own Claysons back

    mapping(uint256 => Stake) internal stakes;
    mapping(address => uint256[]) internal held;   // wallet => staked token IDs
    mapping(uint256 => uint256) internal slot;     // tokenId => index in held[staker]
    uint256 public totalStaked;

    event Staked(address indexed wallet, uint256 indexed tokenId, uint8 lock);
    event LockUpgraded(address indexed wallet, uint256 indexed tokenId);
    event Unstaked(address indexed wallet, uint256 indexed tokenId, uint8 lock, bool brokeLock);
    event Paused(bool paused);
    event Released();

    constructor(address claysons_, uint256 start_, uint256 end_) Ownable(msg.sender) {
        require(claysons_ != address(0), "no Claysons address");
        require(end_ > start_, "end before start");
        claysons = IClaysons(claysons_);
        start = start_;
        end = end_;
    }

    // ---- holders ----

    /// Stake a Clayson by sending it here from the holder's own wallet:
    ///   claysons.safeTransferFrom(holder, vault, tokenId, abi.encode(lock))     lock 0 = Campfire, 1 = Diamond-Hand
    /// The Claysons transfer validator blocks contracts from pulling tokens with transferFrom, but lets a holder send
    /// their own token, so staking goes through this hook. Empty data stakes on Campfire.
    function onERC721Received(address, address from, uint256 tokenId, bytes calldata data) external returns (bytes4) {
        require(msg.sender == address(claysons), "Claysons only");
        require(block.timestamp >= start, "staking opens Jan 1");
        require(block.timestamp < end, "season is over");
        require(!paused && !released, "staking paused");
        uint8 lock = data.length >= 32 ? abi.decode(data, (uint8)) : CAMPFIRE;
        require(lock <= DIAMOND, "bad lock");
        stakes[tokenId] = Stake(from, lock, uint40(block.timestamp), lock == DIAMOND ? uint40(block.timestamp) : 0);
        slot[tokenId] = held[from].length;
        held[from].push(tokenId);
        totalStaked += 1;
        emit Staked(from, tokenId, lock);
        return this.onERC721Received.selector;
    }

    /// Turn Campfire stakes into Diamond-Hand. There is no way back.
    function upgradeLock(uint256[] calldata ids) external {
        require(block.timestamp < end && !released, "season is over");
        for (uint256 i; i < ids.length; i++) {
            Stake storage s = stakes[ids[i]];
            require(s.staker == msg.sender, "not your stake");
            require(s.lock == CAMPFIRE, "already Diamond-Hand");
            s.lock = DIAMOND;
            s.lockedAt = uint40(block.timestamp);
            emit LockUpgraded(msg.sender, ids[i]);
        }
    }

    /// Take Claysons back. A Diamond-Hand lock before the season ends needs breakLock = true, and is recorded as broken.
    function unstake(uint256[] calldata ids, bool breakLock) external {
        bool over = block.timestamp >= end || released;
        for (uint256 i; i < ids.length; i++) {
            uint256 id = ids[i];
            Stake memory s = stakes[id];
            require(s.staker == msg.sender, "not your stake");
            bool broke;
            if (!over) {
                if (s.lock == CAMPFIRE) {
                    require(block.timestamp >= s.since + CAMPFIRE_MIN, "Campfire stakes stay 13 days");
                } else {
                    require(breakLock, "Diamond-Hand is locked until Aug 13");
                    broke = true;
                }
            }
            _remove(msg.sender, id);
            delete stakes[id];
            claysons.transferFrom(address(this), msg.sender, id);
            emit Unstaked(msg.sender, id, s.lock, broke);
        }
        totalStaked -= ids.length;
    }

    // ---- reads (the site, the snapshot tools and ClaysonUpgrades use these) ----

    /// The wallet that staked `tokenId`, or address(0) if it isn't staked.
    function stakerOf(uint256 tokenId) external view returns (address) {
        return stakes[tokenId].staker;
    }

    /// The real owner of a Clayson whether it is staked or not.
    function holderOf(uint256 tokenId) external view returns (address) {
        address o = claysons.ownerOf(tokenId);
        return o == address(this) ? stakes[tokenId].staker : o;
    }

    function stakeOf(uint256 tokenId) external view returns (address staker, uint8 lock, uint256 since, uint256 lockedAt) {
        Stake memory s = stakes[tokenId];
        return (s.staker, s.lock, s.since, s.lockedAt);
    }

    function stakedBy(address wallet) external view returns (uint256[] memory) {
        return held[wallet];
    }

    function stakedCount(address wallet) external view returns (uint256) {
        return held[wallet].length;
    }

    // ---- owner ----

    /// Stop or restart new stakes. Never blocks unstaking.
    function setPaused(bool p) external onlyOwner {
        paused = p;
        emit Paused(p);
    }

    /// Emergency only: lift every lock so all stakers can withdraw at once, with no forfeits. Can't be undone.
    function release() external onlyOwner {
        released = true;
        emit Released();
    }

    /// Return a Clayson that was sent here directly with transferFrom instead of being staked.
    function rescue(uint256 tokenId, address to) external onlyOwner {
        require(stakes[tokenId].staker == address(0), "staked Claysons only go back to their staker");
        claysons.transferFrom(address(this), to, tokenId);
    }

    function _remove(address wallet, uint256 id) internal {
        uint256[] storage list = held[wallet];
        uint256 i = slot[id];
        uint256 last = list[list.length - 1];
        list[i] = last;
        slot[last] = i;
        list.pop();
        delete slot[id];
    }
}
