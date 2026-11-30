(function (root) {
  'use strict';

  const FFColor = (root.FFColor = root.FFColor || {});

  const EYEDROPPER_STYLES = `
:host {
  all: initial;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

.ffc-ed-backdrop {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  cursor: crosshair;
  background: rgba(0, 0, 0, 0.001);
  user-select: none;
  touch-action: none;
}

.ffc-ed-loupe {
  position: fixed;
  left: 0;
  top: 0;
  width: 132px;
  background: #1c1b22;
  color: #f9fafb;
  border: 1px solid rgba(255, 255, 255, 0.25);
  border-radius: 10px;
  padding: 6px;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
  pointer-events: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ffc-ed-canvas-wrap {
  position: relative;
  width: 118px;
  height: 118px;
  border-radius: 50%;
  overflow: hidden;
  border: 2px solid #ffffff;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.5);
  margin: 0 auto;
}

.ffc-ed-canvas {
  display: block;
  width: 118px;
  height: 118px;
  image-rendering: pixelated;
}

.ffc-ed-reticle {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 12px;
  height: 12px;
  transform: translate(-50%, -50%);
  border: 1.5px solid #ffffff;
  box-shadow: 0 0 0 1px #000000;
  pointer-events: none;
}

.ffc-ed-info {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 700;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.ffc-ed-chip {
  width: 14px;
  height: 14px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.45);
  flex-shrink: 0;
}

.ffc-ed-hint {
  font-size: 10px;
  color: #a1a1aa;
  text-align: center;
}
`;

  const TOAST_STYLES = `
:host {
  all: initial;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

.ffc-toast {
  position: fixed;
  top: 16px;
  right: 16px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 8px;
  background: #1c1b22;
  color: #f9fafb;
  border: 1px solid rgba(255, 255, 255, 0.2);
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.35);
  font-size: 12.5px;
  font-weight: 600;
}

.ffc-toast-chip {
  width: 16px;
  height: 16px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.4);
  flex-shrink: 0;
}
`;

  function waitFrames(count) {
    return new Promise((resolve) => {
      let left = count;
      function step() {
        left -= 1;
        if (left <= 0) resolve();
        else requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
  }

  function loadImage(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to decode tab capture image'));
      img.src = dataUrl;
    });
  }

  let activePickPromise = null;

  async function pickColor() {
    if (activePickPromise) return activePickPromise;

    activePickPromise = (async () => {
      await waitFrames(2);
      const res = await browser.runtime.sendMessage({ type: 'CAPTURE_VISIBLE_TAB' });
      if (!res || !res.ok || !res.dataUrl) {
        return {
          hex: null,
          cancelled: true,
          error: (res && res.error) || 'Tab capture failed'
        };
      }

      const img = await loadImage(res.dataUrl);
      const offscreen = document.createElement('canvas');
      offscreen.width = img.width;
      offscreen.height = img.height;
      const offCtx = offscreen.getContext('2d', { willReadFrequently: true });
      offCtx.drawImage(img, 0, 0);

      const scaleX = img.width / Math.max(1, window.innerWidth);
      const scaleY = img.height / Math.max(1, window.innerHeight);

      return new Promise((resolve) => {
        const host = document.createElement('ffcolor-eyedropper-host');
        try {
          host.setAttribute('popover', 'manual');
        } catch (_err) {
          // Fallback to fixed z-index
        }
        host.style.cssText =
          'position: fixed; inset: 0; width: 100vw; height: 100vh; margin: 0; padding: 0; border: none; background: transparent; max-width: none; max-height: none; z-index: 2147483647; overflow: visible;';

        const shadow = host.attachShadow({ mode: 'open' });
        const styleEl = document.createElement('style');
        styleEl.textContent = EYEDROPPER_STYLES;

        const backdrop = document.createElement('div');
        backdrop.className = 'ffc-ed-backdrop';
        backdrop.setAttribute('data-ffc', 'eyedropper-backdrop');

        const loupe = document.createElement('div');
        loupe.className = 'ffc-ed-loupe';

        const canvasWrap = document.createElement('div');
        canvasWrap.className = 'ffc-ed-canvas-wrap';

        const loupeCanvas = document.createElement('canvas');
        loupeCanvas.className = 'ffc-ed-canvas';
        loupeCanvas.width = 110;
        loupeCanvas.height = 110;
        const loupeCtx = loupeCanvas.getContext('2d');
        loupeCtx.imageSmoothingEnabled = false;

        const reticle = document.createElement('div');
        reticle.className = 'ffc-ed-reticle';
        canvasWrap.appendChild(loupeCanvas);
        canvasWrap.appendChild(reticle);

        const chip = document.createElement('div');
        chip.className = 'ffc-ed-chip';
        const hexText = document.createElement('span');
        hexText.textContent = '#000000';
        const info = document.createElement('div');
        info.className = 'ffc-ed-info';
        info.appendChild(chip);
        info.appendChild(hexText);

        const hint = document.createElement('div');
        hint.className = 'ffc-ed-hint';
        hint.textContent = 'Click to pick · Esc to cancel';

        loupe.appendChild(canvasWrap);
        loupe.appendChild(info);
        loupe.appendChild(hint);
        backdrop.appendChild(loupe);
        shadow.appendChild(styleEl);
        shadow.appendChild(backdrop);

        let currentHex = '#000000';
        let cleanedUp = false;

        function sampleAt(clientX, clientY) {
          const px = Math.max(
            0,
            Math.min(img.width - 1, Math.floor(clientX * scaleX))
          );
          const py = Math.max(
            0,
            Math.min(img.height - 1, Math.floor(clientY * scaleY))
          );

          const pixelData = offCtx.getImageData(px, py, 1, 1).data;
          currentHex = FFColor.ColorMath.rgbToHex(
            pixelData[0],
            pixelData[1],
            pixelData[2]
          );
          chip.style.backgroundColor = currentHex;
          hexText.textContent = currentHex;

          // Draw 11x11 pixel grid around (px, py) zoomed 10x into 110x110 canvas
          loupeCtx.fillStyle = '#111827';
          loupeCtx.fillRect(0, 0, 110, 110);
          const srcX = px - 5;
          const srcY = py - 5;
          const sx = Math.max(0, srcX);
          const sy = Math.max(0, srcY);
          const ex = Math.min(img.width, srcX + 11);
          const ey = Math.min(img.height, srcY + 11);
          const sw = ex - sx;
          const sh = ey - sy;
          if (sw > 0 && sh > 0) {
            loupeCtx.drawImage(
              offscreen,
              sx,
              sy,
              sw,
              sh,
              (sx - srcX) * 10,
              (sy - srcY) * 10,
              sw * 10,
              sh * 10
            );
          }

          const loupeW = 136;
          const loupeH = 172;
          let lx = clientX + 18;
          let ly = clientY + 18;
          if (lx + loupeW > window.innerWidth - 8) {
            lx = Math.max(8, clientX - loupeW - 14);
          }
          if (ly + loupeH > window.innerHeight - 8) {
            ly = Math.max(8, clientY - loupeH - 14);
          }
          loupe.style.transform = `translate3d(${Math.round(lx)}px, ${Math.round(ly)}px, 0)`;
        }

        function cleanup(result) {
          if (cleanedUp) return;
          cleanedUp = true;
          window.removeEventListener('keydown', onKeyDown, true);
          window.removeEventListener('blur', onBlur);
          try {
            if (typeof host.hidePopover === 'function') host.hidePopover();
          } catch (_err) {
            // Ignore
          }
          if (host.parentNode) host.parentNode.removeChild(host);
          resolve(result);
        }

        function onKeyDown(e) {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            cleanup({ hex: null, cancelled: true });
          }
        }

        function onBlur() {
          cleanup({ hex: null, cancelled: true });
        }

        backdrop.addEventListener('pointermove', (e) => {
          sampleAt(e.clientX, e.clientY);
        });

        backdrop.addEventListener('mousemove', (e) => {
          sampleAt(e.clientX, e.clientY);
        });

        backdrop.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
        });

        backdrop.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          if (e.button !== 0) {
            cleanup({ hex: null, cancelled: true });
            return;
          }
          sampleAt(e.clientX, e.clientY);
          cleanup({ hex: currentHex, cancelled: false });
        });

        backdrop.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          e.stopPropagation();
          cleanup({ hex: null, cancelled: true });
        });

        window.addEventListener('keydown', onKeyDown, true);
        window.addEventListener('blur', onBlur);

        let mountParent = document.documentElement || document.body;
        try {
          const modals = document.querySelectorAll('dialog:modal');
          if (modals.length > 0) {
            mountParent = modals[modals.length - 1];
          }
        } catch (_err) {
          // Ignore if :modal selector is unsupported
        }
        mountParent.appendChild(host);
        try {
          if (typeof host.showPopover === 'function') host.showPopover();
        } catch (_err) {
          // Fixed z-index fallback already applied
        }

        sampleAt(Math.floor(window.innerWidth / 2), Math.floor(window.innerHeight / 2));
      });
    })().finally(() => {
      activePickPromise = null;
    });

    return activePickPromise;
  }

  function showToast(hex, text) {
    const existing = document.querySelector('ffcolor-toast-host');
    if (existing) existing.remove();

    const host = document.createElement('ffcolor-toast-host');
    try {
      host.setAttribute('popover', 'manual');
    } catch (_err) {
      // Fallback
    }
    host.style.cssText =
      'position: fixed; top: 0; right: 0; margin: 0; padding: 0; border: none; background: transparent; pointer-events: none; z-index: 2147483647;';

    const shadow = host.attachShadow({ mode: 'open' });
    const styleEl = document.createElement('style');
    styleEl.textContent = TOAST_STYLES;

    const toast = document.createElement('div');
    toast.className = 'ffc-toast';
    const chip = document.createElement('span');
    chip.className = 'ffc-toast-chip';
    chip.style.backgroundColor = hex;
    const msg = document.createElement('span');
    msg.textContent = text;
    toast.appendChild(chip);
    toast.appendChild(msg);

    shadow.appendChild(styleEl);
    shadow.appendChild(toast);

    (document.documentElement || document.body).appendChild(host);
    try {
      if (typeof host.showPopover === 'function') host.showPopover();
    } catch (_err) {
      // Ignore
    }

    setTimeout(() => {
      try {
        if (typeof host.hidePopover === 'function') host.hidePopover();
      } catch (_err) {
        // Ignore
      }
      if (host.parentNode) host.parentNode.removeChild(host);
    }, 2600);
  }

  FFColor.Eyedropper = Object.freeze({
    pickColor,
    showToast
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
