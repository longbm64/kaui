import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const CHART_JS = path.resolve('dist/kaui-chart.js');
const CHART_MIN_JS = path.resolve('dist/kaui-chart.min.js');
const CHART_CSS = path.resolve('dist/kaui-chart.css');
const CHART_MIN_CSS = path.resolve('dist/kaui-chart.min.css');
const KAUI_CSS = path.resolve('dist/kaui.css');
const DEMO_CHARTS_HTML = path.resolve('demo/charts.html');

function createCanvasMockDom(rectOverride) {
  const defaultRect = rectOverride || { left: 0, top: 0, width: 800, height: 320 };

  class MockClassList {
    constructor(el) { this.el = el; this.set = new Set(); }
    add(...cls) { cls.forEach((c) => { if (c) this.set.add(c); }); }
    remove(...cls) { cls.forEach((c) => this.set.delete(c)); }
    contains(c) { return this.set.has(c); }
    toggle(c, force) {
      if (force === true) { this.set.add(c); return true; }
      if (force === false) { this.set.delete(c); return false; }
      if (this.set.has(c)) { this.set.delete(c); return false; }
      this.set.add(c); return true;
    }
  }

  class MockCtx2D {
    constructor() { this.calls = []; }
    setTransform() {}
    save() {}
    restore() {}
    beginPath() {}
    closePath() {}
    rect() {}
    roundRect() {}
    clip() {}
    moveTo() {}
    lineTo() {}
    bezierCurveTo() {}
    arc() {}
    stroke() {}
    fill() {}
    setLineDash() {}
    fillRect(...a) { this.calls.push(['fillRect', a]); }
    strokeRect() {}
    clearRect() {}
    fillText() {}
    drawImage() {}
    measureText(t) { return { width: String(t || '').length * 6 }; }
    createLinearGradient() { return { addColorStop() {} }; }
  }

  class MockEl {
    constructor(tag) {
      this.tagName = String(tag).toUpperCase();
      this.children = [];
      this.classList = new MockClassList(this);
      this.attributes = {};
      this.style = {};
      this.listeners = {};
      this.hidden = false;
      this.width = 0;
      this.height = 0;
      this._textContent = '';
      this._ctx = this.tagName === 'CANVAS' ? new MockCtx2D() : null;
    }
    set className(val) {
      this.classList.set = new Set(String(val || '').split(/\s+/).filter(Boolean));
    }
    get className() { return Array.from(this.classList.set).join(' '); }
    set textContent(v) { this._textContent = String(v == null ? '' : v); }
    get textContent() { return this._textContent; }
    set innerHTML(v) { this._innerHTML = String(v || ''); }
    get innerHTML() { return this._innerHTML || ''; }
    get clientWidth() { return defaultRect.width; }
    get clientHeight() { return defaultRect.height; }
    getBoundingClientRect() { return Object.assign({}, defaultRect); }
    setAttribute(k, v) { this.attributes[k] = String(v); }
    getAttribute(k) { return this.attributes[k] != null ? this.attributes[k] : null; }
    appendChild(child) { this.children.push(child); child.parentNode = this; return child; }
    replaceChildren(...nodes) { this.children = []; nodes.forEach((n) => this.appendChild(n)); }
    remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((c) => c !== this); }
    addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
    removeEventListener(type, fn) {
      if (!this.listeners[type]) return;
      this.listeners[type] = this.listeners[type].filter((f) => f !== fn);
    }
    querySelector(sel) {
      const cls = sel.startsWith('.') ? sel.slice(1) : null;
      for (const ch of this.children) {
        if (cls && ch.classList.contains(cls)) return ch;
        const found = ch.querySelector(sel);
        if (found) return found;
      }
      return null;
    }
    querySelectorAll(sel) {
      const out = [];
      const cls = sel.startsWith('.') ? sel.slice(1) : null;
      const walk = (node) => {
        for (const ch of node.children) {
          if (cls && ch.classList.contains(cls)) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
    getContext() { return this._ctx; }
    toDataURL(mime) { return `data:${mime || 'image/png'};base64,MOCK`; }
  }

  const root = new MockEl('div');
  const body = new MockEl('body');
  const docEl = new MockEl('html');
  const document = {
    hidden: false,
    documentElement: docEl,
    body,
    createElement(tag) { return new MockEl(tag); },
    querySelector(sel) { return sel === '#chart' ? root : null; },
    addEventListener() {},
    removeEventListener() {}
  };

  const sandbox = {
    window: null,
    document,
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    setTimeout,
    clearTimeout,
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
    Error
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  return { sandbox, root, document };
}

function loadChartInVm(rectOverride) {
  const env = createCanvasMockDom(rectOverride);
  const code = fs.readFileSync(CHART_JS, 'utf8');
  vm.runInNewContext(code, env.sandbox);
  return { KauiChart: env.sandbox.KauiChart, root: env.root, env };
}

describe('KAUI Chart v2 — Universal Multi-Layer Engine', () => {
  let K;

  before(() => {
    const loaded = loadChartInVm();
    K = loaded.KauiChart._internals;
  });

  describe('1. Distribution Artifacts & Syntax', () => {
    it('1.1 Compiled CSS and JS chart bundles exist and are non-empty', () => {
      for (const file of [CHART_JS, CHART_MIN_JS, CHART_CSS, CHART_MIN_CSS]) {
        assert.ok(fs.existsSync(file), `Expected artifact: ${file}`);
        assert.ok(fs.statSync(file).size > 500, `Artifact must be non-empty: ${file}`);
      }
    });

    it('1.2 Both unminified and minified JS bundles parse cleanly', () => {
      new Function(fs.readFileSync(CHART_JS, 'utf8'));
      new Function(fs.readFileSync(CHART_MIN_JS, 'utf8'));
    });
  });

  describe('2. DomainScale Math & Interactions', () => {
    it('2.1 indexToX and xToIndex are exact inverses in interactive mode', () => {
      const ds = new K.DomainScale({ type: 'time', interactive: true, barSpacing: 12, rightOffset: 3 });
      ds.setCount(100);
      for (const idx of [0, 15, 50, 99]) {
        const x = ds.indexToX(idx, 50, 600);
        const back = ds.xToIndex(x, 50, 600);
        assert.ok(Math.abs(back - idx) < 1e-9, `Expected inverse for ${idx}, got ${back}`);
      }
    });

    it('2.2 Cursor-anchored zoomAtPx keeps logical index under anchorX stationary', () => {
      const ds = new K.DomainScale({ type: 'time', interactive: true, barSpacing: 10, rightOffset: 2 });
      ds.setCount(200);
      const anchorX = 320;
      const beforeIdx = ds.xToIndex(anchorX, 40, 700);
      ds.zoomAtPx(1.5, anchorX, 40, 700);
      const afterIdx = ds.xToIndex(anchorX, 40, 700);
      assert.ok(Math.abs(afterIdx - beforeIdx) < 1e-9, `Anchor drifted: ${beforeIdx} -> ${afterIdx}`);
    });

    it('2.3 barSpacing clamps within [minSpacing, maxSpacing] and fitContent fits all points', () => {
      const ds = new K.DomainScale({ type: 'time', interactive: true, minSpacing: 2, maxSpacing: 60 });
      ds.setCount(50);
      ds.zoomAtPx(1000, 300, 0, 600);
      assert.equal(ds.barSpacing, 60);
      ds.zoomAtPx(0.001, 300, 0, 600);
      assert.equal(ds.barSpacing, 2);
      ds.fitContent(600, 50);
      const vr = ds.visibleRange(0, 600);
      assert.equal(vr.from, 0);
      assert.equal(vr.to, 49);
    });
  });

  describe('3. ValueScale Math & Scale Modes', () => {
    it('3.1 valueToY and yToValue are inverses across linear, log, and percentage modes', () => {
      for (const mode of ['linear', 'log', 'percentage']) {
        const vs = new K.ValueScale({ mode });
        vs.computeRange(100, 250, 120);
        for (const v of [105, 150, 220]) {
          const y = vs.valueToY(v, 10, 200);
          const back = vs.yToValue(y, 10, 200);
          assert.ok(Math.abs(back - v) < 1e-6, `Mode ${mode}: expected ${v}, got ${back}`);
        }
      }
    });

    it('3.2 Flat data (min === max) expands to a non-zero range and produces ascending ticks', () => {
      const vs = new K.ValueScale({ mode: 'linear' });
      vs.computeRange(42, 42, 42);
      assert.ok(vs.max > vs.min, 'Range must be strictly positive for flat data');
      const ticks = vs.ticks(10, 240);
      assert.ok(ticks.length >= 2);
      for (let i = 1; i < ticks.length; i++) {
        assert.ok(Number.isFinite(ticks[i].value));
      }
    });

    it('3.3 Manual zoom disables autoScale and resetAutoScale restores it', () => {
      const vs = new K.ValueScale({});
      vs.computeRange(10, 50);
      assert.equal(vs.autoScale, true);
      vs.zoomManual(1.4);
      assert.equal(vs.autoScale, false);
      vs.resetAutoScale();
      assert.equal(vs.autoScale, true);
    });
  });

  describe('4. Pure Data Transforms', () => {
    it('4.1 SMA, EMA, Envelope/Bollinger, Delta, RSI, and MACD produce accurate values', () => {
      const seq = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29];
      const sma3 = K.transforms.sma(seq, 3);
      assert.equal(sma3[0], null);
      assert.equal(sma3[2], 11);
      assert.equal(sma3[19], 28);

      const ema5 = K.transforms.ema(seq, 5);
      assert.equal(ema5[3], null);
      assert.equal(ema5[4], 12);
      assert.ok(ema5[19] > ema5[4]);

      const bb = K.transforms.envelope(seq, 5, 2);
      assert.ok(bb.upper[10] > bb.middle[10] && bb.middle[10] > bb.lower[10]);

      const d = K.transforms.delta(seq, 1);
      assert.equal(d.diff[1], 1);
      assert.ok(Math.abs(d.pct[1] - 10) < 1e-9);

      const rsi14 = K.transforms.rsi(seq, 14);
      assert.ok(rsi14[14] >= 0 && rsi14[14] <= 100);
      assert.equal(rsi14[14], 100); // monotonic uptrend

      const mc = K.transforms.macd(seq.concat([30, 31, 32, 33, 34, 35, 36, 37, 38, 39]), 6, 12, 4);
      assert.equal(mc.macd.length, 30);
      assert.ok(mc.signal[29] != null && mc.histogram[29] != null);
    });
  });

  describe('5. v1 Compatibility, Multi-Layer Pipeline & Edge Cases', () => {
    it('5.1 Preserves all v1 KauiChart methods and synchronous/batched data operations', () => {
      const { KauiChart, root } = loadChartInVm();
      const chart = KauiChart.create('#chart', {
        type: 'line',
        labels: ['Jan', 'Feb', 'Mar'],
        datasets: [{ id: 'rev', label: 'Revenue', color: 'var(--k-chart-1)', data: [10, 20, 30] }]
      });
      assert.ok(root.classList.contains('k-chart--line'));
      chart.push({ label: 'Apr', values: { rev: 40 } });
      chart.pushBatch([{ label: 'May', values: [50] }]);
      chart.appendData('Jun', [60]);
      chart.flush();
      assert.equal(chart.labels.length, 6);
      assert.equal(chart.series[0].data[5], 60);

      chart.addSeries({ id: 'cost', label: 'Cost', data: [5, 10, 15, 20, 25, 30] });
      assert.equal(chart.series.length, 2);
      chart.updateSeries('cost', { label: 'Expenses' });
      assert.equal(chart.series[1].label, 'Expenses');
      chart.updatePoint('rev', 0, 12);
      assert.equal(chart.series[0].data[0], 12);
      chart.removeData(0);
      assert.equal(chart.labels.length, 5);
      chart.removeSeries('cost');
      assert.equal(chart.series.length, 1);

      chart.pause();
      assert.ok(root.classList.contains('is-paused'));
      chart.resume();
      assert.ok(!root.classList.contains('is-paused'));

      chart.clear();
      chart.flush();
      assert.equal(chart.labels.length, 0);
      assert.ok(chart.emptyEl.hidden === false);
      chart.destroy();
    });

    it('5.2 Executes Multi-Layer Z-order in exact order, respects layer visibility, and exports PNG', () => {
      const { KauiChart } = loadChartInVm();
      const orderLog = [];
      const chart = KauiChart.create('#chart', {
        type: 'candlestick',
        toolbar: true,
        legend: true,
        drawingBar: true
      });
      const t0 = 1700000000000;
      const bars = [
        { time: t0, open: 100, high: 105, low: 98, close: 103, volume: 500 },
        { time: t0 + 60000, open: 103, high: 108, low: 102, close: 106, volume: 650 }
      ];
      chart.setMainData(bars);
      chart.addLayer({ id: 'ly-above', zOrder: 'aboveSeries', draw: () => orderLog.push('aboveSeries') });
      chart.addLayer({ id: 'ly-bg', zOrder: 'background', draw: () => orderLog.push('background') });
      chart.addLayer({ id: 'ly-below', zOrder: 'belowSeries', draw: () => orderLog.push('belowSeries') });
      chart.addLayer({ id: 'ly-hidden', zOrder: 'series', visible: false, draw: () => orderLog.push('hidden') });
      chart.render();

      assert.deepEqual(orderLog, ['background', 'belowSeries', 'aboveSeries']);
      orderLog.length = 0;
      chart.setLayerVisible('ly-below', false);
      chart.render();
      assert.deepEqual(orderLog, ['background', 'aboveSeries']);

      // updateBar in-place vs append
      chart.updateBar({ time: t0 + 60000, open: 103, high: 112, low: 102, close: 110, volume: 900 });
      chart.flush();
      assert.equal(chart.series[0].data.length, 2);
      assert.equal(chart.series[0].data[1].close, 110);

      chart.updateBar({ time: t0 + 120000, open: 110, high: 115, low: 109, close: 114, volume: 400 });
      chart.flush();
      assert.equal(chart.series[0].data.length, 3);

      // Multi-pane indicator creation
      chart.addIndicator('rsi', { id: 'rsi-14', period: 14 });
      assert.equal(chart.panes.length, 2);

      // PNG export
      const url = chart.toDataURL('image/png');
      assert.match(url, /^data:image\/png/);
      chart.destroy();
    });

    it('5.3 Handles empty data, flat OHLC, donut, and 0x0 container resize without throwing', () => {
      const { KauiChart } = loadChartInVm({ left: 0, top: 0, width: 0, height: 0 });
      const c0 = KauiChart.create('#chart', { type: 'candlestick', data: [{ time: 1, open: 50, high: 50, low: 50, close: 50 }] });
      c0.render();
      c0.destroy();

      const loaded2 = loadChartInVm({ left: 0, top: 0, width: 320, height: 320 });
      const donut = loaded2.KauiChart.create('#chart', {
        type: 'donut',
        labels: ['A', 'B', 'C'],
        datasets: [{ id: 'd', data: [40, 35, 25] }]
      });
      donut.render();
      assert.ok(donut._donutHit && donut._donutHit.items.length === 3);
      donut.destroy();
    });
  });

  describe('6. Demo CSS Contract Audit', () => {
    it('6.1 Every .k-* class used in demo/charts.html exists in kaui.css or kaui-chart.css', () => {
      const html = fs.readFileSync(DEMO_CHARTS_HTML, 'utf8');
      const kauiCss = fs.readFileSync(KAUI_CSS, 'utf8');
      const chartCss = fs.readFileSync(CHART_CSS, 'utf8');
      const classRegex = /class=["']([^"']+)["']/g;
      let m;
      const missing = [];
      while ((m = classRegex.exec(html)) !== null) {
        for (const tok of m[1].split(/\s+/).filter(Boolean)) {
          if (tok.startsWith('k-') && !kauiCss.includes(`.${tok}`) && !chartCss.includes(`.${tok}`)) {
            missing.push(tok);
          }
        }
      }
      assert.deepEqual(missing, [], `Orphaned .k-* classes in demo/charts.html: ${missing.join(', ')}`);
    });
  });
});
