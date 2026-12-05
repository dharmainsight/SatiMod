const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { JSDOM } = require(process.env.FLOWVIEW_JSDOM || 'jsdom');

const script = readFileSync(require.resolve('../app/src/main/assets/controller/gemini-draft.js'), 'utf8');
const video = 'https://www.youtube.com/watch?v=abc_def-123';
const tick = () => new Promise(resolve => setImmediate(resolve));

async function panel(t, path = '/app', draft = video) {
  const dom = new JSDOM('<input type="search"><form></form>', {
    url: 'https://gemini.google.com' + path, runScripts: 'outside-only'
  });
  t.after(() => dom.window.close());
  const w = dom.window;
  w.HTMLElement.prototype.getClientRects = () => [{}];
  const messages = [];
  w.browser = { runtime: { sendNativeMessage: async (name, message) => {
    assert.equal(name, 'satimod_gemini');
    messages.push(message);
    return message === 'draft' ? draft : null;
  } } };
  const events = [];
  for (const type of ['input', 'click', 'submit', 'keydown'])
    w.document.addEventListener(type, event => events.push(event.type));
  await w.eval(script);
  return { document: w.document, events, messages };
}

test('late Gemini composer receives one editable URL and no send action', async t => {
  const { document, events, messages } = await panel(t, '/u/0/app');
  const form = document.querySelector('form');
  form.innerHTML = '<rich-textarea><div class="ql-clipboard" contenteditable="true"></div><div contenteditable="true" role="textbox"><p><br></p></div></rich-textarea>';
  await tick();
  const editor = form.querySelector('[role=textbox]');
  assert.equal(editor.textContent, video + ' ');
  assert.equal(document.querySelector('input').value, '');
  assert.equal(document.querySelector('.ql-clipboard').textContent, '');
  editor.textContent = '自分で書いた質問';
  await tick();
  assert.equal(editor.textContent, '自分で書いた質問');
  assert.deepEqual(events, ['input']);
  assert.deepEqual(messages, ['draft', 'handled']);
});

test('existing draft is preserved', async t => {
  const { document, events } = await panel(t);
  document.body.innerHTML = '<input-area-v2><textarea>質問</textarea></input-area-v2>';
  await tick();
  assert.equal(document.querySelector('textarea').value, '質問');
  assert.deepEqual(events, []);
});

test('textarea caret follows URL', async t => {
  const { document, events } = await panel(t);
  document.body.innerHTML = '<input-area-v2><textarea></textarea></input-area-v2>';
  await tick();
  const editor = document.querySelector('textarea');
  assert.equal(editor.value, video + ' ');
  assert.equal(editor.selectionStart, editor.value.length);
  assert.deepEqual(events, ['input']);
});

test('other sessions and existing conversations get no insertion', async t => {
  for (const [path, draft] of [['/app', null], ['/app/old-chat', video]]) {
    const { document, events } = await panel(t, path, draft);
    document.body.innerHTML = '<rich-textarea><div contenteditable="true"></div></rich-textarea>';
    await tick();
    assert.equal(document.querySelector('div').textContent, '');
    assert.deepEqual(events, []);
  }
});
