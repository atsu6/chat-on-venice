const {test} = require('node:test');
const assert = require('node:assert/strict');
const {worker, agentHarness, keyFor, senderFor, tick, read, clone} = require('./venice-bridge-harness.cjs');

const missing = '作業タブがありません。先に tab_open(url) を実行してください。';

test('manifest registers the bridge only for Venice in ISOLATED/document_start', () => {
  const manifest = JSON.parse(read('manifest.json'));
  const entries = manifest.content_scripts.filter(row => row.js.includes('venice-bridge.js'));
  assert.equal(entries.length, 1);
  assert.deepEqual(entries[0], {matches: ['https://venice.ai/*'], js: ['venice-bridge.js'],
    world: 'ISOLATED', run_at: 'document_start'});
});

test('tab_open and DOM tools travel through both worlds and leave the brain intact', async t => {
  const h = agentHarness(t, {html: '<button id="work">work only</button>'});
  const brainHtml = h.brain.document.body.innerHTML;
  assert.equal(h.calls.length, 0);
  assert.deepEqual(clone(await h.api.executeTool('query', {selector: 'button'})), {ok: false, error: missing});
  assert.deepEqual(clone(await h.api.executeTool('tab_open', {url: 'https://example.test/work'})), {
    ok: true, result: 'https://example.test/work'
  });
  const result = await h.api.executeTool('query', {selector: 'button'});
  assert.equal(result.result.matches[0].id, 'work');
  assert.equal(h.store[keyFor(1)], 10);
  assert.ok(h.runtimeMessages.every(message => message.type === 'cos-venice-bridge'));
  assert.ok(h.runtimeMessages.every(message => typeof message.id === 'string'));
  assert.equal(h.calls.find(call => call[0] === 'execute')[1].target.tabId, 10);
  assert.equal(h.brain.document.body.innerHTML, brainHtml);
  assert.equal(h.tabs.get(1).url, senderFor(1).url);
  assert.equal(h.prompts.length, 0);
});

test('all DOM tools report no working tab instead of operating on Venice', async t => {
  const h = agentHarness(t);
  for (const name of ['query', 'read_text', 'click_selector', 'scroll']) {
    assert.deepEqual(clone(await h.api.executeTool(name)), {ok: false, error: missing});
  }
  for (const op of ['eval', 'activate', 'close']) {
    assert.deepEqual(clone(await h.request(op)), {ok: false, error: missing});
  }
  assert.equal(h.calls.length, 0);
});

test('ensureTab creates inactive, reuses by navigation, activates and closes the owned tab', async t => {
  const h = worker(t);
  assert.equal((await h.request('ensureTab', {url: 'https://example.test/one'})).result.tabId, 10);
  assert.equal(h.calls[0][0], 'create');
  assert.equal(h.calls[0][1].active, false);
  const second = await h.request('ensureTab', {url: 'https://example.test/two'});
  assert.deepEqual(clone(second), {ok: true, result: {tabId: 10, url: 'https://example.test/two'}});
  assert.equal(h.calls.filter(call => call[0] === 'create').length, 1);
  assert.equal((await h.request('activate')).ok, true);
  assert.equal(h.tabs.get(10).active, true);
  assert.equal((await h.request('close')).ok, true);
  assert.equal(h.store[keyFor(1)], undefined);
  assert.equal(h.tabs.has(10), false);
  assert.equal(h.tabs.has(1), true);
  assert.equal((await h.request('activate')).error, missing);
});

test('session tab ownership survives service-worker restart', async t => {
  const first = worker(t);
  await first.request('ensureTab', {url: 'https://example.test/one'});
  const restarted = worker(t, {storage: first.store, tabs: first.tabs});
  const result = await restarted.request('ensureTab', {url: 'https://example.test/two'});
  assert.equal(result.result.tabId, 10);
  assert.equal(restarted.calls.filter(call => call[0] === 'create').length, 0);
});

test('concurrent requests serialize per brain; different brains do not share work tabs', async t => {
  const h = worker(t);
  const results = await Promise.all([
    h.request('ensureTab', {url: 'https://example.test/one'}),
    h.request('ensureTab', {url: 'https://example.test/two'})
  ]);
  assert.deepEqual(results.map(reply => reply.result.tabId), [10, 10]);
  h.tabs.set(3, {id: 3, url: senderFor(3).url, status: 'complete'});
  assert.equal((await h.request('ensureTab', {url: 'https://example.test/other'}, senderFor(3))).result.tabId, 11);
  assert.equal(h.store[keyFor(1)], 10);
  assert.equal(h.store[keyFor(3)], 11);
});

test('a manually closed work tab is cleared and only ensureTab recreates it', async t => {
  const h = worker(t);
  await h.request('ensureTab', {url: 'https://example.test/'});
  await h.chrome.tabs.remove(10);
  assert.equal((await h.request('eval', {name: 'query', args: {selector: 'body'}})).error, missing);
  assert.equal(h.store[keyFor(1)], undefined);
  assert.equal(h.calls.filter(call => call[0] === 'create').length, 1);
  assert.equal((await h.request('ensureTab', {url: 'https://example.test/'})).result.tabId, 11);
});

test('ensureTab waits for navigation before resolving and removes navigation listeners', async t => {
  const h = worker(t, {slowNavigation: true});
  let resolved = false;
  const opening = h.request('ensureTab', {url: 'https://example.test/start'}).then(reply => { resolved = true; return reply; });
  await tick();
  assert.equal(resolved, false);
  assert.equal(h.updates.size, 2); // One permanent grant-lifecycle listener plus navigation.
  h.complete(10, 'https://example.test/redirected');
  assert.equal((await opening).result.url, 'https://example.test/redirected');
  assert.equal(h.updates.size, 1); // Only the permanent grant-lifecycle listener remains.
  assert.equal(h.removals.size, 1);
});

test('navigation timeout and closing during navigation return errors without retrying', async t => {
  const timers = new Map();
  const h = worker(t, {slowNavigation: true, timers: {
    setTimeout(fn, ms) { timers.set(1, {fn, ms}); return 1; }, clearTimeout(id) { timers.delete(id); }
  }});
  const opening = h.request('ensureTab', {url: 'https://example.test/'});
  await tick();
  assert.equal(timers.get(1).ms, 30_000);
  timers.get(1).fn();
  assert.match((await opening).error, /30秒.*タイムアウト/);
  assert.equal(h.updates.size, 1); // Only the permanent grant-lifecycle listener remains.
  assert.equal(h.removals.size, 1);
  assert.equal(timers.size, 0);
  const reopening = h.request('ensureTab', {url: 'https://example.test/next'});
  await tick();
  await h.chrome.tabs.remove(10);
  assert.match((await reopening).error, /閉じられ/);
  assert.equal(h.calls.filter(call => call[0] === 'create').length, 1);
});

test('background rejects foreign senders, frames and navigation away from the brain', async t => {
  const h = worker(t);
  for (const sender of [
    {...senderFor(1), id: 'other-extension'}, {...senderFor(1), frameId: 1},
    {...senderFor(1), url: 'https://venice.ai.evil.test/'},
    {...senderFor(1), origin: 'https://other.test'}, {...senderFor(1), tab: undefined}
  ]) {
    assert.equal((await h.request('ensureTab', {url: 'https://example.test/'}, sender)).ok, false);
  }
  h.tabs.get(1).url = 'https://other.test/';
  assert.match((await h.request('ensureTab', {url: 'https://example.test/'})).error, /navigated away/);
  assert.equal(h.calls.length, 0);
});

test('bad URLs and corrupted ownership never navigate or close the brain', async t => {
  const h = worker(t);
  for (const url of ['javascript:alert(1)', 'chrome://extensions', 'file:///private', '/relative', undefined]) {
    assert.equal((await h.request('ensureTab', {url})).ok, false);
  }
  h.store[keyFor(1)] = 1;
  for (const op of ['ensureTab', 'activate', 'close', 'eval']) {
    assert.equal((await h.request(op, {url: 'https://example.test/'})).ok, false);
  }
  assert.equal(h.calls.length, 0);
});

test('only fixed DOM function names can be injected; scripting denial is not retried', async t => {
  const h = worker(t, {owned: true});
  for (const name of ['constructor', 'toString', 'fetch', '() => alert(1)']) {
    assert.match((await h.request('eval', {name})).error, /未登録のDOMツール/);
  }
  assert.equal(h.calls.length, 0);
  let calls = 0;
  h.chrome.scripting.executeScript = async () => { calls++; throw new Error('synthetic scripting permission denied'); };
  assert.match((await h.request('eval', {name: 'query', args: {selector: 'body'}})).error, /permission denied/);
  assert.equal(calls, 1);
  assert.equal((await h.request('other')).ok, false);
});

test('storage and browser errors preserve recovery rather than creating duplicate tabs', async t => {
  const h = worker(t);
  h.chrome.storage.session.set = async () => { throw new Error('synthetic storage full'); };
  assert.match((await h.request('ensureTab', {url: 'https://example.test/'})).error, /storage full/);
  assert.equal(h.tabs.has(10), false); // A tab without a saved owner is rolled back.
  const owned = worker(t, {owned: true});
  owned.chrome.tabs.get = async id => {
    if (id === 1) return {id: 1, url: senderFor(1).url};
    throw new Error('synthetic tabs access denied');
  };
  assert.match((await owned.request('ensureTab', {url: 'https://example.test/'})).error, /access denied/);
  assert.equal(owned.store[keyFor(1)], 2);
  assert.equal(owned.calls.length, 0);
});

test('ISOLATED ignores wrong origins and sources and forwards only the fixed message type', async t => {
  const h = agentHarness(t);
  const request = {id: 'synthetic-id', op: 'ensureTab', args: {url: 'https://example.test/'}, type: 'settings_set'};
  for (const [origin, source] of [['https://other.test', h.brain], ['https://venice.ai', null]]) {
    h.brain.dispatchEvent(new h.brain.MessageEvent('message', {data: {__cosVeniceBridge: request}, origin, source}));
  }
  await tick();
  assert.deepEqual(h.runtimeMessages.map(message => message.op), ['localDocument']);
  h.brain.postMessage({__cosVeniceBridge: request}, 'https://venice.ai');
  await tick();
  assert.equal(h.runtimeMessages[1].type, 'cos-venice-bridge');
  assert.equal(h.runtimeMessages[1].id, 'synthetic-id');
});

test('runtime disconnects and empty replies become tool errors', async t => {
  const h = agentHarness(t);
  h.isolatedChrome.runtime.sendMessage = async () => { throw new Error('synthetic extension disconnected'); };
  assert.match((await h.api.executeTool('query', {selector: 'body'})).error, /extension disconnected/);
  h.isolatedChrome.runtime.sendMessage = async () => undefined;
  assert.match((await h.api.executeTool('query', {selector: 'body'})).error, /no valid reply/);
});

test('MAIN correlates replies by id, origin and source and cleans up a timed-out request', async t => {
  const h = agentHarness(t);
  h.isolatedChrome.runtime.sendMessage = () => new Promise(() => {});
  let request, resolved = false;
  h.brain.addEventListener('message', event => { if (event.data.__cosVeniceBridge) request = event.data.__cosVeniceBridge; });
  const pending = h.api.executeTool('query', {selector: 'body'}).then(value => { resolved = true; return value; });
  await tick();
  for (const [id, origin, source] of [
    ['wrong-id', 'https://venice.ai', h.brain], [request.id, 'https://other.test', h.brain],
    [request.id, 'https://venice.ai', null]
  ]) {
    h.brain.dispatchEvent(new h.brain.MessageEvent('message', {
      data: {__cosVeniceBridgeReply: {id, ok: true, result: 'wrong'}}, origin, source
    }));
  }
  await tick();
  assert.equal(resolved, false);
  h.brain.postMessage({__cosVeniceBridgeReply: {id: request.id, ok: true, result: 'matched'}}, 'https://venice.ai');
  assert.equal((await pending).result, 'matched');
  let timeout, cleared = 0;
  h.brain.setTimeout = (fn, ms) => { assert.equal(ms, 45_000); timeout = fn; return 42; };
  h.brain.clearTimeout = id => { assert.equal(id, 42); cleared++; };
  const timed = h.api.executeTool('query', {selector: 'body'});
  timeout();
  assert.match((await timed).error, /bridge timed out.*eval/);
  assert.equal(cleared, 1);
});

test('existing non-Venice message dispatch and unknown-message behavior are unchanged', async t => {
  const h = worker(t);
  assert.deepEqual(clone(await h.send({type: 'synthetic_echo', value: 7})), {ok: true, result: 7});
  assert.deepEqual(clone(await h.send({type: 'unknown'})), {ok: false, error: 'unknown_message'});
  assert.equal(h.calls.length, 0);
});

test('runTask opens a work tab, reads its DOM and feeds the results back to the synthetic model', async t => {
  const h = agentHarness(t, {html: '<main id="destination">destination only</main>', replies: [
    {action: 'tool', name: 'tab_open', args: {url: 'https://example.test/destination'}},
    {action: 'tool', name: 'query', args: {selector: 'main'}}, {action: 'done', summary: 'read work tab'}
  ]});
  assert.deepEqual(clone(await h.api.runTask('inspect destination')), {summary: 'read work tab', steps: [
    {name: 'tab_open', ok: true}, {name: 'query', ok: true}, {name: 'done', ok: true}
  ]});
  assert.ok(h.prompts[1].includes('"result":"https://example.test/destination"'));
  assert.ok(h.prompts[2].includes('"id":"destination"'));
  assert.ok(h.prompts[0].includes('作業用タブ'));
  assert.equal(h.tabs.get(1).url, senderFor(1).url);
});


// Exercise the shipped grant lifecycle, not a model of the URL decision.
async function draftGrant(t) {
  const url = 'https://venice.ai/chat/agent', requests = [];
  const h = worker(t, {tabs: new Map([[1, {id: 1, url, status: 'complete'}]]),
    localTransport: async (path, init) => {
      requests.push({path, body: JSON.parse(init.body)});
      return path === '/venice/grant/request'
        ? {ok: true, data: {runId: '11111111-1111-4111-8111-111111111111'}}
        : {ok: true, data: {revoked: true}};
    }});
  const sender = {...senderFor(1), url};
  assert.equal((await h.request('requestGrant', {}, sender)).ok, true);
  const update = async change => {
    if (change.url) h.tabs.get(1).url = change.url;
    await Promise.all([...h.updates].map(fn => fn(1, change)));
  };
  return {...h, sender, update, requests, binding: () => h.store['cosVeniceGrant:1']};
}

test('the first same-document chat id preserves the approved run and history owner', async t => {
  const h = await draftGrant(t);
  const before = clone(h.binding());
  const url = 'https://venice.ai/chat/agent/created-chat';
  await h.update({url});
  assert.deepEqual(clone(h.binding()), {...before, tabUrl: url});
  assert.equal(h.requests.filter(row => row.path.endsWith('/revoke')).length, 0);
  assert.equal((await h.request('runEvent', {event: {type: 'failed', reason: 'synthetic'}}, {...h.sender, url})).ok, true);
  assert.equal(h.historyRequests[0].runId, before.runId);
});

test('a subsequent different chat still revokes the run in the same document', async t => {
  const h = await draftGrant(t);
  await h.update({url: 'https://venice.ai/chat/agent/created-chat'});
  await h.update({url: 'https://venice.ai/chat/agent/another-chat'});
  assert.equal(h.binding().cancelled, true);
  assert.equal(h.requests.filter(row => row.path.endsWith('/revoke')).length, 1);
});

test('loading revokes even when its URL resembles first-chat creation', async t => {
  const h = await draftGrant(t);
  await h.update({status: 'loading', url: 'https://venice.ai/chat/agent/created-chat'});
  assert.equal(h.binding().cancelled, true);
  assert.equal(h.requests.filter(row => row.path.endsWith('/revoke')).length, 1);
});

test('a foreign URL or a legacy binding without a known start URL never gets the exception', async t => {
  for (const legacy of [false, true]) {
    const h = await draftGrant(t);
    if (legacy) delete h.binding().tabUrl;
    await h.update({url: legacy ? 'https://venice.ai/chat/agent/created-chat' : 'https://other.test/chat/agent/created-chat'});
    assert.equal(h.binding().cancelled, true);
    assert.equal(h.requests.filter(row => row.path.endsWith('/revoke')).length, 1);
  }
});

test('a new document cannot inherit a run retained during first-chat creation', async t => {
  const h = await draftGrant(t);
  const url = 'https://venice.ai/chat/agent/created-chat';
  await h.update({url});
  const next = {...h.sender, url, documentId: 'new-document'};
  assert.equal((await h.request('localDocument', {}, next)).ok, true);
  assert.equal(h.binding().cancelled, true);
  assert.equal(h.requests.filter(row => row.path.endsWith('/revoke')).length, 1);
  const tool = await h.request('localTool', {surface: 'core', tool: 'read', args: {}}, next);
  assert.equal(tool.ok, false);
  assert.match(tool.error, /grant/);
});


test('navigation diagnostics are opt-in, bounded, query-free and separate from grant authority', async t => {
  const h = worker(t);
  const plainIdentity = (await h.request('localIdentity')).result;
  assert.deepEqual(clone(plainIdentity), {browserId: 'a'.repeat(32), tabId: 1, documentId: 'synthetic-document-1'});
  const initial = await h.request('localIdentity', {diagnostics: true});
  assert.equal(initial.result.workerRevision, 'document-loading-3');
  assert.equal(initial.result.recording, true);
  assert.equal(initial.result.navigationDiagnostics, null);
  for (let i = 0; i < 20; i++) {
    const url = `https://venice.ai/chat/agent/created?secret=never-record-${i}`;
    await Promise.all([...h.updates].map(fn => fn(1, {url, status: 'complete'}, {url, pendingUrl: url})));
  }
  await Promise.all([...h.updates].map(fn => fn(99, {status: 'loading'}, {url: 'https://private.test/not-ours'})));
  const result = (await h.request('localIdentity', {diagnostics: false})).result;
  assert.equal(result.recording, false);
  assert.equal(result.navigationDiagnostics.events.length, 16);
  assert.ok(result.navigationDiagnostics.events.every(row => row.decision === 'ignore-no-live-binding'));
  assert.equal(result.navigationDiagnostics.events[0].currentPath, '/chat/agent/created');
  assert.equal(JSON.stringify(result).includes('never-record'), false);
  assert.equal(JSON.stringify(result).includes('not-ours'), false);
  assert.equal(h.store['cosVeniceGrant:1'], undefined);
  assert.equal((await h.request('localIdentity', {diagnostics: true})).result.navigationDiagnostics, null);
});

test('diagnostics show the actual loading branch without preventing revocation', async t => {
  const h = await draftGrant(t);
  await h.request('localIdentity', {diagnostics: true}, h.sender);
  await h.update({status: 'loading', url: 'https://venice.ai/chat/agent/created-chat'});
  await h.update({status: 'complete'});
  const result = await h.request('localIdentity', {diagnostics: false}, {...h.sender, url: h.tabs.get(1).url});
  assert.equal(h.binding().cancelled, true);
  assert.equal(result.result.navigationDiagnostics.events[0].decision, 'revoke-loading');
  assert.equal(result.result.navigationDiagnostics.events[1].decision, 'ignore-no-url');
  assert.equal(result.result.navigationDiagnostics.events[1].status, 'complete');
  assert.equal(h.requests.filter(row => row.path.endsWith('/revoke')).length, 1);
});


// Reproduce Chrome's observed historyApi loading+URL with browser-owned document proof.
async function documentGrant(t) {
  const h = await draftGrant(t);
  const {JSDOM} = require('jsdom');
  const dom = new JSDOM('<main>unchanged</main>', {url: h.sender.url, runScripts: 'outside-only'});
  t.after(() => dom.window.close());
  const probes = [];
  const documentId = h.sender.documentId;
  const prove = async injection => {
    probes.push(injection);
    assert.deepEqual(clone(injection.target), {tabId: 1, documentIds: [h.sender.documentId]});
    assert.equal(injection.world, 'ISOLATED');
    assert.equal(injection.injectImmediately, true);
    const readLocation = dom.window.eval('(' + injection.func.toString() + ')');
    return [{frameId: 0, documentId, result: readLocation()}];
  };
  h.chrome.scripting.executeScript = prove;
  const update = async (change, extra = {}) => {
    const tab = h.tabs.get(1);
    if (change.url) { tab.url = change.url; dom.reconfigure({url: change.url}); }
    Object.assign(tab, {status: change.status ?? tab.status}, extra);
    await Promise.all([...h.updates].map(fn => fn(1, change, {...tab})));
  };
  return {...h, probes, prove, update, dom};
}

test('browser-proven loading+URL keeps only the initial id and duplicate notifications', async t => {
  const h = await documentGrant(t);
  const before = clone(h.binding()), html = h.dom.window.document.body.innerHTML;
  const url = 'https://venice.ai/chat/agent/created-chat';
  await h.update({status: 'loading', url});
  await h.update({status: 'complete'});
  await h.update({status: 'loading', url});
  assert.deepEqual(clone(h.binding()), {...before, tabUrl: url});
  assert.equal(h.probes.length, 2);
  assert.equal(h.requests.filter(row => row.path.endsWith('/revoke')).length, 0);
  assert.equal(h.dom.window.document.body.innerHTML, html);
  assert.equal((await h.request('runEvent', {event: {type: 'failed', reason: 'synthetic'}}, {...h.sender, url})).ok, true);
  assert.equal(h.historyRequests[0].runId, before.runId);
  const next = {...h.sender, url, documentId: 'replacement-document'};
  await h.request('localDocument', {}, next);
  assert.equal(h.binding().cancelled, true);
  assert.equal((await h.request('localTool', {surface: 'core', tool: 'read', args: {}}, next)).ok, false);
});

test('loading fails closed for missing, wrong-frame, wrong-document or stale-location proof', async t => {
  const url = 'https://venice.ai/chat/agent/created-chat';
  for (const scenario of ['missing', 'wrong-frame', 'wrong-document', 'wrong-location', 'denied', 'moved-during-proof']) {
    const h = await documentGrant(t);
    h.chrome.scripting.executeScript = async injection => {
      const rows = await h.prove(injection);
      if (scenario === 'missing') return [];
      if (scenario === 'wrong-frame') rows[0].frameId = 1;
      if (scenario === 'wrong-document') rows[0].documentId = 'replacement-document';
      if (scenario === 'wrong-location') rows[0].result = h.sender.url;
      if (scenario === 'denied') throw new Error('synthetic scripting rejection');
      if (scenario === 'moved-during-proof') h.tabs.get(1).url = 'https://venice.ai/chat/agent/elsewhere';
      return rows;
    };
    await h.update({status: 'loading', url});
    assert.equal(h.binding().cancelled, true, scenario);
    assert.equal(h.requests.filter(row => row.path.endsWith('/revoke')).length, 1, scenario);
  }
});

test('plain reload, pending navigation, unapproved and legacy bindings never get a proof exception', async t => {
  const url = 'https://venice.ai/chat/agent/created-chat';
  for (const scenario of ['reload-no-url', 'pending', 'unapproved', 'legacy']) {
    const h = await documentGrant(t);
    if (scenario === 'unapproved') delete h.binding().runId;
    if (scenario === 'legacy') delete h.binding().tabUrl;
    // Real reload includes document departure; loading alone also follows SPA routing.
    if (scenario === 'reload-no-url') await h.request('revokeLocal', {}, h.sender);
    await h.update(scenario === 'reload-no-url' ? {status: 'loading'} : {status: 'loading', url},
      scenario === 'pending' ? {pendingUrl: url} : {});
    assert.equal(h.binding().cancelled, true, scenario);
    assert.equal(h.probes.length, 0, scenario);
    assert.equal(h.requests.filter(row => row.path.endsWith('/revoke')).length, 1, scenario);
  }
});

test('same-document proof never permits another chat or origin', async t => {
  for (const url of ['https://venice.ai/chat/agent/another-chat', 'https://other.test/chat/agent/created-chat']) {
    const h = await documentGrant(t);
    await h.update({status: 'loading', url: 'https://venice.ai/chat/agent/created-chat'});
    const probes = h.probes.length;
    await h.update({status: 'loading', url});
    assert.equal(h.binding().cancelled, true);
    assert.equal(h.probes.length, probes);
    assert.equal(h.requests.filter(row => row.path.endsWith('/revoke')).length, 1);
  }
});

test('Stop can revoke during a delayed Chrome proof and proof completion cannot revive it', async t => {
  const h = await documentGrant(t);
  let release, started;
  const entered = new Promise(resolve => { started = resolve; });
  h.chrome.scripting.executeScript = injection => new Promise(resolve => {
    release = () => resolve(h.prove(injection)); started();
  });
  const updating = h.update({status: 'loading', url: 'https://venice.ai/chat/agent/created-chat'});
  await entered;
  const stopped = await h.request('revokeLocal', {}, {...h.sender, url: h.tabs.get(1).url});
  assert.equal(stopped.result.revoked, true);
  assert.equal(h.binding().cancelled, true);
  release(); await updating;
  assert.equal(h.binding().cancelled, true);
  assert.equal(h.requests.filter(row => row.path.endsWith('/revoke')).length, 1);
});

test('an old failed proof cannot cancel a newer approval in the same document', async t => {
  const h = await documentGrant(t);
  let release, started;
  const entered = new Promise(resolve => { started = resolve; });
  h.chrome.scripting.executeScript = () => new Promise(resolve => { release = () => resolve([]); started(); });
  const url = 'https://venice.ai/chat/agent/created-chat';
  const updating = h.update({status: 'loading', url});
  await entered;
  const approval = await h.send({type: 'cos-venice-bridge', id: 'new-approval', op: 'requestGrant', args: {}}, {...h.sender, url});
  assert.equal(approval.ok, true);
  const newer = clone(h.binding());
  release(); await updating;
  assert.deepEqual(clone(h.binding()), newer);
  assert.equal(h.binding().cancelled, false);
  assert.equal(h.requests.filter(row => row.path.endsWith('/revoke')).length, 1); // Explicit re-approval revoked the prior run.
});

test('malformed URLs revoke instead of leaving an active grant after a parser error', async t => {
  const h = await draftGrant(t);
  await h.update({url: 'not an absolute URL'});
  assert.equal(h.binding().cancelled, true);
  assert.equal(h.requests.filter(row => row.path.endsWith('/revoke')).length, 1);
});


test('the live initial-id sequence retains a proven document through status-only loading', async t => {
  const h = await documentGrant(t), before = clone(h.binding());
  await h.request('localIdentity', {diagnostics: true}, h.sender);
  const url = 'https://venice.ai/chat/agent/created-chat';
  await h.update({status: 'complete'});
  await h.update({status: 'loading', url});
  await h.update({status: 'complete'});
  await h.update({status: 'loading'});
  assert.deepEqual(clone(h.binding()), {...before, tabUrl: url});
  assert.equal(h.probes.length, 2);
  assert.equal(h.requests.filter(row => row.path.endsWith('/revoke')).length, 0);
  const diagnostic = await h.request('localIdentity', {diagnostics: false}, {...h.sender, url});
  assert.deepEqual(clone(diagnostic.result.navigationDiagnostics.events.map(row => row.decision)),
    ['ignore-no-url', 'retain-initial-chat-id', 'ignore-no-url', 'retain-proven-document']);
  assert.equal(diagnostic.result.navigationDiagnostics.events[3].changedPath, null);
  assert.equal((await h.request('runEvent', {event: {type: 'failed', reason: 'synthetic'}}, {...h.sender, url})).ok, true);
  assert.equal(h.historyRequests[0].runId, before.runId);
});

test('status-only loading still revokes on a pending, replaced, missing or moved document', async t => {
  const url = 'https://venice.ai/chat/agent/created-chat';
  for (const scenario of ['pending', 'wrong-document', 'missing', 'wrong-location', 'different-chat']) {
    const h = await documentGrant(t);
    await h.update({status: 'loading', url});
    h.chrome.scripting.executeScript = async injection => {
      const rows = await h.prove(injection);
      if (scenario === 'wrong-document') rows[0].documentId = 'replacement-document';
      if (scenario === 'missing') return [];
      if (scenario === 'wrong-location') rows[0].result = 'https://venice.ai/chat/agent';
      return rows;
    };
    await h.update({status: 'loading'}, scenario === 'pending' ? {pendingUrl: url} :
      scenario === 'different-chat' ? {url: 'https://venice.ai/chat/agent/another-chat'} : {});
    assert.equal(h.binding().cancelled, true, scenario);
    assert.equal(h.requests.filter(row => row.path.endsWith('/revoke')).length, 1, scenario);
  }
});

test('pagehide sends an owned revoke even while the real document is navigating away', async t => {
  const requests = [];
  const h = agentHarness(t, {localTransport: async (path, init) => {
    requests.push({path, body: JSON.parse(init.body)});
    return path === '/venice/grant/request'
      ? {ok: true, data: {runId: '11111111-1111-4111-8111-111111111111'}}
      : {ok: true, data: {revoked: true}};
  }});
  await h.api.requestGrant('synthetic root only');
  const binding = clone(h.store['cosVeniceGrant:1']);
  h.tabs.get(1).pendingUrl = 'https://other.test/destination';
  h.brain.dispatchEvent(new h.brain.Event('pagehide'));
  await tick();
  assert.equal(h.store['cosVeniceGrant:1'].cancelled, true);
  const revokes = requests.filter(row => row.path.endsWith('/revoke'));
  assert.equal(revokes.length, 1);
  assert.deepEqual(revokes[0].body, {sender: {tabId: 1, documentId: binding.documentId}, runId: binding.runId});
  assert.equal(h.runtimeMessages.filter(row => row.op === 'revokeLocal').length, 1);
  assert.equal(h.prompts.length, 0);
});

test('a delayed old pagehide cannot revoke the replacement document approval', async t => {
  const h = await documentGrant(t);
  const next = {...h.sender, documentId: 'replacement-document'};
  await h.request('localDocument', {}, next);
  assert.equal((await h.send({type: 'cos-venice-bridge', id: 'replacement-approval', op: 'requestGrant', args: {}}, next)).ok, true);
  const before = clone(h.binding()), revokes = h.requests.filter(row => row.path.endsWith('/revoke')).length;
  const old = await h.request('revokeLocal', {}, h.sender);
  assert.equal(old.result.revoked, false);
  assert.deepEqual(clone(h.binding()), before);
  assert.equal(h.binding().cancelled, false);
  assert.equal(h.requests.filter(row => row.path.endsWith('/revoke')).length, revokes);
});

test('MV3 restart retains the same document proof without restoring cancelled authority', async t => {
  const h = await documentGrant(t), url = 'https://venice.ai/chat/agent/created-chat';
  await h.update({status: 'loading', url});
  const before = clone(h.binding());
  const restarted = worker(t, {storage: h.store, tabs: h.tabs});
  restarted.chrome.scripting.executeScript = h.prove;
  await restarted.request('localIdentity', {}, {...h.sender, url});
  await Promise.all([...restarted.updates].map(fn => fn(1, {status: 'loading'}, {...h.tabs.get(1)})));
  assert.deepEqual(clone(h.binding()), before);
  await restarted.request('revokeLocal', {}, {...h.sender, url});
  await Promise.all([...restarted.updates].map(fn => fn(1, {status: 'loading'}, {...h.tabs.get(1)})));
  assert.equal(h.binding().cancelled, true);
});

test('status-only loading without a Chrome tab snapshot remains unproved and revokes', async t => {
  const h = await draftGrant(t);
  await h.update({url: 'https://venice.ai/chat/agent/created-chat'});
  await h.update({status: 'loading'});
  assert.equal(h.binding().cancelled, true);
  assert.equal(h.requests.filter(row => row.path.endsWith('/revoke')).length, 1);
});
