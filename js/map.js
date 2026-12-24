// แผนที่ (D5: Leaflet + OpenStreetMap) — โหลดเมื่อใช้เท่านั้น · ใช้ทั้ง "ปักจุดจอดตอนสมัคร" และ "แผนที่ ASP ใกล้ฉัน"
// ตำแหน่งมือถือของผู้ใช้คำนวณในเครื่องเท่านั้น ไม่ส่งขึ้นเซิร์ฟเวอร์
window.ASP_MAP = (function () {
  "use strict";
  var CSS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css", CSS_SRI = "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=";
  var JS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js", JS_SRI = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=";
  var CENTER = [16.4827, 99.5226], BOUNDS = { latMin: 15.5, latMax: 17.2, lngMin: 98.9, lngMax: 100.3 };
  var loading = null;

  function load() {
    if (window.L) return Promise.resolve();
    if (loading) return loading;
    loading = new Promise(function (resolve, reject) {
      var l = document.createElement("link"); l.rel = "stylesheet"; l.href = CSS; l.integrity = CSS_SRI; l.crossOrigin = ""; document.head.appendChild(l);
      var s = document.createElement("script"); s.src = JS; s.integrity = JS_SRI; s.crossOrigin = "";
      s.onload = resolve;
      s.onerror = function () { loading = null; reject(new Error("โหลดแผนที่ไม่ได้ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่")); };
      document.head.appendChild(s);
    });
    return loading;
  }
  function inArea(lat, lng) { return lat >= BOUNDS.latMin && lat <= BOUNDS.latMax && lng >= BOUNDS.lngMin && lng <= BOUNDS.lngMax; }
  // ปุ่มบนแผนที่ (แตะแล้วไม่นับเป็นการแตะแผนที่)
  function mapButton(map, pos, text, label, onTap) {
    var c = L.control({ position: pos }), b;
    c.onAdd = function () {
      b = L.DomUtil.create("button", "map-btn btn-tap"); b.type = "button"; b.textContent = text; if (label) b.setAttribute("aria-label", label);
      L.DomEvent.disableClickPropagation(b); L.DomEvent.on(b, "click", function () { onTap(b); });
      return b;
    };
    c.addTo(map);
    return b;
  }

  // แผนที่ถนน (OpenStreetMap) + ภาพดาวเทียม (Esri, D46) · satFirst = เปิดภาพดาวเทียมก่อน · ภาพโหลดไม่ได้กลับไปแผนที่ถนนเอง
  function base(el, center, zoom, satFirst) {
    var m = L.map(el, { zoomControl: true, attributionControl: true, maxZoom: 20 }).setView(center || CENTER, zoom || 10);
    var road = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 20, maxNativeZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' });
    var key = (window.ASP_CONFIG || {}).ARCGIS_KEY;
    if (!key) { road.addTo(m); return m; }
    var sat = L.tileLayer("https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=" + encodeURIComponent(key),
      { maxZoom: 20, maxNativeZoom: 18, attribution: 'Powered by <a href="https://www.esri.com">Esri</a> | Esri, Maxar, Earthstar Geographics, and the GIS User Community' });
    var on = !!satFirst, bad = 0, btn;
    function show() { m.removeLayer(on ? road : sat); (on ? sat : road).addTo(m); if (btn) btn.textContent = on ? "ดูแผนที่ถนน" : "ดูภาพดาวเทียม"; }
    sat.on("tileload", function () { bad = -Infinity; });
    sat.on("tileerror", function () { if (++bad === 3 && on) { on = false; show(); btn.textContent = "ภาพดาวเทียมโหลดไม่ได้ ลองอีกครั้ง"; } });
    btn = mapButton(m, "topright", "", "", function () { on = !on; if (bad > 0) bad = 0; show(); });
    show();
    return m;
  }
  function locateButton(map, opts) {
    mapButton(map, "bottomright", "ไปที่ฉันอยู่", "เลื่อนแผนที่ไปตำแหน่งของฉัน", function (b) {
      b.disabled = true; b.textContent = "กำลังหา…";
      locate().then(function (c) { map.setView([c.lat, c.lng], 17); }).catch(function (e) { if (opts.onError) opts.onError(e.message); })
        .then(function () { b.disabled = false; b.textContent = "ไปที่ฉันอยู่"; });
    });
  }
  function pinIcon(cls, label) {
    return L.divIcon({ className: "pin " + cls, html: "<span>" + (label || "") + "</span>", iconSize: [56, 36], iconAnchor: [28, 36] });
  }
  function km(a, b, c, d) { // ระยะเส้นตรง (ฮาเวอร์ซายน์) หน่วย กม.
    var R = 6371, r = Math.PI / 180, dLa = (c - a) * r, dLo = (d - b) * r;
    var x = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }

  // ปักหมุดจุดจอด: แตะแผนที่เพื่อวางหมุด · คืน {setPoint(lat,lng), get()}
  function picker(el, opts) {
    return load().then(function () {
      var map = base(el, opts.lat != null ? [opts.lat, opts.lng] : CENTER, opts.lat != null ? 17 : 10, opts.satellite), mk = null, pt = null;
      if (opts.locate) locateButton(map, opts);
      function setPoint(lat, lng, fly) {
        if (!inArea(lat, lng)) { if (opts.onError) opts.onError("จุดนี้อยู่นอกจังหวัดกำแพงเพชร ลองเลื่อนแผนที่แล้วแตะใหม่"); return; }
        pt = { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
        if (mk) mk.setLatLng([lat, lng]); else mk = L.marker([lat, lng], { icon: pinIcon("pin-you", "●") }).addTo(map);
        if (fly || map.getZoom() < 15) map.setView([lat, lng], 17);
        if (opts.onChange) opts.onChange(pt);
      }
      map.on("click", function (e) { setPoint(e.latlng.lat, e.latlng.lng, false); });
      if (opts.lat != null) setPoint(opts.lat, opts.lng, false);
      setTimeout(function () { map.invalidateSize(); }, 200);
      return { setPoint: setPoint, get: function () { return pt; } };
    });
  }

  // แผนที่ ASP ใกล้ฉัน · items = ผลค้นหา (มี lat/lng เฉพาะรายที่ยินยอม) · คืน {update(items,user,radius)}
  function view(el, opts) {
    return load().then(function () {
      var map = base(el, CENTER, 10), layer = L.layerGroup().addTo(map), circle = null, you = null;
      function update(items, user, radius) {
        layer.clearLayers(); if (circle) { map.removeLayer(circle); circle = null; } if (you) { map.removeLayer(you); you = null; }
        var pts = [], shown = 0, out = 0;
        items.forEach(function (p) {
          if (p.lat == null) return;
          var d = user ? km(user.lat, user.lng, p.lat, p.lng) : null;
          if (user && d > radius) { out++; return; }
          shown++; pts.push([p.lat, p.lng]);
          var m = L.marker([p.lat, p.lng], { icon: pinIcon(p.available ? "pin-free" : "pin-full", p.available ? "ว่าง" : "เต็ม"), title: p.name, keyboard: true, alt: p.name });
          m.on("click", function () { opts.onSelect(p, d); });
          m.addTo(layer);
        });
        if (user) {
          you = L.marker([user.lat, user.lng], { icon: pinIcon("pin-you", "ฉัน"), interactive: false }).addTo(map);
          circle = L.circle([user.lat, user.lng], { radius: radius * 1000, color: "var(--leaf-700)", weight: 2, fillOpacity: 0.06 }).addTo(map);
          map.fitBounds(circle.getBounds(), { padding: [10, 10] });
        } else if (pts.length) map.fitBounds(pts, { padding: [30, 30], maxZoom: 14 });
        return { shown: shown, out: out };
      }
      setTimeout(function () { map.invalidateSize(); }, 200);
      return { update: update, km: km };
    });
  }

  // วาดแปลง: แตะมุมทีละจุด ลากจุดเพื่อเลื่อนให้ตรงมุม (หรือเพิ่มจุดจาก GPS) · opts={points:[[lat,lng]], onChange(points), onError(msg)} · คืน {add, undo, clear, get, fit}
  function drawer(el, opts) {
    return load().then(function () {
      var pts = (opts.points || []).map(function (p) { return [p[0], p[1]]; });
      var map = base(el, pts.length ? pts[0] : CENTER, pts.length ? 17 : 10, true),
        casing = L.polygon([], { color: "var(--leaf-800)", weight: 8, fill: false, interactive: false }).addTo(map), // เส้นเข้มรองเส้นขาว เห็นชัดทั้งบนภาพดาวเทียมและแผนที่ถนน
        poly = L.polygon([], { color: "var(--surface)", weight: 4, fillColor: "var(--leaf-700)", fillOpacity: 0.25, interactive: false }).addTo(map), dots = L.layerGroup().addTo(map);
      locateButton(map, opts);
      function lines() { casing.setLatLngs(pts); poly.setLatLngs(pts); if (opts.onChange) opts.onChange(pts.slice()); }
      function redraw() {
        dots.clearLayers(); lines();
        pts.forEach(function (p, i) {
          var mk = L.marker(p, { draggable: true, autoPan: true, keyboard: false, icon: L.divIcon({ className: "corner" + (i === 0 ? " first" : ""), iconSize: [48, 48], iconAnchor: [24, 24] }) }).addTo(dots), good = p;
          mk.on("drag", function (e) { var ll = e.target.getLatLng(); pts[i] = [Math.round(ll.lat * 1e6) / 1e6, Math.round(ll.lng * 1e6) / 1e6]; lines(); });
          mk.on("dragend", function () { if (inArea(pts[i][0], pts[i][1])) { good = pts[i]; return; } pts[i] = good; mk.setLatLng(good); lines(); if (opts.onError) opts.onError("จุดนี้อยู่นอกจังหวัดกำแพงเพชร"); });
        });
      }
      function add(lat, lng, fly) {
        if (!inArea(lat, lng)) { if (opts.onError) opts.onError("จุดนี้อยู่นอกจังหวัดกำแพงเพชร"); return false; }
        pts.push([Math.round(lat * 1e6) / 1e6, Math.round(lng * 1e6) / 1e6]); redraw();
        if (fly) map.setView([lat, lng], Math.max(map.getZoom(), 17));
        return true;
      }
      map.on("click", function (e) {
        if (map.getZoom() < 15) { map.setView(e.latlng, Math.min(map.getZoom() + 3, 17)); return; } // ยังไกลเกินไป แตะ = ซูมเข้าไปหาแปลงก่อน
        add(e.latlng.lat, e.latlng.lng, false);
      });
      function fit() { if (pts.length > 1) map.fitBounds(pts, { padding: [24, 24], maxZoom: 18 }); else if (pts.length) map.setView(pts[0], 17); }
      redraw(); if (pts.length) setTimeout(fit, 250);
      setTimeout(function () { map.invalidateSize(); }, 200);
      return { add: add, undo: function () { pts.pop(); redraw(); }, clear: function () { pts.length = 0; redraw(); }, get: function () { return pts.slice(); }, fit: fit, map: map };
    });
  }

  // ตำแหน่งมือถือ (ขอเมื่อผู้ใช้กดเท่านั้น)
  function locate() {
    return new Promise(function (resolve, reject) {
      if (!navigator.geolocation) return reject(new Error("เครื่องนี้หาตำแหน่งไม่ได้ เลือกอำเภอของคุณแทน"));
      navigator.geolocation.getCurrentPosition(function (p) { resolve({ lat: p.coords.latitude, lng: p.coords.longitude }); },
        function () { reject(new Error("ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง เปิดสิทธิ์ตำแหน่งในเบราว์เซอร์/LINE แล้วลองใหม่ หรือเลือกอำเภอแทน")); },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
    });
  }
  return { load: load, picker: picker, view: view, drawer: drawer, locate: locate, inArea: inArea, km: km };
})();
