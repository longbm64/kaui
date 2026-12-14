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
