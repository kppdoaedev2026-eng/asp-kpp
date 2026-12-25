// Service worker: เก็บโครงหน้าไว้เปิดเร็วและเปิดได้แม้สัญญาณหลุด
// เปลี่ยนเลขเวอร์ชันทุกครั้งที่แก้ไฟล์ในรายการ SHELL
var CACHE = "asp-shell-v24";
var SHELL = ["./", "index.html", "css/tokens.css", "css/components.css", "css/base.css",
  "js/config.js", "js/api.js", "js/auth.js", "js/consent.js", "js/csv.js", "js/staff.js", "js/map.js", "js/asp-form.js", "js/register.js", "js/search.js", "js/plots.js", "js/jobs.js", "js/inbox.js", "js/pricing.js", "js/aftercall.js", "js/landscape.js", "js/phone.js", "js/phone-staff.js", "js/account.js", "js/notes.js", "js/app.js", "manifest.webmanifest",
  "assets/google-g.svg", "assets/icons/icon-192.png", "assets/icons/icon-512.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return; // API/ฟอนต์ไม่แตะ
  e.respondWith(
    fetch(req).then(function (res) {
      if (res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) { return hit || caches.match("index.html"); });
    })
  );
});
