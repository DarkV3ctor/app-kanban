import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_START_PARAM, createLoginKey, isLoginCode, isPublicKey, openToken, sealToken } from '../../src/lib/telegram-login.ts';

const TOKEN = 'gho_' + 'a1B2'.repeat(9);

test('the Mini App that asked for the sign-in gets the token', async () => {
  const key = await createLoginKey();
  assert.ok(isPublicKey(key.publicKey));
  const code = await sealToken(key.publicKey, TOKEN);
  assert.ok(isLoginCode(code));
  assert.ok(!code.includes(TOKEN));
  assert.equal(await openToken(key.privateKey, code), TOKEN);
});

test('another key or a changed code does not open it', async () => {
  const key = await createLoginKey();
  const code = await sealToken(key.publicKey, TOKEN);
  await assert.rejects(openToken((await createLoginKey()).privateKey, code));
  await assert.rejects(openToken(key.privateKey, code.slice(0, -4) + (code.endsWith('AAAA') ? 'BBBB' : 'AAAA')));
  await assert.rejects(openToken(key.privateKey, 'login-abc'));
});

test('the code fits into a Telegram link even for the longest GitHub token', async () => {
  const code = await sealToken((await createLoginKey()).publicKey, 'x'.repeat(255));
  assert.ok(code.length <= MAX_START_PARAM, String(code.length));
});

test('other start parameters and broken keys are not taken for a sign-in', () => {
  for (const s of ['', 'board-1', 'login-<b>', 'login-' + 'a'.repeat(MAX_START_PARAM)]) assert.equal(isLoginCode(s), false, s);
  for (const s of [null, '', 'abc', 'A'.repeat(87)]) assert.equal(isPublicKey(s), false, String(s));
});
