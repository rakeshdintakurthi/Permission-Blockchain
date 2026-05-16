// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title ConsentManager
 * @author Decentralized Consent System
 * @notice Manages user consent permissions for third-party data access on Polygon Mumbai
 * @dev Each user controls which apps can access their data, for how long, and with what scope
 */
contract ConsentManager {
    // ─────────────────────────────────────────────────────────────────────────
    //  Data Structures
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * @dev Represents a single data-access permission granted by a user to an app.
     * @param isGranted  Whether the permission is currently active.
     * @param expiresAt  Unix timestamp after which the permission is no longer valid (0 = never set).
     * @param scope      Comma-separated list of data categories the app may access (e.g. "email,profile").
     */
    struct Permission {
        bool isGranted;
        uint256 expiresAt;
        string scope;
    }

    // ─────────────────────────────────────────────────────────────────────────
    //  State Variables
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * @dev Primary permission store:
     *      userAddress => appAddress => Permission
     * Nested mapping keeps per-user consent data fully isolated.
     */
    mapping(address => mapping(address => Permission)) private _permissions;

    // ─────────────────────────────────────────────────────────────────────────
    //  Events  (emitted for every state change to support full auditability)
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * @dev Emitted when a user grants (or updates) permission for an app.
     * @param user      The data owner who granted the permission.
     * @param app       The third-party application receiving access.
     * @param scope     The data scope allowed (e.g. "email,profile").
     * @param expiresAt Expiry timestamp; 0 means never-expires.
     */
    event PermissionGranted(
        address indexed user,
        address indexed app,
        string scope,
        uint256 expiresAt
    );

    /**
     * @dev Emitted when a user explicitly revokes an existing permission.
     * @param user The data owner who revoked the permission.
     * @param app  The third-party application losing access.
     */
    event PermissionRevoked(address indexed user, address indexed app);

    // ─────────────────────────────────────────────────────────────────────────
    //  External / Public Functions
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * @notice Grant (or refresh) permission for `appAddress` to access the caller's data.
     * @dev    Overwrites any previous permission entry for the same (user, app) pair.
     *         Calling this with a new scope/duration is the standard "update" flow.
     * @param appAddress      Address of the third-party application requesting access.
     * @param scope           Comma-separated data categories (e.g. "email,name,dob").
     * @param durationSeconds How many seconds from now the permission remains valid.
     *                        Pass 0 to grant a permission that never expires.
     */
    function grantPermission(
        address appAddress,
        string calldata scope,
        uint256 durationSeconds
    ) external {
        require(appAddress != address(0), "ConsentManager: invalid app address");
        require(appAddress != msg.sender, "ConsentManager: cannot grant permission to self");
        require(bytes(scope).length > 0,  "ConsentManager: scope cannot be empty");

        // Calculate expiry — 0 durationSeconds means no expiry
        uint256 expiresAt = durationSeconds > 0
            ? block.timestamp + durationSeconds
            : 0;

        _permissions[msg.sender][appAddress] = Permission({
            isGranted: true,
            expiresAt: expiresAt,
            scope: scope
        });

        emit PermissionGranted(msg.sender, appAddress, scope, expiresAt);
    }

    /**
     * @notice Revoke a previously granted permission.
     * @dev    Sets `isGranted` to false but preserves the record for audit purposes.
     *         The backend can still query the struct to see when it was active.
     * @param appAddress Address of the application whose access is being revoked.
     */
    function revokePermission(address appAddress) external {
        require(appAddress != address(0), "ConsentManager: invalid app address");

        Permission storage perm = _permissions[msg.sender][appAddress];
        require(perm.isGranted, "ConsentManager: permission not active");

        perm.isGranted = false;

        emit PermissionRevoked(msg.sender, appAddress);
    }

    /**
     * @notice Check whether `appAddress` currently has valid (granted & non-expired) access
     *         to `userAddress`'s data.
     * @param userAddress The address of the data owner.
     * @param appAddress  The address of the requesting application.
     * @return isValid  True only when the permission is granted AND not expired.
     * @return expiresAt The raw expiry timestamp (0 = no expiry was set).
     * @return scope     The data scope string that was granted.
     */
    function checkPermission(
        address userAddress,
        address appAddress
    )
        external
        view
        returns (
            bool isValid,
            uint256 expiresAt,
            string memory scope
        )
    {
        Permission memory perm = _permissions[userAddress][appAddress];

        // A permission is valid only when:
        //   1. It was explicitly granted.
        //   2. It has not expired (expiresAt == 0 means never-expiring).
        bool notExpired = (perm.expiresAt == 0) || (block.timestamp < perm.expiresAt);
        isValid  = perm.isGranted && notExpired;
        expiresAt = perm.expiresAt;
        scope    = perm.scope;
    }

    /**
     * @notice Retrieve the raw permission struct for a (user, app) pair.
     * @dev    Useful for admin or audit dashboards that need the full record.
     * @param userAddress Data owner.
     * @param appAddress  Third-party application.
     * @return The full Permission struct.
     */
    function getPermission(
        address userAddress,
        address appAddress
    ) external view returns (Permission memory) {
        return _permissions[userAddress][appAddress];
    }
}
