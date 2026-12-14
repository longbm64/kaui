/*!
 * KAUI CSS Kit v1.1.28
 * Copyright (c) 2026 KAUI Contributors
 * License: KAUI Personal / Non-Commercial License (contact@filekat.com)
 * Official Website: https://kaui.filekat.com
 * GitHub Project:  https://github.com/longbm64/kaui
 */
(function (global) {
  'use strict';
  var K = {};

  // --- math.js ---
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

  // --- scales.js ---
// DomainScale (Horizontal X-Axis) and ValueScale (Vertical Y-Axis)
  function DomainScale(opts) {
    opts = opts || {};
    this.type = opts.type || 'category'; // 'time' | 'category' | 'numeric'
    this.interactive = opts.interactive !== undefined ? Boolean(opts.interactive) : false;
    this.minSpacing = opts.minSpacing || 2;
    this.maxSpacing = opts.maxSpacing || 80;
    this.barSpacing = K.clamp(opts.barSpacing || 10, this.minSpacing, this.maxSpacing);
    this.rightOffset = opts.rightOffset != null ? opts.rightOffset : 2;
    this.count = 0;
    this.points = [];
    this.autoFit = opts.autoFit !== undefined ? Boolean(opts.autoFit) : !this.interactive;
    this.slotPadding = Boolean(opts.slotPadding);
    this.unit = opts.unit || '';
    this.formatter = opts.formatter || null;
  }

  DomainScale.prototype.setCount = function (n) {
    this.count = Math.max(0, n | 0);
  };

  DomainScale.prototype.setPoints = function (pts) {
    this.points = pts || [];
    this.count = this.points.length;
  };

  DomainScale.prototype.fitContent = function (plotWidth, count) {
    var n = count != null ? count : this.count;
    this.count = n;
    if (!plotWidth || plotWidth <= 0 || n <= 0) return;
    if (n === 1) {
      this.barSpacing = K.clamp(plotWidth * 0.25, this.minSpacing, this.maxSpacing);
      this.rightOffset = 0;
      return;
    }
    var padBars = this.interactive ? 1.5 : 0;
    var spacing = plotWidth / Math.max(1, (n - 1) + padBars * 2);
    if (this.interactive) {
      this.barSpacing = K.clamp(spacing, this.minSpacing, this.maxSpacing);
      this.rightOffset = padBars;
    } else {
      this.barSpacing = Math.max(0.5, plotWidth / Math.max(1, n));
      this.rightOffset = 0.5;
    }
  };

  DomainScale.prototype.indexToX = function (index, plotLeft, plotWidth) {
    var n = this.count;
    if (n <= 0) return plotLeft;
    if (!this.interactive) {
      if (n === 1) return plotLeft + plotWidth / 2;
      if (this.slotPadding) {
        var slot = plotWidth / n;
        return plotLeft + (index + 0.5) * slot;
      }
      var pad = Math.min(24, plotWidth * 0.04);
      var usable = Math.max(1, plotWidth - pad * 2);
      return plotLeft + pad + (index / (n - 1)) * usable;
    }
    var lastIndex = Math.max(0, n - 1);
    return plotLeft + plotWidth - (this.rightOffset + (lastIndex - index)) * this.barSpacing;
  };

  DomainScale.prototype.xToIndex = function (x, plotLeft, plotWidth) {
    var n = this.count;
    if (n <= 0) return 0;
    if (!this.interactive) {
      if (n === 1) return 0;
      if (this.slotPadding) {
        return ((x - plotLeft) / plotWidth) * n - 0.5;
      }
      var pad = Math.min(24, plotWidth * 0.04);
      var usable = Math.max(1, plotWidth - pad * 2);
      return ((x - plotLeft - pad) / usable) * (n - 1);
    }
    var lastIndex = Math.max(0, n - 1);
    var distFromRight = (plotLeft + plotWidth - x) / this.barSpacing - this.rightOffset;
    return lastIndex - distFromRight;
  };

  DomainScale.prototype.visibleRange = function (plotLeft, plotWidth) {
    if (this.count <= 0) return { from: 0, to: -1 };
    if (!this.interactive) return { from: 0, to: this.count - 1 };
    var leftIdx = Math.floor(this.xToIndex(plotLeft, plotLeft, plotWidth)) - 1;
    var rightIdx = Math.ceil(this.xToIndex(plotLeft + plotWidth, plotLeft, plotWidth)) + 1;
    return {
      from: K.clamp(leftIdx, 0, this.count - 1),
      to: K.clamp(rightIdx, 0, this.count - 1)
    };
  };

  DomainScale.prototype.panByPx = function (dx, plotWidth) {
    if (!this.interactive || this.count <= 0) return false;
    var deltaBars = dx / this.barSpacing;
    var visibleBars = plotWidth / this.barSpacing;
    var minOffset = -(this.count - 1) + Math.min(2, this.count * 0.5);
    var maxOffset = Math.max(2, visibleBars - 2);
    var next = K.clamp(this.rightOffset + deltaBars, minOffset, maxOffset);
    var changed = Math.abs(next - this.rightOffset) > 1e-6;
    this.rightOffset = next;
    this.autoFit = false;
    return changed;
  };

  DomainScale.prototype.zoomAtPx = function (factor, anchorX, plotLeft, plotWidth) {
    if (!this.interactive || this.count <= 0) return false;
    var anchorIndex = this.xToIndex(anchorX, plotLeft, plotWidth);
    var newSpacing = K.clamp(this.barSpacing * factor, this.minSpacing, this.maxSpacing);
    if (Math.abs(newSpacing - this.barSpacing) < 1e-6) return false;
    var lastIndex = Math.max(0, this.count - 1);
    var distRightPx = plotLeft + plotWidth - anchorX;
    this.barSpacing = newSpacing;
    this.rightOffset = distRightPx / newSpacing - (lastIndex - anchorIndex);
    var visibleBars = plotWidth / newSpacing;
    var minOffset = -(this.count - 1) + Math.min(2, this.count * 0.5);
    var maxOffset = Math.max(2, visibleBars - 2);
    this.rightOffset = K.clamp(this.rightOffset, minOffset, maxOffset);
    this.autoFit = false;
    return true;
  };

  DomainScale.prototype.scrollToRealTime = function (offsetBars) {
    this.rightOffset = offsetBars != null ? offsetBars : 2;
  };

  K.DomainScale = DomainScale;

  function ValueScale(opts) {
    opts = opts || {};
    this.id = opts.id || 'right';
    this.position = opts.position || 'right'; // 'right' | 'left' | 'overlay'
    this.mode = opts.mode || 'linear'; // 'linear' | 'log' | 'percentage'
    this.autoScale = opts.autoScale !== undefined ? Boolean(opts.autoScale) : true;
    this.includeZero = Boolean(opts.includeZero);
    this.scaleMargins = Object.assign({ top: 0.1, bottom: 0.1 }, opts.scaleMargins || {});
    this.unit = opts.unit || '';
    this.prefix = opts.prefix || '';
    this.suffix = opts.suffix || '';
    this.precision = opts.precision != null ? opts.precision : null;
    this.compact = Boolean(opts.compact);
    this.formatter = opts.formatter || null;
    this.fixedMin = opts.min != null ? opts.min : null;
    this.fixedMax = opts.max != null ? opts.max : null;
    this.min = 0;
    this.max = 100;
    this.baseValue = 1;
  }

  ValueScale.prototype._toTransformed = function (v) {
    if (this.mode === 'log') {
      return Math.log10(Math.max(1e-9, v));
    }
    if (this.mode === 'percentage') {
      var base = Math.abs(this.baseValue) > 1e-9 ? this.baseValue : 1;
      return ((v - this.baseValue) / Math.abs(base)) * 100;
    }
    return v;
  };

  ValueScale.prototype._fromTransformed = function (tv) {
    if (this.mode === 'log') {
      return Math.pow(10, tv);
    }
    if (this.mode === 'percentage') {
      var base = Math.abs(this.baseValue) > 1e-9 ? this.baseValue : 1;
      return this.baseValue + (tv / 100) * Math.abs(base);
    }
    return tv;
  };

  ValueScale.prototype.computeRange = function (rawMin, rawMax, baseVal) {
    if (!this.autoScale) return;
    if (baseVal != null && Number.isFinite(baseVal)) this.baseValue = baseVal;
    var min = this.fixedMin != null ? this.fixedMin : rawMin;
    var max = this.fixedMax != null ? this.fixedMax : rawMax;
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      min = 0;
      max = 100;
    }
    if (this.includeZero) {
      if (min > 0 && this.fixedMin == null) min = 0;
      if (max < 0 && this.fixedMax == null) max = 0;
    }
    var tMin = this._toTransformed(min);
    var tMax = this._toTransformed(max);
    if (tMin > tMax) { var tmp = tMin; tMin = tMax; tMax = tmp; }
    if (Math.abs(tMax - tMin) < 1e-12) {
      var pad = Math.abs(tMin) * 0.05 || 1;
      tMin -= pad;
      tMax += pad;
    }
    var span = tMax - tMin;
    var topMargin = K.clamp(this.scaleMargins.top, 0, 0.9);
    var bottomMargin = K.clamp(this.scaleMargins.bottom, 0, 0.9);
    if (topMargin + bottomMargin > 0.95) {
      bottomMargin = Math.max(0, 0.95 - topMargin);
    }
    var usableFrac = Math.max(0.05, 1 - topMargin - bottomMargin);
    var fullSpan = span / usableFrac;
    this.min = tMin - fullSpan * bottomMargin;
    this.max = tMax + fullSpan * topMargin;
    if (this.includeZero && this.mode === 'linear' && rawMin >= 0 && this.fixedMin == null && bottomMargin < 0.2) {
      // Keep zero anchored on bottom for bar/histogram when non-negative unless bottomMargin pushes it
      if (this.position !== 'overlay' && rawMin >= 0) {
        this.min = 0;
        this.max = tMax + span * (topMargin / Math.max(0.1, 1 - topMargin));
      }
    }
  };

  ValueScale.prototype.valueToY = function (val, paneTop, paneHeight) {
    if (paneHeight <= 0) return paneTop;
    var tv = this._toTransformed(val);
    var span = this.max - this.min || 1;
    var ratio = (tv - this.min) / span;
    return paneTop + paneHeight - ratio * paneHeight;
  };

  ValueScale.prototype.yToValue = function (y, paneTop, paneHeight) {
    if (paneHeight <= 0) return this._fromTransformed(this.min);
    var ratio = (paneTop + paneHeight - y) / paneHeight;
    var tv = this.min + ratio * (this.max - this.min);
    return this._fromTransformed(tv);
  };

  ValueScale.prototype.zoomManual = function (factor) {
    this.autoScale = false;
    var mid = (this.min + this.max) / 2;
    var half = ((this.max - this.min) / 2) * K.clamp(factor, 0.2, 5);
    if (half < 1e-9) half = 1e-9;
    this.min = mid - half;
    this.max = mid + half;
  };

  ValueScale.prototype.panManual = function (dy, paneHeight) {
    if (paneHeight <= 0) return;
    this.autoScale = false;
    var span = this.max - this.min;
    var delta = (dy / paneHeight) * span;
    this.min += delta;
    this.max += delta;
  };

  ValueScale.prototype.resetAutoScale = function () {
    this.autoScale = true;
  };

  ValueScale.prototype.format = function (val, extraPrecision) {
    return K.formatValue(val, {
      mode: this.mode,
      unit: this.unit,
      prefix: this.prefix,
      suffix: this.suffix,
      precision: this.precision != null ? this.precision : extraPrecision,
      compact: this.compact,
      formatter: this.formatter
    });
  };

  ValueScale.prototype.ticks = function (paneTop, paneHeight) {
    var count = Math.max(3, Math.min(8, Math.floor(paneHeight / 44)));
    var rawTicks = K.niceTicks(this.min, this.max, count);
    var step = rawTicks.length > 1 ? Math.abs(rawTicks[1] - rawTicks[0]) : 1;
    var autoPrec = K.inferPrecision(step);
    var out = [];
    for (var i = 0; i < rawTicks.length; i++) {
      var tv = rawTicks[i];
      if (tv < this.min - step * 0.1 || tv > this.max + step * 0.1) continue;
      var y = paneTop + paneHeight - ((tv - this.min) / (this.max - this.min || 1)) * paneHeight;
      if (y < paneTop + 8 || y > paneTop + paneHeight - 8) continue;
      var displayVal = this.mode === 'percentage' ? tv : this._fromTransformed(tv);
      out.push({
        value: displayVal,
        y: y,
        label: this.mode === 'percentage'
          ? K.formatValue(tv, { mode: 'percentage', precision: this.precision != null ? this.precision : 1 })
          : this.format(displayVal, this.mode === 'log' ? null : autoPrec)
      });
    }
    return out;
  };

  K.ValueScale = ValueScale;

  // --- transforms.js ---
// Pure O(n) data transforms & indicators for multi-industry analytics
  function extractNumericSeries(data, field) {
    var out = new Array((data || []).length);
    for (var i = 0; i < out.length; i++) {
      var pt = data[i];
      if (pt == null) { out[i] = null; continue; }
      if (typeof pt === 'number') { out[i] = Number.isFinite(pt) ? pt : null; continue; }
      var v = field && pt[field] != null ? pt[field]
        : (pt.close != null ? pt.close : (pt.y != null ? pt.y : (pt.value != null ? pt.value : pt.v)));
      out[i] = v != null && Number.isFinite(Number(v)) ? Number(v) : null;
    }
    return out;
  }

  function sma(values, period) {
    period = Math.max(1, (period | 0) || 14);
    var src = extractNumericSeries(values);
    var out = new Array(src.length);
    var sum = 0, valid = 0;
    for (var i = 0; i < src.length; i++) {
      var v = src[i];
      if (v != null) { sum += v; valid++; }
      if (i >= period && src[i - period] != null) { sum -= src[i - period]; valid--; }
      out[i] = (i >= period - 1 && valid === period) ? sum / period : null;
    }
    return out;
  }

  function ema(values, period) {
    period = Math.max(1, (period | 0) || 14);
    var src = extractNumericSeries(values);
    var out = new Array(src.length);
    var k = 2 / (period + 1);
    var prev = null, seedSum = 0, seedCount = 0;
    for (var i = 0; i < src.length; i++) {
      var v = src[i];
      if (v == null) { out[i] = null; continue; }
      if (prev == null) {
        seedSum += v;
        seedCount++;
        if (seedCount === period) {
          prev = seedSum / period;
          out[i] = prev;
        } else {
          out[i] = null;
        }
      } else {
        prev = v * k + prev * (1 - k);
        out[i] = prev;
      }
    }
    return out;
  }

  function envelope(values, period, multiplier) {
    period = Math.max(2, (period | 0) || 20);
    multiplier = multiplier != null ? Number(multiplier) : 2;
    var src = extractNumericSeries(values);
    var n = src.length;
    var middle = sma(src, period);
    var upper = new Array(n);
    var lower = new Array(n);
    for (var i = 0; i < n; i++) {
      var m = middle[i];
      if (m == null) { upper[i] = null; lower[i] = null; continue; }
      var sq = 0, ok = true;
      for (var j = i - period + 1; j <= i; j++) {
        if (src[j] == null) { ok = false; break; }
        var d = src[j] - m;
        sq += d * d;
      }
      if (!ok) { upper[i] = null; lower[i] = null; continue; }
      var std = Math.sqrt(sq / period);
      upper[i] = m + multiplier * std;
      lower[i] = m - multiplier * std;
    }
    return { upper: upper, middle: middle, lower: lower };
  }

  function delta(values, period) {
    period = Math.max(1, (period | 0) || 1);
    var src = extractNumericSeries(values);
    var n = src.length;
    var diff = new Array(n);
    var pct = new Array(n);
    for (var i = 0; i < n; i++) {
      var cur = src[i];
      var prev = i >= period ? src[i - period] : null;
      if (cur == null || prev == null) {
        diff[i] = null;
        pct[i] = null;
      } else {
        diff[i] = cur - prev;
        pct[i] = Math.abs(prev) > 1e-12 ? ((cur - prev) / Math.abs(prev)) * 100 : 0;
      }
    }
    return { diff: diff, pct: pct };
  }

  function rsi(values, period) {
    period = Math.max(2, (period | 0) || 14);
    var src = extractNumericSeries(values);
    var n = src.length;
    var out = new Array(n);
    if (n === 0) return out;
    out[0] = null;
    var avgGain = 0, avgLoss = 0, count = 0;
    for (var i = 1; i < n; i++) {
      if (src[i] == null || src[i - 1] == null) { out[i] = null; continue; }
      var ch = src[i] - src[i - 1];
      var gain = ch > 0 ? ch : 0;
      var loss = ch < 0 ? -ch : 0;
      count++;
      if (count < period) {
        avgGain += gain;
        avgLoss += loss;
        out[i] = null;
      } else if (count === period) {
        avgGain = (avgGain + gain) / period;
        avgLoss = (avgLoss + loss) / period;
        out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
      } else {
        avgGain = (avgGain * (period - 1) + gain) / period;
        avgLoss = (avgLoss * (period - 1) + loss) / period;
        out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
      }
    }
    return out;
  }

  function macd(values, fast, slow, signal) {
    fast = Math.max(2, (fast | 0) || 12);
    slow = Math.max(fast + 1, (slow | 0) || 26);
    signal = Math.max(2, (signal | 0) || 9);
    var src = extractNumericSeries(values);
    var n = src.length;
    var emaFast = ema(src, fast);
    var emaSlow = ema(src, slow);
    var macdLine = new Array(n);
    for (var i = 0; i < n; i++) {
      macdLine[i] = (emaFast[i] != null && emaSlow[i] != null) ? emaFast[i] - emaSlow[i] : null;
    }
    // EMA on non-null tail of macdLine
    var firstValid = -1;
    for (var j = 0; j < n; j++) { if (macdLine[j] != null) { firstValid = j; break; } }
    var signalLine = new Array(n);
    var histogram = new Array(n);
    for (var z = 0; z < n; z++) { signalLine[z] = null; histogram[z] = null; }
    if (firstValid !== -1) {
      var tailSig = ema(macdLine.slice(firstValid), signal);
      for (var k = 0; k < tailSig.length; k++) {
        var idx = firstValid + k;
        signalLine[idx] = tailSig[k];
        histogram[idx] = (macdLine[idx] != null && tailSig[k] != null) ? macdLine[idx] - tailSig[k] : null;
      }
    }
    return { macd: macdLine, signal: signalLine, histogram: histogram };
  }

  K.transforms = {
    extractNumericSeries: extractNumericSeries,
    sma: sma,
    ema: ema,
    envelope: envelope,
    bollinger: envelope,
    delta: delta,
    rsi: rsi,
    macd: macd
  };

  // --- renderers.js ---
// Canvas 2D Renderers for multi-industry series, grids, axes, annotations & crosshairs
  var R = {};

  function getPointValue(pt) {
    if (pt == null) return null;
    if (typeof pt === 'number') return Number.isFinite(pt) ? pt : null;
    if (pt.close != null) return Number(pt.close);
    if (pt.y != null) return Number(pt.y);
    if (pt.value != null) return Number(pt.value);
    if (pt.v != null) return Number(pt.v);
    return null;
  }
  R.getPointValue = getPointValue;

  function drawBackground(ctx, width, height, theme, watermark) {
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, width, height);
    if (watermark) {
      ctx.save();
      ctx.fillStyle = K.withAlpha(theme.axis, 0.14);
      ctx.font = '700 ' + Math.max(16, Math.min(42, Math.round(height * 0.14))) + 'px ' + theme.fontSans;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(watermark), width * 0.5, height * 0.5);
      ctx.restore();
    }
  }
  R.drawBackground = drawBackground;

  function drawGrid(ctx, view, yTicks, xTickIndices) {
    var dpr = view.dpr;
    ctx.save();
    ctx.strokeStyle = view.theme.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var i = 0; i < yTicks.length; i++) {
      var y = K.snapLine(yTicks[i].y, dpr);
      ctx.moveTo(view.plotLeft, y);
      ctx.lineTo(view.plotLeft + view.plotWidth, y);
    }
    for (var j = 0; j < xTickIndices.length; j++) {
      var x = K.snapLine(xTickIndices[j].x, dpr);
      if (x < view.plotLeft || x > view.plotLeft + view.plotWidth) continue;
      ctx.moveTo(x, view.plotTop);
      ctx.lineTo(x, view.plotTop + view.plotHeight);
    }
    ctx.stroke();
    ctx.restore();
  }
  R.drawGrid = drawGrid;

  function computeMonotonePath(ctx, pts) {
    if (!pts.length) return;
    ctx.moveTo(pts[0][0], pts[0][1]);
    if (pts.length === 1) return;
    if (pts.length === 2) { ctx.lineTo(pts[1][0], pts[1][1]); return; }
    var n = pts.length;
    var dx = new Array(n - 1), dy = new Array(n - 1), m = new Array(n);
    for (var i = 0; i < n - 1; i++) {
      dx[i] = Math.max(1e-6, pts[i + 1][0] - pts[i][0]);
      dy[i] = pts[i + 1][1] - pts[i][1];
    }
    m[0] = dy[0] / dx[0];
    m[n - 1] = dy[n - 2] / dx[n - 2];
    for (var j = 1; j < n - 1; j++) {
      var s0 = dy[j - 1] / dx[j - 1], s1 = dy[j] / dx[j];
      m[j] = (s0 * s1 <= 0) ? 0 : (s0 + s1) / 2;
    }
    for (var k = 0; k < n - 1; k++) {
      var h = dx[k] / 3;
      ctx.bezierCurveTo(
        pts[k][0] + h, pts[k][1] + m[k] * h,
        pts[k + 1][0] - h, pts[k + 1][1] - m[k + 1] * h,
        pts[k + 1][0], pts[k + 1][1]
      );
    }
  }

  function collectLineRuns(view, series, yScale) {
    var runs = [];
    var cur = [];
    var data = series.data || [];
    var from = Math.max(0, view.visibleFrom - 1);
    var to = Math.min(data.length - 1, view.visibleTo + 1);
    for (var i = from; i <= to; i++) {
      var v = getPointValue(data[i]);
      if (v == null || !Number.isFinite(v)) {
        if (cur.length) { runs.push(cur); cur = []; }
        continue;
      }
      var x = view.xToPx(i);
      var y = yScale.valueToY(v, view.plotTop, view.plotHeight);
      cur.push([x, y, i, v]);
    }
    if (cur.length) runs.push(cur);
    return runs;
  }

  function strokeRuns(ctx, runs, smooth) {
    for (var r = 0; r < runs.length; r++) {
      var pts = runs[r];
      if (!pts.length) continue;
      ctx.beginPath();
      if (smooth) {
        computeMonotonePath(ctx, pts);
      } else {
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      }
      ctx.stroke();
    }
  }

  function drawLineSeries(ctx, view, series, yScale, color, isArea) {
    var runs = collectLineRuns(view, series, yScale);
    if (!runs.length) return;
    ctx.save();
    if (isArea) {
      var bottomY = view.plotTop + view.plotHeight;
      var grad = ctx.createLinearGradient(0, view.plotTop, 0, bottomY);
      grad.addColorStop(0, K.withAlpha(color, series.fillOpacity != null ? series.fillOpacity : 0.28));
      grad.addColorStop(1, K.withAlpha(color, 0.01));
      ctx.fillStyle = grad;
      for (var r = 0; r < runs.length; r++) {
        var pts = runs[r];
        if (pts.length < 2) continue;
        ctx.beginPath();
        if (series.smooth) computeMonotonePath(ctx, pts);
        else {
          ctx.moveTo(pts[0][0], pts[0][1]);
          for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        }
        ctx.lineTo(pts[pts.length - 1][0], bottomY);
        ctx.lineTo(pts[0][0], bottomY);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = series.lineWidth || 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (series.lineStyle === 'dashed') ctx.setLineDash([5, 4]);
    else if (series.lineStyle === 'dotted') ctx.setLineDash([2, 3]);
    strokeRuns(ctx, runs, Boolean(series.smooth));
    ctx.setLineDash([]);

    var visibleCount = view.visibleTo - view.visibleFrom + 1;
    if ((series.showPoints === true) || (series.showPoints !== false && visibleCount > 0 && visibleCount < 36 && !series.isTransform)) {
      ctx.fillStyle = color;
      ctx.strokeStyle = view.theme.bg;
      ctx.lineWidth = 1.5;
      for (var rr = 0; rr < runs.length; rr++) {
        for (var p = 0; p < runs[rr].length; p++) {
          ctx.beginPath();
          ctx.arc(runs[rr][p][0], runs[rr][p][1], 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }
  R.drawLineSeries = drawLineSeries;

  function drawBaselineSeries(ctx, view, series, yScale, theme) {
    var runs = collectLineRuns(view, series, yScale);
    if (!runs.length) return;
    var baseVal = series.baseValue != null ? series.baseValue : 0;
    var baseY = K.clamp(yScale.valueToY(baseVal, view.plotTop, view.plotHeight), view.plotTop, view.plotTop + view.plotHeight);
    var upColor = series.topLineColor || theme.up;
    var downColor = series.bottomLineColor || theme.down;

    // Base dashed line
    ctx.save();
    ctx.strokeStyle = K.withAlpha(theme.axis, 0.45);
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    var snappedBase = K.snapLine(baseY, view.dpr);
    ctx.beginPath();
    ctx.moveTo(view.plotLeft, snappedBase);
    ctx.lineTo(view.plotLeft + view.plotWidth, snappedBase);
    ctx.stroke();
    ctx.restore();

    function drawHalf(clipTop, clipHeight, strokeCol, isTop) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(view.plotLeft, clipTop, view.plotWidth, clipHeight);
      ctx.clip();
      var grad = ctx.createLinearGradient(0, isTop ? view.plotTop : baseY, 0, isTop ? baseY : view.plotTop + view.plotHeight);
      if (isTop) {
        grad.addColorStop(0, K.withAlpha(strokeCol, 0.28));
        grad.addColorStop(1, K.withAlpha(strokeCol, 0.02));
      } else {
        grad.addColorStop(0, K.withAlpha(strokeCol, 0.02));
        grad.addColorStop(1, K.withAlpha(strokeCol, 0.28));
      }
      ctx.fillStyle = grad;
      for (var r = 0; r < runs.length; r++) {
        var pts = runs[r];
        if (pts.length < 2) continue;
        ctx.beginPath();
        if (series.smooth) computeMonotonePath(ctx, pts);
        else {
          ctx.moveTo(pts[0][0], pts[0][1]);
          for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        }
        ctx.lineTo(pts[pts.length - 1][0], baseY);
        ctx.lineTo(pts[0][0], baseY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = series.lineWidth || 2;
      strokeRuns(ctx, runs, Boolean(series.smooth));
      ctx.restore();
    }

    drawHalf(view.plotTop, Math.max(0, baseY - view.plotTop), upColor, true);
    drawHalf(baseY, Math.max(0, view.plotTop + view.plotHeight - baseY), downColor, false);
  }
  R.drawBaselineSeries = drawBaselineSeries;

  function drawRangeSeries(ctx, view, series, yScale, color) {
    var data = series.data || [];
    var from = Math.max(0, view.visibleFrom - 1);
    var to = Math.min(data.length - 1, view.visibleTo + 1);
    var uppers = [], lowers = [];
    for (var i = from; i <= to; i++) {
      var pt = data[i];
      if (!pt || pt.low == null || pt.high == null) {
        if (pt && pt.min != null && pt.max != null) pt = { low: pt.min, high: pt.max };
        else continue;
      }
      var x = view.xToPx(i);
      uppers.push([x, yScale.valueToY(Number(pt.high), view.plotTop, view.plotHeight)]);
      lowers.push([x, yScale.valueToY(Number(pt.low), view.plotTop, view.plotHeight)]);
    }
    if (uppers.length < 2) return;
    ctx.save();
    ctx.fillStyle = K.withAlpha(color, series.fillOpacity != null ? series.fillOpacity : 0.16);
    ctx.beginPath();
    ctx.moveTo(uppers[0][0], uppers[0][1]);
    for (var u = 1; u < uppers.length; u++) ctx.lineTo(uppers[u][0], uppers[u][1]);
    for (var l = lowers.length - 1; l >= 0; l--) ctx.lineTo(lowers[l][0], lowers[l][1]);
    ctx.closePath();
    ctx.fill();

    if (series.showBounds !== false) {
      ctx.strokeStyle = K.withAlpha(color, 0.55);
      ctx.lineWidth = 1;
      if (series.lineStyle === 'dashed') ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(uppers[0][0], uppers[0][1]);
      for (var u2 = 1; u2 < uppers.length; u2++) ctx.lineTo(uppers[u2][0], uppers[u2][1]);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(lowers[0][0], lowers[0][1]);
      for (var l2 = 1; l2 < lowers.length; l2++) ctx.lineTo(lowers[l2][0], lowers[l2][1]);
      ctx.stroke();
    }
    ctx.restore();
  }
  R.drawRangeSeries = drawRangeSeries;

  function drawBarGroup(ctx, view, barSeriesList, yScales, theme, palette) {
    if (!barSeriesList.length) return;
    var n = view.domainCount;
    if (n <= 0) return;
    var dpr = view.dpr;
    var slotW = view.barSpacing > 0 ? view.barSpacing : view.plotWidth / Math.max(1, n);
    var stacked = barSeriesList.some(function (s) { return Boolean(s.stacked); });
    var groupCount = stacked ? 1 : barSeriesList.length;
    var bw = Math.max(2, Math.min(44, (slotW * 0.72) / groupCount));
    var totalGroupW = bw * groupCount;

    var posStack = new Array(n);
    var negStack = new Array(n);
    for (var z = 0; z < n; z++) { posStack[z] = 0; negStack[z] = 0; }

    ctx.save();
    for (var si = 0; si < barSeriesList.length; si++) {
      var s = barSeriesList[si];
      var yScale = yScales[s.yAxis || 'right'] || yScales.right;
      var baseColor = K.resolveCssColor(view.root, s.color, palette[si % palette.length]);
      var alpha = s.opacity != null ? s.opacity : 0.92;
      var data = s.data || [];
      for (var i = view.visibleFrom; i <= view.visibleTo; i++) {
        var raw = data[i];
        var v = getPointValue(raw);
        if (v == null || !Number.isFinite(v)) continue;
        var baseVal = 0;
        if (stacked) {
          if (v >= 0) { baseVal = posStack[i]; posStack[i] += v; }
          else { baseVal = negStack[i]; negStack[i] += v; }
        }
        var topVal = baseVal + v;
        var y0 = yScale.valueToY(baseVal, view.plotTop, view.plotHeight);
        var y1 = yScale.valueToY(topVal, view.plotTop, view.plotHeight);
        var cx = view.xToPx(i);
        var x = stacked ? cx - totalGroupW / 2 : cx - totalGroupW / 2 + si * bw;
        var boxX = K.snapBox(x, x + Math.max(1.5, bw - 1), dpr);
        var boxY = K.snapBox(y0, y1, dpr);
        var col = (raw && raw.color) ? K.resolveCssColor(view.root, raw.color, baseColor) : baseColor;
        ctx.fillStyle = alpha < 1 ? K.withAlpha(col, alpha) : col;
        if (boxX.len >= 5 && boxY.len >= 4 && !stacked) {
          var rad = Math.min(3, boxX.len * 0.3, boxY.len * 0.3);
          ctx.beginPath();
          if (ctx.roundRect) {
            ctx.roundRect(boxX.pos, boxY.pos, boxX.len, boxY.len, v >= 0 ? [rad, rad, 0, 0] : [0, 0, rad, rad]);
          } else {
            ctx.rect(boxX.pos, boxY.pos, boxX.len, boxY.len);
          }
          ctx.fill();
        } else {
          ctx.fillRect(boxX.pos, boxY.pos, boxX.len, boxY.len);
        }

        if ((view.visibleTo - view.visibleFrom + 1) <= 12 && !stacked && s.showLabels !== false && !s.isSecondaryOverlay) {
          ctx.fillStyle = theme.axis;
          ctx.font = '600 11px ' + theme.fontSans;
          ctx.textAlign = 'center';
          ctx.textBaseline = v >= 0 ? 'bottom' : 'top';
          ctx.fillText(yScale.format(v), boxX.pos + boxX.len / 2, v >= 0 ? Math.max(view.plotTop + 12, boxY.pos - 3) : boxY.pos + boxY.len + 3);
        }
      }
    }
    ctx.restore();
  }
  R.drawBarGroup = drawBarGroup;

  function drawHistogramSeries(ctx, view, series, yScale, color, theme) {
    var data = series.data || [];
    var dpr = view.dpr;
    var w = Math.max(1, Math.floor(view.barSpacing * 0.68));
    var zeroY = K.clamp(yScale.valueToY(0, view.plotTop, view.plotHeight), view.plotTop, view.plotTop + view.plotHeight);
    ctx.save();
    for (var i = view.visibleFrom; i <= view.visibleTo; i++) {
      var pt = data[i];
      var v = getPointValue(pt);
      if (v == null || !Number.isFinite(v)) continue;
      var cx = view.xToPx(i);
      var y = yScale.valueToY(v, view.plotTop, view.plotHeight);
      var ptColor = (pt && pt.color) ? pt.color : (v < 0 && series.negativeColor ? series.negativeColor : color);
      ctx.fillStyle = K.withAlpha(ptColor, series.opacity != null ? series.opacity : 0.72);
      var bx = K.snapBox(cx - w / 2, cx + w / 2, dpr);
      var by = K.snapBox(zeroY, y, dpr);
      ctx.fillRect(bx.pos, by.pos, bx.len, by.len);
    }
    ctx.restore();
  }
  R.drawHistogramSeries = drawHistogramSeries;

  function drawCandlestickSeries(ctx, view, series, yScale, theme) {
    var data = series.data || [];
    var dpr = view.dpr;
    var spacing = Math.max(1.5, view.barSpacing);
    var bodyW = spacing < 3 ? 1 : Math.max(2, Math.floor(spacing * 0.68));
    if (bodyW % 2 === 0 && bodyW > 2) bodyW -= 1; // keep wick dead-center
    var isHollow = series.type === 'hollow';
    var isOhlc = series.type === 'ohlc';
    var upColor = series.upColor || theme.up;
    var downColor = series.downColor || theme.down;

    ctx.save();
    for (var i = view.visibleFrom; i <= view.visibleTo; i++) {
      var bar = data[i];
      if (!bar || bar.open == null || bar.close == null || bar.high == null || bar.low == null) continue;
      var isUp = bar.close >= bar.open;
      var col = isUp ? upColor : downColor;
      var cx = view.xToPx(i);
      var snappedX = K.snapLine(cx, dpr);
      var yHigh = yScale.valueToY(bar.high, view.plotTop, view.plotHeight);
      var yLow = yScale.valueToY(bar.low, view.plotTop, view.plotHeight);
      var yOpen = yScale.valueToY(bar.open, view.plotTop, view.plotHeight);
      var yClose = yScale.valueToY(bar.close, view.plotTop, view.plotHeight);

      if (spacing < 3) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(snappedX, yHigh);
        ctx.lineTo(snappedX, yLow);
        ctx.stroke();
        continue;
      }

      if (isOhlc) {
        ctx.strokeStyle = col;
        ctx.lineWidth = Math.max(1, Math.min(2, spacing * 0.14));
        var tickW = Math.max(2, bodyW * 0.5);
        ctx.beginPath();
        ctx.moveTo(snappedX, yHigh);
        ctx.lineTo(snappedX, yLow);
        ctx.moveTo(snappedX - tickW, K.snapLine(yOpen, dpr));
        ctx.lineTo(snappedX, K.snapLine(yOpen, dpr));
        ctx.moveTo(snappedX, K.snapLine(yClose, dpr));
        ctx.lineTo(snappedX + tickW, K.snapLine(yClose, dpr));
        ctx.stroke();
        continue;
      }

      // Wick
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      var bodyTop = Math.min(yOpen, yClose);
      var bodyBottom = Math.max(yOpen, yClose);
      ctx.beginPath();
      ctx.moveTo(snappedX, yHigh);
      ctx.lineTo(snappedX, bodyTop);
      ctx.moveTo(snappedX, bodyBottom);
      ctx.lineTo(snappedX, yLow);
      ctx.stroke();

      // Body
      var boxX = K.snapBox(cx - bodyW / 2, cx + bodyW / 2, dpr);
      var boxY = K.snapBox(bodyTop, Math.max(bodyTop + 1 / dpr, bodyBottom), dpr);
      if (isHollow && isUp) {
        ctx.fillStyle = theme.bg;
        ctx.fillRect(boxX.pos, boxY.pos, boxX.len, boxY.len);
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.25;
        ctx.strokeRect(boxX.pos, boxY.pos, boxX.len, boxY.len);
      } else {
        ctx.fillStyle = col;
        ctx.fillRect(boxX.pos, boxY.pos, boxX.len, boxY.len);
      }
    }
    ctx.restore();
  }
  R.drawCandlestickSeries = drawCandlestickSeries;

  function drawScatterSeries(ctx, view, series, yScale, color) {
    var data = series.data || [];
    ctx.save();
    for (var i = view.visibleFrom; i <= view.visibleTo; i++) {
      var pt = data[i];
      var v = getPointValue(pt);
      if (v == null || !Number.isFinite(v)) continue;
      var x = (pt && pt.x != null && view.xScale.type === 'numeric') ? view.numericXToPx(pt.x) : view.xToPx(i);
      var y = yScale.valueToY(v, view.plotTop, view.plotHeight);
      var r = (pt && (pt.r || pt.size)) ? K.clamp(Number(pt.r || pt.size), 2, 24) : (series.pointRadius || 4.5);
      var ptColor = (pt && pt.color) ? pt.color : color;
      ctx.fillStyle = K.withAlpha(ptColor, 0.72);
      ctx.strokeStyle = ptColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
  R.drawScatterSeries = drawScatterSeries;

  function drawDonutChart(ctx, width, height, series, labels, theme, palette, hoverIdx, isPie) {
    drawBackground(ctx, width, height, theme);
    var raw = series && series.data ? series.data : [];
    var data = [];
    var total = 0;
    for (var i = 0; i < raw.length; i++) {
      var v = Math.max(0, Number(getPointValue(raw[i])) || 0);
      data.push(v);
      total += v;
    }
    if (total <= 0) total = 1;

    var cx = width * 0.5;
    var cy = height * 0.5;
    var minDim = Math.min(width, height);
    var outerR = minDim * 0.34;
    var innerR = isPie ? 0 : outerR * 0.58;
    var angle = -Math.PI / 2;
    var items = [];

    ctx.save();
    for (var j = 0; j < data.length; j++) {
      var val = data[j];
      var slice = (val / total) * Math.PI * 2;
      var end = angle + slice;
      var mid = angle + slice / 2;
      var col = (raw[j] && raw[j].color) || palette[j % palette.length];
      var pop = (hoverIdx === j) ? 5 : 0;
      var ox = cx + Math.cos(mid) * pop;
      var oy = cy + Math.sin(mid) * pop;

      ctx.beginPath();
      ctx.arc(ox, oy, outerR, angle, end);
      if (innerR > 0) ctx.arc(ox, oy, innerR, end, angle, true);
      else ctx.lineTo(ox, oy);
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
      if (data.length > 1) {
        ctx.strokeStyle = theme.bg;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      var name = labels[j] != null ? String(labels[j]) : ('Item ' + (j + 1));
      var pct = Math.round((val / total) * 100);
      var labelText = name + ': ' + val + ' (' + pct + '%)';
      items.push({
        color: col,
        label: labelText,
        pct: pct,
        val: val,
        name: name,
        side: Math.cos(mid) >= 0 ? 'right' : 'left',
        angle: mid,
        anchorX: cx + (outerR + 2) * Math.cos(mid),
        anchorY: cy + (outerR + 2) * Math.sin(mid),
        baseY: cy + (outerR + minDim * 0.14) * Math.sin(mid)
      });
      angle = end;
    }

    // Center KPI readout for Donut
    if (!isPie) {
      var centerItem = (hoverIdx >= 0 && items[hoverIdx]) ? items[hoverIdx] : null;
      ctx.fillStyle = theme.text;
      ctx.font = '700 ' + Math.max(14, Math.round(innerR * 0.36)) + 'px ' + theme.fontSans;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(centerItem ? (centerItem.pct + '%') : K.formatValue(total, { compact: true }), cx, cy - 6);
      ctx.fillStyle = theme.axis;
      ctx.font = '500 11px ' + theme.fontSans;
      ctx.fillText(centerItem ? centerItem.name : (series && series.label ? series.label : 'Total'), cx, cy + 12);
    }

    // Outer leader lines if enough horizontal room
    var canOuter = width >= 300 && outerR + 100 < width * 0.5;
    if (canOuter) {
      ['left', 'right'].forEach(function (side) {
        var group = items.filter(function (it) { return it.side === side; }).sort(function (a, b) { return a.baseY - b.baseY; });
        if (!group.length) return;
        var minY = 20, maxY = height - 20;
        var gap = Math.min(22, group.length > 1 ? (maxY - minY) / (group.length - 1) : 22);
        for (var k = 0; k < group.length; k++) {
          group[k].y = K.clamp(group[k].baseY, minY, maxY);
          if (k > 0) group[k].y = Math.max(group[k].y, group[k - 1].y + gap);
        }
        for (var k2 = group.length - 1; k2 >= 0; k2--) {
          group[k2].y = Math.min(group[k2].y, maxY - (group.length - 1 - k2) * gap);
        }
        for (var m = 0; m < group.length; m++) {
          var it = group[m];
          var isRight = it.side === 'right';
          var radialX = cx + (outerR + 14) * Math.cos(it.angle);
          var radialY = cy + (outerR + 14) * Math.sin(it.angle);
          ctx.font = '600 11px ' + theme.fontSans;
          var tw = Math.min(130, ctx.measureText(it.label).width);
          var dotX = isRight ? width - tw - 16 : tw + 16;
          var textX = isRight ? width - 10 : 10;

          ctx.strokeStyle = it.color;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(it.anchorX, it.anchorY);
          ctx.lineTo(radialX, radialY);
          ctx.lineTo(dotX, it.y);
          ctx.stroke();

          ctx.fillStyle = it.color;
          ctx.beginPath();
          ctx.arc(dotX, it.y, 3.2, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = theme.axis;
          ctx.textAlign = isRight ? 'right' : 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(it.label, textX, it.y);
        }
      });
    } else {
      // Compact inside labels
      var midR = innerR > 0 ? (innerR + outerR) * 0.5 : outerR * 0.62;
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 11px ' + theme.fontSans;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (var n = 0; n < items.length; n++) {
        if (items[n].pct < 7) continue;
        ctx.fillText(items[n].pct + '%', cx + Math.cos(items[n].angle) * midR, cy + Math.sin(items[n].angle) * midR);
      }
    }
    ctx.restore();
    return { cx: cx, cy: cy, outerR: outerR, innerR: innerR, items: items };
  }
  R.drawDonutChart = drawDonutChart;

  function drawZones(ctx, view, zones, yScales, theme) {
    if (!zones || !zones.length) return;
    ctx.save();
    for (var i = 0; i < zones.length; i++) {
      var z = zones[i];
      if (z.visible === false) continue;
      var x1 = z.fromIndex != null ? view.xToPx(z.fromIndex) : view.plotLeft;
      var x2 = z.toIndex != null ? view.xToPx(z.toIndex) : (view.plotLeft + view.plotWidth);
      var yScale = yScales[z.yAxis || 'right'] || yScales.right;
      var y1 = z.from != null ? yScale.valueToY(z.from, view.plotTop, view.plotHeight) : view.plotTop;
      var y2 = z.to != null ? yScale.valueToY(z.to, view.plotTop, view.plotHeight) : (view.plotTop + view.plotHeight);
      var left = Math.min(x1, x2), right = Math.max(x1, x2);
      var top = Math.min(y1, y2), bottom = Math.max(y1, y2);
      var col = z.color || theme.zone || theme.palette[0];
      ctx.fillStyle = K.withAlpha(col, z.opacity != null ? z.opacity : 0.14);
      ctx.fillRect(left, top, right - left, bottom - top);
      if (z.border !== false) {
        ctx.strokeStyle = K.withAlpha(col, 0.45);
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(K.snapLine(left, view.dpr), K.snapLine(top, view.dpr), right - left, bottom - top);
        ctx.setLineDash([]);
      }
      if (z.label) {
        ctx.fillStyle = K.withAlpha(col, 0.92);
        ctx.font = '600 10.5px ' + theme.fontSans;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(z.label, Math.max(view.plotLeft + 6, left + 6), Math.max(view.plotTop + 4, top + 4));
      }
    }
    ctx.restore();
  }
  R.drawZones = drawZones;

  function drawReferenceLines(ctx, view, lines, yScales, theme) {
    if (!lines || !lines.length) return;
    ctx.save();
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      if (ln.visible === false) continue;
      var col = ln.color || theme.palette[1];
      ctx.strokeStyle = col;
      ctx.lineWidth = ln.lineWidth || 1.25;
      if (ln.style === 'dashed' || ln.lineStyle === 'dashed') ctx.setLineDash([5, 4]);
      else if (ln.style === 'dotted' || ln.lineStyle === 'dotted') ctx.setLineDash([2, 3]);
      else ctx.setLineDash([]);

      if (ln.xIndex != null) {
        var vx = K.snapLine(view.xToPx(ln.xIndex), view.dpr);
        if (vx < view.plotLeft || vx > view.plotLeft + view.plotWidth) continue;
        ctx.beginPath();
        ctx.moveTo(vx, view.plotTop);
        ctx.lineTo(vx, view.plotTop + view.plotHeight);
        ctx.stroke();
        if (ln.label) {
          ctx.fillStyle = col;
          ctx.font = '600 10.5px ' + theme.fontSans;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(ln.label, vx + 4, view.plotTop + 4);
        }
      } else if (ln.value != null) {
        var yScale = yScales[ln.yAxis || 'right'] || yScales.right;
        var y = yScale.valueToY(ln.value, view.plotTop, view.plotHeight);
        if (y < view.plotTop - 4 || y > view.plotTop + view.plotHeight + 4) continue;
        var sy = K.snapLine(y, view.dpr);
        ctx.beginPath();
        ctx.moveTo(view.plotLeft, sy);
        ctx.lineTo(view.plotLeft + view.plotWidth, sy);
        ctx.stroke();

        if (ln.label || ln.title) {
          var txt = (ln.label || ln.title) + (ln.showValue ? ' ' + yScale.format(ln.value) : '');
          ctx.font = '600 10.5px ' + theme.fontSans;
          var tw = ctx.measureText(txt).width + 10;
          var bx = view.plotLeft + view.plotWidth - tw - 6;
          var by = sy - 16;
          if (by < view.plotTop + 2) by = sy + 3;
          ctx.fillStyle = K.withAlpha(col, 0.9);
          ctx.fillRect(bx, by, tw, 15);
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(txt, bx + 5, by + 7.5);
        }
      }
    }
    ctx.restore();
  }
  R.drawReferenceLines = drawReferenceLines;

  function drawMarkers(ctx, view, series, yScale, theme) {
    var markers = series.markers;
    if (!markers || !markers.length) return;
    var data = series.data || [];
    ctx.save();
    ctx.font = '600 10px ' + theme.fontSans;
    ctx.textAlign = 'center';
    for (var i = 0; i < markers.length; i++) {
      var m = markers[i];
      var idx = m.index;
      if (idx == null || idx < view.visibleFrom || idx > view.visibleTo) continue;
      var bar = data[idx];
      if (!bar) continue;
      var x = view.xToPx(idx);
      var yVal;
      if (m.value != null) yVal = m.value;
      else if (m.position === 'aboveBar') yVal = bar.high != null ? bar.high : getPointValue(bar);
      else yVal = bar.low != null ? bar.low : getPointValue(bar);
      if (yVal == null) continue;
      var y = yScale.valueToY(yVal, view.plotTop, view.plotHeight);
      var offset = m.position === 'aboveBar' ? -12 : (m.position === 'belowBar' ? 12 : 0);
      var py = K.clamp(y + offset, view.plotTop + 8, view.plotTop + view.plotHeight - 8);
      var col = m.color || (m.shape === 'arrowDown' ? theme.down : theme.up);

      ctx.fillStyle = col;
      ctx.beginPath();
      if (m.shape === 'arrowUp') {
        ctx.moveTo(x, py - 5); ctx.lineTo(x + 5, py + 4); ctx.lineTo(x - 5, py + 4); ctx.closePath();
      } else if (m.shape === 'arrowDown') {
        ctx.moveTo(x, py + 5); ctx.lineTo(x + 5, py - 4); ctx.lineTo(x - 5, py - 4); ctx.closePath();
      } else if (m.shape === 'square') {
        ctx.rect(x - 4, py - 4, 8, 8);
      } else {
        ctx.arc(x, py, 4, 0, Math.PI * 2);
      }
      ctx.fill();

      if (m.text) {
        ctx.fillStyle = col;
        ctx.textBaseline = m.position === 'aboveBar' ? 'bottom' : 'top';
        ctx.fillText(m.text, x, m.position === 'aboveBar' ? py - 7 : py + 7);
      }
    }
    ctx.restore();
  }
  R.drawMarkers = drawMarkers;

  function drawPillBadge(ctx, x, y, w, h, text, bg, fg, align) {
    ctx.fillStyle = bg;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, 3);
    else ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, align === 'left' ? x + 5 : (align === 'right' ? x + w - 5 : x + w / 2), y + h / 2 + 0.5);
  }
  R.drawPillBadge = drawPillBadge;

  function drawAxes(ctx, view, leftTicks, rightTicks, xTicks, lastValueInfo, leftAxisW, rightAxisW, bottomAxisH) {
    var dpr = view.dpr;
    var theme = view.theme;
    ctx.save();
    ctx.font = '500 11px ' + theme.fontSans;

    // Axis border lines
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (rightAxisW > 0) {
      var rx = K.snapLine(view.plotLeft + view.plotWidth, dpr);
      ctx.moveTo(rx, view.plotTop);
      ctx.lineTo(rx, view.plotTop + view.plotHeight);
    }
    if (leftAxisW > 0) {
      var lx = K.snapLine(view.plotLeft, dpr);
      ctx.moveTo(lx, view.plotTop);
      ctx.lineTo(lx, view.plotTop + view.plotHeight);
    }
    if (bottomAxisH > 0) {
      var bx = K.snapLine(view.plotTop + view.plotHeight, dpr);
      ctx.moveTo(view.plotLeft, bx);
      ctx.lineTo(view.plotLeft + view.plotWidth, bx);
    }
    ctx.stroke();

    // Right ticks
    if (rightAxisW > 0 && rightTicks) {
      ctx.fillStyle = theme.axis;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      for (var i = 0; i < rightTicks.length; i++) {
        ctx.fillText(rightTicks[i].label, view.plotLeft + view.plotWidth + 8, rightTicks[i].y);
      }
    }

    // Left ticks
    if (leftAxisW > 0 && leftTicks) {
      ctx.fillStyle = theme.axis;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (var j = 0; j < leftTicks.length; j++) {
        ctx.fillText(leftTicks[j].label, view.plotLeft - 8, leftTicks[j].y);
      }
    }

    // Live Last Value badge on Right Axis + dashed last price line
    if (lastValueInfo && rightAxisW > 0) {
      var ly = K.clamp(lastValueInfo.y, view.plotTop + 9, view.plotTop + view.plotHeight - 9);
      ctx.save();
      ctx.strokeStyle = K.withAlpha(lastValueInfo.color, 0.7);
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      var sly = K.snapLine(lastValueInfo.y, dpr);
      if (sly >= view.plotTop && sly <= view.plotTop + view.plotHeight) {
        ctx.beginPath();
        ctx.moveTo(view.plotLeft, sly);
        ctx.lineTo(view.plotLeft + view.plotWidth, sly);
        ctx.stroke();
      }
      ctx.restore();
      ctx.font = '600 11px ' + theme.fontSans;
      drawPillBadge(ctx, view.plotLeft + view.plotWidth + 2, ly - 9, rightAxisW - 4, 18, lastValueInfo.label, lastValueInfo.color, '#ffffff', 'left');
    }

    // Bottom Domain ticks
    if (bottomAxisH > 0 && xTicks && xTicks.length) {
      ctx.fillStyle = theme.axis;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      var ty = view.plotTop + view.plotHeight + bottomAxisH * 0.5;
      var lastRight = -1e9;
      for (var k = 0; k < xTicks.length; k++) {
        var xt = xTicks[k];
        var w = ctx.measureText(xt.label).width;
        if (xt.x - w * 0.5 < lastRight + 8) continue;
        if (xt.x - w * 0.5 < view.plotLeft - 4 || xt.x + w * 0.5 > view.plotLeft + view.plotWidth + 4) continue;
        ctx.fillText(xt.label, xt.x, ty);
        lastRight = xt.x + w * 0.5;
      }
    }
    ctx.restore();
  }
  R.drawAxes = drawAxes;

  function drawCrosshair(ctx, view, ch, rightAxisW, leftAxisW, bottomAxisH) {
    if (!ch || ch.index == null) return;
    var theme = view.theme;
    var dpr = view.dpr;
    var sx = K.snapLine(ch.x, dpr);
    ctx.save();
    ctx.strokeStyle = theme.crosshair;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);

    if (sx >= view.plotLeft && sx <= view.plotLeft + view.plotWidth) {
      ctx.beginPath();
      ctx.moveTo(sx, view.plotTop);
      ctx.lineTo(sx, view.plotTop + view.plotHeight);
      ctx.stroke();
    }

    if (ch.activePane && ch.y >= view.plotTop && ch.y <= view.plotTop + view.plotHeight) {
      var sy = K.snapLine(ch.y, dpr);
      ctx.beginPath();
      ctx.moveTo(view.plotLeft, sy);
      ctx.lineTo(view.plotLeft + view.plotWidth, sy);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Magnet dot on hovered data point in active pane
    if (ch.magnetY != null && ch.magnetY >= view.plotTop && ch.magnetY <= view.plotTop + view.plotHeight) {
      ctx.fillStyle = ch.magnetColor || theme.palette[0];
      ctx.strokeStyle = theme.bg;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ch.x, ch.magnetY, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.font = '600 11px ' + theme.fontSans;
    if (ch.activePane && rightAxisW > 0 && ch.rightLabel) {
      var rby = K.clamp(ch.y, view.plotTop + 9, view.plotTop + view.plotHeight - 9);
      drawPillBadge(ctx, view.plotLeft + view.plotWidth + 2, rby - 9, rightAxisW - 4, 18, ch.rightLabel, theme.badgeBg, theme.badgeText, 'left');
    }
    if (ch.activePane && leftAxisW > 0 && ch.leftLabel) {
      var lby = K.clamp(ch.y, view.plotTop + 9, view.plotTop + view.plotHeight - 9);
      drawPillBadge(ctx, 2, lby - 9, leftAxisW - 4, 18, ch.leftLabel, theme.badgeBg, theme.badgeText, 'right');
    }
    if (bottomAxisH > 0 && ch.xLabel) {
      var xw = Math.max(48, ctx.measureText(ch.xLabel).width + 12);
      var xbx = K.clamp(ch.x - xw / 2, view.plotLeft, view.plotLeft + view.plotWidth - xw);
      drawPillBadge(ctx, xbx, view.plotTop + view.plotHeight + 3, xw, bottomAxisH - 6, ch.xLabel, theme.badgeBg, theme.badgeText, 'center');
    }
    ctx.restore();
  }
  R.drawCrosshair = drawCrosshair;

  K.renderers = R;

  // --- annotations.js ---
// Interactive data-anchored annotations ('line', 'hline', 'zone', 'measure')
  function AnnotationsManager() {
    this.items = [];
    this.tool = 'cursor'; // 'cursor' | 'line' | 'hline' | 'zone' | 'measure'
    this.draft = null;
    this.selectedId = null;
    this._seq = 1;
  }

  AnnotationsManager.prototype.setTool = function (tool) {
    this.tool = tool || 'cursor';
    this.draft = null;
  };

  AnnotationsManager.prototype.clear = function () {
    this.items.length = 0;
    this.draft = null;
    this.selectedId = null;
  };

  AnnotationsManager.prototype.add = function (ann) {
    var item = Object.assign({
      id: 'ann-' + (this._seq++),
      paneId: 'main',
      yAxis: 'right',
      visible: true,
      color: null
    }, ann);
    this.items.push(item);
    return item;
  };

  AnnotationsManager.prototype.remove = function (id) {
    this.items = this.items.filter(function (a) { return a.id !== id; });
    if (this.selectedId === id) this.selectedId = null;
  };

  AnnotationsManager.prototype.handlePointerDown = function (paneId, yAxis, index, value, theme) {
    if (this.tool === 'cursor') return null;
    if (this.tool === 'hline') {
      var h = this.add({
        type: 'hline',
        paneId: paneId,
        yAxis: yAxis,
        p1: { index: index, value: value },
        color: theme.palette[1]
      });
      this.tool = 'cursor';
      return { committed: h, resetTool: true };
    }
    if (!this.draft) {
      this.draft = {
        type: this.tool,
        paneId: paneId,
        yAxis: yAxis,
        p1: { index: index, value: value },
        p2: { index: index, value: value },
        color: this.tool === 'zone' ? theme.zone : (this.tool === 'measure' ? theme.palette[0] : theme.palette[1])
      };
      return { drafting: true };
    }
    if (this.draft.paneId !== paneId) return null;
    this.draft.p2 = { index: index, value: value };
    var committed = this.add(this.draft);
    this.draft = null;
    this.tool = 'cursor';
    return { committed: committed, resetTool: true };
  };

  AnnotationsManager.prototype.handlePointerMove = function (paneId, index, value) {
    if (!this.draft || this.draft.paneId !== paneId) return false;
    this.draft.p2 = { index: index, value: value };
    return true;
  };

  AnnotationsManager.prototype.hitTest = function (paneId, px, py, view, yScales) {
    var tol = 7;
    for (var i = this.items.length - 1; i >= 0; i--) {
      var a = this.items[i];
      if (a.paneId !== paneId || a.visible === false) continue;
      var yScale = yScales[a.yAxis || 'right'] || yScales.right;
      var y1 = yScale.valueToY(a.p1.value, view.plotTop, view.plotHeight);
      if (a.type === 'hline') {
        if (Math.abs(py - y1) <= tol) return a.id;
      } else if (a.p2) {
        var x1 = view.xToPx(a.p1.index);
        var x2 = view.xToPx(a.p2.index);
        var y2 = yScale.valueToY(a.p2.value, view.plotTop, view.plotHeight);
        if (a.type === 'zone' || a.type === 'measure') {
          var lx = Math.min(x1, x2) - 4, rx = Math.max(x1, x2) + 4;
          var ty = Math.min(y1, y2) - 4, by = Math.max(y1, y2) + 4;
          if (px >= lx && px <= rx && py >= ty && py <= by) return a.id;
        } else {
          // Point-to-segment distance
          var dx = x2 - x1, dy = y2 - y1;
          var len2 = dx * dx + dy * dy;
          var t = len2 > 0 ? K.clamp(((px - x1) * dx + (py - y1) * dy) / len2, 0, 1) : 0;
          var dist = Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
          if (dist <= tol) return a.id;
        }
      }
    }
    return null;
  };

  AnnotationsManager.prototype._drawOne = function (ctx, view, yScales, a, isDraft, rightAxisW) {
    if (a.visible === false) return;
    var theme = view.theme;
    var yScale = yScales[a.yAxis || 'right'] || yScales.right;
    var y1 = yScale.valueToY(a.p1.value, view.plotTop, view.plotHeight);
    var col = a.color || theme.palette[1];
    var isSelected = a.id && a.id === this.selectedId;

    ctx.save();
    if (a.type === 'hline') {
      var sy = K.snapLine(y1, view.dpr);
      ctx.strokeStyle = col;
      ctx.lineWidth = isSelected ? 2 : 1.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(view.plotLeft, sy);
      ctx.lineTo(view.plotLeft + view.plotWidth, sy);
      ctx.stroke();
      ctx.setLineDash([]);
      if (rightAxisW > 0) {
        ctx.font = '600 10.5px ' + theme.fontSans;
        K.renderers.drawPillBadge(ctx, view.plotLeft + view.plotWidth + 2, K.clamp(sy, view.plotTop + 9, view.plotTop + view.plotHeight - 9) - 9, rightAxisW - 4, 18, yScale.format(a.p1.value), col, '#ffffff', 'left');
      }
      ctx.restore();
      return;
    }

    if (!a.p2) { ctx.restore(); return; }
    var x1 = view.xToPx(a.p1.index);
    var x2 = view.xToPx(a.p2.index);
    var y2 = yScale.valueToY(a.p2.value, view.plotTop, view.plotHeight);

    if (a.type === 'zone') {
      var left = Math.min(x1, x2), top = Math.min(y1, y2);
      var w = Math.max(2, Math.abs(x2 - x1)), h = Math.max(2, Math.abs(y2 - y1));
      ctx.fillStyle = K.withAlpha(col, 0.18);
      ctx.fillRect(left, top, w, h);
      ctx.strokeStyle = K.withAlpha(col, isSelected ? 0.95 : 0.75);
      ctx.lineWidth = isSelected ? 1.75 : 1.25;
      ctx.strokeRect(left, top, w, h);
    } else if (a.type === 'measure') {
      var dv = a.p2.value - a.p1.value;
      var pct = Math.abs(a.p1.value) > 1e-12 ? (dv / Math.abs(a.p1.value)) * 100 : 0;
      var bars = Math.round(a.p2.index - a.p1.index);
      var mCol = dv >= 0 ? theme.up : theme.down;
      var mLeft = Math.min(x1, x2), mTop = Math.min(y1, y2);
      var mw = Math.max(2, Math.abs(x2 - x1)), mh = Math.max(2, Math.abs(y2 - y1));
      ctx.fillStyle = K.withAlpha(mCol, 0.16);
      ctx.fillRect(mLeft, mTop, mw, mh);
      ctx.strokeStyle = mCol;
      ctx.lineWidth = 1.25;
      ctx.strokeRect(mLeft, mTop, mw, mh);

      var sign = dv >= 0 ? '+' : '';
      var lbl = sign + yScale.format(dv) + ' (' + sign + pct.toFixed(2) + '%) · ' + Math.abs(bars) + ' pts';
      ctx.font = '600 11px ' + theme.fontSans;
      var bw = ctx.measureText(lbl).width + 14;
      var bx = K.clamp(mLeft + mw / 2 - bw / 2, view.plotLeft + 4, view.plotLeft + view.plotWidth - bw - 4);
      var by = dv >= 0 ? Math.max(view.plotTop + 4, mTop - 22) : Math.min(view.plotTop + view.plotHeight - 22, mTop + mh + 4);
      K.renderers.drawPillBadge(ctx, bx, by, bw, 18, lbl, mCol, '#ffffff', 'center');
    } else {
      // Trendline / connector
      ctx.strokeStyle = col;
      ctx.lineWidth = isSelected ? 2.5 : 1.75;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    if (isDraft || isSelected) {
      ctx.fillStyle = theme.bg;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      [[x1, y1], [x2, y2]].forEach(function (pt) {
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    }
    ctx.restore();
  };

  AnnotationsManager.prototype.drawPane = function (ctx, paneId, view, yScales, includeDraft, rightAxisW) {
    for (var i = 0; i < this.items.length; i++) {
      if (this.items[i].paneId === paneId) {
        this._drawOne(ctx, view, yScales, this.items[i], false, rightAxisW);
      }
    }
    if (includeDraft && this.draft && this.draft.paneId === paneId) {
      this._drawOne(ctx, view, yScales, this.draft, true, rightAxisW);
    }
  };

  K.AnnotationsManager = AnnotationsManager;

  // --- engine.js ---
// Core Chart Engine: Multi-Pane, Dual-Canvas HiDPI, Z-Order Pipeline, Chrome & API
  var DEFAULT_PALETTE = ['#38bdf8', '#f59e0b', '#34d399', '#a78bfa', '#fb7185'];

  // Crisp inline SVG icons (16x16) so KAUI Chart works standalone even without kaui-icons.css
  var ICONS = {
    cursor: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 2l4.5 11 1.8-4 4-1.8L3 2z"/></svg>',
    line: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="3.5" cy="12.5" r="1.5"/><circle cx="12.5" cy="3.5" r="1.5"/><path d="M4.6 11.4L11.4 4.6"/></svg>',
    hline: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 8h12" stroke-dasharray="2.5 2"/><circle cx="8" cy="8" r="1.5" fill="currentColor"/></svg>',
    zone: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2.5" y="4" width="11" height="8" rx="1" fill="currentColor" fill-opacity="0.18"/></svg>',
    measure: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 11L11 2l3 3-9 9H2v-3zM7.5 5.5l1.5 1.5M5.5 7.5L7 9"/></svg>',
    trash: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 4.5h10M6 4.5V3h4v1.5M5 4.5l.7 8.5h4.6L11 4.5"/></svg>',
    layers: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M8 2L2 5.5 8 9l6-3.5L8 2zM2 8.5L8 12l6-3.5M2 11.5L8 15l6-3.5"/></svg>',
    fit: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 5.5V2.5h3M11 2.5h3v3M14 10.5v3h-3M5 13.5H2v-3"/></svg>',
    download: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M8 2.5v7.5M5 7.5l3 3 3-3M2.5 12v1.5h11V12"/></svg>',
    fullscreen: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/></svg>'
  };

  function makeEl(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function Chart(target, opts) {
    this.root = typeof target === 'string' ? document.querySelector(target) : target;
    if (!this.root) throw new Error('KauiChart target not found');
    opts = opts || {};
    this.opts = opts;
    this.type = opts.type || opts.chartType || this.root.getAttribute('data-k-chart') || 'line';
    this.labels = (opts.labels || []).slice();
    this.maxPoints = opts.maxPoints || 0;
    this.window = opts.window || 0;
    this.maxPending = opts.maxPending || 1000;
    this.pending = [];
    this.dirtyMask = K.DIRTY_ALL;
    this.frame = 0;
    this.paused = false;
    this.pausedByUser = false;
    this.destroyed = false;
    this._seq = 1;
    this._layers = [];
    this._transforms = [];
    this._refLines = [];
    this._zones = [];
    this._donutHover = -1;
    this._donutHit = null;
    this._crosshair = null;
    this._inertiaFrame = 0;

    this.root.classList.add('k-chart', 'k-chart--' + this.type);
    this.root.setAttribute('role', 'img');
    if (opts.label) this.root.setAttribute('aria-label', opts.label);

    var isFinancial = this.type === 'candlestick' || this.type === 'hollow' || this.type === 'ohlc';
    var xOpts = opts.xAxis || {};
    var interactive = xOpts.interactive !== undefined ? Boolean(xOpts.interactive) : (opts.interactive !== undefined ? Boolean(opts.interactive) : isFinancial);
    this.xScale = new K.DomainScale({
      type: xOpts.type || (isFinancial ? 'time' : 'category'),
      interactive: interactive,
      slotPadding: this.type === 'bar' || this.type === 'histogram',
      barSpacing: xOpts.barSpacing,
      rightOffset: xOpts.rightOffset,
      autoFit: xOpts.autoFit
    });

    this.annotations = new K.AnnotationsManager();
    this.panes = [];
    this._initPanes(opts.panes);
    this._initSeries(opts.datasets || opts.series || []);
    if (opts.data && (!opts.datasets && !opts.series)) {
      this.setMainData(opts.data);
    }
    if (opts.referenceLines) opts.referenceLines.forEach(this.addReferenceLine, this);
    if (opts.zones) opts.zones.forEach(this.addZone, this);
    if (opts.transforms || opts.indicators) {
      (opts.transforms || opts.indicators).forEach(function (tr) { this.addTransform(tr.type, tr); }, this);
    }

    this.theme = this._readTheme();
    this._buildDom();
    this._bindEvents();
    this._syncDomainCount(true);
    this.render();
  }

  Chart.prototype._initPanes = function (paneSpecs) {
    var specs = (paneSpecs && paneSpecs.length) ? paneSpecs : [{ id: 'main', weight: 1 }];
    for (var i = 0; i < specs.length; i++) {
      this._createPaneModel(specs[i]);
    }
  };

  Chart.prototype._createPaneModel = function (spec) {
    var id = spec.id || ('pane-' + (this._seq++));
    var yAxesCfg = spec.yAxes || (id === 'main' ? (this.opts.yAxes || {}) : {});
    var rightCfg = yAxesCfg.right || (spec.yAxis && spec.yAxis.position !== 'left' ? spec.yAxis : null) || {};
    var yScales = {
      right: new K.ValueScale(Object.assign({ id: 'right', position: 'right' }, rightCfg))
    };
    if (yAxesCfg.left) {
      yScales.left = new K.ValueScale(Object.assign({ id: 'left', position: 'left' }, yAxesCfg.left));
    }
    if (yAxesCfg.overlay) {
      yScales.overlay = new K.ValueScale(Object.assign({ id: 'overlay', position: 'overlay', includeZero: true, scaleMargins: { top: 0.78, bottom: 0 } }, yAxesCfg.overlay));
    }
    var pane = {
      id: id,
      label: spec.label || id,
      weight: spec.weight != null ? spec.weight : 1,
      yScales: yScales,
      el: null,
      baseCanvas: null,
      overlayCanvas: null,
      baseCtx: null,
      overlayCtx: null,
      rect: { width: 0, height: 0, plotLeft: 0, plotTop: 0, plotWidth: 0, plotHeight: 0, leftAxisW: 0, rightAxisW: 0, bottomAxisH: 0 }
    };
    this.panes.push(pane);
    return pane;
  };

  Chart.prototype._initSeries = function (list) {
    this.series = [];
    for (var i = 0; i < (list || []).length; i++) {
      var s = list[i];
      var sType = s.type || this.type;
      var copied = Object.assign({
        id: s.id || ('series-' + i),
        type: sType,
        pane: s.pane || 'main',
        yAxis: s.yAxis || 'right',
        visible: s.visible !== false,
        zOrder: s.zOrder || ((sType === 'histogram' && s.yAxis === 'overlay') ? 'belowSeries' : 'series')
      }, s, { data: (s.data || []).slice() });
      this._ensurePaneYAxis(copied.pane, copied.yAxis, copied);
      this.series.push(copied);
      if (!this.labels.length && copied.data.length && copied.data[0] && copied.data[0].time != null) {
        this.labels = copied.data.map(function (pt) { return pt.time; });
      }
    }
    if (!this.series.length) {
      this.series.push({ id: 'series-0', label: 'Series 1', type: this.type, pane: 'main', yAxis: 'right', visible: true, zOrder: 'series', data: [] });
    }
  };

  Chart.prototype._ensurePaneYAxis = function (paneId, yAxisId, seriesCfg) {
    var pane = this._getPane(paneId) || this.panes[0];
    if (!pane || !yAxisId || pane.yScales[yAxisId]) return;
    if (yAxisId === 'left') {
      pane.yScales.left = new K.ValueScale({ id: 'left', position: 'left', includeZero: seriesCfg && seriesCfg.type === 'bar' });
    } else if (yAxisId === 'overlay') {
      pane.yScales.overlay = new K.ValueScale({ id: 'overlay', position: 'overlay', includeZero: true, scaleMargins: { top: 0.78, bottom: 0 } });
    } else {
      pane.yScales[yAxisId] = new K.ValueScale({ id: yAxisId, position: 'right' });
    }
  };

  Chart.prototype._getPane = function (id) {
    for (var i = 0; i < this.panes.length; i++) {
      if (this.panes[i].id === id) return this.panes[i];
    }
    return this.panes[0];
  };

  Chart.prototype._readTheme = function () {
    var root = this.root;
    var cs = typeof getComputedStyle === 'function' ? getComputedStyle(root) : null;
    function tok(name, fb) {
      if (!cs) return fb;
      var v = cs.getPropertyValue(name).trim();
      return v || fb;
    }
    var palette = [
      tok('--k-chart-1', DEFAULT_PALETTE[0]),
      tok('--k-chart-2', DEFAULT_PALETTE[1]),
      tok('--k-chart-3', DEFAULT_PALETTE[2]),
      tok('--k-chart-4', DEFAULT_PALETTE[3]),
      tok('--k-chart-5', DEFAULT_PALETTE[4])
    ];
    return {
      bg: tok('--k-chart-bg', '#0f172a'),
      panel: tok('--k-chart-panel', '#111c2e'),
      grid: tok('--k-chart-grid', 'rgba(148,163,184,0.14)'),
      axis: tok('--k-chart-axis', '#8492a6'),
      border: tok('--k-chart-border', 'rgba(148,163,184,0.18)'),
      text: tok('--k-chart-text', '#dbeafe'),
      crosshair: tok('--k-chart-crosshair', 'rgba(226,232,240,0.55)'),
      up: tok('--k-chart-up', '#10b981'),
      down: tok('--k-chart-down', '#ef4444'),
      zone: tok('--k-chart-zone', '#38bdf8'),
      badgeBg: tok('--k-chart-badge-bg', '#1e293b'),
      badgeText: tok('--k-chart-badge-text', '#f8fafc'),
      fontSans: tok('--k-font-sans', 'system-ui, -apple-system, sans-serif'),
      palette: palette
    };
  };

  Chart.prototype._buildDom = function () {
    this.root.replaceChildren();
    var shell = makeEl('div', 'k-chart__shell');
    this.shell = shell;

    if (this.opts.toolbar) {
      this.toolbarEl = this._buildToolbar();
      shell.appendChild(this.toolbarEl);
    }

    var workspace = makeEl('div', 'k-chart__workspace');
    if (this.opts.drawingBar) {
      this.drawbarEl = this._buildDrawbar();
      workspace.appendChild(this.drawbarEl);
    }

    this.panesEl = makeEl('div', 'k-chart__panes');
    workspace.appendChild(this.panesEl);
    shell.appendChild(workspace);

    this.tip = makeEl('div', 'k-chart__tooltip');
    this.tip.hidden = true;
    shell.appendChild(this.tip);

    this.emptyEl = makeEl('div', 'k-chart__empty', 'No data available');
    this.emptyEl.hidden = true;
    shell.appendChild(this.emptyEl);

    this.root.appendChild(shell);
    this._rebuildPaneDom();
  };

  Chart.prototype._buildToolbar = function () {
    var cfg = typeof this.opts.toolbar === 'object' ? this.opts.toolbar : {};
    var bar = makeEl('div', 'k-chart__toolbar');
    var left = makeEl('div', 'k-chart__toolbar-group');
    var right = makeEl('div', 'k-chart__toolbar-group');

    if (this.opts.title || this.opts.symbol) {
      left.appendChild(makeEl('span', 'k-chart__title', this.opts.symbol || this.opts.title));
    }

    var presets = cfg.presets || this.opts.presets || this.opts.timeframes;
    if (presets && presets.length) {
      var self = this;
      var activePreset = cfg.activePreset || this.opts.timeframe || presets[0];
      var presetWrap = makeEl('div', 'k-chart__toolbar-group');
      presets.forEach(function (p) {
        var btn = makeEl('button', 'k-chart__tool-btn' + (p === activePreset ? ' is-active' : ''), p);
        btn.type = 'button';
        btn.setAttribute('data-k-chart-preset', p);
        btn.addEventListener('click', function () {
          presetWrap.querySelectorAll('.k-chart__tool-btn').forEach(function (b) { b.classList.remove('is-active'); });
          btn.classList.add('is-active');
          if (typeof self.opts.onPresetChange === 'function') self.opts.onPresetChange(p, self);
          else if (typeof self.opts.onTimeframeChange === 'function') self.opts.onTimeframeChange(p, self);
        });
        presetWrap.appendChild(btn);
      });
      left.appendChild(presetWrap);
    }

    if (cfg.chartTypes && cfg.chartTypes.length) {
      var self2 = this;
      var typeWrap = makeEl('div', 'k-chart__toolbar-group');
      typeWrap.appendChild(makeEl('span', 'k-chart__divider'));
      cfg.chartTypes.forEach(function (t) {
        var label = typeof t === 'string' ? t : t.label;
        var val = typeof t === 'string' ? t : t.value;
        var btn = makeEl('button', 'k-chart__tool-btn' + (val === self2.type ? ' is-active' : ''), label);
        btn.type = 'button';
        btn.setAttribute('data-k-chart-type', val);
        btn.addEventListener('click', function () {
          typeWrap.querySelectorAll('.k-chart__tool-btn').forEach(function (b) { b.classList.remove('is-active'); });
          btn.classList.add('is-active');
          self2.setChartType(val);
        });
        typeWrap.appendChild(btn);
      });
      left.appendChild(typeWrap);
    }

    var self3 = this;
    if (cfg.scaleModes !== false && (cfg.scaleModes || this.type === 'candlestick' || this.type === 'ohlc')) {
      var modeBtn = makeEl('button', 'k-chart__tool-btn', 'Lin');
      modeBtn.type = 'button';
      modeBtn.title = 'Toggle Scale Mode (Linear / Log / %)';
      var modes = ['linear', 'log', 'percentage'];
      var labels = { linear: 'Lin', log: 'Log', percentage: '%' };
      var mIdx = 0;
      modeBtn.addEventListener('click', function () {
        mIdx = (mIdx + 1) % modes.length;
        var next = modes[mIdx];
        modeBtn.textContent = labels[next];
        modeBtn.classList.toggle('is-active', next !== 'linear');
        self3.setScaleMode(next, 'right');
      });
      right.appendChild(modeBtn);
    }

    if (cfg.layers !== false) {
      var layersWrap = makeEl('div', 'k-chart__popover-wrap');
      var layersBtn = makeEl('button', 'k-chart__tool-btn');
      layersBtn.type = 'button';
      layersBtn.innerHTML = ICONS.layers + '<span>Layers</span>';
      var popover = makeEl('div', 'k-chart__popover');
      popover.hidden = true;
      layersBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        popover.hidden = !popover.hidden;
        layersBtn.classList.toggle('is-active', !popover.hidden);
        if (!popover.hidden) self3._renderLayersPopover(popover);
      });
      this._layersPopover = popover;
      this._layersBtn = layersBtn;
      layersWrap.appendChild(layersBtn);
      layersWrap.appendChild(popover);
      right.appendChild(layersWrap);
    }

    if (cfg.zoomFit !== false && this.xScale.interactive) {
      var fitBtn = makeEl('button', 'k-chart__tool-btn');
      fitBtn.type = 'button';
      fitBtn.title = 'Auto-fit content';
      fitBtn.innerHTML = ICONS.fit + '<span>Fit</span>';
      fitBtn.addEventListener('click', function () {
        self3.domainScale().fitContent();
        self3.panes.forEach(function (p) {
          Object.keys(p.yScales).forEach(function (k) { p.yScales[k].resetAutoScale(); });
        });
      });
      right.appendChild(fitBtn);
    }

    if (cfg.exportPng !== false) {
      var pngBtn = makeEl('button', 'k-chart__tool-btn');
      pngBtn.type = 'button';
      pngBtn.title = 'Export PNG';
      pngBtn.innerHTML = ICONS.download + '<span>PNG</span>';
      pngBtn.addEventListener('click', function () { self3.downloadPng((self3.opts.symbol || 'kaui-chart').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.png'); });
      right.appendChild(pngBtn);
    }

    if (cfg.fullscreen !== false) {
      var fsBtn = makeEl('button', 'k-chart__tool-btn');
      fsBtn.type = 'button';
      fsBtn.title = 'Toggle fullscreen';
      fsBtn.innerHTML = ICONS.fullscreen;
      fsBtn.addEventListener('click', function () {
        var on = self3.toggleFullscreen();
        fsBtn.classList.toggle('is-active', on);
      });
      right.appendChild(fsBtn);
    }

    bar.appendChild(left);
    bar.appendChild(right);
    return bar;
  };

  Chart.prototype._buildDrawbar = function () {
    var bar = makeEl('div', 'k-chart__drawbar');
    var tools = [
      { id: 'cursor', title: 'Inspect / Pan', icon: 'cursor' },
      { id: 'line', title: 'Trend / Connector Line', icon: 'line' },
      { id: 'hline', title: 'Horizontal Threshold Line', icon: 'hline' },
      { id: 'zone', title: 'Highlight Zone / Box', icon: 'zone' },
      { id: 'measure', title: 'Measure Delta / %', icon: 'measure' }
    ];
    var self = this;
    tools.forEach(function (t) {
      var btn = makeEl('button', 'k-chart__tool-btn' + (t.id === 'cursor' ? ' is-active' : ''));
      btn.type = 'button';
      btn.title = t.title;
      btn.setAttribute('data-k-chart-tool', t.id);
      btn.innerHTML = ICONS[t.icon];
      btn.addEventListener('click', function () { self.setTool(t.id); });
      bar.appendChild(btn);
    });
    var clearBtn = makeEl('button', 'k-chart__tool-btn');
    clearBtn.type = 'button';
    clearBtn.title = 'Clear annotations';
    clearBtn.innerHTML = ICONS.trash;
    clearBtn.addEventListener('click', function () { self.clearAnnotations(); });
    bar.appendChild(clearBtn);
    return bar;
  };

  Chart.prototype._renderLayersPopover = function (popover) {
    popover.replaceChildren();
    popover.appendChild(makeEl('div', 'k-chart__popover-header', 'Layers Object Tree'));
    var layers = this.getLayers();
    var self = this;
    if (!layers.length) {
      popover.appendChild(makeEl('div', 'k-chart__layer-item', 'No layers'));
      return;
    }
    layers.forEach(function (ly) {
      var row = makeEl('label', 'k-chart__layer-item');
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'k-chart__layer-toggle';
      cb.checked = ly.visible !== false;
      cb.addEventListener('change', function () { self.setLayerVisible(ly.id, cb.checked); });
      var sw = makeEl('span', 'k-chart__layer-swatch');
      sw.style.background = ly.color || self.theme.palette[0];
      var lbl = makeEl('span', 'k-chart__layer-name', ly.label || ly.id);
      var tag = makeEl('span', 'k-chart__layer-tag', ly.kind);
      row.appendChild(cb);
      row.appendChild(sw);
      row.appendChild(lbl);
      row.appendChild(tag);
      popover.appendChild(row);
    });
  };

  Chart.prototype._rebuildPaneDom = function () {
    if (!this.panesEl) return;
    this.panesEl.replaceChildren();
    this.legendEl = null;
    var self = this;
    for (var i = 0; i < this.panes.length; i++) {
      if (i > 0) {
        var splitter = makeEl('div', 'k-chart__splitter');
        splitter.setAttribute('role', 'separator');
        splitter.setAttribute('data-pane-index', String(i));
        this._bindSplitter(splitter, i - 1, i);
        this.panesEl.appendChild(splitter);
      }
      var pane = this.panes[i];
      var wrap = makeEl('div', 'k-chart__pane');
      wrap.style.flex = String(Math.max(0.12, pane.weight));
      wrap.setAttribute('data-pane-id', pane.id);
      var base = makeEl('canvas', 'k-chart__canvas k-chart__canvas--base');
      var overlay = makeEl('canvas', 'k-chart__canvas k-chart__canvas--overlay');
      wrap.appendChild(base);
      wrap.appendChild(overlay);
      if (i === 0 && this.opts.legend) {
        this.legendEl = makeEl('div', 'k-chart__legend-overlay');
        wrap.appendChild(this.legendEl);
      }
      pane.el = wrap;
      pane.baseCanvas = base;
      pane.overlayCanvas = overlay;
      pane.baseCtx = base.getContext && base.getContext('2d');
      pane.overlayCtx = overlay.getContext && overlay.getContext('2d');
      this.panesEl.appendChild(wrap);
      this._bindPanePointer(pane);
    }
    this._updateLegendOverlay(null);
  };

  Chart.prototype._bindSplitter = function (splitter, topIdx, botIdx) {
    var self = this;
    splitter.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      var startY = e.clientY;
      var topPane = self.panes[topIdx];
      var botPane = self.panes[botIdx];
      var totalH = self.panesEl.getBoundingClientRect().height || 300;
      var totalW = topPane.weight + botPane.weight;
      var startTop = topPane.weight;
      function onMove(ev) {
        var dy = ev.clientY - startY;
        var deltaW = (dy / totalH) * self.panes.reduce(function (s, p) { return s + p.weight; }, 0);
        topPane.weight = K.clamp(startTop + deltaW, 0.15, totalW - 0.15);
        botPane.weight = totalW - topPane.weight;
        topPane.el.style.flex = String(topPane.weight);
        botPane.el.style.flex = String(botPane.weight);
        self._schedule(K.DIRTY_ALL);
      }
      function onUp() {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
      }
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
    });
  };

  Chart.prototype._bindPanePointer = function (pane) {
    var self = this;
    var dragState = null;
    var touches = {};

    function getLocal(e) {
      var rect = pane.el.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top, rect: rect };
    }

    pane.el.addEventListener('pointerdown', function (e) {
      if (self.type === 'donut' || self.type === 'pie') return;
      var pt = getLocal(e);
      var r = pane.rect;
      if (e.button === 0 && self.annotations.tool !== 'cursor' && pt.x >= r.plotLeft && pt.x <= r.plotLeft + r.plotWidth) {
        var idx = self.xScale.xToIndex(pt.x, r.plotLeft, r.plotWidth);
        var val = (pane.yScales.right || pane.yScales.left).yToValue(pt.y, r.plotTop, r.plotHeight);
        var res = self.annotations.handlePointerDown(pane.id, 'right', idx, val, self.theme);
        if (res) {
          if (res.resetTool) self._syncToolButtons();
          self._schedule(res.committed ? K.DIRTY_ALL : K.DIRTY_OVERLAY);
          return;
        }
      }

      if (pt.x > r.plotLeft + r.plotWidth) {
        dragState = { mode: 'y-right', startY: pt.y, pane: pane, moved: false };
      } else if (pt.x < r.plotLeft) {
        dragState = { mode: 'y-left', startY: pt.y, pane: pane, moved: false };
      } else {
        var hitId = self.annotations.hitTest(pane.id, pt.x, pt.y, self._makeView(pane), pane.yScales);
        if (hitId) {
          self.annotations.selectedId = hitId;
          self._schedule(K.DIRTY_BASE);
        } else if (self.annotations.selectedId) {
          self.annotations.selectedId = null;
          self._schedule(K.DIRTY_BASE);
        }
        if (self.xScale.interactive) {
          if (self._inertiaFrame) { K.caf(self._inertiaFrame); self._inertiaFrame = 0; }
          dragState = { mode: 'pan', startX: pt.x, lastX: pt.x, vx: 0, lastT: Date.now(), moved: false };
          pane.el.classList.add('is-dragging');
        }
      }
      if (dragState && pane.el.setPointerCapture) {
        try { pane.el.setPointerCapture(e.pointerId); } catch (_) {}
      }
    });

    pane.el.addEventListener('pointermove', function (e) {
      var pt = getLocal(e);
      var r = pane.rect;

      if (self.type === 'donut' || self.type === 'pie') {
        self._handleDonutMove(pt.x, pt.y, pane);
        return;
      }

      if (dragState) {
        if (dragState.mode === 'pan') {
          var dx = pt.x - dragState.lastX;
          var now = Date.now();
          var dt = Math.max(1, now - dragState.lastT);
          dragState.vx = dx / dt;
          dragState.lastX = pt.x;
          dragState.lastT = now;
          if (Math.abs(pt.x - dragState.startX) > 2) dragState.moved = true;
          if (self.xScale.panByPx(dx, r.plotWidth)) self._schedule(K.DIRTY_ALL);
          return;
        }
        if (dragState.mode === 'y-right' || dragState.mode === 'y-left') {
          var dy = pt.y - dragState.startY;
          dragState.startY = pt.y;
          dragState.moved = true;
          var ys = dragState.mode === 'y-left' ? pane.yScales.left : pane.yScales.right;
          if (ys) {
            ys.zoomManual(1 + dy * 0.008);
            self._schedule(K.DIRTY_ALL);
          }
          return;
        }
      }

      if (!self.labels.length && !self._primarySeriesLength()) return;
      var rawIdx = self.xScale.xToIndex(pt.x, r.plotLeft, r.plotWidth);
      var maxIdx = Math.max(0, self._primarySeriesLength() - 1);
      var snapIdx = K.clamp(Math.round(rawIdx), 0, maxIdx);
      if (self.annotations.draft) {
        var dv = (pane.yScales.right || pane.yScales.left).yToValue(pt.y, r.plotTop, r.plotHeight);
        if (self.annotations.handlePointerMove(pane.id, rawIdx, dv)) {
          self._schedule(K.DIRTY_OVERLAY);
        }
      }
      self._crosshair = { paneId: pane.id, index: snapIdx, x: self.xScale.indexToX(snapIdx, r.plotLeft, r.plotWidth), y: pt.y };
      self._updateLegendOverlay(snapIdx);
      self._updateTooltip(snapIdx, pt.x, pt.y, pane);
      self._schedule(K.DIRTY_OVERLAY);
    });

    function finishDrag() {
      if (!dragState) return;
      pane.el.classList.remove('is-dragging');
      if (dragState.mode === 'pan' && dragState.moved && Math.abs(dragState.vx) > 0.15) {
        var v = K.clamp(dragState.vx * 16, -45, 45);
        var stepInertia = function () {
          v *= 0.9;
          if (Math.abs(v) < 0.35 || self.destroyed) { self._inertiaFrame = 0; return; }
          if (self.xScale.panByPx(v, pane.rect.plotWidth)) self._schedule(K.DIRTY_ALL);
          self._inertiaFrame = K.raf(stepInertia);
        };
        self._inertiaFrame = K.raf(stepInertia);
      }
      dragState = null;
    }

    pane.el.addEventListener('pointerup', finishDrag);
    pane.el.addEventListener('pointercancel', finishDrag);
    pane.el.addEventListener('pointerleave', function () {
      if (dragState) return;
      self._donutHover = -1;
      self._crosshair = null;
      if (self.tip) self.tip.hidden = true;
      self._updateLegendOverlay(null);
      self._schedule(self.type === 'donut' || self.type === 'pie' ? K.DIRTY_BASE : K.DIRTY_OVERLAY);
    });

    pane.el.addEventListener('dblclick', function (e) {
      var pt = getLocal(e);
      var r = pane.rect;
      if (pt.x > r.plotLeft + r.plotWidth && pane.yScales.right) {
        pane.yScales.right.resetAutoScale();
      } else if (pt.x < r.plotLeft && pane.yScales.left) {
        pane.yScales.left.resetAutoScale();
      } else if (self.xScale.interactive) {
        self.domainScale().fitContent();
        Object.keys(pane.yScales).forEach(function (k) { pane.yScales[k].resetAutoScale(); });
      }
      self._schedule(K.DIRTY_ALL);
    });

    pane.el.addEventListener('wheel', function (e) {
      if (!self.xScale.interactive) return;
      e.preventDefault();
      var pt = getLocal(e);
      var r = pane.rect;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 2) {
        if (self.xScale.panByPx(-e.deltaX, r.plotWidth)) self._schedule(K.DIRTY_ALL);
      } else {
        var factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        var anchor = K.clamp(pt.x, r.plotLeft, r.plotLeft + r.plotWidth);
        if (self.xScale.zoomAtPx(factor, anchor, r.plotLeft, r.plotWidth)) self._schedule(K.DIRTY_ALL);
      }
    }, { passive: false });

    // Basic 2-finger pinch zoom for touchscreens
    pane.el.addEventListener('touchstart', function (e) {
      if (!self.xScale.interactive || e.touches.length !== 2) return;
      var rect = pane.el.getBoundingClientRect();
      var t0 = e.touches[0], t1 = e.touches[1];
      touches.pinchDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      touches.anchorX = ((t0.clientX + t1.clientX) / 2) - rect.left;
    }, { passive: true });
    pane.el.addEventListener('touchmove', function (e) {
      if (!self.xScale.interactive || e.touches.length !== 2 || !touches.pinchDist) return;
      e.preventDefault();
      var t0 = e.touches[0], t1 = e.touches[1];
      var dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      if (dist > 10) {
        var factor = dist / touches.pinchDist;
        touches.pinchDist = dist;
        if (self.xScale.zoomAtPx(factor, touches.anchorX, pane.rect.plotLeft, pane.rect.plotWidth)) {
          self._schedule(K.DIRTY_ALL);
        }
      }
    }, { passive: false });
    pane.el.addEventListener('touchend', function () { touches.pinchDist = 0; });
  };

  Chart.prototype._bindEvents = function () {
    var self = this;
    this._onDocClick = function (e) {
      if (self._layersPopover && !self._layersPopover.hidden && !self._layersPopover.contains(e.target) && !self._layersBtn.contains(e.target)) {
        self._layersPopover.hidden = true;
        self._layersBtn.classList.remove('is-active');
      }
    };
    document.addEventListener('click', this._onDocClick);

    this._onKeyDown = function (e) {
      if (e.key === 'Escape') {
        if (self.annotations.draft) {
          self.annotations.setTool('cursor');
          self._syncToolButtons();
          self._schedule(K.DIRTY_OVERLAY);
        } else if (self.root.classList.contains('is-fullscreen')) {
          self.toggleFullscreen(false);
        }
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && self.annotations.selectedId) {
        self.annotations.remove(self.annotations.selectedId);
        self._schedule(K.DIRTY_BASE);
      }
    };
    document.addEventListener('keydown', this._onKeyDown);

    this.ro = typeof ResizeObserver === 'function' ? new ResizeObserver(function () {
      self._schedule(K.DIRTY_ALL);
    }) : null;
    if (this.ro) this.ro.observe(this.root);

    this._io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(function (entries) {
      if (!entries || !entries[0]) return;
      if (entries[0].isIntersecting) {
        if (!self.pausedByUser) { self.paused = false; self.root.classList.remove('is-paused'); self._schedule(K.DIRTY_ALL); }
      } else {
        self.paused = true; self.root.classList.add('is-paused');
      }
    }, { threshold: 0.05 }) : null;
    if (this._io) this._io.observe(this.root);

    this._visibility = function () {
      if (document.hidden) { self.paused = true; self.root.classList.add('is-paused'); }
      else if (!self.pausedByUser) { self.paused = false; self.root.classList.remove('is-paused'); self._schedule(K.DIRTY_ALL); }
    };
    if (this.opts.pauseWhenHidden !== false) document.addEventListener('visibilitychange', this._visibility);

    // ThemeBridge: observe data-theme or class changes for instant canvas repaint
    if (typeof MutationObserver === 'function') {
      this._themeObserver = new MutationObserver(function () {
        self.theme = self._readTheme();
        self._schedule(K.DIRTY_ALL);
      });
      if (document.documentElement) this._themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
      if (document.body) this._themeObserver.observe(document.body, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    }
  };

  Chart.prototype._syncToolButtons = function () {
    if (!this.drawbarEl) return;
    var active = this.annotations.tool;
    this.drawbarEl.querySelectorAll('[data-k-chart-tool]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-k-chart-tool') === active);
    });
  };

  Chart.prototype._primarySeriesLength = function () {
    var maxL = this.labels.length;
    for (var i = 0; i < this.series.length; i++) {
      if (this.series[i].data && this.series[i].data.length > maxL) maxL = this.series[i].data.length;
    }
    return maxL;
  };

  Chart.prototype._syncDomainCount = function (fitIfAuto) {
    var count = this._primarySeriesLength();
    this.xScale.setCount(count);
    if (fitIfAuto && this.xScale.autoFit && this.panes[0]) {
      var w = this.panes[0].rect.plotWidth || (this.root.clientWidth || 720) - 70;
      this.xScale.fitContent(w, count);
    }
  };

  Chart.prototype._schedule = function (mask) {
    this.dirtyMask |= (mask || K.DIRTY_ALL);
    if (!this.frame && !this.destroyed) {
      this.frame = K.raf(this.flush.bind(this));
    }
  };

  Chart.prototype.flush = function () {
    this.frame = 0;
    if (this.destroyed) return;
    var hadPending = false;
    if (this.pending.length) {
      var batch = this.pending.splice(0);
      for (var i = 0; i < batch.length; i++) {
        if (batch[i]._barUpdate) this._applyBarUpdate(batch[i]._barUpdate);
        else this._insert(batch[i]);
      }
      hadPending = true;
      this._recomputeTransforms();
      this._syncDomainCount(this.xScale.autoFit);
      this.dirtyMask |= K.DIRTY_ALL;
    }
    if (!this.paused) {
      this.render(this.dirtyMask || K.DIRTY_ALL);
      if (hadPending && !this._crosshair) this._updateLegendOverlay(null);
    }
    this.dirtyMask = 0;
  };

  Chart.prototype._insert = function (p) {
    var time = p.time == null ? p.label : p.time;
    if (time != null) this.labels.push(time);
    var valsIn = Array.isArray(p.values) ? p.values : this.series.map(function (s) { return p.values && p.values[s.id]; });
    this.series.forEach(function (s, i) {
      if (s.isTransform) return;
      var raw = valsIn[i];
      if (raw && typeof raw === 'object') s.data.push(raw);
      else s.data.push(Number(raw) || 0);
    });
    this._trim();
  };

  Chart.prototype._applyBarUpdate = function (bar) {
    if (!bar || bar.time == null) return;
    var main = this.series[0];
    if (!main) return;
    var n = main.data.length;
    var last = n ? main.data[n - 1] : null;
    var lastTime = this.labels.length ? this.labels[this.labels.length - 1] : (last && last.time);
    if (last && lastTime === bar.time) {
      main.data[n - 1] = bar;
      if (this.volumeSeries && bar.volume != null) {
        this.volumeSeries.data[n - 1] = { value: bar.volume, color: bar.close >= bar.open ? this.theme.up : this.theme.down };
      }
    } else {
      this.labels.push(bar.time);
      main.data.push(bar);
      if (this.volumeSeries && bar.volume != null) {
        this.volumeSeries.data.push({ value: bar.volume, color: bar.close >= bar.open ? this.theme.up : this.theme.down });
      }
      this._trim();
    }
  };

  Chart.prototype._trim = function () {
    var count = this.labels.length;
    var cut = this.maxPoints ? Math.max(0, count - this.maxPoints) : 0;
    if (this.window && count) {
      var last = Number(this.labels[count - 1]);
      while (cut < count && last - Number(this.labels[cut]) > this.window) cut++;
    }
    if (cut) {
      this.labels.splice(0, cut);
      this.series.forEach(function (s) { if (!s.isTransform && s.data.length >= cut) s.data.splice(0, cut); });
    }
  };

  // v1 & v2 Data Mutation APIs
  Chart.prototype.push = function (p) {
    if (typeof p === 'number') p = { values: [p], time: Date.now() };
    this.pending.push(p || {});
    if (this.pending.length > this.maxPending) this.pending.splice(0, this.pending.length - this.maxPending);
    this._schedule(K.DIRTY_ALL);
    return this;
  };
  Chart.prototype.pushBatch = function (a) { for (var i = 0; i < (a || []).length; i++) this.push(a[i]); return this; };
  Chart.prototype.appendData = function (label, values) { return this.push({ label: label, values: values }); };

  Chart.prototype.setLabels = function (labels) {
    this.labels = (labels || []).slice();
    this._syncDomainCount(true);
    this._schedule(K.DIRTY_ALL);
    return this;
  };

  Chart.prototype.setMainData = function (bars) {
    var arr = (bars || []).slice();
    var main = this.series[0];
    if (!main) {
      main = { id: 'main', label: this.opts.symbol || 'Main', type: this.type, pane: 'main', yAxis: 'right', visible: true, zOrder: 'series', data: [] };
      this.series.unshift(main);
    }
    main.data = arr;
    this.labels = arr.map(function (b, idx) { return (b && b.time != null) ? b.time : (b && b.label != null ? b.label : idx); });
    if (arr.length && arr[0] && arr[0].volume != null) {
      if (!this.volumeSeries) {
        this._ensurePaneYAxis('main', 'overlay', { type: 'histogram' });
        this.volumeSeries = { id: 'volume', label: 'Volume', type: 'histogram', pane: 'main', yAxis: 'overlay', visible: true, zOrder: 'belowSeries', opacity: 0.45, data: [] };
        this.series.push(this.volumeSeries);
      }
      var upC = this.theme ? this.theme.up : '#10b981';
      var dnC = this.theme ? this.theme.down : '#ef4444';
      this.volumeSeries.data = arr.map(function (b) { return { value: b.volume || 0, color: (b.close >= b.open) ? upC : dnC }; });
    }
    this._recomputeTransforms();
    this._syncDomainCount(true);
    this._updateLegendOverlay(null);
    this._schedule(K.DIRTY_ALL);
    return this;
  };

  Chart.prototype.updateBar = function (bar) {
    this.pending.push({ _barUpdate: bar });
    this._schedule(K.DIRTY_ALL);
    return this;
  };

  Chart.prototype.addSeries = function (s) {
    if (!s || !s.id) throw new Error('Series id is required');
    var item = Object.assign({
      type: this.type,
      pane: 'main',
      yAxis: 'right',
      visible: true,
      zOrder: 'series',
      data: []
    }, s, { data: (s.data || []).slice() });
    this._ensurePaneYAxis(item.pane, item.yAxis, item);
    this.series.push(item);
    if (!this.labels.length && item.data.length && item.data[0] && item.data[0].time != null) {
      this.labels = item.data.map(function (pt) { return pt.time; });
    }
    this._syncDomainCount(this.xScale.autoFit);
    this._schedule(K.DIRTY_ALL);
    return this;
  };

  Chart.prototype.updateSeries = function (id, patch) {
    var s = this.series.find(function (x) { return x.id === id; });
    if (!s) return this;
    Object.assign(s, patch || {});
    if (patch && patch.data) s.data = patch.data.slice();
    this._recomputeTransforms();
    this._syncDomainCount(this.xScale.autoFit);
    this._schedule(K.DIRTY_ALL);
    return this;
  };

  Chart.prototype.removeSeries = function (id) {
    this.series = this.series.filter(function (s) { return s.id !== id; });
    this._schedule(K.DIRTY_ALL);
    return this;
  };

  Chart.prototype.updatePoint = function (id, index, value) {
    var s = this.series.find(function (x) { return x.id === id; });
    if (s && index >= 0) s.data[index] = (value && typeof value === 'object') ? value : (Number(value) || 0);
    this._recomputeTransforms();
    this._schedule(K.DIRTY_ALL);
    return this;
  };

  Chart.prototype.removeData = function (index) {
    if (index < 0 || index >= this.labels.length) return this;
    this.labels.splice(index, 1);
    this.series.forEach(function (s) { if (!s.isTransform) s.data.splice(index, 1); });
    this._recomputeTransforms();
    this._syncDomainCount(this.xScale.autoFit);
    this._schedule(K.DIRTY_ALL);
    return this;
  };

  Chart.prototype.clear = function () {
    this.labels.length = 0;
    this.series.forEach(function (s) { s.data.length = 0; });
    this.pending.length = 0;
    this._syncDomainCount(true);
    this._schedule(K.DIRTY_ALL);
    return this;
  };

  Chart.prototype.pause = function () { this.paused = true; this.pausedByUser = true; this.root.classList.add('is-paused'); return this; };
  Chart.prototype.resume = function () { this.paused = false; this.pausedByUser = false; this.root.classList.remove('is-paused'); this._schedule(K.DIRTY_ALL); return this; };

  // Multi-Pane, Multi-Layer & Transform APIs
  Chart.prototype.addPane = function (opts) {
    var pane = this._createPaneModel(opts || {});
    this._rebuildPaneDom();
    this._schedule(K.DIRTY_ALL);
    return pane;
  };

  Chart.prototype.removePane = function (id) {
    if (id === 'main' || this.panes.length <= 1) return this;
    this.panes = this.panes.filter(function (p) { return p.id !== id; });
    this._rebuildPaneDom();
    this._schedule(K.DIRTY_ALL);
    return this;
  };

  Chart.prototype.addLayer = function (layer) {
    if (!layer || !layer.id) throw new Error('Layer id is required');
    var item = Object.assign({ pane: 'main', zOrder: 'aboveSeries', visible: true, label: layer.id }, layer);
    this._layers.push(item);
    this._schedule(K.DIRTY_ALL);
    return item;
  };

  Chart.prototype.removeLayer = function (id) {
    this._layers = this._layers.filter(function (l) { return l.id !== id; });
    this.series = this.series.filter(function (s) { return s.id !== id; });
    this._refLines = this._refLines.filter(function (r) { return r.id !== id; });
    this._zones = this._zones.filter(function (z) { return z.id !== id; });
    this._schedule(K.DIRTY_ALL);
    return this;
  };

  Chart.prototype.setLayerVisible = function (id, visible) {
    var vis = Boolean(visible);
    this.series.forEach(function (s) { if (s.id === id) s.visible = vis; });
    this._layers.forEach(function (l) { if (l.id === id) l.visible = vis; });
    this._refLines.forEach(function (r) { if (r.id === id) r.visible = vis; });
    this._zones.forEach(function (z) { if (z.id === id) z.visible = vis; });
    this._transforms.forEach(function (tr) {
      if (tr.id === id) tr.seriesIds.forEach(function (sid) {
        var s = this.series.find(function (x) { return x.id === sid; });
        if (s) s.visible = vis;
      }, this);
    }, this);
    this._schedule(K.DIRTY_ALL);
    return this;
  };

  Chart.prototype.getLayers = function () {
    var list = [];
    this.series.forEach(function (s, idx) {
      list.push({ id: s.id, label: s.label || s.id, kind: s.isTransform ? 'indicator' : s.type, visible: s.visible !== false, color: s.color || this.theme.palette[idx % this.theme.palette.length] });
    }, this);
    this._zones.forEach(function (z) {
      list.push({ id: z.id, label: z.label || z.id, kind: 'zone', visible: z.visible !== false, color: z.color || this.theme.zone });
    }, this);
    this._refLines.forEach(function (r) {
      list.push({ id: r.id, label: r.label || r.title || r.id, kind: 'ref', visible: r.visible !== false, color: r.color || this.theme.palette[1] });
    }, this);
    this._layers.forEach(function (l) {
      list.push({ id: l.id, label: l.label || l.id, kind: 'layer', visible: l.visible !== false, color: l.color || this.theme.palette[3] });
    }, this);
    return list;
  };

  Chart.prototype.addReferenceLine = function (opts) {
    var item = Object.assign({ id: 'ref-' + (this._seq++), pane: 'main', yAxis: 'right', visible: true, style: 'dashed' }, opts);
    this._refLines.push(item);
    this._schedule(K.DIRTY_BASE);
    return item;
  };

  Chart.prototype.removeReferenceLine = function (id) {
    this._refLines = this._refLines.filter(function (r) { return r.id !== id; });
    this._schedule(K.DIRTY_BASE);
    return this;
  };

  Chart.prototype.addZone = function (opts) {
    var item = Object.assign({ id: 'zone-' + (this._seq++), pane: 'main', yAxis: 'right', visible: true }, opts);
    this._zones.push(item);
    this._schedule(K.DIRTY_BASE);
    return item;
  };

  Chart.prototype.removeZone = function (id) {
    this._zones = this._zones.filter(function (z) { return z.id !== id; });
    this._schedule(K.DIRTY_BASE);
    return this;
  };

  Chart.prototype.setMarkers = function (seriesId, markers) {
    var s = typeof seriesId === 'string' ? this.series.find(function (x) { return x.id === seriesId; }) : this.series[0];
    var list = Array.isArray(seriesId) ? seriesId : (markers || []);
    if (!s) return this;
    var labelMap = {};
    for (var i = 0; i < this.labels.length; i++) labelMap[String(this.labels[i])] = i;
    s.markers = list.map(function (m) {
      var idx = m.index != null ? m.index : labelMap[String(m.time)];
      return Object.assign({}, m, { index: idx });
    });
    this._schedule(K.DIRTY_BASE);
    return this;
  };

  Chart.prototype.addTransform = function (type, opts) {
    opts = opts || {};
    var id = opts.id || (type + '-' + (this._seq++));
    var sourceId = opts.sourceId || (this.series[0] && this.series[0].id);
    var paneId = opts.pane || ((type === 'rsi' || type === 'macd') ? id : 'main');
    if ((type === 'rsi' || type === 'macd') && !this.panes.some(function (p) { return p.id === paneId; })) {
      this._createPaneModel({
        id: paneId,
        label: type.toUpperCase(),
        weight: opts.weight || 0.28,
        yAxes: { right: type === 'rsi' ? { min: 0, max: 100, precision: 0 } : { precision: 2 } }
      });
      this._rebuildPaneDom();
    }
    var tr = { id: id, type: type, opts: opts, sourceId: sourceId, paneId: paneId, seriesIds: [] };
    if (type === 'envelope' || type === 'bollinger') {
      var col = opts.color || '#a78bfa';
      var sUpper = { id: id + '-upper', label: 'BB Upper', type: 'line', pane: paneId, yAxis: 'right', color: col, lineWidth: 1, zOrder: 'aboveSeries', isTransform: true, showPoints: false, data: [] };
      var sMid = { id: id + '-mid', label: 'BB Mid', type: 'line', pane: paneId, yAxis: 'right', color: K.withAlpha(col, 0.7), lineWidth: 1, lineStyle: 'dashed', zOrder: 'aboveSeries', isTransform: true, showPoints: false, data: [] };
      var sLower = { id: id + '-lower', label: 'BB Lower', type: 'line', pane: paneId, yAxis: 'right', color: col, lineWidth: 1, zOrder: 'aboveSeries', isTransform: true, showPoints: false, data: [] };
      this.series.push(sUpper, sMid, sLower);
      tr.seriesIds = [sUpper.id, sMid.id, sLower.id];
    } else if (type === 'macd') {
      var sHist = { id: id + '-hist', label: 'MACD Hist', type: 'histogram', pane: paneId, yAxis: 'right', color: '#38bdf8', negativeColor: '#ef4444', zOrder: 'belowSeries', isTransform: true, data: [] };
      var sMacd = { id: id + '-macd', label: 'MACD', type: 'line', pane: paneId, yAxis: 'right', color: '#38bdf8', lineWidth: 1.5, zOrder: 'series', isTransform: true, showPoints: false, data: [] };
      var sSig = { id: id + '-sig', label: 'Signal', type: 'line', pane: paneId, yAxis: 'right', color: '#f59e0b', lineWidth: 1.5, zOrder: 'aboveSeries', isTransform: true, showPoints: false, data: [] };
      this.series.push(sHist, sMacd, sSig);
      tr.seriesIds = [sHist.id, sMacd.id, sSig.id];
    } else {
      var period = opts.period || 14;
      var lineCol = opts.color || (type === 'rsi' ? '#a78bfa' : '#f59e0b');
      var sLine = { id: id, label: (opts.label || type.toUpperCase() + '(' + period + ')'), type: 'line', pane: paneId, yAxis: 'right', color: lineCol, lineWidth: opts.lineWidth || 1.6, zOrder: 'aboveSeries', isTransform: true, showPoints: false, data: [] };
      this.series.push(sLine);
      tr.seriesIds = [sLine.id];
      if (type === 'rsi') {
        this.addReferenceLine({ id: id + '-ob', pane: paneId, value: 70, color: 'rgba(239,68,68,0.6)', style: 'dashed', label: '70' });
        this.addReferenceLine({ id: id + '-os', pane: paneId, value: 30, color: 'rgba(16,185,129,0.6)', style: 'dashed', label: '30' });
      }
    }
    this._transforms.push(tr);
    this._recomputeTransforms();
    this._schedule(K.DIRTY_ALL);
    return tr;
  };
  Chart.prototype.addIndicator = Chart.prototype.addTransform;

  Chart.prototype._recomputeTransforms = function () {
    for (var i = 0; i < this._transforms.length; i++) {
      var tr = this._transforms[i];
      var srcSeries = this.series.find(function (s) { return s.id === tr.sourceId; }) || this.series[0];
      if (!srcSeries) continue;
      var data = srcSeries.data || [];
      if (tr.type === 'sma') {
        var s1 = this.series.find(function (s) { return s.id === tr.seriesIds[0]; });
        if (s1) s1.data = K.transforms.sma(data, tr.opts.period || 20);
      } else if (tr.type === 'ema') {
        var s2 = this.series.find(function (s) { return s.id === tr.seriesIds[0]; });
        if (s2) s2.data = K.transforms.ema(data, tr.opts.period || 20);
      } else if (tr.type === 'envelope' || tr.type === 'bollinger') {
        var env = K.transforms.envelope(data, tr.opts.period || 20, tr.opts.stdDev || 2);
        var su = this.series.find(function (s) { return s.id === tr.seriesIds[0]; });
        var sm = this.series.find(function (s) { return s.id === tr.seriesIds[1]; });
        var sl = this.series.find(function (s) { return s.id === tr.seriesIds[2]; });
        if (su) su.data = env.upper;
        if (sm) sm.data = env.middle;
        if (sl) sl.data = env.lower;
      } else if (tr.type === 'rsi') {
        var sr = this.series.find(function (s) { return s.id === tr.seriesIds[0]; });
        if (sr) sr.data = K.transforms.rsi(data, tr.opts.period || 14);
      } else if (tr.type === 'macd') {
        var mc = K.transforms.macd(data, tr.opts.fast || 12, tr.opts.slow || 26, tr.opts.signal || 9);
        var sh = this.series.find(function (s) { return s.id === tr.seriesIds[0]; });
        var smc = this.series.find(function (s) { return s.id === tr.seriesIds[1]; });
        var ssg = this.series.find(function (s) { return s.id === tr.seriesIds[2]; });
        if (sh) sh.data = mc.histogram;
        if (smc) smc.data = mc.macd;
        if (ssg) ssg.data = mc.signal;
      }
    }
  };

  Chart.prototype.setChartType = function (newType) {
    this.type = newType;
    if (this.series[0]) this.series[0].type = newType;
    this._schedule(K.DIRTY_ALL);
    return this;
  };

  Chart.prototype.setScaleMode = function (mode, yAxisId) {
    var pane = this.panes[0];
    var ys = pane && pane.yScales[yAxisId || 'right'];
    if (ys) {
      ys.mode = mode;
      ys.resetAutoScale();
      this._schedule(K.DIRTY_ALL);
    }
    return this;
  };

  Chart.prototype.setTool = function (toolName) {
    this.annotations.setTool(toolName);
    this._syncToolButtons();
    this._schedule(K.DIRTY_OVERLAY);
    return this;
  };

  Chart.prototype.clearAnnotations = function () {
    this.annotations.clear();
    this._schedule(K.DIRTY_ALL);
    return this;
  };

  Chart.prototype.domainScale = function () {
    var self = this;
    return {
      fitContent: function () {
        var w = (self.panes[0] && self.panes[0].rect.plotWidth) || 600;
        self.xScale.autoFit = true;
        self.xScale.fitContent(w, self._primarySeriesLength());
        self._schedule(K.DIRTY_ALL);
      },
      scrollToRealTime: function (offset) {
        self.xScale.scrollToRealTime(offset);
        self._schedule(K.DIRTY_ALL);
      },
      visibleRange: function () {
        var r = self.panes[0] ? self.panes[0].rect : { plotLeft: 0, plotWidth: 600 };
        return self.xScale.visibleRange(r.plotLeft, r.plotWidth);
      },
      zoom: function (factor) {
        var r = self.panes[0] ? self.panes[0].rect : { plotLeft: 0, plotWidth: 600 };
        self.xScale.zoomAtPx(factor, r.plotLeft + r.plotWidth / 2, r.plotLeft, r.plotWidth);
        self._schedule(K.DIRTY_ALL);
      },
      pan: function (dx) {
        var r = self.panes[0] ? self.panes[0].rect : { plotLeft: 0, plotWidth: 600 };
        self.xScale.panByPx(dx, r.plotWidth);
        self._schedule(K.DIRTY_ALL);
      }
    };
  };
  Chart.prototype.timeScale = Chart.prototype.domainScale;

  Chart.prototype.toDataURL = function (mimeType) {
    if (!this.panes.length || typeof document === 'undefined') return '';
    var dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    var totalW = 0, totalH = 0;
    this.panes.forEach(function (p) {
      totalW = Math.max(totalW, p.rect.width || 600);
      totalH += (p.rect.height || 300);
    });
    var out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(totalW * dpr));
    out.height = Math.max(1, Math.round(totalH * dpr));
    var ctx = out.getContext && out.getContext('2d');
    if (!ctx) return out.toDataURL ? out.toDataURL(mimeType || 'image/png') : 'data:image/png;base64,';
    ctx.fillStyle = this.theme.bg;
    ctx.fillRect(0, 0, out.width, out.height);
    var y = 0;
    this.panes.forEach(function (p) {
      if (p.baseCanvas) {
        ctx.drawImage(p.baseCanvas, 0, y);
        y += p.baseCanvas.height || Math.round((p.rect.height || 300) * dpr);
      }
    });
    return out.toDataURL ? out.toDataURL(mimeType || 'image/png') : 'data:image/png;base64,';
  };

  Chart.prototype.downloadPng = function (filename) {
    var url = this.toDataURL('image/png');
    if (!url || typeof document === 'undefined') return this;
    var a = document.createElement('a');
    a.href = url;
    a.download = filename || 'kaui-chart.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return this;
  };

  Chart.prototype.toggleFullscreen = function (force) {
    var next = force !== undefined ? Boolean(force) : !this.root.classList.contains('is-fullscreen');
    this.root.classList.toggle('is-fullscreen', next);
    this._schedule(K.DIRTY_ALL);
    return next;
  };

  // Internal layout, range calculation & dual-canvas rendering
  Chart.prototype._resizeCanvas = function (canvas, ctx, w, h, dpr) {
    var pw = Math.max(1, Math.round(w * dpr));
    var ph = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    if (ctx && ctx.setTransform) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  Chart.prototype._makeView = function (pane) {
    var r = pane.rect;
    var self = this;
    var vis = this.xScale.visibleRange(r.plotLeft, r.plotWidth);
    return {
      root: this.root,
      plotLeft: r.plotLeft,
      plotTop: r.plotTop,
      plotWidth: r.plotWidth,
      plotHeight: r.plotHeight,
      dpr: r.dpr || 1,
      xScale: this.xScale,
      domainCount: this._primarySeriesLength(),
      domainValues: this.labels,
      barSpacing: this.xScale.barSpacing,
      visibleFrom: vis.from,
      visibleTo: vis.to,
      theme: this.theme,
      xToPx: function (idx) { return self.xScale.indexToX(idx, r.plotLeft, r.plotWidth); },
      pxToX: function (x) { return self.xScale.xToIndex(x, r.plotLeft, r.plotWidth); },
      yToPx: function (val, yAxisId) {
        var ys = pane.yScales[yAxisId || 'right'] || pane.yScales.right;
        return ys.valueToY(val, r.plotTop, r.plotHeight);
      },
      pxToY: function (y, yAxisId) {
        var ys = pane.yScales[yAxisId || 'right'] || pane.yScales.right;
        return ys.yToValue(y, r.plotTop, r.plotHeight);
      }
    };
  };

  Chart.prototype._computePaneValueRanges = function (pane, vis) {
    var self = this;
    Object.keys(pane.yScales).forEach(function (axisId) {
      var ys = pane.yScales[axisId];
      if (!ys.autoScale) return;
      var min = Infinity, max = -Infinity, baseVal = null, includeZero = ys.includeZero;
      self.series.forEach(function (s) {
        if (s.visible === false || (s.pane || 'main') !== pane.id || (s.yAxis || 'right') !== axisId) return;
        if (s.type === 'bar' || s.type === 'histogram') includeZero = true;
        var data = s.data || [];
        var from = Math.max(0, vis.from);
        var to = Math.min(data.length - 1, vis.to);
        if (s.stacked) {
          for (var idx = from; idx <= to; idx++) {
            var pv = K.renderers.getPointValue(data[idx]);
            if (pv != null) {
              if (baseVal == null) baseVal = pv;
              if (pv < min) min = pv;
            }
          }
          return;
        }
        for (var i = from; i <= to; i++) {
          var pt = data[i];
          if (pt == null) continue;
          if (typeof pt === 'object' && pt.low != null && pt.high != null) {
            if (baseVal == null) baseVal = pt.close != null ? pt.close : (pt.low + pt.high) / 2;
            if (pt.low < min) min = Number(pt.low);
            if (pt.high > max) max = Number(pt.high);
          } else if (typeof pt === 'object' && pt.min != null && pt.max != null) {
            if (pt.min < min) min = Number(pt.min);
            if (pt.max > max) max = Number(pt.max);
          } else {
            var v = K.renderers.getPointValue(pt);
            if (v != null && Number.isFinite(v)) {
              if (baseVal == null) baseVal = v;
              if (v < min) min = v;
              if (v > max) max = v;
            }
          }
        }
      });

      // Handle stacked bar totals for accurate auto-range
      var stackedGroups = self.series.filter(function (s) {
        return s.visible !== false && (s.pane || 'main') === pane.id && (s.yAxis || 'right') === axisId && s.type === 'bar' && s.stacked;
      });
      if (stackedGroups.length) {
        for (var k = Math.max(0, vis.from); k <= vis.to; k++) {
          var pos = 0, neg = 0;
          stackedGroups.forEach(function (sg) {
            var sv = K.renderers.getPointValue(sg.data[k]) || 0;
            if (sv >= 0) pos += sv; else neg += sv;
          });
          if (pos > max) max = pos;
          if (neg < min) min = neg;
        }
      }

      if (ys.includeZero !== includeZero && ys.fixedMin == null) ys.includeZero = includeZero;
      if (!Number.isFinite(min) || !Number.isFinite(max)) { min = 0; max = 100; }
      ys.computeRange(min, max, baseVal);
    });
  };

  Chart.prototype.render = function (mask) {
    if (this.destroyed) return;
    mask = mask || K.DIRTY_ALL;
    var hasData = this._primarySeriesLength() > 0;
    if (!hasData && this.type !== 'donut' && this.type !== 'pie') {
      if (this.emptyEl) this.emptyEl.hidden = false;
      if (this.panesEl) this.panesEl.hidden = true;
      return;
    }
    if (this.emptyEl) this.emptyEl.hidden = true;
    if (this.panesEl) this.panesEl.hidden = false;

    var dpr = (typeof window !== 'undefined' && window.devicePixelRatio) ? Math.min(3, window.devicePixelRatio) : 1;
    var isDonut = this.type === 'donut' || this.type === 'pie';

    for (var pIdx = 0; pIdx < this.panes.length; pIdx++) {
      var pane = this.panes[pIdx];
      if (!pane.el || !pane.baseCtx) continue;
      var box = pane.el.getBoundingClientRect ? pane.el.getBoundingClientRect() : { width: 0, height: 0 };
      var w = box.width || pane.el.clientWidth || 0;
      var h = box.height || pane.el.clientHeight || 0;
      if (w <= 0 || h <= 0) continue;

      var isLastPane = pIdx === this.panes.length - 1;
      var approxH = Math.max(20, h - 12 - (isLastPane && !isDonut ? 26 : 6));
      var approxW = Math.max(20, w - (pane.yScales.left ? 68 : 12) - (pane.yScales.right ? 76 : 12));
      if (pIdx === 0 && this.xScale.autoFit && !isDonut) {
        this.xScale.fitContent(approxW, this._primarySeriesLength());
      }
      if (!isDonut) {
        var preVis = this.xScale.visibleRange(pane.yScales.left ? 68 : 12, approxW);
        this._computePaneValueRanges(pane, preVis);
      }
      var leftW = 12;
      if (pane.yScales.left && !isDonut) {
        var lt = pane.yScales.left.ticks(12, approxH);
        pane.baseCtx.font = '600 11px ' + this.theme.fontSans;
        var lMax = lt.reduce(function (m, t) { return Math.max(m, pane.baseCtx.measureText(t.label).width); }, 36);
        leftW = Math.round(K.clamp(lMax + 18, 54, 96));
      }
      var rightW = 12;
      if (pane.yScales.right && !isDonut) {
        var rt = pane.yScales.right.ticks(12, approxH);
        pane.baseCtx.font = '600 11px ' + this.theme.fontSans;
        var rMax = rt.reduce(function (m, t) { return Math.max(m, pane.baseCtx.measureText(t.label).width); }, 42);
        rightW = Math.round(K.clamp(rMax + 22, 64, 108));
      }
      var bottomH = isLastPane && !isDonut ? 26 : 6;
      var topPad = 12;
      pane.rect = {
        width: w, height: h, dpr: dpr,
        leftAxisW: leftW, rightAxisW: rightW, bottomAxisH: bottomH,
        plotLeft: leftW, plotTop: topPad,
        plotWidth: Math.max(20, w - leftW - rightW),
        plotHeight: Math.max(20, h - topPad - bottomH)
      };

      if (pIdx === 0 && this.xScale.autoFit && !isDonut) {
        this.xScale.fitContent(pane.rect.plotWidth, this._primarySeriesLength());
      }

      if (mask & K.DIRTY_BASE) {
        this._resizeCanvas(pane.baseCanvas, pane.baseCtx, w, h, dpr);
        if (isDonut) {
          this._donutHit = K.renderers.drawDonutChart(pane.baseCtx, w, h, this.series[0], this.labels, this.theme, this.theme.palette, this._donutHover, this.type === 'pie');
        } else {
          this._renderPaneBase(pane, isLastPane);
        }
      }
      if (!isDonut && (mask & K.DIRTY_OVERLAY) && pane.overlayCtx) {
        this._resizeCanvas(pane.overlayCanvas, pane.overlayCtx, w, h, dpr);
        this._renderPaneOverlay(pane, isLastPane);
      } else if (isDonut && pane.overlayCtx) {
        this._resizeCanvas(pane.overlayCanvas, pane.overlayCtx, w, h, dpr);
        pane.overlayCtx.clearRect(0, 0, w, h);
      }
    }
  };

  Chart.prototype._buildXTicks = function (view) {
    var count = view.domainCount;
    if (count <= 0) return [];
    var spanMs = 0;
    if (this.xScale.type === 'time' && count > 1) {
      var t0 = K.normalizeTimeMs(this.labels[view.visibleFrom]);
      var t1 = K.normalizeTimeMs(this.labels[view.visibleTo]);
      if (!Number.isNaN(t0) && !Number.isNaN(t1)) spanMs = Math.abs(t1 - t0);
    }
    var maxLabels = Math.max(2, Math.floor(view.plotWidth / 85));
    var visSpan = Math.max(1, view.visibleTo - view.visibleFrom);
    var step = Math.max(1, Math.ceil(visSpan / maxLabels));
    var out = [];
    for (var i = view.visibleFrom; i <= view.visibleTo; i += step) {
      var lblVal = this.labels[i] != null ? this.labels[i] : i;
      out.push({
        index: i,
        x: view.xToPx(i),
        label: K.formatDomain(lblVal, this.xScale.type, spanMs, false)
      });
    }
    return out;
  };

  Chart.prototype._renderPaneBase = function (pane, isLastPane) {
    var ctx = pane.baseCtx;
    var r = pane.rect;
    var view = this._makeView(pane);
    this._computePaneValueRanges(pane, { from: view.visibleFrom, to: view.visibleTo });

    var primaryY = pane.yScales.right || pane.yScales.left;
    var rightTicks = pane.yScales.right ? pane.yScales.right.ticks(r.plotTop, r.plotHeight) : null;
    var leftTicks = pane.yScales.left ? pane.yScales.left.ticks(r.plotTop, r.plotHeight) : null;
    var xTicks = this._buildXTicks(view);

    // Z-Order 1: Background
    K.renderers.drawBackground(ctx, r.width, r.height, this.theme, pane.id === 'main' ? this.opts.watermark : null);
    this._runCustomLayers(ctx, pane.id, 'background', view);

    // Z-Order 2: Grid
    K.renderers.drawGrid(ctx, view, rightTicks || leftTicks || [], xTicks);
    this._runCustomLayers(ctx, pane.id, 'grid', view);

    // Clip to plot area for series, zones, reference lines & annotations
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.plotLeft, r.plotTop, r.plotWidth, r.plotHeight);
    ctx.clip();

    // Z-Order 3: belowSeries (Zones + belowSeries series + custom layers)
    var paneZones = this._zones.filter(function (z) { return (z.pane || 'main') === pane.id; });
    K.renderers.drawZones(ctx, view, paneZones, pane.yScales, this.theme);
    this._drawPaneSeriesByOrder(ctx, pane, view, 'belowSeries');
    this._runCustomLayers(ctx, pane.id, 'belowSeries', view);

    // Z-Order 4: series
    this._drawPaneSeriesByOrder(ctx, pane, view, 'series');
    this._runCustomLayers(ctx, pane.id, 'series', view);

    // Z-Order 5: aboveSeries (indicators/overlays + markers + reference lines)
    this._drawPaneSeriesByOrder(ctx, pane, view, 'aboveSeries');
    this._runCustomLayers(ctx, pane.id, 'aboveSeries', view);
    var paneRefs = this._refLines.filter(function (rl) { return (rl.pane || 'main') === pane.id; });
    K.renderers.drawReferenceLines(ctx, view, paneRefs, pane.yScales, this.theme);

    // Z-Order 6: annotations
    this.annotations.drawPane(ctx, pane.id, view, pane.yScales, false, r.rightAxisW);
    this._runCustomLayers(ctx, pane.id, 'annotations', view);
    ctx.restore();

    // Axes & Live Last Value badge (drawn outside plot clip)
    var lastInfo = null;
    var mainS = this.series.find(function (s) { return s.visible !== false && (s.pane || 'main') === pane.id && (s.yAxis || 'right') === 'right' && !s.isTransform; });
    if (mainS && mainS.data && mainS.data.length && (this.opts.lastPriceLine !== false) && (mainS.type === 'candlestick' || mainS.type === 'hollow' || mainS.type === 'ohlc' || mainS.type === 'area' || mainS.type === 'baseline' || this.xScale.interactive)) {
      var lastPt = mainS.data[mainS.data.length - 1];
      var lastV = K.renderers.getPointValue(lastPt);
      if (lastV != null && primaryY) {
        var isUp = (lastPt && lastPt.open != null) ? (lastPt.close >= lastPt.open) : true;
        var badgeCol = (lastPt && lastPt.open != null) ? (isUp ? this.theme.up : this.theme.down) : K.resolveCssColor(this.root, mainS.color, this.theme.palette[0]);
        lastInfo = {
          y: primaryY.valueToY(lastV, r.plotTop, r.plotHeight),
          label: primaryY.format(lastV),
          color: badgeCol
        };
      }
    }
    K.renderers.drawAxes(ctx, view, leftTicks, rightTicks, isLastPane ? xTicks : [], lastInfo, r.leftAxisW, r.rightAxisW, isLastPane ? r.bottomAxisH : 0);
  };

  Chart.prototype._drawPaneSeriesByOrder = function (ctx, pane, view, order) {
    var self = this;
    var matching = this.series.filter(function (s) {
      return s.visible !== false && (s.pane || 'main') === pane.id && (s.zOrder || 'series') === order;
    });
    var barGroup = matching.filter(function (s) { return s.type === 'bar'; });
    if (barGroup.length) {
      K.renderers.drawBarGroup(ctx, view, barGroup, pane.yScales, this.theme, this.theme.palette);
    }
    matching.forEach(function (s, idx) {
      if (s.type === 'bar') return;
      var ys = pane.yScales[s.yAxis || 'right'] || pane.yScales.right;
      var col = K.resolveCssColor(self.root, s.color, self.theme.palette[idx % self.theme.palette.length]);
      if (s.type === 'candlestick' || s.type === 'hollow' || s.type === 'ohlc') {
        K.renderers.drawCandlestickSeries(ctx, view, s, ys, self.theme);
      } else if (s.type === 'area') {
        K.renderers.drawLineSeries(ctx, view, s, ys, col, true);
      } else if (s.type === 'baseline') {
        K.renderers.drawBaselineSeries(ctx, view, s, ys, self.theme);
      } else if (s.type === 'range' || s.type === 'band') {
        K.renderers.drawRangeSeries(ctx, view, s, ys, col);
      } else if (s.type === 'histogram') {
        K.renderers.drawHistogramSeries(ctx, view, s, ys, col, self.theme);
      } else if (s.type === 'scatter') {
        K.renderers.drawScatterSeries(ctx, view, s, ys, col);
      } else {
        K.renderers.drawLineSeries(ctx, view, s, ys, col, false);
      }
      if (s.markers && s.markers.length) {
        K.renderers.drawMarkers(ctx, view, s, ys, self.theme);
      }
    });
  };

  Chart.prototype._runCustomLayers = function (ctx, paneId, zOrder, view) {
    for (var i = 0; i < this._layers.length; i++) {
      var ly = this._layers[i];
      if (ly.visible === false || (ly.pane || 'main') !== paneId || (ly.zOrder || 'aboveSeries') !== zOrder) continue;
      if (typeof ly.draw === 'function') {
        ctx.save();
        ly.draw(ctx, view);
        ctx.restore();
      }
    }
  };

  Chart.prototype._renderPaneOverlay = function (pane, isLastPane) {
    var ctx = pane.overlayCtx;
    var r = pane.rect;
    ctx.clearRect(0, 0, r.width, r.height);
    var view = this._makeView(pane);

    ctx.save();
    ctx.beginPath();
    ctx.rect(r.plotLeft, r.plotTop, r.plotWidth, r.plotHeight);
    ctx.clip();
    if (this.annotations.draft && this.annotations.draft.paneId === pane.id) {
      this.annotations.drawPane(ctx, pane.id, view, pane.yScales, true, r.rightAxisW);
    }
    this._runCustomLayers(ctx, pane.id, 'overlay', view);
    ctx.restore();

    if (this._crosshair) {
      var idx = this._crosshair.index;
      var activePane = this._crosshair.paneId === pane.id;
      var x = this.xScale.indexToX(idx, r.plotLeft, r.plotWidth);
      var chInfo = {
        index: idx,
        x: x,
        y: this._crosshair.y,
        activePane: activePane,
        rightLabel: activePane && pane.yScales.right ? pane.yScales.right.format(pane.yScales.right.yToValue(this._crosshair.y, r.plotTop, r.plotHeight)) : '',
        leftLabel: activePane && pane.yScales.left ? pane.yScales.left.format(pane.yScales.left.yToValue(this._crosshair.y, r.plotTop, r.plotHeight)) : '',
        xLabel: isLastPane ? K.formatDomain(this.labels[idx] != null ? this.labels[idx] : idx, this.xScale.type, 0, true) : ''
      };
      if (activePane) {
        var primary = this.series.find(function (s) { return s.visible !== false && (s.pane || 'main') === pane.id && !s.isTransform; });
        if (primary && primary.data[idx] != null) {
          var mv = K.renderers.getPointValue(primary.data[idx]);
          if (mv != null) {
            var pys = pane.yScales[primary.yAxis || 'right'] || pane.yScales.right;
            chInfo.magnetY = pys.valueToY(mv, r.plotTop, r.plotHeight);
            chInfo.magnetColor = K.resolveCssColor(this.root, primary.color, this.theme.palette[0]);
            if (this.opts.crosshairMagnet) chInfo.y = chInfo.magnetY;
          }
        }
      }
      K.renderers.drawCrosshair(ctx, view, chInfo, r.rightAxisW, r.leftAxisW, isLastPane ? r.bottomAxisH : 0);
    }
  };

  Chart.prototype._handleDonutMove = function (px, py, pane) {
    if (!this._donutHit) return;
    var hit = this._donutHit;
    var dx = px - hit.cx, dy = py - hit.cy;
    var dist = Math.hypot(dx, dy);
    var next = -1;
    if (dist >= hit.innerR && dist <= hit.outerR + 8) {
      var ang = Math.atan2(dy, dx);
      if (ang < -Math.PI / 2) ang += Math.PI * 2;
      var cur = -Math.PI / 2;
      var total = hit.items.reduce(function (s, it) { return s + it.val; }, 0) || 1;
      for (var i = 0; i < hit.items.length; i++) {
        var slice = (hit.items[i].val / total) * Math.PI * 2;
        if (ang >= cur && ang <= cur + slice) { next = i; break; }
        cur += slice;
      }
    }
    if (next !== this._donutHover) {
      this._donutHover = next;
      this._schedule(K.DIRTY_BASE);
    }
    if (next >= 0 && this.tip) {
      this.tip.textContent = hit.items[next].label;
      this.tip.hidden = false;
      this.tip.style.left = Math.min((pane.rect.width || 300) - 130, Math.max(8, px + 12)) + 'px';
      this.tip.style.top = Math.max(8, py - 32) + 'px';
    } else if (this.tip) {
      this.tip.hidden = true;
    }
  };

  Chart.prototype._updateLegendOverlay = function (idx) {
    if (!this.legendEl) return;
    var i = idx != null ? idx : Math.max(0, this._primarySeriesLength() - 1);
    var main = this.series[0];
    if (!main || !main.data || !main.data.length) { this.legendEl.replaceChildren(); return; }
    var pt = main.data[i];
    if (pt == null) return;
    var ys = this.panes[0] && (this.panes[0].yScales.right || this.panes[0].yScales.left);
    var row = makeEl('div', 'k-chart__legend-row');
    if (typeof pt === 'object' && pt.open != null) {
      var diff = pt.close - pt.open;
      var pct = pt.open ? (diff / pt.open) * 100 : 0;
      var cls = diff >= 0 ? 'k-chart__legend-delta k-chart__legend-delta--up' : 'k-chart__legend-delta k-chart__legend-delta--down';
      row.innerHTML =
        '<span class="k-chart__legend-name">' + (this.opts.symbol || main.label || 'Price') + '</span>' +
        '<span class="k-chart__legend-val">O ' + ys.format(pt.open) + '</span>' +
        '<span class="k-chart__legend-val">H ' + ys.format(pt.high) + '</span>' +
        '<span class="k-chart__legend-val">L ' + ys.format(pt.low) + '</span>' +
        '<span class="k-chart__legend-val">C ' + ys.format(pt.close) + '</span>' +
        '<span class="' + cls + '">' + (diff >= 0 ? '+' : '') + pct.toFixed(2) + '%</span>' +
        (pt.volume != null ? '<span class="k-chart__legend-val">Vol ' + K.formatValue(pt.volume, { compact: true }) + '</span>' : '');
    } else {
      var parts = [];
      this.series.forEach(function (s, si) {
        if (s.visible === false || !s.data || s.data[i] == null) return;
        var p = s.data[i];
        var txt = (p && p.low != null && p.high != null)
          ? (ys.format(p.low) + '–' + ys.format(p.high))
          : K.formatValue(K.renderers.getPointValue(p), { precision: 2 });
        var col = K.resolveCssColor(this.root, s.color, this.theme.palette[si % this.theme.palette.length]);
        parts.push('<span class="k-chart__legend-val"><i class="k-chart__legend-dot" style="background:' + col + '"></i>' + (s.label || s.id) + ': ' + txt + '</span>');
      }, this);
      row.innerHTML = parts.join('');
    }
    this.legendEl.replaceChildren(row);
  };

  Chart.prototype._updateTooltip = function (idx, px, py, pane) {
    if (!this.tip || this.opts.legend || this.opts.tooltip === false) {
      if (this.tip) this.tip.hidden = true;
      return;
    }
    var lines = [K.formatDomain(this.labels[idx] != null ? this.labels[idx] : idx, this.xScale.type, 0, true)];
    this.series.forEach(function (s) {
      if (s.visible === false || !s.data || s.data[idx] == null) return;
      var pt = s.data[idx];
      if (typeof pt === 'object' && pt.open != null) {
        lines.push((s.label || s.id) + ': O ' + pt.open + ' H ' + pt.high + ' L ' + pt.low + ' C ' + pt.close);
      } else if (typeof pt === 'object' && pt.low != null && pt.high != null) {
        lines.push((s.label || s.id) + ': ' + pt.low + ' .. ' + pt.high);
      } else {
        lines.push((s.label || s.id) + ': ' + K.renderers.getPointValue(pt));
      }
    });
    this.tip.textContent = lines.join('\n');
    this.tip.hidden = false;
    var maxLeft = Math.max(8, (pane.rect.width || 400) - 150);
    this.tip.style.left = K.clamp(px + 14, 8, maxLeft) + 'px';
    this.tip.style.top = Math.max(8, py - 42) + 'px';
  };

  Chart.prototype.destroy = function () {
    this.destroyed = true;
    if (this.frame) K.caf(this.frame);
    if (this._inertiaFrame) K.caf(this._inertiaFrame);
    if (this.ro) this.ro.disconnect();
    if (this._io) this._io.disconnect();
    if (this._themeObserver) this._themeObserver.disconnect();
    if (this._visibility) document.removeEventListener('visibilitychange', this._visibility);
    if (this._onDocClick) document.removeEventListener('click', this._onDocClick);
    if (this._onKeyDown) document.removeEventListener('keydown', this._onKeyDown);
    this.root.replaceChildren();
  };

  function create(target, opts) { return new Chart(target, opts); }
  global.KauiChart = {
    version: '2.0.0',
    create: create,
    mount: create,
    transforms: K.transforms,
    _internals: K
  };
})(typeof window !== 'undefined' ? window : globalThis);
