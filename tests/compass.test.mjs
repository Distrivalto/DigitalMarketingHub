import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const gate = await readFile(new URL('../auth-gate.js', import.meta.url), 'utf8');

test('only an active session can open Compass, and no marketing data leaves the page', () => {
  let change, click, expire;
  const calls = [];
  const button = {
    setAttribute(key, value) { this[key] = value; },
    addEventListener(type, listener) { if (type === 'click') click = listener; },
  };
  const document = {
    createElement: () => button,
    getElementById: () => null,
    querySelector: () => null,
    body: { appendChild() {} },
  };
  const auth = {
    getSession: () => new Promise(() => {}),
    onAuthStateChange(listener) { change = listener; },
  };
  const window = {
    __SUPABASE_CONFIG: { url: 'https://example.invalid' },
    supabase: { createClient: () => ({ auth }) },
    open(...args) { calls.push(args); },
  };
  runInNewContext(gate, {
    window, document, setTimeout(fn) { expire = fn; }, clearTimeout() {},
  });
  const active = { user: { id: 'test' }, expires_at: Math.floor(Date.now() / 1000) + 120 };
  assert.equal(button.hidden, true);
  change('INITIAL_SESSION', null);
  click();
  assert.equal(calls.length, 0);
  change('INITIAL_SESSION', active);
  assert.equal(button.hidden, false);
  assert.match(button['aria-label'], /Ask Compass/);
  assert.equal(calls.length, 0);
  click();
  assert.deepEqual(calls, [[
    'https://valto-ai-suite.vercel.app/compass/embedded/digital-marketing-hub',
    '_blank', 'popup,width=460,height=740,noopener,noreferrer',
  ]]);
  expire();
  assert.equal(button.hidden, true);
  change('INITIAL_SESSION', { ...active, expires_at: 1 });
  assert.equal(button.hidden, true);
  change('INITIAL_SESSION', active);
  change('SIGNED_OUT', null);
  assert.equal(button.hidden, true);
  click();
  assert.equal(calls.length, 1);
});
