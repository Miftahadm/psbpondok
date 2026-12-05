# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **Default Deny**: Any unmatched path (including `/test/connection`) is denied for read and write.
2. **Admin-Only Portal Configuration**: `/psb_public/config` is publicly readable by `get` (only for `docId == 'config'`, no collection `list`), and writable strictly by a verified Admin (`isBootstrappedAdmin()` with `email_verified == true` or a trusted `/admins/{uid}` record).
3. **Zero Self-Assigned Privileges**: Users cannot create or modify their own `/admins/{uid}` document; only the bootstrapped admin (`kaizura01@gmail.com`, `email_verified == true`) may manage `/admins/{uid}`.
4. **PII Isolation on Applicants**: `/applicants/{applicantId}` contains sensitive PII (`nik`, `whatsapp`, `email`, `address`). Reads (`get` & `list`) are strictly restricted to `isAdmin()` OR `isVerifiedUser() && resource.data.ownerUid == request.auth.uid`.
5. **Split Public Status Lookup**: `/applicant_status/{regId}` stores ONLY non-PII status fields (`initials`, `level`, `gender`, `currentStage`, `verificationStatus`, `graduationStatus`, `examQueueNumber`, `isPaymentVerified`) and permits `get` only by valid `regId` (NO `list`).
6. **Applicant State & Terminal Lock**: Non-admin applicants may create their own record only with `ownerUid == request.auth.uid`, initial `verificationStatus == 'Menunggu Verifikasi'`, `graduationStatus == 'Belum Ditentukan'`, `isPaymentVerified == false`, and `currentStage in [1, 3]`. Once `graduationStatus` reaches a terminal outcome (`'Lulus Seleksi'` or `'Tidak Lulus'`), non-admin updates are strictly blocked (admin override preserved).
7. **Strict Schema, Bounded Lists & Server Timestamps**: Every document write validates exact key allowlists (`hasAll`/`hasOnly`), `.size()` bounds on every string and list, regex guards on IDs (`^[a-zA-Z0-9_\-]+$`), immutable `createdAt`/`ownerUid`, and server-enforced `request.time`.
8. **Admin-Only Operational Collections**: `/web_versions/{versionId}` and `/wa_queue/{queueId}` are strictly restricted to verified Admins for all operations.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)
1. **Unauthenticated Config Overwrite**: Anonymous user attempts `set` on `/psb_public/config`.
2. **Email Spoofing Admin Bypass**: Signed-in user with `email: 'kaizura01@gmail.com'` but `email_verified: false` attempts to update `/psb_public/config`.
3. **Self-Assigned Admin Escalation**: Non-admin authenticated user attempts to create `/admins/{theirUid}` with `role: 'admin'`.
4. **Shadow Field Injection on Config**: Verified Admin attempts to write `/psb_public/config` with ghost key `isSuperAdmin: true`.
5. **PII Blanket Read on Applicants**: Authenticated non-owner user attempts `get` on `/applicants/santri-001`.
6. **Unscoped List Query on Applicants**: Authenticated non-admin user attempts unscoped `list` on `/applicants` without matching `ownerUid == request.auth.uid`.
7. **Identity Spoofing on Applicant Create**: User A attempts to create `/applicants/santri-spoof` with `ownerUid: 'user-B'`.
8. **Privilege/Outcome Escalation on Applicant Create**: Applicant attempts to create `/applicants/santri-hack` with `graduationStatus: 'Lulus Seleksi'` or `isPaymentVerified: true`.
9. **Terminal State Tampering**: Applicant whose `graduationStatus` is `'Lulus Seleksi'` attempts to update their applicant profile.
10. **Value & Size Poisoning**: Authenticated user attempts to inject a 1500-character string as `applicantId` or a 300-character `fullName` (exceeding `maxLength: 200`).
11. **Client Timestamp Forgery**: Authenticated user attempts to write `createdAt` or `updatedAt` with a backdated client timestamp instead of `request.time`.
12. **Public Enumeration of Status or WA Queue**: Unauthenticated user attempts `list` on `/applicant_status` or `get` on `/wa_queue/waq-1`.
