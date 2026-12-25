# GharKharch Vault

**Monthly family support in encrypted envelopes — the chain sees the plan
happened, never the amounts.**

*Har mahina ghar ka kharch, amount sirf ghar ko pata.*

Built for the **BNB Privacy Hackathon, Zama track** (confidential onchain
finance on BNB Smart Chain testnet). AI-assisted build, disclosed in the
submission. Testnet mock/test value only — this does not move real money,
hold custody, or exchange currency.

## The problem

Millions of overseas workers send money home every month for rent, rashan
(groceries), school fees, medicine and bills. Put that on a public chain
and anyone can read exactly what a family pays for rent, fees and medicine,
every month, forever. That is why families will not use public chains for
household support — the amounts themselves are the private data.

## The product (one clear job)

An overseas **sender** creates one month of household support as up to six
purpose envelopes — **rent, rashan, school fees, medicine, bills,
emergency** — with **encrypted amounts** on BSC testnet. Each assigned
family member decrypts and confirms **only their envelope**, in a
big-button **Roman Urdu / English** family view (one language at a time).
The public sees addresses, purpose codes, due days and confirmation
status — never amounts, never the monthly total.

Remove the encryption and the product breaks: confidentiality is not a
feature here, it is the product.

## Live proof (BSC testnet, chain 97 — verify it yourself)

| Item | Link |
|---|---|
| Contract `GharKharchVault` | [`0x0e4d0cec1739ef9146ed0121bfc76add9a86a9eb`](https://testnet.bscscan.com/address/0x0e4d0cec1739ef9146ed0121bfc76add9a86a9eb) |
| Deploy tx | [`0xc9603261…d2d5`](https://testnet.bscscan.com/tx/0xc96032615f6a3dce7541441ea71da73ebe6383ac5315870d803b89ea9e28d2d5) |
| Create-plan tx (plan 0, 6 encrypted envelopes) | [`0x976a99b0…efc20`](https://testnet.bscscan.com/tx/0x976a99b0ce13b9e7dbd9d6412127c6306c26d3a5dea25d713d73ed03ca0efc20) |
| Plan 0 recipient confirm tx | [`0x8aa1086a…a9c6`](https://testnet.bscscan.com/tx/0x8aa1086a76c6498ee129eabd7c9adc16e4d982b8202adf79a451dd2731d7a9c6) |
| Plan 1 create tx (owner phone wallet, 2 envelopes) | [`0xf7b8c7d2…8915`](https://testnet.bscscan.com/tx/0xf7b8c7d2d8854879b8ce888616a9004b37b6320575587baf71af041d89b08915) |
| Plan 1 Kiraya confirm tx | [`0x52855c1e…9ced`](https://testnet.bscscan.com/tx/0x52855c1ea9f8ea17c64ca7a00c640fede89486e108e2c703170447bb8a489ced) |

The assigned recipient decrypted only their own envelopes (**45,000** and
**12,000** test units, exact) via EIP-712 permit + Zama relayer/KMS and
confirmed on-chain; the other recipient, a stranger wallet, and the
recipient trying the monthly total were all blocked (**NOT_ENTITLED**);
the sender decrypted the encrypted total (**120,000**, exact); no
plaintext amount appears in the create-plan calldata or logs.

Phone-wallet end-to-end (plan 1, 25 Dec 2026, live demo v8:
https://sweetpk74.github.io/gharkharch-vault/?v=8 ): the owner created a
2-envelope plan from a phone wallet on chain 97 (sender
`0xe54739017dd27833357ce0AA320Ab8eF4f138C4b`, value 0, gasUsed 710,358,
fee 0.000710358 tBNB). On the phone, total, Kiraya (rent, due day 1,
assigned to that wallet) and Rashan (groceries, due day 3, assigned to
`0xeCC4EDe08d590c1529c1363b2beBF40F4B097412`) all showed sealed; Kiraya
read "your envelope", Rashan "not your envelope". After an EIP-712
UserDecrypt signature in the phone wallet, Kiraya decrypted to exactly
**420 test units** while Rashan and the monthly total stayed sealed;
Kiraya was then confirmed on-chain (`getEnvelope(1,0)` status Confirmed,
`getEnvelope(1,1)` status Planned; confirm tx above derived from the
`EnvelopeConfirmed` log and receipt-verified: success, value 0, nonce 1,
chain 97). The sender then decrypted the plan 1 monthly total on the
phone to exactly **680 test units** after an EIP-712 signature (decrypt
is a signature, not a transaction, so there is no total-decrypt tx);
Kiraya showed sealed again after reload with status Confirmed, and
Rashan stayed sealed with its decrypt button disabled ("only the
assigned wallet can decrypt this here"). No Rashan decrypt was
attempted from the sender wallet on plan 1; the NOT_ENTITLED blocks
above are plan 0 evidence.

## How it works

```
Sender browser ──encrypt amounts (Zama SDK, input proof)──▶ createPlan tx
                                                              │ euint64 handles
GharKharchVault (BSC testnet 97)                              ▼
  envelope amount ACL: contract + sender + assigned recipient
  monthly total ACL:   contract + sender only   (FHE.add on ciphertext)
Family wallet ──EIP-712 permit──▶ relayer/KMS user-decrypt own envelope
Family wallet ──confirmEnvelope(status)──▶ public status, amount stays sealed
Public / judges ──getPlan/getEnvelope──▶ addresses, purpose, due, status, handles
```

- **Contract** (`contracts/GharKharchVault.sol`, Solidity ^0.8.24, Cancun,
  `@fhevm/solidity@0.14.9` `ZamaBscConfig`): `createPlan(monthKey,
  recipients, purposeCodes, dueDays, encryptedAmounts, inputProof)`,
  `confirmEnvelope(planId, index, status)`, `grantAuditor(...)` (advanced,
  sender-only), `getPlan` / `getEnvelope` / `planCount`. Constructor guard
  reverts on every chain except BSC testnet 97 and local 31337 — it cannot
  be deployed to BSC mainnet (56) by mistake. Bounds: 1–6 envelopes,
  purpose code 0–5, due day 1–28, nonzero recipients, only the assigned
  recipient can confirm. Events carry no amounts.
- **Frontend** (`index.html`, single static file, no build step, no
  account/signup): English first with a Roman Urdu toggle that switches the
  **whole UI to one language at a time**; Sender / Ghar (family) / Public
  views; demo mode without wallet (clearly labelled DEMO, localStorage
  save, export/import hisaab JSON, family vs public WhatsApp summaries,
  selective receipt with salted SHA-256 commitment + reveal-file verify +
  print view); live mode guarded to chain 97 (mainnet 56 refused with a
  plain-language warning), amounts encrypted in the browser with the pinned
  `@zama-fhe/sdk@3.10.0` (`bscTestnet` preset, shared testnet relayer, no
  API key, `web({offloadEncrypt:false})` so no Web Worker/CSP dependency),
  recipient decrypt via EIP-712 permit, on-chain confirm, read-only plan
  loading for judges without a wallet. SDK/viem are lazy-loaded from pinned
  CDN URLs only when a live action runs; if they cannot load, the app says
  so plainly and demo + proof keep working. No private keys in the page,
  no shared demo key. Throwaway testnet keys live only in gitignored
  local files and are never printed or committed.

## Confidentiality design

| Data | Encrypted? | Who can decrypt / see |
|---|---|---|
| Envelope amount (`euint64`) | ✅ FHE ciphertext handle | Sender + assigned recipient only (ACL) |
| Monthly total (`euint64`, `FHE.add`) | ✅ FHE ciphertext handle | Sender only |
| Sender / recipient addresses | ❌ public | Anyone |
| Purpose code, due day, envelope count | ❌ public | Anyone |
| Confirmation status + timing | ❌ public | Anyone |
| Nicknames, month label, demo amounts | Local only | This browser / your export file |
| Selective receipt fields | Revealed by choice | Whoever you give the reveal file |

Honest limits: FHE hides amounts, not identities or habits — repeated
same-day patterns can still leak routine. ACL grants on a handle should be
assumed permanent, which is why selective disclosure defaults to the
off-chain receipt. Decryption needs the assigned wallet's EIP-712
signature plus the Zama relayer/KMS; if they are down, amounts stay sealed
(demo mode + explorer proof still work). Family confirmation is an
on-chain status by the assigned wallet; it does not by itself prove cash
changed hands off-chain.

## Run it

Demo (no wallet, no install):

```bash
python3 -m http.server 8791   # from the repo root
# open http://127.0.0.1:8791/index.html
# or just use the public demo: https://sweetpk74.github.io/gharkharch-vault/
```

Live testnet: open the same page, switch to **Live testnet**, connect a
wallet on **BSC testnet (chain 97)** with free faucet tBNB for gas, fill a
recipient address on every envelope in the Sender view, then
**Encrypt + create live plan**. Family members connect their own wallet,
**Load plan** by ID, decrypt their envelope, confirm on-chain. Judges
without a wallet: **Load plan 0 or plan 1** read-only and compare with
the explorer links above. Wallet site warning? This is a new GitHub
Pages demo, so some wallets flag unknown sites — before approving,
check the domain is `sweetpk74.github.io`, the network is BSC testnet
(chain 97), the contract ends in `a86a9eb` and the value is 0; never
enter a seed phrase/private key or approve mainnet here.

Tests (no gas, no deploy, no keys): the suite resolves its pinned deps
(solc, viem, @fhevm/solidity) and the round-trip evidence JSON from a
local `spike/` workspace that is deliberately not in this repo (it sits
next to gitignored throwaway keys), so it runs in the owner's workspace:

```bash
node tests/run-tests.mjs   # 43 checks, all passing 25 Dec 2026
```

Everything the evidence layer checks is independently verifiable from
the explorer links above and read-only calls to the contract.

43 checks: compile (solc 0.8.28, Cancun, viaIR) + ABI surface, source ACL /
chain-guard / bounds / no-plaintext-event assertions, off-chain entitlement
model, cross-check against the real chain-97 round-trip evidence, and live
read-only chain checks (chainId 97, contract code, plan 0 shape, stranger
confirm + non-sender auditor simulations revert). There is no local FHEVM
mock in this environment, so `createPlan` execution is proven by the real
testnet round-trip, not claimed from a local EVM run.

The spike that produced the proof (deploy + encrypt + createPlan +
recipient decrypt + confirm, 25 Dec 2026) ran from that same local
workspace with a throwaway faucet-funded wallet; its scripts are not
published because they sit next to the throwaway keys. The deployed
contract, transactions and ACL behaviour above are the public proof.

## Mainnet readiness path

Already in place: pinned SDK/contract versions, chain guard, ACL design
with per-envelope least privilege, no plaintext amounts in storage/events/
calldata, tests + explorer-verifiable proof, demo fallback if relayer/KMS
is down, plain-language wrong-chain/no-wallet errors, one-language UX for
low-literacy family members.

Before any real-money version: Zama BSC mainnet availability (this build
targets BSC testnet only), confidential token leg (ERC-7984 cUSDT-style
shielded transfer per envelope), independent audit, legal/KYC and
money-transmission review per corridor, recipient address rotation guidance,
relayer/KMS uptime + fallback plan, gas-cost measurement at mainnet prices,
and a custody model where family keys are recoverable without exposing
amounts. None of that is claimed today.

## Repository layout

```
index.html                  demo + live frontend (single file)
contracts/GharKharchVault.sol   FHE vault contract (chain-97 guarded)
contracts/README.md             spike results + safety notes
tests/run-tests.mjs             43-check suite (compile/ACL/model/evidence/live-read)
```

## Status

HackQuest registration done (GitHub `sweetpk74`, no fee/KYC/country/wallet
asked). Contract deployed + round-trip PASS on BSC testnet 25 Dec 2026.
Frontend built and published 25 Dec 2026: public demo v8 at
https://sweetpk74.github.io/gharkharch-vault/?v=8 and code at
https://github.com/sweetpk74/gharkharch-vault . Browser-wallet live
end-to-end PASS on the owner's phone 25 Dec 2026 (plan 1 above: create,
Kiraya decrypt 420, on-chain confirm, sender total decrypt 680;
Rashan sealed in the sender view). X post,
video and HackQuest submission are deliberate later steps by the
project owner.
Deadline planning date: 15 Jan 2027 23:59 UTC (16 Jan 04:59 PKT);
submit-ready target 13 Jan 2027. No win/prize guarantee; prize is cUSDT
(confidential wrapped USDT), payout/KYC route still to confirm with
organizers.
