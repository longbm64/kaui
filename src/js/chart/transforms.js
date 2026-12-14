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
