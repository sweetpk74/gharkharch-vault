// GharKharchVault test suite — no gas, no deploy, no keys, $0.
// Run:  node tests/run-tests.mjs        (from ~/workspace/bnb-privacy-hackathon)
// Deps resolve from spike/node_modules (pinned: solc 0.8.28, viem 2.58.15,
// @fhevm/solidity 0.14.9, @zama-fhe/sdk 3.10.0).
//
// Honest scope: there is no local FHEVM mock/coprocessor in this environment,
// so createPlan cannot execute on a plain local EVM (FHE.fromExternal calls
// coprocessor contracts). This suite therefore proves, in layers:
//   1. Compile + ABI surface + bytecode size.
//   2. Source-level ACL / guard / bounds / no-plaintext-event assertions.
//   3. Off-chain entitlement MODEL mirroring the contract ACL rules.
//   4. Cross-check against the real on-chain round-trip evidence
//      (spike/out/roundtrip-state.json, BSC testnet chain 97, 25 Dec 2026).
//   5. Live read-only chain checks (eth_call + simulate only, no tx sent):
//      chain 97, contract code present, plan 0 shape, envelope 0 confirmed,
//      stranger confirm reverts, non-sender grantAuditor reverts.
// Live checks need internet to the public BSC testnet RPC; if unreachable
// they are reported SKIP (never silently PASS) and the suite still exits
// non-zero only on real failures.
import fs from "fs";
import path from "path";
import { createRequire } from "module";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const spikeRequire = createRequire(path.join(root, "spike", "package.json"));
const solc = spikeRequire("solc");
const viem = spikeRequire("viem");
const { bscTestnet } = spikeRequire("viem/chains");

let pass = 0, fail = 0, skip = 0;
function check(name, ok, detail = "") {
  if (ok) { pass++; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
  else { fail++; console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
}
function skipped(name, why) { skip++; console.log("SKIP  " + name + " — " + why); }

const solPath = path.join(root, "contracts", "GharKharchVault.sol");
const source = fs.readFileSync(solPath, "utf8");

/* ---------- 1. compile ---------- */
const input = {
  language: "Solidity",
  sources: { "GharKharchVault.sol": { content: source } },
  settings: {
    evmVersion: "cancun", viaIR: true,
    optimizer: { enabled: true, runs: 200 },
    outputSelection: { "*": { "*": ["abi", "evm.bytecode.object", "evm.deployedBytecode.object"] } },
  },
};
function findImports(importPath) {
  const candidates = [
    path.join(root, "spike", "node_modules", importPath),
    path.join(root, "spike", "node_modules", "@fhevm", "solidity", importPath),
  ];
  for (const c of candidates) if (fs.existsSync(c)) return { contents: fs.readFileSync(c, "utf8") };
  return { error: "File not found: " + importPath };
}
const out = JSON.parse(solc.compile(JSON.stringify(input), { import: findImports }));
const errors = (out.errors || []).filter((e) => e.severity === "error");
check("compile: solc " + solc.version() + " Cancun viaIR, no errors", errors.length === 0,
  errors.map((e) => e.formattedMessage.trim().split("\n")[0]).join("; "));
const artifact = out.contracts?.["GharKharchVault.sol"]?.["GharKharchVault"];
const deployedBytes = artifact ? artifact.evm.deployedBytecode.object.length / 2 : 0;
check("compile: deployed bytecode within EIP-170", deployedBytes > 0 && deployedBytes <= 24576,
  deployedBytes + " bytes");
const fnNames = artifact ? artifact.abi.filter((x) => x.type === "function").map((x) => x.name) : [];
for (const fn of ["createPlan", "confirmEnvelope", "grantAuditor", "planCount", "getPlan", "getEnvelope"]) {
  check("abi: exposes " + fn, fnNames.includes(fn));
}
const createPlanAbi = artifact?.abi.find((x) => x.name === "createPlan");
check("abi: createPlan takes encrypted amounts (bytes32[]) + input proof (bytes), no plaintext amount param",
  !!createPlanAbi &&
  createPlanAbi.inputs.some((i) => i.name === "encryptedAmounts" && i.type === "bytes32[]") &&
  createPlanAbi.inputs.some((i) => i.name === "inputProof" && i.type === "bytes") &&
  !createPlanAbi.inputs.some((i) => /amount/i.test(i.name) && /^uint/.test(i.type)));

/* ---------- 2. source ACL / guard / bounds assertions ---------- */
const has = (re) => re.test(source);
check("chain guard: constructor allows only 97 (BSC testnet) and 31337 (local)",
  has(/block\.chainid != 97 && block\.chainid != 31337/) && has(/revert WrongChain/));
check("chain guard: mainnet 56 is never an allowed chain",
  !/chainid == 56|chainid != 56 &&/.test(source.replace(/\/\/.*$/gm, "")));
check("acl: envelope amount allowThis + allow(sender) + allow(recipient)",
  has(/FHE\.allowThis\(amount\)/) && has(/FHE\.allow\(amount, msg\.sender\)/) &&
  has(/FHE\.allow\(amount, recipients\[i\]\)/));
check("acl: encrypted total allowThis + allow(sender) only (exactly one allow(total,...))",
  has(/FHE\.allowThis\(total\)/) &&
  (source.match(/FHE\.allow\(total,/g) || []).length === 1 &&
  has(/FHE\.allow\(total, msg\.sender\)/));
check("acl: total is FHE.add of envelope handles (computed on ciphertext)",
  has(/FHE\.add\(total, amount\)/));
check("confirm: only assigned recipient (NotRecipient revert)",
  has(/msg\.sender != env\.recipient\) revert NotRecipient\(\)/));
check("confirm: index bounds checked (BadIndex)",
  has(/index >= plan\.envelopes\.length\) revert BadIndex\(\)/));
check("grantAuditor: only sender, single envelope",
  has(/require\(msg\.sender == plan\.sender/) && has(/FHE\.allow\(plan\.envelopes\[index\]\.amount, auditor\)/));
check("bounds: 1..6 envelopes, length match, nonzero recipient, purpose<=5, dueDay 1..28",
  has(/n == 0 \|\| n > MAX_ENVELOPES/) && has(/LengthMismatch/) &&
  has(/recipients\[i\] == address\(0\)/) && has(/purposeCodes\[i\] > MAX_PURPOSE/) &&
  has(/dueDays\[i\] == 0 \|\| dueDays\[i\] > 28/));
check("storage: envelope amount + plan total are euint64 handles, no plaintext amount field",
  has(/euint64 amount;/) && has(/euint64 total;/) &&
  !/(^|[^e\w])uint(64|256) (amount|total)\b/.test(source));
const eventLines = source.split("\n").filter((l) => /^\s*event /.test(l)).join("\n");
check("events: no amount/total in any event (PlanCreated/EnvelopeConfirmed/AuditorGranted)",
  eventLines.length > 0 && !/amount|total/i.test(eventLines), eventLines.trim().split("\n").length + " events");
check("no public-decrypt / makePubliclyDecryptable anywhere",
  !/makePubliclyDecryptable|publicDecrypt/.test(source));

/* ---------- 3. off-chain entitlement model (mirrors contract ACL) ---------- */
// Model of FHE.allow grants in createPlan: envelope -> {contract, sender,
// recipient}; total -> {contract, sender}. Decrypt allowed iff grantee.
function modelPlan(sender, recipients) {
  const envelopes = recipients.map((recipient) => ({
    recipient, grantees: new Set(["contract", sender, recipient]),
  }));
  return { sender, envelopes, totalGrantees: new Set(["contract", sender]) };
}
const S = "0xSender", R1 = "0xRecipient1", R2 = "0xRecipient2", X = "0xStranger";
const plan = modelPlan(S, [R1, R2, R1, R2, R1, R2]);
const canDecryptEnv = (who, i) => plan.envelopes[i].grantees.has(who);
const canDecryptTotal = (who) => plan.totalGrantees.has(who);
const canConfirm = (who, i) => plan.envelopes[i].recipient === who;
check("model: recipient decrypts own envelope", canDecryptEnv(R1, 0) && canDecryptEnv(R1, 2));
check("model: other recipient cannot decrypt envelope 0", !canDecryptEnv(R2, 0));
check("model: stranger cannot decrypt any envelope",
  plan.envelopes.every((_, i) => !canDecryptEnv(X, i)));
check("model: sender decrypts envelopes + total", canDecryptEnv(S, 0) && canDecryptTotal(S));
check("model: recipient cannot decrypt monthly total", !canDecryptTotal(R1) && !canDecryptTotal(R2));
check("model: stranger cannot decrypt total", !canDecryptTotal(X));
check("model: only assigned recipient confirms",
  canConfirm(R1, 0) && !canConfirm(R2, 0) && !canConfirm(X, 0) && !canConfirm(S, 0));

/* ---------- 4. on-chain round-trip evidence cross-check ---------- */
const evidence = JSON.parse(fs.readFileSync(
  path.join(root, "spike", "out", "roundtrip-state.json"), "utf8"));
check("evidence: contract is the deployed testnet vault",
  evidence.contractAddress === "0x0e4d0cec1739ef9146ed0121bfc76add9a86a9eb");
check("evidence: recipient decrypted own envelopes exactly (45000, 12000)",
  evidence.recipientDecrypt?.pass === true &&
  evidence.recipientDecrypt.envelope0 === "45000" &&
  evidence.recipientDecrypt.envelope2 === "12000");
check("evidence: non-recipient + stranger decrypt blocked NOT_ENTITLED",
  Object.values(evidence.nonRecipientDecrypt || {}).length === 2 &&
  Object.values(evidence.nonRecipientDecrypt).every((s) => s.startsWith("PASS") && s.includes("NOT_ENTITLED")));
check("evidence: sender total decrypt exact 120000, recipient total blocked",
  evidence.senderTotalDecrypt?.pass === true &&
  evidence.senderTotalDecrypt.value === "120000" &&
  String(evidence.recipientTotalDecrypt).startsWith("PASS"));
check("evidence: confirm on-chain, envelope 0 status Confirmed, stranger confirm reverts",
  evidence.envelope0StatusAfterConfirm === 1 &&
  String(evidence.nonRecipientConfirm).startsWith("PASS") && !!evidence.confirmTx);
check("evidence: no plaintext amount leak in calldata/logs",
  String(evidence.plaintextLeakCheck).startsWith("PASS"));
check("evidence: verdict GO on chain 97",
  String(evidence.roundTripVerdict).includes("GO") && evidence.roundTripVerdict.includes("97"));

/* ---------- 5. live read-only chain checks (no gas, no tx) ---------- */
const CONTRACT = evidence.contractAddress;
const pc = viem.createPublicClient({
  chain: bscTestnet, transport: viem.http("https://bsc-testnet.bnbchain.org", { timeout: 20000 }),
});
async function live() {
  let chainId;
  try { chainId = await pc.getChainId(); }
  catch (e) {
    skipped("live: RPC reachable", "public BSC testnet RPC unreachable: " + (e.shortMessage || e.message));
    return;
  }
  check("live: RPC chainId is 97 (BSC testnet), not 56", chainId === 97, "chainId=" + chainId);
  const code = await pc.getCode({ address: CONTRACT });
  check("live: contract code present at deployed address", !!code && code.length > 2,
    code ? (code.length - 2) / 2 + " bytes" : "no code");
  const count = await pc.readContract({ address: CONTRACT, abi: artifact.abi, functionName: "planCount" });
  check("live: planCount >= 1", count >= 1n, "planCount=" + count.toString());
  const p0 = await pc.readContract({ address: CONTRACT, abi: artifact.abi, functionName: "getPlan", args: [0n] });
  check("live: plan 0 sender is throwaway deployer, 6 envelopes, total is a handle",
    p0[0].toLowerCase() === evidence.deployer.toLowerCase() && Number(p0[4]) === 6 &&
    /^0x[0-9a-fA-F]{64}$/.test(p0[3]) && p0[3].toLowerCase() === evidence.totalHandle.toLowerCase());
  const e0 = await pc.readContract({ address: CONTRACT, abi: artifact.abi, functionName: "getEnvelope", args: [0n, 0n] });
  check("live: envelope 0 recipient/purpose/due/status match evidence (Confirmed)",
    e0[0].toLowerCase() === evidence.recipients.r1.toLowerCase() &&
    Number(e0[1]) === 0 && Number(e0[2]) === 1 && Number(e0[3]) === 1 &&
    e0[4].toLowerCase() === evidence.envelopeHandles[0].toLowerCase());
  // simulate-only authorization checks (eth_call, nothing sent)
  let strangerReverted = false;
  try {
    await pc.simulateContract({ address: CONTRACT, abi: artifact.abi,
      functionName: "confirmEnvelope", args: [0n, 1n, 1], account: evidence.recipients.stranger });
  } catch { strangerReverted = true; }
  check("live: stranger confirmEnvelope simulation reverts (NotRecipient)", strangerReverted);
  let auditorReverted = false;
  try {
    await pc.simulateContract({ address: CONTRACT, abi: artifact.abi,
      functionName: "grantAuditor", args: [0n, 0n, evidence.recipients.stranger],
      account: evidence.recipients.stranger });
  } catch { auditorReverted = true; }
  check("live: non-sender grantAuditor simulation reverts (only sender)", auditorReverted);
  let recipientSimOk = false;
  try {
    await pc.simulateContract({ address: CONTRACT, abi: artifact.abi,
      functionName: "confirmEnvelope", args: [0n, 0n, 1], account: evidence.recipients.r1 });
    recipientSimOk = true;
  } catch { recipientSimOk = false; }
  check("live: assigned recipient confirmEnvelope simulation succeeds (no tx sent)", recipientSimOk);
}

await live();
console.log("\nRESULT: " + pass + " pass, " + fail + " fail, " + skip + " skip");
console.log("Note: no local FHEVM mock exists here; createPlan execution is proven by the");
console.log("real chain-97 round-trip evidence above, not by a local EVM run.");
process.exit(fail ? 1 : 0);
