import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_START_PARAM, isSealedCode, openCode, sealCode, signInState } from '../../src/lib/telegram-login.ts';

const SITE = 'https://example.github.io/kanban/';
const CODE = 'a1b2c3d4e5f6a7b8c9d0';
const STATE = 'AMbdmDkStateFromFirebase_0123456789';
const github = (params: Record<string, string>) => `https://github.com/login/oauth/authorize?${new URLSearchParams(params)}`;

test('the Mini App that started the sign-in gets the code', async () => {
  const sealed = await sealCode(STATE, CODE);
  assert.ok(isSealedCode(sealed));
  assert.ok(!sealed.includes(CODE));
  assert.equal(await openCode(STATE, sealed), CODE);
});

test('another sign-in or a changed link does not open it', async () => {
  const sealed = await sealCode(STATE, CODE);
  await assert.rejects(openCode(STATE + 'x', sealed));
  await assert.rejects(openCode(STATE, sealed.slice(0, -4) + (sealed.endsWith('AAAA') ? 'BBBB' : 'AAAA')));
  await assert.rejects(openCode(STATE, 'login-abc'));
});

test('other start parameters are not taken for a sign-in', () => {
  for (const s of ['', 'board-1', 'login-<b>', 'login-' + 'a'.repeat(MAX_START_PARAM)]) assert.equal(isSealedCode(s), false, s);
});

test('only GitHub sign-ins that return to this site are forwarded', () => {
  assert.equal(signInState(github({ client_id: 'c', redirect_uri: SITE, state: STATE }), SITE), STATE);
  for (const uri of [
    '',
    'javascript:alert(1)',
    github({ redirect_uri: 'https://evil.example/', state: STATE }),
    github({ redirect_uri: SITE }),
    github({ redirect_uri: SITE, state: STATE }).replace('github.com', 'github.com.evil.example'),
    github({ redirect_uri: SITE, state: STATE }).replace('/login/oauth/authorize', '/login'),
  ]) {
    assert.equal(signInState(uri, SITE), null, uri);
  }
});
