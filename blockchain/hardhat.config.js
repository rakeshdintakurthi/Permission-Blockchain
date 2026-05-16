require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.20",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200, // Optimize for a balance of gas cost vs. deployment size
      },
    },
  },

  networks: {
    // Local Hardhat node — used for unit tests
    hardhat: {
      chainId: 31337,
    },

    // Polygon Amoy testnet (Mumbai was deprecated April 2024)
    amoy: {
      url: process.env.RPC_URL || "https://rpc-amoy.polygon.technology",
      accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : [],
      chainId: 80002,
      gasPrice: 35000000000, // 35 gwei — Amoy minimum tip cap is 25 gwei
    },
  },

  // Etherscan-compatible explorer for Polygon Amoy — used by hardhat-verify
  etherscan: {
    apiKey: {
      polygonAmoy: process.env.POLYGONSCAN_API_KEY || "",
    },
  },

  // Human-readable gas reports after `npx hardhat test`
  gasReporter: {
    enabled: process.env.REPORT_GAS !== undefined,
    currency: "USD",
  },

  paths: {
    sources: "./contracts",
    tests: "./test",
    cache: "./cache",
    artifacts: "./artifacts",
  },
};
