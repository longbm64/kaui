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
