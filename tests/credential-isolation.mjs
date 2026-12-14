// Blank configuration must not contact Google, trust default owners or sign sessions.
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { googleClientId, verifyGoogleToken } from '../web/db/google.mjs';
import { isSuper, signStaff, verifyStaff } from '../web/db/staffSession.mjs';
import { idHash } from '../web/db/showrooms.mjs';

const settings = ['GOOGLE_CLIENT_ID', 'GOOGLE_TEST_JWKS', 'SUPER_ADMINS', 'STAFF_SESSION_SECRET', 'STAFF_PEPPER', 'ADMIN_PASSWORD', 'DATABASE_URL'];
const before = Object.fromEntries(settings.map((key) => [key, process.env[key]]));
const originalFetch = globalThis.fetch;
try {
  for (const key of settings) delete process.env[key];
  let requests = 0;
  globalThis.fetch = async () => { requests++; throw new Error('Unexpected external request'); };
  assert.equal(googleClientId(), '');
  await assert.rejects(verifyGoogleToken('unconfigured'), (e) => e.code === 'auth_not_configured');
  assert.equal(requests, 0, 'unconfigured authentication must not contact Google');
  assert.equal(isSuper('owner@example.test'), false);
  assert.equal(isSuper(''), false);
  assert.throws(() => signStaff({ email: 'owner@example.test', role: 'super' }), /not configured/);
  assert.equal(verifyStaff('untrusted.session'), null);
  assert.throws(() => idHash('e', 'owner@example.test'), /not configured/);
  process.env.STAFF_PEPPER = 'isolated-test-pepper';
  const firstHash = idHash('e', 'owner@example.test');
  process.env.STAFF_PEPPER = 'different-test-pepper';
  assert.notEqual(idHash('e', 'owner@example.test'), firstHash);

  process.env.SUPER_ADMINS = 'owner@example.test';
  process.env.STAFF_SESSION_SECRET = 'isolated-test-session-secret';
  assert.equal(isSuper(' OWNER@example.test '), true);
  assert.equal(isSuper('someone-else@example.test'), false);
  const session = signStaff({ email: 'owner@example.test', role: 'super' });
  assert.equal(verifyStaff(session)?.email, 'owner@example.test');
  process.env.STAFF_SESSION_SECRET = 'different-test-session-secret';
  assert.equal(verifyStaff(session), null, 'a different deployment cannot reuse this session');

  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  process.env.GOOGLE_CLIENT_ID = 'owned-test-client';
  process.env.GOOGLE_TEST_JWKS = JSON.stringify({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'isolated-test', alg: 'RS256' }] });
  const encode = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const token = (aud) => {
    const body = `${encode({ alg: 'RS256', kid: 'isolated-test' })}.${encode({ iss: 'https://accounts.google.com', aud, sub: 'test-user', email: 'owner@example.test', email_verified: true, exp: Math.floor(Date.now() / 1000) + 300 })}`;
    return `${body}.${sign('RSA-SHA256', Buffer.from(body), privateKey).toString('base64url')}`;
  };
  assert.equal((await verifyGoogleToken(token('owned-test-client'))).email, 'owner@example.test');
  await assert.rejects(verifyGoogleToken(token('unrelated-test-client')), /aud/);
  assert.equal(requests, 0, 'fixture tests must stay offline');
  console.log('credential isolation: all checks passed');
} finally {
  globalThis.fetch = originalFetch;
  for (const key of settings) {
    if (before[key] === undefined) delete process.env[key];
    else process.env[key] = before[key];
  }
}
