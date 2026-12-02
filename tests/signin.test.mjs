import test from 'node:test';
import assert from 'node:assert/strict';
import { signInAgain } from '../src/d2l.js';
import { BASE } from '../src/config.js';

// A fake background tab that walks through `pages` ([url, status]) one step at a time, and
// moves on to `afterPress` once the sign-in button is pressed.
function fakeBrowser(pages, afterPress = [], hasButton = true) {
  let at = 0;
  let list = pages;
  const log = { created: null, removed: false, pressed: 0 };
  const tabs = {
    create: async (opts) => { log.created = opts; return { id: 7 }; },
    get: async () => {
      const [url, status] = list[Math.min(at++, list.length - 1)];
      return { url, status };
    },
    remove: async () => { log.removed = true; },
  };
  const scripting = {
    executeScript: async () => {
      log.pressed++;
      if (hasButton) { list = afterPress; at = 0; }
      return [{ result: hasButton }];
    },
  };
  return { tabs, scripting, wait: async () => {}, log };
}

const login = [`${BASE}/d2l/login?sessionExpired=1&target=%2fd2l%2fhome`, 'complete'];
const sso = ['https://cufed.carleton.ca/adfs/ls/?SAMLRequest=x', 'complete'];

test('signing in again: Carleton remembers you, so the tab ends up on the Brightspace homepage', async () => {
  const b = fakeBrowser([login], [['', 'loading'], [sso[0], 'loading'], [`${BASE}/d2l/home`, 'complete']]);
  assert.equal(await signInAgain(b), true);
  assert.equal(b.log.pressed, 1);
  assert.equal(b.log.created.active, false);
  assert.ok(b.log.removed);
});

test('signing in again: Carleton asks for a password, so it gives up and closes the tab', async () => {
  const b = fakeBrowser([login], [sso]);
  assert.equal(await signInAgain(b), false);
  assert.equal(b.log.pressed, 1);
  assert.ok(b.log.removed);
});

test('signing in again: no sign-in button on the page, so it gives up', async () => {
  const b = fakeBrowser([login], [], false);
  assert.equal(await signInAgain(b), false);
  assert.ok(b.log.removed);
});

test('signing in again: still signed in, so the login page goes straight to the homepage', async () => {
  const b = fakeBrowser([[`${BASE}/d2l/home`, 'complete']]);
  assert.equal(await signInAgain(b), true);
  assert.equal(b.log.pressed, 0);
});
