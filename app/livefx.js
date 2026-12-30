/* LIVE FX — semua grafik & angka dashboard bergerak (web + aplikasi).
   Otomatis: batang tumbuh, garis tren tergambar, titik terakhir berdenyut "live",
   kilau berjalan di garis, batang hari ini berkedip pelan, sapuan cahaya di grafik besar,
   angka KPI menghitung naik. Pakai Web Animations API (tidak bergantung CSS). */
(function () {
  if (window.__LFX || !window.Element || !Element.prototype.animate) return;
  window.__LFX = 1;
  var NS = 'http://www.w3.org/2000/svg', UID = 0, PREV = {};
  var EASE = 'cubic-bezier(.2,.8,.2,1)';

  function css(el, p) { try { return getComputedStyle(el)[p]; } catch (e) { return ''; } }
  function noFx(el) { return el.closest && el.closest('.hero .belt,.lgsvg,[data-nofx],.wms-scan,.hdr,.dw-hd,#nav'); }
  function len(el) { try { return el.getTotalLength(); } catch (e) { return 0; } }
  function strokeOf(el) { var s = css(el, 'stroke'); return s && s !== 'none' ? s : ''; }
  function vbox(svg) {
    var v = svg.viewBox && svg.viewBox.baseVal;
    if (v && v.width) return { x: v.x, y: v.y, w: v.width, h: v.height };
    var r = svg.getBoundingClientRect(); return { x: 0, y: 0, w: r.width, h: r.height };
  }
  function isChart(svg) {
    if (svg.__fx || noFx(svg) || svg.closest('.hero,.auth')) return false;
    var r = svg.getBoundingClientRect();
    if (r.width < 90 || r.height < 26) return false;
    var n = svg.querySelectorAll('rect,path,polyline,circle,line').length;
    if (n < 2 || n > 600) return false;
    var t = svg.querySelectorAll('text').length;
    var lineish = svg.querySelector('polyline') || [].some.call(svg.querySelectorAll('path'), function (p) { return css(p, 'fill') === 'none' && strokeOf(p); });
    if (svg.querySelector('image')) return false;
    return t > 0 || (lineish && n <= 20) || svg.querySelectorAll('rect').length >= 3;
  }

  function fxChart(svg) {
    svg.__fx = 1;
    var V = vbox(svg), bars = [], lines = [];
    /* batang (candle / bar) tumbuh */
    [].forEach.call(svg.querySelectorAll('rect'), function (r) {
      var b; try { b = r.getBBox(); } catch (e) { return; }
      if (b.width < 1.5 || b.height < 1.5) return;
      if (b.width >= V.w * 0.85 || b.height >= V.h * 0.9) return;          // latar / track
      if (/track|bg|grid/i.test(r.getAttribute('class') || '') || r.getAttribute('transform')) return;
      if (css(r, 'fill') === 'none' || css(r, 'opacity') === '0') return;
      bars.push({ el: r, b: b, v: b.height >= b.width * 0.6 });
    });
    bars.forEach(function (o, i) {
      var r = o.el; r.style.transformBox = 'fill-box';
      r.style.transformOrigin = o.v ? '50% 100%' : '0% 50%';
      r.animate([{ transform: o.v ? 'scaleY(0)' : 'scaleX(0)' }, { transform: 'none' }],
        { duration: 750, delay: Math.min(i * 35, 650), easing: EASE, fill: 'backwards' });
    });
    /* batang terakhir (hari ini) berdenyut */
    var vb = bars.filter(function (o) { return o.v; });
    if (vb.length >= 3) {
      var mx = Math.max.apply(null, vb.map(function (o) { return o.b.x; }));
      vb.filter(function (o) { return o.b.x >= mx - 1; }).forEach(function (o) {
        o.el.animate([{ opacity: 1 }, { opacity: 0.62 }, { opacity: 1 }], { duration: 1900, delay: 1300, iterations: Infinity, easing: 'ease-in-out' });
      });
    }
    /* garis tren tergambar */
    [].forEach.call(svg.querySelectorAll('polyline,path'), function (p, i) {
      if (/track|grid|ax/i.test(p.getAttribute('class') || '') || p.getAttribute('transform')) return;
      var fill = css(p, 'fill'), st = strokeOf(p);
      if ((fill === 'none' || fill === 'transparent' || p.tagName === 'polyline') && st) {
        var L = len(p); if (L < 20) return;
        var dashed = css(p, 'strokeDasharray');
        if (dashed && dashed !== 'none') { p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: 300, fill: 'backwards' }); return; }
        p.style.strokeDasharray = L; p.style.strokeDashoffset = L;
        var a = p.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: 1300, delay: 200 + i * 60, easing: EASE, fill: 'forwards' });
        a.onfinish = function () { p.style.strokeDasharray = ''; p.style.strokeDashoffset = ''; try { a.cancel(); } catch (e) {} };
        lines.push({ el: p, L: L, st: st });
      } else if (fill && fill !== 'none') {
        p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, delay: 250 + Math.min(i * 30, 500), easing: 'ease-out', fill: 'backwards' });
      }
    });
    /* titik data muncul */
    [].forEach.call(svg.querySelectorAll('circle'), function (c, i) {
      var rr = parseFloat(c.getAttribute('r')) || 0; if (!rr) return;
      var ring = css(c, 'strokeDasharray');
      c.style.transformBox = 'fill-box'; c.style.transformOrigin = '50% 50%';
      if (ring && ring !== 'none' && rr > 10) {
        c.animate([{ transform: 'rotate(-90deg) scale(.85)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 1000, easing: EASE, fill: 'backwards' });
      } else {
        c.animate([{ transform: 'scale(0)' }, { transform: 'none' }], { duration: 500, delay: 700 + Math.min(i * 25, 600), easing: EASE, fill: 'backwards' });
      }
    });
    [].forEach.call(svg.querySelectorAll('text'), function (t, i) {
      t.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: 400 + Math.min(i * 12, 500), fill: 'backwards' });
    });
    /* LIVE: titik terakhir berdenyut + kilau berjalan di garis */
    lines.sort(function (a, b) { return b.L - a.L; }).slice(0, 3).forEach(function (o, k) {
      if (o.L < 50) return;
      var pt; try { pt = o.el.getPointAtLength(o.L); } catch (e) { return; }
      var par = o.el.parentNode, nx = o.el.nextSibling;
      var halo = document.createElementNS(NS, 'circle');
      halo.setAttribute('cx', pt.x); halo.setAttribute('cy', pt.y); halo.setAttribute('r', 3);
      halo.setAttribute('fill', o.st); halo.style.pointerEvents = 'none';
      var dot = halo.cloneNode(); dot.setAttribute('r', 3.2);
      par.insertBefore(halo, nx); par.insertBefore(dot, nx);
      dot.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 1500, fill: 'backwards' });
      halo.animate([{ r: 3, opacity: 0.55 }, { r: 11, opacity: 0 }], { duration: 1600, delay: 1500 + k * 300, iterations: Infinity, easing: 'ease-out' });
      var beam = o.el.cloneNode(false), d = Math.max(14, o.L * 0.1);
      beam.removeAttribute('marker-end'); beam.style.pointerEvents = 'none';
      beam.style.fill = 'none'; beam.style.strokeLinecap = 'round';
      beam.style.strokeWidth = (parseFloat(css(o.el, 'strokeWidth')) || 2) * 2.2;
      beam.style.opacity = 0.45; beam.style.strokeDasharray = d + ' ' + (o.L + d);
      par.insertBefore(beam, nx);
      beam.animate([{ strokeDashoffset: d }, { strokeDashoffset: -o.L }], { duration: 2600 + k * 400, delay: 1500, iterations: Infinity, easing: 'linear', fill: 'backwards' });
    });
    /* LIVE: sapuan cahaya di grafik besar */
    if (svg.getBoundingClientRect().height >= 110 && (bars.length >= 3 || lines.length)) {
      var id = 'lfx' + (++UID), defs = document.createElementNS(NS, 'defs');
      defs.innerHTML = '<linearGradient id="' + id + '" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#818cf8" stop-opacity="0"/><stop offset=".5" stop-color="#818cf8" stop-opacity=".13"/><stop offset="1" stop-color="#818cf8" stop-opacity="0"/></linearGradient><clipPath id="' + id + 'c"><rect x="' + V.x + '" y="' + V.y + '" width="' + V.w + '" height="' + V.h + '"/></clipPath>';
      var sw = document.createElementNS(NS, 'rect'), w = V.w * 0.14;
      sw.setAttribute('x', V.x - w); sw.setAttribute('y', V.y); sw.setAttribute('width', w); sw.setAttribute('height', V.h);
      sw.setAttribute('fill', 'url(#' + id + ')'); sw.style.pointerEvents = 'none';
      var sg = document.createElementNS(NS, 'g'); sg.setAttribute('clip-path', 'url(#' + id + 'c)'); sg.style.pointerEvents = 'none'; sg.appendChild(sw);
      svg.appendChild(defs); svg.appendChild(sg);
      sw.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(' + (V.w + w) + 'px)' }], { duration: 4200, delay: 1800, iterations: Infinity, easing: 'ease-in-out' });
    }
  }


  /* HERO / banner dashboard: lampu berdenyut, label kardus "di-scan", forklift jalan, sinar scan, tombol berdenyut */
  function fxHero(sec) {
    if (sec.__fx) return; sec.__fx = 1;
    var art = sec.querySelector('.hero-art svg') || sec.querySelector('svg');
    [].forEach.call(sec.children, function (c, i) {
      if (c.classList.contains('hero-art') || /absolute/.test(css(c, 'position')) && !c.querySelector('button,a,h1,h2,b,strong,span')) return;
      c.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 800, delay: 100 + i * 90, easing: EASE, fill: 'backwards' });
    });
    [].forEach.call(sec.querySelectorAll('button,a.btn,.btn'), function (b) {
      b.animate([{ boxShadow: '0 0 0 0 rgba(245,158,11,.55)' }, { boxShadow: '0 0 0 12px rgba(245,158,11,0)' }], { duration: 1800, delay: 1200, iterations: Infinity, easing: 'ease-out' });
    });
    [].forEach.call(sec.querySelectorAll('span'), function (sp) {
      if (/245, 158, 11|F59E0B/i.test(css(sp, 'color')) || /F59E0B/i.test(sp.getAttribute('style') || ''))
        sp.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.35) drop-shadow(0 0 10px rgba(245,158,11,.55))' }, { filter: 'brightness(1)' }], { duration: 2800, delay: 900, iterations: Infinity, easing: 'ease-in-out' });
    });
    if (!art) return;
    var kids = [].slice.call(art.children), V = vbox(art);
    /* lampu & sinar lampu */
    kids.forEach(function (el, i) {
      var op = parseFloat(el.getAttribute('opacity') || '1'), f = (el.getAttribute('fill') || '').toUpperCase();
      if (el.tagName === 'polygon' && op < 0.25) el.animate([{ opacity: op }, { opacity: Math.min(0.3, op * 2.6) }, { opacity: op * 0.6 }, { opacity: op }], { duration: 3200 + (i % 3) * 500, delay: (i % 5) * 350, iterations: Infinity, easing: 'ease-in-out' });
      if (el.tagName === 'circle' && /FEF3C7|FDE68A|FFF7|FFFBEB/.test(f)) {
        el.style.transformBox = 'fill-box'; el.style.transformOrigin = '50% 50%';
        el.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0.55, transform: 'scale(.8)' }, { opacity: 1, transform: 'scale(1.15)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 2600, delay: (i % 4) * 400, iterations: Infinity, easing: 'ease-in-out' });
      }
    });
    /* label putih di kardus berkedip seperti sedang di-scan, bergantian */
    var lbl = kids.filter(function (el) { return el.tagName === 'rect' && /^#?FFF(FFF)?$/i.test(el.getAttribute('fill') || '') && (parseFloat(el.getAttribute('width')) || 99) < 40; });
    lbl.forEach(function (el, k) {
      el.animate([{ fill: '#ffffff' }, { fill: '#ffffff', offset: 0.88 }, { fill: '#34d399', offset: 0.92 }, { fill: '#ffffff' }], { duration: 900 * Math.max(4, lbl.length) / 2, delay: k * 450, iterations: Infinity });
    });
    /* forklift (elemen setelah garis lantai terakhir) maju-mundur */
    var lastFloor = -1;
    kids.forEach(function (el, i) { if (el.tagName === 'line' && i > kids.length * 0.6) lastFloor = i; });
    if (lastFloor > 0 && lastFloor < kids.length - 2 && !art.querySelector('.belt,.route,.scan')) {
      var g = document.createElementNS(NS, 'g');
      art.insertBefore(g, kids[lastFloor + 1]);
      kids.slice(lastFloor + 1).forEach(function (el) { g.appendChild(el); });
      g.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-' + Math.round(V.w * 0.09) + 'px)' }, { transform: 'translateX(0)' }, { transform: 'translateX(' + Math.round(V.w * 0.05) + 'px)' }, { transform: 'translateX(0)' }],
        { duration: 9000, delay: 600, iterations: Infinity, easing: 'ease-in-out' });
    }
    /* sinar scan menyapu rak */
    var id = 'lfh' + (++UID), defs = document.createElementNS(NS, 'defs');
    defs.innerHTML = '<linearGradient id="' + id + '" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#60a5fa" stop-opacity="0"/><stop offset=".5" stop-color="#93c5fd" stop-opacity=".22"/><stop offset="1" stop-color="#60a5fa" stop-opacity="0"/></linearGradient>';
    var sw = document.createElementNS(NS, 'rect'), w = V.w * 0.12;
    sw.setAttribute('x', V.x - w); sw.setAttribute('y', V.y); sw.setAttribute('width', w); sw.setAttribute('height', V.h * 0.8);
    sw.setAttribute('fill', 'url(#' + id + ')'); sw.style.pointerEvents = 'none';
    art.appendChild(defs); art.appendChild(sw);
    sw.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(' + (V.w + w) + 'px)' }], { duration: 5200, delay: 1500, iterations: Infinity, easing: 'ease-in-out' });
  }

  /* angka KPI menghitung naik */
  function parseNum(s) {
    var m = /^(-?)([\d.]+)(,(\d+))?\s*(%)?$/.exec(s); if (!m) return null;
    if (/\.\d{1,2}$/.test(m[2]) && m[2].split('.').length === 2 && m[2].split('.')[1].length < 3) return null; // desimal titik: biarkan
    var n = parseFloat(m[2].replace(/\./g, '') + (m[4] ? '.' + m[4] : '')); if (isNaN(n)) return null;
    return { n: (m[1] ? -1 : 1) * n, dec: m[4] ? m[4].length : 0, suf: m[5] || '' };
  }
  function fmt(v, dec) { return v.toLocaleString('id-ID', { minimumFractionDigits: dec, maximumFractionDigits: dec }); }
  function fxNums(root) {
    var els = root.querySelectorAll('b,strong,span,div,em,h1,h2,h3,.v,.num');
    var k = 0, pg = (window.PAGE || (window.S && S.tab) || '') + '|';
    for (var i = 0; i < els.length && k < 60; i++) {
      var el = els[i];
      if (el.__fxn || el.children.length > 1 || el.closest('table,svg,input,textarea,select,[data-nofx],.toast')) continue;
      var tn = el.firstChild; if (!tn || tn.nodeType !== 3) continue;
      var txt = tn.nodeValue.trim(); if (!txt || txt.length > 12 || txt.indexOf(':') >= 0) continue;
      var p = parseNum(txt); if (!p || Math.abs(p.n) < 2) continue;
      if ((parseFloat(css(el, 'fontSize')) || 0) < 19) continue;
      el.__fxn = 1; k++;
      var key = pg + k, from = PREV[key] != null ? PREV[key] : 0, to = p.n; PREV[key] = to;
      if (from === to) continue;
      (function (tn, from, to, p) {
        var t0 = performance.now(), D = 1100;
        (function step(t) {
          var x = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - x, 3);
          var v = from + (to - from) * e;
          tn.nodeValue = fmt(p.dec ? v : Math.round(v), p.dec) + p.suf;
          if (x < 1) requestAnimationFrame(step); else tn.nodeValue = fmt(to, p.dec) + p.suf;
        })(t0);
      })(tn, from, to, p);
      el.animate([{ transform: 'translateY(4px)', opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 600, easing: EASE });
    }
  }

  var T = 0;
  function run() {
    T = 0;
    var root = document.getElementById('page') || document.body;
    [].forEach.call(document.querySelectorAll('svg'), function (s) { try { if (isChart(s)) fxChart(s); } catch (e) {} });
    [].forEach.call(document.querySelectorAll('section.hero,.hero'), function (h) { try { fxHero(h); } catch (e) {} });
    try { fxNums(root); } catch (e) {}
  }
  function kick() { if (!T) T = setTimeout(function () { requestAnimationFrame(run); }, 60); }
  function start() {
    new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) if (ms[i].addedNodes.length) { kick(); return; }
    }).observe(document.body, { childList: true, subtree: true });
    kick();
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
