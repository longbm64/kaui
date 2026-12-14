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
