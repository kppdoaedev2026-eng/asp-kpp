// หน้าแรกค้นหา · รายการ ASP · โปรไฟล์ ASP (ขั้น 1.3) — แสดงเฉพาะ ASP ที่เจ้าหน้าที่ยืนยันแล้ว
// ยังไม่มีแปลงเกษตรกร จึงยังไม่คำนวณ "ราคารวมถึงแปลง" แสดงราคาเบื้องต้นพร้อมข้อความ "ยังไม่รวมค่าเดินทาง"
window.ASP_SEARCH = (function () {
  "use strict";
  var CATS = [
    ["soil", "เตรียมดิน", '<circle cx="7" cy="16" r="4"/><circle cx="18" cy="18" r="2"/><path d="M4 12V7h7l2 6h6v3M11 16h5"/>'],
    ["plant", "ปลูก", '<path d="M12 21v-9M12 14c0-4-3-6-8-6 0 4 3 6 8 6zM12 11c0-4 3-6 8-6 0 4-3 6-8 6z"/>'],
    ["care", "ใส่ปุ๋ย", '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>'],
    ["drone", "โดรนพ่นยา", '<circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="6" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="M7 8l10 8M17 8L7 16"/>'],
    ["harvest", "เก็บเกี่ยว", '<path d="M12 21V8M12 8c-2-1-2-4 0-5 2 1 2 4 0 5zM12 13c-3 0-4-2-4-4 3 0 4 2 4 4zM12 13c3 0 4-2 4-4-3 0-4 2-4 4zM12 18c-3 0-4-2-4-4 3 0 4 2 4 4zM12 18c3 0 4-2 4-4-3 0-4 2-4 4z"/>'],
    ["haul", "ขนส่ง", '<path d="M3 6h11v10H3zM14 9h4l3 4v3h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>'],
    ["residue", "เศษซาก", '<path d="M5 19c0-9 5-14 14-14 0 9-5 14-14 14zM5 19l8-8"/>'],
    ["lab", "ตรวจดิน", '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8"/>']
  ];
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
  function notice(t, c) { return t ? '<div class="notice ' + (c || "") + '">' + t + "</div>" : ""; }
  function baht(n) { return Number(n).toLocaleString("th-TH"); }
  function catName(id) { for (var i = 0; i < CATS.length; i++) if (CATS[i][0] === id) return CATS[i][1]; return ""; }
  function priceLine(s) { return s.price == null ? "ราคาตามตกลง" : baht(s.price) + " บาท/" + esc(s.unit); }

  function svgIcon(d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; }
  var I_CALL = svgIcon('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>');
  var I_FIND = svgIcon('<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>'), I_PIN = svgIcon('<path d="M12 21c5-5 7-8 7-11a7 7 0 0 0-14 0c0 3 2 6 7 11z"/><circle cx="12" cy="10" r="2.5"/>');
  // ตัวอักษรแทนรูป: พยัญชนะหรือตัวอังกฤษตัวแรกของชื่อ (ข้ามสระหน้าและป้ายในวงเล็บ)
  function initial(name) { var m = /[ก-ฮA-Za-z]/.exec(String(name).replace(/\[[^\]]*\]/g, "")); return m ? m[0] : "A"; }

  // ปุ่มโทร: ใช้ได้เฉพาะ ASP ที่ยินยอมแสดงเบอร์ (หลังบ้านส่ง phone มาเฉพาะรายนั้น)
  function actsHtml(p, cat) {
    var call = p.phone ? '<a class="asp-btn asp-btn-call btn-tap" href="tel:' + esc(p.phone) + '" aria-label="โทรหา ' + esc(p.name) + '" data-call="' + esc(p.provider_id) + '" data-name="' + esc(p.name) + '" data-cat="' + esc(cat || (p.services[0] && p.services[0].cat_id) || "") + '">' + I_CALL + "โทร</a>" : "";
    return '<div class="acts' + (call ? "" : " one") + '">' + call + '<a class="asp-btn asp-btn-quiet btn-tap" href="#hire/' + esc(p.provider_id) + '" aria-label="ขอจ้าง ' + esc(p.name) + '">ขอจ้าง</a></div>';
  }

  function trainedBadge(p) { return p.trained ? ' <span class="asp-chip asp-chip-trained">ผ่านการอบรมจาก สนง.เกษตร</span>' : ""; }

  function cardHtml(p, cat) {
    var shown = p.services.slice(0, 2), first = shown[0];
    var c = cat || (first && first.cat_id) || "soil";
    return '<article class="asp-card c-' + esc(c) + '"><div class="asp-card-top"><div class="av" aria-hidden="true">' + esc(initial(p.name)) + '</div><div><h3>' + esc(p.name) + "</h3>" +
      '<p class="meta">' + esc(p.type) + " · " + esc(p.districts.join(", ")) + "</p>" +
      '<span class="asp-chip ' + (p.available ? "asp-chip-free" : "asp-chip-full") + '">' + (p.available ? "ว่างรับงาน" : "คิวเต็ม") + "</span>" + trainedBadge(p) + "</div></div>" +
      '<div class="rate">' + shown.map(function (s) { return "<b>" + esc(s.name) + " · " + priceLine(s) + "</b>"; }).join("") +
      "<small>ราคาเบื้องต้น ไม่รวมค่าเดินทาง" + (p.phone ? " · เบอร์ " + esc(p.phone) : " · ยังไม่เปิดเบอร์ ส่งคำขอจ้างได้") + "</small></div>" +
      '<a class="see" href="#asp/' + esc(p.provider_id) + '">ดูโปรไฟล์</a>' + actsHtml(p, cat) + "</article>";
  }

  // ---------- หน้าแรก: หมวด + ค้นหา + รายการ ----------
  // ctx = {call, me}
  function renderHome(box, ctx) {
    var state = { cat: "", q: "", district: "" };
    box.innerHTML =
      '<div class="search-box">' + I_FIND + '<input id="s-q" class="field" type="search" inputmode="search" enterkeyhint="search" autocomplete="off" maxlength="40" aria-label="ค้นหาบริการ" placeholder="ค้นหา เช่น ไถ โดรนพ่นยา"></div>' +
      '<div class="cats" role="group" aria-label="เลือกหมวดบริการ">' + CATS.map(function (c) {
        return '<button type="button" class="asp-cat c-' + c[0] + '" data-cat="' + c[0] + '" aria-pressed="false"><i>' + svgIcon(c[2]) + "</i>" + '<span><span class="w">' + esc(c[1]).replace(/(พ่นยา|ดิน)$/, '</span><wbr><span class="w">$1') + "</span></span></button>";
      }).join("") + "</div>" +
      '<div id="s-todo" hidden></div>' +
      '<h2 class="sec-h" id="s-head">ASP ที่ว่างรับงาน</h2>' +
      '<div class="list-tools"><select id="s-d" class="field" aria-label="อำเภอ"><option value="">ทุกอำเภอ</option>' +
      window.ASP_FORM.DISTRICTS.map(function (d) { return '<option>' + esc(d) + "</option>"; }).join("") + '</select><button type="button" class="asp-pill" id="v-map" aria-pressed="false">ดูแผนที่</button></div>' +
      '<div id="map-panel" hidden><div class="rad-row" role="group" aria-label="รัศมีค้นหา">' + [5, 10, 20].map(function (r) { return '<button type="button" class="asp-pill" data-rad="' + r + '" aria-pressed="' + (r === 10) + '">' + r + " กม.</button>"; }).join("") + "</div>" +
      '<div class="actions"><button type="button" id="loc-me" class="asp-btn asp-btn-quiet asp-block btn-tap">ใช้ตำแหน่งของฉัน</button></div>' +
      '<div id="map-msg" role="status" aria-live="polite"></div><div id="map-el" class="map-box tall" role="application" aria-label="แผนที่ ASP ใกล้ฉัน"></div><div id="map-sel" class="sheet-sel" aria-live="polite"></div></div>' +
      '<div id="s-res" aria-live="polite"><p role="status">กำลังโหลด…</p></div>' +
      (ctx.me && ctx.me.provider ? '<a class="foot-link" href="#pricing">ราคาและค่าเคลื่อนย้ายของฉัน (สำหรับ ASP)</a>' : '<a class="foot-link" href="#register">คุณเป็นผู้ให้บริการ? สมัครเป็น ASP</a>');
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
      var vb = box.querySelector("#v-map"); vb.setAttribute("aria-pressed", String(m)); vb.textContent = m ? "ปิดแผนที่" : "ดูแผนที่";
      box.querySelector("#map-panel").hidden = !m; res.hidden = m;
      if (m && !mapView) {
        mnote("กำลังโหลดแผนที่…");
        window.ASP_MAP.view(box.querySelector("#map-el"), { onSelect: function (p, d) {
          box.querySelector("#map-sel").innerHTML = (d != null ? '<p class="meta">ห่างจากคุณ ประมาณ ' + d.toFixed(1) + " กม. (เส้นตรง)</p>" : "") + cardHtml(p, state.cat);
          box.querySelector("#map-sel").scrollIntoView({ block: "nearest", behavior: "smooth" });
        } }).then(function (v) { mapView = v; refreshMap(); }).catch(function (e) { mnote(esc(e.message), true); });
      } else refreshMap();
    }
    box.querySelector("#v-map").addEventListener("click", function () { setView(!mapOn); });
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
    loadMine(box, ctx);
  }

  // ป้ายแปลงและแถบ "มีราคารอคุณตอบ" โหลดทีหลัง โหลดไม่ได้หรือไม่มีข้อมูล = ไม่แสดง
  function loadMine(box, ctx) {
    var todo = box.querySelector("#s-todo"), name = ctx.top && ctx.top.firstElementChild;
    ctx.call("plots.list", {}).then(function (d) {
      if (!d.plots || !d.plots.length || !name || !name.isConnected) return; // ออกจากหน้านี้ไปแล้ว
      var a = document.createElement("a"), p = d.plots[0], rai = p.area && p.area.rai;
      a.className = "plot-chip"; a.href = "#plots";
      a.innerHTML = I_PIN + "<span>" + (d.plots.length > 1 ? "แปลงของคุณ " + d.plots.length + " แปลง" : esc(p.label) + (rai ? " · " + baht(rai) + " ไร่" : "")) + "</span>";
      name.replaceWith(a);
    }).catch(function () {});
    ctx.call("jobs.mine", {}).then(function (d) {
      var wait = (d.jobs || []).filter(function (j) { return j.status === "เสนอราคา" && j.quote; }), j = wait[0];
      if (!j) return;
      todo.className = "todo-band"; todo.hidden = false;
      todo.innerHTML = "<div><p>" + (wait.length > 1 ? "มี " + wait.length + " ราคารอคุณตอบ" : "มีราคารอคุณตอบ") + "</p><b>" + esc(j.service_name) + (j.plot_label ? " " + esc(j.plot_label) : "") + '</b></div><a class="asp-btn asp-btn-repeat btn-tap" href="#jobs">ดูราคา</a>';
    }).catch(function () {});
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
