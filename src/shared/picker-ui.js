(function (root) {
  'use strict';

  const FFColor = (root.FFColor = root.FFColor || {});

  function createEl(tag, attrs, children) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null) continue;
        if (k === 'className') el.className = v;
        else if (k === 'textContent') el.textContent = v;
        else if (k === 'dataset') {
          for (const [dk, dv] of Object.entries(v)) {
            el.dataset[dk] = dv;
          }
        } else {
          el.setAttribute(k, String(v));
        }
      }
    }
    if (children) {
      for (const child of children) {
        if (typeof child === 'string') {
          el.appendChild(document.createTextNode(child));
        } else if (child) {
          el.appendChild(child);
        }
      }
    }
    return el;
  }

  function createSvgIcon(paths) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('aria-hidden', 'true');
    for (const d of paths) {
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    }
    return svg;
  }

  class ColorPickerUI {
    constructor(options) {
      this.ColorMath = FFColor.ColorMath;
      this.Storage = FFColor.Storage;
      this.container = options.container;
      this.mode = options.mode === 'popup' ? 'popup' : 'popover';
      this.pagePresets = Array.isArray(options.pagePresets) ? options.pagePresets : [];
      this.onLiveChange = options.onLiveChange || (() => {});
      this.onCommit = options.onCommit || (() => {});
      this.onCancel = options.onCancel || (() => {});
      this.onEyedropper = options.onEyedropper || null;
      this.onNativeFallback = options.onNativeFallback || null;
      this.onReadClipboard = options.onReadClipboard || null;
      this.onWriteClipboard = options.onWriteClipboard || null;

      this.state = this.Storage
        ? this.Storage.normalizeState(options.storageState)
        : {
            settings: {
              enabled: true,
              theme: 'auto',
              defaultFormat: 'rgb',
              uppercaseHex: false,
              liveUpdate: true,
              bypassModifier: 'alt'
            },
            recentColors: [],
            palettes: [],
            activePaletteId: ''
          };

      const parsedInit = this.ColorMath.parseColorInput(options.initialColor || '#000000');
      this.initialHex = parsedInit ? parsedInit.hex : '#000000';
      this.currentHex = this.initialHex;

      const initRgb = this.ColorMath.hexToRgb(this.currentHex);
      const initHsv = this.ColorMath.rgbToHsv(initRgb.r, initRgb.g, initRgb.b);
      this.hsv = { h: initHsv.h, s: initHsv.s, v: initHsv.v };

      this.secondaryMode = this.state.settings.defaultFormat === 'hsl' ? 'hsl' : 'rgb';
      this.swatchTab = this.pagePresets.length > 0 ? 'page' : 'recent';
      this.showNewPaletteForm = false;
      this.statusTimer = null;
      this.copyTimers = new WeakMap();
      this.destroyed = false;

      this._buildDOM();
      this._bindEvents();
      this._applyTheme();
      this._renderAll();
    }

    _buildDOM() {
      const rootEl = createEl('div', {
        className: `ffc-root ffc-mode-${this.mode}`,
        tabIndex: '-1',
        role: 'dialog',
        'aria-label': 'FFColor Picker'
      });

      // 1. 2D Saturation / Value Pad
      this.svPad = createEl('div', {
        className: 'ffc-sv-pad',
        tabIndex: '0',
        role: 'slider',
        'aria-label': 'Saturation and Brightness',
        dataset: { ffc: 'sv-pad' }
      }, [
        createEl('div', { className: 'ffc-sv-white' }),
        createEl('div', { className: 'ffc-sv-black' }),
        (this.svThumb = createEl('div', { className: 'ffc-sv-thumb' }))
      ]);

      // 2. Controls Row: Original/Current Swatch + Hue Slider + Eyedropper + Native Fallback
      this.origBtn = createEl('button', {
        type: 'button',
        className: 'ffc-compare-half ffc-compare-orig',
        title: `Revert to original (${this.initialHex})`,
        'aria-label': 'Revert to original color',
        dataset: { ffc: 'revert-btn' }
      });
      this.currPreview = createEl('div', {
        className: 'ffc-compare-half ffc-compare-current',
        title: 'Current color'
      });
      const compareBox = createEl('div', { className: 'ffc-compare' }, [
        this.origBtn,
        this.currPreview
      ]);

      this.hueThumb = createEl('div', { className: 'ffc-hue-thumb' });
      this.hueSlider = createEl('div', {
        className: 'ffc-hue-slider',
        tabIndex: '0',
        role: 'slider',
        'aria-label': 'Hue',
        'aria-valuemin': '0',
        'aria-valuemax': '360',
        dataset: { ffc: 'hue-slider' }
      }, [this.hueThumb]);
      const hueWrap = createEl('div', { className: 'ffc-hue-wrap' }, [this.hueSlider]);

      const controlsChildren = [compareBox, hueWrap];

      if (this.onEyedropper) {
        this.eyedropperBtn = createEl('button', {
          type: 'button',
          className: 'ffc-icon-btn',
          title: 'Pick color from page (Eyedropper)',
          'aria-label': 'Pick color from page',
          dataset: { ffc: 'eyedropper-btn' }
        }, [
          createSvgIcon([
            'M13.3 2.7a1.7 1.7 0 0 0-2.4 0L8.5 5.1 7.4 4 6.2 5.2l1.1 1.1-4.6 4.6V13.5h2.6l4.6-4.6 1.1 1.1 1.2-1.2-1.1-1.1 2.4-2.4a1.7 1.7 0 0 0 0-2.4z',
            'M2 14h3'
          ])
        ]);
        controlsChildren.push(this.eyedropperBtn);
      }

      if (this.mode === 'popover' && this.onNativeFallback) {
        this.nativeBtn = createEl('button', {
          type: 'button',
          className: 'ffc-icon-btn',
          title: 'Open Firefox system color picker',
          'aria-label': 'Open system color picker',
          dataset: { ffc: 'native-btn' }
        }, [
          createSvgIcon([
            'M3 3h4v4H3z',
            'M9 3h4v4H9z',
            'M3 9h4v4H3z',
            'M11 9v4M9 11h4'
          ])
        ]);
        controlsChildren.push(this.nativeBtn);
      }

      const controlsRow = createEl('div', { className: 'ffc-controls-row' }, controlsChildren);

      // 3. Prominent HEX Input + 1-click Paste + 1-click Copy
      this.hexInput = createEl('input', {
        type: 'text',
        className: 'ffc-hex-input',
        spellcheck: 'false',
        autocomplete: 'off',
        'aria-label': 'Hex or CSS color input',
        placeholder: '#rrggbb or CSS color',
        dataset: { ffc: 'hex-input' }
      });

      const hexFieldWrap = createEl('div', { className: 'ffc-hex-field-wrap' }, [
        createEl('span', { className: 'ffc-hex-tag', textContent: 'HEX' }),
        this.hexInput
      ]);

      this.pasteBtn = createEl('button', {
        type: 'button',
        className: 'ffc-action-btn',
        title: 'Paste color from clipboard (HEX, RGB, HSL, or CSS name)',
        dataset: { ffc: 'paste-btn' }
      }, [
        createSvgIcon([
          'M6 2h4v2H6z',
          'M4 3H3a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1h-1'
        ]),
        createEl('span', { textContent: 'Paste' })
      ]);

      this.copyBtn = createEl('button', {
        type: 'button',
        className: 'ffc-action-btn',
        title: 'Copy HEX color to clipboard',
        dataset: { ffc: 'copy-btn' }
      }, [
        createSvgIcon([
          'M5 5h8v9H5z',
          'M3 11V3h8'
        ]),
        createEl('span', { textContent: 'Copy' })
      ]);

      const hexRow = createEl('div', { className: 'ffc-hex-row' }, [
        hexFieldWrap,
        this.pasteBtn,
        this.copyBtn
      ]);

      this.statusEl = createEl('div', {
        className: 'ffc-status is-empty',
        role: 'status',
        'aria-live': 'polite',
        dataset: { ffc: 'status' }
      });

      const hexSection = createEl('div', { className: 'ffc-hex-section' }, [
        hexRow,
        this.statusEl
      ]);

      // 4. Secondary RGB / HSL Section
      this.modeRgbBtn = createEl('button', {
        type: 'button',
        className: 'ffc-seg-btn',
        textContent: 'RGB',
        dataset: { ffc: 'mode-rgb' }
      });
      this.modeHslBtn = createEl('button', {
        type: 'button',
        className: 'ffc-seg-btn',
        textContent: 'HSL',
        dataset: { ffc: 'mode-hsl' }
      });
      const segWrap = createEl('div', { className: 'ffc-segmented' }, [
        this.modeRgbBtn,
        this.modeHslBtn
      ]);

      this.copySecondaryBtn = createEl('button', {
        type: 'button',
        className: 'ffc-copy-css-btn',
        textContent: 'Copy rgb()',
        dataset: { ffc: 'copy-secondary-btn' }
      });

      const modeRow = createEl('div', { className: 'ffc-mode-row' }, [
        segWrap,
        this.copySecondaryBtn
      ]);

      this.numFields = [];
      for (let i = 0; i < 3; i += 1) {
        const label = createEl('span', { className: 'ffc-num-label' });
        const input = createEl('input', {
          type: 'number',
          className: 'ffc-num-input',
          min: '0',
          max: '255',
          step: '1'
        });
        const wrap = createEl('label', { className: 'ffc-num-field' }, [label, input]);
        this.numFields.push({ wrap, label, input });
      }
      const fieldsGrid = createEl(
        'div',
        { className: 'ffc-fields-grid' },
        this.numFields.map((f) => f.wrap)
      );

      const secondarySection = createEl('div', { className: 'ffc-secondary-section' }, [
        modeRow,
        fieldsGrid
      ]);

      // 5. Swatches Section (Recent / Palettes / Page <datalist>)
      this.tabRecentBtn = createEl('button', {
        type: 'button',
        className: 'ffc-tab-btn',
        textContent: 'Recent',
        dataset: { ffc: 'tab-recent' }
      });
      this.tabPalettesBtn = createEl('button', {
        type: 'button',
        className: 'ffc-tab-btn',
        textContent: 'Palettes',
        dataset: { ffc: 'tab-palettes' }
      });
      this.tabPageBtn = createEl('button', {
        type: 'button',
        className: 'ffc-tab-btn',
        textContent: 'Page',
        dataset: { ffc: 'tab-page' }
      });
      if (this.pagePresets.length === 0) {
        this.tabPageBtn.classList.add('is-hidden');
      }

      const tabsWrap = createEl('div', { className: 'ffc-tabs' }, [
        this.tabRecentBtn,
        this.tabPalettesBtn,
        this.tabPageBtn
      ]);

      this.clearRecentBtn = createEl('button', {
        type: 'button',
        className: 'ffc-mini-btn',
        textContent: 'Clear',
        title: 'Clear recent colors',
        dataset: { ffc: 'clear-recent-btn' }
      });

      const swatchHeader = createEl('div', { className: 'ffc-swatch-header' }, [
        tabsWrap,
        this.clearRecentBtn
      ]);

      this.paletteSelect = createEl('select', {
        className: 'ffc-select',
        'aria-label': 'Select palette',
        dataset: { ffc: 'palette-select' }
      });
      this.paletteAddBtn = createEl('button', {
        type: 'button',
        className: 'ffc-mini-btn is-primary',
        textContent: '+',
        title: 'Save current color to palette',
        'aria-label': 'Add current color to palette',
        dataset: { ffc: 'palette-add-btn' }
      });
      this.paletteNewBtn = createEl('button', {
        type: 'button',
        className: 'ffc-mini-btn',
        textContent: 'New',
        title: 'Create new palette',
        dataset: { ffc: 'palette-new-btn' }
      });

      this.paletteBar = createEl('div', { className: 'ffc-palette-bar' }, [
        this.paletteSelect,
        this.paletteAddBtn,
        this.paletteNewBtn
      ]);

      this.newPaletteInput = createEl('input', {
        type: 'text',
        className: 'ffc-inline-input',
        placeholder: 'Palette name…',
        'aria-label': 'New palette name',
        dataset: { ffc: 'palette-new-input' }
      });
      this.newPaletteSaveBtn = createEl('button', {
        type: 'button',
        className: 'ffc-mini-btn is-primary',
        textContent: 'Save',
        dataset: { ffc: 'palette-new-save' }
      });
      this.newPaletteCancelBtn = createEl('button', {
        type: 'button',
        className: 'ffc-mini-btn',
        textContent: '×',
        'aria-label': 'Cancel new palette'
      });
      this.newPaletteForm = createEl('div', { className: 'ffc-inline-form is-hidden' }, [
        this.newPaletteInput,
        this.newPaletteSaveBtn,
        this.newPaletteCancelBtn
      ]);

      this.swatchGrid = createEl('div', {
        className: 'ffc-swatch-grid',
        dataset: { ffc: 'swatch-grid' }
      });
      this.swatchEmpty = createEl('div', { className: 'ffc-empty-msg is-hidden' });

      const swatchesSection = createEl('div', { className: 'ffc-swatches-section' }, [
        swatchHeader,
        this.paletteBar,
        this.newPaletteForm,
        this.swatchGrid,
        this.swatchEmpty
      ]);

      // 6. Optional Footer (only when liveUpdate === false in popover mode)
      this.cancelBtn = createEl('button', {
        type: 'button',
        className: 'ffc-footer-btn',
        textContent: 'Cancel',
        dataset: { ffc: 'cancel-btn' }
      });
      this.applyBtn = createEl('button', {
        type: 'button',
        className: 'ffc-footer-btn is-primary',
        textContent: 'Apply',
        dataset: { ffc: 'apply-btn' }
      });
      this.footerEl = createEl('div', { className: 'ffc-footer' }, [
        this.cancelBtn,
        this.applyBtn
      ]);

      rootEl.appendChild(this.svPad);
      rootEl.appendChild(controlsRow);
      rootEl.appendChild(hexSection);
      rootEl.appendChild(secondarySection);
      rootEl.appendChild(swatchesSection);
      if (this.mode === 'popover') {
        rootEl.appendChild(this.footerEl);
      }

      this.rootEl = rootEl;
      this.container.appendChild(rootEl);
    }

    _bindEvents() {
      // SV Pad pointer & keyboard
      this._bindDrag(this.svPad, (clientX, clientY) => {
        const rect = this.svPad.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const x = this.ColorMath.clamp((clientX - rect.left) / rect.width, 0, 1);
        const y = this.ColorMath.clamp((clientY - rect.top) / rect.height, 0, 1);
        this.hsv.s = Math.round(x * 100);
        this.hsv.v = Math.round((1 - y) * 100);
        this._syncFromHsv({ formatHexField: true, emit: true });
      });

      this.svPad.addEventListener('keydown', (e) => {
        const step = e.shiftKey ? 10 : 1;
        let handled = true;
        if (e.key === 'ArrowLeft') this.hsv.s = this.ColorMath.clamp(this.hsv.s - step, 0, 100);
        else if (e.key === 'ArrowRight') this.hsv.s = this.ColorMath.clamp(this.hsv.s + step, 0, 100);
        else if (e.key === 'ArrowUp') this.hsv.v = this.ColorMath.clamp(this.hsv.v + step, 0, 100);
        else if (e.key === 'ArrowDown') this.hsv.v = this.ColorMath.clamp(this.hsv.v - step, 0, 100);
        else handled = false;
        if (handled) {
          e.preventDefault();
          this._syncFromHsv({ formatHexField: true, emit: true });
        }
      });

      // Hue slider pointer & keyboard
      this._bindDrag(this.hueSlider, (clientX) => {
        const rect = this.hueSlider.getBoundingClientRect();
        if (rect.width <= 0) return;
        const x = this.ColorMath.clamp((clientX - rect.left) / rect.width, 0, 1);
        this.hsv.h = Math.round(x * 360) % 360;
        this._syncFromHsv({ formatHexField: true, emit: true });
      });

      this.hueSlider.addEventListener('keydown', (e) => {
        const step = e.shiftKey ? 15 : 1;
        let handled = true;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
          this.hsv.h = this.ColorMath.normalizeHue(this.hsv.h - step);
        } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
          this.hsv.h = this.ColorMath.normalizeHue(this.hsv.h + step);
        } else {
          handled = false;
        }
        if (handled) {
          e.preventDefault();
          this._syncFromHsv({ formatHexField: true, emit: true });
        }
      });

      // Revert to original
      this.origBtn.addEventListener('click', () => {
        this.setColor(this.initialHex, { notify: true, formatHexField: true });
        this._showStatus(`Reverted to ${this._formattedHex(this.initialHex)}`, 'info');
      });

      if (this.eyedropperBtn && this.onEyedropper) {
        this.eyedropperBtn.addEventListener('click', () => {
          this.onEyedropper();
        });
      }

      if (this.nativeBtn && this.onNativeFallback) {
        this.nativeBtn.addEventListener('click', () => {
          this.onNativeFallback();
        });
      }

      // HEX input typing, Enter, blur, paste
      this.hexInput.addEventListener('input', () => {
        const val = this.hexInput.value;
        const parsed = this.ColorMath.parseColorInput(val);
        if (parsed) {
          this.hexInput.classList.remove('is-invalid');
          this._applyParsedColor(parsed, { formatHexField: false, emit: true });
          if (parsed.alphaStripped) {
            this._showStatus('Alpha channel ignored (#rrggbb only)', 'warn');
          } else {
            this._clearStatus();
          }
        } else {
          const maybeHexPrefix = /^#?[0-9a-fA-F]{0,8}$/.test(val.trim());
          if (!maybeHexPrefix && val.trim().length > 0) {
            // Might still be halfway through typing rgb(...) or a CSS name; keep neutral until Enter/blur
          }
        }
      });

      this.hexInput.addEventListener('paste', (e) => {
        const text = e.clipboardData && e.clipboardData.getData('text');
        if (!text) return;
        e.preventDefault();
        this._applyPastedText(text);
      });

      this.hexInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const parsed = this.ColorMath.parseColorInput(this.hexInput.value);
          if (parsed) {
            this.hexInput.classList.remove('is-invalid');
            this._applyParsedColor(parsed, { formatHexField: true, emit: true });
            if (this.mode === 'popover') {
              this.onCommit(this.currentHex);
            }
          } else {
            this.hexInput.classList.add('is-invalid');
            this._showStatus('Invalid color code', 'error');
          }
        }
      });

      this.hexInput.addEventListener('blur', () => {
        const parsed = this.ColorMath.parseColorInput(this.hexInput.value);
        if (parsed) {
          this.hexInput.classList.remove('is-invalid');
          this._applyParsedColor(parsed, { formatHexField: true, emit: false });
        } else {
          this.hexInput.classList.remove('is-invalid');
          this.hexInput.value = this._formattedHex(this.currentHex);
        }
      });

      // Global paste inside picker when focus isn't inside another text/number input
      this.rootEl.addEventListener('paste', (e) => {
        const target = e.composedPath()[0];
        if (
          target === this.hexInput ||
          target === this.newPaletteInput ||
          (target && target.classList && target.classList.contains('ffc-num-input'))
        ) {
          return;
        }
        const text = e.clipboardData && e.clipboardData.getData('text');
        if (text) {
          e.preventDefault();
          this._applyPastedText(text);
        }
      });

      // 1-click Paste button
      this.pasteBtn.addEventListener('click', async () => {
        try {
          const text = await this._readClipboard();
          if (!text || !text.trim()) {
            this._showStatus('Clipboard is empty', 'warn');
            return;
          }
          this._applyPastedText(text);
        } catch (_err) {
          this._showStatus('Clipboard read blocked — press Ctrl+V', 'warn');
          this.focusHexInput();
        }
      });

      // 1-click Copy HEX button
      this.copyBtn.addEventListener('click', async () => {
        const hexText = this._formattedHex(this.currentHex);
        const ok = await this._writeClipboard(hexText);
        if (ok) {
          this._flashCopied(this.copyBtn, 'Copy', 'Copied!');
          this._showStatus(`Copied ${hexText}`, 'success');
        } else {
          this._showStatus('Copy failed — press Ctrl+C', 'warn');
          this.focusHexInput();
        }
      });

      // Secondary mode toggle (RGB / HSL)
      this.modeRgbBtn.addEventListener('click', () => {
        this.secondaryMode = 'rgb';
        this._renderSecondaryFields();
      });
      this.modeHslBtn.addEventListener('click', () => {
        this.secondaryMode = 'hsl';
        this._renderSecondaryFields();
      });

      this.copySecondaryBtn.addEventListener('click', async () => {
        const rgb = this.ColorMath.hexToRgb(this.currentHex);
        let text;
        if (this.secondaryMode === 'rgb') {
          text = this.ColorMath.formatRgb(rgb.r, rgb.g, rgb.b);
        } else {
          const hsl = this._getDisplayHsl(rgb);
          text = this.ColorMath.formatHsl(hsl.h, hsl.s, hsl.l);
        }
        const ok = await this._writeClipboard(text);
        const defaultLabel =
          this.secondaryMode === 'rgb' ? 'Copy rgb()' : 'Copy hsl()';
        if (ok) {
          this._flashCopied(this.copySecondaryBtn, defaultLabel, 'Copied!');
          this._showStatus(`Copied ${text}`, 'success');
        } else {
          this._showStatus('Copy failed', 'warn');
        }
      });

      // Secondary numeric inputs
      this.numFields.forEach((field, idx) => {
        field.input.addEventListener('input', () => {
          this._handleSecondaryFieldInput(idx);
        });
        field.input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            this._handleSecondaryFieldInput(idx, true);
            if (this.mode === 'popover') {
              this.onCommit(this.currentHex);
            }
          }
        });
      });

      // Swatch tabs
      this.tabRecentBtn.addEventListener('click', () => {
        this.swatchTab = 'recent';
        this.showNewPaletteForm = false;
        this._renderSwatches();
      });
      this.tabPalettesBtn.addEventListener('click', () => {
        this.swatchTab = 'palettes';
        this._renderSwatches();
      });
      this.tabPageBtn.addEventListener('click', () => {
        this.swatchTab = 'page';
        this.showNewPaletteForm = false;
        this._renderSwatches();
      });

      this.clearRecentBtn.addEventListener('click', async () => {
        if (this.Storage) {
          this.state = await this.Storage.clearRecentColors();
        } else {
          this.state.recentColors = [];
        }
        this._renderSwatches();
      });

      this.paletteSelect.addEventListener('change', async () => {
        const nextId = this.paletteSelect.value;
        if (this.Storage) {
          this.state = await this.Storage.setActivePalette(nextId);
        } else {
          this.state.activePaletteId = nextId;
        }
        this._renderSwatches();
      });

      this.paletteAddBtn.addEventListener('click', async () => {
        const activeId = this.state.activePaletteId;
        if (this.Storage) {
          this.state = await this.Storage.addColorToPalette(activeId, this.currentHex);
        }
        this._showStatus(
          `Saved ${this._formattedHex(this.currentHex)} to palette`,
          'success'
        );
        this._renderSwatches();
      });

      this.paletteNewBtn.addEventListener('click', () => {
        this.showNewPaletteForm = !this.showNewPaletteForm;
        this._renderSwatches();
        if (this.showNewPaletteForm) {
          this.newPaletteInput.value = '';
          this.newPaletteInput.focus();
        }
      });

      const saveNewPalette = async () => {
        const name = this.newPaletteInput.value.trim();
        if (!name) return;
        if (this.Storage) {
          this.state = await this.Storage.createPalette(name);
        }
        this.showNewPaletteForm = false;
        this._renderSwatches();
      };

      this.newPaletteSaveBtn.addEventListener('click', saveNewPalette);
      this.newPaletteInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          saveNewPalette();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this.showNewPaletteForm = false;
          this._renderSwatches();
        }
      });
      this.newPaletteCancelBtn.addEventListener('click', () => {
        this.showNewPaletteForm = false;
        this._renderSwatches();
      });

      if (this.mode === 'popover') {
        this.cancelBtn.addEventListener('click', () => this.onCancel());
        this.applyBtn.addEventListener('click', () => this.onCommit(this.currentHex));
      }
    }

    _bindDrag(el, onMove) {
      el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        el.focus({ preventScroll: true });
        try {
          el.setPointerCapture(e.pointerId);
        } catch (_err) {
          // Ignore if unsupported
        }
        onMove(e.clientX, e.clientY);

        const moveHandler = (me) => onMove(me.clientX, me.clientY);
        const upHandler = (ue) => {
          try {
            el.releasePointerCapture(ue.pointerId);
          } catch (_err) {
            // Ignore
          }
          el.removeEventListener('pointermove', moveHandler);
          el.removeEventListener('pointerup', upHandler);
          el.removeEventListener('pointercancel', upHandler);
        };
        el.addEventListener('pointermove', moveHandler);
        el.addEventListener('pointerup', upHandler);
        el.addEventListener('pointercancel', upHandler);
      });
    }

    _formattedHex(hex) {
      return this.ColorMath.formatHex(hex, this.state.settings.uppercaseHex);
    }

    _applyTheme() {
      const theme = this.state.settings.theme || 'auto';
      if (theme === 'light' || theme === 'dark') {
        this.rootEl.setAttribute('data-theme', theme);
      } else {
        this.rootEl.removeAttribute('data-theme');
      }
      if (this.mode === 'popover') {
        this.footerEl.classList.toggle('is-hidden', Boolean(this.state.settings.liveUpdate));
      }
    }

    _syncFromHsv({ formatHexField, emit }) {
      const rgb = this.ColorMath.hsvToRgb(this.hsv.h, this.hsv.s, this.hsv.v);
      this.currentHex = this.ColorMath.rgbToHex(rgb.r, rgb.g, rgb.b);
      this._renderVisuals(rgb);
      if (formatHexField) {
        this.hexInput.classList.remove('is-invalid');
        this.hexInput.value = this._formattedHex(this.currentHex);
      }
      this._renderSecondaryFields(rgb);
      this._highlightActiveSwatch();
      if (emit && (this.mode === 'popup' || this.state.settings.liveUpdate)) {
        this.onLiveChange(this.currentHex);
      }
    }

    _applyParsedColor(parsed, { formatHexField, emit }) {
      this.currentHex = parsed.hex;
      const hsv = this.ColorMath.rgbToHsv(parsed.r, parsed.g, parsed.b);
      // Preserve existing hue when setting achromatic colors (black/white/gray)
      if (hsv.s > 0 && hsv.v > 0) {
        this.hsv.h = hsv.h;
      }
      this.hsv.s = hsv.s;
      this.hsv.v = hsv.v;
      this._renderVisuals({ r: parsed.r, g: parsed.g, b: parsed.b });
      if (formatHexField) {
        this.hexInput.value = this._formattedHex(this.currentHex);
      }
      this._renderSecondaryFields({ r: parsed.r, g: parsed.g, b: parsed.b });
      this._highlightActiveSwatch();
      if (emit && (this.mode === 'popup' || this.state.settings.liveUpdate)) {
        this.onLiveChange(this.currentHex);
      }
    }

    _applyPastedText(text) {
      const parsed = this.ColorMath.parseColorInput(text);
      if (!parsed) {
        this.hexInput.classList.add('is-invalid');
        this._showStatus('Clipboard text is not a valid color', 'error');
        return false;
      }
      this.hexInput.classList.remove('is-invalid');
      this._applyParsedColor(parsed, { formatHexField: true, emit: true });
      const formatted = this._formattedHex(parsed.hex);
      if (parsed.alphaStripped) {
        this._showStatus(`Pasted ${formatted} (alpha ignored)`, 'warn');
      } else {
        this._showStatus(`Pasted ${formatted}`, 'success');
      }
      return true;
    }

    _getDisplayHsl(rgb) {
      const hsl = this.ColorMath.rgbToHsl(rgb.r, rgb.g, rgb.b);
      if (hsl.s === 0) {
        hsl.h = this.hsv.h;
      }
      return hsl;
    }

    _handleSecondaryFieldInput(changedIndex, clampDisplay) {
      const nums = this.numFields.map((f) => Number(f.input.value));
      if (nums.some((n) => !Number.isFinite(n))) return;

      if (this.secondaryMode === 'rgb') {
        const r = this.ColorMath.clamp(Math.round(nums[0]), 0, 255);
        const g = this.ColorMath.clamp(Math.round(nums[1]), 0, 255);
        const b = this.ColorMath.clamp(Math.round(nums[2]), 0, 255);
        if (clampDisplay) {
          this.numFields[0].input.value = String(r);
          this.numFields[1].input.value = String(g);
          this.numFields[2].input.value = String(b);
        }
        const hex = this.ColorMath.rgbToHex(r, g, b);
        this.currentHex = hex;
        const hsv = this.ColorMath.rgbToHsv(r, g, b);
        if (hsv.s > 0 && hsv.v > 0) this.hsv.h = hsv.h;
        this.hsv.s = hsv.s;
        this.hsv.v = hsv.v;
        this._renderVisuals({ r, g, b });
        this.hexInput.classList.remove('is-invalid');
        this.hexInput.value = this._formattedHex(hex);
        this.copySecondaryBtn.textContent = 'Copy rgb()';
      } else {
        const h = this.ColorMath.normalizeHue(nums[0]);
        const s = this.ColorMath.clamp(Math.round(nums[1]), 0, 100);
        const l = this.ColorMath.clamp(Math.round(nums[2]), 0, 100);
        if (clampDisplay) {
          this.numFields[0].input.value = String(Math.round(h));
          this.numFields[1].input.value = String(s);
          this.numFields[2].input.value = String(l);
        }
        this.hsv.h = Math.round(h) % 360;
        const nextHsv = this.ColorMath.hslToHsv(h, s, l);
        this.hsv.s = Math.round(nextHsv.s);
        this.hsv.v = Math.round(nextHsv.v);
        const rgb = this.ColorMath.hslToRgb(h, s, l);
        this.currentHex = this.ColorMath.rgbToHex(rgb.r, rgb.g, rgb.b);
        this._renderVisuals(rgb);
        this.hexInput.classList.remove('is-invalid');
        this.hexInput.value = this._formattedHex(this.currentHex);
        this.copySecondaryBtn.textContent = 'Copy hsl()';
      }
      this._highlightActiveSwatch();
      if (this.mode === 'popup' || this.state.settings.liveUpdate) {
        this.onLiveChange(this.currentHex);
      }
      void changedIndex;
    }

    _renderAll() {
      const rgb = this.ColorMath.hexToRgb(this.currentHex);
      this._renderVisuals(rgb);
      this.hexInput.value = this._formattedHex(this.currentHex);
      this._renderSecondaryFields(rgb);
      this._renderSwatches();
    }

    _renderVisuals(rgb) {
      const hueRgb = this.ColorMath.hsvToRgb(this.hsv.h, 100, 100);
      this.svPad.style.backgroundColor = this.ColorMath.rgbToHex(
        hueRgb.r,
        hueRgb.g,
        hueRgb.b
      );
      this.svThumb.style.left = `${this.hsv.s}%`;
      this.svThumb.style.top = `${100 - this.hsv.v}%`;
      this.svThumb.classList.toggle(
        'is-light',
        this.ColorMath.isLightColor(rgb.r, rgb.g, rgb.b)
      );

      this.hueThumb.style.left = `${(this.hsv.h / 360) * 100}%`;
      this.hueSlider.setAttribute('aria-valuenow', String(Math.round(this.hsv.h)));

      this.origBtn.style.backgroundColor = this.initialHex;
      this.currPreview.style.backgroundColor = this.currentHex;
    }

    _renderSecondaryFields(rgbArg) {
      const rgb = rgbArg || this.ColorMath.hexToRgb(this.currentHex);
      const isRgb = this.secondaryMode === 'rgb';

      this.modeRgbBtn.classList.toggle('is-active', isRgb);
      this.modeHslBtn.classList.toggle('is-active', !isRgb);
      this.copySecondaryBtn.textContent = isRgb ? 'Copy rgb()' : 'Copy hsl()';

      if (isRgb) {
        const specs = [
          { label: 'R', val: rgb.r, max: 255, ffc: 'rgb-r' },
          { label: 'G', val: rgb.g, max: 255, ffc: 'rgb-g' },
          { label: 'B', val: rgb.b, max: 255, ffc: 'rgb-b' }
        ];
        specs.forEach((spec, idx) => {
          const f = this.numFields[idx];
          f.label.textContent = spec.label;
          f.input.max = String(spec.max);
          f.input.dataset.ffc = spec.ffc;
          f.input.setAttribute('aria-label', spec.label);
          if (f.input !== this._getActiveInput()) {
            f.input.value = String(spec.val);
          }
        });
      } else {
        const hsl = this._getDisplayHsl(rgb);
        const specs = [
          { label: 'H°', val: hsl.h, max: 360, ffc: 'hsl-h' },
          { label: 'S%', val: hsl.s, max: 100, ffc: 'hsl-s' },
          { label: 'L%', val: hsl.l, max: 100, ffc: 'hsl-l' }
        ];
        specs.forEach((spec, idx) => {
          const f = this.numFields[idx];
          f.label.textContent = spec.label;
          f.input.max = String(spec.max);
          f.input.dataset.ffc = spec.ffc;
          f.input.setAttribute('aria-label', spec.label);
          if (f.input !== this._getActiveInput()) {
            f.input.value = String(spec.val);
          }
        });
      }
    }

    _getActiveInput() {
      const rootNode = this.rootEl.getRootNode();
      return rootNode && rootNode.activeElement ? rootNode.activeElement : null;
    }

    _renderSwatches() {
      this.tabRecentBtn.classList.toggle('is-active', this.swatchTab === 'recent');
      this.tabPalettesBtn.classList.toggle('is-active', this.swatchTab === 'palettes');
      this.tabPageBtn.classList.toggle('is-active', this.swatchTab === 'page');

      this.clearRecentBtn.classList.toggle(
        'is-hidden',
        this.swatchTab !== 'recent' || this.state.recentColors.length === 0
      );
      this.paletteBar.classList.toggle('is-hidden', this.swatchTab !== 'palettes');
      this.newPaletteForm.classList.toggle(
        'is-hidden',
        this.swatchTab !== 'palettes' || !this.showNewPaletteForm
      );

      this.swatchGrid.textContent = '';
      this.swatchEmpty.classList.add('is-hidden');

      let items = [];
      let removablePaletteId = null;

      if (this.swatchTab === 'recent') {
        items = this.state.recentColors.map((hex) => ({ hex, title: this._formattedHex(hex) }));
        if (items.length === 0) {
          this.swatchEmpty.textContent = 'No recent colors yet.';
          this.swatchEmpty.classList.remove('is-hidden');
        }
      } else if (this.swatchTab === 'palettes') {
        this.paletteSelect.textContent = '';
        for (const p of this.state.palettes) {
          const opt = createEl('option', {
            value: p.id,
            textContent: `${p.name} (${p.colors.length})`
          });
          if (p.id === this.state.activePaletteId) opt.selected = true;
          this.paletteSelect.appendChild(opt);
        }
        const active =
          this.state.palettes.find((p) => p.id === this.state.activePaletteId) ||
          this.state.palettes[0];
        if (active) {
          removablePaletteId = active.id;
          items = active.colors.map((hex) => ({ hex, title: this._formattedHex(hex) }));
          if (items.length === 0) {
            this.swatchEmpty.textContent = 'Click + to save current color.';
            this.swatchEmpty.classList.remove('is-hidden');
          }
        } else {
          this.swatchEmpty.textContent = 'Click New to create a palette.';
          this.swatchEmpty.classList.remove('is-hidden');
        }
      } else if (this.swatchTab === 'page') {
        items = this.pagePresets.map((preset) => ({
          hex: preset.value,
          title: preset.label
            ? `${preset.label} (${this._formattedHex(preset.value)})`
            : this._formattedHex(preset.value)
        }));
      }

      for (const item of items) {
        const swatchBtn = createEl('button', {
          type: 'button',
          className: 'ffc-swatch',
          title: item.title,
          'aria-label': `Select ${item.title}`,
          dataset: { hex: item.hex }
        });
        swatchBtn.style.backgroundColor = item.hex;
        if (item.hex === this.currentHex) {
          swatchBtn.classList.add('is-selected');
        }
        swatchBtn.addEventListener('click', () => {
          this.setColor(item.hex, { notify: true, formatHexField: true });
        });

        const cell = createEl('div', { className: 'ffc-swatch-item' }, [swatchBtn]);
        if (removablePaletteId) {
          const removeBtn = createEl('button', {
            type: 'button',
            className: 'ffc-swatch-remove',
            textContent: '×',
            title: 'Remove from palette',
            'aria-label': `Remove ${item.hex} from palette`
          });
          removeBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (this.Storage) {
              this.state = await this.Storage.removeColorFromPalette(
                removablePaletteId,
                item.hex
              );
            }
            this._renderSwatches();
          });
          swatchBtn.addEventListener('contextmenu', async (e) => {
            e.preventDefault();
            if (this.Storage) {
              this.state = await this.Storage.removeColorFromPalette(
                removablePaletteId,
                item.hex
              );
            }
            this._renderSwatches();
          });
          cell.appendChild(removeBtn);
        }
        this.swatchGrid.appendChild(cell);
      }
    }

    _highlightActiveSwatch() {
      const swatches = this.swatchGrid.querySelectorAll('.ffc-swatch');
      for (const btn of swatches) {
        btn.classList.toggle('is-selected', btn.dataset.hex === this.currentHex);
      }
    }

    _showStatus(text, kind) {
      if (this.statusTimer) {
        clearTimeout(this.statusTimer);
        this.statusTimer = null;
      }
      this.statusEl.textContent = text;
      this.statusEl.dataset.kind = kind || 'info';
      this.statusEl.classList.remove('is-empty');
      this.statusTimer = setTimeout(() => {
        if (!this.destroyed) {
          this._clearStatus();
        }
      }, 2600);
    }

    _clearStatus() {
      if (this.statusTimer) {
        clearTimeout(this.statusTimer);
        this.statusTimer = null;
      }
      this.statusEl.textContent = '';
      this.statusEl.classList.add('is-empty');
    }

    _flashCopied(btn, defaultLabel, copiedLabel) {
      const prevTimer = this.copyTimers.get(btn);
      if (prevTimer) clearTimeout(prevTimer);

      const labelEl = btn.querySelector('span') || btn;
      labelEl.textContent = copiedLabel;
      btn.classList.add('is-copied');

      const t = setTimeout(() => {
        if (!this.destroyed) {
          labelEl.textContent = defaultLabel;
          btn.classList.remove('is-copied');
        }
      }, 1300);
      this.copyTimers.set(btn, t);
    }

    async _readClipboard() {
      if (this.onReadClipboard) {
        return this.onReadClipboard();
      }
      if (navigator.clipboard && navigator.clipboard.readText) {
        return navigator.clipboard.readText();
      }
      throw new Error('Clipboard read unavailable');
    }

    async _writeClipboard(text) {
      if (this.onWriteClipboard) {
        return this.onWriteClipboard(text);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(text);
          return true;
        } catch (_err) {
          return false;
        }
      }
      return false;
    }

    getHex() {
      return this.currentHex;
    }

    setColor(hex, opts = {}) {
      const parsed = this.ColorMath.parseColorInput(hex);
      if (!parsed) return false;
      this.hexInput.classList.remove('is-invalid');
      this._applyParsedColor(parsed, {
        formatHexField: opts.formatHexField !== false,
        emit: Boolean(opts.notify)
      });
      return true;
    }

    focusHexInput() {
      this.hexInput.focus({ preventScroll: true });
      this.hexInput.select();
    }

    updateState(nextStorageState) {
      if (!this.Storage) return;
      this.state = this.Storage.normalizeState(nextStorageState);
      this._applyTheme();
      this.hexInput.value = this._formattedHex(this.currentHex);
      this._renderSwatches();
    }

    destroy() {
      this.destroyed = true;
      if (this.statusTimer) clearTimeout(this.statusTimer);
      if (this.rootEl && this.rootEl.parentNode) {
        this.rootEl.parentNode.removeChild(this.rootEl);
      }
    }
  }

  FFColor.ColorPickerUI = ColorPickerUI;
})(typeof globalThis !== 'undefined' ? globalThis : window);
