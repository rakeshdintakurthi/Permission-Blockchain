# ⛓️ ConsentChain — Decentralized Digital Consent & Data Sharing System

A production-ready full-stack dApp that lets users control exactly who accesses their personal data via on-chain, verifiable consent stored on **Polygon Mumbai testnet**.

---

## 🏗️ Architecture Overview

```
consent-system/
├── blockchain/          ← Hardhat + Solidity smart contract
├── backend/             ← Node.js + Express API (JWT, MongoDB, ethers.js)
└── frontend/            ← React 18 + ethers.js + MetaMask integration
```

**Data flow:**
1. User registers → JWT issued → links MetaMask wallet
2. Third-party app submits an access request (via API)
3. User reviews request in dashboard → clicks **Approve**
4. Backend wallet calls `grantPermission()` on-chain; MetaMask also signs
5. Every future `GET /api/data/:userId` call is gated by `verifyConsent` middleware which checks the live blockchain state
6. User can revoke at any time → on-chain state updated instantly

---

## ⚙️ Prerequisites

| Tool | Version |
|------|---------|
| Node.js | ≥ 18.x |
| npm | ≥ 9.x |
| MongoDB | Local or Atlas |
| MetaMask | Browser extension |
| MATIC (test) | From [mumbaifaucet.com](https://mumbaifaucet.com) |

---

## 🚀 Setup Instructions

### Step 1 — Clone & Install Dependencies

```bash
# Install blockchain dependencies
cd consent-system/blockchain
npm install

# Install backend dependencies
cd ../backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

---

### Step 2 — Compile & Deploy the Smart Contract

```bash
cd consent-system/blockchain

# Compile ConsentManager.sol
npx hardhat compile

# Run unit tests (12 test cases)
npx hardhat test

# Deploy to Polygon Mumbai testnet
npx hardhat run scripts/deploy.js --network mumbai
```

> **Note:** The deploy script will print the contract address. Copy it — you'll need it in Step 3.

To deploy locally for development:
```bash
npx hardhat run scripts/deploy.js --network hardhat
```

---

### Step 3 — Configure Environment Variables

#### Backend

```bash
cd consent-system/backend
cp .env.example .env
```

Edit `backend/.env`:
```env
MONGO_URI=mongodb://localhost:27017/consent_system
JWT_SECRET=<generate with: node -e "console.log(require('crypto').randomBytes(64).toString('hex'))">
RPC_URL=https://rpc-mumbai.maticvigil.com
PRIVATE_KEY=<your backend signer wallet private key>
CONTRACT_ADDRESS=<deployed ConsentManager address from Step 2>
PORT=5000
FRONTEND_URL=http://localhost:3000
```

> ⚠️ **Security:** The `PRIVATE_KEY` is for the backend signer wallet only — never your main wallet. Fund it with a small amount of test MATIC for gas.

#### Frontend

```bash
cd consent-system/frontend
cp .env.example .env
```

Edit `frontend/.env`:
```env
REACT_APP_API_URL=http://localhost:5000
REACT_APP_CONTRACT_ADDRESS=<same address as CONTRACT_ADDRESS above>
```

---

### Step 4 — Start MongoDB

```bash
# If running locally:
mongod --dbpath /your/data/path

# Or connect to MongoDB Atlas (set MONGO_URI to your Atlas connection string)
```

---

### Step 5 — Run the Backend

```bash
cd consent-system/backend
npm run dev     # Uses nodemon for hot-reload
# or
npm start       # Production mode
```

Backend runs at: **http://localhost:5000**

Health check: `GET http://localhost:5000/api/health`

---

### Step 6 — Run the Frontend

```bash
cd consent-system/frontend
npm start
```

Frontend runs at: **http://localhost:3000**

---

## 🦊 MetaMask Setup

1. Install MetaMask from [metamask.io](https://metamask.io)
2. Add Polygon Mumbai network:
   - **Network Name:** Mumbai Testnet
   - **RPC URL:** `https://rpc-mumbai.maticvigil.com`
   - **Chain ID:** `80001`
   - **Currency:** MATIC
   - **Explorer:** `https://mumbai.polygonscan.com`
3. Get test MATIC: [https://mumbaifaucet.com](https://mumbaifaucet.com)
4. Connect MetaMask when prompted in the app

---

## 📡 API Reference

### Authentication

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register with username, email, password, walletAddress |
| POST | `/api/auth/login` | Login → returns JWT |
| PATCH | `/api/auth/wallet` | Link/update wallet address (requires JWT) |

### Permissions *(requires JWT in Authorization header)*

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/permissions/request` | Third-party app submits an access request |
| POST | `/api/permissions/grant` | User approves request → calls `grantPermission()` on-chain |
| POST | `/api/permissions/revoke` | User revokes → calls `revokePermission()` on-chain |
| POST | `/api/permissions/deny` | User denies a pending request (no on-chain action) |
| GET | `/api/permissions/pending` | List pending requests for the authenticated user |
| GET | `/api/permissions/active` | List approved permissions for the authenticated user |
| GET | `/api/permissions/history` | Fetch all on-chain events from blockchain logs |

### Protected Data *(requires JWT + X-App-Address header + valid on-chain consent)*

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/data/:userId` | Returns data filtered by consented scope |
| POST | `/api/data/seed` | Seed sample data records for testing |

**Data request example:**
```bash
curl -H "Authorization: Bearer <JWT>" \
     -H "X-App-Address: 0xYourAppAddress" \
     http://localhost:5000/api/data/<userId>
```

---

## 🧪 Smart Contract Tests

```bash
cd consent-system/blockchain
npx hardhat test
```

**Test suite covers:**
1. ✅ `grantPermission` — happy path with event emission
2. ✅ Grant with never-expiring permission (duration = 0)
3. ✅ Revert on zero address / self-grant / empty scope
4. ✅ Update (re-grant) existing permission
5. ✅ `revokePermission` — happy path with event emission
6. ✅ Revert on double-revoke
7. ✅ `checkPermission` — expired permission returns `false`
8. ✅ Never-expiring permission stays valid after 1 year
9. ✅ Never-granted permission returns `false`
10. ✅ Permissions are isolated between users
11. ✅ Cannot revoke another user's permission
12. ✅ `getPermission` — raw struct reflects revoked state

---

## 🔐 Security Notes

- Passwords are hashed with **bcrypt** (12 rounds)
- JWTs expire after **7 days**
- **Rate limiting:** 100 req/15min globally; 10 req/15min for auth routes
- **Helmet.js** sets secure HTTP headers
- The `verifyConsent` middleware runs on **every** data API request — not just at grant time
- The backend private key signs contract calls; users can **also** sign via MetaMask for dual confirmation
- Scope filtering ensures apps only receive data within their granted scope

---

## 📁 Project Structure

```
consent-system/
├── blockchain/
│   ├── contracts/
│   │   └── ConsentManager.sol      ← Solidity ^0.8.20 consent contract
│   ├── scripts/
│   │   └── deploy.js               ← Hardhat deploy script
│   ├── test/
│   │   └── ConsentManager.test.js  ← 12-case test suite
│   ├── hardhat.config.js
│   └── package.json
│
├── backend/
│   ├── models/
│   │   ├── User.js                 ← Mongoose user schema
│   │   ├── DataRecord.js           ← User data records
│   │   └── AccessRequest.js        ← Permission request lifecycle
│   ├── routes/
│   │   ├── auth.js                 ← Register / Login / Wallet link
│   │   ├── permissions.js          ← Request / Grant / Revoke / History
│   │   └── data.js                 ← Consent-gated data endpoints
│   ├── middleware/
│   │   ├── authJWT.js              ← JWT verification
│   │   └── verifyConsent.js        ← On-chain consent check
│   ├── utils/
│   │   └── blockchainClient.js     ← ethers.js provider/wallet/contract
│   ├── server.js
│   ├── package.json
│   └── .env.example
│
└── frontend/
    ├── public/
    │   └── index.html
    ├── src/
    │   ├── pages/
    │   │   ├── Login.jsx           ← Login with MetaMask auto-connect
    │   │   ├── Register.jsx        ← Register with wallet auto-fill
    │   │   ├── Dashboard.jsx       ← Pending requests + active permissions
    │   │   └── AuditLog.jsx        ← On-chain event history
    │   ├── components/
    │   │   ├── NavBar.jsx          ← Wallet status + navigation
    │   │   ├── PermissionCard.jsx  ← Live expiry countdown + revoke
    │   │   └── RequestModal.jsx    ← Approve/deny with MetaMask signing
    │   ├── utils/
    │   │   ├── metamask.js         ← ethers.js wallet helpers
    │   │   └── api.js              ← Axios with JWT interceptor
    │   ├── App.js                  ← React Router + protected routes
    │   ├── index.js
    │   └── index.css               ← Global dark glassmorphism design system
    ├── package.json
    └── .env.example
```

---

## 🛠️ Common Issues

| Issue | Fix |
|-------|-----|
| `Cannot find module 'dotenv'` | Run `npm install` in the relevant directory |
| `Missing env var: CONTRACT_ADDRESS` | Deploy the contract first and set the address in `.env` |
| MetaMask not connecting | Ensure you're on Mumbai testnet (Chain ID 80001) |
| `insufficient funds` on deploy | Fund your wallet with test MATIC from the faucet |
| MongoDB connection refused | Start `mongod` or check your Atlas connection string |
| `CALL_EXCEPTION` from contract | Ensure the backend wallet is funded with MATIC for gas |
| 403 from `/api/data/:userId` | The app hasn't been granted permission, or it has expired |

---

## 📜 License

MIT — Use freely, but always handle user data with care.
