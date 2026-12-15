/**
 * Security Rules Negative Test Cases ("Dirty Dozen") for AMC Campus Hub
 * Covers unauthenticated writes, privilege escalation, cross-tenant tampering,
 * immutable field modification, oversized payloads, and spoofed server timestamps.
 */

export const DIRTY_DOZEN_CASES = [
  {
    name: 'Unauthenticated user attempting to create a venue',
    auth: null,
    path: '/venues/venue_evil',
    op: 'create',
    expected: 'DENY',
  },
  {
    name: 'Non-admin student attempting to elevate themselves in /admins/{uid}',
    auth: { uid: 'student_1', email: 'student@amcec.edu.in', email_verified: true },
    path: '/admins/student_1',
    op: 'create',
    data: { uid: 'student_1', role: 'super_admin' },
    expected: 'DENY',
  },
  {
    name: 'Student attempting to create or edit an event',
    auth: { uid: 'student_1', email: 'student@amcec.edu.in', email_verified: true },
    path: '/events/evt_1',
    op: 'create',
    expected: 'DENY',
  },
  {
    name: 'Student attempting to tamper with event title while updating seat count',
    auth: { uid: 'student_1', email: 'student@amcec.edu.in', email_verified: true },
    path: '/events/evt_1',
    op: 'update',
    data: { title_en: 'Hacked', registered_count: 1 },
    expected: 'DENY',
  },
  {
    name: 'Student attempting to list other students PII in /users',
    auth: { uid: 'student_1', email: 'student@amcec.edu.in', email_verified: true },
    path: '/users',
    op: 'list',
    expected: 'DENY',
  },
  {
    name: 'Student attempting to spoof another student UID on registration',
    auth: { uid: 'student_1', email: 'student@amcec.edu.in', email_verified: true },
    path: '/registrations/reg_spoof',
    op: 'create',
    data: { student_uid: 'student_2', status: 'confirmed' },
    expected: 'DENY',
  },
  {
    name: 'Student attempting to self-issue attendance or certificate on registration create',
    auth: { uid: 'student_1', email: 'student@amcec.edu.in', email_verified: true },
    path: '/registrations/reg_cheat',
    op: 'create',
    data: { student_uid: 'student_1', attendance_marked_at: '2026-01-01', certificate_code: 'FAKE' },
    expected: 'DENY',
  },
  {
    name: 'Student attempting to forge a certificate document directly',
    auth: { uid: 'student_1', email: 'student@amcec.edu.in', email_verified: true },
    path: '/certificates/AMC-CERT-FAKE',
    op: 'create',
    expected: 'DENY',
  },
  {
    name: 'Unauthenticated user attempting blanket list read on /certificates',
    auth: null,
    path: '/certificates',
    op: 'list',
    expected: 'DENY',
  },
  {
    name: 'Student submitting out-of-range feedback rating (rating: 99)',
    auth: { uid: 'student_1', email: 'student@amcec.edu.in', email_verified: true },
    path: '/feedback/fb_1',
    op: 'create',
    data: { student_uid: 'student_1', rating: 99 },
    expected: 'DENY',
  },
  {
    name: 'Admin attempting to create venue with malformed path ID containing dots/slashes',
    auth: { uid: 'admin_1', email: 'akash.sahoo0017@gmail.com', email_verified: true },
    path: '/venues/bad.id',
    op: 'create',
    expected: 'DENY',
  },
  {
    name: 'Student attempting to spoof created_at timestamp in past on user profile',
    auth: { uid: 'student_1', email: 'student@amcec.edu.in', email_verified: true },
    path: '/users/student_1',
    op: 'create',
    data: { uid: 'student_1', created_at: '2020-01-01T00:00:00Z' },
    expected: 'DENY',
  },
];
