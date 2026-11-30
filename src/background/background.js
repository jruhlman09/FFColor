(function () {
  'use strict';

  const DEFAULT_SEED = {
    settings: {
      enabled: true,
      theme: 'auto',
      defaultFormat: 'rgb',
      uppercaseHex: false,
      liveUpdate: true,
      bypassModifier: 'alt'
    },
    disabledHosts: [],
    recentColors: [],
    palettes: [
      {
        id: 'default-favorites',
        name: 'Favorites',
        colors: [
          '#ef4444',
          '#f97316',
          '#eab308',
          '#22c55e',
          '#3b82f6',
          '#8b5cf6',
          '#ec4899',
          '#111827'
        ]
      }
    ],
    activePaletteId: 'default-favorites'
  };

  async function seedStorageDefaults() {
    if (!browser.storage || !browser.storage.local) return;
    const existing = await browser.storage.local.get(null);
    const toWrite = {};
    let needsWrite = false;
    for (const [key, value] of Object.entries(DEFAULT_SEED)) {
      if (existing[key] === undefined) {
        toWrite[key] = value;
        needsWrite = true;
      }
    }
    if (needsWrite) {
      await browser.storage.local.set(toWrite);
    }
  }

  async function readClipboardInExtension() {
    if (!navigator.clipboard || !navigator.clipboard.readText) {
      throw new Error('Clipboard API unavailable');
    }
    return navigator.clipboard.readText();
  }

  async function writeClipboardInExtension(text) {
    if (typeof text !== 'string' || text.length === 0 || text.length > 256) {
      return false;
    }
    if (!navigator.clipboard || !navigator.clipboard.writeText) {
      return false;
    }
    await navigator.clipboard.writeText(text);
    return true;
  }

  browser.runtime.onInstalled.addListener(() => {
    seedStorageDefaults().catch(() => {});
  });

  browser.runtime.onMessage.addListener((message, sender) => {
    if (!sender || sender.id !== browser.runtime.id) return undefined;
    if (!message || typeof message.type !== 'string') return undefined;

    switch (message.type) {
      case 'CAPTURE_VISIBLE_TAB': {
        const windowId = sender && sender.tab ? sender.tab.windowId : undefined;
        return browser.tabs
          .captureVisibleTab(windowId, { format: 'png' })
          .then((dataUrl) => ({ ok: true, dataUrl }))
          .catch((err) => ({ ok: false, error: String(err) }));
      }

      case 'START_TOP_EYEDROPPER': {
        if (!sender || !sender.tab || sender.tab.id === undefined) {
          return Promise.resolve({ ok: false, error: 'Missing sender tab' });
        }
        return browser.tabs
          .sendMessage(
            sender.tab.id,
            { type: 'RUN_EYEDROPPER' },
            { frameId: 0 }
          )
          .catch((err) => ({ ok: false, error: String(err) }));
      }

      case 'START_POPUP_EYEDROPPER': {
        return browser.tabs
          .query({ active: true, currentWindow: true })
          .then((tabs) => {
            const tab = tabs && tabs[0];
            if (!tab || tab.id === undefined) {
              return { ok: false, error: 'No active tab' };
            }
            browser.tabs
              .sendMessage(
                tab.id,
                { type: 'RUN_STANDALONE_EYEDROPPER' },
                { frameId: 0 }
              )
              .catch(() => {});
            return { ok: true };
          })
          .catch((err) => ({ ok: false, error: String(err) }));
      }

      case 'CLIPBOARD_READ': {
        return readClipboardInExtension()
          .then((text) => ({ ok: true, text }))
          .catch((err) => ({ ok: false, error: String(err) }));
      }

      case 'CLIPBOARD_WRITE': {
        if (typeof message.text !== 'string' || message.text.length === 0 || message.text.length > 256) {
          return Promise.resolve({ ok: false, error: 'Invalid clipboard text payload' });
        }
        return writeClipboardInExtension(message.text)
          .then((ok) => ({ ok }))
          .catch((err) => ({ ok: false, error: String(err) }));
      }

      default:
        return undefined;
    }
  });
})();
