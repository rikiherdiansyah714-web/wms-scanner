/* =====================================================================
   WMS KAPUK – aplikasi HP (APK) · VERTICAL WMS KAPUK
   Counting · Receiving · Putaway · Validasi GRN · Sweeping
   Data di Supabase, sinkron ke Google Sheet (web lama) ±1 menit.
   ===================================================================== */
var SUPA_URL = 'https://tbvhqjseaknajkbhwooj.supabase.co';
var SUPA_ANON = 'sb_publishable_Ki2d9vzSYYQ2ZpY3g9muEQ_C-m9tvHS';
var WEB_LAMA = 'https://script.google.com/a/macros/verticalindonesia.id/s/AKfycbxweME5SrVVikEVqQyoyHciAZWdy16Ht27ONuUp6FcbIr2bxfrv4gu2b_6YqaQRX_g/exec';
var APP_VER = '1.9.36';
var VLOGO = '<svg viewBox="0 0 64 64"><path fill="#191973" d="M9.5 4H35l2.5-3 3.5 3.5H54.5Q56 4.5 56 6v54.5Q56 62 54.5 62h-45Q8 62 8 60.5V5.5Q8 4 9.5 4z"/><path fill="#fff" d="M38 0 48.5 14.5h-5.6V44.5L9 62.5 32.6 43V14.5H26.8z"/></svg>';
document.querySelectorAll('[data-vlogo]').forEach(function(e){ e.innerHTML = VLOGO; });

var S = { token: null, me: null, tab: 'home', home: null, queue: [], cnt: { items: [], f: 'belum', q: '' }, inb: null, ib: { seg: 'rcv', po: '', q: '' }, grn: null, gr: { cur: '' }, sw: null, sx: { sesi: '', rak: '', items: {}, order: [], sistem: [], dirty: 0 } };

/* ---------- util ---------- */
function $(i){ return document.getElementById(i); }
/** kode rak ter-scan dobel (mis. STORAGE-L3-B-4-T3STORAGE-L3-B-4-T3) → ambil satu */
function rakBersih(v){ var c = String(v == null ? '' : v).toUpperCase().replace(/\s+/g, ''), m = c.match(/^(.{4,})\1+$/); return m ? m[1] : c; }
function jsq(s){ return esc(String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")); }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function up(s){ return String(s == null ? '' : s).trim().toUpperCase(); }
function n(v){ var x = Number(v); return isNaN(x) ? 0 : x; }
function uid(){ return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2); }
function fmt(x){ return Number(x || 0).toLocaleString('id-ID'); }
function ls(k, v){ try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
var TOAST_ERR = /^(⚠|✕|Gagal|Isi |GTIN harus|GTIN wajib|Qty |Total putaway melebihi|Cek dulu|Tidak ditemukan|Tidak ada di daftar|Kode lokasi tidak dikenal|Scan LABEL|Scan LOKASI|Pilih \/ scan PO|Daftar lama|Kamera tidak bisa|Barang TIDAK)/i, TOAST_OK = /^✔/;
function toast(m, ms){ try { if (typeof snd === 'function' && (!snd.t || Date.now() - snd.t > 600) && suaraMode() !== 'mati') { if (TOAST_ERR.test(String(m))) snd('err'); else if (TOAST_OK.test(String(m))) snd('ok'); } } catch (e) {} var t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(function(){ t.remove(); }, ms || 2800); }
function loading(m){ return '<div class="loading"><span class="spin dark"></span>' + esc(m || 'Memuat…') + '</div>'; }
/* suara: ok = 2 nada naik (berhasil), err = dengung rendah 2x (gagal / urutan salah) */
var AC = null;
function snd(kind){
  snd.t = Date.now();
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume();
    var t = AC.currentTime, tone = function(f, st, dur, type, vol){ var o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t + st); g.gain.exponentialRampToValueAtTime(.001, t + st + dur); o.connect(g); g.connect(AC.destination); o.start(t + st); o.stop(t + st + dur + .02); };
    if (kind === 'err') { tone(220, 0, .25, 'square', .35); tone(150, .3, .38, 'square', .35); }
    else if (kind === 'half') tone(1320, 0, .12, 'square', .25);
    else { tone(1046, 0, .1, 'square', .28); tone(1568, .11, .16, 'square', .28); }
  } catch (e) {}
  if (navigator.vibrate) navigator.vibrate(kind === 'err' ? [120, 80, 220] : 40);
}
/* ucapan: APK (Android TextToSpeech lewat window.WmsTTS) → browser (speechSynthesis) → kalau tidak ada, bunyi biasa */
function suaraMode(){ return ls('wk_suara') || 'ucap'; }
function ucapBisa(){ try { if (window.WmsTTS && WmsTTS.ready()) return true; } catch (e) {} return !!(window.speechSynthesis && window.SpeechSynthesisUtterance); }
function ucap(t){
  try { if (window.WmsTTS && WmsTTS.ready()) { WmsTTS.speak(t); return true; } } catch (e) {}
  try { if (window.speechSynthesis && window.SpeechSynthesisUtterance) { speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(t); u.lang = 'id-ID'; u.rate = 1.2; speechSynthesis.speak(u); return true; } } catch (e) {}
  return false;
}
/** umpan balik scan: kind ok/err/half; kata = yang diucapkan (mode ucapan) */
function scanFb(kind, kata){
  var m = suaraMode();
  if (m === 'mati') { snd.t = Date.now(); if (navigator.vibrate) navigator.vibrate(kind === 'err' ? [120, 80, 220] : 40); return; }
  snd(kind);   // 30/12: nada selalu bunyi (TTS di sebagian HP diam), lalu diucapkan
  if (m === 'ucap' && kata) setTimeout(function(){ ucap(kata); }, kind === 'err' ? 700 : 350);
}
/* WebView/Chrome hanya mengizinkan suara setelah layar disentuh: buka kunci audio di sentuhan pertama */
['pointerdown', 'touchstart', 'keydown'].forEach(function(ev){ document.addEventListener(ev, function(){ try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state !== 'running') AC.resume(); } catch (e) {} }, { passive: true, capture: true }); });
function beep(f){ if (f && f < 600) snd('err'); else snd('half'); }
var IC = {
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  count: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M11 8v8M15 8v8M18 8v8"/>',
  inb: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
  sw: '<path d="M4 4h16v6H4zM4 14h16v6H4z"/><path d="M8 7h.01M8 17h.01"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  akun: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M3 12h18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', img: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-5-5-9 8"/>',
  rcv: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>', put: '<path d="M4 20V10l8-6 8 6v10"/><path d="M9 20v-6h6v6"/>', grn: '<path d="M9 12l2 2 4-4"/><rect x="4" y="3" width="16" height="18" rx="2"/>',
  lok: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
  ref: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8M21 3v5h-5"/>', out: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l-5-5 5-5M5 12h12"/>', web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'
};
function svg(k){ return '<svg viewBox="0 0 24 24">' + (IC[k] || '') + '</svg>'; }
function thumb(src){ return src ? '<img class="thumb" loading="lazy" referrerpolicy="no-referrer" src="' + esc(src) + '" onerror="this.outerHTML=\'<div class=thumb>' + svg('img').replace(/"/g, '&quot;') + '</div>\'">' : '<div class="thumb">' + svg('img') + '</div>'; }

/* ---------- modal ---------- */
function modal(html, onMount){
  var bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = '<div class="modal">' + html + '</div>';
  bg.addEventListener('mousedown', function(e){ if (e.target === bg) closeModal(); });
  $('modalRoot').innerHTML = ''; $('modalRoot').appendChild(bg);
  if (onMount) onMount(bg); return bg;
}
function closeModal(){ $('modalRoot').innerHTML = ''; }
function confirmBox(title, desc, ok){
  return new Promise(function(res){
    modal('<h3>' + esc(title) + '</h3><p class="desc">' + esc(desc) + '</p><div class="acts"><button class="btn" id="cfNo">Batal</button><button class="btn pri" id="cfOk">' + esc(ok || 'Lanjutkan') + '</button></div>');
    $('cfNo').onclick = function(){ closeModal(); res(false); }; $('cfOk').onclick = function(){ closeModal(); res(true); };
  });
}
function busy(b, on, t){ if (!b) return; if (on) { b._h = b.innerHTML; b.disabled = true; b.innerHTML = '<span class="spin"></span> ' + esc(t || ''); } else { b.disabled = false; if (b._h) b.innerHTML = b._h; } }

/* ---------- Supabase RPC + antrean offline ---------- */
function rpc(fn, body){
  var h = { 'Content-Type': 'application/json', apikey: SUPA_ANON }; if (/^eyJ/.test(SUPA_ANON)) h.Authorization = 'Bearer ' + SUPA_ANON;
  var ac = window.AbortController ? new AbortController() : null, tm = ac ? setTimeout(function(){ ac.abort(); }, 20000) : 0;   // sinyal lemah: maks 20 dtk, lalu masuk antrean HP
  return fetch(SUPA_URL + '/rest/v1/rpc/' + fn, { method: 'POST', headers: h, body: JSON.stringify(body || {}), signal: ac ? ac.signal : undefined }).then(function(r){ clearTimeout(tm);
    return r.text().then(function(t){ var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
      if (!r.ok) { var m = (j && (j.message || j.hint)) || ('Error ' + r.status); var e = new Error(m.replace(/^[A-Z_]+: /, '')); e.code = (m.match(/^([A-Z_]+):/) || [])[1] || 'HTTP'; throw e; }
      return j; });
  }, function(){ clearTimeout(tm); var e = new Error('Tidak ada sinyal'); e.code = 'NET'; throw e; });
}
function call(fn, body){ return rpc(fn, Object.assign({ p_token: S.token }, body || {})).catch(function(e){ if (e.code === 'SESI_HABIS') { toast('Sesi habis, login ulang.'); logout(true); } else if (e.code === 'HTTP' && fn !== 'log_err') logErr('Server ' + fn + ': ' + e.message, ''); throw e; }); }
/* Kesehatan sistem: kirim error aplikasi ke Supabase (dibatasi supaya tidak banjir) */
var _errSeen = {}, _errN = 0;
function logErr(msg, ctx){ try {
  msg = String(msg || '').slice(0, 400); if (!msg || !S.token || _errN >= 20) return;
  var now = Date.now(); if (_errSeen[msg] && now - _errSeen[msg] < 60000) return; _errSeen[msg] = now; _errN++;
  rpc('log_err', { p_token: S.token, p_src: 'apk', p_msg: msg, p_ctx: String(ctx || '').slice(0, 1200) + ' | v' + APP_VER + ' | ' + (location.hash || ''), p_ua: navigator.userAgent.slice(0, 200) }).catch(function(){});
} catch (x) {} }
window.addEventListener('error', function(ev){ logErr((ev.message || 'Error') , (ev.filename || '').split('/').pop() + ':' + ev.lineno + ':' + ev.colno + ' ' + ((ev.error && ev.error.stack) || '').slice(0, 800)); });
window.addEventListener('unhandledrejection', function(ev){ var r = ev.reason || {}; if (r.code === 'NET' || r.code === 'SESI_HABIS') return; logErr('Promise: ' + (r.message || String(r)), (r.stack || '').slice(0, 800)); });
/* simpan: kalau sinyal hilang → masuk antrean HP, dikirim otomatis */
var SIBUK_RE = /sibuk|timed? ?out|timeout|terlalu banyak|coba lagi|503|502|504/i;
function kirim(fn, body, label){
  return call(fn, body).catch(function(e){
    if (e.code !== 'NET' && !SIBUK_RE.test(e.message || '')) { try { scanFb('err', 'gagal'); } catch (x) {} throw e; }   // 30/12: server sibuk diperlakukan seperti sinyal hilang → antre di HP
    S.queue.push({ fn: fn, body: body, label: label, t: Date.now() }); ls('wk_queue', S.queue); qBadge();
    var x = new Error('offline'); x.code = 'QUEUED'; throw x;
  });
}
function qBadge(){ var q = S.queue.length; $('qN').textContent = q; $('qN').classList.toggle('hide', !q); if (window.syncPill) syncPill(); }
function flush(){
  if (!S.queue.length || flush.busy || !S.token) return; flush.busy = true;
  var x = S.queue[0];
  call(x.fn, x.body).then(function(){ S.queue.shift(); ls('wk_queue', S.queue); qBadge(); flush.busy = false; if (S.queue.length) flush(); else toast('Semua input offline sudah terkirim ✔'); })
    .catch(function(e){ flush.busy = false; if (e.code !== 'NET' && !SIBUK_RE.test(e.message || '')) { S.queue.shift(); ls('wk_queue', S.queue); qBadge(); toast('Gagal kirim ' + (x.label || x.fn) + ': ' + e.message, 6000); if (S.queue.length) flush(); } });
}
window.addEventListener('online', flush); setInterval(flush, 15000);
function net(){ $('offBar').classList.toggle('hide', navigator.onLine); }
window.addEventListener('online', net); window.addEventListener('offline', net);

/* ---------- login ---------- */
function showLogin(){ $('vApp').classList.add('hide'); $('tabs').classList.add('hide'); $('vLogin').classList.remove('hide'); $('lEmail').value = ls('wk_email') || ls('ct_email') || ''; }
$('lBtn').onclick = function(){
  var b = this; busy(b, true, 'Masuk…'); $('lErr').classList.add('hide');
  rpc('wms_login', { p_email: $('lEmail').value, p_pass: $('lPass').value }).then(function(r){
    S.token = r.token; S.me = r; ls('wk_tok', r.token); ls('wk_me', r); ls('wk_email', r.email); $('lPass').value = ''; start();
  }).catch(function(e){ $('lErr').textContent = e.code === 'NET' ? 'Tidak ada sinyal internet.' : e.message; $('lErr').classList.remove('hide'); }).then(function(){ busy(b, false); });
};
$('lPass').onkeydown = function(e){ if (e.key === 'Enter') $('lBtn').click(); };
function logout(silent){
  // 30/12: Keluar dikunci selama masih ada input yang belum terkirim (antrean offline / sweeping belum disimpan) supaya data tidak hilang
  var nSw = 0; try { nSw = S.swb && swBufN ? swBufN() : 0; } catch (e) {}
  if (!silent && (S.queue.length || nSw)) {
    toast((S.queue.length ? S.queue.length + ' input belum terkirim' : '') + (S.queue.length && nSw ? ' dan ' : '') + (nSw ? nSw + ' pcs sweeping belum disimpan' : '') +
      '. Tidak bisa keluar sebelum terkirim — pastikan ada sinyal lalu tekan ikon antrean di atas.', 7000);
    if (S.queue.length && navigator.onLine) flush();
    return;
  }
  if (!silent) rpc('wms_logout', { p_token: S.token }).catch(function(){});
  ls('wk_tok', null); S.token = null; showLogin();
}

/* ---------- tema ---------- */
$('bTheme').onclick = function(){ var t = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'; document.documentElement.setAttribute('data-theme', t); try { localStorage.setItem('dcc_theme', t); } catch (e) {} };
$('bQ').onclick = function(){ if (swBufN && swBufN() && navigator.onLine) swBufSimpan(null); if (S.queue.length) { toast('Mengirim ' + S.queue.length + ' input…'); flush(); } else go(S.tab, true); };

/* ---------- navigasi ---------- */
var TABS = [['home', 'Beranda', 'home'], ['count', 'Counting', 'count'], ['inb', 'Inbound', 'inb'], ['sw', 'Sweeping', 'sw'], ['lok', 'Label', 'lok'], ['ob', 'Instan', 'out'], ['chat', 'Chat', 'chat'], ['akun', 'Akun', 'akun']];
function tabOk(t){ var m = S.me || {}; return t === 'home' || t === 'akun' || t === 'chat' || (t === 'count' && m.count) || (t === 'inb' && m.inb) || (t === 'sw' && m.sw) || (t === 'lok' && m.lok) || (t === 'ob' && m.ob !== false) || (t === 'rp' && m.rp); }
function renderTabs(){
  $('tabs').innerHTML = TABS.filter(function(t){ return tabOk(t[0]); }).map(function(t){ return '<button data-t="' + t[0] + '" class="' + (S.tab === t[0] ? 'on' : '') + '" style="position:relative">' + svg(t[2]) + t[1] + (t[0] === 'chat' && CT.unread ? '<span class="chat-badge" style="top:2px;right:calc(50% - 22px)">' + (CT.tag ? '@' : CT.unread > 9 ? '9+' : CT.unread) + '</span>' : '') + '</button>'; }).join('');
}
$('tabs').onclick = function(e){ var b = e.target.closest('button'); if (b) go(b.dataset.t); };
function setTitle(t, sub){ $('pageTitle').textContent = t; $('pageSub').textContent = sub || ''; }
function go(t, fresh){
  if (!tabOk(t)) t = 'home';
  closeCam(); closeModal(); S.tab = t; ls('wk_tab', t); renderTabs(); window.scrollTo(0, 0);
  chatStop(); clearInterval(OBI.t); ({ rp: pgRp, ob: pgOb, home: pgHome, count: pgCount, inb: pgInb, sw: pgSw, lok: pgLok, chat: pgChat, akun: pgAkun })[t](fresh);
}
function start(){
  $('vLogin').classList.add('hide'); $('vApp').classList.remove('hide'); $('tabs').classList.remove('hide');
  S.queue = ls('wk_queue') || []; qBadge(); net(); S.cnt.mode = ls('wk_cmode') || '';
  var m = S.me || {}; S.me = Object.assign({ count: /^(superadmin|supervisor|inventory)$/.test(m.role), inb: /^(superadmin|supervisor|spvinb|inbound)$/.test(m.role), sw: m.role !== 'picker', lok: /^(superadmin|supervisor|inventory)$/.test(m.role), rp: /^(superadmin|supervisor|inventory)$/.test(m.role), spv: /^(superadmin|supervisor|spvinb)$/.test(m.role) }, m);
  go(ls('wk_tab') || 'home'); flush(); SY.ver = null; syncCek(false); rakLoad(false);
}

/* =====================================================================
   REPLENISHMENT (Isi Rak PF) — storage → rak dedicated PF, Pamelo & Mandom
   ===================================================================== */
var RPA = { wh: '', cur: null };
var RPA_WH = { 'PAMELO VERTICAL JAKARTA': 'Pamelo', 'MANDOM JAKARTA': 'Mandom' };
function rpaData(){ return ls('wk_rp') || { tugas: [] }; }
function rpaSimpan(d){ ls('wk_rp', d); }
function pgRp(fresh){
  setTitle('Isi Rak PF', 'v' + APP_VER);
  if (!rpaData().at) $('page').innerHTML = loading();
  else rpaList();
  call('rp_app_list').then(function(r){
    var lama = rpaData(), lok = {};
    (lama.tugas || []).forEach(function(t){ if (t._lokal) lok[t.id] = t; });           // ambil/taruh yang masih antre di HP
    var tg = (r.tugas || []).map(function(t){ var l = lok[t.id]; return l ? Object.assign(t, { status: l.status, qty_ambil: l.qty_ambil, _lokal: 1 }) : t; })
      .filter(function(t){ return !(lok[t.id] && lok[t.id].status === 'SELESAI'); });
    rpaSimpan({ tugas: tg, stat: r.stat || {}, at: Date.now() });
    if (S.tab === 'rp' && !RPA.cur) rpaList();
  }).catch(function(e){ if (S.tab !== 'rp') return; if (rpaData().at) toast('Offline — memakai daftar tugas terakhir di HP'); else $('page').innerHTML = '<div class="note warn">' + esc(e.message) + '</div>'; });
}
function rpaList(){
  RPA.cur = null; setTitle('Isi Rak PF', 'v' + APP_VER);
  var d = rpaData(), st = d.stat || {}, all = (d.tugas || []).filter(function(t){ return !RPA.wh || t.wh === RPA.wh; });
  var bawa = all.filter(function(t){ return t.status === 'DIAMBIL'; }), usul = all.filter(function(t){ return t.status === 'USULAN'; });
  var row = function(t){ return '<button class="card" style="width:100%;text-align:left;display:block;margin-bottom:8px;cursor:pointer;font:inherit" onclick="rpaBuka(' + t.id + ')">' +
    '<div style="display:flex;justify-content:space-between;gap:8px"><b>' + esc(t.sku) + '</b><b style="font-size:17px">' + fmt(t.status === 'DIAMBIL' ? t.qty_ambil : t.qty) + ' pcs</b></div>' +
    '<div class="small muted">' + esc(t.judul || '') + '</div>' +
    '<div class="small" style="margin-top:6px">' + esc(RPA_WH[t.wh] || t.wh) + ' · <b>' + esc(t.rak_asal) + '</b> → <b style="color:var(--pri)">' + esc(t.rak_tujuan) + '</b>' + (t.sumber === 'BULK' ? ' · pemindahan' : '') + (t._lokal ? ' · <span style="color:var(--warn)">antre di HP</span>' : '') + '</div></button>'; };
  var h = '<div class="cnt-bar"><div class="small muted">Ambil barang dari rak storage, taruh di rak PF dedicated. Hasilnya dibuatkan file impor Pemindahan Barang BigSeller oleh supervisor di web.</div>' +
    '<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">' + [['', 'Semua']].concat(Object.keys(RPA_WH).map(function(w){ return [w, RPA_WH[w]]; })).map(function(x){
      return '<button class="btn sm' + (RPA.wh === x[0] ? ' pri' : '') + '" onclick="RPA.wh=\'' + x[0] + '\';rpaList()">' + esc(x[1]) + '</button>'; }).join('') +
    '<button class="btn sm" onclick="pgRp(true)">↻</button></div></div>';
  if (st.STOK_KURANG || st.TANPA_RAK) h += '<div class="note warn small" style="margin-bottom:10px">' + (st.STOK_KURANG ? st.STOK_KURANG + ' SKU stok storage kurang' : '') + (st.STOK_KURANG && st.TANPA_RAK ? ' · ' : '') + (st.TANPA_RAK ? st.TANPA_RAK + ' SKU belum punya rak PF' : '') + ' — dicek supervisor di web.</div>';
  if (bawa.length) h += '<div class="sec">Sedang dibawa — taruh di rak PF (' + bawa.length + ')</div>' + bawa.map(row).join('');
  h += '<div class="sec">Perlu diambil (' + usul.length + ')</div>' + (usul.length ? usul.map(row).join('') : '<div class="card empty">Tidak ada tugas isi rak.' + (d.at ? '<div class="small" style="margin-top:6px">Data ' + new Date(d.at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + '</div>' : '') + '</div>');
  $('page').innerHTML = h;
}
function rpaCari(id){ return (rpaData().tugas || []).filter(function(t){ return t.id === id; })[0]; }
function rpaBuka(id){
  var t = rpaCari(id); if (!t) { rpaList(); return; } RPA.cur = id;
  var ambil = t.status === 'USULAN';
  setTitle(ambil ? 'Ambil' : 'Taruh', 'Isi Rak PF');
  var inp = function(id, lbl, ph, mode){ return '<label class="small" style="font-weight:700;color:var(--ink2);display:block;margin-top:12px">' + lbl + '</label><div class="row2"><input class="txt" id="' + id + '"' + (mode ? ' inputmode="' + mode + '"' : '') + ' placeholder="' + ph + '" autocomplete="off"><button class="btn" id="' + id + 'S">' + svg('scan') + '</button></div>'; };
  var h = '<button class="btn sm" onclick="rpaList()">← Daftar</button><div class="card" style="margin-top:10px"><b style="font-size:16px">' + esc(t.sku) + '</b><div class="small muted">' + esc(t.judul || '') + (t.gtin ? ' · GTIN ' + esc(t.gtin) : '') + '</div>' +
    '<div style="display:flex;gap:10px;margin-top:10px"><div style="flex:1" class="card"><div class="small muted">Dari rak storage</div><b>' + esc(t.rak_asal) + '</b></div><div style="flex:1" class="card"><div class="small muted">Ke rak PF</div><b style="color:var(--pri)">' + esc(t.rak_tujuan) + '</b></div></div>' +
    '<div class="small" style="margin-top:8px">' + esc(RPA_WH[t.wh] || t.wh) + (t.kebutuhan ? ' · kebutuhan order ' + fmt(t.kebutuhan) : '') + '</div></div>';
  if (ambil) {
    h += '<div class="card" style="margin-top:10px"><b>1. Ambil dari ' + esc(t.rak_asal) + '</b>' + inp('rpaR', 'Scan label rak asal', 'Scan / ketik rak') + inp('rpaB', 'Scan barang', 'Scan barcode / ketik SKU', '') +
      '<label class="small" style="font-weight:700;color:var(--ink2);display:block;margin-top:12px">Qty diambil (maks ' + fmt(t.qty) + ')</label><input class="txt" id="rpaQ" inputmode="numeric" value="' + t.qty + '">' +
      '<button class="btn pri" style="width:100%;margin-top:14px" onclick="rpaAmbil()">Sudah diambil</button></div>';
  } else {
    h += '<div class="card" style="margin-top:10px"><b>2. Taruh ' + fmt(t.qty_ambil) + ' pcs di ' + esc(t.rak_tujuan) + '</b>' + inp('rpaT', 'Scan label rak PF tujuan', 'Scan / ketik rak') +
      '<button class="btn pri" style="width:100%;margin-top:14px" onclick="rpaTaruh()">Sudah ditaruh</button></div>';
  }
  $('page').innerHTML = h;
  [['rpaR', 1], ['rpaB', 0], ['rpaT', 1]].forEach(function(x){ var b = $(x[0] + 'S'); if (b) b.onclick = function(){ openCam(function(c){ $(x[0]).value = x[1] ? rakBersih(c) : c; }); }; });
}
function rpaRakSama(a, b){ return rakNorm(rakBersih(a)) === rakNorm(rakBersih(b)); }
function rpaUbah(id, ub){ var d = rpaData(); d.tugas = (d.tugas || []).map(function(t){ return t.id === id ? Object.assign(t, ub) : t; }).filter(function(t){ return t.status !== 'SELESAI' || t._lokal; }); rpaSimpan(d); }
function rpaAmbil(){
  var t = rpaCari(RPA.cur); if (!t) return rpaList();
  var r = $('rpaR').value.trim(), b = $('rpaB').value.trim(), q = Number($('rpaQ').value);
  if (!r) { scanFb('err', 'scan rak'); toast('Scan label rak asal dulu.'); return; }
  if (!rpaRakSama(r, t.rak_asal)) { scanFb('err', 'rak salah'); toast('Rak salah. Ambil dari ' + t.rak_asal, 5000); return; }
  var bu = up(b); if (!b || (bu !== up(t.sku) && (!t.gtin || bu !== up(t.gtin)))) { scanFb('err', 'barang salah'); toast(b ? 'Barang tidak cocok dengan ' + t.sku : 'Scan barangnya dulu.', 5000); return; }
  if (!(q > 0) || q > t.qty || q % 1) { toast('Qty harus 1 sampai ' + t.qty); return; }
  var selesai = function(lokal){ rpaUbah(t.id, { status: 'DIAMBIL', qty_ambil: q, _lokal: lokal ? 1 : 0 }); scanFb('ok', 'diambil'); toast(lokal ? 'Tersimpan di HP, dikirim saat ada sinyal.' : 'Diambil ' + q + ' pcs. Sekarang taruh di ' + t.rak_tujuan, 4000); rpaBuka(t.id); };
  kirim('rp_app_ambil', { p_id: t.id, p_rak: t.rak_asal, p_qty: q }, 'Ambil ' + t.sku).then(function(){ selesai(false); })
    .catch(function(e){ if (e.code === 'QUEUED') selesai(true); else toast(e.message, 6000); });
}
function rpaTaruh(){
  var t = rpaCari(RPA.cur); if (!t) return rpaList();
  var r = $('rpaT').value.trim();
  if (!r) { scanFb('err', 'scan rak'); toast('Scan label rak PF dulu.'); return; }
  if (!rpaRakSama(r, t.rak_tujuan)) { scanFb('err', 'rak salah'); toast('Bukan rak dedicated SKU ini. Taruh di ' + t.rak_tujuan, 5000); return; }
  var selesai = function(lokal){ rpaUbah(t.id, { status: 'SELESAI', _lokal: lokal ? 1 : 0 }); scanFb('ok', 'selesai'); toast(lokal ? 'Tersimpan di HP, dikirim saat ada sinyal.' : 'Selesai: ' + t.sku + ' di ' + t.rak_tujuan, 4000); rpaList(); };
  kirim('rp_app_taruh', { p_id: t.id, p_rak: t.rak_tujuan, p_qty: t.qty_ambil }, 'Taruh ' + t.sku).then(function(){ selesai(false); })
    .catch(function(e){ if (e.code === 'QUEUED') selesai(true); else toast(e.message, 6000); });
}

/* =====================================================================
   BERANDA
   ===================================================================== */
function pgHome(){
  setTitle('Beranda', 'WMS KAPUK · ' + ((S.me && S.me.nama) || ''));
  var p = $('page'); if (!S.home) p.innerHTML = loading();
  call('app_home').then(function(h){
    h = h || {}; S.home = h; S.me = Object.assign(S.me || {}, h.me); ls('wk_me', S.me); renderTabs();
    if (S.tab === 'home') homeRender();
  }).catch(function(e){ if (S.tab === 'home') { if (S.home) homeRender(); else p.innerHTML = '<div class="note warn">' + esc(e.message) + '</div>'; } });
  if (!S.trenAt || Date.now() - S.trenAt > 300000) {
    call('dash_tren_app', { p_hari: 14 }).then(function(t){ S.tren = t || {}; S.trenAt = Date.now(); if (S.tab === 'home' && S.home) homeRender(); }).catch(function(){});
  }
}
function homeRender(){
  if (typeof dvCss === 'function') dvCss();
  var h = S.home || {}; ['rcv', 'put', 'grn', 'sw'].forEach(function(k){ h[k] = h[k] || {}; }); h.gagal = h.gagal || [];
  var m = h.me || S.me || {}, c = h.count || {}, jam = new Date().getHours();
  var sapa = jam < 4 ? 'Selamat malam' : jam < 11 ? 'Selamat pagi' : jam < 15 ? 'Selamat siang' : jam < 19 ? 'Selamat sore' : 'Selamat malam';
  var tr = (S.tren && S.tren.hari) || [], hi = tr.length ? tr[tr.length - 1] : null, kmr = tr.length > 1 ? tr[tr.length - 2] : null;
  var kol = function(k){ return tr.slice(-7).map(function(r){ return Number(r[k]) || 0; }); };
  var sp = function(k, col){ return tr.length && typeof dvSpark === 'function' ? dvSpark(kol(k), col) : ''; };
  var card = function(t, tab, ic, col, v, hint, seg, spk, cls){ return '<button class="hcard ' + (cls || '') + '" onclick="' + (seg ? 'S.ib.seg=\'' + seg + '\';' : '') + 'go(\'' + tab + '\')"><div class="hc-t"><div class="ic" style="background:' + col + '">' + svg(ic) + '</div><b>' + t + '</b></div><div class="v">' + v + '</div><div class="h">' + hint + '</div>' + (spk || '') + '</button>'; };
  var kecil = function(x){ return '<small> ' + x + '</small>'; };
  var cards = [];
  if (m.count) cards.push(card('Counting', 'count', 'count', 'linear-gradient(135deg,#2563eb,#7c3aed)', fmt(c.done) + kecil('/ ' + fmt(c.total)), 'baris DCC ' + esc(c.tgl || '-') + (c.saya ? ' · saya ' + c.saya : ''), '', sp('cc', 'var(--dv1)')));
  if (m.inb) {
    cards.push(card('Receiving', 'inb', 'rcv', 'linear-gradient(135deg,#0ea5e9,#0284c7)', fmt(h.rcv.po) + kecil('PO'), fmt(h.rcv.sku) + ' SKU belum diterima', 'rcv', sp('rcv', 'var(--dv1)'), h.rcv.po ? 'warn' : ''));
    cards.push(card('Putaway', 'inb', 'put', 'linear-gradient(135deg,#f59e0b,#ea580c)', fmt(h.put.sku) + kecil('SKU'), fmt(h.put.pcs) + ' pcs di ' + h.put.po + ' PO', 'put', sp('put', 'var(--dv2)'), h.put.sku ? 'warn' : ''));
    cards.push(card('Validasi GRN', 'inb', 'grn', 'linear-gradient(135deg,#db2777,#9333ea)', fmt(h.grn.open) + kecil('tugas'), fmt(h.grn.sku) + ' SKU belum dihitung', 'grn'));
  }
  if (/^(superadmin|supervisor|inventory)$/.test(m.role)) cards.push(card('Label lokasi', 'lok', 'lok', 'linear-gradient(135deg,#0891b2,#4f46e5)', 'Tempel', 'scan QR rak + cek barang'));
  if (m.rp) { var rpn = (ls('wk_rp') || {}).tugas || []; cards.push(card('Isi Rak PF', 'rp', 'sw', 'linear-gradient(135deg,#7c3aed,#0891b2)', fmt(rpn.length) + kecil('tugas'), 'replenishment storage → PF', '', '', rpn.length ? 'warn' : '')); }
  cards.push(card('Instan', 'ob', 'out', 'linear-gradient(135deg,#ef4444,#f59e0b)', 'Cek', 'kode pickup · sudah cetak?'));
  if (m.sw) cards.push(card('Sweeping', 'sw', 'sw', 'linear-gradient(135deg,#16a34a,#0d9488)', fmt(h.sw.aktif) + kecil('sesi aktif'), 'scan rak A–Z'));
  var gagal = h.gagal || [];
  /* angka besar di hero: hari ini */
  var hs = [];
  if (m.count) hs.push(['Counting', (c.total ? Math.round(c.done / c.total * 100) : 0) + '%', fmt(c.done) + ' baris']);
  if (m.inb && hi) { hs.push(['Diterima', dvNum(hi.rcv), 'pcs hari ini']); hs.push(['Putaway', dvNum(hi.put), 'pcs hari ini']); }
  if (!hs.length && hi) hs.push(['Order masuk', dvNum(hi.order), 'hari ini']);
  /* tren 7 hari */
  var SEG = [];
  if (m.inb) SEG.push(['inb', 'Inbound', [{ k: 'rcv', lbl: 'Diterima', col: 'var(--dv1)' }, { k: 'put', lbl: 'Putaway', col: 'var(--dv2)' }]]);
  if (m.count) SEG.push(['cnt', 'Counting', [{ k: 'cc', lbl: 'Baris dihitung', col: 'var(--dv1)' }, { k: 'cc_sel', lbl: 'Selisih', col: 'var(--dv2)' }]]);
  if (m.spv || !SEG.length) SEG.push(['ob', 'Outbound', [{ k: 'order', lbl: 'Order masuk', col: 'var(--dv1)' }, { k: 'label', lbl: 'Label dicetak', col: 'var(--dv2)' }]]);
  var sg = SEG.filter(function(x){ return x[0] === S.trSeg; })[0] || SEG[0];
  var trHtml = '';
  if (tr.length && typeof dvBars === 'function') {
    var r7 = tr.slice(-7), tot = function(k){ return r7.reduce(function(a, r){ return a + (Number(r[k]) || 0); }, 0); };
    trHtml = '<div class="sec">Tren 7 hari</div><div class="card db-apk">' +
      (SEG.length > 1 ? '<div class="db-seg" style="margin-bottom:10px">' + SEG.map(function(x){ return '<button class="' + (x === sg ? 'on' : '') + '" onclick="S.trSeg=\'' + x[0] + '\';homeRender()">' + x[1] + '</button>'; }).join('') + '</div>' : '') +
      '<div class="db-sum">' + sg[2].map(function(x){ return '<div>' + x.lbl + '<b>' + fmt(tot(x.k)) + '</b></div>'; }).join('') + '</div>' +
      '<div class="db-lg">' + sg[2].map(function(x){ return '<span><i style="background:' + x.col + '"></i>' + x.lbl + '</span>'; }).join('') + '</div>' +
      dvBars(r7, sg[2], 210, 360) + '<div class="small muted" style="margin-top:6px">Ketuk batang untuk lihat angka per hari.</div></div>';
  } else if (!S.tren) trHtml = '<div class="sec">Tren 7 hari</div><div class="card">' + loading() + '</div>';
  var pc = c.total ? Math.round(c.done / c.total * 100) : 0;
  $('page').innerHTML = '<div class="hero hero2"><div class="hi">' + sapa + ',</div><h1>' + esc(m.nama) + '</h1><div class="r">' + esc(({ superadmin: 'Superadmin', supervisor: 'Supervisor', spvinb: 'Supervisor Inbound', inventory: 'Tim Inventory', inbound: 'Tim Inbound', picker: 'Picker' })[m.role] || m.role) + ' · sinkron Sheet ' + (SY.d && SY.d.beat && SY.d.beat.tick ? agoTxt(SY.d.beat.tick.detik) : esc(h.sync || '-')) + '</div>' +
      (hs.length ? '<div class="hs">' + hs.slice(0, 3).map(function(x){ return '<div><span>' + x[0] + '</span><b>' + x[1] + '</b><em>' + x[2] + '</em></div>'; }).join('') + '</div>' : '') + '</div>' +
    (S.queue.length ? '<div class="note warn" style="margin-bottom:12px">' + S.queue.length + ' input masih di HP (belum terkirim). Tekan ↻ di atas saat ada sinyal.</div>' : '') +
    (gagal.length ? '<div class="note warn" style="margin-bottom:12px"><b>' + gagal.length + ' input gagal masuk Google Sheet</b>' + gagal.map(function(g){ return '<div class="small" style="margin-top:4px">' + esc(g.jam) + ' · ' + esc(kindLbl(g.kind)) + ' ' + esc(g.ref) + ' — ' + esc(g.msg) + '</div>'; }).join('') + '<div class="small" style="margin-top:6px">Perbaiki lewat menu yang sama, lalu simpan ulang.</div></div>' : '') +
    '<div class="hgrid">' + cards.join('') + '</div>' + trHtml +
    (m.spv && SY.d && SY.d.gagal_semua ? '<button class="note warn" style="width:100%;text-align:left;margin:12px 0;border:1px solid #fecaca;cursor:pointer;font:inherit" onclick="gagalOpen()"><b>⚠ ' + SY.d.gagal_semua + ' input tim gagal masuk Google Sheet</b><div class="small" style="margin-top:4px">Ketuk untuk lihat, kirim ulang, atau abaikan.</div></button>' : '') +
    (m.spv ? '<div class="sec">Supervisor</div><div class="card"><div style="display:flex;align-items:center;gap:14px">' + (typeof dvRing === 'function' ? dvRing(pc, 'var(--dv3)', 78) : '') + '<div style="flex:1;min-width:0"><b style="font-size:15px">Counting hari ini</b><div class="small muted" style="margin-top:3px">' + fmt(c.done) + ' / ' + fmt(c.total) + ' baris · ' + fmt(c.selisih) + ' selisih</div><div class="small muted">antrean ke Sheet ' + fmt(h.antre) + (kmr ? ' · kemarin ' + fmt(kmr.cc) + ' baris' : '') + '</div></div></div>' +
      '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn sm" onclick="gagalOpen()">⚠ <span>Input gagal</span></button><a class="btn sm" href="../dashboard/">' + svg('count') + '<span>Dashboard DCC</span></a><a class="btn sm" href="' + WEB_LAMA + '" target="_blank" rel="noopener">' + svg('web') + '<span>Web lengkap</span></a></div></div>' : '') +
    '<div class="small muted" style="text-align:center;margin-top:18px">Input dari aplikasi masuk ke Google Sheet ±1 menit · versi ' + APP_VER + '</div>';
}
function kindLbl(k){ return ({ RECEIVE: 'Receiving', PUTAWAY: 'Putaway', GRN_SAVE: 'Validasi GRN', SW_SAVE: 'Sweeping' })[k] || k; }

/* =====================================================================
   COUNTING (DCC) – sama dengan web Counting
   ===================================================================== */
var CF = [['belum', 'Belum'], ['sudah', 'Sudah'], ['selisih', 'Selisih'], ['gtin', 'Butuh GTIN'], ['semua', 'Semua']];
function cStOf(it){ return it.fis == null ? '' : it.st || (it.fis === it.sys ? 'Match' : it.fis > it.sys ? 'Over' : 'Short'); }
function cPtn(it){ return !!it.ambil || /PAKET TIDAK NORMAL/i.test(it.src || ''); }
function cMode(){ return S.cnt.mode === 'ptn' ? 'ptn' : ''; }
function cBase(){ var p = cMode() === 'ptn'; return S.cnt.items.filter(function(it){ return cPtn(it) === p; }); }
function cInF(it, f){ var st = cStOf(it); return f === 'semua' || (f === 'belum' && !st) || (f === 'sudah' && st) || (f === 'selisih' && st && st !== 'Match') || (f === 'gtin' && it.need_gtin && !it.gtin_in); }
function pgCount(){
  var PT = cMode() === 'ptn';
  setTitle(PT ? 'Paket TN' : 'Counting', PT ? 'Counting SKU paket tidak normal' : 'Daily cycle count');
  $('page').innerHTML = (PT ? '<div class="note warn" style="margin-bottom:10px"><b>Counting paket tidak normal</b> – cari & hitung SKU yang ditunggu pesanan. Hasilnya <b>tidak</b> masuk hasil DCC reguler.</div>' : '') + '<div class="cnt-bar"><div class="cnt-top"><div class="search">' + svg('search') + '<input id="cq" placeholder="Scan / ketik rak, SKU atau GTIN" autocomplete="off" value="' + esc(S.cnt.q) + '"></div><button class="scan-btn" id="cScan">' + svg('scan') + '<span>Scan</span></button></div>' +
    '<div class="bar"><div id="cBar" style="width:0"></div></div><div class="prog-line"><span id="cInfo">–</span><button class="btn sm" id="cAdd">＋ SKU</button></div><div class="chips" id="cChips" style="margin-top:10px"></div></div><div id="cList">' + loading() + '</div>';
  $('cq').oninput = function(){ S.cnt.q = this.value; cRender(); };
  $('cq').onkeydown = function(e){ if (e.key === 'Enter') cCari(this.value); };
  $('cScan').onclick = function(){ openCam(cCari); };
  $('cAdd').onclick = function(){ cAddOpen(''); };
  $('cChips').onclick = function(e){ var b = e.target.closest('button'); if (b) { S.cnt.f = b.dataset.f; cRender(); } };
  $('cList').onclick = function(e){ var d = e.target.closest('.it'); if (d) cOpen(d.dataset.id); };
  var c = ls('wk_cnt'); if (c && !S.cnt.items.length) { S.cnt.items = c.items || []; S.cnt.tgl = c.tgl; }
  if (S.cnt.items.length) cRender();
  cLoad();
}
function cLoad(silent){
  return call('count_list').then(function(d){
    var pend = {}; S.queue.forEach(function(x){ if (x.fn === 'count_save') pend[x.body.p_id] = x.body; });
    S.cnt.tgl = d.tgl;
    S.cnt.items = (d.items || []).map(function(it){ var p = pend[it.id]; if (p) { it.good = p.p_good; it.dmg = p.p_dmg; it.fis = p.p_good == null ? null : p.p_good + (p.p_dmg || 0); it.st = null; it.pend = true; } return it; });
    ls('wk_cnt', { tgl: S.cnt.tgl, items: S.cnt.items }); if (S.tab === 'count') cRender();
  }).catch(function(e){ if (!silent && S.tab === 'count') { toast('Gagal memuat: ' + e.message + ' (pakai data terakhir)', 4000); if (!S.cnt.items.length) $('cList').innerHTML = '<div class="note warn">' + esc(e.message) + '</div>'; } });
}
function cHariIni(){ return new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10); }
function cLama(){ return !!(S.cnt.tgl && S.cnt.items.length && String(S.cnt.tgl).slice(0, 10) !== cHariIni()); }
function cRender(){
  if (!$('cList')) return;
  var PT = cMode() === 'ptn', I = cBase(), nn = {}; CF.forEach(function(f){ nn[f[0]] = I.filter(function(it){ return cInF(it, f[0]); }).length; });
  $('cBar').style.width = (I.length ? Math.round(nn.sudah / I.length * 100) : 0) + '%';
  $('cInfo').textContent = (S.cnt.tgl || '-') + ' · ' + nn.sudah + ' / ' + I.length + ' baris';
  setTitle(PT ? 'Paket TN' : 'Counting', (S.cnt.tgl || '') + ' · ' + nn.sudah + '/' + I.length + ' baris');
  $('cChips').innerHTML = CF.map(function(f){ return '<button class="chip' + (S.cnt.f === f[0] ? ' on' : '') + '" data-f="' + f[0] + '">' + f[1] + '<span class="n">' + nn[f[0]] + '</span></button>'; }).join('');
  var q = up(S.cnt.q), L = I.filter(function(it){ return cInF(it, S.cnt.f) && (!q || (up(it.rak) + ' ' + up(it.sku) + ' ' + up(it.gtin) + ' ' + up(it.gtin_in) + ' ' + up(it.judul)).indexOf(q) >= 0); });
  var lamaH = cLama() ? '<div class="note warn" style="margin-bottom:10px"><b>⚠ Daftar lama tanggal ' + esc(String(S.cnt.tgl).slice(0, 10)) + ' – jangan dihitung.</b><br>Daftar hari ini belum dibuat supervisor. Hasil hitung dari daftar lama tidak akan masuk sistem. Tarik ke bawah untuk muat ulang setelah supervisor klik Proses.</div>' : '';
  $('cList').innerHTML = lamaH + (L.length ? '<div class="items">' + L.slice(0, 250).map(function(it){
    var st = cStOf(it);
    return '<div class="it' + (st ? ' s-' + st : '') + '" data-id="' + esc(it.id) + '">' + thumb(it.img) + '<div class="info"><div class="rk">' + esc(it.rak) + (it.src ? ' <span class="tag t-warn">' + esc(it.src) + '</span>' : '') + '</div><div class="sk">' + esc(it.sku) + '</div><div class="jd">' + esc(it.judul || '') + '</div>' +
      '<div style="margin-top:4px;display:flex;gap:4px;flex-wrap:wrap">' + (it.need_gtin && !it.gtin_in ? '<span class="tag t-warn">Butuh GTIN</span>' : '') + (st ? '<span class="tag ' + (st === 'Match' ? 't-ok' : 't-bad') + '">' + st + ' · fisik ' + it.fis + '</span>' : '') +
      (it.pend ? '<span class="tag t-gray">⏳ di HP</span>' : it.synced === false ? '<span class="tag t-gray">↻ ke Sheet</span>' : '') + (it.sync_err ? '<span class="tag t-bad">gagal sinkron</span>' : '') + '</div></div>' +
      '<div class="qb"><div class="l">Sistem</div><div class="v">' + it.sys + '</div><div class="small muted">' + esc(it.wh || '') + '</div></div></div>';
  }).join('') + '</div>' + (L.length > 250 ? '<div class="muted small" style="text-align:center;margin-top:8px">+' + (L.length - 250) + ' lagi – persempit pencarian</div>' : '')
  : '<div class="card empty">' + (!I.length ? (PT ? 'Tidak ada SKU paket tidak normal hari ini.' : 'Belum ada daftar hitung hari ini.') : q ? '<b style="color:var(--ink)">“' + esc(S.cnt.q) + '” tidak ada di daftar hari ini.</b><div style="margin-top:10px;display:flex;gap:8px;justify-content:center"><button class="btn sm pri" onclick="cAddOpen(S.cnt.q)">Cari di stok &amp; tambah</button><button class="btn sm" onclick="S.cnt.q=\'\';$(\'cq\').value=\'\';cRender()">Hapus pencarian</button></div>' : 'Tidak ada baris di filter ini.') + '</div>');
}
function cCari(code){
  var c = up(code); if (!c) return; var I = cBase();
  var byRak = I.filter(function(it){ return up(it.rak) === c; });
  if (byRak.length) { S.cnt.q = code; $('cq').value = code; S.cnt.f = 'semua'; cRender(); if (byRak.length === 1) cOpen(byRak[0].id); return; }
  var m = I.filter(function(it){ return up(it.sku) === c || up(it.gtin) === c || up(it.gtin_in) === c; });
  if (S.cnt.q) { var inRak = m.filter(function(it){ return up(it.rak) === up(S.cnt.q); }); if (inRak.length) m = inRak; }
  if (m.length === 1) { snd('half'); return cOpen(m[0].id); }
  S.cnt.q = code; $('cq').value = code; S.cnt.f = 'semua'; cRender(); if (!m.length) { scanFb('err', 'tidak ada'); toast('Tidak ada di daftar hari ini: ' + code, 3500); }
}
function qInput(id, val, lbl, cls){ return '<div class="bx ' + (cls || '') + '"><b>' + lbl + '</b><div class="qrow"><button type="button" onclick="qStep(\'' + id + '\',-1)">−</button><input id="' + id + '" type="number" inputmode="numeric" min="0" value="' + (val == null ? '' : val) + '"><button type="button" onclick="qStep(\'' + id + '\',1)">+</button></div></div>'; }
function qStep(id, k){ var q = $(id); q.value = Math.max(0, n(q.value) + k); q.dispatchEvent(new Event('input')); }
function cOpen(id){
  if (cLama()) { toast('Daftar lama (' + String(S.cnt.tgl).slice(0, 10) + ') – jangan dihitung. Tunggu daftar hari ini dari supervisor.', 5000); return; }
  var it = S.cnt.items.filter(function(x){ return x.id === id; })[0]; if (!it) return;
  var needG = it.need_gtin && !it.gtin_in, alt = (it.alt || []).filter(function(a){ return up(a.rak) !== up(it.rak); });
  modal('<div style="display:flex;gap:12px;align-items:center">' + thumb(it.img) + '<div style="flex:1;min-width:0"><div class="small" style="color:var(--pri);font-weight:800">' + esc(it.rak) + '</div><h3 style="word-break:break-all">' + esc(it.sku) + '</h3><div class="small muted">' + esc(it.judul || '') + '</div></div></div>' +
    '<div class="cmp"><div><div class="l">Sistem</div><div class="v">' + it.sys + '</div></div><div><div class="l">Fisik</div><div class="v" id="fTot">' + (it.fis == null ? '-' : it.fis) + '</div></div><div><div class="l">Selisih</div><div class="v" id="fSel">-</div></div></div>' +
    (alt.length ? '<div class="small muted">Lokasi lain: ' + alt.map(function(a){ return esc(a.rak) + ' (' + a.qty + ')'; }).join(', ') + '</div>' : '') +
    (it.ambil ? '<div class="note warn" style="margin-top:8px">Paket tidak normal: ada pesanan yang menunggu SKU ini.</div>' : '') +
    '<div class="fm"><div class="gq" style="margin-top:10px">' + qInput('fG', it.good, 'Good', 'good') + qInput('fD', it.dmg, 'Damage', 'dmg') + '</div>' +
    (needG || it.gtin_in ? '<label>GTIN / barcode produk' + (needG ? ' <span class="tag t-warn">wajib</span>' : '') + '</label><div class="row2"><input class="txt" id="fGt" inputmode="numeric" value="' + esc(it.gtin_in && it.gtin_in !== 'TANPA BARCODE' ? it.gtin_in : '') + '" placeholder="8–14 digit"><button class="btn" id="fGtS">' + svg('scan') + '</button></div>' +
      '<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="fNb"' + (it.gtin_in === 'TANPA BARCODE' ? ' checked' : '') + '> Produk tidak ada barcode</label>' : '') +
    '<div class="gd"><div><label>Expired (opsional)</label><input class="txt" id="fEd" placeholder="dd/mm/yyyy" value="' + esc(it.ed || '') + '"></div><div><label>Keterangan</label><input class="txt" id="fK" value="' + esc(it.ket || '') + '"></div></div>' +
    '<details style="margin-top:10px"' + (it.lok ? ' open' : '') + '><summary class="small" style="font-weight:700;color:var(--ink2)">Barang ada di lokasi lain / salah lokasi</summary><div class="gd"><div><label>Lokasi sebenarnya</label><input class="txt" id="fL" value="' + esc(it.lok || '') + '"></div><div><label>Qty di lokasi itu</label><input class="txt" id="fLq" type="number" inputmode="numeric" value="' + (it.lok_q == null ? '' : it.lok_q) + '"></div></div></details>' +
    (it.pic ? '<div class="small muted" style="margin-top:8px">Terakhir: ' + esc(it.pic) + (it.jam ? ' · ' + esc(it.jam) : '') + '</div>' : '') +
    (it.sync_err ? '<div class="note warn" style="margin-top:8px">Gagal masuk Google Sheet: ' + esc(it.sync_err) + '</div>' : '') + '</div>' +
    '<div class="acts"><button class="btn" onclick="closeModal()">Tutup</button><button class="btn" id="fH" title="Riwayat">📜</button>' + (it.fis != null ? '<button class="btn danger" id="fDel">Hapus</button>' : '') + '<button class="btn pri" id="fS" style="flex:1;justify-content:center">Simpan</button></div>',
    function(){
      var prev = function(){ var g = $('fG').value.trim(), d = $('fD').value.trim(); if (g === '' && d === '') { $('fTot').textContent = '-'; $('fSel').textContent = '-'; return; } var t = n(g) + n(d), s = t - it.sys; $('fTot').textContent = t; $('fSel').textContent = (s > 0 ? '+' : '') + s; $('fSel').style.color = s === 0 ? 'var(--ok)' : s > 0 ? 'var(--warn)' : 'var(--bad)'; };
      $('fG').oninput = prev; $('fD').oninput = prev; prev();
      $('fH').onclick = function(){ cHist(it.wh, it.sku); };
      if ($('fGtS')) $('fGtS').onclick = function(){ openCam(function(code){ $('fGt').value = code; }); };
      if ($('fDel')) $('fDel').onclick = function(){ if (confirm('Hapus hasil hitung baris ini?')) cSimpan(it, null, null); };
      $('fS').onclick = function(){
        var g = $('fG').value.trim(), d = $('fD').value.trim();
        if (g === '' || +g < 0 || +g % 1) return toast('Isi qty Good (angka bulat ≥ 0).');
        if (d !== '' && (+d < 0 || +d % 1)) return toast('Qty Damage tidak valid.');
        if (needG && !$('fNb').checked && !/^\d{8,14}$/.test($('fGt').value.replace(/\s/g, ''))) return toast('GTIN wajib 8–14 digit, atau centang "tidak ada barcode".', 3500);
        cSimpan(it, +g, d === '' ? 0 : +d);
      };
      setTimeout(function(){ var f = $('fG'); if (f && f.value === '') f.focus(); }, 150);
    });
}
function cSimpan(it, g, d){
  var body = { p_id: it.id, p_good: g, p_dmg: d, p_gtin: $('fGt') ? $('fGt').value.replace(/\s/g, '') || null : null, p_nobarcode: $('fNb') ? $('fNb').checked : false,
    p_ed: $('fEd').value.trim() || null, p_ket: $('fK').value.trim() || null, p_lok: $('fL').value.trim() || null, p_lok_q: $('fLq').value === '' ? null : +$('fLq').value };
  var st = g == null ? null : (g + d === it.sys ? 'Match' : g + d > it.sys ? 'Over' : 'Short');
  var b = $('fS'); busy(b, true, 'Menyimpan…');
  S.queue = S.queue.filter(function(q){ return !(q.fn === 'count_save' && q.body.p_id === it.id); });
  kirim('count_save', body, it.rak + ' ' + it.sku).then(function(r){
    Object.assign(it, { good: r.good, dmg: r.dmg, fis: r.fis, st: r.st, pic: r.pic, jam: r.jam, synced: false, pend: false, sync_err: null });
    closeModal(); if (g == null) snd('half'); else if (r.st === 'Match') scanFb('ok', 'sesuai'); else scanFb('err', r.st === 'Over' ? 'lebih' : r.st === 'Short' ? 'kurang' : 'tersimpan'); toast(g == null ? 'Hasil dihapus' : '✔ Tersimpan · ' + r.st); cRender();
  }).catch(function(e){
    if (e.code === 'QUEUED') { Object.assign(it, { good: g, dmg: d, fis: g == null ? null : g + d, st: st, pend: true }); closeModal(); scanFb(st === 'Match' ? 'ok' : 'err', st === 'Match' ? 'sesuai' : st === 'Over' ? 'lebih' : st === 'Short' ? 'kurang' : 'tersimpan'); toast('Sinyal hilang – disimpan di HP, dikirim otomatis nanti.', 3500); cRender(); return; }
    busy(b, false); toast(e.message, 5000);
  });
}
function cHist(wh, sku){
  modal('<h3 style="word-break:break-all">' + esc(sku) + '</h3><p class="desc">' + esc(wh) + ' · riwayat hitung 45 hari</p><div id="hB">' + loading() + '</div><div class="acts"><button class="btn" onclick="closeModal()">Tutup</button></div>');
  call('sku_hist', { p_wh: wh, p_sku: sku }).then(function(r){
    var st = r.stok, rows = r.rows || [];
    $('hB').innerHTML = (st ? '<div class="note" style="margin-bottom:8px"><b>Stok sistem ' + st.tot + '</b> · ' + st.racks.map(function(x){ return esc(x.rak) + ' ' + x.qty + (x.alloc ? ' (alok ' + x.alloc + ')' : ''); }).join(' · ') + '</div>' : '') +
      (rows.length ? rows.map(function(x){ return '<div class="sw-it"><div class="s"><div style="color:var(--pri);font-size:12px">' + esc(x.rak) + '</div><div class="small muted" style="font-weight:500">' + esc(x.tgl) + ' ' + esc(x.jam || '') + ' · ' + esc(x.pic || '-') + '</div></div><div style="text-align:right"><span class="tag ' + (x.st === 'Match' ? 't-ok' : 't-bad') + '">' + esc(x.st || '-') + '</span><div class="small muted">' + (x.fis == null ? '-' : x.fis) + ' / ' + (x.sys == null ? '-' : x.sys) + '</div></div></div>'; }).join('') : '<div class="empty">Belum pernah dihitung 45 hari terakhir.</div>');
  }).catch(function(e){ $('hB').innerHTML = '<div class="note warn">' + esc(e.message) + '</div>'; });
}
function cAddOpen(q){
  if (cLama()) { toast('Daftar lama – tunggu daftar hari ini dari supervisor.', 4000); return; }
  modal('<h3>Tambah SKU ke hitungan</h3><p class="desc">Cari dari upload stok rak terakhir. Semua raknya masuk daftar hitung hari ini (±1 menit).</p>' +
    '<div class="row2"><input class="txt" id="aQ" placeholder="SKU, GTIN atau nama" value="' + esc(q || '') + '"><button class="btn" id="aS">' + svg('scan') + '</button><button class="btn pri" id="aGo">Cari</button></div><div id="aRes" style="margin-top:10px"></div><div class="acts"><button class="btn" onclick="closeModal()">Tutup</button></div>',
    function(){
      var goq = function(){
        var v = $('aQ').value.trim(); if (v.length < 3) return toast('Ketik minimal 3 huruf / angka.');
        $('aRes').innerHTML = loading('Mencari…');
        call('sku_search', { p_q: v }).then(function(L){
          L = L || [];
          $('aRes').innerHTML = L.length ? L.map(function(x, i){ return '<div class="sw-it" style="align-items:flex-start"><div class="s"><div>' + esc(x.sku) + '</div><div class="small muted" style="font-weight:500">' + esc(x.wh) + ' · ' + esc(x.judul || '') + '</div><div class="small muted" style="font-weight:500">Rak: ' + x.racks.slice(0, 5).map(function(r){ return esc(r.rak) + ' (' + r.qty + ')'; }).join(', ') + '</div>' +
            (x.hari_ini ? '<span class="tag t-ok">Sudah di daftar · ' + x.hari_ini + ' rak</span>' : '') + (x.menunggu ? ' <span class="tag t-warn">Menunggu diproses</span>' : '') + '</div><button class="btn sm pri" data-i="' + i + '"' + (x.menunggu ? ' disabled' : '') + '>Tambah</button></div>'; }).join('') : '<div class="empty">Tidak ditemukan.</div>';
          $('aRes').onclick = function(e){ var b = e.target.closest('button'); if (!b) return; var x = L[+b.dataset.i]; busy(b, true);
            call('sku_add', { p_wh: x.wh, p_sku: x.sku }).then(function(r){ toast(r.msg, 4000); b.innerHTML = 'Diminta ✔'; }).catch(function(e){ busy(b, false); toast(e.message, 4500); }); };
        }).catch(function(e){ $('aRes').innerHTML = '<div class="note warn">' + esc(e.message) + '</div>'; });
      };
      $('aGo').onclick = goq; $('aQ').onkeydown = function(e){ if (e.key === 'Enter') goq(); };
      $('aS').onclick = function(){ openCam(function(code){ $('aQ').value = code; goq(); }); };
      if (q && q.length >= 3) goq();
    });
}

/* =====================================================================
   INBOUND: Receiving · Putaway · Validasi GRN
   ===================================================================== */
function pgInb(fresh){
  setTitle('Inbound', 'Receiving · Putaway · Validasi GRN');
  $('page').innerHTML = '<div class="seg" id="iSeg"></div><div id="iBody">' + loading() + '</div>';
  $('iSeg').onclick = function(e){ var b = e.target.closest('button'); if (!b) return; S.ib.seg = b.dataset.s; S.ib.po = ''; S.ib.q = ''; S.gr.cur = ''; ibRender(); };
  var c = ls('wk_inb'); if (c && !S.inb) S.inb = c;
  var g = ls('wk_grn'); if (g && !S.grn) S.grn = g;
  if (S.inb || S.grn) ibRender();
  Promise.all([call('inb_data').then(function(d){ S.inb = d; ls('wk_inb', d); }), call('grn_data').then(function(d){ S.grn = d; ls('wk_grn', d); }).catch(function(){})])
    .then(function(){ S.inbAt = new Date(); if (S.tab === 'inb') ibRender(); })
    .catch(function(e){ if (S.tab === 'inb' && !S.inb) $('iBody').innerHTML = '<div class="note warn">' + esc(e.message) + '</div>'; else toast('Pakai data terakhir: ' + e.message, 4000); });
}
function ibPos(){ return (S.inb && S.inb.pos) || []; }
function ibLines(po){ return ((S.inb && S.inb.lines) || []).filter(function(l){ return !po || l.po === po; }); }
function lDone(l){ return l.rec > 0 || l.in_good != null; }
function ibRender(){
  if (!$('iSeg')) return;
  var rcvN = ibPos().filter(function(p){ return !p.tutup && ibLines(p.po).some(function(l){ return !lDone(l); }); }).length;
  var putN = ibLines().filter(function(l){ return l.good > l.put; }).length;
  var grnN = ((S.grn && S.grn.tasks) || []).length;
  setTitle('Inbound', 'Diperbarui ' + (S.inbAt || new Date()).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' · otomatis saat ada perubahan');
  $('iSeg').innerHTML = [['rcv', 'Receiving', rcvN], ['put', 'Putaway', putN], ['grn', 'Validasi GRN', grnN]].map(function(s){ return '<button data-s="' + s[0] + '" class="' + (S.ib.seg === s[0] ? 'on' : '') + '">' + s[1] + '<span class="n">' + s[2] + '</span></button>'; }).join('');
  if (S.ib.seg === 'grn') return grnRender();
  if (!S.inb) { $('iBody').innerHTML = loading(); return; }
  var put = S.ib.seg === 'put';
  var bar = '<div class="cnt-bar"><div class="cnt-top"><div class="search">' + svg('search') + '<input id="iq" placeholder="Scan / ketik No PO, SKU atau GTIN" autocomplete="off" value="' + esc(S.ib.q) + '"></div><button class="scan-btn" id="iScan">' + svg('scan') + '<span>Scan</span></button></div>' +
    '<button type="button" class="btn" id="iFoto" style="width:100%;justify-content:center;min-height:44px;margin-top:8px">' + svg('foto') + '<span>Validasi foto barang (AI)</span></button><div id="iFotoOut"></div><div id="iHead"></div></div>';
  $('iBody').innerHTML = bar + '<div id="iList"></div>';
  $('iq').oninput = function(){ S.ib.q = this.value; if (!S.ib.po) ibList(); };
  $('iq').onkeydown = function(e){ if (e.key === 'Enter') ibFind(this.value); };
  $('iScan').onclick = function(){ openCam(ibFind); };
  $('iFoto').onclick = function(){ ibFotoCari(put); };
  ibList();
}
function ibFind(v){
  var c = up(v); if (!c) return; var put = S.ib.seg === 'put';
  var need = function(l){ return put ? l.good > l.put : !lDone(l) || true; };
  if (S.ib.po) { var l = ibLines(S.ib.po).filter(function(x){ return up(x.sku) === c || (x.gtin && up(x.gtin) === c); })[0]; if (l) { $('iq').value = ''; S.ib.q = ''; snd('half'); return put ? putOpen(l.id) : rcvOpen(l.id); } }
  var p = ibPos().filter(function(x){ return up(x.po) === c || up(x.ref) === c; })[0];
  if (p) { S.ib.po = p.po; S.ib.q = ''; snd('half'); ibRender(); return; }
  var ls2 = ibLines().filter(function(x){ return (up(x.sku) === c || (x.gtin && up(x.gtin) === c)) && (put ? x.good > x.put : !lDone(x)); });
  if (ls2.length === 1) { S.ib.po = ls2[0].po; S.ib.q = ''; ibRender(); return put ? putOpen(ls2[0].id) : rcvOpen(ls2[0].id); }
  if (ls2.length > 1) { S.ib.q = c; $('iq').value = c; ibList(); toast('SKU ada di ' + ls2.length + ' PO – pilih PO-nya.'); return; }
  scanFb('err', 'tidak ditemukan'); toast('Tidak ditemukan: ' + v, 3500);
}
function ibList(){
  var put = S.ib.seg === 'put', q = up(S.ib.q);
  if (!S.ib.po) {
    var pos = ibPos().filter(function(p){ var ls2 = ibLines(p.po); return put ? ls2.some(function(l){ return l.good > l.put; }) : !p.tutup && ls2.some(function(l){ return !lDone(l); }); })
      .filter(function(p){ return !q || (up(p.po) + ' ' + up(p.ref) + ' ' + up(p.wh) + ' ' + ibLines(p.po).map(function(l){ return up(l.sku) + ' ' + up(l.gtin); }).join(' ')).indexOf(q) >= 0; });
    $('iHead').innerHTML = '<div class="prog-line"><span>' + (put ? 'Pilih PO untuk putaway' : 'Pilih PO yang barangnya datang') + '</span><span>' + pos.length + ' PO</span></div>';
    $('iList').innerHTML = pos.length ? '<div class="items">' + pos.map(function(p){
      var ls2 = ibLines(p.po), a = put ? ls2.filter(function(l){ return l.good > 0 && l.put >= l.good; }).length : ls2.filter(lDone).length, sisa = ls2.reduce(function(s, l){ return s + Math.max(0, l.good - l.put); }, 0);
      return '<div class="it" onclick="S.ib.po=\'' + jsq(p.po) + '\';S.ib.q=\'\';ibRender()"><div class="info"><div class="rk">' + esc(p.wh) + '</div><div class="sk">' + esc(p.po) + '</div><div class="jd">' + esc(p.ref || p.sup || '-') + ' · ' + esc(p.dibuat || '') + '</div></div>' +
        '<div class="qb"><div class="l">' + (put ? 'Sisa pcs' : 'SKU datang') + '</div><div class="v">' + (put ? fmt(sisa) : a + '<span style="font-size:13px;color:var(--ink3)"> / ' + ls2.length + '</span>') + '</div>' + (put ? '<span class="tag t-gray">' + a + '/' + ls2.length + ' SKU</span>' : '') + '</div></div>';
    }).join('') + '</div>' : '<div class="card empty">' + (put ? 'Tidak ada barang yang menunggu putaway.' : 'Tidak ada PO yang menunggu receiving.') + '</div>';
    return;
  }
  var p = ibPos().filter(function(x){ return x.po === S.ib.po; })[0] || {}, L = ibLines(S.ib.po);
  if (put) L = L.filter(function(l){ return l.good > 0 || l.rec > 0; });
  var dn = put ? L.filter(function(l){ return l.good > 0 && l.put >= l.good; }).length : L.filter(lDone).length;
  $('iHead').innerHTML = '<div style="display:flex;align-items:center;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn sm" onclick="S.ib.po=\'\';ibRender()">← Ganti PO</button><b style="word-break:break-all">' + esc(S.ib.po) + '</b></div><div class="small muted" style="margin-top:4px">' + esc(p.wh || '') + (p.ref ? ' · ref ' + esc(p.ref) : '') + '</div>' +
    '<div class="bar"><div style="width:' + (L.length ? Math.round(dn / L.length * 100) : 0) + '%"></div></div><div class="prog-line"><span>' + dn + ' / ' + L.length + ' SKU ' + (put ? 'selesai putaway' : 'sudah diterima') + '</span></div>';
  $('iList').innerHTML = L.length ? '<div class="items">' + L.map(function(l){
    var tg = l.pend ? '<span class="tag t-gray">↻ ke Sheet</span>' : l.err ? '<span class="tag t-bad">gagal: ' + esc(l.err).slice(0, 60) + '</span>' : '';
    if (put) {
      var sisa = l.good - l.put;
      return '<div class="it ' + (sisa <= 0 ? 's-Match' : l.put ? 's-Over' : '') + '" onclick="putOpen(\'' + jsq(l.id) + '\')">' + thumb(l.img) + '<div class="info"><div class="rk">' + esc(l.palet || 'palet -') + '</div><div class="sk">' + esc(l.sku) + '</div><div class="jd">' + esc(l.nama || '') + '</div>' +
        '<div class="jd">' + (l.locs && l.locs.length ? '📍 ' + l.locs.map(function(k){ return esc(k.rak) + ' (' + k.qty + ')'; }).join(', ') : 'belum ada lokasi') + '</div><div style="margin-top:3px">' + tg + '</div></div>' +
        '<div class="qb"><div class="l">Sisa / Good</div><div class="v" style="color:' + (sisa > 0 ? 'var(--warn)' : 'var(--ok)') + '">' + fmt(sisa) + '</div><div class="small muted">dari ' + fmt(l.good) + '</div></div></div>';
    }
    var ok = lDone(l), d = l.rec - l.q, s = ok ? (d === 0 ? 'Match' : d > 0 ? 'Over' : 'Short') : '';
    return '<div class="it' + (ok ? ' s-' + s : '') + '" onclick="rcvOpen(\'' + jsq(l.id) + '\')">' + thumb(l.img) + '<div class="info"><div class="rk">' + esc(l.palet || 'belum ada palet') + '</div><div class="sk">' + esc(l.sku) + '</div><div class="jd">' + esc(l.nama || '') + '</div>' +
      '<div class="jd">' + (l.gtin ? 'GTIN ' + esc(l.gtin) : '<span class="tag t-warn">GTIN belum ada</span>') + (l.ed ? ' · ED ' + esc(l.ed) : '') + '</div><div style="margin-top:3px">' + tg + '</div></div>' +
      '<div class="qb"><div class="l">' + (ok ? 'Good / PO' : 'Qty PO') + '</div><div class="v">' + (ok ? fmt(l.good) + '<span style="font-size:13px;color:var(--ink3)"> / ' + fmt(l.q) + '</span>' : fmt(l.q)) + '</div>' +
      (ok ? '<span class="tag ' + (s === 'Match' ? 't-ok' : s === 'Over' ? 't-warn' : 't-bad') + '">' + (s === 'Match' ? 'Sesuai' : s === 'Over' ? 'Lebih ' + d : 'Kurang ' + (-d)) + '</span>' : '<span class="tag t-gray">Belum</span>') + (l.dmg ? '<div style="margin-top:3px"><span class="tag t-bad">Damage ' + l.dmg + '</span></div>' : '') + '</div></div>';
  }).join('') + '</div>' : '<div class="card empty">Tidak ada SKU.</div>';
}
function ibLine(id){ return ibLines().filter(function(l){ return l.id === id; })[0]; }
function rcvOpen(id){
  var l = ibLine(id); if (!l) return;
  modal('<div class="small" style="color:var(--pri);font-weight:800">' + esc(l.po) + ' · ' + esc(l.wh) + '</div><h3 style="word-break:break-all">' + esc(l.sku) + '</h3><p class="desc">' + esc(l.nama || '') + '</p>' +
    '<div style="display:flex;gap:10px;align-items:center;margin:2px 0 10px">' + thumb(l.img) + '<button type="button" class="btn" id="rFoto" style="flex:1;justify-content:center;min-height:46px">' + svg('foto') + '<span>Validasi foto barang (AI)</span></button></div><div id="rFotoOut"></div>' +
    '<div class="cmp"><div><div class="l">Qty PO</div><div class="v">' + fmt(l.q) + '</div></div><div><div class="l">Total terima</div><div class="v" id="rTot">-</div></div><div><div class="l">Selisih</div><div class="v" id="rSel">-</div></div></div>' +
    '<div class="fm"><div class="gq">' + qInput('rG', l.in_good, 'Good', 'good') + qInput('rD', l.in_dmg, 'Damage', 'dmg') + '</div>' +
    '<label>GTIN / barcode produk</label><div class="row2"><input class="txt" id="rGt" inputmode="numeric" value="' + esc(l.gtin || '') + '" placeholder="Scan / ketik barcode"><button class="btn" id="rGtS">' + svg('scan') + '</button></div>' +
    '<div class="gd"><div><label>Nomor palet</label><div class="row2"><input class="txt" id="rPal" value="' + esc(l.palet || '') + '" placeholder="GE-PALLET-…"><button class="btn" id="rPalS">' + svg('scan') + '</button></div></div><div><label>Expired date</label><input class="txt" id="rEd" value="' + esc(l.ed || '') + '" placeholder="dd/mm/yyyy"></div></div></div>' +
    '<div class="acts"><button class="btn" onclick="closeModal()">Tutup</button><button class="btn pri" id="rSave" style="flex:1;justify-content:center">Simpan receiving</button></div>',
    function(){
      var prev = function(){ var g = $('rG').value.trim(), d = $('rD').value.trim(); if (g === '' && d === '') { $('rTot').textContent = '-'; $('rSel').textContent = '-'; return; } var t = n(g) + n(d), s = t - l.q; $('rTot').textContent = fmt(t); $('rSel').textContent = (s > 0 ? '+' : '') + s; $('rSel').style.color = s === 0 ? 'var(--ok)' : s > 0 ? 'var(--warn)' : 'var(--bad)'; };
      $('rG').oninput = prev; $('rD').oninput = prev; prev();
      $('rGtS').onclick = function(){ openCam(function(c){ $('rGt').value = c; }); };
      $('rPalS').onclick = function(){ openCam(function(c){ $('rPal').value = c; }); };
      $('rFoto').onclick = function(){ rcvFoto(l); };
      setTimeout(function(){ $('rG').focus(); $('rG').select(); }, 120);
      $('rSave').onclick = function(){
        var g = $('rG').value.trim(), d = $('rD').value.trim(), gt = $('rGt').value.replace(/\s+/g, '');
        if (g === '' && d === '') return toast('Isi Qty Good (0 jika tidak ada).');
        if (gt && !/^\d{8,14}$/.test(gt)) return toast('GTIN harus 8–14 digit angka.');
        if (S.rcvFoto && S.rcvFoto.id === l.id && !S.rcvFoto.cocok && !confirm('Validasi foto AI: barang TIDAK sesuai SKU ' + l.sku + '.\nTetap simpan receiving?')) return;
        var body = { p_id: l.id, p_good: n(g), p_dmg: n(d), p_gtin: gt || null, p_palet: $('rPal').value.trim() || null, p_ed: $('rEd').value.trim() || null }, b = this;
        busy(b, true, 'Menyimpan…');
        var rcvFb = function(){ var gg = n(g), dd = n(d); if (gg === l.q && !dd) scanFb('ok', 'sesuai'); else scanFb('err', gg < l.q ? 'kurang' : gg > l.q ? 'lebih' : 'ada damage'); };
        kirim('inb_receive', body, 'Receiving ' + l.sku).then(function(r){ Object.assign(l, r); rcvFb(); done('Receiving ' + l.sku + ' tersimpan'); })
          .catch(function(e){ if (e.code === 'QUEUED') { Object.assign(l, { in_good: n(g), in_dmg: n(d), good: n(g), dmg: n(d), rec: n(g) + n(d), pend: true }); rcvFb(); done('Sinyal hilang – disimpan di HP'); return; } busy(b, false); toast(e.message, 6000); });
      };
    });
}
function done(msg){ closeModal(); if (!snd.t || Date.now() - snd.t > 600) snd('ok'); toast('✔ ' + msg); ls('wk_inb', S.inb); ibRender(); }
function putOpen(id){
  var l = ibLine(id); if (!l) return;
  var racks = (l.locs || []).slice(0, 10).map(function(k){ return { rak: k.rak, qty: k.qty }; }); while (racks.length < 10) racks.push({ rak: '', qty: '' });   // 30/12: sampai 10 rak (4–10 di panel lipat)
  if (!(l.locs || []).length && l.good) racks[0].qty = l.good;
  var sug = (l.sug || []).slice(0, 6);
  modal('<div class="small" style="color:var(--pri);font-weight:800">' + esc(l.po) + ' · palet ' + esc(l.palet || '-') + '</div><h3 style="word-break:break-all">' + esc(l.sku) + '</h3><p class="desc">' + esc(l.nama || '') + '</p>' +
    '<div style="display:flex;gap:10px;align-items:center;margin:2px 0 10px">' + thumb(l.img) + '<button type="button" class="btn" style="flex:1;justify-content:center;min-height:46px" onclick="rcvFoto(ibLine(\'' + jsq(l.id) + '\'))">' + svg('foto') + '<span>Validasi foto barang (AI)</span></button></div><div id="rFotoOut"></div>' +
    '<div class="cmp"><div><div class="l">Qty Good</div><div class="v">' + fmt(l.good) + '</div></div><div><div class="l">Putaway</div><div class="v" id="pTot">-</div></div><div><div class="l">Sisa</div><div class="v" id="pSisa">-</div></div></div>' +
    dedBox(l) + '<div class="fm">' + racks.map(function(r, i){ var k = i + 1; return (k === 4 ? '<details class="rak-more"' + (racks.slice(3).some(function(x){ return x.rak; }) ? ' open' : '') + '><summary class="btn" style="width:100%;justify-content:center;margin:6px 0 10px;list-style:none">＋ Rak tambahan (4–10)</summary>' : '') + '<label>Lokasi rak ' + k + (k > 1 ? ' (opsional)' : '') + '</label><div class="row2"><input class="txt" id="pr' + k + '" value="' + esc(r.rak) + '" placeholder="Scan / ketik rak" autocomplete="off" style="text-transform:uppercase"><button class="btn" onclick="openCam(function(c){$(\'pr' + k + '\').value=c;rakCekPut();})">' + svg('scan') + '</button><input class="txt" id="pq' + k + '" type="number" inputmode="numeric" min="0" placeholder="Qty" value="' + esc(r.qty) + '" style="max-width:96px;flex:none"></div>' + (k === 10 ? '</details>' : ''); }).join('') +
      (sug.length ? '<div class="sug"><span class="small muted" style="align-self:center">Rak sebelumnya:</span>' + sug.map(function(x){ return '<button type="button" class="btn sm" onclick="putFill(this.textContent)">' + esc(x) + '</button>'; }).join('') + '</div>' : '') +
      (sug.indexOf('STAGING INBOUND') < 0 ? '<div class="sug"><button type="button" class="btn sm" onclick="putFill(\'STAGING INBOUND\')">STAGING INBOUND</button></div>' : '') + '<div id="pWarn"></div></div>' +
    '<div class="acts"><button class="btn" onclick="closeModal()">Tutup</button><button class="btn pri" id="pSave" style="flex:1;justify-content:center">Simpan putaway</button></div>',
    function(){
      S.putCur = l; S.putOk = ''; PUT_N.forEach(function(k){ $('pq' + k).oninput = putPrev; $('pr' + k).onchange = rakCekPut; $('pr' + k).onblur = rakCekPut; }); putPrev(); rakCekPut();
      setTimeout(function(){ if (!$('pr1').value) $('pr1').focus(); }, 120);
      $('pSave').onclick = function(){
        var rk = PUT_N.map(function(k){ return { rak: rakBersih($('pr' + k).value), qty: $('pq' + k).value.trim() }; }).filter(function(r){ return r.rak || r.qty; });
        if (!rk.length) return toast('Isi minimal 1 lokasi rak + qty');
        if (putSum() > l.good) return toast('Total putaway melebihi Qty Good ' + l.good);
        var asing = rakCekPut();
        if (asing.length && S.putOk !== asing.join('|')) { S.putOk = asing.join('|'); $('pSave').innerHTML = 'Tetap simpan'; $('pWarn').scrollIntoView({ block: 'nearest' }); beep(400); return toast('Cek dulu kode rak ' + asing.join(', ') + '. Tekan "Tetap simpan" kalau sudah benar.', 4500); }
        var b = this; busy(b, true, 'Menyimpan…');
        kirim('inb_putaway', { p_id: l.id, p_racks: rk.map(function(r){ return { rak: r.rak, qty: n(r.qty) }; }) }, 'Putaway ' + l.sku).then(function(r){ Object.assign(l, r); scanFb('ok', 'tersimpan'); done('Putaway ' + l.sku + ' tersimpan'); })
          .catch(function(e){ if (e.code === 'QUEUED') { l.locs = rk.map(function(r){ return { rak: r.rak, qty: n(r.qty) }; }); l.put = putSum(); l.pend = true; done('Sinyal hilang – disimpan di HP'); return; } busy(b, false); toast(e.message, 6000); });
      };
    });
}
/* lokasi dedicated dari Mapping Lokasi */
S.ded = {};
function dedBox(l){
  var k = up(l.sku), r = S.ded[k];
  if (!r) { call('loc_dedicated', { p_skus: [k] }).then(function(m){ S.ded[k] = (m && m[k]) || []; if ($('pDed')) $('pDed').outerHTML = dedBox(l); }).catch(function(){}); return '<div id="pDed"></div>'; }
  if (!r.length) return '<div id="pDed" class="small muted" style="margin:6px 0 10px">Belum ada lokasi dedicated untuk SKU ini.</div>';
  return '<div id="pDed" style="margin:6px 0 12px;padding:10px 12px;border:2px solid var(--pri);border-radius:12px"><div class="small" style="font-weight:800;color:var(--pri)">📍 Lokasi dedicated</div><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">' +
    r.map(function(x){ return '<button type="button" class="btn sm pri" onclick="putFill(\'' + x + '\')">' + esc(x) + '</button>'; }).join('') + '</div><div class="small muted" style="margin-top:4px">Ketuk untuk isi lokasi rak.</div></div>';
}
var PUT_N = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
function putSum(){ return PUT_N.reduce(function(s, k){ return s + n($('pq' + k).value); }, 0); }
function putPrev(){ var t = putSum(), s = S.putCur.good - t; $('pTot').textContent = fmt(t); $('pSisa').textContent = fmt(s); $('pSisa').style.color = s === 0 ? 'var(--ok)' : s < 0 ? 'var(--bad)' : 'var(--warn)'; }
function putFill(rak){ for (var k = 1; k <= 10; k++) { if (!$('pr' + k).value.trim()) { if (k > 3) { var dm = document.querySelector('.rak-more'); if (dm) dm.open = true; } $('pr' + k).value = rak; if (!$('pq' + k).value) $('pq' + k).value = Math.max(0, S.putCur.good - putSum()); putPrev(); rakCekPut(); return; } } $('pr1').value = rak; putPrev(); rakCekPut(); }

/* ---------- cek kode rak (salah ketik) ---------- */
S.rak = ls('wk_rak') || { at: 0, list: [] }; S.rakIdx = null;
function rakLoad(force){
  if (!S.token || (!force && Date.now() - (S.rak.at || 0) < 6 * 3600e3 && S.rak.list.length)) return Promise.resolve();
  return call('rak_list').then(function(L){ S.rak = { at: Date.now(), list: Array.isArray(L) ? L : [] }; S.rakIdx = null; ls('wk_rak', S.rak); }).catch(function(){});
}
function rakSet(){ if (!S.rakIdx) { S.rakIdx = {}; S.rak.list.forEach(function(r){ S.rakIdx[r] = 1; }); } return S.rakIdx; }
function rakNorm(x){ return up(x).replace(/[\s\-_.\/]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2'); }
function lev(a, b){ if (Math.abs(a.length - b.length) > 2) return 9; var d = []; for (var i = 0; i <= a.length; i++) { d[i] = [i]; } for (var j = 0; j <= b.length; j++) d[0][j] = j;
  for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
function rakMirip(x){ var nx = rakNorm(x), out = [];
  S.rak.list.forEach(function(r){ var nr = rakNorm(r), s = nr === nx ? 0 : lev(nx, nr); if (s <= 2) out.push([s, r]); });
  return out.sort(function(a, b){ return a[0] - b[0] || (a[1] < b[1] ? -1 : 1); }).slice(0, 4).map(function(o){ return o[1]; }); }
/** cek rak di form putaway: tampilkan peringatan + saran. Hasil: daftar rak yang tidak dikenal. */
function rakCekPut(){
  var w = $('pWarn'); if (!w) return []; if (!S.rak.list.length) { w.innerHTML = ''; return []; }
  var set = rakSet(), asing = [], h = '';
  PUT_N.forEach(function(k){
    var el = $('pr' + k), v = up(el.value); if (!v) { el.style.borderColor = ''; return; }
    var ok = !!set[v]; el.style.borderColor = ok ? 'var(--ok)' : 'var(--bad)';
    if (ok) return; asing.push(v);
    var m = rakMirip(v);
    h += '<div class="note warn" style="margin-top:8px"><b>Rak ' + esc(v) + ' tidak dikenal di sistem.</b>' + (m.length ? '<div class="small" style="margin-top:4px">Maksudnya:</div><div class="sug" style="margin-top:4px">' + m.map(function(x){ return '<button type="button" class="btn sm" onclick="rakGanti(' + k + ',\'' + jsq(x) + '\')">' + esc(x) + '</button>'; }).join('') + '</div>' : '<div class="small" style="margin-top:4px">Tidak ada rak yang mirip. Kalau ini rak baru, tetap boleh disimpan.</div>') + '</div>';
  });
  w.innerHTML = h;
  if (S.putOk && S.putOk !== asing.join('|')) { S.putOk = ''; if ($('pSave')) $('pSave').innerHTML = 'Simpan putaway'; }
  return asing;
}
function rakGanti(k, r){ $('pr' + k).value = r; rakCekPut(); }

/* ---------- Validasi GRN ---------- */
function grnRender(){
  var T = (S.grn && S.grn.tasks) || [], L = (S.grn && S.grn.lines) || [];
  if (!S.grn) { $('iBody').innerHTML = loading(); return; }
  if (!S.gr.cur) {
    $('iBody').innerHTML = grnUpHtml() + '<div class="prog-line" style="margin:0 2px 10px"><span>Tugas GRN yang masih Open</span><span>' + T.length + ' tugas</span></div>' + (T.length ? '<div class="items">' + T.map(function(t){
      var p = t.n ? Math.round(t.dicek / t.n * 100) : 0;
      return '<div class="it" onclick="S.gr.cur=\'' + jsq(t.gr_no) + '\';grnRender()"><div class="info"><div class="rk">' + esc(t.gr_date || '') + (t.po_no ? ' · ' + esc(t.po_no) : '') + '</div><div class="sk">' + esc(t.gr_no) + '</div><div class="jd">' + esc(t.supplier || t.catatan || '-') + '</div>' +
        '<div class="bar"><div style="width:' + p + '%"></div></div><div class="jd">Dicek ' + t.dicek + '/' + t.n + ' SKU · <span style="color:var(--ok)">OK ' + t.ok + '</span>' + (t.kurang ? ' · <span style="color:var(--bad)">kurang ' + t.kurang + '</span>' : '') + (t.lebih ? ' · <span style="color:var(--warn)">lebih ' + t.lebih + '</span>' : '') + '</div></div>' +
        '<div class="qb"><div class="l">Fisik / GRN</div><div class="v" style="font-size:17px">' + fmt(t.tot_fis) + '</div><div class="small muted">/ ' + fmt(t.tot_rec) + '</div></div></div>'; }).join('') + '</div>' : '<div class="card empty">Tidak ada tugas Validasi GRN yang Open.<div class="small" style="margin-top:6px">Buat tugas baru dengan tombol Upload GRN di atas (foto / PDF), atau dari web.</div></div>');
    return;
  }
  var t = T.filter(function(x){ return x.gr_no === S.gr.cur; })[0];
  if (!t) { S.gr.cur = ''; return grnRender(); }
  var ls2 = L.filter(function(l){ return l.gr_no === t.gr_no; });
  $('iBody').innerHTML = '<div class="cnt-bar"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><button class="btn sm" onclick="S.gr.cur=\'\';grnRender()">← Tugas</button><b style="word-break:break-all">' + esc(t.gr_no) + '</b></div>' +
    '<div class="small muted" style="margin-top:4px">' + esc(t.supplier || '') + (t.po_no ? ' · ' + esc(t.po_no) : '') + (t.netsuite ? ' · ' + esc(t.netsuite) : '') + '</div>' +
    '<div class="cnt-top" style="margin-top:10px"><div class="search">' + svg('search') + '<input id="gq" placeholder="Scan barcode / SKU" autocomplete="off"></div><button class="scan-btn" id="gScan">' + svg('scan') + '<span>Scan</span></button></div>' +
    '<div class="bar"><div style="width:' + (t.n ? Math.round(t.dicek / t.n * 100) : 0) + '%"></div></div><div class="prog-line"><span>Dicek ' + t.dicek + '/' + t.n + ' SKU</span><span>Fisik ' + fmt(t.tot_fis) + ' / GRN ' + fmt(t.tot_rec) + '</span></div></div>' +
    '<div class="items">' + ls2.map(function(l){
      var c = l.status === 'OK' ? 's-Match' : l.status === 'Kurang' ? 's-Short' : l.status === 'Lebih' ? 's-Over' : '';
      return '<div class="it ' + c + '" onclick="grnOpen(\'' + jsq(l.id) + '\')">' + thumb(l.img) + '<div class="info"><div class="rk">' + (l.isi ? 'Isi ' + l.isi + '/box' : 'isi box belum ada') + '</div><div class="sk">' + esc(l.sku) + '</div><div class="jd">' + esc(l.product || '') + '</div><div class="jd">' + esc(l.barcode || '') + '</div>' +
        '<div style="margin-top:3px">' + (l.pend ? '<span class="tag t-gray">↻ ke Sheet</span> ' : '') + (l.err ? '<span class="tag t-bad">gagal: ' + esc(l.err).slice(0, 60) + '</span>' : '') + '</div></div>' +
        '<div class="qb"><div class="l">Fisik / GRN</div><div class="v" style="font-size:19px">' + fmt(l.fisik) + '</div><div class="small muted">/ ' + fmt(l.qty_rec) + '</div><span class="tag ' + (l.status === 'OK' ? 't-ok' : l.status === 'Kurang' ? 't-bad' : l.status === 'Lebih' ? 't-warn' : 't-gray') + '">' + esc(l.status || 'Belum Cek') + '</span></div></div>'; }).join('') + '</div>';
  var find = function(v){ var c = up(v); if (!c) return; var l = ls2.filter(function(x){ return up(x.sku) === c || up(x.barcode) === c; })[0]; if (l) { $('gq').value = ''; grnOpen(l.id); } else toast('Barcode / SKU ' + v + ' tidak ada di tugas ini. Item baru: tambah lewat web.', 4500); };
  $('gq').onkeydown = function(e){ if (e.key === 'Enter') find(this.value); };
  $('gScan').onclick = function(){ openCam(find); };
}
/* 30/12: upload foto / PDF GRN dari aplikasi → server (AI) membaca → tugas validasi baru */
S.grnUp = ls('wk_grnup') || [];
function grnUpHtml(){
  var U = S.grnUp || [];
  return '<div class="card" style="margin-bottom:12px"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><div style="flex:1;min-width:160px"><b>Tugas GRN baru</b><div class="small muted">Foto / PDF GRN Asgard atau surat jalan. AI membaca GR No, PO, supplier & barang (±1–2 menit).</div></div>' +
    '<label class="btn pri" style="cursor:pointer">' + svg('scan') + '<span>Foto GRN</span><input type="file" accept="image/*" capture="environment" style="display:none" onchange="grnUpFile(this)"></label>' +
    '<label class="btn" style="cursor:pointer">📄<span>PDF / galeri</span><input type="file" accept="image/*,application/pdf" style="display:none" onchange="grnUpFile(this)"></label></div>' +
    (U.length ? '<div style="margin-top:10px">' + U.slice(0, 5).map(function(u){
      var c = u.st === 'BARU' ? 't-gray' : u.ok ? 't-ok' : 't-bad';
      return '<div class="small" style="display:flex;gap:8px;align-items:center;margin-top:6px"><span class="tag ' + c + '">' + (u.st === 'BARU' ? '⏳ AI membaca' : u.ok ? '✔ Jadi' : '✕ Gagal') + '</span><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(u.msg || u.nama) + '</span>' + (u.st !== 'BARU' ? '<button class="btn sm" onclick="grnUpHapus(' + u.id + ')">✕</button>' : '') + '</div>'; }).join('') + '</div>' : '') + '</div>';
}
function grnUpSimpan(){ ls('wk_grnup', (S.grnUp || []).slice(0, 10)); }
function grnUpHapus(id){ S.grnUp = (S.grnUp || []).filter(function(u){ return u.id !== id; }); grnUpSimpan(); grnRender(); }
function grnUpFile(inp){
  var f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
  var pdf = /pdf/i.test(f.type) || /\.pdf$/i.test(f.name);
  if (!pdf && !/^image\//.test(f.type)) { toast('File harus foto atau PDF'); return; }
  if (f.size > 6 * 1048576 && pdf) { toast('PDF terlalu besar (maks 6 MB)'); return; }
  toast('Menyiapkan ' + f.name + '…', 2500);
  var kirimData = function(mime, data){
    var cid = 'grnup-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    toast('Mengupload ke server…', 4000);
    call('grn_upload', { p_name: f.name || ('GRN-' + Date.now() + (pdf ? '.pdf' : '.jpg')), p_mime: mime, p_b64: data, p_cid: cid }).then(function(r){
      S.grnUp = [{ id: r.id, nama: f.name, st: 'BARU', ok: false, msg: f.name + ' · menunggu AI membaca', t: Date.now() }].concat((S.grnUp || []).filter(function(u){ return u.id !== r.id; }));
      grnUpSimpan(); scanFb('ok', 'terkirim'); toast('✔ Terkirim. AI membaca dokumen di server ±1–2 menit, tugas baru muncul otomatis.', 5000);
      if (S.tab === 'inb') grnRender(); grnUpPoll();
    }).catch(function(e){ scanFb('err', 'gagal'); toast('Upload gagal: ' + e.message, 6000); });
  };
  var fr = new FileReader();
  if (pdf) { fr.onload = function(){ kirimData('application/pdf', String(fr.result).replace(/^data:[^,]*,/, '')); }; fr.readAsDataURL(f); return; }
  fr.onload = function(){
    var im = new Image();
    im.onload = function(){
      var k = Math.min(1, 2000 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      kirimData('image/jpeg', c.toDataURL('image/jpeg', 0.85).split(',')[1]);
    };
    im.onerror = function(){ toast('Foto tidak bisa dibaca'); };
    im.src = fr.result;
  };
  fr.readAsDataURL(f);
}
var GRNUP_T = 0;
function grnUpPoll(){
  if (GRNUP_T) return;
  var tunggu = (S.grnUp || []).filter(function(u){ return u.st === 'BARU' && Date.now() - u.t < 30 * 60000; });
  if (!tunggu.length) return;
  GRNUP_T = setTimeout(function(){
    GRNUP_T = 0;
    Promise.all(tunggu.map(function(u){ return call('grn_upload_cek', { p_id: u.id }).then(function(r){ return { u: u, r: r || {} }; }, function(){ return null; }); })).then(function(hs){
      var berubah = false;
      hs.forEach(function(h){
        if (!h || !h.r.status || h.r.status === 'BARU') return;
        berubah = true; h.u.st = h.r.status; h.u.ok = !/gagal|error|fail|hilang/i.test(h.r.status); h.u.msg = h.r.msg || (h.u.ok ? 'Tugas GRN dibuat' : 'Gagal diproses');
        if (h.u.ok) { scanFb('ok', 'tugas GRN baru siap'); toast('✔ ' + h.u.msg, 6000); } else { scanFb('err', 'gagal'); toast('✕ ' + h.u.msg, 7000); }
      });
      if (berubah) {
        grnUpSimpan();
        call('grn_data').then(function(d){ S.grn = d; ls('wk_grn', d); if (S.tab === 'inb' && S.ib && S.ib.seg === 'grn' && !S.gr.cur) grnRender(); }).catch(function(){ if (S.tab === 'inb') grnRender(); });
      }
      grnUpPoll();
    });
  }, 12000);
}
setTimeout(grnUpPoll, 4000);
function grnOpen(id){
  var l = ((S.grn && S.grn.lines) || []).filter(function(x){ return x.id === id; })[0]; if (!l) return;
  modal('<div class="small" style="color:var(--pri);font-weight:800">' + esc(l.gr_no) + '</div><h3 style="word-break:break-all">' + esc(l.sku) + '</h3><p class="desc">' + esc(l.product || '') + (l.barcode ? '\n' + esc(l.barcode) : '') + '</p>' +
    '<div class="cmp"><div><div class="l">Qty GRN</div><div class="v">' + fmt(l.qty_rec) + '</div></div><div><div class="l">Sudah dihitung</div><div class="v">' + fmt(l.fisik) + '</div></div><div><div class="l">Input ini</div><div class="v" id="gTot">0</div></div></div>' +
    (l.n_entry ? '<div class="note" style="margin-bottom:6px">Sudah ada ' + l.n_entry + ' input (' + fmt(l.fisik) + ' pcs). Input baru <b>ditambahkan</b>, bukan mengganti.</div>' : '') +
    '<div class="fm"><div class="gd"><div><label>Isi per box</label><input class="txt" id="gIsi" type="number" inputmode="numeric" value="' + (l.isi || '') + '"></div><div><label>Kondisi</label><select class="sel" id="gKon" style="width:100%"><option>Baik</option><option>Rusak</option></select></div></div>' +
    '<div class="gq" style="margin-top:6px">' + qInput('gBox', '', 'Qty box', 'good') + qInput('gEc', '', 'Ecer (pcs)', '') + '</div>' +
    '<div class="gd"><div><label>Lokasi / palet</label><div class="row2"><input class="txt" id="gLok" placeholder="mis. STAGING INBOUND"><button class="btn" id="gLokS">' + svg('scan') + '</button></div></div><div><label>Exp date</label><input class="txt" id="gExp" placeholder="yyyy-mm / dd/mm/yyyy"></div></div>' +
    '<label>Remarks</label><input class="txt" id="gRem" placeholder="mis. tidak datang / dus penyok"></div>' +
    '<div class="acts"><button class="btn" onclick="closeModal()">Tutup</button><button class="btn pri" id="gSave" style="flex:1;justify-content:center">Simpan hitungan</button></div>',
    function(){
      var prev = function(){ var t = n($('gBox').value) * n($('gIsi').value) + n($('gEc').value); $('gTot').textContent = fmt(t); };
      ['gBox', 'gEc', 'gIsi'].forEach(function(i){ $(i).oninput = prev; });
      $('gLokS').onclick = function(){ openCam(function(c){ $('gLok').value = c; }); };
      setTimeout(function(){ $('gBox').focus(); }, 120);
      $('gSave').onclick = function(){
        var isi = n($('gIsi').value), box = n($('gBox').value), ec = n($('gEc').value);
        if (box > 0 && isi <= 0) return toast('Isi per box wajib diisi jika Qty box > 0.');
        if (box * isi + ec <= 0 && !$('gRem').value.trim()) return toast('Total 0 – isi Remarks (mis. "tidak datang").');
        var b = this; busy(b, true, 'Menyimpan…');
        var body = { p_gr: l.gr_no, p_sku: l.sku, p_isi: isi, p_box: box, p_ecer: ec, p_lokasi: $('gLok').value.trim() || null, p_exp: $('gExp').value.trim() || null, p_kondisi: $('gKon').value, p_remarks: $('gRem').value.trim() || null, p_cid: uid() };
        kirim('grn_save', body, 'GRN ' + l.sku).then(function(r){ Object.assign(l, r); grnTask(l.gr_no); closeModal(); scanFb('ok', 'tersimpan'); toast('✔ ' + l.sku + ': ' + fmt(box * isi + ec) + ' pcs tersimpan'); ls('wk_grn', S.grn); grnRender(); })
          .catch(function(e){ if (e.code === 'QUEUED') { l.fisik += box * isi + ec; l.n_entry++; l.pend = true; grnTask(l.gr_no); closeModal(); toast('Sinyal hilang – disimpan di HP'); grnRender(); return; } busy(b, false); toast(e.message, 6000); });
      };
    });
}
function grnTask(gr){
  var t = S.grn.tasks.filter(function(x){ return x.gr_no === gr; })[0]; if (!t) return;
  var L = S.grn.lines.filter(function(x){ return x.gr_no === gr; });
  t.dicek = L.filter(function(x){ return x.n_entry > 0; }).length; t.tot_fis = L.reduce(function(s, x){ return s + n(x.fisik); }, 0);
  t.ok = L.filter(function(x){ return x.status === 'OK'; }).length; t.kurang = L.filter(function(x){ return x.status === 'Kurang'; }).length; t.lebih = L.filter(function(x){ return x.status === 'Lebih'; }).length;
}

/* =====================================================================
   SWEEPING LOKASI
   ===================================================================== */
var SW_RAK_RE = /^(GE|PF|GC|STORAGE|STAGING|RAK|RACK|LOC|DEFAULT)[-_ ]/i;
function pgSw(){
  setTitle('Sweeping', 'Scan SKU lalu lokasi · v' + APP_VER);
  $('page').innerHTML = loading();
  var c = ls('wk_sw'); if (c && !S.sw) S.sw = c;
  if (S.sw) swRender();
  call('sw_data').then(function(d){ S.sw = d; S.rakSet = {}; (d.rakSistem || []).forEach(function(r){ S.rakSet[r] = 1; }); ls('wk_sw', d); if (S.tab === 'sw' && !S.sx.rak) swRender(); })
    .catch(function(e){ if (!S.sw) $('page').innerHTML = '<div class="note warn">' + esc(e.message) + '</div>'; });
}
function swSesi(){ return ((S.sw && S.sw.sesi) || []).filter(function(s){ return s.id === S.sx.sesi; })[0]; }
function swRender(){
  if (S.tab !== 'sw') return;
  if (S.sx.rak) return swScanRender();
  if (PDA.on) return pdaRender();
  var A = ((S.sw && S.sw.sesi) || []).filter(function(s){ return s.status === 'AKTIF'; });
  if (!S.sx.sesi && A.length === 1) S.sx.sesi = A[0].id;
  var s = swSesi(), raks = ((S.sw && S.sw.raks) || []).filter(function(r){ return r.sesi === S.sx.sesi; }).sort(function(a, b){ return a.rak < b.rak ? -1 : 1; });
  $('page').innerHTML = '<div class="cnt-bar"><label class="small" style="font-weight:700;color:var(--ink2)">Sesi sweeping</label><select class="sel" id="swS" style="width:100%;margin-top:6px"><option value="">— pilih sesi aktif —</option>' + A.map(function(x){ return '<option value="' + esc(x.id) + '"' + (x.id === S.sx.sesi ? ' selected' : '') + '>' + esc(x.nama) + ' · ' + x.rak + ' rak</option>'; }).join('') + '</select>' +
    (s ? '<button class="btn pri" id="swPair" style="width:100%;justify-content:center;height:52px;margin-top:12px;font-size:15.5px">' + svg('scan') + '<span>Mulai scan: SKU → Lokasi</span></button>' +
      '<button class="btn" id="swPda" style="width:100%;justify-content:center;height:52px;margin-top:8px;font-size:15.5px">📟 <span>Mode PDA: Lokasi → scan tiap pasang</span></button>' + swBufHtml() +
      '<div class="small muted" style="margin-top:12px">Atau ketik kode rak untuk lihat / ubah isi rak:</div><div class="cnt-top" style="margin-top:6px"><div class="search">' + svg('search') + '<input id="swQ" placeholder="Scan / ketik kode rak" autocomplete="off" style="text-transform:uppercase"></div></div>' +
      '<div class="prog-line"><span>' + raks.length + ' rak sudah disweep</span><span>' + fmt(raks.reduce(function(a, r){ return a + n(r.pcs); }, 0)) + ' pcs</span></div>' : '') + '</div>' +
    (!A.length ? '<div class="card empty">Belum ada sesi sweeping yang aktif.<div class="small" style="margin-top:6px">Supervisor membuat sesi baru di web (Stock Opname ▸ Sweeping).</div></div>' : '') +
    (s ? '<div class="card" style="margin-bottom:10px"><div style="display:flex;gap:8px"><input class="txt" id="swCari" placeholder="Cari SKU: di rak mana?" style="flex:1;min-width:0"><button class="btn" id="swCariS">' + svg('scan') + '</button><button class="btn pri" id="swCariGo">Cari</button></div><div id="swCariR"></div></div>' +
      (raks.length ? '<div class="sec">Rak sesi ini</div>' + raks.map(function(r){ return '<div class="sw-it" onclick="swBuka(\'' + esc(r.rak) + '\')"><div class="s"><div style="color:var(--pri)">' + esc(r.rak) + '</div><div class="small muted" style="font-weight:500">' + esc(r.pic || '') + ' · ' + esc(r.waktu || '') + (r.pend ? ' · ↻ ke Sheet' : '') + (r.err ? ' · <span style="color:var(--bad)">gagal: ' + esc(r.err) + '</span>' : '') + '</div></div><div class="q">' + fmt(r.pcs) + '</div></div>'; }).join('') : '') : '');
  $('swS').onchange = function(){ S.sx.sesi = this.value; swRender(); };
  if (!s) return;
  $('swPair').onclick = swPairStart;
  $('swPda').onclick = pdaStart;
  if ($('swBufSave')) $('swBufSave').onclick = function(){ swBufSimpan(this); };
  if ($('swBufDel')) $('swBufDel').onclick = function(){ if (confirm('Buang ' + swBufN() + ' scan yang belum disimpan?')) { S.swb = { sesi: S.sx.sesi, raks: {}, log: [] }; ls('wk_swb', S.swb); swRender(); } };
  $('swQ').onkeydown = function(e){ if (e.key === 'Enter') swBuka(this.value); };
  var cari = function(){ var v = $('swCari').value.trim(); if (!v) return; $('swCariR').innerHTML = loading();
    call('sw_cari', { p_q: v }).then(function(r){ $('swCariR').innerHTML = '<div class="small" style="margin-top:10px"><b>Sistem:</b> ' + (r.sistem.length ? r.sistem.map(function(x){ return esc(x.rak) + ' (' + x.qty + ')'; }).join(', ') : '-') + '</div><div class="small" style="margin-top:4px"><b>Fisik (sweeping):</b> ' + (r.fisik.length ? r.fisik.map(function(x){ return esc(x.rak) + ' (' + x.qty + ')'; }).join(', ') : 'belum ketemu') + '</div>'; })
      .catch(function(e){ $('swCariR').innerHTML = '<div class="note warn">' + esc(e.message) + '</div>'; }); };
  $('swCariGo').onclick = cari; $('swCari').onkeydown = function(e){ if (e.key === 'Enter') cari(); };
  $('swCariS').onclick = function(){ openCam(function(c){ $('swCari').value = c; cari(); }); };
}
/* ---------- Sweeping urutan SKU → Lokasi (kamera aktif terus) ---------- */
S.swb = ls('wk_swb') || { sesi: '', raks: {}, log: [] };
function swBufN(){ var t = 0; Object.keys(S.swb.raks).forEach(function(r){ Object.keys(S.swb.raks[r]).forEach(function(k){ t += S.swb.raks[r][k]; }); }); return t; }
function swIsRak(c){ return SW_RAK_RE.test(c) || !!(S.rakSet && S.rakSet[c]) || !!rakSet()[c]; }
function swBufHtml(){
  if (S.swb.sesi !== S.sx.sesi || !swBufN()) return '';
  var R = Object.keys(S.swb.raks).filter(function(r){ return Object.keys(S.swb.raks[r]).length; });
  return '<div class="note warn" style="margin-top:10px"><b>' + swBufN() + ' scan di ' + R.length + ' lokasi belum disimpan</b>' +
    '<div class="small" style="margin-top:4px">' + R.slice(0, 8).map(function(r){ var x = S.swb.raks[r]; return esc(r) + ': ' + Object.keys(x).map(function(k){ return esc(k) + ' ×' + x[k]; }).join(', '); }).join('<br>') + (R.length > 8 ? '<br>…' : '') + '</div>' +
    '<div style="display:flex;gap:8px;margin-top:10px"><button class="btn sm pri" id="swBufSave">Simpan sekarang</button><button class="btn sm danger" id="swBufDel">Buang</button></div></div>';
}
function swPairStart(){
  if (!S.sx.sesi) return toast('Pilih sesi dulu.');
  if (S.swb.sesi !== S.sx.sesi) { if (swBufN() && !confirm('Ada scan sesi lain yang belum disimpan. Buang?')) return; S.swb = { sesi: S.sx.sesi, raks: {}, log: [] }; }
  S.swp = { sku: '', n: 0 }; snd('half');
  openCam(swPairHit, true); CM.onClose = function(){ swBufSimpan(null); };
  swPairUi();
}
function swPairUi(){
  var w = !S.swp.sku;
  $('ct').innerHTML = (w ? '① Scan <b>SKU</b> barang' : '② Scan <b>LOKASI</b> untuk ' + esc(S.swp.sku)) + '<div style="font-size:12px;font-weight:600;opacity:.85;margin-top:2px">' + S.swp.n + ' pasang tercatat · tekan Selesai untuk simpan</div>';
  $('ct').style.background = w ? 'rgba(37,99,235,.85)' : 'rgba(217,119,6,.9)';
}
function swPairHit(code){
  var c = up(code); if (!c) return null; var r;
  if (!S.swp.sku) {
    if (swIsRak(c)) r = { ok: false, say: 'tidak sesuai', msg: '✗ ' + c + ' itu LOKASI — scan SKU dulu' };
    else { S.swp.sku = c; r = { ok: true, snd: 'half', say: '', msg: 'SKU ' + c + ' ✔ — sekarang scan lokasi' }; }
  } else {
    if (!swIsRak(c)) {
      if (c === S.swp.sku) return null;
      r = { ok: false, say: 'tidak sesuai', msg: '✗ ' + c + ' bukan lokasi — scan LOKASI untuk ' + S.swp.sku };
    } else {
      var x = S.swb.raks[c] = S.swb.raks[c] || {}; x[S.swp.sku] = (x[S.swp.sku] || 0) + 1;
      S.swb.log.unshift([S.swp.sku, c, Date.now()]); S.swb.log = S.swb.log.slice(0, 50); ls('wk_swb', S.swb);
      S.swp.n++; r = { ok: true, say: 'sesuai', msg: '✔ ' + S.swp.sku + ' → ' + c + ' (' + x[S.swp.sku] + ')' }; S.swp.sku = '';
    }
  }
  swPairUi(); return r;
}
/** simpan buffer: per lokasi = isi lokasi itu yang sudah ada + scan baru (sw_save mengganti isi lokasi). */
function swBufSimpan(b){
  if (!S.swb.sesi || !swBufN()) { swRender(); return; }   // 30/12: kirim buffer walau user sudah pindah sesi/menu
  if (swBufSimpan.busy) return; swBufSimpan.busy = true; if (b) busy(b, true, 'Menyimpan…');
  var R = Object.keys(S.swb.raks).filter(function(r){ return Object.keys(S.swb.raks[r]).length; }), ok = 0, gagal = 0;
  var next = function(){
    if (!R.length) { swBufSimpan.busy = false; toast(ok ? '✔ ' + ok + ' lokasi tersimpan' + (gagal ? ' · ' + gagal + ' menunggu sinyal' : '') : 'Belum tersimpan — dicoba lagi saat ada sinyal', 4000); snd(gagal ? 'err' : 'ok'); swRender(); return; }
    var rak = R.shift(), add = S.swb.raks[rak];
    var ses = S.swb.sesi;
    call('sw_rak_get', { p_sesi: ses, p_rak: rak }).then(function(cur){
      var m = {}, ord = []; (cur.items || []).forEach(function(x){ m[x.sku] = x.qty; ord.push(x.sku); });
      Object.keys(add).forEach(function(k){ if (m[k] == null) { m[k] = 0; ord.push(k); } m[k] += add[k]; });
      var items = ord.map(function(k){ return { sku: k, qty: m[k] }; });
      return call('sw_save', { p_sesi: ses, p_rak: rak, p_items: items }).then(function(r){
        delete S.swb.raks[rak]; ls('wk_swb', S.swb); ok++;
        var L = (S.sw.raks = S.sw.raks || []), z = L.filter(function(y){ return y.sesi === ses && y.rak === rak; })[0];
        if (!z) { z = { sesi: ses, rak: rak }; L.push(z); } Object.assign(z, { pcs: r.pcs, pic: S.me.nama, waktu: new Date().toLocaleString('id-ID'), pend: true, err: null });
      });
    }).catch(function(e){ gagal++; if (e.code !== 'NET') toast('Lokasi ' + rak + ': ' + e.message, 5000); }).then(next);
  };
  next();
}
window.addEventListener('online', function(){ if (S.token && swBufN()) setTimeout(function(){ swBufSimpan(null); }, 1500); });
function swBuka(rak){
  rak = up(rak); if (!rak) return; if (!S.sx.sesi) return toast('Pilih sesi dulu.');
  S.sx.rak = rak; S.sx.items = {}; S.sx.order = []; S.sx.sistem = []; S.sx.dirty = 0; S.sx.loading = true; S.sx.blind = false; swScanRender();
  call('sw_rak_get', { p_sesi: S.sx.sesi, p_rak: rak }).then(function(r){
    S.sx.loading = false; S.sx.blind = false; (r.items || []).forEach(function(x){ S.sx.items[x.sku] = x.qty; S.sx.order.push(x.sku); }); S.sx.sistem = r.sistem || []; swScanRender();
  }).catch(function(e){ S.sx.loading = false; if (e.code === 'NET' || SIBUK_RE.test(e.message || '')) S.sx.blind = true; toast(S.sx.blind ? 'Offline – scan tetap jalan, hasilnya DITAMBAHKAN ke isi rak saat sinyal kembali' : e.message, 4500); swScanRender(); });
}
function swAdd(code, q){
  var c = up(code); if (!c) return;
  if (c === S.sx.rak) return;
  if (SW_RAK_RE.test(c) || (S.rakSet && S.rakSet[c])) { toast('Itu kode rak (' + c + '). Simpan rak ini dulu.', 3000); return; }
  if (!S.sx.items[c]) { S.sx.items[c] = 0; S.sx.order.unshift(c); }
  S.sx.items[c] += q || 1; S.sx.dirty++; swScanRender(); return c + ' · ' + S.sx.items[c];
}
function swScanRender(){
  if (S.tab !== 'sw') return;
  setTitle('Rak ' + S.sx.rak, (swSesi() || {}).nama || 'Sweeping');
  var tot = 0, sis = {}; S.sx.order.forEach(function(k){ tot += S.sx.items[k] || 0; }); S.sx.sistem.forEach(function(x){ sis[x.sku] = x.qty; });
  var keys = S.sx.order.filter(function(k){ return S.sx.items[k]; }), miss = S.sx.sistem.filter(function(x){ return !S.sx.items[x.sku]; });
  $('page').innerHTML = '<div class="cnt-bar"><div style="display:flex;align-items:center;gap:8px"><button class="btn sm" id="swBack">← Rak lain</button><b style="flex:1">' + esc(S.sx.rak) + '</b><span class="pill">' + keys.length + ' SKU · ' + fmt(tot) + ' pcs</span></div>' +
    '<div class="cnt-top" style="margin-top:10px"><div class="search">' + svg('search') + '<input id="sxQ" placeholder="Scan barang (1 scan = +1)" autocomplete="off"></div><button class="scan-btn" id="sxScan">' + svg('scan') + '<span>Scan</span></button></div>' +
    '<div class="small muted" style="margin-top:8px">Kamera tetap terbuka: arahkan ke barcode berikutnya, tiap barcode baru dihitung +1.</div></div>' +
    (S.sx.loading ? loading() : '') +
    (S.sx.blind ? '<div class="note warn small" style="margin:10px 0">📴 Mode offline: isi lama rak ini belum bisa dimuat. Hasil scan di sini disimpan di HP dan <b>ditambahkan</b> ke isi rak (tidak menimpa) begitu sinyal kembali.</div>' : '') +
    keys.map(function(k){ var y = sis[k]; return '<div class="sw-it"><div class="s">' + esc(k) + (y != null ? '<div class="small" style="font-weight:600;color:' + (y === S.sx.items[k] ? 'var(--ok)' : 'var(--warn)') + '">sistem ' + y + '</div>' : (S.sx.sistem.length ? '<div class="small" style="font-weight:600;color:var(--bad)">tidak ada di sistem rak ini</div>' : '')) + '</div>' +
      '<button class="btn sm" onclick="swMin(\'' + esc(k) + '\')">−</button><div class="q">' + S.sx.items[k] + '</div><button class="btn sm" onclick="swAdd(\'' + esc(k) + '\')">+</button><button class="btn sm" onclick="swQty(\'' + esc(k) + '\')">✎</button></div>'; }).join('') +
    (miss.length ? '<div class="sec">Ada di sistem, belum ketemu (' + miss.length + ')</div>' + miss.map(function(x){ return '<div class="sw-it" style="opacity:.75"><div class="s">' + esc(x.sku) + '</div><div class="q" style="color:var(--bad)">' + x.qty + '</div></div>'; }).join('') : '') +
    '<div style="display:flex;gap:8px;margin-top:14px"><button class="btn danger" id="sxClr">Kosongkan</button><button class="btn pri" id="sxSave" style="flex:1;justify-content:center">Simpan rak ' + esc(S.sx.rak) + '</button></div>';
  $('swBack').onclick = function(){ if (S.sx.dirty && !confirm('Hasil scan rak ini belum disimpan. Tinggalkan?')) return; S.sx.rak = ''; setTitle('Sweeping', ''); swRender(); };
  $('sxQ').onkeydown = function(e){ if (e.key === 'Enter') { var v = this.value; this.value = ''; pdaPecah(up(String(v || '').trim())).forEach(function(k){ swAdd(k); }); beep(); setTimeout(function(){ $('sxQ') && $('sxQ').focus(); }, 50); } };
  $('sxScan').onclick = function(){ openCam(function(c){ var r = swAdd(c); return r ? '✔ ' + r : null; }, true); };
  $('sxClr').onclick = function(){ if (!confirm('Kosongkan hasil scan rak ' + S.sx.rak + '?')) return; S.sx.items = {}; S.sx.order = []; S.sx.dirty++; swScanRender(); };
  $('sxSave').onclick = function(){
    var items = S.sx.order.filter(function(k){ return S.sx.items[k]; }).map(function(k){ return { sku: k, qty: S.sx.items[k] }; }), b = this;
    if (S.sx.blind) {   // 30/12: rak dibuka offline → jangan timpa isi lama; simpan sebagai TAMBAHAN di HP, digabung saat online
      if (!items.length) return toast('Belum ada scan.');
      if (S.swb.sesi !== S.sx.sesi) { if (swBufN() && !confirm('Ada scan sesi lain yang belum terkirim. Buang?')) return; S.swb = { sesi: S.sx.sesi, raks: {}, log: [] }; }
      var bx = S.swb.raks[S.sx.rak] = S.swb.raks[S.sx.rak] || {};
      items.forEach(function(x){ bx[x.sku] = (bx[x.sku] || 0) + x.qty; });
      ls('wk_swb', S.swb);
      swSaved(items.reduce(function(a, x){ return a + x.qty; }, 0), items.length, true);
      if (navigator.onLine) swBufSimpan(null);
      return;
    }
    busy(b, true, 'Menyimpan…');
    kirim('sw_save', { p_sesi: S.sx.sesi, p_rak: S.sx.rak, p_items: items }, 'Sweeping ' + S.sx.rak).then(function(r){ scanFb('ok', 'tersimpan'); swSaved(r.pcs, r.sku, false); })
      .catch(function(e){ if (e.code === 'QUEUED') { swSaved(items.reduce(function(a, x){ return a + x.qty; }, 0), items.length, true); return; } busy(b, false); toast(e.message, 6000); });
  };
}
function swSaved(pcs, sku, off){
  var R = (S.sw.raks = S.sw.raks || []), r = R.filter(function(x){ return x.sesi === S.sx.sesi && x.rak === S.sx.rak; })[0];
  if (!r) { r = { sesi: S.sx.sesi, rak: S.sx.rak }; R.push(r); }
  Object.assign(r, { pcs: pcs, pic: S.me.nama, waktu: new Date().toLocaleString('id-ID'), pend: true, err: null });
  beep(); toast((off ? 'Sinyal hilang – disimpan di HP · ' : '✔ ') + 'Rak ' + S.sx.rak + ': ' + sku + ' SKU · ' + pcs + ' pcs'); S.sx.rak = ''; S.sx.dirty = 0; ls('wk_sw', S.sw); swRender();
}
function swMin(k){ if (!S.sx.items[k]) return; S.sx.items[k]--; S.sx.dirty++; swScanRender(); }
function swQty(k){ var v = prompt('Qty ' + k, S.sx.items[k]); if (v === null) return; var q = Math.max(0, Math.round(n(v))); S.sx.items[k] = q; S.sx.dirty++; swScanRender(); }

/* ---------- Mode PDA (scanner bawaan Zebra / Honeywell, keyboard wedge) ----------
   Alur: scan LOKASI → scan barang (1 scan = +1 pasang) → scan lokasi berikutnya (lokasi sebelumnya otomatis disimpan). */
var PDA = { on: false, rak: '', last: '', lastRak: false, buf: '', t: null, at: 0, log: [] };
var PDA_SKU_PRE = ['FY-', 'HD-'];   // 30/12: awalan SKU sepatu, tidak boleh jadi awalan lokasi
PDA.pre = (ls('wk_pda_pre') || []).filter(function(x){ return PDA_SKU_PRE.indexOf(x) < 0; }); ls('wk_pda_pre', PDA.pre);   // awalan kode lokasi yang ditandai manual ("Jadikan lokasi")
function pdaIsRak(c){ PDA.via = ''; if (swIsRak(c)) return true; for (var i = 0; i < PDA.pre.length; i++) { if (c.indexOf(PDA.pre[i]) === 0) { PDA.via = PDA.pre[i]; return true; } } return false; }
/** 30/12: kode barang terlanjur dianggap LOKASI karena awalannya pernah ditandai "Ini lokasi" → hapus awalan itu & jadikan barang di lokasi sebelumnya. */
function pdaJadiBarang(){
  var c = PDA.rak, pre = PDA.rakVia, lama = PDA.rakLama; if (!c || !pre) return;
  PDA.pre = PDA.pre.filter(function(x){ return x !== pre; }); ls('wk_pda_pre', PDA.pre);
  PDA.rak = lama || ''; PDA.rakVia = ''; PDA.last = ''; PDA.lastRak = false;
  toast('Awalan "' + pre + '" tidak lagi dianggap lokasi' + (PDA.rak ? '. ' + c + ' dihitung sebagai barang di ' + PDA.rak : '. Scan label LOKASI dulu'), 4000);
  if (PDA.rak) pdaHit(c); else pdaRender();
}
function pdaStart(){
  if (!S.sx.sesi) return toast('Pilih sesi dulu.');
  if (S.swb.sesi !== S.sx.sesi) { if (swBufN() && !confirm('Ada scan sesi lain yang belum disimpan. Buang?')) return; S.swb = { sesi: S.sx.sesi, raks: {}, log: [] }; ls('wk_swb', S.swb); }
  PDA.on = true; PDA.rak = ''; PDA.last = ''; PDA.log = []; pdaRender();
}
function pdaStop(){ PDA.on = false; PDA.rak = ''; swBufSimpan(null); }
/** 30/12: scanner PDA kadang mengirim 2–3 kode tanpa Enter (mis. "GE-C2-14-2-1FY-FION-TAN0-36", "FY-X-39FY-X-39") → pecah jadi beberapa scan. */
function pdaPecah(c){
  c = String(c || ''); var m = c.match(/^(.{6,}?)\1+$/);
  if (m) { var a = []; for (var i = 0; i < c.length / m[1].length; i++) a.push(m[1]); return a; }
  var out = [], last = 0, re = /[0-9](?=(?:FY|HD|GE|GA|GC|PF|STORAGE)-)/g, x;
  while ((x = re.exec(c))) { out.push(c.slice(last, x.index + 1)); last = x.index + 1; }
  out.push(c.slice(last)); return out.filter(Boolean);
}
function pdaHit(code){
  var c = up(String(code || '').trim()); if (!c || !PDA.on || S.tab !== 'sw') return;
  var pc = pdaPecah(c); if (pc.length > 1) { toast('Scan menempel dipecah: ' + pc.length + ' kode', 2000); pc.forEach(function(k){ pdaHit(k); }); return; }
  if (pdaIsRak(c)) {
    if (c === PDA.rak) { snd('half'); return; }
    var lama = PDA.rak; PDA.rakLama = lama; PDA.rakVia = PDA.via; PDA.rak = c; PDA.last = c; PDA.lastRak = true; snd('ok');
    toast('Lokasi ' + c, 1500);
    if (lama && S.swb.raks[lama] && Object.keys(S.swb.raks[lama]).length) swBufSimpan(null); else pdaRender();
    return;
  }
  if (!PDA.rak) { PDA.last = c; PDA.lastRak = false; snd('err'); if (navigator.vibrate) navigator.vibrate([80, 60, 80]); pdaRender('Scan LOKASI dulu, baru barangnya.'); return; }
  var x = S.swb.raks[PDA.rak] = S.swb.raks[PDA.rak] || {}; x[c] = (x[c] || 0) + 1;
  S.swb.log.unshift([c, PDA.rak, Date.now()]); S.swb.log = S.swb.log.slice(0, 50); ls('wk_swb', S.swb);
  PDA.log.unshift([PDA.rak, c]); PDA.log = PDA.log.slice(0, 30);
  PDA.last = c; PDA.lastRak = false; snd('half'); pdaRender();
}
function pdaUndo(){
  var l = PDA.log.shift(); if (!l) return toast('Tidak ada scan untuk dibatalkan.');
  var x = S.swb.raks[l[0]]; if (x && x[l[1]]) { x[l[1]]--; if (!x[l[1]]) delete x[l[1]]; ls('wk_swb', S.swb); }
  toast('Dibatalkan: ' + l[1] + ' di ' + l[0]); pdaRender();
}
/** kode terakhir ternyata lokasi (format lokasi sepatu belum dikenal): pindahkan scan-nya, catat awalannya. */
function pdaJadiLokasi(){
  var c = PDA.last; if (!c || PDA.lastRak) return;
  if (PDA.rak) { var x = S.swb.raks[PDA.rak]; if (x && x[c]) { x[c]--; if (!x[c]) delete x[c]; } PDA.log = PDA.log.filter(function(l){ return l[1] !== c; }); }
  var m = c.match(/^[A-Z]+[-_ ]?/); var p = m ? m[0] : c;
  if (PDA_SKU_PRE.indexOf(p) >= 0) { snd('err'); toast('Kode berawalan "' + p + '" adalah SKU sepatu (barang), tidak bisa dijadikan lokasi. Scan label rak-nya.', 5000); return; }
  if (!confirm('Semua kode berawalan "' + p + '" akan dianggap LOKASI (bukan barang). Lanjut?')) return;
  if (PDA.pre.indexOf(p) < 0) { PDA.pre.push(p); ls('wk_pda_pre', PDA.pre); }
  toast('Kode berawalan "' + p + '" sekarang dianggap LOKASI', 3500);
  PDA.last = ''; pdaHit(c);
}
function pdaRender(warn){
  if (S.tab !== 'sw' || !PDA.on) return;
  var s = swSesi(); setTitle('Mode PDA', (s && s.nama) || 'Sweeping');
  var cur = (PDA.rak && S.swb.raks[PDA.rak]) || {}, ks = Object.keys(cur), tot = ks.reduce(function(a, k){ return a + cur[k]; }, 0);
  var R = Object.keys(S.swb.raks).filter(function(r){ return Object.keys(S.swb.raks[r]).length; });
  $('page').innerHTML = '<div class="cnt-bar">' +
    '<div style="display:flex;gap:8px;align-items:center"><b style="flex:1">📟 Mode PDA</b><button class="btn sm" id="pdaUndo">↶ Batal 1</button><button class="btn sm pri" id="pdaDone">Selesai & simpan</button></div>' +
    '<div style="margin-top:12px;border-radius:14px;padding:14px;text-align:center;background:' + (PDA.rak ? 'rgba(217,119,6,.12)' : 'rgba(37,99,235,.12)') + '">' +
      '<div class="small muted" style="font-weight:700">' + (PDA.rak ? 'LOKASI AKTIF' : 'LANGKAH 1') + '</div>' +
      '<div style="font-size:24px;font-weight:800;word-break:break-all;margin-top:2px">' + (PDA.rak ? esc(PDA.rak) : 'Scan label LOKASI') + '</div>' +
      '<div class="small" style="margin-top:4px">' + (PDA.rak ? 'Scan tiap pasang sepatu (1 scan = +1). Pindah lokasi: scan label lokasi berikutnya.' : 'Tekan tombol scan di PDA, arahkan ke label lokasi.') + '</div>' +
      (PDA.rak ? '<div style="font-size:34px;font-weight:900;margin-top:6px">' + fmt(tot) + ' <span style="font-size:14px;font-weight:700">pasang · ' + ks.length + ' SKU</span></div>' : '') + '</div>' +
    (warn ? '<div class="note warn" style="margin-top:10px">' + esc(warn) + '</div>' : '') +
    (PDA.rak && PDA.rakVia ? '<div class="note warn small" style="margin-top:10px">Kode <b>' + esc(PDA.rak) + '</b> dianggap LOKASI karena awalan <b>' + esc(PDA.rakVia) + '</b> pernah ditandai "Ini lokasi". Kalau ini barang (sepatu), ketuk tombol di bawah.<div style="margin-top:8px"><button class="btn sm pri" id="pdaBrg">Ini barang, bukan lokasi</button></div></div>' : '') +
    (PDA.last && !PDA.lastRak ? '<div class="small" style="margin-top:10px;display:flex;gap:8px;align-items:center"><span style="flex:1;min-width:0;word-break:break-all">Scan terakhir: <b>' + esc(PDA.last) + '</b></span><button class="btn sm" id="pdaJadi">Ini lokasi</button></div>' : '') +
    '<div class="cnt-top" style="margin-top:10px"><div class="search">' + svg('search') + '<input id="pdaIn" placeholder="Scan / ketik kode lalu Enter" autocomplete="off" style="text-transform:uppercase"></div></div>' +
    '<div class="prog-line"><span>' + R.length + ' lokasi menunggu simpan</span><span>' + fmt(swBufN()) + ' pasang</span></div></div>' +
    ks.sort(function(a, b){ return cur[b] - cur[a]; }).map(function(k){ return '<div class="sw-it"><div class="s">' + esc(k) + '</div><div class="q">' + cur[k] + '</div></div>'; }).join('');
  $('pdaDone').onclick = pdaStop;
  $('pdaUndo').onclick = pdaUndo;
  if ($('pdaJadi')) $('pdaJadi').onclick = pdaJadiLokasi;
  if ($('pdaBrg')) $('pdaBrg').onclick = pdaJadiBarang;
  var inp = $('pdaIn');
  inp.onkeydown = function(e){ if (e.key === 'Enter') { e.preventDefault(); var v = this.value; this.value = ''; pdaHit(v); } };
  inp.setAttribute('inputmode', 'none');   // keyboard layar tidak muncul; scanner PDA tetap bisa mengetik
  setTimeout(function(){ if ($('pdaIn')) $('pdaIn').focus(); }, 30);
}
/* scanner PDA mengetik sangat cepat lalu (biasanya) Enter. Tangkap juga kalau fokus lepas dari kotak input,
   dan kalau scanner tidak mengirim Enter (selesai = jeda 120 ms). */
function pdaAktif(){ return (PDA.on && S.tab === 'sw') || (S.tab === 'lok' && lkPda()); }
/* Penangkap scan PDA: kotak input tak terlihat yang selalu fokus. Di WebView Android, DataWedge / Honeywell wedge
   hanya mengetik ke elemen yang sedang fokus (tanpa fokus, scan hilang). Teks masuk lewat event 'input'. */
function pdaCap(){
  var el = $('pdaCap');
  if (!el) {
    el = document.createElement('input'); el.id = 'pdaCap'; el.type = 'text'; el.autocomplete = 'off'; el.setAttribute('inputmode', 'none');
    el.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0;border:0;padding:0;z-index:-1';
    var kirim = function(){ var v = el.value.trim(); el.value = ''; if (v.length >= 3) pdaKirim(v); };
    el.addEventListener('input', function(){ clearTimeout(el._t); el._t = setTimeout(kirim, 150); });
    el.addEventListener('keydown', function(e){ if (e.key === 'Enter' || e.keyCode === 13) { e.preventDefault(); clearTimeout(el._t); kirim(); } });
    document.body.appendChild(el);
  }
  return el;
}
setInterval(function(){
  var on = pdaAktif() && !$('pdaIn'), el = $('pdaCap');
  if (!on) { if (el) el.remove(); return; }
  el = pdaCap(); var a = document.activeElement;
  if (a !== el && (!a || a === document.body || a.tagName === 'BUTTON' || a.tagName === 'DIV')) { try { el.focus({ preventScroll: true }); } catch (x) { el.focus(); } }
}, 300);
function pdaKirim(v){ if (S.tab === 'lok') lkPdaHit(v); else pdaHit(v); }
document.addEventListener('keydown', function(e){
  if (!pdaAktif()) return;
  var t = e.target; if (t && t.id === 'pdaIn') {
    if (e.key === 'Enter') return;
    var nw = Date.now(); if (!t.value || nw - (PDA.inAt || 0) > 120) PDA.inS = nw; PDA.inAt = nw; clearTimeout(PDA.tIn);
    // tanpa Enter: dianggap scan bila semua karakter masuk dalam < 0,4 dtk (ketikan manual tetap pakai Enter)
    PDA.tIn = setTimeout(function(){ var i = $('pdaIn'); if (i && i.value.length >= 3 && PDA.inAt - PDA.inS < 400) { var v = i.value; i.value = ''; pdaHit(v); } }, 150); return; }
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
  var now = Date.now();
  if (e.key === 'Enter') { if (PDA.buf.length >= 3) { var v = PDA.buf; PDA.buf = ''; clearTimeout(PDA.t); pdaKirim(v); } return; }
  if (e.key && e.key.length === 1) {
    if (now - PDA.at > 120) PDA.buf = '';
    PDA.buf += e.key; PDA.at = now; clearTimeout(PDA.t);
    PDA.t = setTimeout(function(){ if (PDA.buf.length >= 3) { var v = PDA.buf; PDA.buf = ''; pdaKirim(v); } else PDA.buf = ''; }, 120);
  }
});

/* =====================================================================
   CHAT TEAM – satu grup dengan web lama (VERTICAL WMS KAPUK)
   ===================================================================== */
var CT = { rows: [], seen: ls('wk_chat_seen') || 0, foto: {}, users: null, timer: null, more: false, unread: 0, tag: false, pFoto: null };
var CT_ROLE = { superadmin: 'Superadmin', supervisor: 'Supervisor', spvinb: 'Spv Inbound', inventory: 'Inventory', inbound: 'Inbound', picker: 'Picker' };
function chatStop(){ if (CT.timer) { clearInterval(CT.timer); CT.timer = null; } }
function chatKenaTag(m){ var t = String(m.msg || '').toLowerCase(), me = ((S.me && S.me.nama) || '').toLowerCase(); return t.indexOf('@semua') >= 0 || (me && t.indexOf('@' + me) >= 0); }
/** dipanggil saat versi chat berubah (cek 10 dtk): pesan baru dari orang lain → suara + badge + notifikasi */
function chatCekBaru(){
  if (S.tab === 'chat') { chatLoad(false); return; }
  if (!CT.seen) { call('chat_list', { p_after: 0 }).then(function(r){ var L = r.rows || []; CT.seen = L.length ? L[L.length - 1].t : 1; ls('wk_chat_seen', CT.seen); }).catch(function(){}); return; }
  call('chat_list', { p_after: CT.seen }).then(function(r){
    var baru = (r.rows || []).filter(function(x){ return x.nama !== S.me.nama; }); if (!baru.length) return;
    var tag = baru.filter(chatKenaTag), m = tag.length ? tag[tag.length - 1] : baru[baru.length - 1];
    if (baru.length > CT.unread) { snd(tag.length ? 'err' : 'half'); toast((tag.length ? '🔔 ' + m.nama + ' menyebut kamu: ' : '💬 ' + m.nama + ': ') + (m.msg || '📷 foto').slice(0, 90), tag.length ? 8000 : 4500); }
    CT.unread = baru.length; CT.tag = tag.length > 0; renderTabs();
  }).catch(function(){});
}
function pgChat(){
  setTitle('Chat Team', 'Grup semua user web & aplikasi');
  $('page').innerHTML = '<div class="card chat-wrap" style="height:calc(100dvh - 178px - env(safe-area-inset-bottom));min-height:320px;margin:-4px -2px 0"><div class="chat-list" id="chatList">' + loading() + '</div>' +
    '<div id="chatMenBox" class="chat-men hide"></div><div id="chatPrev"></div><div class="chat-in"><label class="btn" style="cursor:pointer;padding:0 12px;height:42px">📷<input type="file" accept="image/*" capture="environment" id="chatFile" style="display:none"></label>' +
    '<textarea class="txt" id="chatTx" rows="1" placeholder="Tulis pesan… (@ untuk tag)"></textarea><button class="btn pri" id="chatGo" style="height:42px">Kirim</button></div></div>';
  $('chatFile').onchange = function(){ chatFotoPilih(this); };
  $('chatGo').onclick = chatKirim;
  $('chatTx').oninput = function(){ this.style.height = 'auto'; this.style.height = Math.min(this.scrollHeight, 120) + 'px'; chatMen(); };
  if (!CT.users) call('chat_users').then(function(L){ CT.users = L || []; }).catch(function(){ CT.users = []; });
  CT.unread = 0; CT.tag = false; renderTabs();
  chatLoad(true);
  chatStop(); CT.timer = setInterval(function(){ if (!document.hidden && S.tab === 'chat') chatLoad(false); }, 4000);
}
function chatLoad(full){
  var after = full || !CT.rows.length ? 0 : CT.rows[CT.rows.length - 1].t;
  return call('chat_list', { p_after: after }).then(function(r){
    var L = r.rows || [];
    if (full || !CT.rows.length) { CT.rows = L; CT.more = r.more; chatRender(true); return; }
    if (!L.length) { if (r.v < after) chatLoad(true); return; }           // ada pesan dihapus
    var ids = {}; CT.rows.forEach(function(x){ ids[x.id] = 1; }); var add = L.filter(function(x){ return !ids[x.id]; });
    if (!add.length) return; CT.rows = CT.rows.concat(add);
    if (add.some(function(x){ return x.nama !== S.me.nama; })) snd(add.some(chatKenaTag) ? 'err' : 'half');
    chatRender(false);
  }).catch(function(e){ if (full && $('chatList')) $('chatList').innerHTML = '<div class="note warn">' + esc(e.message) + '</div>'; });
}
function chatLebih(){
  if (!CT.rows.length) return;
  call('chat_list', { p_after: 0, p_before: CT.rows[0].t }).then(function(r){ CT.rows = (r.rows || []).concat(CT.rows); CT.more = r.more; chatRender(false, true); });
}
function chatHl(t){
  var h = esc(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  var me = ((S.me && S.me.nama) || '').toLowerCase();
  (CT.users || []).map(function(u){ return u.nama; }).concat(['semua']).sort(function(x, y){ return y.length - x.length; }).forEach(function(nm){
    var e = esc(nm).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), isMe = nm === 'semua' || nm.toLowerCase() === me;
    h = h.replace(new RegExp('@' + e + '(?![\\w])', 'gi'), function(m0){ return '<span class="chat-at' + (isMe ? ' me' : '') + '">' + m0 + '</span>'; });
  });
  return h.replace(/\n/g, '<br>');
}
function chatRender(scroll, keepTop){
  var el = $('chatList'); if (!el) return;
  var near = el.scrollHeight - el.scrollTop - el.clientHeight < 120, oldH = el.scrollHeight, h = '', lastDay = '';
  if (CT.more) h += '<div style="text-align:center;margin-bottom:10px"><button class="btn sm" onclick="chatLebih()">Muat pesan lama</button></div>';
  if (!CT.rows.length) h += '<div class="empty">Belum ada pesan. Mulai obrolan dengan team 👋</div>';
  CT.rows.forEach(function(m){
    var d = new Date(Number(m.t)), day = d.toLocaleDateString('id-ID', { weekday: 'long', day: '2-digit', month: 'short' });
    if (day !== lastDay) { h += '<div class="chat-day"><span>' + esc(day) + '</span></div>'; lastDay = day; }
    var me = m.nama === S.me.nama, jam = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    h += '<div class="chat-m' + (me ? ' me' : '') + (!me && chatKenaTag(m) ? ' tag' : '') + '"><div class="chat-b">' + (me ? '' : '<div class="chat-n"><a onclick="chatTag(\'' + jsq(m.nama) + '\')">' + esc(m.nama) + '</a> <span>' + esc(CT_ROLE[m.role] || m.role || '') + '</span></div>') +
      (m.foto ? '<div class="chat-f" data-f="' + esc(m.foto) + '">' + (CT.foto[m.foto] ? '<img src="' + CT.foto[m.foto] + '" onclick="chatZoom(\'' + esc(m.foto) + '\')">' : /^sb:/.test(m.foto) ? '<span class="muted small">📷 memuat foto…</span>' : '<span class="muted small">📷 Foto (lihat di web)</span>') + '</div>' : '') +
      (m.msg ? '<div class="chat-t"' + (m.dihapus ? ' style="opacity:.6;font-style:italic"' : '') + '>' + chatHl(m.msg) + '</div>' : '') +
      '<div class="chat-j">' + jam + ((me || S.me.role === 'superadmin') && !m.dihapus ? ' · <a onclick="chatHapus(\'' + esc(m.id) + '\')">hapus</a>' : '') + '</div></div></div>';
  });
  el.innerHTML = h;
  if (keepTop) el.scrollTop = el.scrollHeight - oldH; else if (scroll || near) el.scrollTop = el.scrollHeight;
  document.querySelectorAll('.chat-f[data-f^="sb:"]').forEach(function(box){
    var id = box.getAttribute('data-f'); if (CT.foto[id] || box.dataset.ld) return; box.dataset.ld = 1;
    call('chat_img', { p_id: id }).then(function(b){ if (!b) throw 0; CT.foto[id] = 'data:image/jpeg;base64,' + b; box.innerHTML = '<img src="' + CT.foto[id] + '" onclick="chatZoom(\'' + id + '\')">'; if (el.scrollHeight - el.scrollTop - el.clientHeight < 400) el.scrollTop = el.scrollHeight; })
      .catch(function(){ box.innerHTML = '<span class="muted small">Foto tidak bisa dimuat</span>'; });
  });
  if (CT.rows.length) { CT.seen = Math.max(CT.seen, Number(CT.rows[CT.rows.length - 1].t)); ls('wk_chat_seen', CT.seen); }
}
function chatZoom(id){ if (!CT.foto[id]) return; modal('<img src="' + CT.foto[id] + '" style="width:100%;border-radius:12px"><div class="acts"><button class="btn" onclick="closeModal()">Tutup</button></div>'); }
function chatTag(nama){ var tx = $('chatTx'); if (!tx) return; tx.value = (tx.value ? tx.value.replace(/\s*$/, ' ') : '') + '@' + nama + ' '; tx.focus(); }
function chatFotoPilih(inp){
  var f = inp.files[0]; inp.value = ''; if (!f) return;
  var img = new Image(), url = URL.createObjectURL(f);
  img.onload = function(){
    var k = Math.min(1, 1024 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    CT.pFoto = c.toDataURL('image/jpeg', 0.7); URL.revokeObjectURL(url);
    $('chatPrev').innerHTML = '<div class="chat-prev"><img src="' + CT.pFoto + '"><span class="muted small" style="flex:1">Foto siap – tambah keterangan lalu Kirim</span><button class="btn sm" onclick="CT.pFoto=null;$(\'chatPrev\').innerHTML=\'\'">✕</button></div>';
  };
  img.src = url;
}
function chatKirim(){
  var tx = $('chatTx'), msg = tx.value.trim(); if (!msg && !CT.pFoto) return;
  var b = $('chatGo'); busy(b, true, '…');
  call('chat_send', { p_msg: msg, p_foto: CT.pFoto || null, p_cid: 'A' + uid().replace(/-/g, '').slice(0, 16) }).then(function(m){
    busy(b, false); tx.value = ''; tx.style.height = 'auto'; if (CT.pFoto && m.foto) CT.foto[m.foto] = CT.pFoto; CT.pFoto = null; $('chatPrev').innerHTML = ''; $('chatMenBox').classList.add('hide');
    if (!CT.rows.some(function(x){ return x.id === m.id; })) CT.rows.push(m); chatRender(true); snd('ok');
  }).catch(function(e){ busy(b, false); toast(e.code === 'NET' ? 'Tidak ada sinyal – pesan belum terkirim.' : e.message, 5000); });
}
function chatHapus(id){ if (!confirm('Hapus pesan ini?')) return; call('chat_del', { p_id: id }).then(function(){ chatLoad(true); }).catch(function(e){ toast(e.message, 5000); }); }
function chatMen(){
  var tx = $('chatTx'), box = $('chatMenBox'); if (!tx || !box) return;
  var pre = tx.value.slice(0, tx.selectionStart), m = /(^|\s)@([^\s@]{0,30})$/.exec(pre);
  if (!m) { box.classList.add('hide'); return; }
  var q = m[2].toLowerCase(), L = [{ nama: 'semua', role: '' }].concat(CT.users || []).filter(function(u){ return u.nama !== S.me.nama && u.nama.toLowerCase().replace(/\s+/g, '').indexOf(q) >= 0; }).slice(0, 6);
  if (!L.length) { box.classList.add('hide'); return; }
  box.innerHTML = L.map(function(u){ return '<div data-n="' + esc(u.nama) + '"><b>@' + esc(u.nama) + '</b> <span class="muted small">' + (u.nama === 'semua' ? 'tag semua orang' : esc(CT_ROLE[u.role] || u.role || '')) + '</span></div>'; }).join('');
  box.classList.remove('hide');
  box.onmousedown = function(e){ e.preventDefault(); };
  box.onclick = function(e){ var d = e.target.closest('[data-n]'); if (!d) return; var start = pre.length - m[2].length - 1, ins = '@' + d.dataset.n + ' ';
    tx.value = tx.value.slice(0, start) + ins + tx.value.slice(tx.selectionStart); box.classList.add('hide'); tx.focus(); tx.selectionStart = tx.selectionEnd = start + ins.length; };
}

/* =====================================================================
   AKUN
   ===================================================================== */

/* =====================================================================
   INSTAN – order instan Aloshop (BigSeller): cari kode pickup + status cetak label
   ===================================================================== */
var OBI = { d: null, f: 'belum', q: '', cari: null, t: 0 };
function obiRow(r){ return { no: r[0], pkc: r[1] || '', kurir: String(r[2] || '').replace(/^(Shopee|TikTok|Lazada|Blibli|Tokopedia)-(ID-)?/i, ''), wh: r[3] || '', toko: r[4] || '', st: r[5] || '', ct: !!r[6], mnt: r[7], resi: r[8] || '', sku: r[9] || '', ho: !!r[10] }; }
function obiSisa(m){ if (m == null) return ''; if (m < 0) return 'lewat ' + Math.abs(m) + ' mnt'; return m < 60 ? m + ' mnt' : Math.floor(m / 60) + ' j ' + (m % 60) + ' m'; }
function pgOb(){
  if (OBI.view === 'ho') return pgHo();
  setTitle('Instan', 'Order instan Aloshop · status cetak');
  $('page').innerHTML = '<button class="btn pri" id="oHo" style="width:100%;margin-bottom:10px;min-height:48px;font-size:16px">🚚 Handover ke kurir instan</button><div class="cnt-bar"><div class="cnt-top"><div class="search">' + svg('search') + '<input id="oq" placeholder="Scan / ketik kode pickup, no pesanan, resi" autocomplete="off" value="' + esc(OBI.q) + '"></div><button class="scan-btn" id="oScan">' + svg('scan') + '<span>Scan</span></button></div>' +
    '<div id="oKpi" style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px"></div><div class="chips" id="oChips" style="margin-top:10px"></div></div><div id="oList">' + loading() + '</div>';
  $('oq').oninput = function(){ OBI.q = this.value; clearTimeout(OBI.qt); OBI.qt = setTimeout(function(){ obiCari(OBI.q); }, 350); obiRender(); };
  $('oq').onkeydown = function(e){ if (e.key === 'Enter') obiCari(this.value, true); };
  $('oScan').onclick = function(){ openCam(function(c){ OBI.q = c; $('oq').value = c; obiCari(c, true); }); };
  $('oChips').onclick = function(e){ var b = e.target.closest('button'); if (b) { OBI.f = b.dataset.f; obiRender(); } };
  $('oHo').onclick = function(){ OBI.view = 'ho'; clearInterval(OBI.t); pgHo(); };
  if (OBI.d) obiRender();
  obiLoad(); OBI.t = setInterval(function(){ if (!document.hidden && S.tab === 'ob') obiLoad(); }, 60000);
}
function obiLoad(){
  return call('app_ob_instan', { p_q: null }).then(function(d){ d.L = (d.rows || []).map(obiRow); OBI.d = d; if (S.tab === 'ob') obiRender(); })
    .catch(function(e){ if (S.tab === 'ob' && !OBI.d) $('oList').innerHTML = '<div class="note warn">' + esc(e.message) + '</div>'; });
}
function obiCari(v, suara){
  v = String(v || '').trim(); if (v.length < 3) { OBI.cari = null; obiRender(); return; }
  call('app_ob_instan', { p_q: v }).then(function(d){ if (String(OBI.q).trim() !== v) return; OBI.cari = (d.cari || []).map(obiRow);
    if (suara) { var x = OBI.cari[0]; if (!x) scanFb('err', 'Tidak ditemukan'); else scanFb(x.ct ? 'ok' : 'err', x.ct ? 'Sudah cetak' : 'Belum cetak'); }
    obiRender(); }).catch(function(e){ toast(e.message); });
}
function obiKartu(o, besar){
  var c = o.ct ? 'var(--ok)' : o.mnt != null && o.mnt <= 60 ? 'var(--bad)' : 'var(--warn)';
  return '<div class="it" style="border-left-color:' + c + ';display:block;cursor:default' + (besar ? ';border-width:2px;border-left-width:6px' : '') + '">' +
    '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><div><div class="small muted">' + esc(o.kurir) + '</div>' +
    (o.pkc ? '<div style="font-size:' + (besar ? 30 : 22) + 'px;font-weight:800;letter-spacing:1px">' + esc(o.pkc) + '</div>' : '<div class="small muted">tanpa kode pickup</div>') + '</div>' +
    (o.ho ? '<span class="tag t-ok" style="font-size:' + (besar ? 15 : 12) + 'px">🚚 SUDAH HO</span>' : '<span class="tag ' + (o.ct ? 't-ok' : 't-bad') + '" style="font-size:' + (besar ? 15 : 12) + 'px">' + (o.ct ? '✓ SUDAH CETAK' : '✗ BELUM CETAK') + '</span>') + '</div>' +
    '<div class="small" style="margin-top:6px"><b>' + esc(o.no) + '</b> · ' + esc(o.st) + (!o.ct && o.mnt != null ? ' · <b style="color:' + c + '">' + (o.mnt < 0 ? '' : 'sisa ') + obiSisa(o.mnt) + '</b>' : '') + '</div>' +
    '<div class="small muted">' + esc(o.wh) + (o.resi ? ' · resi ' + esc(o.resi) : '') + (o.sku ? ' · ' + esc(o.sku) : '') + '</div></div>';
}
function obiRender(){
  if (!$('oList')) return; var d = OBI.d;
  if (d) {
    var k = function(l, v, c){ return '<div style="border-radius:12px;padding:8px 10px;background:color-mix(in srgb,' + c + ' 14%,var(--card));border:1px solid color-mix(in srgb,' + c + ' 40%,transparent)"><div class="small" style="color:' + c + ';font-weight:700">' + l + '</div><div style="font-size:22px;font-weight:800;color:' + c + '">' + fmt(v) + '</div></div>'; };
    $('oKpi').innerHTML = k('Belum cetak', d.belum, 'var(--warn)') + k('≤ 1 jam / lewat', d.urgent, 'var(--bad)') + k('Sudah cetak', d.cetak, 'var(--ok)');
    var F = [['belum', 'Belum cetak'], ['cetak', 'Sudah cetak'], ['semua', 'Semua']], nn = { belum: 0, cetak: 0, semua: d.L.length }; d.L.forEach(function(o){ nn[o.ct ? 'cetak' : 'belum']++; });
    $('oChips').innerHTML = F.map(function(f){ return '<button class="chip' + (OBI.f === f[0] ? ' on' : '') + '" data-f="' + f[0] + '">' + f[1] + '<span class="n">' + nn[f[0]] + '</span></button>'; }).join('') + '<span class="small muted" style="align-self:center;margin-left:auto">data ' + esc(d.waktu || '-') + '</span>';
  }
  var q = up(String(OBI.q).trim());
  if (q.length >= 3) {
    var C = OBI.cari; if (!C) { $('oList').innerHTML = loading(); return; }
    $('oList').innerHTML = C.length ? '<div class="items">' + C.map(function(o, i){ return obiKartu(o, i === 0 && up(o.pkc) === q); }).join('') + '</div>' : '<div class="card empty"><b style="color:var(--ink)">“' + esc(OBI.q) + '” tidak ditemukan.</b><div class="small" style="margin-top:6px">Data BigSeller diperbarui tiap ±15 menit.</div></div>';
    return;
  }
  if (!d) return;
  var L = d.L.filter(function(o){ return OBI.f === 'semua' || (OBI.f === 'cetak' ? o.ct : !o.ct); });
  $('oList').innerHTML = L.length ? '<div class="items">' + L.slice(0, 200).map(function(o){ return obiKartu(o); }).join('') + '</div>' : '<div class="card empty">Tidak ada order di filter ini.</div>';
}

/* =====================================================================
   HANDOVER INSTAN – scan paket instan saat diambil kurir, lalu bagikan bukti ke WA
   ===================================================================== */
var HO = ls('wk_ho') || null;
function hoSimpan(){ ls('wk_ho', HO); }
function hoKur_(k){ return String(k || '').replace(/^(Shopee|TikTok|Lazada|Blibli|Tokopedia)-(ID-)?/i, ''); }
function hoTxt(H, L, jam, petugas){
  var d = new Date(), p = function(n){ return (n < 10 ? '0' : '') + n; }, kur = {}; L.forEach(function(x){ if (x.kurir) kur[hoKur_(x.kurir)] = 1; });
  jam = jam || (p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()));
  return '*PICKUP INSTANT/SAMEDAY - ' + (Object.keys(kur).join(', ') || '-') + '*\n' +
    'Kode: *' + L.map(function(x){ return x.pkc || '-'; }).join(', ') + '*\n' +
    'Kurir: ' + String(H.nama || '-').toUpperCase() + '\n' + 'No HP: ' + (H.hp || '-') + '\n' + (H.plat ? 'Plat: ' + H.plat + '\n' : '') +
    'Jumlah Paket: ' + L.length + '\n' + 'Resi: ' + L.map(function(x){ return x.no; }).join(', ') + '\n\n' +
    jam + ' WIB\n' + 'Petugas: ' + (petugas || (S.me && S.me.nama) || '-');
}
function hoWA(t){ location.href = 'https://wa.me/?text=' + encodeURIComponent(t); }
function pgHo(){
  setTitle('Handover Instan', 'Serah terima paket ke kurir instan');
  var back = '<button class="btn" id="hBack" style="margin-bottom:10px">← Kembali ke Instan</button>';
  if (!HO || !HO.sesi) {
    $('page').innerHTML = back + '<div class="card"><h3 style="margin:0 0 10px">🚚 Mulai handover</h3>' +
      '<label class="small muted">Nama kurir</label><input class="txt" id="hNama" placeholder="contoh: Budi" autocomplete="off" style="width:100%;margin:4px 0 10px">' +
      '<label class="small muted">No HP kurir</label><input class="txt" id="hHp" placeholder="contoh: 0858xxxxxxxx" inputmode="tel" autocomplete="off" style="width:100%;margin:4px 0 10px">' +
      '<label class="small muted">Plat nomor (opsional)</label><input class="txt" id="hPlat" placeholder="contoh: B 1234 XYZ" autocomplete="off" style="width:100%;margin:4px 0 12px;text-transform:uppercase">' +
      '<button class="btn pri" id="hMulai" style="width:100%;min-height:48px;font-size:16px">Mulai scan paket</button></div>' +
      '<h3 style="margin:16px 0 8px">Riwayat HO hari ini</h3><div id="hRiw">' + loading() + '</div>';
    $('hBack').onclick = function(){ OBI.view = ''; pgOb(); };
    $('hMulai').onclick = function(){
      var n = $('hNama').value.trim(), hp = $('hHp').value.replace(/[^0-9+]/g, ''), p = $('hPlat').value.trim().toUpperCase();
      if (!n) { toast('Isi nama kurir'); $('hNama').focus(); return; } if (hp.length < 8) { toast('Isi No HP kurir'); $('hHp').focus(); return; }
      HO = { sesi: 'HO' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase(), nama: n, hp: hp, plat: p, L: [] }; hoSimpan(); pgHo();
    };
    call('app_ho_riwayat', {}).then(function(R){
      if (!$('hRiw')) return;
      $('hRiw').innerHTML = R && R.length ? '<div class="items">' + R.map(function(r){
        return '<div class="it" style="display:flex;justify-content:space-between;align-items:center;gap:8px;cursor:default"><div><b>' + esc(r.nama || '-') + '</b> <span class="small muted">' + esc(r.plat || '') + '</span>' +
          '<div class="small muted">' + esc(r.mulai) + (r.akhir !== r.mulai ? '–' + esc(r.akhir) : '') + ' · ' + esc(String(r.kurir || '').replace(/(Shopee|TikTok|Lazada)-(ID-)?/gi, '')) + ' · oleh ' + esc(r.oleh || '-') + '</div></div>' +
          '<div style="text-align:right"><div style="font-size:20px;font-weight:800">' + r.n + '</div><button class="btn sm" data-s="' + esc(r.sesi) + '">Bagikan WA</button></div></div>'; }).join('') + '</div>'
        : '<div class="card empty">Belum ada handover hari ini.</div>';
      $('hRiw').onclick = function(e){ var b = e.target.closest('button[data-s]'); if (!b) return; b.disabled = true;
        call('app_ho_sesi', { p_sesi: b.dataset.s }).then(function(X){ var L = (X || []).map(function(x){ return { no: x[0], pkc: x[1], kurir: x[3], ct: x[5] }; }); var f = X && X[X.length - 1] || []; hoWA(hoTxt({ nama: f[7], plat: f[8], hp: f[9] }, L, f[6], f[10])); })
          .catch(function(er){ toast(er.message); }).then(function(){ b.disabled = false; }); };
    }).catch(function(e){ if ($('hRiw')) $('hRiw').innerHTML = '<div class="note warn">' + esc(e.message) + '</div>'; });
    return;
  }
  $('page').innerHTML = '<div class="card" style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><div><div class="small muted">Kurir</div><b style="font-size:18px">' + esc(HO.nama) + '</b> <span class="small muted">' + esc(HO.hp || '') + '</span>' + (HO.plat ? ' <span class="tag">' + esc(HO.plat) + '</span>' : '') + '</div>' +
    '<div style="text-align:right"><div class="small muted">Paket</div><div id="hN" style="font-size:30px;font-weight:800;color:var(--pri)">' + HO.L.length + '</div></div></div></div>' +
    '<div class="cnt-bar"><div class="cnt-top"><div class="search">' + svg('search') + '<input id="hQ" placeholder="Scan / ketik kode pickup atau resi" autocomplete="off" inputmode="text"></div><button class="scan-btn" id="hScan">' + svg('scan') + '<span>Scan</span></button></div></div>' +
    '<div id="hList"></div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px"><button class="btn" id="hBatal">' + (HO.L.length ? 'Tutup tanpa WA' : 'Batal') + '</button><button class="btn pri" id="hSelesai"' + (HO.L.length ? '' : ' disabled') + '>✓ Selesai & bagikan WA</button></div>';
  hoRender();
  var kirim = function(v){
    v = String(v || '').trim(); if (!v) return; $('hQ').value = '';
    call('app_ho_scan', { p_kode: v, p_sesi: HO.sesi, p_nama: HO.nama, p_plat: HO.plat || '', p_hp: HO.hp || '' }).then(function(r){
      if (!r.ok) { scanFb('err', r.dobel ? 'Sudah' : 'Gagal'); toast((r.pkc || v) + ': ' + r.msg, 4000); return; }
      HO.L.unshift({ no: r.no, pkc: r.pkc, resi: r.resi, kurir: r.kurir, ct: r.cetak, ins: r.instan }); hoSimpan();
      scanFb(r.cetak ? 'ok' : 'err', r.cetak ? 'Oke' : 'Belum cetak'); if (!r.instan) toast('Catatan: ' + r.no + ' bukan kurir instan (' + r.kurir + ')', 3500);
      hoRender();
    }).catch(function(e){ scanFb('err', 'Gagal'); toast(e.message); });
  };
  $('hQ').onkeydown = function(e){ if (e.key === 'Enter') kirim(this.value); };
  $('hScan').onclick = function(){ openCam(function(c){ kirim(c); }, true); };
  $('hBatal').onclick = function(){ HO = null; hoSimpan(); pgHo(); };
  $('hSelesai').onclick = function(){ var t = hoTxt(HO, HO.L.slice().reverse()); HO = null; hoSimpan(); pgHo(); hoWA(t); };
  $('hList').onclick = function(e){ var b = e.target.closest('button[data-no]'); if (!b) return; var no = b.dataset.no;
    call('app_ho_hapus', { p_sesi: HO.sesi, p_no: no }).then(function(){ HO.L = HO.L.filter(function(x){ return x.no !== no; }); hoSimpan(); hoRender(); }).catch(function(er){ toast(er.message); }); };
  setTimeout(function(){ if ($('hQ')) $('hQ').focus(); }, 200);
}
function hoRender(){
  if (!$('hList') || !HO) return; $('hN').textContent = HO.L.length;
  var bs = $('hSelesai'), bb = $('hBatal'); if (bs) bs.disabled = !HO.L.length; if (bb) bb.textContent = HO.L.length ? 'Tutup tanpa WA' : 'Batal';
  $('hList').innerHTML = HO.L.length ? '<div class="items">' + HO.L.map(function(x){
    return '<div class="it" style="display:flex;justify-content:space-between;align-items:center;gap:8px;cursor:default;border-left-color:' + (x.ct ? 'var(--ok)' : 'var(--bad)') + '"><div>' +
      (x.pkc ? '<b style="font-size:18px;letter-spacing:1px">' + esc(x.pkc) + '</b> · ' : '') + '<span class="small">' + esc(x.no) + '</span><div class="small muted">' + esc(String(x.kurir || '').replace(/^(Shopee|TikTok|Lazada|Blibli|Tokopedia)-(ID-)?/i, '')) +
      (x.ct ? '' : ' · <b style="color:var(--bad)">belum cetak</b>') + '</div></div><button class="btn sm" data-no="' + esc(x.no) + '" title="Hapus">✕</button></div>'; }).join('') + '</div>'
    : '<div class="card empty">Scan kode pickup / resi paket yang diambil kurir.</div>';
}
function pgAkun(){
  setTitle('Akun', (S.me && S.me.email) || '');
  var m = S.me || {};
  $('page').innerHTML = '<div class="card" style="display:flex;gap:12px;align-items:center"><div class="thumb" style="border-radius:50%;background:var(--pri);color:#fff;font-weight:800;font-size:20px">' + esc((m.nama || '?').slice(0, 2).toUpperCase()) + '</div><div style="flex:1"><b style="font-size:16px">' + esc(m.nama) + '</b><div class="small muted">' + esc(m.email || '') + ' · ' + esc(m.role || '') + '</div></div></div>' +
    '<div class="sec">Input saya (status masuk Google Sheet)</div><div id="akA">' + loading() + '</div>' +
    '<div class="sec">Suara saat scan</div><div class="card"><div class="seg" id="akSuara" style="display:flex;gap:6px">' + [['ucap', '🗣 Ucapan'], ['bunyi', '🔔 Bunyi'], ['mati', '🔇 Getar saja']].map(function(o){ return '<button class="btn sm' + (suaraMode() === o[0] ? ' pri' : '') + '" data-v="' + o[0] + '" style="flex:1;justify-content:center">' + o[1] + '</button>'; }).join('') + '</div>' +
      '<div class="small muted" style="margin-top:8px">Ucapan: "sesuai" / "tidak sesuai". ' + (ucapBisa() ? '' : '<b style="color:var(--bad)">HP ini belum mendukung ucapan – install ulang APK terbaru.</b> ') + '<a onclick="scanFb(\'ok\',\'sesuai\')" style="text-decoration:underline;cursor:pointer">Tes</a></div></div>' +
    '<div class="sec">Lainnya</div><div class="card akl" style="display:grid;gap:8px">' +
      '<a class="btn" href="' + WEB_LAMA + '" target="_blank" rel="noopener">' + svg('web') + '<span>Buka web lengkap (VERTICAL WMS KAPUK)</span></a>' +
      (m.spv ? '<a class="btn" href="../dashboard/">' + svg('count') + '<span>Dashboard DCC</span></a>' : '') +
      '<button class="btn" onclick="location.reload()">' + svg('ref') + '<span>Muat ulang aplikasi</span></button>' +
      '<button class="btn danger" onclick="logout()">' + svg('out') + '<span>Keluar</span></button></div>' +
    '<div class="small muted" style="text-align:center;margin-top:16px">WMS KAPUK · versi ' + APP_VER + '<br>PT. Vertical Solusi Nusantara</div>';
  $('akSuara').onclick = function(e){ var b = e.target.closest('[data-v]'); if (!b) return; ls('wk_suara', b.dataset.v); pgAkun(); scanFb('ok', 'sesuai'); };
  call('app_my_actions').then(function(L){
    var st = { BARU: ['t-gray', '↻ antre'], SELESAI: ['t-ok', '✔ masuk Sheet'], GAGAL: ['t-bad', 'gagal'], DIABAIKAN: ['t-gray', 'diabaikan spv'] };
    $('akA').innerHTML = (S.queue.length ? '<div class="note warn" style="margin-bottom:8px">' + S.queue.length + ' input masih di HP: ' + S.queue.map(function(q){ return esc(q.label || q.fn); }).join(', ') + '</div>' : '') +
      (L.length ? L.map(function(a){ var s = st[a.status] || ['t-gray', a.status]; return '<div class="sw-it"><div class="s" style="font-weight:600"><div>' + esc(kindLbl(a.kind)) + ' · ' + esc(a.ref) + '</div><div class="small muted" style="font-weight:500">' + esc(a.jam) + (a.msg ? ' · ' + esc(a.msg) : '') + '</div></div><span class="tag ' + s[0] + '">' + s[1] + '</span></div>'; }).join('') : '<div class="card empty">Belum ada input dari aplikasi.</div>');
  }).catch(function(e){ $('akA').innerHTML = '<div class="note warn">' + esc(e.message) + '</div>'; });
}

/* =====================================================================
   KAMERA (live, BarcodeDetector → html5-qrcode)
   cont = kamera tetap terbuka (sweeping): cb dipanggil tiap barcode, jeda 1 detik
   ===================================================================== */
var CM = { st: null, tr: null, det: null, lib: null, busy: false, cb: null, cont: false, last: '', lastT: 0, torch: false, zoom: false };
var FMT = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'code_93', 'itf', 'codabar', 'qr_code'];
function openCam(cb, cont){
  CM.cb = cb; CM.cont = !!cont; CM.last = ''; $('cam').classList.remove('hide'); $('ct').textContent = cont ? 'Scan terus – tiap barcode +1' : 'Arahkan barcode ke kotak'; $('cLast').classList.add('hide');
  var nat = ('BarcodeDetector' in window) ? BarcodeDetector.getSupportedFormats().then(function(f){ var p = FMT.filter(function(x){ return f.indexOf(x) >= 0; }); if (!p.length) return false; CM.det = new BarcodeDetector({ formats: p }); return true; }).catch(function(){ return false; }) : Promise.resolve(false);
  nat.then(function(ok){
    if (!ok) return camLib();
    $('cv').classList.remove('hide'); $('reader').classList.add('hide');
    return navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }).then(function(s){
      CM.st = s; CM.tr = s.getVideoTracks()[0]; $('cv').srcObject = s; return $('cv').play();
    }).then(function(){ camFitur(); loopCam(); });
  }).catch(function(e){ $('ct').textContent = '⚠ Kamera tidak bisa dibuka: ' + (e && e.name || e) + ' – izinkan kamera.'; });
}
function camFitur(){
  var c = {}; try { c = CM.tr.getCapabilities ? CM.tr.getCapabilities() : {}; } catch (e) {}
  if (c.focusMode && c.focusMode.indexOf('continuous') >= 0) CM.tr.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(function(){});
  $('cTorch').style.display = c.torch ? '' : 'none'; $('cZoom').style.display = c.zoom && c.zoom.max >= 2 ? '' : 'none';
  $('cTorch').onclick = function(){ CM.torch = !CM.torch; CM.tr.applyConstraints({ advanced: [{ torch: CM.torch }] }).catch(function(){}); };
  $('cZoom').onclick = function(){ CM.zoom = !CM.zoom; CM.tr.applyConstraints({ advanced: [{ zoom: CM.zoom ? Math.min(2, c.zoom.max) : Math.max(1, c.zoom.min || 1) }] }).catch(function(){}); };
}
function loopCam(){
  if (!CM.st) return; var v = $('cv');
  if (!CM.busy && v.readyState >= 2) { CM.busy = true; CM.det.detect(v).then(function(r){ CM.busy = false; if (r && r.length && r[0].rawValue) hit(r[0].rawValue); }).catch(function(){ CM.busy = false; }); }
  (v.requestVideoFrameCallback ? v.requestVideoFrameCallback.bind(v) : requestAnimationFrame)(loopCam);
}
function camLib(){
  $('cv').classList.add('hide'); $('reader').classList.remove('hide');
  var goL = function(){
    var F2 = Html5QrcodeSupportedFormats;
    CM.lib = new Html5Qrcode('reader', { formatsToSupport: [F2.EAN_13, F2.EAN_8, F2.UPC_A, F2.UPC_E, F2.CODE_128, F2.CODE_39, F2.ITF, F2.QR_CODE], verbose: false, experimentalFeatures: { useBarCodeDetectorIfSupported: true } });
    return CM.lib.start({ facingMode: 'environment' }, { fps: 25, disableFlip: true, qrbox: function(w, h){ return { width: Math.round(w * .9), height: Math.round(Math.min(h * .45, w * .45)) }; } }, hit, function(){});
  };
  if (window.Html5Qrcode) return goL();
  return new Promise(function(res, rej){ var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js'; s.onload = function(){ goL().then(res, rej); }; s.onerror = rej; document.head.appendChild(s); });
}
function hit(code){
  code = String(code).trim();
  if (CM.cont) {
    var now = Date.now(); if (code === CM.last && now - CM.lastT < 1200) return; CM.last = code; CM.lastT = now;
    var t = CM.cb && CM.cb(code);
    if (t === null) return;
    if (t && typeof t === 'object') { if (t.say !== undefined) scanFb(t.snd || (t.ok ? 'ok' : 'err'), t.say); else snd(t.snd || (t.ok ? 'ok' : 'err')); $('cLast').textContent = t.msg; $('cLast').style.background = t.ok ? 'rgba(22,163,74,.94)' : 'rgba(220,38,38,.95)'; $('cLast').classList.remove('hide'); }
    else { beep(); if (t) { $('cLast').textContent = t; $('cLast').style.background = ''; $('cLast').classList.remove('hide'); } }
    return;
  }
  var cb = CM.cb; closeCam(); beep(); if (cb) cb(code);
}
function closeCam(){
  var oc = CM.onClose; CM.onClose = null; CM.cb2 = null;
  try { if (CM.st) CM.st.getTracks().forEach(function(t){ t.stop(); }); } catch (e) {} CM.st = null; CM.tr = null;
  try { if (CM.lib) CM.lib.stop().catch(function(){}); } catch (e) {} CM.lib = null; CM.torch = false; CM.zoom = false;
  $('cam').classList.add('hide'); $('ct').style.background = ''; $('cLast').style.background = '';
  if (oc) setTimeout(oc, 0);
}
$('cClose').onclick = closeCam;
document.addEventListener('visibilitychange', function(){ if (document.hidden && CM.st) closeCam(); });
/* tombol "kembali" Android: tutup kamera / modal dulu */
window.addEventListener('popstate', function(){
  if (CM.st || CM.lib) { closeCam(); history.pushState(null, ''); }
  else if ($('modalRoot').innerHTML) { closeModal(); history.pushState(null, ''); }
  else if (S.tab === 'sw' && S.sx.rak) { S.sx.rak = ''; swRender(); history.pushState(null, ''); }
  else if (S.tab === 'inb' && (S.ib.po || S.gr.cur)) { S.ib.po = ''; S.gr.cur = ''; ibRender(); history.pushState(null, ''); }
  else if (S.token && S.tab !== 'home') { go('home'); history.pushState(null, ''); }
});
history.pushState(null, '');

/* =====================================================================
   SINKRON: cek ringan tiap 10 detik (app_sync)
   • nomor versi per data berubah → hanya data itu yang dimuat ulang
   • detak Apps Script → tahu kalau jembatan ke Google Sheet macet
   • input saya selesai / gagal masuk Sheet → notifikasi
   ===================================================================== */
var SY = { ver: null, d: null, seen: ls('wk_seen') || 0, gagal: 0, at: 0, busy: false };
function idle(){ return !$('modalRoot').innerHTML && !CM.st && !CM.lib && !(document.activeElement && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)); }
function syncCek(force){
  if (SY.busy || !S.token || (document.hidden && !force)) return; SY.busy = true;
  rpc('app_sync', { p_token: S.token }).then(function(d){
    SY.busy = false; SY.d = d; SY.at = Date.now(); SY.gagal = 0;
    var old = SY.ver || {}, v = d.ver || {}, first = !SY.ver, ch = function(k){ return !first && old[k] !== v[k]; };
    SY.ver = v;
    // notifikasi hasil input saya
    var akhir = (d.saya && d.saya.akhir) || [], baru = akhir.filter(function(a){ return a.id > SY.seen; });
    if (SY.seen && baru.length) {
      var g = baru.filter(function(a){ return a.status === 'GAGAL'; }), ok = baru.length - g.length;
      if (g.length) toast('✗ ' + g.length + ' input gagal masuk Sheet: ' + kindLbl(g[0].kind) + ' ' + String(g[0].ref).replace('|', ' · ') + ' — ' + (g[0].msg || ''), 7000);
      else if (ok) toast('✔ ' + (ok === 1 ? kindLbl(baru[0].kind) + ' ' + String(baru[0].ref).replace('|', ' · ') : ok + ' input') + ' sudah masuk Google Sheet', 3500);
    }
    if (akhir.length) SY.seen = Math.max(SY.seen, akhir[0].id); else if (!SY.seen) SY.seen = 1;
    ls('wk_seen', SY.seen);
    // muat ulang hanya data yang berubah
    if (ch('sw')) rakLoad(true);
    if (ch('chat') || (first && v.chat)) chatCekBaru();
    var gs = d.gagal_semua || 0, gsBerubah = SY.gs !== undefined && SY.gs !== gs; SY.gs = gs;
    if (idle()) {
      if (S.tab === 'inb' && (ch('inb') || ch('grn') || force)) inbRefresh();
      else if (S.tab === 'count' && (ch('cnt') || force)) cLoad(true);
      else if (S.tab === 'sw' && !S.sx.rak && (ch('sw') || force)) pgSw();
      else if (S.tab === 'home' && (gsBerubah || ch('inb') || ch('grn') || ch('sw') || ch('cnt') || ch('act'))) pgHome();
      else if (S.tab === 'akun' && ch('act')) pgAkun();
    }
    syncPill();
  }).catch(function(e){ SY.busy = false; SY.gagal++; if (e.code === 'SESI_HABIS') { toast('Sesi habis, login ulang.'); logout(true); } syncPill(); });
}
function syncInfo(){
  var d = SY.d || {}, b = d.beat || {}, tk = b.tick, sy = b.sync, me = d.saya || {};
  var tickD = tk ? tk.detik : null, lokal = S.queue.length, antreSaya = (me.baru || 0) + (me.cnt || 0);
  var st = 'ok', txt = 'Tersinkron';
  if (!SY.d && !SY.gagal) { st = ''; txt = 'Cek…'; }
  else if (!navigator.onLine || SY.gagal >= 2) { st = 'bad'; txt = 'Offline' + (lokal ? ' · ' + lokal + ' di HP' : ''); }
  else if (tickD == null || tickD > 240) { st = 'bad'; txt = 'Sheet terlambat'; }
  else if (lokal || antreSaya) { st = 'run'; txt = (lokal + antreSaya) + ' ke Sheet'; }
  else if ((d.antre_tertua || 0) > 300) { st = 'bad'; txt = 'Antrean macet'; }
  else if (d.gagal_semua) { st = 'bad'; txt = d.gagal_semua + ' gagal'; }
  return { st: st, txt: txt, tickD: tickD, syncD: sy ? sy.detik : null, tk: tk, lokal: lokal, me: me, d: d };
}
function syncPill(){ var b = $('bSync'); if (!b) return; var x = syncInfo(); b.className = 'syncp ' + x.st; $('syncT').textContent = x.txt; }
function agoTxt(s){ if (s == null) return 'belum pernah'; if (s < 60) return s + ' dtk lalu'; if (s < 3600) return Math.round(s / 60) + ' mnt lalu'; return Math.round(s / 3600) + ' jam lalu'; }
$('bSync').onclick = function(){
  var x = syncInfo(), d = x.d, inf = (x.tk && x.tk.info) || {};
  modal('<h3>Status sinkron</h3><p class="desc">Aplikasi ↔ Supabase ↔ Google Sheet (web lama)</p>' +
    (x.tickD == null || x.tickD > 240 ? '<div class="note warn" style="margin-bottom:10px">Apps Script belum mengirim detak (' + agoTxt(x.tickD) + '). Input tetap aman tersimpan, tapi belum masuk Google Sheet. Kabari supervisor.</div>' : '') +
    '<div class="card" style="padding:4px 14px">' +
      '<div class="srow"><span>Koneksi aplikasi</span><b>' + (navigator.onLine && SY.gagal < 2 ? '🟢 Online · cek ' + agoTxt(Math.round((Date.now() - SY.at) / 1000)) : '🔴 Offline') + '</b></div>' +
      '<div class="srow"><span>Jembatan ke Sheet (tiap 1 mnt)</span><b>' + agoTxt(x.tickD) + (inf.detik != null ? ' · ' + inf.detik + ' dtk' : '') + '</b></div>' +
      '<div class="srow"><span>Sinkron penuh (tiap 5 mnt)</span><b>' + agoTxt(x.syncD) + '</b></div>' +
      '<div class="srow"><span>Input saya di HP (offline)</span><b>' + x.lokal + '</b></div>' +
      '<div class="srow"><span>Input saya menunggu masuk Sheet</span><b>' + ((x.me.baru || 0) + (x.me.cnt || 0)) + '</b></div>' +
      '<div class="srow"><span>Antrean semua user</span><b>' + fmt(d.antre || 0) + (d.antre_tertua ? ' · tertua ' + agoTxt(d.antre_tertua) : '') + '</b></div>' +
      (x.me.cnt_err ? '<div class="srow"><span>Counting saya gagal sinkron</span><b style="color:var(--bad)">' + x.me.cnt_err + '</b></div>' : '') +
    '</div>' +
    ((inf.err || []).length ? '<div class="note warn" style="margin-top:10px"><b>Pesan terakhir Apps Script</b>' + inf.err.map(function(e){ return '<div class="small" style="margin-top:4px">' + esc(e) + '</div>'; }).join('') + '</div>' : '') +
    (d.gagal_semua ? '<button class="btn danger" style="width:100%;justify-content:center;margin-top:10px" onclick="gagalOpen()">⚠ ' + d.gagal_semua + ' input tim gagal — lihat & tindak lanjuti</button>' : '') +
    '<div class="acts"><button class="btn" onclick="closeModal()">Tutup</button>' + (x.lokal ? '<button class="btn" onclick="closeModal();flush()">Kirim ' + x.lokal + ' input HP</button>' : '') + '<button class="btn pri" onclick="closeModal();syncCek(true);go(S.tab,true)">↻ Segarkan</button></div>');
};
/* ---------- supervisor: input gagal masuk Sheet ---------- */
function gagalOpen(){
  modal('<h3>Input gagal masuk Google Sheet</h3><p class="desc">Semua user, 14 hari terakhir. Perbaiki datanya dulu di web kalau perlu, lalu kirim ulang.</p><div id="gfB">' + loading() + '</div><div class="acts"><button class="btn" onclick="closeModal()">Tutup</button></div>');
  call('app_gagal').then(function(r){
    var A = r.aksi || [], C = r.cnt || [];
    var row = function(t, sub, msg, btns){ return '<div class="card" style="padding:12px;margin-bottom:8px"><div style="font-weight:800;word-break:break-all">' + t + '</div><div class="small muted" style="margin-top:2px">' + sub + '</div><div class="small" style="margin-top:6px;color:var(--bad)">' + esc(msg || '-') + '</div><div style="display:flex;gap:8px;margin-top:10px">' + btns + '</div></div>'; };
    $('gfB').innerHTML = (!A.length && !C.length ? '<div class="card empty">Tidak ada input yang gagal. 👍</div>' : '') +
      (A.length ? '<div class="sec" style="margin-top:0">Receiving · Putaway · GRN · Sweeping (' + A.length + ')</div>' + A.map(function(a){
        return row(esc(kindLbl(a.kind)) + ' · ' + esc(String(a.ref).replace('|', ' · ')), esc(a.oleh || '-') + ' · input ' + esc(a.jam) + ' · gagal ' + esc(a.gagal_jam || '-'), a.msg,
          '<button class="btn sm pri" onclick="gagalAksi(this,\'action_retry\',' + a.id + ')">↻ Kirim ulang</button><button class="btn sm" onclick="gagalAksi(this,\'action_ignore\',' + a.id + ')">Abaikan</button>'); }).join('') : '') +
      (C.length ? '<div class="sec">Counting (' + C.length + ')</div><div class="small muted" style="margin:-4px 0 8px">Counting dicoba ulang otomatis tiap menit. Abaikan hanya kalau sudah dibereskan manual di web.</div>' + C.map(function(c){
        return row(esc(c.rak) + ' · ' + esc(c.sku), esc(c.pic || '-') + ' · DCC ' + esc(c.tgl) + ' · ' + esc(c.jam), c.msg,
          '<button class="btn sm" onclick="gagalAksi(this,\'cnt_ignore\',\'' + jsq(c.id) + '\')">Abaikan</button>'); }).join('') : '');
  }).catch(function(e){ $('gfB').innerHTML = '<div class="note warn">' + esc(e.message) + '</div>'; });
}
function gagalAksi(b, fn, id){
  if (fn !== 'action_retry' && !confirm('Abaikan input ini? Data tidak akan dikirim ke Google Sheet.')) return;
  busy(b, true); call(fn, { p_id: id }).then(function(r){ toast(r.msg, 3500); var c = b.closest('.card'); if (c) c.remove(); syncCek(true); })
    .catch(function(e){ busy(b, false); toast(e.message, 5000); });
}
function inbRefresh(){
  Promise.all([call('inb_data').then(function(d){ S.inb = d; ls('wk_inb', d); }), call('grn_data').then(function(d){ S.grn = d; ls('wk_grn', d); }).catch(function(){})])
    .then(function(){ S.inbAt = new Date(); if (S.tab === 'inb' && idle()) ibRender(); }).catch(function(){});
}
setInterval(function(){ syncCek(false); }, 10000);
/* ---------- pembaruan otomatis: cek version.json (tanpa cache) tiap buka & tiap 2 menit ---------- */
function cekVersi(){
  fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(function(r){ return r.ok ? r.json() : null; }).then(function(j){
    if (!j || !j.v || j.v === APP_VER) { verBar(null); return; }
    verBar(j.v);   // 30/12: selalu tampil peringatan versi lama sampai aplikasi diperbarui
    var u0 = String(ls('wk_upd') || '').split('|'); if (u0[0] === j.v && Date.now() - (Number(u0[1]) || 0) < 15 * 60000) return;   // coba lagi tiap 15 menit kalau masih versi lama
    if (S.queue.length || ($('modalRoot').innerHTML) || CM.st || CM.lib || (S.swb && swBufN && swBufN())) return;  // jangan ganggu saat kerja
    ls('wk_upd', j.v + '|' + Date.now()); toast('Memperbarui aplikasi ke versi ' + j.v + '…', 2500);
    var go2 = function(){ location.replace('./?v=' + encodeURIComponent(j.v)); };
    (window.caches ? caches.keys().then(function(k){ return Promise.all(k.map(function(x){ return caches.delete(x); })); }) : Promise.resolve())
      .then(function(){ return navigator.serviceWorker && navigator.serviceWorker.getRegistration ? navigator.serviceWorker.getRegistration().then(function(g){ if (g) return g.update(); }) : null; })
      .catch(function(){}).then(function(){ setTimeout(go2, 800); });
  }).catch(function(){});
}
function verBar(v){
  var b = $('verBar');
  if (!v) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'verBar';
    b.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:9998;background:#dc2626;color:#fff;padding:10px 14px;font-size:13px;font-weight:600;display:flex;gap:10px;align-items:center;box-shadow:0 -4px 16px rgba(0,0,0,.2)';
    document.body.appendChild(b); }
  b.innerHTML = '<span style="flex:1">Aplikasi versi lama (v' + esc(APP_VER) + '). Versi terbaru v' + esc(v) + ' — perbarui supaya tidak error.</span><button type="button" id="verGo" style="background:#fff;color:#dc2626;border:0;border-radius:8px;padding:8px 12px;font-weight:800">Perbarui</button>';
  $('verGo').onclick = verPaksa;
}
function verPaksa(){
  var nSw = 0; try { nSw = S.swb && swBufN ? swBufN() : 0; } catch (e) {}
  if (S.queue.length || nSw) { toast('Kirim dulu input yang belum terkirim, baru perbarui.', 5000); if (S.queue.length && navigator.onLine) flush(); return; }
  toast('Memperbarui aplikasi…', 2500);
  (window.caches ? caches.keys().then(function(k){ return Promise.all(k.map(function(x){ return caches.delete(x); })); }) : Promise.resolve())
    .then(function(){ return navigator.serviceWorker && navigator.serviceWorker.getRegistrations ? navigator.serviceWorker.getRegistrations().then(function(g){ return Promise.all(g.map(function(r){ return r.unregister(); })); }) : null; })
    .catch(function(){}).then(function(){ setTimeout(function(){ location.replace('./?v=' + Date.now()); }, 600); });
}
cekVersi(); setInterval(function(){ if (!document.hidden) cekVersi(); }, 120000);
document.addEventListener('visibilitychange', function(){ if (!document.hidden) cekVersi(); });
document.addEventListener('visibilitychange', function(){ if (!document.hidden && S.token) { syncCek(true); flush(); } });
window.addEventListener('online', function(){ syncCek(true); });

/* =====================================================================
   LABEL LOKASI – tempel & validasi label rak (mapping lokasi)
   ===================================================================== */
var LK = { d: null, lor: '', f: 'belum', q: '', idx: null, klien: ls('wk_lok_klien') || '' };
function lkIndex(d){
  var R = {}, S2 = {}, G = {}, byR = {}, byS = {}, lor = {};
  d.rak.forEach(function(r){ R[r[0]] = { kode: r[0], lor: r[1], rak: r[2], tier: r[3], slot: r[4], tempel: !!r[5], cek: r[6], w: r[7], oleh: r[8], lama: !!r[9] }; lor[r[1]] = 1; });
  d.sku.forEach(function(s){ var o = { sku: s[0], gtin: s[1], nama: s[2], brand: s[3], stok: s[4], img: s[5], lok: s[6] }; S2[up(s[0])] = o; if (s[1]) (G[up(s[1])] = G[up(s[1])] || []).push(o); });
  var asal = {};
  d.map.forEach(function(m){ (byR[m[1]] = byR[m[1]] || []).push(m[0]); (byS[up(m[0])] = byS[up(m[0])] || []).push(m[1]); if (m[2] && m[2] !== m[1]) asal[up(m[0])] = m[2]; });
  LK.idx = { R: R, S: S2, G: G, byR: byR, byS: byS, asal: asal, lor: Object.keys(lor).sort() };
  if (!LK.lor) LK.lor = '';
}
function pgLok(fresh){
  setTitle('Label Lokasi', 'Tempel & cek label rak · v' + APP_VER);
  if (!LK.d) { var c = ls('wk_lok'); if (c && (!LK.klien || c.klien === LK.klien)) { LK.d = c; lkIndex(c); } }
  if (LK.d) lkRender(); else $('page').innerHTML = loading('Memuat mapping lokasi…');
  call('loc_app_data', { p_klien: LK.klien || null }).then(function(d){ LK.d = d; LK.klien = d.klien; ls('wk_lok_klien', d.klien); lkIndex(d); try { ls('wk_lok', d); } catch (e) {} if (S.tab === 'lok') lkRender(); })
    .catch(function(e){ if (!LK.d) $('page').innerHTML = '<div class="note warn">' + esc(e.message) + '</div>'; else toast(e.message); });
}
function lkStat(lor){
  var I = LK.idx, t = { n: 0, tp: 0, ok: 0, beda: 0, lain: 0 };
  Object.keys(I.R).forEach(function(k){ var r = I.R[k]; if (lor && r.lor !== lor) return; t.n++; if (r.tempel) t.tp++; if (r.cek === 'SESUAI') t.ok++; else if (r.cek === 'BEDA') t.beda++; else if (r.cek) t.lain++; });
  return t;
}
function lkRender(){
  if (S.tab !== 'lok') return;
  var I = LK.idx, all = lkStat(''), pc = function(a, b){ return b ? Math.round(a / b * 100) : 0; }, cariH = lkCariHtml();
  // terlewat = slot berisi SKU yang belum dicek, padahal slot lain di rak yang sama sudah dicek
  var G = {}, nBlm = 0, nLw = 0, LT = {}, PL = {}, TG = {}, tk = function(w){ if (w === 'baru') return 99999999; var x = String(w || '').match(/(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})/); return x ? (+x[2]) * 1e6 + (+x[1]) * 1e4 + (+x[3]) * 100 + (+x[4]) : 0; };
  Object.keys(I.R).forEach(function(k){ var r = I.R[k], g = r.lor + '-' + r.rak; if (!r.cek) return; if (!G[g] || k > G[g]) G[g] = k; var p = r.oleh || '-', t = tk(r.w), L = LT[g] = LT[g] || {}; if (!L[p] || t > L[p]) L[p] = t; if (!PL[p] || t > PL[p].t) PL[p] = { g: g, t: t }; });
  Object.keys(LT).forEach(function(g){ Object.keys(LT[g]).forEach(function(p){ if (PL[p] && PL[p].g !== g && PL[p].t > LT[g][p]) TG[g] = 1; }); });
  Object.keys(I.R).forEach(function(k){ var r = I.R[k]; r.isi = (I.byR[k] || []).length > 0; r.blm = r.isi && !r.cek; r.lewat = r.blm && !!G[r.lor + '-' + r.rak] && (TG[r.lor + '-' + r.rak] || k < G[r.lor + '-' + r.rak]); if (!LK.lor || r.lor === LK.lor) { if (r.blm) nBlm++; if (r.lewat) nLw++; } });
  var list = Object.keys(I.R).map(function(k){ return I.R[k]; }).filter(function(r){
    if (LK.lor && r.lor !== LK.lor) return false;
    if (LK.f === 'blmcek' && !r.blm) return false;
    if (LK.f === 'lewat' && !r.lewat) return false;
    if (LK.f === 'belum' && r.tempel) return false;
    if (LK.f === 'sudah' && !r.tempel) return false;
    if (LK.f === 'beda' && r.cek !== 'BEDA' && r.cek !== 'TIDAK_DIKENAL') return false;
    if (LK.q && r.kode.indexOf(up(LK.q)) < 0 && !(LK.qRak && LK.qRak[r.kode])) return false;
    return true; });
  var tot = list.length; list = list.slice(0, 300);
  var KL = LK.d.klienList || [LK.d.klien];
  $('page').innerHTML = lkModeHtml() +
    (KL.length > 1 ? '<div class="chips" style="margin-bottom:10px">' + KL.map(function(k){ return '<button class="chip' + (k === LK.d.klien ? ' on' : '') + '" onclick="lkKlien(\'' + esc(k) + '\')">' + esc(k.replace(/ (VERTICAL )?JAKARTA$/, '')) + '</button>'; }).join('') + '</div>' : '') +
    '<div class="card"><div style="display:flex;justify-content:space-between;align-items:baseline"><b>Progres tempel label</b><b style="font-size:20px">' + pc(all.tp, all.n) + '%</b></div>' +
      '<div class="bar"><div style="width:' + pc(all.tp, all.n) + '%"></div></div>' +
      '<div class="small muted" style="margin-top:8px">' + fmt(all.tp) + ' dari ' + fmt(all.n) + ' lokasi · ✓ ' + fmt(all.ok) + ' sesuai · <span style="color:var(--bad,#dc2626)">✕ ' + fmt(all.beda) + ' beda</span>' + (all.lain ? ' · ' + fmt(all.lain) + ' kosong/tak dikenal' : '') + '</div>' +
      '<button class="btn pri" style="width:100%;justify-content:center;height:52px;margin-top:12px;font-size:15.5px" onclick="lkScanRak()">' + (lkPda() ? '📟 <span>PDA siap – tekan tombol scan ke label lokasi</span>' : svg('scan') + '<span>Scan QR label lokasi</span>') + '</button>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px"><button class="btn" style="min-width:0;justify-content:center;height:46px;padding:0 8px" onclick="lkScanCari()">' + svg('scan') + '<span>Scan barcode</span></button>' +
      '<button class="btn" style="min-width:0;justify-content:center;height:46px;padding:0 8px" onclick="lkFotoKam()">📸 <span>Cari pakai foto</span></button><input type="file" id="lkFotoIn" accept="image/*" style="display:none" onchange="lkFoto(this)"></div></div>' +
    '<div id="lkFotoBox">' + (LK.fotoH || '') + '</div>' +
    cariH +
    '<div class="sec">Per lorong</div><div class="card" style="padding:8px 12px">' + I.lor.map(function(l){ var s = lkStat(l);
      return '<div onclick="LK.lor=LK.lor===\'' + l + '\'?\'\':\'' + l + '\';lkRender()" style="padding:8px 0;border-bottom:1px solid var(--line);cursor:pointer' + (LK.lor === l ? ';color:var(--pri)' : '') + '"><div style="display:flex;justify-content:space-between;font-size:13.5px"><b>Lorong ' + esc(l) + (LK.lor === l ? ' ✓' : '') + '</b><span>' + fmt(s.tp) + '/' + fmt(s.n) + ' · ' + pc(s.tp, s.n) + '%' + (s.beda ? ' · <span style="color:#dc2626">' + s.beda + ' beda</span>' : '') + '</span></div><div class="bar" style="margin-top:6px"><div style="width:' + pc(s.tp, s.n) + '%"></div></div></div>'; }).join('') + '</div>' +
    '<div class="sec">Daftar lokasi' + (LK.lor ? ' · lorong ' + esc(LK.lor) : '') + '</div>' +
    '<div class="chips" style="margin-bottom:8px">' + [['lewat', '⚠ Terlewat (' + nLw + ')'], ['blmcek', 'Belum divalidasi (' + nBlm + ')'], ['belum', 'Belum ditempel'], ['beda', 'Beda / tak dikenal'], ['sudah', 'Sudah'], ['semua', 'Semua']].map(function(c){ return '<button class="chip' + (LK.f === c[0] ? ' on' : '') + '" onclick="LK.f=\'' + c[0] + '\';lkRender()">' + c[1] + '</button>'; }).join('') + '</div>' +
    (LK.f === 'lewat' ? '<div class="note warn small" style="margin-bottom:8px">Slot yang <b>terlewat</b>: rak-nya sudah mulai divalidasi, tapi slot ini belum di-scan. Buka satu per satu lalu cek.</div>' : '') +
    '<div class="search" style="margin-bottom:10px">' + svg('search') + '<input id="lkQ" placeholder="Cari rak / SKU / GTIN / nama barang" value="' + esc(LK.q) + '" autocomplete="off"></div>' +
    '<div class="small muted" style="margin-bottom:6px">' + fmt(tot) + ' lokasi' + (tot > 300 ? ' (tampil 300 pertama)' : '') + '</div>' +
    (list.length ? list.map(function(r){ var sk = I.byR[r.kode] || [], o = sk.length ? I.S[up(sk[0])] : null;
      var st = r.cek === 'SESUAI' ? 's-Match' : r.cek === 'BEDA' || r.cek === 'TIDAK_DIKENAL' ? 's-Short' : r.tempel ? 's-Over' : '';
      return '<div class="it ' + st + '" onclick="lkBuka(\'' + r.kode + '\')">' + thumb(o && o.img) + '<div class="info"><div class="rk">' + esc(r.kode) + '</div><div class="sk">' + (o ? esc(o.sku) + (sk.length > 1 ? ' +' + (sk.length - 1) : '') : '<span class="muted">kosong di mapping</span>') + '</div>' +
        '<div class="jd">' + (r.cek ? esc(r.cek) + ' · ' + esc(r.w) + ' · ' + esc(r.oleh) : r.tempel ? 'ditempel' : 'belum ditempel') + '</div></div></div>'; }).join('') : '<div class="card empty">Tidak ada lokasi.</div>') +
    (LK.d.hari && LK.d.hari.length ? '<div class="sec">Cek hari ini (' + LK.d.hari.length + ')</div><div class="card" style="padding:8px 12px">' + LK.d.hari.slice(0, 30).map(function(h){ return '<div class="small" style="padding:5px 0;border-bottom:1px solid var(--line)">' + esc(h[0]) + ' · <b>' + esc(h[1]) + '</b> · ' + esc(h[2]) + (h[3] ? ' · ' + esc(h[3]) : '') + ' · ' + esc(h[4]) + '</div>'; }).join('') + '</div>' : '');
  $('lkQ').oninput = function(){ LK.q = this.value; clearTimeout(LK.t); LK.t = setTimeout(function(){ lkRender(); var q = $('lkQ'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }, 400); };
}
/* cari barang → lokasi mapping-nya (SKU / GTIN / nama) */
function lkCariBrg(q){
  var I = LK.idx, c = up(q).trim(); if (c.length < 3) return [];
  var ex = lkSkuBy(c); if (ex) return [ex].concat((I.G[c] || []).filter(function(o){ return o !== ex; }));
  var w = c.split(/\s+/).filter(Boolean), out = [];
  Object.keys(I.S).forEach(function(k){ var o = I.S[k], t = up(o.sku + ' ' + (o.gtin || '') + ' ' + (o.nama || '') + ' ' + (o.brand || ''));
    if (w.every(function(x){ return t.indexOf(x) >= 0; })) out.push(o); });
  return out.sort(function(a, b){ return (I.byS[up(b.sku)] ? 1 : 0) - (I.byS[up(a.sku)] ? 1 : 0); }).slice(0, 30);
}
function lkCariHtml(){
  var I = LK.idx; LK.qRak = null; if (!LK.q || up(LK.q).trim().length < 3 || I.R[up(LK.q).trim()]) return '';
  var L = lkCariBrg(LK.q); if (!L.length) return '<div class="sec">Barang</div><div class="card empty small">Tidak ada SKU "' + esc(LK.q) + '" di master ' + esc(LK.d.klien) + '. Coba klien lain di atas.</div>';
  LK.qRak = {}; L.forEach(function(o){ (I.byS[up(o.sku)] || []).forEach(function(k){ LK.qRak[k] = 1; }); });
  return '<div class="sec" id="lkCari">Barang cocok (' + L.length + ')</div>' + L.map(function(o){ var rk = I.byS[up(o.sku)] || [];
    return '<div class="it">' + thumb(o.img) + '<div class="info"><div class="sk">' + esc(o.sku) + '</div><div class="jd">' + esc(o.nama || '') + (o.gtin ? ' · ' + esc(o.gtin) : '') + '</div>' +
      '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">' + (rk.length ? rk.map(function(k){ return '<button class="chip on" onclick="event.stopPropagation();lkBuka(\'' + esc(k) + '\')">📍 ' + esc(k) + '</button>'; }).join('') : '<span class="tag" style="background:#fef3c7;color:#92400e">belum ada lokasi di mapping</span>') + '</div></div></div>'; }).join('');
}
function lkScanCari(){ openCam(function(c){ setTimeout(function(){ var k = up(c).trim(); if (LK.idx.R[k]) { lkBuka(k); return; } LK.q = c; LK.f = 'semua'; lkRender(); var e = $('lkCari'); if (e) e.scrollIntoView({ block: 'start' }); }, 50); }); }
/* cari SKU dari foto barang (AI di server – Edge Function lok-foto) */
/** Kamera langsung di aplikasi untuk "Cari pakai foto" (WebView tidak selalu bisa membuka kamera dari input file). */
function lkFotoKam(){
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { $('lkFotoIn').click(); return; }
  modal('<h3 style="margin:0 0 8px">📸 Foto barang</h3><div style="position:relative;background:#000;border-radius:12px;overflow:hidden"><video id="fkV" autoplay playsinline muted style="width:100%;display:block;max-height:60vh;object-fit:cover"></video></div>' +
    '<div class="small muted" style="margin-top:6px">Arahkan ke tulisan merek & varian di kemasan, lalu tekan Ambil foto.</div>' +
    '<div class="acts" style="display:flex;gap:8px;margin-top:10px"><button class="btn" id="fkBatal">Batal</button><button class="btn" id="fkGal">🖼 Galeri</button><button class="btn pri" id="fkAmbil" style="flex:1;justify-content:center">📸 Ambil foto</button></div>');
  var st = null, stop = function(){ if (st) st.getTracks().forEach(function(t){ t.stop(); }); st = null; };
  $('fkBatal').onclick = function(){ stop(); closeModal(); };
  $('fkGal').onclick = function(){ stop(); closeModal(); $('lkFotoIn').click(); };
  navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1600 }, height: { ideal: 1200 } }, audio: false }).then(function(s){
    st = s; var v = $('fkV'); if (!v) { stop(); return; } v.srcObject = s;
    $('fkAmbil').onclick = function(){
      if (!v.videoWidth) return toast('Kamera belum siap');
      var k = Math.min(1, 1024 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); stop(); closeModal(); snd('half'); lkFotoKirim(c.toDataURL('image/jpeg', 0.85));
    };
  }).catch(function(){ stop(); closeModal(); toast('Kamera tidak bisa dibuka – pilih dari galeri', 3500); $('lkFotoIn').click(); });
}
function lkFoto(inp){
  var f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
  var box = $('lkFotoBox'), url = URL.createObjectURL(f), im = new Image();
  box.innerHTML = '<div class="card">' + loading('AI membaca foto & mencari SKU di ' + esc(LK.d.klien) + '… (±10–20 detik)') + '</div>'; box.scrollIntoView({ block: 'start' });
  im.onload = function(){
    var k = Math.min(1, 1024 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    lkFotoKirim(c.toDataURL('image/jpeg', 0.8));
  };
  im.onerror = function(){ box.innerHTML = '<div class="note warn">Foto tidak bisa dibaca.</div>'; };
  im.src = url;
}
function lkFotoKirim(foto){
  var box = $('lkFotoBox');
  box.innerHTML = '<div class="card">' + loading('AI membaca foto & mencari SKU di ' + esc(LK.d.klien) + '… (±10–30 detik, kalau perlu dicari di Google)') + '</div>'; box.scrollIntoView({ block: 'start' });
    var h = { 'Content-Type': 'application/json', apikey: SUPA_ANON }; if (/^eyJ/.test(SUPA_ANON)) h.Authorization = 'Bearer ' + SUPA_ANON;
    fetch(SUPA_URL + '/functions/v1/lok-foto', { method: 'POST', headers: h, body: JSON.stringify({ token: S.token, klien: LK.d.klien, foto: foto }) })
      .then(function(r){ return r.json(); }).then(function(r){
        if (r.error) throw new Error(r.error);
        var I = LK.idx, o = r.sku ? (I.S[up(r.sku)] || { sku: r.sku }) : null, b = r.baca || {};
        var rakH = function(raks){ return raks && raks.length ? raks.map(function(k){ return '<button class="chip on" onclick="lkBuka(\'' + esc(k) + '\')">📍 ' + esc(k) + '</button>'; }).join(' ') : '<span class="tag" style="background:#fef3c7;color:#92400e">belum ada lokasi di mapping</span>'; };
        var x = '<div class="card" style="border:2px solid ' + (o && r.yakin >= 70 ? '#22c55e' : '#f59e0b') + '"><div style="display:flex;gap:10px;align-items:center"><img src="' + foto + '" style="width:72px;height:72px;object-fit:cover;border-radius:10px">' + (o ? thumb(o.img) : '') + '</div>' +
          (o ? '<div class="small muted" style="margin-top:8px">SKU paling cocok · keyakinan AI ' + r.yakin + '%</div><div style="font-weight:800;font-size:16px">' + esc(o.sku) + '</div><div class="small">' + esc(o.nama || '') + (o.gtin ? ' · ' + esc(o.gtin) : '') + '</div>' +
            (o.gtin ? '<div class="small" style="margin-top:6px;color:#b45309">⚠ SKU ini sudah punya GTIN ' + esc(o.gtin) + '. Kalau benar barang ini tapi barcode di kemasan beda, GTIN-nya perlu diperbarui.</div>' : '') +
            '<div class="small" style="margin:8px 0 4px"><b>Seharusnya di:</b></div><div style="display:flex;gap:6px;flex-wrap:wrap">' + rakH(r.rak) + '</div>' + (r.yakin < 70 ? '<div class="small" style="margin-top:6px;color:#b45309">⚠ Keyakinan rendah – cocokkan dengan mata.</div>' : '')
            : '<div style="font-weight:800;margin-top:8px">SKU belum ketemu</div>') +
          '<div class="small muted" style="margin-top:8px">Terbaca: ' + esc([b.merek, b.nama, b.varian, b.ukuran].filter(Boolean).join(' · ') || '-') + (b.barcode ? ' · barcode ' + esc(b.barcode) : '') + (r.alasan ? ' — ' + esc(r.alasan) : '') + '</div></div>';
        if (r.lens || (r.web && r.web.length)) { var ln = r.lens || {}, q = [ln.merek, ln.nama, ln.varian, ln.ukuran].filter(Boolean).join(' ');
          x += '<div class="card" style="margin-top:8px"><div class="small" style="font-weight:800">🔎 Hasil cari di Google (seperti Google Lens)</div>' + (q ? '<div style="margin-top:4px">' + esc(q) + '</div>' : '') +
            (r.web || []).map(function(w){ return '<a class="small" style="display:block;margin-top:4px;color:var(--pri)" href="' + esc(w.url) + '" target="_blank" rel="noopener">↗ ' + esc(w.judul || w.url) + '</a>'; }).join('') +
            (q ? '<a class="btn sm" style="margin-top:8px" href="https://www.google.com/search?tbm=shop&q=' + encodeURIComponent(q) + '" target="_blank" rel="noopener">Buka di Google Shopping</a>' : '') + '</div>'; }
        var gtOf = function(k){ return (I.S[up(k.sku)] || {}).gtin || k.gtin || ''; };
        var lain = (r.kandidat || []).filter(function(k){ return k.sku !== r.sku; }).sort(function(a, b){ return (gtOf(a) ? 1 : 0) - (gtOf(b) ? 1 : 0); });   // 30/12 pilihan B: belum ber-GTIN di atas
        if (lain.length) x += '<div class="sec">Kandidat lain</div><div class="small muted" style="margin:-4px 2px 6px">Yang belum punya GTIN di atas. Yang sudah ber-GTIN: cocokkan barcode di kemasan.</div>' + lain.map(function(k){ var s0 = I.S[up(k.sku)] || k, g = gtOf(k); return '<div class="it">' + thumb(s0.img) + '<div class="info"><div class="sk">' + esc(k.sku) + '</div><div class="jd">' + esc(k.nama || '') + '</div><div style="margin-top:4px">' + (g ? '<span class="tag t-warn">sudah punya GTIN · ' + esc(g) + '</span>' : '<span class="tag t-ok">belum ada GTIN</span>') + '</div><div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">' + rakH(k.rak) + '</div></div></div>'; }).join('');
        if (!o && !lain.length) x += '<div class="note warn small">Coba klien lain di chip paling atas, atau foto ulang dengan tulisan kemasan yang jelas.</div>';
        LK.fotoH = x + '<button class="btn" style="width:100%;justify-content:center;margin:8px 0 4px" onclick="LK.fotoH=\'\';$(\'lkFotoBox\').innerHTML=\'\'">Tutup hasil foto</button>';
        box = $('lkFotoBox') || box; box.innerHTML = LK.fotoH;
      }).catch(function(e){ box.innerHTML = '<div class="note warn">' + esc(/fetch/i.test(e.message) ? 'Tidak ada koneksi / server AI belum siap.' : e.message) + '</div>'; });
}
function lkKlien(k){ if (k === LK.klien) return; LK.klien = k; LK.d = null; LK.idx = null; LK.lor = ''; ls('wk_lok_klien', k); pgLok(); }
function lkPda(){ return (ls('wk_scanmode') || 'hp') === 'pda'; }
function lkMode(m){ ls('wk_scanmode', m); toast(m === 'pda' ? '📟 Mode PDA: pakai tombol scan bawaan PDA' : '📱 Mode HP: scan pakai kamera'); lkRender(); }
function lkModeHtml(){ var p = lkPda(); return '<div class="chips" style="margin-bottom:10px"><button class="chip' + (!p ? ' on' : '') + '" onclick="lkMode(\'hp\')">📱 HP (kamera)</button><button class="chip' + (p ? ' on' : '') + '" onclick="lkMode(\'pda\')">📟 PDA (scanner)</button></div>'; }
function lkScanRak(){ if (lkPda()) { toast('📟 Tekan tombol scan PDA ke label lokasi', 2500); return; } openCam(function(c){ lkBuka(c); }); }
function lkSkuBy(code, prefer){
  var I = LK.idx, c = up(code); if (!c) return null;
  if (I.S[c]) return I.S[c];
  var h = I.G[c] || []; if (!h.length) return null;
  var p = h.filter(function(o){ return (prefer || []).map(up).indexOf(up(o.sku)) >= 0; })[0];
  return p || h[0];
}
function lkBuka(kode){
  var I = LK.idx, k = up(kode), r = I.R[k];
  if (!r) { snd('err'); toast('Kode lokasi tidak dikenal: ' + kode); return; }
  LK.k = k; LK.scan = '';
  var sk = I.byR[k] || [];
  modal('<div class="small" style="color:var(--pri);font-weight:800">LOKASI</div><h3 style="margin:2px 0 4px">' + esc(k) + '</h3>' +
    '<div class="small muted">' + (r.tempel ? '✓ Label sudah ditempel' : 'Label belum ditempel') + (r.cek ? ' · cek terakhir ' + esc(r.cek) + ' ' + esc(r.w) : '') + '</div>' +
    (r.lama ? '<div class="note warn" style="margin-top:8px"><b>🏷 Label lama</b> – mapping slot ini berubah setelah labelnya dicetak. Tekan <b>Minta cetak ulang</b>, nanti admin mencetaknya dari web (Mapping Lokasi ▸ Label) lalu tempel ulang.</div>' : '') +
    '<button class="btn" id="lkUlang" style="width:100%;justify-content:center;margin-top:8px' + (r.lama ? ';border-color:#f59e0b;color:#f59e0b;font-weight:800' : '') + '" onclick="lkUlang(this)">🖨 ' + (r.minta ? 'Sudah diminta cetak ulang ✓' : 'Minta cetak ulang label') + '</button>' +
    '<div class="sec" style="margin-top:12px">Seharusnya di rak ini</div>' +
    (sk.length ? sk.map(function(s){ var o = I.S[up(s)] || { sku: s };
      return '<div style="display:flex;gap:12px;align-items:center;margin-bottom:10px">' + (o.img ? '<img src="' + esc(o.img) + '" referrerpolicy="no-referrer" style="width:96px;height:96px;object-fit:cover;border-radius:12px;border:1px solid var(--line)" onclick="lkZoom(this.src)">' : thumb('')) +
        '<div style="flex:1;min-width:0"><b style="word-break:break-all">' + esc(o.sku) + '</b><div class="small muted">' + esc(o.nama || '') + '</div><div class="small">GTIN <b>' + esc(o.gtin || 'belum ada') + '</b> · stok ' + fmt(o.stok || 0) + '</div>' + (I.asal && I.asal[up(o.sku)] ? '<div class="small" style="color:#0ea5e9;font-weight:700">📦 Pindahan dari slot ' + esc(I.asal[up(o.sku)]) + ' – ambil barangnya di sana</div>' : '') + (o.lok ? '<div class="small" style="color:' + ((',' + String(o.lok).replace(/ \(\d+\)/g, '').replace(/ /g, '') + ',').indexOf(',' + k + ',') >= 0 ? '#16a34a' : '#b45309') + '">BigSeller: ' + esc(o.lok) + '</div>' : '') + '</div></div>'; }).join('')
      : '<div class="note">Rak ini kosong di mapping.</div>') +
    '<div id="lkOut"></div>' +
    '<button class="btn pri" style="width:100%;justify-content:center;height:50px;margin-top:6px" onclick="lkScanBrg()">' + (lkPda() ? '📟 <span>Scan barcode barang pakai tombol PDA</span>' : svg('scan') + '<span>Scan barcode barang</span>') + '</button>' +
    '<div style="display:flex;gap:8px;margin-top:8px"><input class="inp" id="lkBrg" placeholder="atau ketik GTIN" style="flex:1;min-width:0" onkeydown="if(event.key===\'Enter\')lkBrgGo(this.value)"><button class="btn" onclick="lkBrgGo($(\'lkBrg\').value)">Cek</button></div>' +
    '<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">' + (sk.length ? '<button class="btn" style="flex:1;background:#16a34a;border-color:#16a34a;color:#fff;font-weight:800" onclick="lkSimpan(\'SESUAI\',\'MANUAL\',\'' + esc(sk[0]) + '\',\'Dicek fisik – sesuai\')">✓ Sesuai</button>' : '') +
      '<button class="btn" style="flex:1" onclick="lkSimpan(\'KOSONG\',\'MANUAL\',\'\',\'Rak kosong\')">Rak kosong</button></div>' +
    '<div class="small muted" style="margin-top:6px">Barang di rak sama dengan gambar → <b>✓ Sesuai</b>. Barang beda → scan barcodenya, kembalikan ke rak mapping-nya.</div>' +
    '<div class="acts"><button class="btn" onclick="closeModal()">Tutup</button></div>');
}
function lkUlang(btn){
  var k = LK.k, r = LK.idx && LK.idx.R[k]; if (!k) return;
  btn.disabled = true;
  call('loc_app_cetak_ulang', { p_rak: k, p_alasan: r && r.lama ? 'label lama' : 'diminta dari APK' }).then(function(){
    if (r) r.minta = true; btn.innerHTML = '🖨 Sudah diminta cetak ulang ✓'; toast('✔ ' + k + ' masuk daftar cetak ulang di web');
  }).catch(function(e){ btn.disabled = false; toast(e.message || 'Gagal – cek sinyal', 5000); });
}
function lkZoom(src){ var w = document.createElement('div'); w.className = 'modal-bg'; w.style.zIndex = 200; w.innerHTML = '<img src="' + esc(src) + '" referrerpolicy="no-referrer" style="max-width:94vw;max-height:80vh;border-radius:14px;margin:auto">'; w.onclick = function(){ w.remove(); }; document.body.appendChild(w); }
function lkScanBrg(){ if (lkPda()) { toast('📟 Tekan tombol scan PDA ke barcode barang', 2500); return; } openCam(function(c){ setTimeout(function(){ lkBrgGo(c); }, 50); }); }
/** scan dari PDA di tab Label: kode lokasi → buka lokasi; selain itu (saat lokasi terbuka) → cek barang. */
function lkPdaHit(code){
  var c = up(String(code || '').trim()); if (!c || !LK.idx) return;
  if (LK.idx.R[c]) { if ($('lkOut')) closeModal(); snd('half'); lkBuka(c); return; }
  if (LK.k && $('lkOut')) { lkBrgGo(c); return; }
  snd('err'); toast('Scan LABEL LOKASI dulu (' + c + ' bukan kode lokasi)', 3000);
}
function lkBrgGo(code){
  var I = LK.idx, k = LK.k, c = String(code || '').trim(); if (!k || !c || !$('lkOut')) return;
  var sk = I.byR[k] || [], o = lkSkuBy(c, sk); LK.scan = c;
  if (o && sk.map(up).indexOf(up(o.sku)) >= 0) { lkSimpan('SESUAI', 'SCAN', o.sku, ''); return; }
  if (o) {
    snd('err'); var lain = I.byS[up(o.sku)] || [];
    $('lkOut').innerHTML = '<div class="note warn" style="margin:8px 0"><b>✕ Barang BEDA</b><div style="display:flex;gap:10px;align-items:center;margin-top:8px">' + thumb(o.img) + '<div style="min-width:0"><b style="word-break:break-all">' + esc(o.sku) + '</b><div class="small">' + esc(o.nama || '') + '</div><div class="small">Lokasi mapping-nya: <b>' + (lain.length ? lain.map(esc).join(', ') : 'belum ada') + '</b></div></div></div>' +
      '<div class="small" style="margin-top:8px"><b>Kembalikan barang ini ke lokasi mapping-nya</b>, lalu pastikan barang yang benar ada di rak ini.</div>' +
      '<button class="btn" style="width:100%;justify-content:center;margin-top:8px;background:#16a34a;border-color:#16a34a;color:#fff;font-weight:800" onclick="lkSimpan(\'SESUAI\',\'MANUAL\',\'' + esc(sk[0] || '') + '\',\'Barang beda (' + esc(o.sku) + ') sudah dikembalikan ke rak mapping-nya\')">✓ Sudah dibenarkan – Sesuai</button>' +
      '<button class="btn" style="width:100%;justify-content:center;margin-top:8px" onclick="lkSimpan(\'BEDA\',\'SCAN\',\'' + esc(o.sku) + '\',\'\')">Catat beda (belum dibenarkan)</button></div>';
    return;
  }
  snd('err');
  $('lkOut').innerHTML = '<div class="note warn" style="margin:8px 0"><b>GTIN ' + esc(c) + ' belum terdaftar.</b><div class="small" style="margin-top:4px">Bandingkan barang di rak dengan <b>gambar di atas</b> (merek, varian, warna, ukuran).</div>' +
    '<div style="display:flex;gap:8px;margin-top:10px">' + (sk.length ? '<button class="btn pri" style="flex:1" onclick="lkSimpan(\'SESUAI\',\'GAMBAR\',\'' + esc(sk[0]) + '\',\'GTIN ' + esc(c) + ' belum terdaftar – sama dengan gambar, perlu didaftarkan\')">✓ Sama dgn gambar</button>' : '') +
    '<button class="btn" style="flex:1" onclick="lkSimpan(\'TIDAK_DIKENAL\',\'GAMBAR\',\'\',\'GTIN ' + esc(c) + ' belum terdaftar – beda dengan gambar\')">✕ Beda</button></div></div>';
}
function lkSimpan(hasil, cara, skuScan, cat){
  var k = LK.k, I = LK.idx; if (!k) return;
  var sk = (I.byR[k] || []).join(', ');
  var b = document.querySelectorAll('.modal .btn'); Array.prototype.forEach.call(b, function(x){ x.disabled = true; });
  call('loc_app_cek', { p_rak: k, p_sku_map: sk, p_scan: LK.scan || '', p_sku_scan: skuScan || '', p_hasil: hasil, p_cara: cara, p_catatan: cat || '' }).then(function(){
    var r = I.R[k]; r.cek = hasil; r.w = 'baru'; r.oleh = (S.me && S.me.nama) || ''; if (hasil === 'SESUAI' || hasil === 'KOSONG') r.tempel = true;
    LK.d.hari = [[new Date().toTimeString().slice(0, 5), k, hasil, skuScan || '', r.oleh]].concat(LK.d.hari || []);
    closeModal(); if (hasil === 'SESUAI' || hasil === 'KOSONG') { beep(); toast('✔ ' + k + ' ' + hasil.toLowerCase()); } else toast(k + ': ' + hasil + ' dicatat');
    lkRender();
    if (!lkPda()) setTimeout(lkScanRak, 350);   // HP: langsung buka kamera untuk rak berikutnya; PDA: tinggal scan label berikutnya
  }).catch(function(e){ Array.prototype.forEach.call(b, function(x){ x.disabled = false; }); toast(e.message || 'Gagal menyimpan – cek sinyal', 5000); });
}

/* =====================================================================
   v1.9.14 (30/12/2026)
   1) Menu samping (drawer) seperti menu web: Inventory · Inbound · Outbound · Lainnya
   2) Final Lost di aplikasi (recount SKU lost → antre ke Google Sheet)
   3) Validasi foto barang saat Receiving (AI cocokkan foto dengan SKU)
   ===================================================================== */
IC.menu = '<path d="M4 6h16M4 12h16M4 18h16"/>';
IC.fl = '<path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7"/><circle cx="17" cy="16" r="3"/><path d="m19.2 18.2 2 2"/>';
IC.foto = '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>';
IC.dash = '<path d="M4 13h6V4H4zM14 20h6V11h-6zM4 20h6v-3H4zM14 7h6V4h-6z"/>';
IC.x = '<path d="M6 6l12 12M18 6 6 18"/>';
IC.box = '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/><path d="M16 10.5 8 6"/>';
IC.sun = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>';

/* ---------- menu samping ---------- */
function menuGrup(){
  var m = S.me || {}, G = [];
  G.push({ nm: 'Utama', c: '#6366f1', it: [['home', 'Beranda', 'home']] });
  var inv = [];
  if (m.count) inv.push(['count', 'Counting (DCC)', 'count']);
  if (m.count) inv.push(['count:ptn', 'Counting Paket Tidak Normal', 'box']);
  if (m.count) inv.push(['fl', 'Final Lost', 'fl']);
  if (m.lok) inv.push(['lok', 'Label & mapping lokasi', 'lok']);
  if (m.sw) inv.push(['sw', 'Sweeping', 'sw']);
  if (inv.length) G.push({ nm: 'Inventory', c: '#6366f1', it: inv });
  if (m.inb) G.push({ nm: 'Inbound', c: '#0d9488', it: [['inb:rcv', 'Receiving', 'rcv'], ['inb:put', 'Putaway', 'put'], ['inb:grn', 'Validasi GRN', 'grn']] });
  if (m.ob !== false) G.push({ nm: 'Outbound', c: '#ea580c', it: [['ob', 'Cek order Instan', 'out']] });
  G.push({ nm: 'Lainnya', c: '#64748b', it: [['chat', 'Chat Team', 'chat'], ['akun', 'Akun & pengaturan', 'akun']] });
  return G;
}
function menuAktif(k){ var p = k.split(':'); if (p[0] === 'count') return S.tab === 'count' && (p[1] === 'ptn') === (cMode() === 'ptn'); return p[0] === S.tab && (!p[1] || (S.ib && S.ib.seg === p[1])); }
function menuBuka(){
  var m = S.me || {}, rol = ({ superadmin: 'Superadmin', supervisor: 'Supervisor', spvinb: 'Supervisor Inbound', inventory: 'Tim Inventory', inbound: 'Tim Inbound', picker: 'Picker' })[m.role] || m.role || '';
  var d = $('drawer'); if (!d) { d = document.createElement('div'); d.id = 'drawer'; document.body.appendChild(d); }
  d.innerHTML = '<div class="dw-bg" onclick="menuTutup()"></div><aside class="dw">' +
    '<div class="dw-hd"><span class="vlogo" data-vlogo></span><div style="flex:1;min-width:0"><b>VERTICAL WMS</b><div class="small">KAPUK · v' + APP_VER + '</div></div><button class="icn dw-x" onclick="menuTutup()">' + svg('x') + '</button></div>' +
    '<div class="dw-me"><div class="av">' + esc((m.nama || '?').slice(0, 2).toUpperCase()) + '</div><div style="min-width:0"><b>' + esc(m.nama || '') + '</b><div class="small">' + esc(rol) + '</div></div></div>' +
    '<nav class="dw-nav">' + menuGrup().map(function(g){
      return '<div class="dw-g" style="--gc:' + g.c + '">' + esc(g.nm) + '</div>' + g.it.map(function(t){
        var badge = t[0] === 'chat' && CT.unread ? '<span class="dw-b">' + (CT.tag ? '@' : CT.unread > 9 ? '9+' : CT.unread) + '</span>' : '';
        return '<button class="' + (menuAktif(t[0]) ? 'on' : '') + '" style="--gc:' + g.c + '" onclick="menuGo(\'' + t[0] + '\')">' + svg(t[2]) + '<span>' + esc(t[1]) + '</span>' + badge + '</button>';
      }).join('');
    }).join('') +
    (m.spv ? '<div class="dw-g">Supervisor</div><button onclick="menuTutup();gagalOpen()">' + svg('ref') + '<span>Input gagal</span></button><a class="dwa" href="../dashboard/">' + svg('dash') + '<span>Dashboard DCC</span></a>' : '') +
    '<a class="dwa" href="' + WEB_LAMA + '" target="_blank" rel="noopener">' + svg('web') + '<span>Web lengkap</span></a></nav>' +
    '<div class="dw-ft"><button class="btn sm" onclick="$(\'bTheme\').click()">' + svg('sun') + '<span>Tema</span></button><button class="btn sm danger" onclick="menuTutup();logout()">' + svg('out') + '<span>Keluar</span></button></div></aside>';
  try { d.querySelectorAll('[data-vlogo]').forEach(function(x){ var y = document.querySelector('.top [data-vlogo]'); if (y) x.innerHTML = y.innerHTML; }); } catch (e) {}
  d.classList.add('on'); document.body.style.overflow = 'hidden';
}
function menuTutup(){ var d = $('drawer'); if (d) d.classList.remove('on'); document.body.style.overflow = ''; }
function menuGo(k){ menuTutup(); var p = k.split(':'); if (p[0] === 'count') { S.cnt.mode = p[1] === 'ptn' ? 'ptn' : ''; S.cnt.q = ''; ls('wk_cmode', S.cnt.mode); go('count', true); return; } if (p[1]) { S.ib.seg = p[1]; S.ib.po = ''; S.ib.q = ''; } go(p[0], !!p[1]); }

/* bawah: maksimal 4 pintasan + tombol Menu */
TABS = [['home', 'Beranda', 'home'], ['count', 'Counting', 'count'], ['inb', 'Inbound', 'inb'], ['sw', 'Sweeping', 'sw'], ['fl', 'Final Lost', 'fl'], ['lok', 'Label', 'lok'], ['ob', 'Instan', 'out'], ['chat', 'Chat', 'chat'], ['akun', 'Akun', 'akun']];
var _tabOk0 = tabOk;
tabOk = function(t){ var m = S.me || {}; if (t === 'fl') return !!m.count; return _tabOk0(t); };
renderTabs = function(){
  var bawah = TABS.filter(function(t){ return tabOk(t[0]) && t[0] !== 'akun' && t[0] !== 'fl' && t[0] !== 'lok' && t[0] !== 'ob'; }).slice(0, 4);
  if (bawah.map(function(t){ return t[0]; }).indexOf(S.tab) < 0 && S.tab !== 'home') { var cur = TABS.filter(function(t){ return t[0] === S.tab; })[0]; if (cur) bawah[bawah.length - 1] = cur; }
  $('tabs').innerHTML = bawah.map(function(t){ return '<button data-t="' + t[0] + '" class="' + (S.tab === t[0] ? 'on' : '') + '" style="position:relative">' + svg(t[2]) + t[1] + (t[0] === 'chat' && CT.unread ? '<span class="chat-badge" style="top:2px;right:calc(50% - 22px)">' + (CT.tag ? '@' : CT.unread > 9 ? '9+' : CT.unread) + '</span>' : '') + '</button>'; }).join('') +
    '<button data-t="__menu" style="position:relative">' + svg('menu') + 'Menu' + (CT.unread && bawah.map(function(t){ return t[0]; }).indexOf('chat') < 0 ? '<span class="chat-badge" style="top:2px;right:calc(50% - 22px)">•</span>' : '') + '</button>';
};
$('tabs').onclick = function(e){ var b = e.target.closest('button'); if (!b) return; if (b.dataset.t === '__menu') menuBuka(); else { if (b.dataset.t === 'count' && S.tab !== 'count') { S.cnt.mode = ''; ls('wk_cmode', ''); } go(b.dataset.t); } };
var _go0 = go;
go = function(t, fresh){
  if (t === 'fl') {
    if (!tabOk('fl')) t = 'home';
    else { closeCam(); closeModal(); S.tab = 'fl'; ls('wk_tab', 'fl'); renderTabs(); window.scrollTo(0, 0); chatStop(); clearInterval(OBI.t); pgFl(fresh); return; }
  }
  _go0(t, fresh);
};
(function(){ var tp = document.querySelector('#vApp .top'); if (tp && !$('bMenu')) { var b = document.createElement('button'); b.className = 'icn'; b.id = 'bMenu'; b.title = 'Menu'; b.innerHTML = svg('menu'); b.onclick = menuBuka; tp.insertBefore(b, tp.firstChild); } })();

/* ---------- Final Lost ---------- */
var FLA = { d: null, f: 'hari', q: '' };
var FL_F = [['hari', 'Hari ini'], ['belum', 'Belum'], ['sudah', 'Sudah'], ['semua', 'Semua']];
function flRowsAll(){ return (FLA.d && FLA.d.data && FLA.d.data.rows) || []; }
function flPend(id){ var p = ((FLA.d && FLA.d.pend) || []).filter(function(x){ return x.id === id; }); return p.length ? p[p.length - 1] : null; }
function flDone(r){ var p = flPend(r.id); return !!(p && p.status !== 'GAGAL') || (r.ketemu !== null && r.ketemu !== undefined && r.ketemu !== ''); }
function flIn(r, f){ var d = flDone(r); return f === 'semua' || (f === 'hari' && r.hariIni) || (f === 'belum' && !d) || (f === 'sudah' && d); }
function pgFl(){
  setTitle('Final Lost', 'Recount SKU lost');
  $('page').innerHTML = '<div class="cnt-bar"><div class="cnt-top"><div class="search">' + svg('search') + '<input id="flq" placeholder="Scan / ketik SKU atau rak" autocomplete="off" value="' + esc(FLA.q) + '"></div><button class="scan-btn" id="flScan">' + svg('scan') + '<span>Scan</span></button></div>' +
    '<div class="bar"><div id="flBar" style="width:0"></div></div><div class="prog-line"><span id="flInfo">–</span><button class="btn sm" onclick="flLoad()">' + svg('ref') + '</button></div><div class="chips" id="flChips" style="margin-top:10px"></div></div><div id="flList">' + loading() + '</div>';
  $('flq').oninput = function(){ FLA.q = this.value; flRender(); };
  $('flScan').onclick = function(){ openCam(function(c){ FLA.q = c; $('flq').value = c; flRender(); }); };
  $('flChips').onclick = function(e){ var b = e.target.closest('button'); if (b) { FLA.f = b.dataset.f; flRender(); } };
  var c = ls('wk_fl'); if (c && !FLA.d) FLA.d = c;
  if (FLA.d) flRender();
  flLoad();
}
function flLoad(){
  return call('fl_app').then(function(d){ FLA.d = d; ls('wk_fl', d); if (S.tab === 'fl') flRender(); })
    .catch(function(e){ if (S.tab !== 'fl') return; if (FLA.d) toast('Pakai data terakhir: ' + e.message, 4000); else $('flList').innerHTML = '<div class="note warn">' + esc(e.message) + '</div>'; });
}
function flRender(){
  if (!$('flList')) return;
  var D = FLA.d || {}, dt = D.data || {}, R = flRowsAll(), h = dt.harian || {};
  if (!dt.batch) { $('flList').innerHTML = '<div class="card empty">Belum ada batch Final Lost. Supervisor membuat batch dari web (menu Final Lost).</div>'; $('flInfo').textContent = '–'; return; }
  var nn = {}; FL_F.forEach(function(f){ nn[f[0]] = R.filter(function(r){ return flIn(r, f[0]); }).length; });
  if (!nn.hari && FLA.f === 'hari') FLA.f = 'belum';
  var sudah = R.filter(flDone).length;
  $('flBar').style.width = (R.length ? Math.round(sudah / R.length * 100) : 0) + '%';
  $('flInfo').textContent = dt.batch + ' · ' + sudah + '/' + R.length + ' SKU · data ' + (D.at || '-');
  setTitle('Final Lost', dt.batch + ' · ' + sudah + '/' + R.length + ' SKU');
  $('flChips').innerHTML = FL_F.map(function(f){ return '<button class="chip' + (FLA.f === f[0] ? ' on' : '') + '" data-f="' + f[0] + '">' + f[1] + '<span class="n">' + nn[f[0]] + '</span></button>'; }).join('');
  var q = up(FLA.q), L = R.filter(function(r){ return flIn(r, FLA.f) && (!q || (up(r.sku) + ' ' + up(r.judul) + ' ' + up(r.rakAsal) + ' ' + (r.lokNow || []).map(function(x){ return up(x.rak); }).join(' ')).indexOf(q) >= 0); });
  var info = h.n ? '<div class="note" style="margin-bottom:10px">Target hari ini <b>' + h.n + ' SKU</b>' + (h.tgl ? ' (' + esc(h.tgl) + ')' : '') + ' · selesai ' + (h.selesai || 0) + (h.sisaBatch != null ? ' · sisa batch ' + h.sisaBatch : '') + '</div>' : '';
  $('flList').innerHTML = info + (L.length ? '<div class="items">' + L.slice(0, 200).map(function(r){
    var i = R.indexOf(r), p = flPend(r.id), d = flDone(r), k = p ? p.p.ketemu : r.ketemu;
    var st = p ? (p.status === 'GAGAL' ? '<span class="tag t-bad">gagal: ' + esc(p.msg || '') + '</span>' : '<span class="tag t-gray">↻ ke Sheet</span>') : r.status && r.status !== 'BARU' ? '<span class="tag t-gray">' + esc(r.status) + '</span>' : '';
    return '<div class="it' + (d ? (n(k) >= n(r.lost) ? ' s-Match' : ' s-Short') : '') + '" onclick="flOpen(' + i + ')"><div class="info"><div class="rk">' + esc(r.rakAsal || '-') + (r.hariIni ? ' <span class="tag t-pri">hari ini</span>' : '') + '</div><div class="sk">' + esc(r.sku) + '</div><div class="jd">' + esc(r.judul || '') + '</div>' +
      '<div style="margin-top:4px;display:flex;gap:4px;flex-wrap:wrap">' + (d ? '<span class="tag ' + (n(k) >= n(r.lost) ? 't-ok' : 't-bad') + '">ketemu ' + fmt(k) + '</span>' : '') + st + (r.status === 'FINAL' ? '<span class="tag t-gray">BA ' + esc(r.ba || '') + '</span>' : '') + '</div></div>' +
      '<div class="qb"><div class="l">Lost</div><div class="v">' + fmt(r.lost) + '</div><div class="small muted">sistem ' + fmt(r.sistemNow) + '</div></div></div>';
  }).join('') + '</div>' + (L.length > 200 ? '<div class="muted small" style="text-align:center;margin-top:8px">+' + (L.length - 200) + ' lagi – persempit pencarian</div>' : '')
    : '<div class="card empty">' + (q ? '“' + esc(FLA.q) + '” tidak ada di filter ini.' : 'Tidak ada SKU di filter ini.') + '</div>');
}
function flOpen(i){
  var r = flRowsAll()[i]; if (!r) return;
  if (r.status === 'FINAL') return toast('SKU ini sudah masuk BA ' + (r.ba || '') + ', tidak bisa diubah.', 4000);
  var p = flPend(r.id), pv = p ? p.p : r;
  var lok = (r.lokNow || []).map(function(x){ return x.rak; }).concat(String(r.rakAsal || '').split(',').map(function(s){ return s.trim(); })).filter(function(v, k, a){ return v && a.indexOf(v) === k; });
  modal('<div class="small" style="color:var(--pri);font-weight:800">Final Lost · ' + esc((FLA.d.data || {}).batch || '') + '</div><h3 style="word-break:break-all">' + esc(r.sku) + '</h3><p class="desc">' + esc(r.judul || '') + '<br>Lost <b>' + fmt(r.lost) + ' pcs</b> dari ' + esc(r.rakAsal || '-') + ' (DCC ' + esc(r.tgl || '-') + '). Sisir semua lokasi, hitung total fisik.</p>' +
    '<div class="note" style="margin-bottom:10px"><b>Stok sistem sekarang: ' + fmt(r.sistemNow) + ' pcs</b><div class="small">' + ((r.lokNow || []).map(function(x){ return esc(x.rak) + ' (' + fmt(x.q) + ')'; }).join(', ') || 'tidak ada di rak mana pun') + '</div>' + (r.over ? '<div class="small" style="margin-top:4px">SKU over mirip: ' + esc(r.over) + '</div>' : '') + '</div>' +
    '<div class="fm"><div class="gq">' + qInput('flF', pv.fisik, 'Total fisik semua lokasi', 'good') + qInput('flK', pv.ketemu, 'Qty lost yang ketemu', '') + '</div><div class="small muted" id="flH" style="margin-top:4px"></div>' +
    '<label>Lokasi barang ketemu</label><div class="row2"><input class="txt" id="flL" value="' + esc(pv.lokasi || pv.lokKetemu || '') + '" placeholder="Scan / ketik rak" style="text-transform:uppercase" autocomplete="off"><button class="btn" id="flLS">' + svg('scan') + '</button></div>' +
    (lok.length ? '<div class="sug">' + lok.slice(0, 8).map(function(x){ return '<button type="button" class="btn sm" onclick="$(\'flL\').value=this.textContent">' + esc(x) + '</button>'; }).join('') + '</div>' : '') +
    '<label>Tertukar dengan SKU lain? (opsional)</label><input class="txt" id="flT" value="' + esc(pv.tertukar || '') + '" placeholder="isi SKU yang fisiknya tertukar">' +
    '<label>Catatan</label><input class="txt" id="flC" value="' + esc(pv.catatan || '') + '" placeholder="mis. ketemu di rak sebelah, terselip di dus"></div>' +
    '<div class="acts"><button class="btn" onclick="closeModal()">Tutup</button><button class="btn pri" id="flSave" style="flex:1;justify-content:center">Simpan recount</button></div>',
    function(){
      var hitung = function(){
        var f = $('flF').value.trim(); if (f === '') { $('flH').textContent = ''; return; }
        var bt = Math.min(n(r.belumTf || 0), n(r.sistemNow)), dasar = n(r.sistemNow) - bt, k = Math.max(0, Math.min(n(f) - dasar, n(r.lost)));
        $('flH').textContent = 'Fisik ' + fmt(n(f)) + ' − acuan ' + fmt(dasar) + (bt ? ' (sistem ' + fmt(r.sistemNow) + ' dikurangi ' + fmt(bt) + ' pcs lost yang belum ditransfer)' : '') + ' → ketemu ' + fmt(k) + ' dari lost ' + fmt(r.lost) + ' pcs.';
        $('flK').value = k;
      };
      $('flF').oninput = hitung; if ($('flF').value !== '') hitung();
      $('flLS').onclick = function(){ openCam(function(c){ $('flL').value = up(c); }); };
      setTimeout(function(){ $('flF').focus(); }, 120);
      $('flSave').onclick = function(){
        var f = $('flF').value.trim(), k = $('flK').value.trim(), lk = up($('flL').value);
        if (k === '') return toast('Isi qty ketemu (0 kalau tidak ketemu).');
        if (n(k) > 0 && !lk) return toast('Isi lokasi tempat barang ditemukan.');
        var body = { p_id: r.id, p_ketemu: n(k), p_lokasi: lk || null, p_catatan: $('flC').value.trim() || null, p_tertukar: up($('flT').value) || null, p_fisik: f === '' ? null : n(f), p_cid: uid() }, b = this;
        busy(b, true, 'Menyimpan…');
        var lokal = function(st){ FLA.d.pend = (FLA.d.pend || []).concat([{ id: r.id, p: { ketemu: body.p_ketemu, lokasi: body.p_lokasi, catatan: body.p_catatan, tertukar: body.p_tertukar, fisik: body.p_fisik }, status: st }]); ls('wk_fl', FLA.d); closeModal(); beep(); flRender(); };
        kirim('fl_save', body, 'Final Lost ' + r.sku).then(function(){ lokal('BARU'); scanFb('ok', 'tersimpan'); toast('✔ Recount ' + r.sku + ' tersimpan, masuk Sheet ±1 menit'); })
          .catch(function(e){ if (e.code === 'QUEUED') { lokal('HP'); toast('Disimpan di HP – dikirim otomatis'); return; } busy(b, false); toast(e.message, 6000); });
      };
    });
}

/* ---------- validasi foto barang (Receiving) ---------- */
var FOTO_STOP = null;
var _closeModal0 = closeModal;
closeModal = function(){ if (FOTO_STOP) { try { FOTO_STOP(); } catch (e) {} FOTO_STOP = null; } _closeModal0(); };
/** kamera kecil di dalam elemen (bukan modal), hasil dataURL jpeg ≤1024px ke cb */
function fotoInline(id, cb){
  var box = $(id); if (!box) return;
  var kecil = function(src, done){ var k = Math.min(1, 1024 / Math.max(src.w, src.h)), c = document.createElement('canvas'); c.width = Math.round(src.w * k); c.height = Math.round(src.h * k); c.getContext('2d').drawImage(src.el, 0, 0, c.width, c.height); done(c.toDataURL('image/jpeg', 0.84)); };
  var gal = function(){ var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.onchange = function(){ var f = inp.files && inp.files[0]; if (!f) return; var u = URL.createObjectURL(f), im = new Image(); im.onload = function(){ kecil({ el: im, w: im.width, h: im.height }, function(x){ URL.revokeObjectURL(u); cb(x); }); }; im.src = u; }; inp.click(); };
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return gal();
  box.innerHTML = '<div style="position:relative;background:#000;border-radius:12px;overflow:hidden"><video autoplay playsinline muted style="width:100%;display:block;max-height:42vh;object-fit:cover"></video></div>' +
    '<div class="small muted" style="margin-top:6px">Arahkan ke depan kemasan (merek, varian, ukuran terlihat jelas).</div>' +
    '<div style="display:flex;gap:8px;margin-top:8px"><button type="button" class="btn" data-a="x">Batal</button><button type="button" class="btn" data-a="g">🖼 Galeri</button><button type="button" class="btn pri" data-a="ok" style="flex:1;justify-content:center">📸 Ambil foto</button></div>';
  var v = box.querySelector('video'), st = null, stop = function(){ if (st) st.getTracks().forEach(function(t){ t.stop(); }); st = null; };
  FOTO_STOP = stop;
  box.querySelector('[data-a=x]').onclick = function(){ stop(); box.innerHTML = ''; };
  box.querySelector('[data-a=g]').onclick = function(){ stop(); box.innerHTML = ''; gal(); };
  box.querySelector('[data-a=ok]').onclick = function(){ if (!v.videoWidth) return toast('Kamera belum siap'); kecil({ el: v, w: v.videoWidth, h: v.videoHeight }, function(x){ stop(); snd('half'); cb(x); }); };
  navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1600 }, height: { ideal: 1200 } }, audio: false })
    .then(function(s){ st = s; if (!document.body.contains(v)) { stop(); return; } v.srcObject = s; })
    .catch(function(){ stop(); box.innerHTML = ''; toast('Kamera tidak bisa dibuka – pilih dari galeri', 3500); gal(); });
}
function edgeFn(nm, body){
  var h = { 'Content-Type': 'application/json', apikey: SUPA_ANON }; if (/^eyJ/.test(SUPA_ANON)) h.Authorization = 'Bearer ' + SUPA_ANON;
  return fetch(SUPA_URL + '/functions/v1/' + nm, { method: 'POST', headers: h, body: JSON.stringify(body) }).then(function(r){ return r.json(); })
    .then(function(r){ if (r && r.error) throw new Error(r.error); return r; }, function(){ throw new Error('Tidak ada koneksi / server AI belum siap.'); });
}
function putFotoBuka(id){ putOpen(id); setTimeout(function(){ var l = ibLine(id); if (l && $('rFotoOut')) rcvFoto(l); }, 80); }
function rcvFotoBuka(id){ rcvOpen(id); setTimeout(function(){ var l = ibLine(id); if (l && $('rFotoOut')) rcvFoto(l); }, 80); }
function rcvFoto(l){
  S.rcvFoto = null;
  fotoInline('rFotoOut', function(foto){
    var o = $('rFotoOut'); if (!o) return;
    o.innerHTML = '<div class="card">' + loading('AI mencocokkan foto dengan ' + esc(l.sku) + '… (±10–20 detik)') + '</div>';
    edgeFn('lok-foto', { token: S.token, mode: 'cek', sku: l.sku, nama: l.nama || '', img: l.img || '', gtin: l.gtin || '', foto: foto }).then(function(r){
      o = $('rFotoOut'); if (!o) return;
      rcvFotoHasil(l, foto, r);
    }).catch(function(e){ o = $('rFotoOut'); if (o) o.innerHTML = '<div class="note warn">' + esc(e.message) + ' <button type="button" class="btn sm" onclick="rcvFoto(ibLine(\'' + jsq(l.id) + '\'))">Coba lagi</button></div>'; });
  });
}
function rcvFotoHasil(l, foto, r){
      var o = $('rFotoOut'); if (!o) return;
      S.rcvFoto = { id: l.id, cocok: !!r.cocok, yakin: r.yakin };
      var tb = r.terbaca || {}, ok = r.cocok && r.yakin >= 60;
      if (ok) scanFb('ok', 'sesuai'); else scanFb('err', 'tidak sesuai');
      o.innerHTML = '<div class="card" style="border:2px solid ' + (ok ? '#22c55e' : '#ef4444') + ';margin-bottom:10px"><div style="display:flex;gap:10px;align-items:center"><img src="' + foto + '" style="width:72px;height:72px;object-fit:cover;border-radius:10px;flex:none">' + (l.img ? thumb(l.img) : '') +
        '<div style="min-width:0"><div style="font-weight:800;color:' + (ok ? '#16a34a' : '#dc2626') + '">' + (ok ? '✔ Barang SESUAI SKU' : r.cocok ? '⚠ Mungkin sesuai – AI kurang yakin' : '✕ Barang TIDAK SESUAI SKU') + '</div><div class="small muted">Keyakinan AI ' + (r.yakin || 0) + '%' + (r.ref ? '' : ' · gambar SKU belum ada, dicocokkan dari nama') + '</div></div></div>' +
        (r.beda ? '<div class="small" style="margin-top:8px;color:#b91c1c"><b>Beda:</b> ' + esc(r.beda) + '</div>' : '') +
        '<div class="small muted" style="margin-top:6px">Terbaca: ' + esc([tb.merek, tb.nama, tb.varian, tb.ukuran].filter(Boolean).join(' · ') || '-') + (tb.barcode ? ' · barcode ' + esc(tb.barcode) : '') + (r.alasan ? ' — ' + esc(r.alasan) : '') + '</div>' +
        '<button type="button" class="btn sm" style="margin-top:8px" onclick="rcvFoto(ibLine(\'' + jsq(l.id) + '\'))">📸 Foto ulang</button></div>';
}
/* Validasi foto dari tombol di bawah Scan: foto dulu, AI cocokkan ke SKU di PO yang dibuka, lalu buka SKU yang cocok */
function ibFotoCari(put){
  var po = S.ib.po;
  if (!po) { toast('Pilih / scan PO dulu, lalu tekan Validasi foto', 3500); return; }
  var L = ibLines(po).filter(function(l){ return put ? l.good > l.put : !lDone(l); });
  if (!L.length) L = ibLines(po);
  if (!L.length) { toast('PO ini tidak punya SKU'); return; }
  var box = $('iFotoOut');
  fotoInline('iFotoOut', function(foto){
    box = $('iFotoOut'); if (!box) return;
    var C = L.slice(0, 12), hasil = [], i = 0, jalan = 0, selesai = 0;
    box.innerHTML = '<div class="card" style="margin-top:8px">' + loading('AI mencocokkan foto dengan ' + C.length + ' SKU di PO ' + esc(po) + '… <span id="iFotoN">0/' + C.length + '</span>') + '</div>';
    var beres = function(){
      box = $('iFotoOut'); if (!box) return;
      hasil.sort(function(a, b){ return (b.r.cocok ? 1 : 0) - (a.r.cocok ? 1 : 0) || (b.r.yakin || 0) - (a.r.yakin || 0); });
      var top = hasil[0];
      if (top && top.r.cocok && (top.r.yakin || 0) >= 60) {
        box.innerHTML = '';
        if (put) putOpen(top.l.id); else rcvOpen(top.l.id);
        setTimeout(function(){ rcvFotoHasil(top.l, foto, top.r); }, 60);
        return;
      }
      scanFb('err', 'tidak ketemu');
      box.innerHTML = '<div class="card" style="margin-top:8px;border:2px solid #ef4444"><div style="display:flex;gap:10px;align-items:center"><img src="' + foto + '" style="width:64px;height:64px;object-fit:cover;border-radius:10px;flex:none"><div><div style="font-weight:800;color:#dc2626">✕ Barang tidak cocok dengan SKU di PO ' + esc(po) + '</div><div class="small muted">Dicek ' + C.length + ' SKU' + (L.length > C.length ? ' (dari ' + L.length + ')' : '') + '. Cek label kemasan atau pilih SKU manual.</div></div></div>' +
        (hasil.length ? '<div class="small" style="margin-top:8px"><b>Paling mirip:</b></div>' + hasil.slice(0, 3).map(function(h){ return '<div class="small" style="margin-top:4px;cursor:pointer;color:var(--pri)" onclick="' + (put ? 'putOpen' : 'rcvOpen') + '(\'' + jsq(h.l.id) + '\')">' + esc(h.l.sku) + ' · ' + (h.r.yakin || 0) + '%' + (h.r.beda ? ' — ' + esc(h.r.beda) : '') + '</div>'; }).join('') : '') +
        '<div style="display:flex;gap:8px;margin-top:8px"><button type="button" class="btn sm" onclick="ibFotoCari(' + (put ? 'true' : 'false') + ')">📸 Foto ulang</button><button type="button" class="btn sm" onclick="$(\'iFotoOut\').innerHTML=\'\'">Tutup</button></div></div>';
    };
    var next = function(){
      if (i >= C.length) { if (!jalan) beres(); return; }
      var l = C[i++]; jalan++;
      edgeFn('lok-foto', { token: S.token, mode: 'cek', sku: l.sku, nama: l.nama || '', img: l.img || '', gtin: l.gtin || '', foto: foto })
        .then(function(r){ hasil.push({ l: l, r: r || {} }); if (r && r.cocok && (r.yakin || 0) >= 85) i = C.length; }, function(){})
        .then(function(){ jalan--; selesai++; var n = $('iFotoN'); if (n) n.textContent = selesai + '/' + C.length; next(); });
    };
    for (var k = 0; k < Math.min(3, C.length); k++) next();
  });
}
kindLbl = (function(f){ return function(k){ return k === 'FL_RECOUNT' ? 'Final Lost' : f(k); }; })(kindLbl);

/* =====================================================================
   FEEDBACK PICKER — picker menemukan barang di rak yang salah:
   scan barang / cari pakai foto → muncul rak dedicated PF (mapping) →
   picker mengembalikan barangnya ke rak itu, scan rak + isi qty → kirim.
   Inventory membuat file TF BigSeller (Pemindahan Barang) dari web.
   ===================================================================== */
IC.pff = '<path d="M4 4h16v12H7l-3 3z"/><path d="M9 9l2 2 4-4"/>';
var PFF = { q: '', hasil: null, cur: null, klien: 'PAMELO VERTICAL JAKARTA', saya: null };
TABS.push(['pff', 'Feedback Picker', 'pff']);
(function(){
  var t0 = tabOk; tabOk = function(t){ if (t === 'pff') return !!S.token; return t0(t); };
  var g0 = menuGrup; menuGrup = function(){
    var G = g0(), ob = G.filter(function(g){ return g.nm === 'Outbound'; })[0];
    if (ob) ob.it.unshift(['pff', 'Feedback Picker', 'pff']); else G.splice(G.length - 1, 0, { nm: 'Outbound', c: '#ea580c', it: [['pff', 'Feedback Picker', 'pff']] });
    return G;
  };
  var go0 = go; go = function(t, fresh){
    if (t === 'pff') { closeCam(); closeModal(); S.tab = 'pff'; ls('wk_tab', 'pff'); renderTabs(); window.scrollTo(0, 0); chatStop(); clearInterval(OBI.t); pgPff(fresh); return; }
    go0(t, fresh);
  };
  var k0 = kindLbl; kindLbl = function(k){ return k === 'PF_FB' ? 'Feedback Picker' : k0(k); };
})();
function pgPff(){
  PFF.cur = null; setTitle('Feedback Picker', 'v' + APP_VER);
  var h = '<div class="cnt-bar"><div class="small muted">Nemu barang di rak yang salah? Scan barangnya (atau foto), lihat rak dedicated PF-nya, kembalikan barang ke rak itu, lalu scan rak + isi qty.</div>' +
    '<div class="row2" style="margin-top:10px"><input class="txt" id="pffQ" placeholder="Scan barcode / ketik SKU" autocomplete="off" value="' + esc(PFF.q) + '"><button class="btn" id="pffS">' + svg('scan') + '</button></div>' +
    '<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><button class="btn sm pri" onclick="pffCari()">Cari</button><button class="btn sm" onclick="pffFoto()">📸 Cari pakai foto</button>' +
    '<span class="small muted" style="align-self:center">Foto untuk klien:</span>' + ['PAMELO VERTICAL JAKARTA', 'MANDOM JAKARTA'].map(function(k){ return '<button class="chip' + (PFF.klien === k ? ' on' : '') + '" onclick="PFF.klien=\'' + k + '\';pgPff()">' + esc(k.replace(/ (VERTICAL )?JAKARTA$/, '')) + '</button>'; }).join('') + '</div></div>' +
    '<div id="pffFotoBox"></div><div id="pffHasil"></div><div class="sec">Feedback saya</div><div id="pffSaya">' + loading() + '</div>';
  $('page').innerHTML = h;
  $('pffS').onclick = function(){ openCam(function(c){ $('pffQ').value = c; pffCari(); }); };
  $('pffQ').onkeydown = function(e){ if (e.key === 'Enter') pffCari(); };
  if (PFF.hasil) pffHasil(PFF.hasil);
  pffSaya();
}
function pffCari(q){
  q = (q != null ? q : ($('pffQ') ? $('pffQ').value : '')).trim(); PFF.q = q;
  if (q.length < 3) { toast('Ketik minimal 3 huruf / scan barcode'); return; }
  var o = $('pffHasil'); if (o) o.innerHTML = '<div class="card">' + loading('Mencari ' + esc(q) + '…') + '</div>';
  call('pf_fb_cari', { p_q: q }).then(function(r){
    PFF.hasil = (r && r.hasil) || [];
    if (PFF.hasil.length === 1 && PFF.hasil[0].rak) { scanFb('ok', 'ketemu'); pffBuka(0); return; }
    pffHasil(PFF.hasil);
  }).catch(function(e){ if ($('pffHasil')) $('pffHasil').innerHTML = '<div class="note warn">' + esc(e.message) + '</div>'; });
}
function pffHasil(L){
  var o = $('pffHasil'); if (!o) return;
  if (!L.length) { scanFb('err', 'tidak ada'); o.innerHTML = '<div class="card empty">SKU tidak ditemukan di data mapping. Coba ketik sebagian nama, atau pakai foto.</div>'; return; }
  o.innerHTML = '<div class="sec">Hasil (' + L.length + ') — pilih barangnya</div>' + L.map(function(x, i){
    return '<button class="card" style="width:100%;text-align:left;display:flex;gap:10px;align-items:center;margin-bottom:8px;font:inherit;cursor:pointer" onclick="pffBuka(' + i + ')">' + thumb(x.img) +
      '<div style="min-width:0;flex:1"><b style="word-break:break-all">' + esc(x.nama || x.sku) + '</b><div class="small muted">' + esc(x.sku) + (x.gtin ? ' · ' + esc(x.gtin) : '') + '</div>' +
      (x.rak ? '<div style="margin-top:4px;font-weight:800;color:var(--pri)">📍 ' + esc(x.rak) + '</div>' : '<div class="small" style="color:#b45309;margin-top:4px">Belum punya rak dedicated di mapping</div>') + '</div></button>'; }).join('');
}
function pffBuka(i){
  var x = (PFF.hasil || [])[i]; if (!x) return;
  if (!x.rak) { toast('SKU ini belum punya rak dedicated. Lapor ke supervisor.', 4000); return; }
  PFF.cur = x; setTitle('Kembalikan barang', 'Feedback Picker');
  $('page').innerHTML = '<button class="btn sm" onclick="pgPff()">← Cari lagi</button>' +
    '<div class="card" style="margin-top:10px;display:flex;gap:10px;align-items:center">' + thumb(x.img) + '<div style="min-width:0"><b style="word-break:break-all">' + esc(x.nama || x.sku) + '</b><div class="small muted">' + esc(x.sku) + (x.gtin ? ' · GTIN ' + esc(x.gtin) : '') + '</div><div class="small muted">' + esc(String(x.klien || '').replace(/ (VERTICAL )?JAKARTA$/, '')) + '</div></div></div>' +
    '<div class="card" style="margin-top:10px;text-align:center;border:2px solid var(--pri)"><div class="small muted">Taruh barang ini di rak dedicated</div><div style="font-size:26px;font-weight:900;letter-spacing:.5px;color:var(--pri);margin-top:4px">' + esc(x.rak) + '</div>' +
    '<div class="small muted" style="margin-top:6px">Stok sistem di rak ini: ' + fmt(x.stok_map || 0) + (x.stok_lain ? ' · tercatat juga di: ' + esc(x.stok_lain) : '') + '</div></div>' +
    '<div class="card" style="margin-top:10px"><label class="small" style="font-weight:700;color:var(--ink2);display:block">Scan label rak setelah barang ditaruh</label>' +
    '<div class="row2"><input class="txt" id="pffR" placeholder="Scan / ketik rak" autocomplete="off"><button class="btn" id="pffRS">' + svg('scan') + '</button></div>' +
    '<button class="btn sm" style="margin-top:6px" onclick="$(\'pffR\').value=PFF.cur.rak">Pilih ' + esc(x.rak) + '</button>' +
    '<label class="small" style="font-weight:700;color:var(--ink2);display:block;margin-top:12px">Qty yang dikembalikan</label><input class="txt" id="pffN" inputmode="numeric" value="1">' +
    '<button class="btn pri" style="width:100%;margin-top:14px" onclick="pffKirim()">Kirim feedback</button></div>';
  $('pffRS').onclick = function(){ openCam(function(c){ $('pffR').value = rakBersih(c); }); };
}
function pffKirim(){
  var x = PFF.cur; if (!x) return pgPff();
  var r = $('pffR').value.trim(), q = Number($('pffN').value);
  if (!r) { scanFb('err', 'scan rak'); toast('Scan label rak tujuan dulu.'); return; }
  if (rakNorm(rakBersih(r)) !== rakNorm(rakBersih(x.rak))) { scanFb('err', 'rak salah'); toast('Rak salah. Taruh di ' + x.rak, 5000); return; }
  if (!(q > 0) || q % 1 || q > 9999) { toast('Isi qty 1 – 9999'); return; }
  var body = { p_sku: x.sku, p_rak: x.rak, p_qty: q, p_cid: 'F' + uid().replace(/-/g, '').slice(0, 20) };
  var selesai = function(lokal){ scanFb('ok', 'terkirim'); toast(lokal ? 'Tersimpan di HP, dikirim saat ada sinyal.' : 'Terkirim: ' + q + ' pcs ' + x.sku + ' → ' + x.rak, 4000); PFF.q = ''; PFF.hasil = null; pgPff(); };
  kirim('pf_fb_kirim', body, 'Feedback ' + x.sku).then(function(){ selesai(false); }).catch(function(e){ if (e.code === 'QUEUED') selesai(true); else toast(e.message, 6000); });
}
function pffSaya(){
  call('pf_fb_saya').then(function(r){
    var o = $('pffSaya'); if (!o) return; var L = (r && r.rows) || [];
    var st = { BARU: ['Menunggu TF', '#b45309'], FILE: ['File TF dibuat', '#2563eb'], SELESAI: ['Sudah TF', '#16a34a'], BATAL: ['Dibatalkan', '#64748b'] };
    o.innerHTML = L.length ? L.map(function(x){ var s = st[x.status] || [x.status, '#64748b']; return '<div class="card" style="margin-bottom:6px"><div style="display:flex;justify-content:space-between;gap:8px"><b style="word-break:break-all">' + esc(x.nama || x.sku) + '</b><b>' + fmt(x.qty) + ' pcs</b></div><div class="small muted">→ ' + esc(x.rak_map) + ' · ' + esc(x.jam) + ' · <span style="color:' + s[1] + ';font-weight:700">' + s[0] + '</span></div></div>'; }).join('') : '<div class="card empty">Belum ada feedback 3 hari terakhir.</div>';
  }).catch(function(){ var o = $('pffSaya'); if (o) o.innerHTML = '<div class="small muted">Riwayat belum bisa dimuat.</div>'; });
}
function pffFoto(){
  var box = $('pffFotoBox'); if (!box) return;
  fotoInline('pffFotoBox', function(foto){
    box = $('pffFotoBox'); if (!box) return;
    box.innerHTML = '<div class="card">' + loading('AI membaca foto & mencari SKU… (±10–30 detik)') + '</div>';
    edgeFn('lok-foto', { token: S.token, klien: PFF.klien, foto: foto }).then(function(r){
      box = $('pffFotoBox'); if (!box) return;
      if (!r || !r.sku) { scanFb('err', 'tidak ketemu'); var b = (r && r.baca) || {}; box.innerHTML = '<div class="note warn">SKU belum ketemu dari foto. Terbaca: ' + esc([b.merek, b.nama, b.varian, b.ukuran].filter(Boolean).join(' · ') || '-') + '. Coba foto ulang atau ketik SKU.</div>'; return; }
      box.innerHTML = (r.yakin < 70 ? '<div class="note warn small">Keyakinan AI ' + r.yakin + '% — cocokkan dengan mata.</div>' : '');
      if ($('pffQ')) $('pffQ').value = r.sku; pffCari(r.sku);
    }).catch(function(e){ box = $('pffFotoBox'); if (box) box.innerHTML = '<div class="note warn">' + esc(e.message) + '</div>'; });
  });
}

/* ---------- mulai ---------- */
S.token = ls('wk_tok') || ls('ct_tok'); S.me = ls('wk_me') || ls('ct_me');
if (S.token) { ls('wk_tok', S.token); start(); } else showLogin();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(function(reg){
  reg.addEventListener('updatefound', function(){ var w = reg.installing; if (!w) return; w.addEventListener('statechange', function(){ if (w.state === 'installed' && navigator.serviceWorker.controller) toast('Versi baru tersedia — tutup & buka lagi aplikasinya', 5000); }); });
}).catch(function(){});

