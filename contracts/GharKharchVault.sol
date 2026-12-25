// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// GharKharch Vault — monthly household envelopes with encrypted amounts.
// Target: BNB Smart Chain TESTNET only (chain ID 97). Mock/test value only.
// NEVER deploy this to mainnet (chain 56) for the hackathon.
//
// Spike status (25 Dec 2026): compiled locally with solc-js 0.8.28 (Cancun,
// optimizer 200) against @fhevm/solidity 0.14.9 (npm `next` tag; `latest` is
// 0.13.4) — see contracts/README.md for exact result. Installed types confirm
// `ZamaBscConfig` (BSC mainnet 56 / BSC testnet 97 / local 31337, testnet
// protocol ID 10001); this contract uses it plus a constructor guard that
// rejects every chain except 97 and local 31337, so it cannot be deployed to
// BSC mainnet by mistake. Deployed 25 Dec 2026 on BSC testnet at
// 0x0e4d0cec1739ef9146ed0121bfc76add9a86a9eb with a throwaway faucet-funded
// wallet; full encrypt/createPlan/decrypt/confirm round-trip passed.
// (This header comment was updated after deployment; logic unchanged.)
// Keys stay in gitignored local files, never in the repo.
//
// Privacy model: amounts + monthly total are euint64 handles. Sender and the
// assigned recipient can user-decrypt an envelope amount (EIP-712 via relayer);
// sender only can decrypt the total. Addresses, timing, envelope count, purpose
// codes and confirmation status are public. No plaintext amount is ever stored,
// emitted, or logged.

import {FHE, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

contract GharKharchVault is ZamaBscConfig {
    error WrongChain(uint256 chainId);

    /// @notice Hackathon safety guard: BSC testnet (97) or local dev (31337)
    /// only. Reverts on BSC mainnet (56) and every other chain, so this
    /// test-value contract can never be deployed with real funds by mistake.
    constructor() {
        if (block.chainid != 97 && block.chainid != 31337) {
            revert WrongChain(block.chainid);
        }
    }

    uint8 public constant MAX_ENVELOPES = 6;
    // purpose codes: 0 rent, 1 rashan, 2 school, 3 medicine, 4 bills, 5 emergency
    uint8 public constant MAX_PURPOSE = 5;

    enum Status { Planned, Confirmed, Partial, NotYet }

    struct Envelope {
        address recipient;   // public
        uint8 purposeCode;   // public (label/nickname stay off-chain)
        uint8 dueDay;        // public, 1-28
        Status status;       // public
        euint64 amount;      // encrypted handle; ACL: this contract, sender, recipient
    }

    struct Plan {
        address sender;      // public
        bytes32 monthKey;    // public hash of e.g. "2027-01" + family salt chosen by sender
        uint64 createdAt;    // public
        euint64 total;       // encrypted; ACL: this contract, sender only
        Envelope[] envelopes;
    }

    Plan[] private _plans;

    event PlanCreated(uint256 indexed planId, address indexed sender, bytes32 monthKey, uint8 envelopeCount);
    event EnvelopeConfirmed(uint256 indexed planId, uint256 indexed index, address indexed recipient, Status status);
    event AuditorGranted(uint256 indexed planId, uint256 indexed index, address indexed auditor);

    error BadEnvelopeCount();
    error LengthMismatch();
    error ZeroRecipient();
    error BadPurpose();
    error BadDueDay();
    error NotRecipient();
    error BadIndex();

    /// @notice Create one monthly plan. Amounts arrive as encrypted inputs with
    /// a single input proof produced client-side by the Zama SDK
    /// (encryptValues bound to this contract + msg.sender).
    function createPlan(
        bytes32 monthKey,
        address[] calldata recipients,
        uint8[] calldata purposeCodes,
        uint8[] calldata dueDays,
        externalEuint64[] calldata encryptedAmounts,
        bytes calldata inputProof
    ) external returns (uint256 planId) {
        uint256 n = recipients.length;
        if (n == 0 || n > MAX_ENVELOPES) revert BadEnvelopeCount();
        if (purposeCodes.length != n || dueDays.length != n || encryptedAmounts.length != n) {
            revert LengthMismatch();
        }

        planId = _plans.length;
        Plan storage plan = _plans.push();
        plan.sender = msg.sender;
        plan.monthKey = monthKey;
        plan.createdAt = uint64(block.timestamp);

        euint64 total;
        for (uint256 i = 0; i < n; i++) {
            if (recipients[i] == address(0)) revert ZeroRecipient();
            if (purposeCodes[i] > MAX_PURPOSE) revert BadPurpose();
            if (dueDays[i] == 0 || dueDays[i] > 28) revert BadDueDay();

            euint64 amount = FHE.fromExternal(encryptedAmounts[i], inputProof);
            FHE.allowThis(amount);
            FHE.allow(amount, msg.sender);
            FHE.allow(amount, recipients[i]);

            plan.envelopes.push(Envelope({
                recipient: recipients[i],
                purposeCode: purposeCodes[i],
                dueDay: dueDays[i],
                status: Status.Planned,
                amount: amount
            }));

            total = (i == 0) ? amount : FHE.add(total, amount);
        }
        FHE.allowThis(total);
        FHE.allow(total, msg.sender); // sender only; family cannot decrypt the total
        plan.total = total;

        emit PlanCreated(planId, msg.sender, monthKey, uint8(n));
    }

    /// @notice Assigned family member confirms their envelope. Status/timing public.
    function confirmEnvelope(uint256 planId, uint256 index, Status status) external {
        Plan storage plan = _plans[planId];
        if (index >= plan.envelopes.length) revert BadIndex();
        Envelope storage env = plan.envelopes[index];
        if (msg.sender != env.recipient) revert NotRecipient();
        env.status = status;
        emit EnvelopeConfirmed(planId, index, msg.sender, status);
    }

    /// @notice Optional selective disclosure: sender grants an auditor ACL access
    /// to ONE envelope amount. WARNING: assume ACL grants cannot be revoked for
    /// this handle (verify in spike). UI must warn before calling. Default
    /// receipt flow is off-chain and does not use this.
    function grantAuditor(uint256 planId, uint256 index, address auditor) external {
        Plan storage plan = _plans[planId];
        require(msg.sender == plan.sender, "only sender");
        if (index >= plan.envelopes.length) revert BadIndex();
        FHE.allow(plan.envelopes[index].amount, auditor);
        emit AuditorGranted(planId, index, auditor);
    }

    function planCount() external view returns (uint256) {
        return _plans.length;
    }

    function getPlan(uint256 planId)
        external
        view
        returns (address sender, bytes32 monthKey, uint64 createdAt, euint64 total, uint256 envelopeCount)
    {
        Plan storage plan = _plans[planId];
        return (plan.sender, plan.monthKey, plan.createdAt, plan.total, plan.envelopes.length);
    }

    function getEnvelope(uint256 planId, uint256 index)
        external
        view
        returns (address recipient, uint8 purposeCode, uint8 dueDay, Status status, euint64 amount)
    {
        Plan storage plan = _plans[planId];
        if (index >= plan.envelopes.length) revert BadIndex();
        Envelope storage env = plan.envelopes[index];
        return (env.recipient, env.purposeCode, env.dueDay, env.status, env.amount);
    }
}
