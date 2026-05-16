// src/utils/metamask.js
// MetaMask integration helpers using ethers.js v6.
// Handles wallet connection, signer retrieval, and transaction signing.

import { ethers } from 'ethers';

// ─────────────────────────────────────────────────────────────────────────────
//  Minimal ABI for frontend contract interactions
// ─────────────────────────────────────────────────────────────────────────────
export const CONSENT_MANAGER_ABI = [
  "function grantPermission(address appAddress, string calldata scope, uint256 durationSeconds) external",
  "function revokePermission(address appAddress) external",
  "function checkPermission(address userAddress, address appAddress) external view returns (bool isValid, uint256 expiresAt, string memory scope)",
  "event PermissionGranted(address indexed user, address indexed app, string scope, uint256 expiresAt)",
  "event PermissionRevoked(address indexed user, address indexed app)",
];

// ─────────────────────────────────────────────────────────────────────────────
//  isMetaMaskInstalled
//  Returns true if the MetaMask browser extension is detected.
// ─────────────────────────────────────────────────────────────────────────────
export const isMetaMaskInstalled = () => {
  return typeof window !== 'undefined' && Boolean(window.ethereum?.isMetaMask);
};

// ─────────────────────────────────────────────────────────────────────────────
//  connectWallet
//  Prompts MetaMask to connect and returns { provider, signer, address }.
//  Throws a user-friendly error on failure.
// ─────────────────────────────────────────────────────────────────────────────
export const connectWallet = async () => {
  if (!isMetaMaskInstalled()) {
    throw new Error(
      'MetaMask is not installed. Please install the MetaMask browser extension from https://metamask.io and refresh this page.'
    );
  }

  try {
    // Request account access — will open MetaMask popup
    const browserProvider = new ethers.BrowserProvider(window.ethereum);
    await browserProvider.send('eth_requestAccounts', []);

    const signer = await browserProvider.getSigner();
    const address = await signer.getAddress();

    return { provider: browserProvider, signer, address };
  } catch (err) {
    if (err.code === 4001) {
      // User rejected the connection request
      throw new Error('Wallet connection rejected. Please approve the MetaMask connection request.');
    }
    throw new Error(`Failed to connect wallet: ${err.message}`);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
//  getSigner
//  Returns an ethers.js signer from the current MetaMask account.
//  Use this when you already have a provider and just need the signer.
// ─────────────────────────────────────────────────────────────────────────────
export const getSigner = async () => {
  if (!isMetaMaskInstalled()) {
    throw new Error('MetaMask is not installed.');
  }

  const provider = new ethers.BrowserProvider(window.ethereum);
  return provider.getSigner();
};

// ─────────────────────────────────────────────────────────────────────────────
//  getContractWithSigner
//  Returns a ConsentManager contract instance connected to the user's signer.
//  Transactions sent through this instance will prompt MetaMask for signing.
// ─────────────────────────────────────────────────────────────────────────────
export const getContractWithSigner = async () => {
  const signer = await getSigner();
  const contractAddress = process.env.REACT_APP_CONTRACT_ADDRESS;

  if (!contractAddress || contractAddress === '0x0000000000000000000000000000000000000000') {
    throw new Error(
      'Contract address not configured. Set REACT_APP_CONTRACT_ADDRESS in your .env file.'
    );
  }

  return new ethers.Contract(contractAddress, CONSENT_MANAGER_ABI, signer);
};

// ─────────────────────────────────────────────────────────────────────────────
//  signGrantPermission
//  Sends a grantPermission transaction via MetaMask (user signs on the frontend).
//  This provides user-driven consent on top of the backend's server-side call.
//
//  @param {string} appAddress      - Third-party app Ethereum address
//  @param {string} scope           - Comma-separated data scope string
//  @param {number} durationSeconds - Duration in seconds (0 = never expires)
//  @returns {Promise<string>} Transaction hash
// ─────────────────────────────────────────────────────────────────────────────
export const signGrantPermission = async (appAddress, scope, durationSeconds) => {
  const contract = await getContractWithSigner();

  // This triggers MetaMask popup for the user to review and sign
  const tx = await contract.grantPermission(appAddress, scope, durationSeconds);
  const receipt = await tx.wait();
  return receipt.hash;
};

// ─────────────────────────────────────────────────────────────────────────────
//  signRevokePermission
//  Sends a revokePermission transaction via MetaMask.
//
//  @param {string} appAddress - Third-party app Ethereum address
//  @returns {Promise<string>} Transaction hash
// ─────────────────────────────────────────────────────────────────────────────
export const signRevokePermission = async (appAddress) => {
  const contract = await getContractWithSigner();

  const tx = await contract.revokePermission(appAddress);
  const receipt = await tx.wait();
  return receipt.hash;
};

// ─────────────────────────────────────────────────────────────────────────────
//  getConnectedAddress
//  Returns the currently connected MetaMask account address, or null if not connected.
// ─────────────────────────────────────────────────────────────────────────────
export const getConnectedAddress = async () => {
  if (!isMetaMaskInstalled()) return null;

  try {
    const accounts = await window.ethereum.request({ method: 'eth_accounts' });
    return accounts.length > 0 ? accounts[0].toLowerCase() : null;
  } catch {
    return null;
  }
};

// ─────────────────────────────────────────────────────────────────────────────
//  subscribeToAccountChanges
//  Calls `callback(newAddress)` whenever the user switches MetaMask accounts.
//  Returns a cleanup function.
// ─────────────────────────────────────────────────────────────────────────────
export const subscribeToAccountChanges = (callback) => {
  if (!isMetaMaskInstalled()) return () => {};

  const handler = (accounts) => {
    callback(accounts.length > 0 ? accounts[0].toLowerCase() : null);
  };

  window.ethereum.on('accountsChanged', handler);
  return () => window.ethereum.removeListener('accountsChanged', handler);
};
