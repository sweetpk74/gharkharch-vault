# GharKharchVault contract — spike results (25 Dec 2026)

Status: **GO — compile PASS, SDK encrypt PASS, deployed on BSC testnet
(chain 97), full encrypt→createPlan→decrypt→confirm round-trip PASS
25 Dec 2026.** HackQuest registration done 25 Dec (GitHub
sweetpk74; no fee/KYC/country/wallet asked). Project not submitted.
$0 real money spent, no mainnet touched; tBNB only.

## Round-trip result 25 Dec 2026 (local spike script, not in repo)

Faucet gate passed: official Telegram bot `@bnbchain_official_bot` sent
**0.1 tBNB** to throwaway deployer
`0x2DE6DA19eEc6191d540406ECBc252cDCE3EFb569` (only the public
address was sent; balance verified via RPC, chainId 97). Then, all on chain 97,
gas price 0.1 gwei:

- **Deploy PASS:** contract
  [`0x0e4d0cec1739ef9146ed0121bfc76add9a86a9eb`](https://testnet.bscscan.com/address/0x0e4d0cec1739ef9146ed0121bfc76add9a86a9eb),
  tx [`0xc9603261…d2d5`](https://testnet.bscscan.com/tx/0xc96032615f6a3dce7541441ea71da73ebe6383ac5315870d803b89ea9e28d2d5),
  gas 874,032 = 0.0000874032 tBNB.
- **createPlan PASS:** 6 envelopes (amounts 45000/30000/12000/8000/15000/
  10000 test units, two throwaway recipients alternating, purpose codes
  0–5), planId 0, tx
  [`0x976a99b0…efc20`](https://testnet.bscscan.com/tx/0x976a99b0ce13b9e7dbd9d6412127c6306c26d3a5dea25d713d73ed03ca0efc20),
  gas 1,486,050 = 0.000148605 tBNB. SDK encrypt bound to deployed
  contract + sender; one input proof.
- **Recipient decrypt PASS:** recipient R1
  `0xeCC4EDe08d590c1529c1363b2beBF40F4B097412` granted EIP-712 permit
  (`sdk.permits.grantPermit`) and user-decrypted own envelopes via
  relayer/KMS (`sdk.decryption.decryptValues`): envelope 0 = 45000,
  envelope 2 = 12000, exact match.
- **Non-recipient decrypt BLOCKED (PASS):** R2 (owns envelope 1) and a
  stranger wallet both got `NOT_ENTITLED` on envelope 0; R1 also blocked
  on the encrypted total. **Sender total decrypt PASS:** 120000 exact.
- **Confirm PASS:** R1 funded 0.003 tBNB (tx `0x6bed85af…8cce`), then
  `confirmEnvelope(0,0,Confirmed)` tx
  [`0x8aa1086a…a9c6`](https://testnet.bscscan.com/tx/0x8aa1086a76c6498ee129eabd7c9adc16e4d982b8202adf79a451dd2731d7a9c6),
  gas 33,704; envelope 0 status now 1 (Confirmed). Stranger confirm
  simulation reverts (NotRecipient).
- **Public view:** getters/events/calldata expose sender/recipient
  addresses, purpose codes, due days, status, timing and encrypted
  handles only. Leak check PASS: no padded plaintext amount (or total)
  in createPlan calldata or logs.
- **Balance:** deployer 0.1 → **0.0967618918 tBNB** remaining (includes
  0.003 sent to R1). Ample for many more testnet plans; no more faucet
  needed for build phase. Evidence JSON kept with the local spike workspace
  (resume-safe; throwaway keys in gitignored local files, chmod 600,
  never printed, shared, or committed).

## Spike results 25 Dec 2026

1. **Compile: PASS.** solc-js `0.8.28+commit.7893614a`, Cancun, `viaIR: true`
   (required — legacy pipeline hits "Stack too deep" in the batch loop),
   optimizer 200 runs, against `@fhevm/solidity@0.14.9` (npm `next` tag;
   `latest` is 0.13.4 — pin 0.14.9 exactly). Creation bytecode 4,093 bytes,
   deployed 3,441 bytes (EIP-170 limit 24,576). Compile ran locally with pinned deps → artifact
   the local spike output artifact. Installed types confirm `ZamaBscConfig`
   (chains 56/97/31337, testnet protocol ID 10001); contract now inherits it
   plus a constructor guard reverting on every chain except 97 and local
   31337, so accidental BSC-mainnet (56) deployment is impossible.
2. **SDK/relayer: PASS (encrypt dry run).** `@zama-fhe/sdk@3.10.0` (npm
   latest), `bscTestnet` preset from `@zama-fhe/sdk/chains`: chain 97,
   relayer `https://relayer.testnet.zama.org` (no API key — `/v2/keyurl`
   returned 200 with FHE public key), RPC `https://bsc-testnet.bnbchain.org`,
   ACL `0x9Adac873Ae2f737AF011f0778305Cff0B220ac36` and KMSVerifier
   `0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB` — both match the Solidity
   config and have code on chain 97 (verified via `eth_getCode`, block
   ~150.5M). `sdk.encrypt({values:[euint64,euint64], contractAddress,
   userAddress})` with `node()` relayer + viem clients returned 2 handles +
   262-byte input proof in ~30s, no transaction, $0
   (local spike dry-run script). Caveat: proof was bound to a placeholder
   contract address (vault not deployed yet); regenerate against the real
   deployed address. User-decrypt flow in installed types: EIP-712 permit
   signed via `eth_signTypedData_v4` (`GenericSigner.signTypedData`), async
   relayer/KMS decryption. Legacy `@zama-fhe/relayer-sdk` latest is 0.4.5 —
   not needed.
3. **Faucet: PASS 25 Dec.** Throwaway deployer created
   locally (key in a gitignored local env file, chmod 600, never printed):
   public address `0x2DE6DA19eEc6191d540406ECBc252cDCE3EFb569`.
   BSC testnet gas price 0.1 gwei.
   - **Route that worked: official Telegram bot `@bnbchain_official_bot`**
     (BNB docs faucet page, checked 25 Dec): the project owner sent the
     throwaway deployer's public address only (exact username checked
     against fake bots in a screenshot) and the bot sent **0.1 tBNB** on
     chain 97 the same minute. No wallet app, seed, KYC, or mainnet
     balance needed.
   - Backup: official BNB Discord support ticket, same message/limit.
   - Backup: ask Zama `developer@zama.org` / HackQuest support to refill
     their faucet or fund hackathon builders (copy text in PLAN.md).
   - **Rejected:** official web faucet (0.3/24h but requires 0.002 BNB on
     BSC mainnet — real money, never buy); QuickNode (provider page requires
     small mainnet balance, 12h cooldown); Chainstack (API key + mainnet ETH
     balance); HackQuest faucet (checked 25 Dec: drip 0.001 TBNB/day
     but balance 0.000529 TBNB — below one drip, effectively empty; do not
     enter address there, do not donate).

## Gate closed — build status

27 Dec GO/NO-GO gate passed early on 25 Dec (faucet + deploy + full
round-trip, evidence above). Frontend phase 1 is built and public:
demo mode (no wallet), live mode guarded to chain 97 with browser
encrypt/decrypt/confirm code, read-only plan loading, and a 43-check
test suite (`tests/run-tests.mjs`: compile/ABI, source ACL/guard/bounds
assertions, entitlement model, round-trip evidence cross-check, live
read-only chain checks — all passing 25 Dec 2026). Browser-wallet live
end-to-end (real wallet signing in the page) is still to be exercised
with the owner on his phone; it is not claimed as done. The local spike
scripts/evidence that produced the proof are kept out of this repo
(they sit next to gitignored throwaway keys); every result they
produced is verifiable from the explorer links above.

## Safety

- Chain 97 testnet only; constructor guard rejects 56. If any tool defaults
  to mainnet, stop.
- Never use the owner's wallet keys/seed. Never publish a demo private
  key. The deployer key stays in a gitignored local env file; it holds
  test value only.
- Mock tokens (`USDCMock`/`cUSDCMock`) are test value; re-verify addresses
  from Zama's BSC testnet registry before use.
- There is no local FHEVM mock in this environment, so `createPlan`
  execution is proven by the real chain-97 round-trip, and the test
  suite layers compile/source/model/evidence/live-read checks instead of
  claiming a local EVM run it cannot do.
