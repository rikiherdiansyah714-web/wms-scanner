/* ===== DV: komponen grafik kecil (sparkline, ring, grafik batang tren) – v30/12 ===== */
var DV = { n: 0 };
function dvCss(){
  if (document.getElementById('dvCss')) return;
  var s = document.createElement('style'); s.id = 'dvCss';
  s.textContent =
    ':root{--dv1:#257de0;--dv2:#f47230;--dv3:#00b894;--dvgrid:rgba(100,116,139,.16);--dvaxis:rgba(100,116,139,.45)}' +
    '[data-theme="dark"]{--dv1:#338ced;--dv2:#e76624;--dv3:#00a888;--dvgrid:rgba(148,163,184,.12);--dvaxis:rgba(148,163,184,.35)}' +
    '.db{max-width:1480px}' +
    '.db-hd{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:4px 0 16px}' +
    '.db-hd h2{margin:0;font-size:24px;font-weight:800;letter-spacing:-.01em}.db-hd .sub{color:var(--ink3);font-size:13px;margin-top:2px}' +
    '.db-live{display:inline-flex;align-items:center;gap:7px;font-size:12px;color:var(--ink3);padding:6px 11px;border:1px solid var(--line);border-radius:99px;background:var(--card)}' +
    '.db-live i{width:8px;height:8px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 0 rgba(34,197,94,.6);animation:dbPulse 2s infinite}' +
    '@keyframes dbPulse{70%{box-shadow:0 0 0 7px rgba(34,197,94,0)}100%{box-shadow:0 0 0 0 rgba(34,197,94,0)}}' +
    '.db-kg{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin-bottom:16px}' +
    '.db-k{position:relative;overflow:hidden;border-radius:16px;padding:16px 18px 12px;border:1px solid var(--line);background:var(--card);cursor:pointer;transition:transform .15s,box-shadow .15s;text-align:left}' +
    '.db-k:hover{transform:translateY(-2px);box-shadow:0 10px 24px -12px rgba(15,23,42,.35)}' +
    '.db-k:before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--acc,var(--pri))}' +
    '.db-k .t{display:flex;align-items:center;gap:9px;font-size:12.5px;font-weight:700;color:var(--ink2);text-transform:uppercase;letter-spacing:.03em}' +
    '.db-k .ic{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;font-size:15px;background:color-mix(in srgb,var(--acc,var(--pri)) 16%,transparent)}' +
    '.db-k .v{font-size:38px;font-weight:800;line-height:1.05;margin-top:10px;font-variant-numeric:tabular-nums;letter-spacing:-.02em}' +
    '.db-k .v small{font-size:15px;font-weight:700;color:var(--ink3);margin-left:3px}' +
    '.db-k .h{font-size:12.5px;color:var(--ink3);margin-top:4px;min-height:17px}' +
    '.db-k .sp{display:block;width:100%;height:34px;margin-top:8px}' +
    '.db-k .dl{display:inline-block;font-size:11.5px;font-weight:700;padding:2px 7px;border-radius:99px;background:var(--soft);color:var(--ink2);margin-left:6px;vertical-align:middle}' +
    '.db-k.bad{--acc:var(--bad)}.db-k.warn{--acc:var(--warn)}.db-k.ok{--acc:var(--ok)}' +
    '.db-k.bad .v{color:var(--bad)}.db-k.warn .v{color:var(--warn)}' +
    '.db-row{display:grid;grid-template-columns:minmax(0,2fr) minmax(280px,1fr);gap:14px;margin-bottom:14px}' +
    '@media(max-width:1100px){.db-row{grid-template-columns:1fr}}' +
    '.db-c{border:1px solid var(--line);background:var(--card);border-radius:16px;padding:16px 18px;min-width:0}' +
    '.db-c h3{margin:0;font-size:15px;font-weight:800}.db-c .ch{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px}' +
    '.db-seg{display:inline-flex;background:var(--soft);border:1px solid var(--line);border-radius:10px;padding:3px}' +
    '.db-seg button{border:0;background:transparent;font:inherit;font-size:12.5px;font-weight:600;padding:5px 11px;border-radius:7px;color:var(--ink2);cursor:pointer}' +
    '.db-seg button.on{background:var(--card);color:var(--ink);box-shadow:0 1px 3px rgba(15,23,42,.15)}' +
    '.db-lg{display:flex;gap:14px;font-size:12px;color:var(--ink2);margin-bottom:4px;flex-wrap:wrap}.db-lg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}' +
    '.db-sum{display:flex;gap:22px;flex-wrap:wrap;margin:2px 0 8px}.db-sum div{font-size:12px;color:var(--ink3)}.db-sum b{display:block;font-size:20px;color:var(--ink);font-variant-numeric:tabular-nums}' +
    '.dv-ch{position:relative}.dv-ch svg{display:block;width:100%;height:auto;overflow:visible}' +
    '.dv-ch text{font-size:11px;fill:var(--ink3);font-family:inherit}' +
    '.dv-ch .hit{fill:transparent;cursor:crosshair}.dv-ch .hit:hover{fill:var(--dvgrid);fill-opacity:.6}' +
    '.dv-tip{position:absolute;pointer-events:none;background:var(--ink-h,#0b1324);color:#fff;font-size:12px;padding:8px 10px;border-radius:9px;white-space:nowrap;transform:translate(-50%,-100%);margin-top:-8px;box-shadow:0 8px 20px rgba(0,0,0,.25);z-index:5}' +
    '.dv-tip b{font-variant-numeric:tabular-nums}.dv-tip i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:6px}' +
    '.db-rings{display:grid;gap:14px}.db-ring{display:flex;align-items:center;gap:14px}' +
    '.db-ring .rt b{display:block;font-size:14px}.db-ring .rt span{font-size:12px;color:var(--ink3)}' +
    '.db-todo{display:flex;align-items:center;gap:10px;padding:11px 12px;border-radius:11px;border:1px solid var(--line);margin-bottom:8px;cursor:pointer;font-size:13.5px;transition:background .15s}' +
    '.db-todo:hover{background:var(--hover)}.db-todo .pill{font-size:10.5px;font-weight:800;padding:3px 8px;border-radius:99px;text-transform:uppercase;letter-spacing:.04em;background:var(--soft);color:var(--ink2);flex:none}' +
    '.db-todo.bad .pill{background:var(--badbg);color:var(--bad)}.db-todo.warn .pill{background:var(--warnbg);color:var(--warn)}' +
    '.db-todo.bad{border-color:var(--badline)}.db-todo.warn{border-color:var(--warnline)}' +
    '.db-mini{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px;padding-top:14px;border-top:1px solid var(--line)}.db-mini div{background:var(--soft);border-radius:11px;padding:10px 12px;font-size:12px;color:var(--ink3)}.db-mini b{display:block;font-size:19px;color:var(--ink);font-variant-numeric:tabular-nums}' +
    '.db-empty{padding:26px 10px;text-align:center;color:var(--ink3);font-size:13px}';
  document.head.appendChild(s);
}
function dvNum(n){ n = Number(n) || 0; return n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + ' jt' : n >= 1e4 ? Math.round(n / 1e3) + ' rb' : n >= 1e3 ? (n / 1e3).toFixed(1).replace('.0', '') + ' rb' : String(n); }
function dvTgl(s){ var b = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']; var p = String(s || '').split('-'); return p.length < 3 ? s : (+p[2]) + ' ' + b[(+p[1]) - 1]; }
function dvHari(s){ var d = new Date(s + 'T00:00:00'); return isNaN(d) ? '' : ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'][d.getDay()]; }
/* sparkline: garis 2px + area tipis, titik di nilai terakhir */
function dvSpark(arr, col){
  arr = (arr || []).map(Number); if (arr.length < 2) return '';
  var W = 200, H = 34, mx = Math.max.apply(null, arr.concat([1])), st = W / (arr.length - 1);
  var pt = arr.map(function(v, i){ return [i * st, H - 3 - (v / mx) * (H - 8)]; });
  var d = pt.map(function(p, i){ return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('');
  var l = pt[pt.length - 1];
  return '<svg class="sp" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true"><path d="' + d + 'L' + W + ' ' + H + 'L0 ' + H + 'Z" fill="' + col + '" opacity=".12"/><path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/><circle cx="' + l[0] + '" cy="' + l[1] + '" r="3" fill="' + col + '"/></svg>';
}
/* ring progres */
function dvRing(pct, col, sz){
  sz = sz || 74; pct = Math.max(0, Math.min(100, Math.round(pct || 0)));
  var r = sz / 2 - 6, c = 2 * Math.PI * r;
  return '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 ' + sz + ' ' + sz + '" style="flex:none"><circle cx="' + sz / 2 + '" cy="' + sz / 2 + '" r="' + r + '" fill="none" stroke="var(--track,#e9edf3)" stroke-width="8"/>' +
    '<circle cx="' + sz / 2 + '" cy="' + sz / 2 + '" r="' + r + '" fill="none" stroke="' + col + '" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + (c * pct / 100).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 ' + sz / 2 + ' ' + sz / 2 + ')" style="transition:stroke-dasharray .6s"/>' +
    '<text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" style="font-size:' + Math.round(sz / 4.6) + 'px;font-weight:800;fill:var(--ink)">' + pct + '%</text></svg>';
}
/* grafik batang berkelompok untuk tren harian; S = [{k, lbl, col}] */
function dvBars(rows, S, H, W){
  rows = rows || []; H = H || 230; W = W || 720; var id = 'dv' + (++DV.n);
  var L = 44, R = 8, T = 10, B = 34, n = rows.length || 1, gw = (W - L - R) / n;
  var mx = 0; rows.forEach(function(r){ S.forEach(function(s){ mx = Math.max(mx, Number(r[s.k]) || 0); }); });
  var stp = dvNice(mx || 1), top = Math.ceil((mx || 1) / stp) * stp, y = function(v){ return T + (H - T - B) * (1 - v / top); };
  var g = '';
  for (var v = 0; v <= top + 1e-9; v += stp) g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="var(--dvgrid)"/><text x="' + (L - 8) + '" y="' + y(v) + '" text-anchor="end" dominant-baseline="central">' + dvNum(v) + '</text>';
  var bw = Math.max(3, Math.min(18, (gw - 8) / S.length - 2)), bars = '', hits = '', lab = '';
  rows.forEach(function(r, i){
    var x0 = L + i * gw + (gw - (bw + 2) * S.length + 2) / 2;
    S.forEach(function(s, j){ var v = Number(r[s.k]) || 0, yy = y(v), h = Math.max(0, H - B - yy); if (h > 0) bars += '<path d="' + dvBar(x0 + j * (bw + 2), yy, bw, h) + '" fill="' + s.col + '"/>'; });
    var tip = '<b>' + dvHari(r.tgl) + ', ' + dvTgl(r.tgl) + '</b>' + S.map(function(s){ return '<div><i style=\'background:' + s.col + '\'></i>' + s.lbl + ': <b>' + Number(r[s.k] || 0).toLocaleString('id-ID') + '</b></div>'; }).join('');
    hits += '<rect class="hit" x="' + (L + i * gw) + '" y="' + T + '" width="' + gw + '" height="' + (H - T - B) + '" rx="6" data-tip="' + tip.replace(/"/g, '&quot;') + '" onmousemove="dvTip(event,\'' + id + '\')" onclick="dvTip(event,\'' + id + '\')" onmouseleave="dvTip(null,\'' + id + '\')"/>';
    if (n <= 16 || i % 2 === (n - 1) % 2) lab += '<text x="' + (L + i * gw + gw / 2) + '" y="' + (H - B + 15) + '" text-anchor="middle"' + (i === n - 1 ? ' style="font-weight:700;fill:var(--ink)"' : '') + '>' + (i === n - 1 ? 'Hari ini' : dvTgl(r.tgl)) + '</text>';
  });
  return '<div class="dv-ch" id="' + id + '"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img">' + g + '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + (H - B) + '" y2="' + (H - B) + '" stroke="var(--dvaxis)"/>' + bars + lab + hits + '</svg><div class="dv-tip" style="display:none"></div></div>';
}
function dvBar(x, y, w, h){ var r = Math.min(4, w / 2, h); return 'M' + x + ' ' + (y + h) + 'V' + (y + r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'H' + (x + w - r) + 'Q' + (x + w) + ' ' + y + ' ' + (x + w) + ' ' + (y + r) + 'V' + (y + h) + 'Z'; }
function dvNice(mx){ var raw = mx / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }
function dvTip(e, id){
  var w = document.getElementById(id); if (!w) return; var t = w.querySelector('.dv-tip');
  if (!e) { t.style.display = 'none'; return; }
  var r = w.getBoundingClientRect(), hr = e.target.getBoundingClientRect();
  t.innerHTML = e.target.getAttribute('data-tip'); t.style.display = 'block';
  var x = hr.left - r.left + hr.width / 2; x = Math.max(70, Math.min(r.width - 70, x));
  t.style.left = x + 'px'; t.style.top = (e.clientY - r.top) + 'px';
}
