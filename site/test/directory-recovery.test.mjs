import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const fragment = source.slice(source.indexOf('async function waitForDirectoryRead('), source.indexOf('async function refreshLiveDockZips('));
const context = vm.createContext({});
vm.runInContext(fragment, context);
const recover = context.waitForDirectoryRead;

test('a connector timeout keeps waiting and eventually returns live rows, with a cooldown', async () => {
  let calls = 0; const waits = []; const notices = [];
  const result = await recover(async () => {
    calls++;
    if (calls < 3) throw Object.assign(new Error('No response in time'), {status: 'upstream_error'});
    return {rows: ['live']};
  }, ms => notices.push(ms), async ms => waits.push(ms), () => false);
  assert.deepEqual(result, {rows: ['live']});
  assert.equal(calls, 3);
  assert.deepEqual(waits, [120000, 120000]);
  assert.deepEqual(notices, waits);
});

test('reauthentication, access denial and SQL errors do not loop', async () => {
  for (const status of ['reauthentication_required', 'connector_access_disabled', 'tool_not_allowed', 'binding_unavailable', 'tool_error']) {
    let calls = 0;
    await assert.rejects(recover(async () => { calls++; throw Object.assign(new Error('Permission or SQL failure'), {status}); }, () => assert.fail('must not retry'), async () => {}, () => false));
    assert.equal(calls, 1);
  }
});

test('rate-limit timing is honored and hidden tabs do not start another query', async () => {
  let calls = 0; let hidden = true; const waits = [];
  await recover(async () => {
    calls++;
    if (calls === 1) throw Object.assign(new Error('Busy'), {status: 'rate_limited', retryAfterMs: 180000});
    assert.equal(hidden, false);
    return [];
  }, () => {}, async ms => { waits.push(ms); if (ms === 5000) hidden = false; }, () => hidden);
  assert.deepEqual(waits, [180000, 5000]);
});

test('one pending read stays single-flight until it settles', async () => {
  let finish; let calls = 0;
  const pending = recover(() => { calls++; return new Promise(resolve => { finish = resolve; }); }, () => assert.fail(), async () => assert.fail(), () => false);
  await Promise.resolve();
  assert.equal(calls, 1);
  finish('rows');
  assert.equal(await pending, 'rows');
});
