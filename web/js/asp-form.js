// ฟอร์มเพิ่ม ASP ทีละราย (ขั้น 1.3) — ใช้ร่วมกันทั้ง "เจ้าหน้าที่กรอกให้" และ "ASP สมัครเอง"
// ส่งออกเป็นแถวรูปแบบเดียวกับไฟล์นำเข้า (ASP_CSV.COLUMNS) ให้หลังบ้านตรวจชุดเดียวกัน
window.ASP_FORM = (function () {
  "use strict";
  var DISTRICTS = ["เมืองกำแพงเพชร", "ไทรงาม", "คลองลาน", "ขาณุวรลักษบุรี", "คลองขลุง", "พรานกระต่าย", "ลานกระบือ", "ทรายทองวัฒนา", "ปางศิลาทอง", "บึงสามัคคี", "โกสัมพีนคร"];
  var CATS = [["soil", "เตรียมดิน"], ["plant", "ปลูก"], ["care", "ใส่ปุ๋ย ดูแล"], ["drone", "โดรนพ่นยา"], ["harvest", "เก็บเกี่ยว"], ["haul", "ขนส่ง"], ["residue", "จัดการเศษซาก ไม่เผา"], ["lab", "ตรวจดิน ที่ปรึกษา"]];
  var UNITS = ["ไร่", "ตัน", "ชั่วโมง", "เหมาแปลง"];
  var TYPES = ["บุคคล", "กลุ่ม", "ผู้ประกอบการ"];
  var MAX_SERVICES = 10;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
  function opts(list, withBlank) {
    return (withBlank ? '<option value="">เลือก…</option>' : "") + list.map(function (o) {
      var v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(v) + '">' + esc(l) + "</option>";
    }).join("");
  }
  var uid = 0;

  function serviceHtml(n) {
    var k = "sv" + (++uid);
    return '<fieldset class="svc" data-svc><legend>บริการที่ ' + n + '</legend>' +
      '<label class="field-label" for="' + k + 'c">หมวดบริการ</label><select id="' + k + 'c" class="field s-cat">' + opts(CATS, true) + "</select>" +
      '<label class="field-label" for="' + k + 'n">ชื่อบริการ (เช่น ไถดะ ผาน 3)</label><input id="' + k + 'n" class="field s-name" type="text" maxlength="80">' +
      '<label class="field-label" for="' + k + 'p">พืชที่รับทำ (คั่นด้วย , เว้นว่าง = ทุกพืช)</label><input id="' + k + 'p" class="field s-crops" type="text" maxlength="120" placeholder="มันสำปะหลัง, ข้าวโพด">' +
      '<div class="coord-row"><div><label for="' + k + 'u">คิดราคาต่อ</label><select id="' + k + 'u" class="field s-unit">' + opts(UNITS) + "</select></div>" +
      '<div><label for="' + k + 'r">ราคา (บาท)</label><input id="' + k + 'r" class="field s-price" type="text" inputmode="decimal" placeholder="320"></div></div>' +
      '<label class="field-label" for="' + k + 'm">เครื่องจักร (ถ้ามี)</label><input id="' + k + 'm" class="field s-machine" type="text" maxlength="80" placeholder="แทรกเตอร์ 90 แรงม้า">' +
      '<label class="field-label" for="' + k + 'k">จำนวนเครื่อง</label><input id="' + k + 'k" class="field s-count" type="text" inputmode="numeric" placeholder="1"></fieldset>';
  }

  var TYPE_HINT = { "บุคคล": "รับจ้างด้วยตัวเอง", "กลุ่ม": "กลุ่ม ASP / วิสาหกิจชุมชน", "ผู้ประกอบการ": "ร้าน / บริษัท / ห้างหุ้นส่วน" };

  // box = ที่วางฟอร์ม · opts.sections = แบ่งเป็นการ์ดเลขข้อ (หน้าสมัคร) · opts.location = มีปักหมุดจุดจอด
  // return { getRows(): แถวสำหรับส่ง · check(): ข้อความผิดพลาดหรือ "" · getPoint(): {lat,lng}|null · reset() }
  function mount(box, opts) {
    opts = opts || {};
    var k = "af" + (++uid), point = null;
    function sec(n, title, hint, inner) {
      return opts.sections ? '<section class="card"><h2>' + n + ". " + title + "</h2>" + (hint ? '<p class="meta">' + hint + "</p>" : "") + inner + "</section>" : inner;
    }
    var who = '<label class="field-label" for="' + k + 'name">ชื่อ-นามสกุล หรือชื่อกลุ่ม/กิจการ</label><input id="' + k + 'name" class="field f-name" type="text" maxlength="80" autocomplete="name">' +
      '<fieldset class="svc"><legend>ประเภท</legend><div class="type-grid">' + TYPES.map(function (t) {
        return '<label class="type-opt"><input type="radio" name="' + k + 'type" class="f-type" value="' + t + '"><span><b>' + t + "</b><small>" + TYPE_HINT[t] + "</small></span></label>";
      }).join("") + "</div></fieldset>" +
      '<label class="field-label" for="' + k + 'phone">เบอร์โทรมือถือ (10 หลัก ขึ้นต้นด้วย 0)</label><input id="' + k + 'phone" class="field f-phone" type="tel" inputmode="tel" maxlength="14" autocomplete="tel" placeholder="08XXXXXXXX">';
    var area = '<fieldset class="svc"><legend>อำเภอที่ไปให้บริการ (เลือกได้หลายอำเภอ)</legend><div class="dist-grid">' + DISTRICTS.map(function (d) {
        return '<label class="check"><input type="checkbox" class="f-dist" value="' + esc(d) + '"> ' + esc(d) + "</label>";
      }).join("") + "</div></fieldset>" +
      '<label class="field-label" for="' + k + 'sub">ตำบลที่ตั้งฐาน (ถ้ามี)</label><input id="' + k + 'sub" class="field f-sub" type="text" maxlength="60">';
    var loc = opts.location ? '<div class="actions"><button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap loc-me">ใช้ตำแหน่งปัจจุบันของฉัน</button></div>' +
      '<div class="map-box" role="application" aria-label="แผนที่ปักจุดจอดเครื่อง แตะเพื่อวางหมุด"></div><div class="loc-msg" role="status" aria-live="polite"></div>' : "";
    box.innerHTML = sec(1, "ข้อมูลผู้ให้บริการ", "", who) + sec(2, "พื้นที่ให้บริการ", "", area) +
      (opts.location ? sec(3, "จุดจอดเครื่อง / ที่ตั้งกลุ่ม", "แตะแผนที่ที่จุดที่เครื่องจอดอยู่ (ไม่ต้องเป็นบ้านพัก) เกษตรกรเห็นจุดนี้เฉพาะเมื่อคุณติ๊กยินยอมแสดงท้ายหน้า ข้ามไปก่อนได้ เจ้าหน้าที่ตั้งให้ภายหลัง", loc) : "") +
      sec(opts.location ? 4 : 3, "บริการและราคา", "ราคาเบื้องต้นต่อหน่วย ไม่รวมค่าเดินทาง", '<div class="svc-list"></div><div class="actions"><button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap add-svc">+ เพิ่มบริการอีกอย่าง</button></div>');
    if (opts.location) initLocation();
    function initLocation() {
      var msg = box.querySelector(".loc-msg"), mapEl = box.querySelector(".map-box"), pk = null;
      function say(t, bad) { msg.innerHTML = t ? '<div class="notice ' + (bad ? "err" : "") + '">' + t + "</div>" : ""; }
      function pointText(pt) { return "ปักหมุดแล้ว " + pt.lat + ", " + pt.lng + " (แตะที่อื่นเพื่อย้าย)"; }
      window.ASP_MAP.picker(mapEl, { onChange: function (pt) { point = pt; say(pointText(pt)); }, onError: function (t) { say(t, true); } }).then(function (p) { pk = p; })
        .catch(function (e) { say(esc(e.message), true); });
      box.querySelector(".loc-me").addEventListener("click", function () {
        say("กำลังหาตำแหน่ง…");
        window.ASP_MAP.locate().then(function (c) { if (pk) pk.setPoint(c.lat, c.lng, true); }).catch(function (e) { say(esc(e.message), true); });
      });
    }
    var list = box.querySelector(".svc-list"), add = box.querySelector(".add-svc");
    function addSvc() {
      var n = list.children.length + 1;
      if (n > MAX_SERVICES) return;
      list.insertAdjacentHTML("beforeend", serviceHtml(n));
      if (n >= MAX_SERVICES) add.hidden = true;
    }
    add.addEventListener("click", addSvc);
    addSvc();
    function v(sel, root) { var e = (root || box).querySelector(sel); return e ? e.value.trim() : ""; }
    function vType() { var e = box.querySelector(".f-type:checked"); return e ? e.value : ""; }
    function getRows() {
      var dist = Array.prototype.map.call(box.querySelectorAll(".f-dist:checked"), function (c) { return c.value; }).join(", ");
      var rows = [];
      Array.prototype.forEach.call(list.querySelectorAll("[data-svc]"), function (s) {
        var cat = v(".s-cat", s), name = v(".s-name", s), price = v(".s-price", s);
        if (!cat && !name && !price) return; // บล็อกที่ไม่ได้กรอก ข้ามไป
        rows.push({
          "ชื่อ ASP": v(".f-name"), "ประเภท": vType(), "เบอร์โทร": v(".f-phone"), "อำเภอที่ให้บริการ": dist, "ตำบลฐาน": v(".f-sub"),
          "หมวดบริการ": cat, "ชื่อบริการ": name, "พืช": v(".s-crops", s), "หน่วยราคา": v(".s-unit", s),
          "ราคาต่อหน่วย (บาท)": price, "เครื่องจักร": v(".s-machine", s), "จำนวนเครื่อง": v(".s-count", s)
        });
      });
      return rows;
    }
    // ตรวจคร่าว ๆ ฝั่งหน้าเว็บให้แก้ได้ทันที (ฝั่งหลังบ้านตรวจจริงอีกครั้งเสมอ)
    function check() {
      if (!v(".f-name")) return "ใส่ชื่อ ASP";
      if (!vType()) return "เลือกประเภท";
      if (!/^\+?[\d\s-]{9,14}$/.test(v(".f-phone"))) return "เบอร์โทรต้องเป็นตัวเลข 10 หลัก ขึ้นต้นด้วย 0";
      if (!box.querySelector(".f-dist:checked")) return "เลือกอำเภอที่ไปให้บริการอย่างน้อย 1 อำเภอ";
      var rows = getRows();
      if (!rows.length) return "ใส่บริการอย่างน้อย 1 อย่าง";
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i], n = i + 1;
        if (!r["หมวดบริการ"]) return "บริการที่ " + n + ": เลือกหมวด";
        if (!r["ชื่อบริการ"]) return "บริการที่ " + n + ": ใส่ชื่อบริการ";
        if (!r["หน่วยราคา"]) return "บริการที่ " + n + ": เลือกหน่วยราคา";
        if (!(Number(r["ราคาต่อหน่วย (บาท)"].replace(/,/g, "")) > 0)) return "บริการที่ " + n + ": ใส่ราคาเป็นตัวเลขมากกว่า 0";
      }
      return "";
    }
    function reset() { mount(box); }
    return { getRows: getRows, check: check, reset: reset, getPoint: function () { return point; } };
  }
  return { mount: mount, DISTRICTS: DISTRICTS };
})();
