# Security Specification — PSB Pondok Pesantren Trubus Iman (Phase 0 TDD)

## 1. Data Invariants
1. **Identity & Admin Integrity**: Only `kaizura01@gmail.com` (`email_verified == true`) or UIDs registered in `/admins/{uid}` by the primary owner may modify `/portal_config/main`, `/wa_queue/{id}`, `/web_versions/{id}`, or review/decide `/applicants/{id}` graduation & verification status.
2. **PII Isolation**: `/applicants/{id}` and `/wa_queue/{id}` contain personal identifiers (NIK, WhatsApp, parent names, home addresses). World-readable `get` or `list` queries on PII collections are strictly forbidden.
3. **Public Non-PII Portal Read**: `/portal_config/main` stores institutional display configuration (school name, motto, countdown schedule, timeline, announcements, form schema, institutional contacts) and allows single-document `get` without `list` so every visitor device updates in real time.
4. **Temporal & Immutable Integrity**: `createdAt` and `updatedAt` MUST equal `request.time`; `createdAt`, `id`, and `ownerUid` MUST remain immutable across updates.
5. **Terminal State Locking**: Once an applicant reaches a decided `graduationStatus` (`Lulus Seleksi`, `Cadangan`, or `Tidak Lulus`), non-admin owners can no longer modify applicant fields.

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. Unauthenticated write to `/portal_config/main` -> `PERMISSION_DENIED`.
2. Signed-in user with `email_verified: false` claiming `kaizura01@gmail.com` writing `/portal_config/main` -> `PERMISSION_DENIED`.
3. Non-admin verified user trying to write `/admins/{uid}` to escalate privileges -> `PERMISSION_DENIED`.
4. Non-admin verified user reading another family's `/applicants/{otherId}` -> `PERMISSION_DENIED`.
5. Non-admin verified user issuing unfiltered `list` query on `/applicants` without `where('ownerUid', '==', uid)` -> `PERMISSION_DENIED`.
6. Shadow field injection (`{ ...validConfig, isHacked: true }`) on `/portal_config/main` -> `PERMISSION_DENIED`.
7. Shadow update on `/applicants/{id}` injecting `graduationStatus: 'Lulus Seleksi'` as a regular authenticated user -> `PERMISSION_DENIED`.
8. Client-spoofed timestamp (`createdAt: '2020-01-01T00:00:00Z'` instead of `request.time`) -> `PERMISSION_DENIED`.
9. Overwriting immutable `ownerUid` or `createdAt` during `update` -> `PERMISSION_DENIED`.
10. ID poisoning (`docId` containing `/`, `$`, spaces, or >128 chars) on single-doc target -> `PERMISSION_DENIED`.
11. Resource poisoning (string > maxLength or `announcements.size() > 30`) -> `PERMISSION_DENIED`.
12. Modifying `/applicants/{id}` after `graduationStatus` is `'Lulus Seleksi'` as non-admin owner -> `PERMISSION_DENIED`.
