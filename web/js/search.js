// หน้าแรกค้นหา · รายการ ASP · โปรไฟล์ ASP (ขั้น 1.3) — แสดงเฉพาะ ASP ที่เจ้าหน้าที่ยืนยันแล้ว
// ยังไม่มีแปลงเกษตรกร จึงยังไม่คำนวณ "ราคารวมถึงแปลง" แสดงราคาเบื้องต้นพร้อมข้อความ "ยังไม่รวมค่าเดินทาง"
window.ASP_SEARCH = (function () {
  "use strict";
  var CATS = [
    ["soil", "เตรียมดิน", '<circle cx="7" cy="17" r="3"/><circle cx="18" cy="17.5" r="2.5"/><path d="M4 14V8h7l2 5h6v2"/><path d="M11 8V5h-3"/>'],
    ["plant", "ปลูก", '<path d="M12 21v-9"/><path d="M12 12c0-4 3-6 7-6 0 4-3 6-7 6z"/><path d="M12 14c0-3-2-5-6-5 0 3 2 5 6 5z"/>'],
    ["care", "ใส่ปุ๋ย", '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>'],
    ["drone", "โดรน", '<rect x="9" y="10" width="6" height="4" rx="1.5"/><path d="M9 11 5 7M15 11l4-4M9 13l-4 4M15 13l4 4"/><path d="M2.5 7h5M16.5 7h5M2.5 17h5M16.5 17h5"/>'],
    ["harvest", "เก็บเกี่ยว", '<path d="M12 21V8"/><path d="M12 8c-2-1-3-3-3-5 2 0 3 2 3 5zM12 8c2-1 3-3 3-5-2 0-3 2-3 5z"/><path d="M12 13c-2-1-4-1-5 0 1 2 3 2 5 0zM12 13c2-1 4-1 5 0-1 2-3 2-5 0z"/>'],
    ["haul", "ขนส่ง", '<path d="M2 6h11v10H2zM13 10h4l3 3v3h-7"/><circle cx="6" cy="17.5" r="2"/><circle cx="17" cy="17.5" r="2"/>'],
    ["residue", "เศษซาก", '<path d="M7 19H5a2 2 0 0 1-1.7-3l2-3.5"/><path d="M11 19h8a2 2 0 0 0 1.7-3l-1.2-2"/><path d="m14 16-3 3 3 3"/><path d="M8.5 9.5 11 5a2 2 0 0 1 3.4 0l1.6 2.7"/><path d="m6 12 2.6-2.5L5 8.5"/>'],
    ["lab", "ตรวจดิน", '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"/><path d="M7.5 15h9"/>']
  ];
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
  function notice(t, c) { return t ? '<div class="notice ' + (c || "") + '">' + t + "</div>" : ""; }
  function baht(n) { return Number(n).toLocaleString("th-TH"); }
  function catName(id) { for (var i = 0; i < CATS.length; i++) if (CATS[i][0] === id) return CATS[i][1]; return ""; }
  function priceLine(s) { return s.price == null ? "ราคาตามตกลง" : baht(s.price) + " บาท/" + esc(s.unit); }

  // ปุ่มโทร: ใช้ได้เฉพาะ ASP ที่ยินยอมแสดงเบอร์ (หลังบ้านส่ง phone มาเฉพาะรายนั้น)
  function actsHtml(p, cat) {
    var call = p.phone ? '<a class="asp-btn asp-btn-call btn-tap" href="tel:' + esc(p.phone) + '" data-call="' + esc(p.provider_id) + '" data-name="' + esc(p.name) + '" data-cat="' + esc(cat || (p.services[0] && p.services[0].cat_id) || "") + '">โทร ' + esc(p.phone) + "</a>" : "";
    return '<div class="acts one">' + call + '<a class="asp-btn asp-btn-quiet btn-tap" href="#asp/' + esc(p.provider_id) + '">ดูโปรไฟล์</a></div>' +
      (p.phone ? "" : '<p class="meta pad">ASP รายนี้ยังไม่เปิดเบอร์ต่อสาธารณะ ดูโปรไฟล์เพื่อดูรายละเอียด</p>');
  }

  function trainedBadge(p) { return p.trained ? ' <span class="asp-chip asp-chip-trained">ผ่านการอบรมจาก สนง.เกษตร</span>' : ""; }

  function cardHtml(p, cat) {
    var shown = p.services.slice(0, 2), first = shown[0];
    var c = cat || (first && first.cat_id) || "soil";
    return '<article class="asp-card c-' + esc(c) + '"><div class="asp-card-top"><div><h3>' + esc(p.name) + "</h3>" +
      '<p class="meta">' + esc(p.type) + " · " + esc(p.districts.join(", ")) + "</p>" +
      '<span class="asp-chip ' + (p.available ? "asp-chip-free" : "asp-chip-full") + '">' + (p.available ? "ว่างรับงาน" : "คิวเต็ม") + "</span>" + trainedBadge(p) + "</div></div>" +
      '<div class="rate">' + shown.map(function (s) { return "<b>" + esc(s.name) + " · " + priceLine(s) + "</b>"; }).join("") +
      "<small>ราคาเบื้องต้น ไม่รวมค่าเดินทาง · ปักหมุดแปลงเพื่อดูราคารวม</small></div>" + actsHtml(p, cat) + "</article>";
  }

  // ---------- หน้าแรก: หมวด + ค้นหา + รายการ ----------
  // ctx = {call, me}
  function renderHome(box, ctx) {
    var state = { cat: "", q: "", district: "" };
    box.innerHTML =
      '<section class="card"><label class="field-label" for="s-q">ค้นหาบริการ เช่น ไถ โดรน รถเกี่ยว</label>' +
      '<input id="s-q" class="field" type="search" inputmode="search" enterkeyhint="search" autocomplete="off" maxlength="40">' +
      '<label class="field-label" for="s-d">อำเภอ</label><select id="s-d" class="field"><option value="">ทุกอำเภอ</option>' +
      window.ASP_FORM.DISTRICTS.map(function (d) { return '<option>' + esc(d) + "</option>"; }).join("") + "</select></section>" +
      '<h2 class="sec-h">บริการ</h2><div class="cats" role="group" aria-label="เลือกหมวดบริการ">' + CATS.map(function (c) {
        return '<button type="button" class="asp-cat c-' + c[0] + '" data-cat="' + c[0] + '" aria-pressed="false"><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + c[2] + "</svg></i>" + esc(c[1]) + "</button>";
      }).join("") + "</div>" +
      '<div class="seg" role="group" aria-label="มุมมอง"><button type="button" class="asp-pill" id="v-list" aria-pressed="true">รายการ</button><button type="button" class="asp-pill" id="v-map" aria-pressed="false">แผนที่</button></div>' +
      '<div id="map-panel" hidden><div class="rad-row" role="group" aria-label="รัศมีค้นหา">' + [5, 10, 20].map(function (r) { return '<button type="button" class="asp-pill" data-rad="' + r + '" aria-pressed="' + (r === 10) + '">' + r + " กม.</button>"; }).join("") + "</div>" +
      '<div class="actions"><button type="button" id="loc-me" class="asp-btn asp-btn-quiet asp-block btn-tap">ใช้ตำแหน่งของฉัน</button></div>' +
      '<div id="map-msg" role="status" aria-live="polite"></div><div id="map-el" class="map-box tall" role="application" aria-label="แผนที่ ASP ใกล้ฉัน"></div><div id="map-sel" class="sheet-sel" aria-live="polite"></div></div>' +
      '<h2 class="sec-h" id="s-head">ASP ที่ว่างรับงาน</h2><div id="s-res" aria-live="polite"><p role="status">กำลังโหลด…</p></div>' +
      (ctx.me && ctx.me.provider ? '<a class="foot-link" href="#pricing">ราคาและค่าเคลื่อนย้ายของฉัน (สำหรับ ASP)</a>' : '<a class="foot-link" href="#register">คุณเป็นผู้ให้บริการ? สมัครเป็น ASP</a>') +
      (ctx.me && ctx.me.staff ? "" : '<a class="foot-link" href="#staff">สำหรับเจ้าหน้าที่ สนง.เกษตร</a>');
    var res = box.querySelector("#s-res"), head = box.querySelector("#s-head"), timer = null, seq = 0;
    var last = [], mapView = null, user = null, radius = 10, mapOn = false;
    var mmsg = box.querySelector("#map-msg");
    function mnote(t, bad) { mmsg.innerHTML = t ? notice(t, bad ? "err" : "") : ""; }

    function refreshMap() {
      if (!mapOn || !mapView) return;
      var r = mapView.update(last, user, radius), withPin = last.filter(function (p) { return p.lat != null; }).length;
      box.querySelector("#map-sel").innerHTML = "";
      if (!withPin) mnote("ยังไม่มี ASP ที่เปิดจุดจอดบนแผนที่ ดูในมุมมองรายการได้");
      else if (user) mnote(r.shown ? "พบ " + r.shown + " ราย ในรัศมี " + radius + " กม. จากคุณ" : "ไม่มี ASP ในรัศมี " + radius + " กม. ลองขยายรัศมี");
      else mnote("พบ " + r.shown + " ราย บนแผนที่ · กด “ใช้ตำแหน่งของฉัน” เพื่อดูเฉพาะที่ใกล้คุณ");
    }
    function setView(m) {
      mapOn = m;
      box.querySelector("#v-list").setAttribute("aria-pressed", String(!m)); box.querySelector("#v-map").setAttribute("aria-pressed", String(m));
      box.querySelector("#map-panel").hidden = !m; res.hidden = m; head.hidden = m;
      if (m && !mapView) {
        mnote("กำลังโหลดแผนที่…");
        window.ASP_MAP.view(box.querySelector("#map-el"), { onSelect: function (p, d) {
          box.querySelector("#map-sel").innerHTML = (d != null ? '<p class="meta">ห่างจากคุณ ประมาณ ' + d.toFixed(1) + " กม. (เส้นตรง)</p>" : "") + cardHtml(p, state.cat);
          box.querySelector("#map-sel").scrollIntoView({ block: "nearest", behavior: "smooth" });
        } }).then(function (v) { mapView = v; refreshMap(); }).catch(function (e) { mnote(esc(e.message), true); });
      } else refreshMap();
    }
    box.querySelector("#v-list").addEventListener("click", function () { setView(false); });
    box.querySelector("#v-map").addEventListener("click", function () { setView(true); });
    Array.prototype.forEach.call(box.querySelectorAll("[data-rad]"), function (b) {
      b.addEventListener("click", function () {
        radius = Number(b.getAttribute("data-rad"));
        Array.prototype.forEach.call(box.querySelectorAll("[data-rad]"), function (x) { x.setAttribute("aria-pressed", String(x === b)); });
        refreshMap();
      });
    });
    box.querySelector("#loc-me").addEventListener("click", function () {
      mnote("กำลังหาตำแหน่งของคุณ…");
      window.ASP_MAP.locate().then(function (c) { user = c; refreshMap(); }).catch(function (e) { mnote(esc(e.message), true); });
    });

    function run() {
      var my = ++seq;
      head.textContent = state.cat ? "ASP หมวด" + catName(state.cat) : state.q ? "ผลค้นหา “" + state.q + "”" : "ASP ที่ว่างรับงาน";
      res.innerHTML = '<p role="status">กำลังค้นหา…</p>';
      ctx.call("asp.search", { q: state.q, cat_id: state.cat, district: state.district }).then(function (r) {
        if (my !== seq) return; // มีการค้นใหม่ทับแล้ว
        last = r.items; refreshMap();
        if (!r.items.length) {
          res.innerHTML = notice("ยังไม่พบ ASP ที่ตรงกับที่ค้นหา ลองเปลี่ยนอำเภอ หรือเลือกหมวดอื่น") + (state.q || state.cat || state.district ? "" : "<p>ตอนนี้ยังไม่มี ASP ที่ได้รับการยืนยันในระบบ</p>");
          return;
        }
        res.innerHTML = '<p class="meta">พบ ' + r.total + " ราย · เรียงว่างก่อน แล้วราคาเบื้องต้นถูกสุด</p>" + r.items.map(function (p) { return cardHtml(p, state.cat); }).join("");
      }).catch(function (e) { if (my === seq) res.innerHTML = notice(esc(e.message), "err"); });
    }
    box.querySelector("#s-q").addEventListener("input", function (ev) {
      state.q = ev.target.value.trim(); clearTimeout(timer); timer = setTimeout(run, 400);
    });
    box.querySelector("#s-d").addEventListener("change", function (ev) { state.district = ev.target.value; run(); });
    Array.prototype.forEach.call(box.querySelectorAll("[data-cat]"), function (b) {
      b.addEventListener("click", function () {
        var id = b.getAttribute("data-cat");
        state.cat = state.cat === id ? "" : id; // กดซ้ำ = ยกเลิกหมวด
        Array.prototype.forEach.call(box.querySelectorAll("[data-cat]"), function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-cat") === state.cat ? "true" : "false"); });
        run();
      });
    });
    run();
  }

  // ---------- โปรไฟล์ ----------
  function renderProfile(box, ctx, id) {
    box.innerHTML = '<p role="status">กำลังโหลด…</p>';
    ctx.call("asp.get", { provider_id: id }).then(function (p) {
      box.innerHTML = '<a class="back-link" href="#home">‹ กลับไปค้นหา</a>' +
        '<section class="card"><h2>' + esc(p.name) + '</h2><p>' + esc(p.type) + " · " + esc(p.districts.join(", ")) + (p.subdistrict ? " (ฐาน ต." + esc(p.subdistrict) + ")" : "") + "</p>" +
        '<span class="asp-chip ' + (p.available ? "asp-chip-free" : "asp-chip-full") + '">' + (p.available ? "ว่างรับงาน" : "คิวเต็ม") + "</span>" +
        '<p class="verified">✓ ยืนยันตัวตนโดย สนง.เกษตรจังหวัดกำแพงเพชร</p>' + trainedBadge(p) + '</section>' +
        '<section class="card"><h2>ราคาเบื้องต้น</h2><p class="meta">ไม่รวมค่าเดินทาง · ASP เป็นผู้ตั้ง ราคาจริงคือราคาที่ ASP เสนอ</p>' +
        p.services.map(function (s) {
          return '<div class="price-row"><span>' + esc(s.name) + '<small>' + esc(catName(s.cat_id)) + (s.crops.length ? " · " + esc(s.crops.join(", ")) : " · ทุกพืช") + "</small></span><b>" + priceLine(s) + "</b></div>";
        }).join("") + "</section>" +
        (p.services.some(function (s) { return s.machine; }) ? '<section class="card"><h2>เครื่องจักร</h2><p>' + esc(p.services.map(function (s) { return s.machine; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).join(" · ")) + (p.machine_count ? " · รวม " + esc(p.machine_count) + " เครื่อง" : "") + "</p></section>" : "") +
        '<section class="card"><h2>พื้นที่รับงาน</h2><p>' + esc(p.districts.join(" · ")) + "</p></section>" +
        '<div class="actions"><a class="asp-btn asp-btn-primary asp-block btn-tap" href="#hire/' + esc(p.provider_id) + '">ส่งคำขอจ้าง</a><a class="asp-btn asp-btn-quiet asp-block btn-tap" href="#hiregroup/' + esc(p.provider_id) + '">จ้างรวมกลุ่ม (หลายแปลงพร้อมกัน)</a>' + (p.phone ? '<a class="asp-btn asp-btn-call asp-block btn-tap" href="tel:' + esc(p.phone) + '" data-call="' + esc(p.provider_id) + '" data-name="' + esc(p.name) + '" data-cat="' + esc(p.services[0] ? p.services[0].cat_id : "") + '">โทร ' + esc(p.phone) + "</a>" : notice("ASP รายนี้ยังไม่เปิดเบอร์ต่อสาธารณะ การส่งคำขอจ้างผ่านระบบจะเปิดใช้เร็ว ๆ นี้")) + "</div>";
    }).catch(function (e) { box.innerHTML = '<a class="back-link" href="#home">‹ กลับไปค้นหา</a>' + notice(esc(e.message), "err"); });
  }
  return { renderHome: renderHome, renderProfile: renderProfile };
})();
