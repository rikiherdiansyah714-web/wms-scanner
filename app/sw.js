/* Service worker WMS KAPUK (APK) – VERTICAL WMS KAPUK.
   Tampilan aplikasi disimpan di HP supaya cepat dibuka & tetap jalan saat offline.
   Data (Supabase) TIDAK pernah disimpan di sini; hasil hitung offline diantre oleh aplikasi sendiri. */
var V = 'wmskapuk-v1936';
var SHELL = ['./', './index.html', './dv.js?v=1.9.36', './app.js?v=1.9.36', './livefx.js?v=1.9.36', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
var LIB = 'https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js';

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(V).then(function (c) { return c.addAll(SHELL).then(function () { return c.add(LIB).catch(function () {}); }); }));
  self.skipWaiting();
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== V; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || /supabase\.co$/.test(u.hostname)) return;            // API selalu langsung ke server
  if (r.mode === 'navigate') {                                                     // halaman: online dulu, offline pakai simpanan
    e.respondWith(fetch(r, { cache: 'no-store' }).then(function (res) { var cp = res.clone(); caches.open(V).then(function (c) { c.put('./index.html', cp); }); return res; })
      .catch(function () { return caches.match('./index.html'); }));
    return;
  }
  if (/version\.json$/.test(u.pathname)) return;                                   // cek versi selalu ke server
  if (u.origin === location.origin || r.url === LIB) {                             // file aplikasi: simpanan dulu, perbarui di belakang
    e.respondWith(caches.match(r).then(function (hit) {
      var net = fetch(r).then(function (res) { if (res.ok) { var cp = res.clone(); caches.open(V).then(function (c) { c.put(r, cp); }); } return res; }).catch(function () { return hit; });
      return hit || net;
    }));
  }
});
