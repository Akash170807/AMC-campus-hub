# Security Specification: AMC Campus Hub

## Roles & Authentication
- **Authenticated User (`isAuthenticated`)**: `request.auth != null && request.auth.token.email_verified == true`.
- **Bootstrap Admin (`isAdmin`)**: `isAuthenticated() && (request.auth.token.email == 'akash.sahoo0017@gmail.com' || exists(/databases/$(database)/documents/admins/$(request.auth.uid)))`.
- **Owner (`isOwner(uid)`)**: `isAuthenticated() && request.auth.uid == uid`.

## Access Control Matrix
- `site_settings/{settingId}`: Public `read`. Admin-only `write`.
- `event_categories/{categoryId}`: Public `read`. Admin-only `write`.
- `venues/{venueId}`: Public `read`. Admin-only `write`.
- `events/{eventId}`: Public `read`. Admin-only `create` and `delete`. `update` allowed for Admins, OR authenticated students changing ONLY `registered_count` by +/- 1 within `[0, max_seats]` and `updated_at`.
- `announcements/{announcementId}`: Public `read`. Admin-only `write`.
- `admins/{adminUid}`: `get` allowed by owner or Admin; `list`, `create`, `update`, `delete` allowed by Admin only (strictly preventing privilege escalation).
- `users/{userUid}`: `read` by owner or Admin (no blanket public list). `create` by owner (`uid == userUid`, `is_active == true`) or Admin. `update` by Admin (active flag) or owner (profile fields + language, immutable `uid` & `created_at`). `delete` by owner or Admin.
- `registrations/{regId}`: `read` by Admin or owning student (`resource.data.student_uid == request.auth.uid`). `create` by owning student (`status == 'confirmed'`, `attendance_marked_at == null`, `certificate_code == null`). `update` by Admin (attendance/certificate) or owning student (cancel ONLY `status == 'cancelled'`). `delete` by Admin or owning student.
- `waiting_list/{waitId}`: `read` by Admin or owning student. `create` by owning student (`status == 'waiting'`). `update` by Admin or owning student (`status in ['confirmed', 'cancelled']`). `delete` by Admin or owning student.
- `attendance/{attId}`: `read` by Admin or owning student. Admin-only `create`, `update`, `delete`.
- `certificates/{certId}`: `get` public for certificate authenticity verification by exact `certificate_code`; `list` allowed only for Admin or owning student (`resource.data.student_uid == request.auth.uid`). Admin-only `create`, `update`, `delete`.
- `feedback/{fbId}`: `read` by Admin or owning student. `create` by owning student (`rating >= 1 && rating <= 5`). `update`/`delete` by Admin or owning student.
- `notifications/{notifId}`: `read` by Admin or authenticated user when `student_uid == request.auth.uid || student_uid == null`. `create`/`delete` by Admin. `update` by Admin or owning student marking `is_read == true` only.
- `test/connection`: Public `get` only for startup connection verification.
