// Synthetic DOM and model replies only. No Venice traffic or private fixtures.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {agentHarness} = require('./venice-bridge-harness.cjs');
const plain = value => JSON.parse(JSON.stringify(value));
const tool = (name, args = {}) => ({action: 'tool', name, args});
const done = summary => ({action: 'done', summary});

function harness(t, replies = [], html = '') {
  return agentHarness(t, {replies, html, owned: true});
}

test('loading is inert; runTask ends on the first done and preserves runTurn', async t => {
  const h = harness(t, [done('finished'), done('single turn')]);
  assert.equal(h.prompts.length, 0);
  assert.deepEqual(plain(await h.api.runTask('task')), {
    summary: 'finished', steps: [{name: 'done', ok: true}]
  });
  assert.equal(h.prompts.length, 1);
  const turn = await h.api.runTurn('other task', {ok: true, result: 7});
  assert.equal(turn.action, 'done');
  assert.equal(turn.summary, 'single turn');
  assert.equal(JSON.parse(turn.raw).summary, 'single turn');
  assert.ok(h.prompts[1].includes('前のツール結果: {"ok":true,"result":7}'));
});

test('consecutive tools pass exact results to the next turn and record failures', async t => {
  const h = harness(t, [tool('query', {selector: 'button'}), tool('click_selector', {selector: '#missing'}),
    tool('now'), done('complete')], '<button id="first">one</button>');
  const result = plain(await h.api.runTask('same instruction'));
  assert.deepEqual(result, {summary: 'complete', steps: [
    {name: 'query', ok: true}, {name: 'click_selector', ok: false},
    {name: 'now', ok: true}, {name: 'done', ok: true}
  ]});
  assert.ok(h.prompts.every(prompt => prompt.includes('指示: same instruction')));
  const previous = h.prompts.slice(1).map(prompt => JSON.parse(prompt.split('前のツール結果: ')[1]));
  assert.equal(previous[0].result.count, 1);
  assert.equal(previous[0].result.matches[0].id, 'first');
  assert.deepEqual(previous[1], {ok: false, error: 'Element not found'});
  assert.equal(previous[2].ok, true);
  assert.ok(Number.isFinite(Date.parse(previous[2].result)));
});

for (const [label, options, count] of [
  ['default', undefined, 10], ['custom', {maxSteps: 2}, 2],
  ['hard cap', {maxSteps: 100}, 40]
]) {
  test(`runTask enforces ${label} limit without an extra turn`, async t => {
    const h = harness(t, Array.from({length: count}, () => tool('now')));
    await assert.rejects(h.api.runTask('never done', options), error => {
      assert.match(error.message, new RegExp(`steps=${count}, lastAction=.*"name":"now"`));
      assert.equal(error.stepCount, count);
      assert.equal(error.lastAction.name, 'now');
      assert.equal(error.steps.length, count);
      assert.ok(error.steps.every(step => step.name === 'now' && step.ok));
      return true;
    });
    assert.equal(h.prompts.length, count);
  });
}

test('done at the exact step limit succeeds', async t => {
  const h = harness(t, [tool('now'), done('at limit')]);
  const result = await h.api.runTask('finish', {maxSteps: 2});
  assert.equal(result.summary, 'at limit');
  assert.equal(result.steps.length, 2);
});

test('invalid limits fail before calling the transport', async t => {
  const h = harness(t);
  for (const maxSteps of [0, -1, 1.5, NaN, Infinity, '2']) {
    await assert.rejects(h.api.runTask('task', {maxSteps}), /positive integer/);
  }
  assert.equal(h.prompts.length, 0);
});

test('unknown tools retain direct rejection and become failed task feedback', async t => {
  const h = harness(t, [tool('constructor'), done('handled')]);
  await assert.rejects(h.api.executeTool('constructor'), /未登録のツール/);
  const result = await h.api.runTask('task');
  assert.equal(result.steps[0].ok, false);
  assert.ok(h.prompts[1].includes('"ok":false'));
});

test('transport errors and twice-invalid JSON stop the task without executing tools', async t => {
  const h = harness(t, [new Error('synthetic transport stopped'), 'invalid', 'still invalid']);
  await assert.rejects(h.api.runTask('task'), /synthetic transport stopped/);
  await assert.rejects(h.api.runTask('task'), /JSON として解析/);
  assert.equal(h.prompts.length, 3);
  assert.ok(h.prompts[2].includes('JSONのみで再出力してください。'));
});

test('query reports total count and at most 20 numbered, bounded DOM descriptions', async t => {
  const html = Array.from({length: 23}, (_, i) =>
    `<div id="item-${i}" class="${'a'.repeat(100)}"> \n ${'x'.repeat(70)} </div>`).join('');
  const h = harness(t, [], html);
  const {ok, result} = await h.api.executeTool('query', {selector: 'div'});
  assert.equal(ok, true);
  assert.equal(result.count, 23);
  assert.equal(result.matches.length, 20);
  assert.deepEqual(plain(result.matches[0]), {
    index: 1, tagName: 'DIV', id: 'item-0', className: 'a'.repeat(80), text: 'x'.repeat(40)
  });
  assert.equal(result.matches[19].index, 20);
  assert.equal((await h.api.executeTool('query', {selector: '.missing'})).result.count, 0);
});

test('read_text uses innerText, collapses whitespace and bounds output at 2000 characters', async t => {
  const h = harness(t, [], '<section>textContent is not innerText</section>');
  // jsdom has no layout/innerText implementation; supply synthetic rendered text explicitly.
  Object.defineProperty(h.w.document.body, 'innerText', {value: '  body \n\t text  '});
  Object.defineProperty(h.w.document.querySelector('section'), 'innerText', {value: ` \n ${'word\t '.repeat(600)}`});
  assert.deepEqual(plain(await h.api.executeTool('read_text')), {ok: true, result: 'body text'});
  const result = await h.api.executeTool('read_text', {selector: 'section'});
  assert.equal(result.result.length, 2000);
  assert.equal(result.result, 'word '.repeat(400));
  assert.equal((await h.api.executeTool('read_text', {selector: '.missing'})).ok, false);
});

test('click_selector scrolls the first match before observing its click event', async t => {
  const h = harness(t, [], '<button>first</button><button>second</button>');
  const [first, second] = h.w.document.querySelectorAll('button'), events = [];
  first.scrollIntoView = () => events.push('scroll');
  first.addEventListener('click', () => events.push('click'));
  second.addEventListener('click', () => assert.fail('Only the first match may be clicked'));
  assert.deepEqual(plain(await h.api.executeTool('click_selector', {selector: 'button'})), {
    ok: true, result: {clicked: true}
  });
  assert.deepEqual(events, ['scroll', 'click']);
});

test('click_selector reports missing, disabled, inert, detached and non-dispatched clicks as failures', async t => {
  const h = harness(t, [], '<button disabled id="disabled"></button><fieldset disabled><button id="fieldset"></button></fieldset>' +
    '<div inert><button id="inert"></button></div><button id="noop"></button><button id="detached"></button>');
  for (const id of ['missing', 'disabled', 'fieldset', 'inert']) {
    assert.equal((await h.api.executeTool('click_selector', {selector: '#' + id})).ok, false);
  }
  const noop = h.w.document.getElementById('noop');
  noop.scrollIntoView = () => {};
  noop.click = () => {};
  assert.equal((await h.api.executeTool('click_selector', {selector: '#noop'})).ok, false);
  const detached = h.w.document.getElementById('detached');
  detached.scrollIntoView = () => detached.remove();
  detached.click = () => assert.fail('Detached element must not be clicked');
  assert.equal((await h.api.executeTool('click_selector', {selector: '#detached'})).ok, false);
});

test('scroll returns the resulting scrollY, including negative and zero movement', async t => {
  const h = harness(t), calls = [];
  h.w.scrollY = 100;
  h.w.scrollBy = (x, y) => { calls.push([x, y]); h.w.scrollY = Math.max(0, h.w.scrollY + y); };
  for (const [dy, expected] of [[50, 150], [-300, 0], [0, 0]]) {
    assert.deepEqual(plain(await h.api.executeTool('scroll', {dy})), {ok: true, result: expected});
  }
  assert.deepEqual(calls, [[0, 50], [0, -300], [0, 0]]);
  for (const dy of [NaN, Infinity, '1', undefined]) {
    assert.equal((await h.api.executeTool('scroll', {dy})).ok, false);
  }
  assert.equal(calls.length, 3);
});

test('bad or missing selectors return ok:false instead of escaping as DOM exceptions', async t => {
  const h = harness(t);
  for (const name of ['query', 'read_text', 'click_selector']) {
    for (const selector of ['', '[', null]) {
      assert.equal((await h.api.executeTool(name, {selector})).ok, false);
    }
  }
  for (const name of ['query', 'click_selector']) assert.equal((await h.api.executeTool(name)).ok, false);
});


test('a send budget includes JSON retries and blocks the next turn before transport', async t => {
  const h = harness(t, ['invalid', tool('now'), done('must not send')]);
  await assert.rejects(h.api.runTask('bounded', {maxSteps: 3, maxSends: 2}), error => error.code === 'VENICE_SEND_LIMIT_REACHED');
  assert.equal(h.prompts.length, 2);
  assert.equal((await h.api.runTask('fresh', {maxSends: 1})).summary, 'must not send');
});

test('the last permitted send may complete, but an unbudgeted JSON retry cannot start', async t => {
  const exact = harness(t, ['invalid', done('at budget')]);
  assert.equal((await exact.api.runTask('bounded', {maxSends: 2})).summary, 'at budget');
  assert.equal(exact.prompts.length, 2);
  const limited = harness(t, ['invalid', done('must not retry')]);
  await assert.rejects(limited.api.runTask('bounded', {maxSends: 1}), error => error.code === 'VENICE_SEND_LIMIT_REACHED');
  assert.equal(limited.prompts.length, 1);
});

test('invalid send budgets fail before transport', async t => {
  const h = harness(t);
  for (const maxSends of [0, -1, 1.5, NaN, Infinity, 81, '5']) {
    await assert.rejects(h.api.runTask('bounded', {maxSends}), /maxSends/);
  }
  assert.equal(h.prompts.length, 0);
});


test('the protocol explicitly requests external JSON execution rather than native Venice tools', t => {
  const h = harness(t);
  const turn = h.api.buildTurn('read synthetic only');
  assert.ok(turn.startsWith('これはChrome拡張と外部アプリChat On Veniceに実行を依頼するJSONプロトコルです。'));
  assert.ok(turn.includes('以下のツールはVenice内蔵ではありません。'));
  assert.ok(turn.includes('あなた自身がツールを実行したと主張せず、実行要求のJSONを返してください。'));
  assert.ok(turn.includes('実行側がappのgrant・許可root・ツール別の権限を確認します。'));
  assert.ok(turn.includes('appで許可したroot内のファイルを読む。appのgrantが必要'));
  assert.ok(turn.includes('独立したshell許可が必要'));
  assert.equal(h.prompts.length, 0);
});

test('external read and result feedback still complete within two sends without a native model tool', async t => {
  const paths = ['/synthetic/guide.txt'], requests = [];
  const h = agentHarness(t, {replies: [tool('core/read', {paths}), done('SYNTHETIC_RECEIPT')],
    localTransport: async (path, init) => {
      assert.equal(path, '/venice/tools');
      const body = JSON.parse(init.body); requests.push(body);
      return {ok: true, data: {callId: body.request.callId, state: 'completed',
        result: {content: [{type: 'text', text: 'SYNTHETIC_RECEIPT'}]}}};
    }});
  await h.api.setLocalRun('synthetic-approved-run');
  const result = await h.api.runTask('read synthetic only', {maxSteps: 2, maxSends: 2});
  assert.deepEqual(plain(result), {summary: 'SYNTHETIC_RECEIPT', steps: [{name: 'core/read', ok: true}, {name: 'done', ok: true}]});
  assert.equal(h.prompts.length, 2);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].request.runId, 'synthetic-approved-run');
  assert.deepEqual(requests[0].request.args, {paths});
  assert.ok(h.prompts.every(prompt => prompt.includes('以下のツールはVenice内蔵ではありません。')));
  assert.ok(h.prompts[1].includes('前のツール結果: {"ok":true,"result":{"content":[{"type":"text","text":"SYNTHETIC_RECEIPT"}]}}'));
});

const syntheticImage = require('./fixtures/venice-synthetic-image.cjs');
test('image validation bounds compressed bytes, dimensions, count and MIME before any turn', async t => {
  const h = harness(t), image = h.brain.__cosVeniceImages;
  assert.equal(image.validate([syntheticImage])[0].width, 1);
  const inflated = Buffer.from(syntheticImage.data, 'base64'); inflated.writeUInt32BE(4001, 16); inflated.writeUInt32BE(4001, 20);
  for (const images of [[syntheticImage, syntheticImage], [{...syntheticImage, mimeType: 'image/svg+xml'}], [{...syntheticImage, data: 'A'.repeat(950000)}], [{...syntheticImage, data: '<script>'}], [{...syntheticImage, data: inflated.toString('base64')}]]) {
    await assert.rejects(h.api.runTask('synthetic', {images}), /VENICE_IMAGE_/);
  }
  assert.equal(h.prompts.length, 0);
});
test('native screenshot follows desktop identity, attaches once on the next turn and never enters text/history', async t => {
  const h = agentHarness(t, {replies: [tool('desktop/observe', {what: 'window', window: 42}), 'plan only', done('recognized synthetic screen')], localTransport: async (url, init) => {
    const body = JSON.parse(init.body);
    assert.equal(url, '/venice/tools'); assert.equal(body.request.surface, 'desktop'); assert.equal(body.request.tool, 'observe');
    return {ok: true, data: {callId: body.request.callId, state: 'completed', result: {content: [{type: 'text', text: 'Synthetic button'}, {type: 'image', ...syntheticImage}]}}};
  }});
  await h.api.setLocalRun('11111111-1111-4111-8111-111111111111');
  const history = [], observations = [];
  const result = await h.api.runTask('observe synthetic only', {maxSends: 3, onHistoryStep: step => history.push(plain(step)), onObservation: step => observations.push(plain(step))});
  assert.equal(result.summary, 'recognized synthetic screen');
  assert.deepEqual(h.attachments.map(row => row.length), [0, 1, 0]);
  assert.equal(h.attachments[1][0].data, syntheticImage.data); assert.equal(observations.length, 1);
  assert.ok(h.prompts[1].includes('Synthetic button')); assert.ok(h.prompts.every(text => !text.includes(syntheticImage.data)));
  assert.ok(!JSON.stringify(history).includes(syntheticImage.data));
});
test('initial PNG is attached only on the first turn, not after JSON retry or another tool', async t => {
  const h = harness(t, ['plan only', tool('now'), done('recognized')]);
  await h.api.runTask('read synthetic image', {images: [syntheticImage]});
  assert.deepEqual(h.attachments.map(row => row.length), [1, 0, 0]);
  assert.ok(h.prompts.every(text => !text.includes(syntheticImage.data)));
});
test('Stop during image preparation checks the existing run before the sender submits', async t => {
  const h = harness(t); let submit, sent = 0;
  h.brain.__cosVeniceSend.sendViaUi = async (_text, _images, check) => { await new Promise(resolve => { submit = resolve; }); check(); sent++; return JSON.stringify(done('must not send')); };
  const pending = h.api.runTask('synthetic', {images: [syntheticImage]});
  const rejected = assert.rejects(pending, error => error.code === 'VENICE_TASK_STOPPED');
  h.api.stopTask(); submit(); await rejected; assert.equal(sent, 0);
});

test('Linux snapshot keeps its string window ID through the gateway and sends text without an image', async t => {
  const args = {what: 'snapshot', window_id: 'w-synthetic.1'}, observed = {complete: true, window: {id: args.window_id}, tree: {role: 'button', name: 'Synthetic Linux action'}};
  const h = agentHarness(t, {replies: [tool('desktop/observe', args), done('synthetic Linux text inspected')], localTransport: async (url, init) => {
    const body = JSON.parse(init.body);
    assert.equal(url, '/venice/tools'); assert.equal(body.request.surface, 'desktop'); assert.equal(body.request.tool, 'observe');
    assert.deepEqual(body.request.args, args);
    return {ok: true, data: {callId: body.request.callId, state: 'completed', result: {content: [{type: 'text', text: JSON.stringify(observed)}], structuredContent: {value: observed}}}};
  }});
  await h.api.setLocalRun('11111111-1111-4111-8111-111111111111');
  const result = await h.api.runTask('inspect only the synthetic Linux window', {maxSends: 2});
  assert.equal(result.summary, 'synthetic Linux text inspected');
  assert.deepEqual(h.attachments.map(row => row.length), [0, 0]);
  assert.ok(h.prompts[0].includes('window_id:')); assert.ok(h.prompts[1].includes('Synthetic Linux action'));
});
test('Linux display PNG stays labeled display, attaches once, and never enters textual history', async t => {
  const dimensions = {scope: 'display', display: 0, width: 1, height: 1, sourceWidth: 1, sourceHeight: 1, resized: false};
  const h = agentHarness(t, {replies: [tool('desktop/observe', {what: 'screenshot', display: 0}), done('synthetic display inspected')], localTransport: async (url, init) => {
    const body = JSON.parse(init.body);
    assert.equal(url, '/venice/tools'); assert.equal(body.request.surface, 'desktop'); assert.equal(body.request.tool, 'observe');
    assert.deepEqual(body.request.args, {what: 'screenshot', display: 0});
    return {ok: true, data: {callId: body.request.callId, state: 'completed', result: {content: [{type: 'text', text: JSON.stringify(dimensions)}, {type: 'image', ...syntheticImage}], structuredContent: {value: dimensions}}}};
  }});
  await h.api.setLocalRun('11111111-1111-4111-8111-111111111111');
  const history = [], result = await h.api.runTask('inspect only the synthetic Linux display', {maxSends: 2, onHistoryStep: step => history.push(plain(step))});
  assert.equal(result.summary, 'synthetic display inspected');
  assert.deepEqual(h.attachments.map(row => row.length), [0, 1]);
  assert.equal(h.attachments[1][0].data, syntheticImage.data);
  const previous = JSON.parse(h.prompts[1].split('前のツール結果: ')[1]);
  assert.deepEqual(previous.result.structuredContent.value, dimensions);
  assert.ok(h.prompts[0].includes('画面全体の画像（window限定ではない）'));
  assert.ok(h.prompts.every(prompt => !prompt.includes(syntheticImage.data)));
  assert.ok(!JSON.stringify(history).includes(syntheticImage.data));
});
