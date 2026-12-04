import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createECDH } from 'node:crypto';
import * as webpush from 'web-push';
import { validSubscription } from '../src/lib/push-validation';

const directory = mkdtempSync(join(tmpdir(), 'swapcommunity-push-'));
const vapid = webpush.generateVAPIDKeys();
Object.assign(process.env, { NODE_ENV: 'test', SIMULATE: '', DATABASE_URL: `file:${directory}/push.db`, VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey });
execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], { env: process.env, stdio: 'pipe' });
const { db } = await import('../src/lib/db');
const { notifyUser, pushTransport } = await import('../src/lib/push');
const key = createECDH('prime256v1'); key.generateKeys();
const keys = { p256dh: key.getPublicKey().toString('base64url'), auth: Buffer.alloc(16, 1).toString('base64url') };
const endpoint = 'https://fcm.googleapis.com/wp/device-a';
after(async () => { await db.$disconnect(); rmSync(directory, { recursive: true, force: true }); });

test('push subscription validation rejects SSRF destinations and malformed encryption keys', () => {
  assert.ok(validSubscription({ endpoint, keys }));
  for (const bad of ['http://fcm.googleapis.com/wp/a', 'https://127.0.0.1/wp/a', 'https://fcm.googleapis.com.attacker.test/wp/a', 'https://user:password@fcm.googleapis.com/wp/a', 'https://fcm.googleapis.com:9443/wp/a', 'https://fcm.googleapis.com/anything', 'https://push.apple.com.attacker.test/a']) assert.equal(validSubscription({ endpoint: bad, keys }), null, bad);
  assert.equal(validSubscription({ endpoint, keys: { ...keys, p256dh: 'invalid' } }), null);
  assert.equal(validSubscription({ endpoint, keys: { ...keys, auth: 'invalid' } }), null);
});

test('notifications reach only the recipient and current sign-ins; expired and revoked devices are excluded', async () => {
  const a = await db.user.create({ data: { name: 'A' } });
  const b = await db.user.create({ data: { name: 'B' } });
  for (const [suffix, userId, sessionHash, expired] of [['a', a.id, 'session-a', false], ['old', a.id, 'expired', true], ['b', b.id, 'session-b', false]] as const) await db.pushSubscription.create({ data: { endpoint: `https://fcm.googleapis.com/wp/${suffix}`, ...keys, userId, sessionHash, expiresAt: new Date(Date.now() + (expired ? -1000 : 60000)) } });
  const sent: string[] = [];
  pushTransport.send = (async sub => { sent.push(sub.endpoint); return { statusCode: 201, body: '', headers: {} }; }) as typeof pushTransport.send;
  const notice = { title: 'New message', body: 'Open the app', url: '/account', tag: 'test' };
  assert.equal(await notifyUser(a.id, notice), 1);
  assert.deepEqual(sent, ['https://fcm.googleapis.com/wp/a']);
  sent.length = 0;
  assert.equal(await notifyUser(a.id, notice, { endpoint: 'https://fcm.googleapis.com/wp/a', sessionHash: 'session-b' }), 0);
  assert.deepEqual(sent, []);
  await db.pushSubscription.deleteMany({ where: { sessionHash: 'session-a' } });
  assert.equal(await notifyUser(a.id, notice), 0);
  assert.equal(await db.pushSubscription.count({ where: { userId: b.id } }), 1);
});

test('an expired push-provider subscription is removed without exposing provider response bodies', async () => {
  const user = await db.user.create({ data: { name: 'Expired provider' } });
  await db.pushSubscription.create({ data: { endpoint: `${endpoint}-expired`, ...keys, userId: user.id, sessionHash: 'expired-provider', expiresAt: new Date(Date.now() + 60000) } });
  pushTransport.send = (async () => { throw { statusCode: 410, body: 'private provider details' }; }) as typeof pushTransport.send;
  assert.equal(await notifyUser(user.id, { title: 'Test', body: 'Test', url: '/account', tag: 'test' }), 0);
  assert.equal(await db.pushSubscription.count({ where: { userId: user.id } }), 0);
});
