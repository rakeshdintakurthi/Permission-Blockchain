// scripts/deploy.js
// Deploys ConsentManager to the configured network (hardhat, amoy, etc.)
// Run: npx hardhat run scripts/deploy.js --network amoy

const { ethers, network } = require("hardhat");
require("dotenv").config();

async function main() {
  console.log("─────────────────────────────────────────────────");
  console.log(" ConsentManager Deployment Script");
  console.log(`  Network : ${network.name}`);
  console.log("─────────────────────────────────────────────────");

  // ── Validate PRIVATE_KEY before anything else ──────────────────────────
  if (!process.env.PRIVATE_KEY) {
    throw new Error(
      "\n❌ PRIVATE_KEY is missing!\n" +
      "   Create a file called .env in the blockchain/ folder with:\n" +
      "   RPC_URL=https://rpc-amoy.polygon.technology\n" +
      "   PRIVATE_KEY=your_wallet_private_key_here\n"
    );
  }

  // Get the deployer account from Hardhat's configured signers
  const signers = await ethers.getSigners();
  if (!signers || signers.length === 0) {
    throw new Error("No signers available. Check your PRIVATE_KEY in blockchain/.env");
  }
  const deployer = signers[0];
  console.log(`  Deployer: ${deployer.address}`);

  // Check deployer balance to avoid confusing "insufficient funds" errors
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`  Balance : ${ethers.formatEther(balance)} MATIC\n`);

  if (balance === 0n) {
    throw new Error(
      "Deployer account has zero balance. " +
        "Fund it with test MATIC via https://mumbaifaucet.com before deploying."
    );
  }

  // Deploy the contract
  console.log("  Deploying ConsentManager…");
  const ConsentManager = await ethers.getContractFactory("ConsentManager");
  const consentManager = await ConsentManager.deploy();
  await consentManager.waitForDeployment();

  const contractAddress = await consentManager.getAddress();
  console.log(`  ✅ ConsentManager deployed to: ${contractAddress}`);

  // Print instructions for updating .env files
  console.log("\n─────────────────────────────────────────────────");
  console.log("  Next steps:");
  console.log(
    `  1. Copy the contract address above into backend/.env as CONTRACT_ADDRESS=${contractAddress}`
  );
  console.log(
    `  2. Copy it into frontend/.env as REACT_APP_CONTRACT_ADDRESS=${contractAddress}`
  );
  console.log(
    "  3. Optionally verify on Polygonscan:\n" +
      `     npx hardhat verify --network mumbai ${contractAddress}`
  );
  console.log("─────────────────────────────────────────────────\n");

  // Return for programmatic use (e.g. in tests)
  return contractAddress;
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n❌ Deployment failed:", error);
    process.exit(1);
  });
