// backend/utils/blockchainClient.js
// Singleton factory for ethers.js provider, wallet signer, and contract instance.
// Imported by middleware and route handlers that need to interact with the chain.

const { ethers } = require("ethers");
require("dotenv").config();

// ─────────────────────────────────────────────────────────────────────────────
//  ABI — only the functions and events we call from the backend
//  (A minimal ABI is safer and faster to decode than the full artifact)
// ─────────────────────────────────────────────────────────────────────────────
const CONSENT_MANAGER_ABI = [
  // ── Functions ────────────────────────────────────────────────────────────
  "function grantPermission(address appAddress, string calldata scope, uint256 durationSeconds) external",
  "function revokePermission(address appAddress) external",
  "function checkPermission(address userAddress, address appAddress) external view returns (bool isValid, uint256 expiresAt, string memory scope)",
  "function getPermission(address userAddress, address appAddress) external view returns (tuple(bool isGranted, uint256 expiresAt, string scope))",

  // ── Events ────────────────────────────────────────────────────────────────
  "event PermissionGranted(address indexed user, address indexed app, string scope, uint256 expiresAt)",
  "event PermissionRevoked(address indexed user, address indexed app)",
];

// ─────────────────────────────────────────────────────────────────────────────
//  Validate required environment variables at module load time
// ─────────────────────────────────────────────────────────────────────────────
const { RPC_URL, PRIVATE_KEY, CONTRACT_ADDRESS } = process.env;

if (!RPC_URL) {
  throw new Error("Missing env var: RPC_URL (e.g. https://rpc-mumbai.maticvigil.com)");
}
if (!PRIVATE_KEY) {
  throw new Error(
    "Missing env var: PRIVATE_KEY — the private key of the wallet that will sign transactions on behalf of users"
  );
}
if (!CONTRACT_ADDRESS) {
  throw new Error(
    "Missing env var: CONTRACT_ADDRESS — deploy the contract first and paste the address here"
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  Create ethers.js primitives (module-level singletons — instantiated once)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * JSON-RPC provider pointing at Polygon Mumbai (or whatever RPC_URL is set to).
 * Use this for read-only calls.
 */
const provider = new ethers.JsonRpcProvider(RPC_URL);

/**
 * Wallet signer loaded from the backend's PRIVATE_KEY.
 * This signs transactions (grantPermission / revokePermission) on-chain.
 * IMPORTANT: This wallet must hold a small amount of MATIC to pay gas.
 */
const wallet = new ethers.Wallet(PRIVATE_KEY, provider);

/**
 * Read-write contract instance — connected to the wallet signer.
 * Use `contractReadOnly` for view calls to avoid unnecessary signing overhead.
 */
const contract = new ethers.Contract(CONTRACT_ADDRESS, CONSENT_MANAGER_ABI, wallet);

/**
 * Read-only contract instance — connected to the provider only.
 * Useful for checkPermission and event log queries.
 */
const contractReadOnly = new ethers.Contract(CONTRACT_ADDRESS, CONSENT_MANAGER_ABI, provider);

// ─────────────────────────────────────────────────────────────────────────────
//  Helper utilities
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Checks whether a permission is currently valid on-chain.
 * @param {string} userAddress  Ethereum address of the data owner.
 * @param {string} appAddress   Ethereum address of the requesting app.
 * @returns {Promise<{isValid: boolean, expiresAt: BigInt, scope: string}>}
 */
async function checkPermissionOnChain(userAddress, appAddress) {
  const [isValid, expiresAt, scope] = await contractReadOnly.checkPermission(
    userAddress,
    appAddress
  );
  return { isValid, expiresAt, scope };
}

/**
 * Fetches all PermissionGranted and PermissionRevoked events from the chain.
 * Looks back `blockRange` blocks from the latest block.
 *
 * @param {number} blockRange Number of past blocks to scan (default: 10,000).
 * @returns {Promise<Array<{type, user, app, scope, expiresAt, blockNumber, txHash, timestamp}>>}
 */
async function fetchPermissionEvents(blockRange = 10000) {
  const latestBlock = await provider.getBlockNumber();
  const fromBlock = Math.max(0, latestBlock - blockRange);

  // Query both event types in parallel
  const [grantedLogs, revokedLogs] = await Promise.all([
    contractReadOnly.queryFilter("PermissionGranted", fromBlock, latestBlock),
    contractReadOnly.queryFilter("PermissionRevoked", fromBlock, latestBlock),
  ]);

  // Normalise granted events
  const grantedEvents = grantedLogs.map((log) => ({
    type: "PermissionGranted",
    user: log.args.user,
    app: log.args.app,
    scope: log.args.scope,
    expiresAt: log.args.expiresAt.toString(),
    blockNumber: log.blockNumber,
    txHash: log.transactionHash,
  }));

  // Normalise revoked events
  const revokedEvents = revokedLogs.map((log) => ({
    type: "PermissionRevoked",
    user: log.args.user,
    app: log.args.app,
    scope: null,
    expiresAt: null,
    blockNumber: log.blockNumber,
    txHash: log.transactionHash,
  }));

  // Merge and sort by block number descending (newest first)
  const all = [...grantedEvents, ...revokedEvents].sort(
    (a, b) => b.blockNumber - a.blockNumber
  );

  return all;
}

module.exports = {
  provider,
  wallet,
  contract,          // Read-write (signs with backend wallet)
  contractReadOnly,  // Read-only
  checkPermissionOnChain,
  fetchPermissionEvents,
};
