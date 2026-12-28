# Safe Fam — Phase 4 product and implementation requirements

This document records the requested product behavior and the implementation boundaries for the next delivery. A requirement in this document is not evidence that the feature is already operational.

## 1. Recovery credentials

- Account recovery uses exactly two independent cryptographically-random 256-bit values.
- Each value is rendered as 64 lowercase hexadecimal characters. The pair is ordered: code 1 followed by code 2.
- Recovery accepts only the two codes and the new password. It does not ask for username, email, phone, or an existing session.
- The server locates the account through an HMAC-SHA-256 fingerprint of the ordered pair, using a dedicated server secret, then verifies a salted scrypt verifier with constant-time comparison.
- Recovery changes the account password only. Both recovery codes are permanent and immutable; recovery never rotates, replaces, or returns them. Existing sessions and outstanding pairing codes are revoked after successful recovery.
- A global append-only fingerprint registry plus unique database constraints prevents re-issuing a pair, including after rotation or account deletion.
- Screenshots are allowed. The app must not set FLAG_SECURE on the recovery-code screen. Users are warned to store the pair safely and preserve order. No user-facing option, API, or screen for redisplaying stored codes is included in this phase.
- Legacy 24-word recovery credentials are not accepted. The owner has confirmed no accounts were created with that legacy format, so no 24-word migration path is required.

## 2. License commerce

### User purchase flow
- The web account has a license shop.
- The customer chooses a ready-made pack or a custom feature list and specifies the number of targets.
- One target consumes one independent license. Two targets require two independent license records and two activation codes.
- Before payment submission, ask whether the customer can activate now. Explain that each generated activation code expires after a short configurable window (default 30 minutes; maximum 60 minutes).
- The customer submits the order and uploads the card-to-card transfer receipt. Receipt files must be private, size/type limited, malware-scanned where supported, and inaccessible to other customers.
- Order states: draft, awaiting_receipt, submitted, under_review, approved, rejected, cancelled, fulfilled.
- No entitlement is granted merely because a receipt was uploaded. An authorized administrator must approve the order.

### License issuance and activation
- Generate each license from 32 cryptographically random bytes (256 bits); store only a keyed/one-way verifier, never the raw code.
- Codes are unique at the database level and single-use.
- Each license is bound to the purchasing account and a single target slot. It cannot be transferred, reassigned, or moved to another account.
- Activation expiry is enforced server-side using UTC timestamps. Expired, revoked, used, or wrong-owner codes are rejected.
- Activation is atomic: a conditional update must win exactly once before a device is created/bound. Concurrent activation attempts must not create duplicate devices.
- Successful activation consumes the license. The code cannot be reused.
- Deleting a target revokes its device token and cascades/purges the target's collected data according to the retention policy. The consumed license is not restored; a new license is required.
- Separate license IDs, target IDs, validity windows, and idempotency keys isolate simultaneous purchases and identical device metadata. Never use model/name/Android version as a uniqueness key.

## 3. Payment notifications and support
- Every order, receipt, administrator decision, and license issuance is recorded in an immutable audit trail.
- The admin panel is the source of truth for order review.
- A Rubika notification adapter sends the manager an alert when an order is submitted and the admin panel has no active administrator heartbeat. The notification includes a secure order reference, not the receipt itself or any activation secret.
- Rubika credentials are server-side secrets, encrypted at rest and never sent to the app/browser. Delivery failures are retried and visible in an admin notification log.
- The user panel includes support conversations with text messages, order references, and license-delivery events. Only the owner and authorized support/admin roles can read a conversation.
- Support agents may answer questions and deliver an approved license through the authenticated account panel. A chat message alone cannot approve a payment or grant entitlement.

## 4. Android activation and app gate
- First launch presents two choices: scan a license QR or enter the license code manually.
- QR payloads contain only an activation code or a short-lived activation URL; they must not contain account passwords, device tokens, or long-lived secrets.
- After server activation, show the assigned panel/target name and require explicit acknowledgement.
- Then ask the owner to set an app-local access password twice. Minimum length: six characters. Do not apply character-complexity rules.
- Never store the password in plaintext. If the app must verify it on later launches, store only a salted, memory-hard verifier protected by Android Keystore where feasible; explain that a verifier is not the original password.
- Remove biometric login and its settings/permissions.
- Provide the full dashboard after the local gate. Automatic sync is always enabled; there is no user-facing sync-off switch. Sync must still respect feature-specific consent, Android runtime permissions, network availability, and revocation.
- Use a dark, lightweight native UI and keep dependencies minimal.
- On first setup, explain every permission and any foreground/background requirement. Request each Android permission only when the owner starts the corresponding feature, through the official Android permission flow. Never bypass OS restrictions or hide foreground-service notifications.

## 5. SOS visibility
- SOS is an explicit in-app on/off setting, default off.
- When off, the app must not publish an SOS widget, launcher shortcut, notification, or external indicator.
- When on, explain exactly what action occurs, who receives it, and what data is sent. Require an explicit owner action to send an SOS event.
- Turning SOS off removes any SOS-specific shortcut/widget/notification and prevents future sends. It must not silently disable unrelated safety or Android system indicators.

## 6. Web panel layout
- User panel: account/profile, targets, target details, license inventory, purchase shop, order history and receipt status, support chat, privacy/consent controls, and audit/activity history.
- Admin panel: role-protected order queue, private receipt review, approve/reject with reason, license issuance/expiry, target/license revocation, support inbox, manager online heartbeat, Rubika delivery status, and immutable admin audit log.
- Admin APIs must enforce roles server-side. Hiding an admin link in the browser is not authorization.
- User-supplied receipt files must use private object storage and signed, short-lived download URLs.

## 7. Required test matrix before release
- Recovery: correct order succeeds; reversed order fails; one missing/altered code fails; replay fails; old pair fails after rotation; pair remains reserved after account deletion; concurrent recovery permits one winner.
- License: unique generation; expiry boundary; wrong account; replay; concurrent activation; target deletion does not restore license; two identical device metadata submissions remain isolated.
- Commerce: receipt ownership, size/type validation, approval/rejection audit, duplicate submission idempotency, and notification retry.
- Support: cross-account isolation, role checks, message ordering, and delivery audit.
- Android: QR and manual activation, app-gate password verifier, no biometric entry points, dark theme, permission-denial paths, foreground service visibility, and sync retry.
- SOS: default off; no external affordance while off; explicit send while on; off immediately prevents further sends.

## 8. Current implementation status at this commit
Implemented in this branch:
- Two ordered 256-bit recovery codes are generated on registration and rotation.
- Recovery API accepts only the two codes and new password; username is not required.
- Recovery code-pair fingerprints are unique and retained in the historical registry.
- Android recovery UI displays the two codes in order and permits screenshots.
- Biometric login UI and biometric manifest permission have been removed.
- The Android manifest now selects a dark native theme.

Not yet implemented / not release-ready:
- The Android first-launch activation screen is only a UI scaffold; QR scanning and license activation endpoint are not connected.
- The local app password gate and complete single-screen dashboard are not implemented.
- License purchase/order/receipt workflows, admin web panel, support chat, and Rubika notification adapter are not implemented.
- Target deletion with license consumption semantics is not implemented.
- SOS is still only a test endpoint; the requested user-controlled SOS switch and external-affordance lifecycle are not implemented.
- Existing accounts created before encrypted recovery storage was deployed have no recoverable ciphertext; they require a carefully designed re-enrollment path before relying on server-side redisplay.
- No Android device test or successful CI run for this commit has yet been recorded.

Do not deploy or enable paid production sales until the outstanding items and the complete test matrix are implemented and verified.
