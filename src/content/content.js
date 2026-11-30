(function (root) {
  'use strict';

  if (root.__FFCOLOR_CONTENT_LOADED__) return;
  root.__FFCOLOR_CONTENT_LOADED__ = true;

  const FFColor = (root.FFColor = root.FFColor || {});
  const { ColorMath, Storage, PICKER_STYLES, ColorPickerUI, Eyedropper } = FFColor;

  const nativeValueSetter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value'
  ).set;

  let cachedState = Storage.normalizeState(null);
  let stateReadyPromise = Storage.getAll()
    .then((state) => {
      cachedState = state;
      return state;
    })
    .catch(() => cachedState);

  Storage.subscribe((nextState) => {
    cachedState = nextState;
    if (activePickerUI) {
      activePickerUI.updateState(nextState);
    }
  });

  let popoverHost = null;
  let activeInput = null;
  let activePickerUI = null;
  let initialInputHex = '#000000';
  let bypassNativeInput = null;
  let isPickingFromScreen = false;
  let repositionRaf = null;
  let lastPointerMod = { altKey: false, shiftKey: false, time: 0 };

  function isColorInput(el) {
    return (
      el &&
      el.nodeType === Node.ELEMENT_NODE &&
      el.tagName === 'INPUT' &&
      String(el.type || '').toLowerCase() === 'color'
    );
  }

  function getDeepActiveElement(doc) {
    let el = doc.activeElement;
    while (el && el.shadowRoot && el.shadowRoot.activeElement) {
      el = el.shadowRoot.activeElement;
    }
    return el;
  }

  function findColorInputFromEvent(event) {
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [event.target];
    for (const node of path) {
      if (isColorInput(node)) {
        return node;
      }
    }
    return null;
  }

  function isExtensionActiveOnPage() {
    if (!cachedState.settings.enabled) return false;
    const host =
      (window.location && window.location.hostname) ||
      (window.location && window.location.protocol === 'file:' ? 'local-file' : '');
    if (host && Storage.isHostDisabled(cachedState, host)) return false;
    return true;
  }

  function isBypassModifierPressed(event, allowPointerHistory) {
    const mod = cachedState.settings.bypassModifier === 'shift' ? 'shift' : 'alt';
    const direct = mod === 'shift' ? event.shiftKey : event.altKey;
    if (direct) return true;
    if (allowPointerHistory && Date.now() - lastPointerMod.time < 450) {
      return mod === 'shift' ? lastPointerMod.shiftKey : lastPointerMod.altKey;
    }
    return false;
  }

  function setInputColor(input, hex, { dispatchInput = true, dispatchChange = false } = {}) {
    if (!input || !input.isConnected) return;
    const norm = ColorMath.formatHex(hex, false);
    const changed = String(input.value || '').toLowerCase() !== norm;
    if (changed) {
      nativeValueSetter.call(input, norm);
    }
    if (dispatchInput && changed) {
      input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    }
    if (dispatchChange) {
      input.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    }
  }

  function readPagePresets(input) {
    const listEl = input.list;
    if (!listEl || !listEl.options) return [];
    const seen = new Set();
    const out = [];
    for (const opt of Array.from(listEl.options)) {
      const parsed = ColorMath.parseColorInput(opt.value || '');
      if (!parsed || seen.has(parsed.hex)) continue;
      seen.add(parsed.hex);
      const labelText = opt.label || (opt.textContent ? opt.textContent.trim() : '');
      out.push({ value: parsed.hex, label: labelText });
    }
    return out;
  }

  async function readPageClipboard() {
    if (window.isSecureContext && navigator.clipboard && navigator.clipboard.readText) {
      try {
        return await navigator.clipboard.readText();
      } catch (_err) {
        // Fallback to extension secure context
      }
    }
    const res = await browser.runtime.sendMessage({ type: 'CLIPBOARD_READ' });
    if (res && res.ok) {
      return res.text || '';
    }
    throw new Error((res && res.error) || 'Clipboard read unavailable');
  }

  async function writePageClipboard(text) {
    if (window.isSecureContext && navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_err) {
        // Fallback to extension secure context
      }
    }
    try {
      const res = await browser.runtime.sendMessage({ type: 'CLIPBOARD_WRITE', text });
      return Boolean(res && res.ok);
    } catch (_err) {
      return false;
    }
  }

  function findMountRoot(el) {
    let cur = el;
    while (cur) {
      if (cur.nodeType === Node.ELEMENT_NODE) {
        try {
          const modal = cur.closest('dialog:modal');
          if (modal) return modal;
        } catch (_err) {
          const dlg = cur.closest('dialog[open]');
          if (dlg) return dlg;
        }
      }
      const root = typeof cur.getRootNode === 'function' ? cur.getRootNode() : null;
      if (root && root.host) {
        cur = root.host;
      } else {
        break;
      }
    }
    return document.documentElement || document.body;
  }

  function positionPopover() {
    if (!popoverHost || !activeInput) return;
    if (!activeInput.isConnected) {
      closePicker({ commit: false });
      return;
    }

    const anchorRect = activeInput.getBoundingClientRect();
    const popRect = popoverHost.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    const gap = 8;

    let top = anchorRect.bottom + gap;
    if (top + popRect.height > vh - margin && anchorRect.top - gap - popRect.height >= margin) {
      top = anchorRect.top - gap - popRect.height;
    } else {
      top = Math.max(margin, Math.min(top, Math.max(margin, vh - popRect.height - margin)));
    }

    let left = anchorRect.left;
    left = Math.max(margin, Math.min(left, Math.max(margin, vw - popRect.width - margin)));

    popoverHost.style.left = `${Math.round(left)}px`;
    popoverHost.style.top = `${Math.round(top)}px`;
  }

  function scheduleReposition() {
    if (repositionRaf !== null) return;
    repositionRaf = requestAnimationFrame(() => {
      repositionRaf = null;
      positionPopover();
    });
  }

  function closePicker({ commit = true, revert = !commit } = {}) {
    if (!popoverHost && !activePickerUI) return;

    const input = activeInput;
    const ui = activePickerUI;
    const host = popoverHost;
    const initialHex = initialInputHex;

    activeInput = null;
    activePickerUI = null;
    popoverHost = null;

    if (repositionRaf !== null) {
      cancelAnimationFrame(repositionRaf);
      repositionRaf = null;
    }

    window.removeEventListener('scroll', scheduleReposition, true);
    window.removeEventListener('resize', scheduleReposition);

    if (ui) {
      const finalHex = ui.getHex();
      if (input && input.isConnected) {
        if (commit) {
          const changed = finalHex !== initialHex;
          if (changed) {
            setInputColor(input, finalHex, {
              dispatchInput: !cachedState.settings.liveUpdate,
              dispatchChange: true
            });
            Storage.addRecentColor(finalHex).catch(() => {});
          }
        } else if (revert && cachedState.settings.liveUpdate) {
          const changed = String(input.value || '').toLowerCase() !== initialHex;
          if (changed) {
            setInputColor(input, initialHex, { dispatchInput: true, dispatchChange: false });
          }
        }
      }
      ui.destroy();
    }

    if (host) {
      try {
        if (typeof host.hidePopover === 'function') host.hidePopover();
      } catch (_err) {
        // Ignore
      }
      if (host.parentNode) {
        host.parentNode.removeChild(host);
      }
    }
  }

  async function openPicker(input) {
    if (activeInput === input && popoverHost) {
      closePicker({ commit: true });
      return;
    }

    closePicker({ commit: true });
    await stateReadyPromise;

    // Re-check after awaiting storage in case user disabled during load
    if (!input.isConnected || !isExtensionActiveOnPage()) return;

    activeInput = input;
    const parsedInitial = ColorMath.parseColorInput(input.value || '#000000');
    initialInputHex = parsedInitial ? parsedInitial.hex : '#000000';

    const host = document.createElement('ffcolor-popover-host');
    try {
      host.setAttribute('popover', 'manual');
    } catch (_err) {
      // Fallback to fixed z-index
    }
    host.style.cssText =
      'position: fixed; top: 0; left: 0; margin: 0; padding: 0; border: none; background: transparent; width: auto; height: auto; max-width: none; max-height: none; overflow: visible; z-index: 2147483647;';

    // Prevent clicks/pointerdowns inside popover from closing host page modals/dropdowns
    for (const evtName of ['pointerdown', 'mousedown', 'mouseup', 'click']) {
      host.addEventListener(evtName, (e) => {
        e.stopPropagation();
      });
    }

    const shadow = host.attachShadow({ mode: 'open' });
    const styleEl = document.createElement('style');
    styleEl.textContent = PICKER_STYLES;
    const mountEl = document.createElement('div');
    shadow.appendChild(styleEl);
    shadow.appendChild(mountEl);

    popoverHost = host;

    activePickerUI = new ColorPickerUI({
      container: mountEl,
      initialColor: initialInputHex,
      storageState: cachedState,
      mode: 'popover',
      pagePresets: readPagePresets(input),
      onLiveChange: (hex) => {
        if (activeInput === input) {
          setInputColor(input, hex, { dispatchInput: true, dispatchChange: false });
        }
      },
      onCommit: () => {
        closePicker({ commit: true });
      },
      onCancel: () => {
        closePicker({ commit: false });
      },
      onReadClipboard: readPageClipboard,
      onWriteClipboard: writePageClipboard,
      onNativeFallback: () => {
        const target = activeInput;
        closePicker({ commit: false, revert: false });
        if (!target || !target.isConnected) return;
        bypassNativeInput = target;
        try {
          if (typeof target.showPicker === 'function') {
            target.showPicker();
          } else {
            target.click();
          }
        } catch (_err) {
          try {
            target.click();
          } catch (_err2) {
            // Ignore
          }
        } finally {
          setTimeout(() => {
            if (bypassNativeInput === target) {
              bypassNativeInput = null;
            }
          }, 250);
        }
      },
      onEyedropper: async () => {
        if (!popoverHost || !activePickerUI || isPickingFromScreen) return;
        isPickingFromScreen = true;
        popoverHost.style.visibility = 'hidden';
        popoverHost.style.pointerEvents = 'none';
        try {
          let result;
          if (window === window.top) {
            result = await Eyedropper.pickColor();
          } else {
            result = await browser.runtime.sendMessage({
              type: 'START_TOP_EYEDROPPER'
            });
          }
          if (popoverHost) {
            popoverHost.style.visibility = 'visible';
            popoverHost.style.pointerEvents = '';
          }
          if (result && !result.cancelled && result.hex && activePickerUI) {
            activePickerUI.setColor(result.hex, {
              notify: true,
              formatHexField: true
            });
          }
        } catch (_err) {
          if (popoverHost) {
            popoverHost.style.visibility = 'visible';
            popoverHost.style.pointerEvents = '';
          }
        } finally {
          isPickingFromScreen = false;
        }
      }
    });

    findMountRoot(input).appendChild(host);
    try {
      if (typeof host.showPopover === 'function') host.showPopover();
    } catch (_err) {
      // Fixed z-index fallback already applied
    }

    positionPopover();
    window.addEventListener('scroll', scheduleReposition, true);
    window.addEventListener('resize', scheduleReposition);

    activePickerUI.focusHexInput();
  }

  // Track modifier keys on pointerdown so <label> clicks retain Alt/Shift bypass
  window.addEventListener(
    'pointerdown',
    (event) => {
      lastPointerMod = {
        altKey: event.altKey,
        shiftKey: event.shiftKey,
        time: Date.now()
      };

      if (!popoverHost || isPickingFromScreen) return;
      const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
      if (path.includes(popoverHost)) return;
      if (activeInput && path.includes(activeInput)) return;

      closePicker({ commit: true });
    },
    true
  );

  // Capture-phase click interception on <input type="color">
  window.addEventListener(
    'click',
    (event) => {
      if (event.button !== 0) return;
      const input = findColorInputFromEvent(event);
      if (!input) return;

      if (bypassNativeInput === input) {
        bypassNativeInput = null;
        return;
      }

      if (input.disabled || input.readOnly) return;
      if (!isExtensionActiveOnPage()) return;
      if (isBypassModifierPressed(event, true)) return;

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();

      openPicker(input);
    },
    true
  );

  // Capture-phase keyboard interception (Enter / Space on focused color input, Escape to close)
  window.addEventListener(
    'keydown',
    (event) => {
      if (isPickingFromScreen) return;

      if (event.key === 'Escape' && popoverHost) {
        const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
        const target = path[0];
        if (
          target &&
          target.dataset &&
          target.dataset.ffc === 'palette-new-input'
        ) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        const shouldCommit = Boolean(cachedState.settings.liveUpdate);
        closePicker({ commit: shouldCommit });
        return;
      }

      if (event.key !== 'Enter' && event.key !== ' ') return;
      if (event.ctrlKey || event.metaKey) return;

      const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
      if (popoverHost && path.includes(popoverHost)) return;

      let targetInput = findColorInputFromEvent(event);
      if (!targetInput) {
        const deepActive = getDeepActiveElement(document);
        if (isColorInput(deepActive)) targetInput = deepActive;
      }
      if (!targetInput) return;
      if (targetInput.disabled || targetInput.readOnly) return;
      if (!isExtensionActiveOnPage()) return;
      if (isBypassModifierPressed(event, false)) return;

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();

      openPicker(targetInput);
    },
    true
  );

  // Handle background-delegated eyedropper requests (for iframe delegation and toolbar popup)
  if (typeof browser !== 'undefined' && browser.runtime && browser.runtime.onMessage) {
    browser.runtime.onMessage.addListener((message, sender) => {
      if (!sender || sender.id !== browser.runtime.id) return undefined;
      if (!message || typeof message.type !== 'string') return undefined;

      if (message.type === 'RUN_EYEDROPPER' && window === window.top) {
        return Eyedropper.pickColor();
      }

      if (message.type === 'RUN_STANDALONE_EYEDROPPER' && window === window.top) {
        return (async () => {
          await stateReadyPromise;
          const result = await Eyedropper.pickColor();
          if (result && !result.cancelled && result.hex) {
            const formatted = ColorMath.formatHex(
              result.hex,
              cachedState.settings.uppercaseHex
            );
            const copied = await writePageClipboard(formatted);
            await Storage.addRecentColor(result.hex);
            Eyedropper.showToast(
              result.hex,
              copied ? `Copied ${formatted}` : `Picked ${formatted}`
            );
          }
          return result;
        })();
      }

      return undefined;
    });
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
