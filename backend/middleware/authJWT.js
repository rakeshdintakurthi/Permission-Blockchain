// backend/middleware/authJWT.js
// JWT verification middleware.
// Attaches the decoded token payload (userId, walletAddress) to req.user.
// Apply this middleware to any route that requires authentication.

const jwt = require("jsonwebtoken");

/**
 * Middleware that validates a Bearer JWT in the Authorization header.
 * On success, sets req.user = { userId, walletAddress, email }.
 * On failure, responds with 401 Unauthorized.
 */
const authJWT = (req, res, next) => {
  // Extract token from "Authorization: Bearer <token>" header
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Access denied. No token provided. Please log in.",
    });
  }

  const token = authHeader.split(" ")[1];

  try {
    // Verify signature and expiry using the shared JWT_SECRET
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Attach the decoded payload so downstream handlers can use it
    req.user = {
      userId: decoded.userId,
      walletAddress: decoded.walletAddress,
      email: decoded.email,
    };

    next();
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return res.status(401).json({ error: "Token expired. Please log in again." });
    }
    return res.status(401).json({ error: "Invalid token. Please log in again." });
  }
};

module.exports = authJWT;
