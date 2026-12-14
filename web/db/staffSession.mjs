// The showroom staff session (Google sign-in, api/auth.ts): a stateless signed cookie, no database needed.
//   genarch_staff = base64url(JSON {uid, email, name, role, exp}) + "." + HMAC-sha256 (base64url)
// Secret: STAFF_SESSION_SECRET, else sha256 of ADMIN_PASSWORD + DATABASE_URL (both server-only).
//   readStaff(req)            -> {uid, email, name, role} | null (signature + expiry only; /me re-checks the database)
//   sessionCookie(req, user)  -> Set-Cookie value (30 days) · clearCookie(req) -> Set-Cookie that removes it
//   superAdmins() / isSuper(email)   only explicitly configured SUPER_ADMINS; no built-in accounts
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const STAFF_COOKIE = 'genarch_staff';
export const STAFF_DAYS = 30;
// was: export const ROLES = ['client', 'staff', 'admin', 'super'];
// GUEST ACCESS (migration 020): 'guest' = anyone who signed in with Google and had no role (live-demo QR)
export const ROLES = ['guest', 'client', 'staff', 'admin', 'super'];
/** Roles that may open /admin and see the team (an allow-list: a new role never gets in by default). */
export const ADMIN_ROLES = ['admin', 'super'];

const secret = () => process.env.STAFF_SESSION_SECRET
  || ((process.env.ADMIN_PASSWORD || process.env.DATABASE_URL)
    ? createHash('sha256').update(`genarch-staff-v1|${process.env.ADMIN_PASSWORD || ''}|${process.env.DATABASE_URL || ''}`).digest('hex')
    : null);
const mac = (v) => createHmac('sha256', secret()).update(v).digest('base64url');

// The project owner must explicitly supply every super-admin email.
export const superAdmins = () => (process.env.SUPER_ADMINS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
export const isSuper = (email) => {
  const e = String(email ?? '').trim().toLowerCase();
  if (!e) return false;
  return superAdmins().includes(e);
};

export function signStaff(user, days = STAFF_DAYS) {
  if (!secret()) throw new Error('Staff session signing is not configured. Set STAFF_SESSION_SECRET.');
  const body = Buffer.from(JSON.stringify({ uid: user.uid ?? null, email: user.email, name: user.name ?? '', role: user.role,
    exp: Date.now() + days * 86400e3 })).toString('base64url');
  return `${body}.${mac(body)}`;
}

export function verifyStaff(raw) {
  if (!secret()) return null;
  if (typeof raw !== 'string' || raw.length > 2000) return null;
  const [body, sig] = raw.split('.');
  if (!body || !sig) return null;
  const want = Buffer.from(mac(body)), got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!p || typeof p.exp !== 'number' || p.exp < Date.now() || !ROLES.includes(p.role) || typeof p.email !== 'string') return null;
    return { uid: p.uid == null ? null : Number(p.uid), email: p.email, name: p.name ?? '', role: p.role };
  } catch { return null; }
}

const cookieOf = (req) => {
  const c = (req.headers.get('cookie') || '').split(/;\s*/).find((x) => x.startsWith(STAFF_COOKIE + '='));
  return c ? decodeURIComponent(c.slice(STAFF_COOKIE.length + 1)) : null;
};
export const readStaff = (req) => verifyStaff(cookieOf(req));

const https = (req) => {
  const p = (req.headers.get('x-forwarded-proto') || '').split(',')[0].trim();
  if (p) return p === 'https';
  try { return new URL(req.url).protocol === 'https:'; } catch { return false; }
};
export const sessionCookie = (req, user) =>
  `${STAFF_COOKIE}=${signStaff(user)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${STAFF_DAYS * 86400}${https(req) ? '; Secure' : ''}`;
export const clearCookie = (req) => `${STAFF_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${https(req) ? '; Secure' : ''}`;
