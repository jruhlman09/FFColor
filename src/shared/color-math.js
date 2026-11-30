(function (root) {
  'use strict';

  const FFColor = (root.FFColor = root.FFColor || {});

  /** All 148 standard CSS Color Level 4 named colors mapped to lowercase 6-digit hex. */
  const CSS_NAMED_COLORS = Object.freeze({
    aliceblue: '#f0f8ff',
    antiquewhite: '#faebd7',
    aqua: '#00ffff',
    aquamarine: '#7fffd4',
    azure: '#f0ffff',
    beige: '#f5f5dc',
    bisque: '#ffe4c4',
    black: '#000000',
    blanchedalmond: '#ffebcd',
    blue: '#0000ff',
    blueviolet: '#8a2be2',
    brown: '#a52a2a',
    burlywood: '#deb887',
    cadetblue: '#5f9ea0',
    chartreuse: '#7fff00',
    chocolate: '#d2691e',
    coral: '#ff7f50',
    cornflowerblue: '#6495ed',
    cornsilk: '#fff8dc',
    crimson: '#dc143c',
    cyan: '#00ffff',
    darkblue: '#00008b',
    darkcyan: '#008b8b',
    darkgoldenrod: '#b8860b',
    darkgray: '#a9a9a9',
    darkgreen: '#006400',
    darkgrey: '#a9a9a9',
    darkkhaki: '#bdb76b',
    darkmagenta: '#8b008b',
    darkolivegreen: '#556b2f',
    darkorange: '#ff8c00',
    darkorchid: '#9932cc',
    darkred: '#8b0000',
    darksalmon: '#e9967a',
    darkseagreen: '#8fbc8f',
    darkslateblue: '#483d8b',
    darkslategray: '#2f4f4f',
    darkslategrey: '#2f4f4f',
    darkturquoise: '#00ced1',
    darkviolet: '#9400d3',
    deeppink: '#ff1493',
    deepskyblue: '#00bfff',
    dimgray: '#696969',
    dimgrey: '#696969',
    dodgerblue: '#1e90ff',
    firebrick: '#b22222',
    floralwhite: '#fffaf0',
    forestgreen: '#228b22',
    fuchsia: '#ff00ff',
    gainsboro: '#dcdcdc',
    ghostwhite: '#f8f8ff',
    gold: '#ffd700',
    goldenrod: '#daa520',
    gray: '#808080',
    green: '#008000',
    greenyellow: '#adff2f',
    grey: '#808080',
    honeydew: '#f0fff0',
    hotpink: '#ff69b4',
    indianred: '#cd5c5c',
    indigo: '#4b0082',
    ivory: '#fffff0',
    khaki: '#f0e68c',
    lavender: '#e6e6fa',
    lavenderblush: '#fff0f5',
    lawngreen: '#7cfc00',
    lemonchiffon: '#fffacd',
    lightblue: '#add8e6',
    lightcoral: '#f08080',
    lightcyan: '#e0ffff',
    lightgoldenrodyellow: '#fafad2',
    lightgray: '#d3d3d3',
    lightgreen: '#90ee90',
    lightgrey: '#d3d3d3',
    lightpink: '#ffb6c1',
    lightsalmon: '#ffa07a',
    lightseagreen: '#20b2aa',
    lightskyblue: '#87cefa',
    lightslategray: '#778899',
    lightslategrey: '#778899',
    lightsteelblue: '#b0c4de',
    lightyellow: '#ffffe0',
    lime: '#00ff00',
    limegreen: '#32cd32',
    linen: '#faf0e6',
    magenta: '#ff00ff',
    maroon: '#800000',
    mediumaquamarine: '#66cdaa',
    mediumblue: '#0000cd',
    mediumorchid: '#ba55d3',
    mediumpurple: '#9370db',
    mediumseagreen: '#3cb371',
    mediumslateblue: '#7b68ee',
    mediumspringgreen: '#00fa9a',
    mediumturquoise: '#48d1cc',
    mediumvioletred: '#c71585',
    midnightblue: '#191970',
    mintcream: '#f5fffa',
    mistyrose: '#ffe4e1',
    moccasin: '#ffe4b5',
    navajowhite: '#ffdead',
    navy: '#000080',
    oldlace: '#fdf5e6',
    olive: '#808000',
    olivedrab: '#6b8e23',
    orange: '#ffa500',
    orangered: '#ff4500',
    orchid: '#da70d6',
    palegoldenrod: '#eee8aa',
    palegreen: '#98fb98',
    paleturquoise: '#afeeee',
    palevioletred: '#db7093',
    papayawhip: '#ffefd5',
    peachpuff: '#ffdab9',
    peru: '#cd853f',
    pink: '#ffc0cb',
    plum: '#dda0dd',
    powderblue: '#b0e0e6',
    purple: '#800080',
    rebeccapurple: '#663399',
    red: '#ff0000',
    rosybrown: '#bc8f8f',
    royalblue: '#4169e1',
    saddlebrown: '#8b4513',
    salmon: '#fa8072',
    sandybrown: '#f4a460',
    seagreen: '#2e8b57',
    seashell: '#fff5ee',
    sienna: '#a0522d',
    silver: '#c0c0c0',
    skyblue: '#87ceeb',
    slateblue: '#6a5acd',
    slategray: '#708090',
    slategrey: '#708090',
    snow: '#fffafa',
    springgreen: '#00ff7f',
    steelblue: '#4682b4',
    tan: '#d2b48c',
    teal: '#008080',
    thistle: '#d8bfd8',
    tomato: '#ff6347',
    turquoise: '#40e0d0',
    violet: '#ee82ee',
    wheat: '#f5deb3',
    white: '#ffffff',
    whitesmoke: '#f5f5f5',
    yellow: '#ffff00',
    yellowgreen: '#9acd32'
  });

  function clamp(value, min, max) {
    if (!Number.isFinite(value)) return min;
    return Math.min(max, Math.max(min, value));
  }

  function normalizeHue(deg) {
    if (!Number.isFinite(deg)) return 0;
    const mod = deg % 360;
    return mod < 0 ? mod + 360 : mod;
  }

  function hexToRgb(hex) {
    if (typeof hex !== 'string') return null;
    const clean = hex.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(clean)) {
      return {
        r: parseInt(clean[0] + clean[0], 16),
        g: parseInt(clean[1] + clean[1], 16),
        b: parseInt(clean[2] + clean[2], 16)
      };
    }
    if (/^[0-9a-fA-F]{6}$/.test(clean)) {
      return {
        r: parseInt(clean.slice(0, 2), 16),
        g: parseInt(clean.slice(2, 4), 16),
        b: parseInt(clean.slice(4, 6), 16)
      };
    }
    return null;
  }

  function rgbToHex(r, g, b) {
    const toByte = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
    return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
  }

  function rgbToHsv(r, g, b) {
    const rn = clamp(r, 0, 255) / 255;
    const gn = clamp(g, 0, 255) / 255;
    const bn = clamp(b, 0, 255) / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const delta = max - min;

    let h = 0;
    if (delta !== 0) {
      if (max === rn) {
        h = 60 * (((gn - bn) / delta) % 6);
      } else if (max === gn) {
        h = 60 * ((bn - rn) / delta + 2);
      } else {
        h = 60 * ((rn - gn) / delta + 4);
      }
    }
    if (h < 0) h += 360;

    const s = max === 0 ? 0 : (delta / max) * 100;
    const v = max * 100;
    return {
      h: Math.round(h) % 360,
      s: Math.round(s),
      v: Math.round(v)
    };
  }

  function hsvToRgb(h, s, v) {
    const hn = normalizeHue(h);
    const sn = clamp(s, 0, 100) / 100;
    const vn = clamp(v, 0, 100) / 100;

    const c = vn * sn;
    const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
    const m = vn - c;

    let rp = 0;
    let gp = 0;
    let bp = 0;
    if (hn < 60) {
      rp = c; gp = x;
    } else if (hn < 120) {
      rp = x; gp = c;
    } else if (hn < 180) {
      gp = c; bp = x;
    } else if (hn < 240) {
      gp = x; bp = c;
    } else if (hn < 300) {
      rp = x; bp = c;
    } else {
      rp = c; bp = x;
    }

    return {
      r: clamp(Math.round((rp + m) * 255), 0, 255),
      g: clamp(Math.round((gp + m) * 255), 0, 255),
      b: clamp(Math.round((bp + m) * 255), 0, 255)
    };
  }

  function rgbToHsl(r, g, b) {
    const rn = clamp(r, 0, 255) / 255;
    const gn = clamp(g, 0, 255) / 255;
    const bn = clamp(b, 0, 255) / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const delta = max - min;

    let h = 0;
    if (delta !== 0) {
      if (max === rn) {
        h = 60 * (((gn - bn) / delta) % 6);
      } else if (max === gn) {
        h = 60 * ((bn - rn) / delta + 2);
      } else {
        h = 60 * ((rn - gn) / delta + 4);
      }
    }
    if (h < 0) h += 360;

    const l = (max + min) / 2;
    const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
    return {
      h: Math.round(h) % 360,
      s: Math.round(s * 100),
      l: Math.round(l * 100)
    };
  }

  function hslToRgb(h, s, l) {
    const hn = normalizeHue(h);
    const sn = clamp(s, 0, 100) / 100;
    const ln = clamp(l, 0, 100) / 100;

    const c = (1 - Math.abs(2 * ln - 1)) * sn;
    const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
    const m = ln - c / 2;

    let rp = 0;
    let gp = 0;
    let bp = 0;
    if (hn < 60) {
      rp = c; gp = x;
    } else if (hn < 120) {
      rp = x; gp = c;
    } else if (hn < 180) {
      gp = c; bp = x;
    } else if (hn < 240) {
      gp = x; bp = c;
    } else if (hn < 300) {
      rp = x; bp = c;
    } else {
      rp = c; bp = x;
    }

    return {
      r: clamp(Math.round((rp + m) * 255), 0, 255),
      g: clamp(Math.round((gp + m) * 255), 0, 255),
      b: clamp(Math.round((bp + m) * 255), 0, 255)
    };
  }

  function hsvToHsl(h, s, v) {
    const sn = clamp(s, 0, 100) / 100;
    const vn = clamp(v, 0, 100) / 100;
    const ln = vn * (1 - sn / 2);
    const sl = ln === 0 || ln === 1 ? 0 : (vn - ln) / Math.min(ln, 1 - ln);
    return {
      h: normalizeHue(h),
      s: sl * 100,
      l: ln * 100
    };
  }

  function hslToHsv(h, s, l) {
    const sn = clamp(s, 0, 100) / 100;
    const ln = clamp(l, 0, 100) / 100;
    const vn = ln + sn * Math.min(ln, 1 - ln);
    const sv = vn === 0 ? 0 : 2 * (1 - ln / vn);
    return {
      h: normalizeHue(h),
      s: sv * 100,
      v: vn * 100
    };
  }

  function parseNumberToken(token) {
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(token)) return null;
    const num = Number(token);
    return Number.isFinite(num) ? num : null;
  }

  function parseAlphaToken(token) {
    if (token.endsWith('%')) {
      const pct = parseNumberToken(token.slice(0, -1));
      if (pct === null) return null;
      return clamp(pct / 100, 0, 1);
    }
    const num = parseNumberToken(token);
    if (num === null) return null;
    return clamp(num, 0, 1);
  }

  function parseRgbChannel(token, requirePercentMatch) {
    if (token.endsWith('%')) {
      if (requirePercentMatch === false) return null;
      const pct = parseNumberToken(token.slice(0, -1));
      if (pct === null) return null;
      return { value: clamp(Math.round((pct / 100) * 255), 0, 255), isPercent: true };
    }
    if (requirePercentMatch === true) return null;
    const num = parseNumberToken(token);
    if (num === null) return null;
    return { value: clamp(Math.round(num), 0, 255), isPercent: false };
  }

  function parseHueToken(token) {
    const match = token.match(/^([+-]?(?:\d+\.?\d*|\.\d+))(deg|rad|grad|turn)?$/i);
    if (!match) return null;
    const val = Number(match[1]);
    if (!Number.isFinite(val)) return null;
    const unit = (match[2] || 'deg').toLowerCase();
    let deg;
    if (unit === 'deg') deg = val;
    else if (unit === 'rad') deg = (val * 180) / Math.PI;
    else if (unit === 'grad') deg = val * 0.9;
    else if (unit === 'turn') deg = val * 360;
    else return null;
    return normalizeHue(deg);
  }

  function parsePercentToken(token) {
    if (!token.endsWith('%')) return null;
    const pct = parseNumberToken(token.slice(0, -1));
    if (pct === null) return null;
    return clamp(pct, 0, 100);
  }

  function parseFunctionalArgs(body) {
    const trimmed = body.trim();
    if (!trimmed) return null;

    // Comma-separated syntax: fn(a, b, c) or fn(a, b, c, alpha)
    if (trimmed.includes(',')) {
      if (trimmed.includes('/')) return null;
      const parts = trimmed.split(',').map((p) => p.trim());
      if (parts.some((p) => !p) || (parts.length !== 3 && parts.length !== 4)) {
        return null;
      }
      return {
        channels: parts.slice(0, 3),
        alpha: parts.length === 4 ? parts[3] : null
      };
    }

    // Space-separated CSS Color 4 syntax: fn(a b c) or fn(a b c / alpha)
    const slashParts = trimmed.split('/').map((p) => p.trim());
    if (slashParts.length > 2) return null;
    const channels = slashParts[0].split(/\s+/).filter(Boolean);
    if (channels.length !== 3) return null;
    let alpha = null;
    if (slashParts.length === 2) {
      if (!slashParts[1] || /\s/.test(slashParts[1])) return null;
      alpha = slashParts[1];
    }
    return { channels, alpha };
  }

  function parseRgbFunction(body) {
    const parsed = parseFunctionalArgs(body);
    if (!parsed) return null;

    const c0 = parseRgbChannel(parsed.channels[0], null);
    if (!c0) return null;
    const c1 = parseRgbChannel(parsed.channels[1], c0.isPercent);
    const c2 = parseRgbChannel(parsed.channels[2], c0.isPercent);
    if (!c1 || !c2) return null;

    let alphaStripped = false;
    if (parsed.alpha !== null) {
      const alpha = parseAlphaToken(parsed.alpha);
      if (alpha === null) return null;
      alphaStripped = alpha < 1;
    }

    const r = c0.value;
    const g = c1.value;
    const b = c2.value;
    return {
      hex: rgbToHex(r, g, b),
      r,
      g,
      b,
      format: 'rgb',
      alphaStripped
    };
  }

  function parseHslFunction(body) {
    const parsed = parseFunctionalArgs(body);
    if (!parsed) return null;

    const h = parseHueToken(parsed.channels[0]);
    const s = parsePercentToken(parsed.channels[1]);
    const l = parsePercentToken(parsed.channels[2]);
    if (h === null || s === null || l === null) return null;

    let alphaStripped = false;
    if (parsed.alpha !== null) {
      const alpha = parseAlphaToken(parsed.alpha);
      if (alpha === null) return null;
      alphaStripped = alpha < 1;
    }

    const rgb = hslToRgb(h, s, l);
    return {
      hex: rgbToHex(rgb.r, rgb.g, rgb.b),
      r: rgb.r,
      g: rgb.g,
      b: rgb.b,
      format: 'hsl',
      alphaStripped
    };
  }

  /**
   * Parse hex (#rgb, rgb, #rgba, #rrggbb, rrggbb, #rrggbbaa),
   * rgb()/rgba(), hsl()/hsla(), or CSS named color strings.
   */
  function parseColorInput(raw) {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;

    const lower = trimmed.toLowerCase();

    // 1. Named CSS color
    if (Object.prototype.hasOwnProperty.call(CSS_NAMED_COLORS, lower)) {
      const hex = CSS_NAMED_COLORS[lower];
      const rgb = hexToRgb(hex);
      return {
        hex,
        r: rgb.r,
        g: rgb.g,
        b: rgb.b,
        format: 'named',
        alphaStripped: false
      };
    }

    // 2. Hex (3, 4, 6, or 8 hex digits with optional '#')
    const hexMatch = trimmed.match(/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/);
    if (hexMatch) {
      const digits = hexMatch[1].toLowerCase();
      if (digits.length === 3 || digits.length === 4) {
        const expanded = `#${digits[0]}${digits[0]}${digits[1]}${digits[1]}${digits[2]}${digits[2]}`;
        const rgb = hexToRgb(expanded);
        const alphaStripped = digits.length === 4 && parseInt(digits[3] + digits[3], 16) < 255;
        return {
          hex: expanded,
          r: rgb.r,
          g: rgb.g,
          b: rgb.b,
          format: 'hex',
          alphaStripped
        };
      }
      const hex6 = `#${digits.slice(0, 6)}`;
      const rgb = hexToRgb(hex6);
      const alphaStripped = digits.length === 8 && parseInt(digits.slice(6, 8), 16) < 255;
      return {
        hex: hex6,
        r: rgb.r,
        g: rgb.g,
        b: rgb.b,
        format: 'hex',
        alphaStripped
      };
    }

    // 3. rgb() / rgba()
    const rgbFn = trimmed.match(/^rgba?\(\s*([^)]+)\s*\)$/i);
    if (rgbFn) {
      return parseRgbFunction(rgbFn[1]);
    }

    // 4. hsl() / hsla()
    const hslFn = trimmed.match(/^hsla?\(\s*([^)]+)\s*\)$/i);
    if (hslFn) {
      return parseHslFunction(hslFn[1]);
    }

    return null;
  }

  function formatHex(hex, uppercase) {
    const parsed = hexToRgb(hex);
    if (!parsed) return '#000000';
    const normalized = rgbToHex(parsed.r, parsed.g, parsed.b);
    return uppercase ? normalized.toUpperCase() : normalized;
  }

  function formatRgb(r, g, b) {
    return `rgb(${clamp(Math.round(r), 0, 255)}, ${clamp(Math.round(g), 0, 255)}, ${clamp(Math.round(b), 0, 255)})`;
  }

  function formatHsl(h, s, l) {
    return `hsl(${Math.round(normalizeHue(h))}, ${clamp(Math.round(s), 0, 100)}%, ${clamp(Math.round(l), 0, 100)}%)`;
  }

  function getRelativeLuminance(r, g, b) {
    const toLinear = (channel) => {
      const c = clamp(channel, 0, 255) / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  }

  function isLightColor(r, g, b) {
    return getRelativeLuminance(r, g, b) > 0.36;
  }

  FFColor.ColorMath = Object.freeze({
    CSS_NAMED_COLORS,
    clamp,
    normalizeHue,
    hexToRgb,
    rgbToHex,
    rgbToHsv,
    hsvToRgb,
    rgbToHsl,
    hslToRgb,
    hsvToHsl,
    hslToHsv,
    parseColorInput,
    formatHex,
    formatRgb,
    formatHsl,
    getRelativeLuminance,
    isLightColor
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
