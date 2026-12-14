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
