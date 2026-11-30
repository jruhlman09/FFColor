(function () {
  'use strict';

  const { ColorMath, Storage, PICKER_STYLES, ColorPickerUI } = window.FFColor;

  // Inject shared picker stylesheet cleanly for the standalone ColorPickerUI
  const sharedStyle = document.createElement('style');
  sharedStyle.id = 'ffc-shared-picker-styles';
  sharedStyle.textContent = PICKER_STYLES;
  document.head.appendChild(sharedStyle);

  const appEl = document.getElementById('popup-app');
  const globalEnabledEl = document.getElementById('global-enabled');
  const permBannerEl = document.getElementById('permission-banner');
  const grantPermBtn = document.getElementById('grant-perm-btn');
  const siteHostEl = document.getElementById('site-host');
  const siteToggleBtn = document.getElementById('site-toggle-btn');

  const tabButtons = Array.from(document.querySelectorAll('.popup-tab'));
  const panels = {
    picker: document.getElementById('panel-picker'),
    palettes: document.getElementById('panel-palettes'),
    settings: document.getElementById('panel-settings')
  };

  const pickerMount = document.getElementById('picker-mount');
  const createPaletteForm = document.getElementById('create-palette-form');
  const newPaletteNameInput = document.getElementById('new-palette-name');
  const palettesListEl = document.getElementById('palettes-list');
  const paletteFeedbackEl = document.getElementById('palette-feedback');

  const settingThemeEl = document.getElementById('setting-theme');
  const settingFormatEl = document.getElementById('setting-format');
  const settingUppercaseEl = document.getElementById('setting-uppercase');
  const settingLiveUpdateEl = document.getElementById('setting-live-update');
  const settingBypassEl = document.getElementById('setting-bypass');
  const disabledSitesListEl = document.getElementById('disabled-sites-list');

  let state = Storage.normalizeState(null);
  let activeHost = '';
  let renamingPaletteId = null;
  let pickerUI = null;

  function applyTheme(theme) {
    if (theme === 'light' || theme === 'dark') {
      appEl.setAttribute('data-theme', theme);
    } else {
      appEl.removeAttribute('data-theme');
    }
  }

  async function readPopupClipboard() {
    if (navigator.clipboard && navigator.clipboard.readText) {
      try {
        return await navigator.clipboard.readText();
      } catch (_err) {
        // Fall through
      }
    }
    const res = await browser.runtime.sendMessage({ type: 'CLIPBOARD_READ' });
    if (res && res.ok) return res.text || '';
    throw new Error('Clipboard read unavailable');
  }

  async function writePopupClipboard(text) {
    let ok = false;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        ok = true;
      } catch (_err) {
        ok = false;
      }
    }
    if (!ok) {
      const res = await browser.runtime.sendMessage({ type: 'CLIPBOARD_WRITE', text });
      ok = Boolean(res && res.ok);
    }
    if (ok && pickerUI) {
      const parsed = ColorMath.parseColorInput(text);
      if (parsed) {
        Storage.addRecentColor(parsed.hex).catch(() => {});
      }
    }
    return ok;
  }

  function renderHeaderAndSite() {
    globalEnabledEl.checked = Boolean(state.settings.enabled);
    applyTheme(state.settings.theme);

    if (!activeHost) {
      siteHostEl.textContent = 'Protected / non-web page';
      siteToggleBtn.disabled = true;
      siteToggleBtn.textContent = 'Unavailable';
    } else {
      siteHostEl.textContent = activeHost;
      siteToggleBtn.disabled = false;
      const disabled = Storage.isHostDisabled(state, activeHost);
      siteToggleBtn.textContent = disabled ? 'Enable on site' : 'Disable on site';
      siteToggleBtn.classList.toggle('is-primary', disabled);
    }
  }

  function renderSettings() {
    settingThemeEl.value = state.settings.theme;
    settingFormatEl.value = state.settings.defaultFormat;
    settingUppercaseEl.checked = Boolean(state.settings.uppercaseHex);
    settingLiveUpdateEl.checked = Boolean(state.settings.liveUpdate);
    settingBypassEl.value = state.settings.bypassModifier;

    disabledSitesListEl.textContent = '';
    if (state.disabledHosts.length === 0) {
      const note = document.createElement('div');
      note.className = 'empty-note';
      note.textContent = 'No disabled websites.';
      disabledSitesListEl.appendChild(note);
      return;
    }

    for (const host of state.disabledHosts) {
      const row = document.createElement('div');
      row.className = 'disabled-site-row';
      const label = document.createElement('span');
      label.textContent = host;
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'btn-small';
      removeBtn.textContent = 'Enable';
      removeBtn.addEventListener('click', async () => {
        state = await Storage.removeDisabledHost(host);
        renderAll();
      });
      row.appendChild(label);
      row.appendChild(removeBtn);
      disabledSitesListEl.appendChild(row);
    }
  }

  function setPaletteFeedback(msg) {
    paletteFeedbackEl.textContent = msg;
    setTimeout(() => {
      if (paletteFeedbackEl.textContent === msg) {
        paletteFeedbackEl.textContent = '';
      }
    }, 2200);
  }

  function renderPalettes() {
    palettesListEl.textContent = '';
    if (state.palettes.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-note';
      empty.textContent = 'No palettes yet. Create one above.';
      palettesListEl.appendChild(empty);
      return;
    }

    const activeColorHex = pickerUI ? pickerUI.getHex() : '#3b82f6';
    const formattedCurrent = ColorMath.formatHex(
      activeColorHex,
      state.settings.uppercaseHex
    );

    for (const palette of state.palettes) {
      const card = document.createElement('div');
      card.className = 'palette-card';

      const head = document.createElement('div');
      head.className = 'palette-card-head';

      if (renamingPaletteId === palette.id) {
        const renameForm = document.createElement('form');
        renameForm.className = 'create-palette-form';
        renameForm.style.flex = '1';
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'text-input';
        input.value = palette.name;
        const saveBtn = document.createElement('button');
        saveBtn.type = 'submit';
        saveBtn.className = 'btn-small is-primary';
        saveBtn.textContent = 'Save';
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'btn-small';
        cancelBtn.textContent = '×';
        cancelBtn.addEventListener('click', () => {
          renamingPaletteId = null;
          renderPalettes();
        });
        renameForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          const nextName = input.value.trim();
          renamingPaletteId = null;
          if (nextName) {
            state = await Storage.renamePalette(palette.id, nextName);
          }
          renderAll();
        });
        renameForm.appendChild(input);
        renameForm.appendChild(saveBtn);
        renameForm.appendChild(cancelBtn);
        head.appendChild(renameForm);
        setTimeout(() => input.focus(), 0);
      } else {
        const nameEl = document.createElement('span');
        nameEl.className = 'palette-card-name';
        nameEl.textContent = `${palette.name} (${palette.colors.length})`;

        const actions = document.createElement('div');
        actions.className = 'palette-card-actions';

        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'btn-small is-primary';
        addBtn.textContent = `+ ${formattedCurrent}`;
        addBtn.title = `Add ${formattedCurrent} to ${palette.name}`;
        addBtn.addEventListener('click', async () => {
          const hexNow = pickerUI ? pickerUI.getHex() : activeColorHex;
          state = await Storage.addColorToPalette(palette.id, hexNow);
          setPaletteFeedback(`Added ${ColorMath.formatHex(hexNow, state.settings.uppercaseHex)}`);
          renderAll();
        });

        const renameBtn = document.createElement('button');
        renameBtn.type = 'button';
        renameBtn.className = 'btn-small';
        renameBtn.textContent = 'Rename';
        renameBtn.addEventListener('click', () => {
          renamingPaletteId = palette.id;
          renderPalettes();
        });

        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'btn-small is-danger';
        deleteBtn.textContent = 'Delete';
        deleteBtn.addEventListener('click', async () => {
          state = await Storage.deletePalette(palette.id);
          renderAll();
        });

        actions.appendChild(addBtn);
        actions.appendChild(renameBtn);
        actions.appendChild(deleteBtn);
        head.appendChild(nameEl);
        head.appendChild(actions);
      }

      card.appendChild(head);

      if (palette.colors.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'empty-note';
        empty.textContent = 'Empty palette.';
        card.appendChild(empty);
      } else {
        const grid = document.createElement('div');
        grid.className = 'palette-swatches';
        for (const hex of palette.colors) {
          const wrap = document.createElement('div');
          wrap.className = 'palette-swatch-wrap';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'palette-swatch-btn';
          btn.style.backgroundColor = hex;
          const formatted = ColorMath.formatHex(hex, state.settings.uppercaseHex);
          btn.title = `Click to copy ${formatted}`;
          btn.addEventListener('click', async () => {
            if (pickerUI) {
              pickerUI.setColor(hex, { notify: false, formatHexField: true });
            }
            const ok = await writePopupClipboard(formatted);
            setPaletteFeedback(ok ? `Copied ${formatted}` : `Selected ${formatted}`);
          });

          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'palette-swatch-del';
          del.textContent = '×';
          del.title = 'Remove color';
          del.addEventListener('click', async (e) => {
            e.stopPropagation();
            state = await Storage.removeColorFromPalette(palette.id, hex);
            renderAll();
          });

          wrap.appendChild(btn);
          wrap.appendChild(del);
          grid.appendChild(wrap);
        }
        card.appendChild(grid);
      }

      palettesListEl.appendChild(card);
    }
  }

  function renderAll() {
    renderHeaderAndSite();
    renderSettings();
    renderPalettes();
    if (pickerUI) {
      pickerUI.updateState(state);
    }
  }

  function switchTab(tabName) {
    for (const btn of tabButtons) {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    }
    for (const [key, panel] of Object.entries(panels)) {
      panel.classList.toggle('is-active', key === tabName);
    }
    if (tabName === 'palettes') {
      renderPalettes();
    }
  }

  async function checkHostPermissions() {
    if (!browser.permissions || !browser.permissions.contains) return;
    try {
      const granted = await browser.permissions.contains({ origins: ['<all_urls>'] });
      permBannerEl.classList.toggle('is-hidden', granted);
    } catch (_err) {
      permBannerEl.classList.add('is-hidden');
    }
  }

  const MOZILLA_RESTRICTED_HOSTS = new Set([
    'addons.mozilla.org',
    'accounts.firefox.com',
    'accounts-static.cdn.mozilla.net',
    'content.cdn.mozilla.net',
    'discovery.addons.mozilla.org',
    'install.mozilla.org',
    'oauth.accounts.firefox.com',
    'profile.accounts.firefox.com',
    'support.mozilla.org',
    'sync.services.mozilla.com'
  ]);

  async function detectActiveHost() {
    if (!browser.tabs || !browser.tabs.query) return;
    try {
      const tabs = await browser.tabs.query({ active: true, currentWindow: true });
      const urlStr = tabs && tabs[0] && tabs[0].url;
      if (!urlStr) return;
      const parsed = new URL(urlStr);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        const host = (parsed.hostname || '').toLowerCase();
        if (host && !MOZILLA_RESTRICTED_HOSTS.has(host)) {
          activeHost = host;
        }
      } else if (parsed.protocol === 'file:') {
        activeHost = 'local-file';
      }
    } catch (_err) {
      activeHost = '';
    }
  }

  async function init() {
    state = await Storage.getAll();
    await Promise.all([detectActiveHost(), checkHostPermissions()]);

    const initialHex = state.recentColors[0] || '#3b82f6';
    pickerUI = new ColorPickerUI({
      container: pickerMount,
      initialColor: initialHex,
      storageState: state,
      mode: 'popup',
      onLiveChange: () => {
        if (panels.palettes.classList.contains('is-active')) {
          renderPalettes();
        }
      },
      onReadClipboard: readPopupClipboard,
      onWriteClipboard: writePopupClipboard,
      onEyedropper: async () => {
        try {
          await browser.runtime.sendMessage({ type: 'START_POPUP_EYEDROPPER' });
          window.close();
        } catch (_err) {
          // Ignore if active tab is restricted
        }
      }
    });

    renderAll();

    // Header & Site Events
    globalEnabledEl.addEventListener('change', async () => {
      state = await Storage.updateSettings({ enabled: globalEnabledEl.checked });
      renderAll();
    });

    siteToggleBtn.addEventListener('click', async () => {
      if (!activeHost) return;
      state = await Storage.toggleHostDisabled(activeHost);
      renderAll();
    });

    grantPermBtn.addEventListener('click', async () => {
      try {
        const granted = await browser.permissions.request({ origins: ['<all_urls>'] });
        permBannerEl.classList.toggle('is-hidden', granted);
      } catch (_err) {
        // User declined
      }
    });

    // Tabs
    for (const btn of tabButtons) {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    }

    // Create palette
    createPaletteForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = newPaletteNameInput.value.trim();
      if (!name) return;
      state = await Storage.createPalette(name);
      newPaletteNameInput.value = '';
      renderAll();
    });

    // Settings
    settingThemeEl.addEventListener('change', async () => {
      state = await Storage.updateSettings({ theme: settingThemeEl.value });
      renderAll();
    });
    settingFormatEl.addEventListener('change', async () => {
      state = await Storage.updateSettings({ defaultFormat: settingFormatEl.value });
      renderAll();
    });
    settingUppercaseEl.addEventListener('change', async () => {
      state = await Storage.updateSettings({ uppercaseHex: settingUppercaseEl.checked });
      renderAll();
    });
    settingLiveUpdateEl.addEventListener('change', async () => {
      state = await Storage.updateSettings({ liveUpdate: settingLiveUpdateEl.checked });
      renderAll();
    });
    settingBypassEl.addEventListener('change', async () => {
      state = await Storage.updateSettings({ bypassModifier: settingBypassEl.value });
      renderAll();
    });

    Storage.subscribe((nextState) => {
      state = nextState;
      renderAll();
    });
  }

  init().catch(() => {});
})();
