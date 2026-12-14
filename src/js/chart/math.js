  // Core constants, HiDPI snapping, formatting, and color utilities
  K.DIRTY_BASE = 1;
  K.DIRTY_OVERLAY = 2;
  K.DIRTY_ALL = 3;
  K.Z_ORDER = ['background', 'grid', 'belowSeries', 'series', 'aboveSeries', 'annotations', 'overlay'];

  var raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame.bind(global) : function (fn) { return setTimeout(fn, 16); };
  var caf = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame.bind(global) : clearTimeout;
  K.raf = raf;
  K.caf = caf;

  function clamp(v, min, max) {
    if (v < min) return min;
    if (v > max) return max;
    return v;
  }
  K.clamp = clamp;

  function snapLine(coord, dpr) {
    dpr = dpr || 1;
    return (Math.floor(coord * dpr) + 0.5) / dpr;
  }
  K.snapLine = snapLine;

  function snapBox(start, end, dpr) {
    dpr = dpr || 1;
    var s = Math.round(start * dpr);
    var e = Math.round(end * dpr);
    if (s > e) { var t = s; s = e; e = t; }
    return { pos: s / dpr, len: Math.max(1 / dpr, (e - s) / dpr) };
  }
  K.snapBox = snapBox;

  function niceTicks(min, max, targetCount) {
    targetCount = Math.max(2, targetCount || 5);
    if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 25, 50, 75, 100];
    if (min > max) { var tmp = min; min = max; max = tmp; }
    if (min === max) {
      var pad = Math.abs(min) * 0.1 || 1;
      min -= pad;
      max += pad;
    }
    var range = max - min;
    var roughStep = range / (targetCount - 1);
    var pow10 = Math.pow(10, Math.floor(Math.log10(roughStep)));
    var frac = roughStep / pow10;
    var niceFrac;
    if (frac <= 1.2) niceFrac = 1;
    else if (frac <= 2.2) niceFrac = 2;
    else if (frac <= 3.5) niceFrac = 2.5;
    else if (frac <= 6) niceFrac = 5;
    else niceFrac = 10;
    var step = niceFrac * pow10;
    var start = Math.floor(min / step) * step;
    var end = Math.ceil(max / step) * step;
    var ticks = [];
    var guard = 0;
    for (var v = start; v <= end + step * 0.5 && guard < 100; v += step, guard++) {
      var rounded = Math.abs(v) < step * 1e-9 ? 0 : Number(v.toPrecision(12));
      ticks.push(rounded);
    }
    return ticks;
  }
  K.niceTicks = niceTicks;

  function inferPrecision(step) {
    if (!Number.isFinite(step) || step <= 0) return 2;
    if (step >= 1) return 0;
    return clamp(Math.ceil(-Math.log10(step)) + 1, 0, 8);
  }
  K.inferPrecision = inferPrecision;

  function formatValue(val, opts) {
    if (val == null || !Number.isFinite(val)) return '';
    opts = opts || {};
    if (typeof opts.formatter === 'function') return String(opts.formatter(val));
    if (opts.mode === 'percentage') {
      var p = opts.precision != null ? opts.precision : 2;
      return (val > 0 ? '+' : '') + val.toFixed(p) + '%';
    }
    var numStr;
    if (opts.compact && Math.abs(val) >= 1000) {
      var abs = Math.abs(val);
      if (abs >= 1e9) numStr = (val / 1e9).toFixed(2) + 'B';
      else if (abs >= 1e6) numStr = (val / 1e6).toFixed(2) + 'M';
      else numStr = (val / 1e3).toFixed(1) + 'K';
    } else {
      var prec = opts.precision != null ? opts.precision : (Math.abs(val) >= 100 ? 0 : Math.abs(val) >= 1 ? 2 : 4);
      numStr = Number(val).toFixed(prec);
      if (opts.precision == null && numStr.indexOf('.') !== -1) {
        numStr = numStr.replace(/\.?0+$/, '');
      }
    }
    var prefix = opts.prefix || '';
    var suffix = opts.suffix || (opts.unit ? ' ' + opts.unit : '');
    return prefix + numStr + suffix;
  }
  K.formatValue = formatValue;

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function normalizeTimeMs(v) {
    if (v instanceof Date) return v.getTime();
    if (typeof v === 'number') return v > 1e11 ? v : (v > 1e8 ? v * 1000 : NaN);
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) {
      var parsed = Date.parse(v);
      return Number.isNaN(parsed) ? NaN : parsed;
    }
    return NaN;
  }
  K.normalizeTimeMs = normalizeTimeMs;

  function formatDomain(value, xAxisType, spanMs, detailed) {
    if (value == null) return '';
    if (xAxisType === 'time' || (typeof value === 'number' && value > 1e11)) {
      var ms = normalizeTimeMs(value);
      if (!Number.isNaN(ms)) {
        var d = new Date(ms);
        if (detailed) {
          return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
        }
        if (spanMs != null && spanMs > 86400000 * 60) {
          return MONTHS[d.getMonth()] + ' ' + String(d.getFullYear()).slice(-2);
        }
        if (spanMs != null && spanMs > 86400000 * 2) {
          return pad2(d.getDate()) + ' ' + MONTHS[d.getMonth()];
        }
        return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + (spanMs != null && spanMs < 600000 ? ':' + pad2(d.getSeconds()) : '');
      }
    }
    if (xAxisType === 'numeric' && typeof value === 'number') {
      return formatValue(value, { precision: Math.abs(value) >= 100 ? 0 : 2 });
    }
    return String(value);
  }
  K.formatDomain = formatDomain;

  function parseColor(color) {
    if (!color || typeof color !== 'string') return null;
    var c = color.trim();
    if (c[0] === '#') {
      var hex = c.slice(1);
      if (hex.length === 3 || hex.length === 4) {
        hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2] + (hex[3] ? hex[3] + hex[3] : '');
      }
      if (hex.length === 6 || hex.length === 8) {
        return {
          r: parseInt(hex.slice(0, 2), 16),
          g: parseInt(hex.slice(2, 4), 16),
          b: parseInt(hex.slice(4, 6), 16),
          a: hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1
        };
      }
    }
    var m = c.match(/^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/i);
    if (m) {
      return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] != null ? Number(m[4]) : 1 };
    }
    return null;
  }
  K.parseColor = parseColor;

  function withAlpha(color, alpha) {
    var parsed = parseColor(color);
    if (!parsed) return color || 'rgba(56, 189, 248, ' + alpha + ')';
    return 'rgba(' + Math.round(parsed.r) + ',' + Math.round(parsed.g) + ',' + Math.round(parsed.b) + ',' + clamp(alpha, 0, 1) + ')';
  }
  K.withAlpha = withAlpha;

  function resolveCssColor(root, color, fallback) {
    if (!color || typeof color !== 'string') return fallback || '#38bdf8';
    var trimmed = color.trim();
    if (trimmed.indexOf('var(') === 0 && root && typeof getComputedStyle === 'function') {
      var match = trimmed.match(/^var\(\s*(--[^,\s)]+)/);
      if (match) {
        var val = getComputedStyle(root).getPropertyValue(match[1]).trim();
        if (val) return val;
      }
    }
    return trimmed;
  }
  K.resolveCssColor = resolveCssColor;
