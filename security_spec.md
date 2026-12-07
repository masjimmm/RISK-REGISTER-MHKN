# Security Specification — IBPR & Dashboard Program K3RS (Mayapada Hospital Kuningan)

## 1. Data Invariants
1. **Default Deny**: All unmatched paths are denied (`allow read, write: if false`).
2. **Verified Admin Gate**: All write operations (`create`, `update`, `delete`) across `admin_emails`, `ibpr_config`, `ibpr_risks`, and `ibpr_programs` require a Google-authenticated user with `request.auth.token.email_verified == true` who is either the bootstrap admin (`jimmyjuan0305@gmail.com`) or exists in `/admin_emails/{emailKey(email)}`.
3. **PII Isolation**: `/admin_emails` documents contain administrator email addresses. Non-admins cannot list `/admin_emails` or read other admins' documents; signed-in verified users may only `get` their own normalized `emailKey` document to check authorization.
4. **Public View-Only Read**: Visitors can read published risk register records (`ibpr_config/main`, `ibpr_risks` where `isPublished == true`, `ibpr_programs` where `isPublished == true`), but cannot create, modify, or delete any document.
5. **Strict Key & Size Enforcement**: Every entity uses a standalone `isValid[Entity](data)` helper enforcing `hasAll` + `hasOnly`, string `.size()` bounds, numeric range bounds (`keparahan` 0–5, `progress` 0–100, `estimasiBudget >= 0`), bounded arrays (`unitKerjaList.size() <= 50`), valid document IDs (`^[a-zA-Z0-9_\-]+$`), server timestamp (`request.time`), and `updatedByUid == request.auth.uid`.

## 2. The "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Risk Create**: Anonymous visitor tries to create `/ibpr_risks/risk-1`.
2. **Non-Admin Verified User Risk Update**: Authenticated non-whitelisted user tries to update `/ibpr_risks/risk-1`.
3. **Unverified Email Admin Spoof**: Token has `email: "jimmyjuan0305@gmail.com"` with `email_verified: false`.
4. **PII Blanket Read on `/admin_emails`**: Non-admin authenticated user attempts `list` on `/admin_emails` or `get` on `/admin_emails/other_admin_gmail_com`.
5. **Self-Privilege Escalation**: Non-admin user attempts to create `/admin_emails/{theirOwnEmailKey}` with `role: "admin"`.
6. **Shadow Field Injection (Ghost Field)**: Admin attempts to write `ibpr_risks/risk-1` with an extra undeclared field `isSuperAdmin: true`.
7. **ID Poisoning Attack**: Admin attempts to write `/ibpr_risks/invalid$id!with..chars` or a 200-char ID.
8. **Denial-of-Wallet Oversized String**: Admin attempts to write `detailPengendalian` with 50,000 characters (`> 1000`).
9. **Unbounded Array Injection**: Admin attempts to write `ibpr_config/main` with `unitKerjaList` containing 51 items (`> 50`).
10. **Client-Spoofed Timestamp**: Admin attempts to write `updatedAt` with a client-fabricated timestamp instead of `request.time`.
11. **Identity Spoofing on `updatedByUid`**: Admin attempts to write `updatedByUid: "another-uid"` instead of `request.auth.uid`.
12. **Out-of-Range Numeric Poisoning**: Admin attempts to write `ibpr_programs/prog-1` with `progress: 999` or `estimasiBudget: -5000`, or `ibpr_risks/risk-1` with `keparahanAwal: 99`.
