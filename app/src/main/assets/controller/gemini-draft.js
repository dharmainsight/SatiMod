// The native delegate is registered only for a panel opened from the video menu.
(async () => {
  const message = value => browser.runtime.sendNativeMessage('satimod_gemini', value);
  const newChat = () => /^\/(?:u\/\d+\/)?app\/?$/.test(location.pathname);
  if (!newChat()) return;
  const url = await message('draft');
  if (!url) return;

  const selector = [
    'rich-textarea [contenteditable="true"]:not(.ql-clipboard)',
    '[contenteditable="true"].ql-editor[role="textbox"]',
    'input-area-v2 textarea:not([readonly]):not([disabled])',
    'rich-textarea textarea:not([readonly]):not([disabled])'
  ].join(',');
  function fill() {
    if (!newChat()) {
      observer.disconnect();
      return;
    }
    const editor = [...document.querySelectorAll(selector)].find(el => el.getClientRects().length);
    if (!editor) return;
    observer.disconnect();
    message('handled').catch(() => {});
    const isTextarea = editor instanceof HTMLTextAreaElement;
    // Preserve an existing draft, including text entered while Gemini is loading.
    if (!(isTextarea ? editor.value : editor.textContent).trim()) {
      const text = url + ' ';
      editor.focus({preventScroll: true});
      if (isTextarea) editor.setRangeText(text, 0, 0, 'end');
      else if (document.execCommand?.('insertText', false, text)) {
        // The browser's editing transaction also dispatches the input event to Gemini.
        return;
      } else {
        editor.textContent = text;
        getSelection().collapse(editor, editor.childNodes.length);
      }
      editor.dispatchEvent(new InputEvent('input', {bubbles: true, inputType: 'insertText', data: text}));
    }
  }
  const observer = new MutationObserver(fill);
  observer.observe(document.documentElement, {childList: true, subtree: true, attributes: true,
    attributeFilter: ['contenteditable', 'role', 'class', 'hidden', 'style', 'disabled', 'readonly']});
  fill();
})().catch(() => {});
