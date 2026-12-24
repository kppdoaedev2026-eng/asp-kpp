// แปลงของฉัน + รอบปลูก (ขั้น 2.1) · พื้นที่ที่แสดงในหน้านี้เป็นค่าประมาณระหว่างวัด ค่าจริงคำนวณซ้ำที่หลังบ้านตอนบันทึก
window.ASP_PLOTS = (function () {
  "use strict";
  var DISTRICTS = ["เมืองกำแพงเพชร", "ไทรงาม", "คลองลาน", "ขาณุวรลักษบุรี", "คลองขลุง", "พรานกระต่าย", "ลานกระบือ", "ทรายทองวัฒนา", "ปางศิลาทอง", "บึงสามัคคี", "โกสัมพีนคร"];
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
  function notice(t, c) { return t ? '<div class="notice ' + (c || "") + '">' + t + "</div>" : ""; }

  // ---------- คำนวณพื้นที่ (สูตรเดียวกับ gas/Plots.gs) ----------
  function polygonSqm(pts) {
    var n = pts.length, lat0 = 0, lng0 = 0, i;
    if (n < 3) return 0;
    for (i = 0; i < n; i++) { lat0 += pts[i][0]; lng0 += pts[i][1]; }
    lat0 /= n; lng0 /= n;
    var kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 110574, xy = [];
    for (i = 0; i < n; i++) xy.push([(pts[i][1] - lng0) * kx, (pts[i][0] - lat0) * ky]);
    var a = 0;
    for (i = 0; i < n; i++) { var j = (i + 1) % n; a += xy[i][0] * xy[j][1] - xy[j][0] * xy[i][1]; }
    return Math.abs(a) / 2;
  }
  function toRaiNganWa(sqm) {
    var wa = Math.round(sqm / 4), rai = Math.floor(wa / 400), rest = wa - rai * 400, ngan = Math.floor(rest / 100);
    return { rai: rai, ngan: ngan, wa: rest - ngan * 100 };
  }
  function areaText(sqm) {
    var a = toRaiNganWa(sqm), t = [];
    if (a.rai) t.push(a.rai.toLocaleString("th-TH") + " ไร่"); if (a.ngan) t.push(a.ngan + " งาน"); if (a.wa || !t.length) t.push(a.wa + " ตร.วา");
    return t.join(" ");
  }
  function addDays(ym, days) {
    var d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1)); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10);
  }
  function monthTh(ymd) { if (!ymd) return ""; return new Date(ymd.slice(0, 7) + "-15T00:00:00Z").toLocaleDateString("th-TH", { month: "long", year: "numeric", timeZone: "UTC" }); }

  var st = { box: null, ctx: null, data: null };

  function render(box, ctx) {
    st.box = box; st.ctx = ctx;
    box.innerHTML = '<p role="status">กำลังโหลดแปลงของคุณ…</p>';
    ctx.call("plots.list", {}).then(function (d) { st.data = d; list(); }).catch(function (e) { box.innerHTML = notice(esc(e.message), "err"); });
  }
  function reload() { render(st.box, st.ctx); }

  // ---------- รายการแปลง ----------
  function list() {
    var box = st.box, d = st.data;
    var h = '<section class="card"><p>เพิ่มแปลงครั้งเดียว ใช้ขอจ้างได้ทุกฤดู ระบบเก็บพิกัดแปลงไว้ให้เห็นเฉพาะคุณ และ ASP ที่คุณเลือกจ้างเท่านั้น</p></section>';
    if (!d.plots.length) h += '<section class="card"><p>ยังไม่มีแปลง กดปุ่มด้านล่างเพื่อเพิ่มแปลงแรก</p></section>';
    d.plots.forEach(function (p, i) {
      var c = p.current;
      h += '<section class="card plot-card" data-i="' + i + '"><h3>' + esc(p.label) + ' <span class="chip ' + (p.area_confirmed ? "ok" : "wait") + '">' + (p.area_confirmed ? "ยืนยันพื้นที่แล้ว" : "ยังไม่ยืนยันพื้นที่") + "</span></h3>" +
        "<p>ต." + esc(p.subdistrict) + " อ." + esc(p.district) + "</p><p><b>" + esc(areaText(p.area_sqm)) + '</b> <span class="meta">(วัดแบบ' + esc(p.method) + ")</span></p>" +
        (c ? "<p>กำลังปลูก: <b>" + esc(c.crop) + "</b>" + (c.variety ? " (" + esc(c.variety) + ")" : "") + " · ปลูก " + esc(monthTh(c.plant_month + "-15")) + (c.expected_harvest ? " · คาดเก็บเกี่ยว " + esc(monthTh(c.expected_harvest)) : "") + "</p>" : '<p class="warn-text">ยังไม่ได้บอกว่าปลูกอะไร</p>') +
        '<div class="actions"><button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap" data-act="season">' + (c ? "เปลี่ยนพืช / เริ่มรอบใหม่" : "บอกว่าปลูกอะไร") + '</button>' +
        '<button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap" data-act="edit">แก้ไขแปลง / วัดพื้นที่ใหม่</button></div>' +
        (p.seasons.length ? '<details class="dev-box"><summary>ประวัติการปลูก (' + p.seasons.length + " รอบ)</summary>" + p.seasons.map(function (s) {
          return '<p class="meta">' + esc(monthTh(s.plant_month + "-15")) + " · " + esc(s.crop) + (s.variety ? " (" + esc(s.variety) + ")" : "") + " · " + esc(s.area_rai) + " ไร่ · " + esc(s.status) + "</p>";
        }).join("") + "</details>" : "") + "</section>";
    });
    h += '<div class="actions"><button type="button" id="pl-add" class="asp-btn asp-btn-primary asp-block btn-tap">+ เพิ่มแปลง</button></div>';
    box.innerHTML = h;
    box.querySelector("#pl-add").addEventListener("click", function () { form(null); });
    Array.prototype.forEach.call(box.querySelectorAll(".plot-card [data-act]"), function (b) {
      b.addEventListener("click", function () {
        var p = d.plots[Number(b.closest(".plot-card").getAttribute("data-i"))];
        if (b.getAttribute("data-act") === "edit") form(p); else seasonForm(p);
      });
    });
  }

  // ---------- ฟอร์มแปลง + วัดพื้นที่ 3 วิธี ----------
  function form(p) {
    var box = st.box, method = p ? p.method : "แตะมุม", drawer = null, picker = null, watch = null, pin = p && p.method === "กรอกเอง" ? { lat: p.lat, lng: p.lng } : null;
    var rnw = p ? toRaiNganWa(p.area_sqm) : { rai: "", ngan: "", wa: "" };
    box.innerHTML = '<section class="card"><h2>' + (p ? "แก้ไขแปลง" : "เพิ่มแปลง") + '</h2>' +
      '<label class="field-label" for="pf-label">ชื่อแปลง (ตั้งให้จำง่าย)</label><input id="pf-label" class="field" type="text" maxlength="40" placeholder="เช่น แปลงหลังบ้าน" value="' + esc(p ? p.label : "") + '">' +
      '<label class="field-label" for="pf-dist">อำเภอ</label><select id="pf-dist" class="field"><option value="">เลือกอำเภอ</option>' + DISTRICTS.map(function (x) { return "<option" + (p && p.district === x ? " selected" : "") + ">" + x + "</option>"; }).join("") + "</select>" +
      '<label class="field-label" for="pf-sub">ตำบล</label><input id="pf-sub" class="field" type="text" maxlength="40" value="' + esc(p ? p.subdistrict : "") + '">' +
      '<fieldset class="svc"><legend>วัดพื้นที่แบบไหน</legend><div class="type-grid">' + [["แตะมุม", "แตะมุมแปลงบนแผนที่ทีละจุด"], ["เดินรอบ GPS", "เดินรอบแปลงโดยถือมือถือ ระบบจดจุดให้"], ["กรอกเอง", "รู้พื้นที่อยู่แล้ว กรอกไร่-งาน-ตร.วา"]].map(function (m) {
        return '<label class="type-opt"><input type="radio" name="pf-m" value="' + m[0] + '"' + (m[0] === method ? " checked" : "") + '><span><b>' + m[0] + "</b><small>" + m[1] + "</small></span></label>";
      }).join("") + '</div></fieldset>' +
      '<div id="pf-body"></div><div id="pf-msg" role="status" aria-live="polite"></div>' +
      '<div class="actions"><button type="button" id="pf-save" class="asp-btn asp-btn-primary asp-block btn-tap">บันทึกแปลง</button><button type="button" id="pf-cancel" class="asp-btn asp-btn-quiet asp-block btn-tap">ยกเลิก</button></div></section>';
    var body = box.querySelector("#pf-body"), msg = box.querySelector("#pf-msg");
    function say(t, bad) { msg.innerHTML = notice(esc(t), bad ? "err" : ""); }
    function stopWalk() { if (watch != null) { navigator.geolocation.clearWatch(watch); watch = null; } }
    function mode() {
      stopWalk(); drawer = null; picker = null; msg.innerHTML = "";
      method = box.querySelector('input[name="pf-m"]:checked').value;
      if (method === "กรอกเอง") {
        body.innerHTML = '<p class="meta">ปักหมุดตำแหน่งแปลงบนแผนที่ แล้วกรอกพื้นที่</p><div class="map-box" id="pf-map" role="application" aria-label="แผนที่ปักหมุดแปลง"></div><div id="pf-pin" class="meta"></div>' +
          '<div class="coord-row"><div><label for="pf-rai">ไร่</label><input id="pf-rai" class="field" inputmode="numeric" value="' + rnw.rai + '"></div><div><label for="pf-ngan">งาน (0–3)</label><input id="pf-ngan" class="field" inputmode="numeric" value="' + rnw.ngan + '"></div></div>' +
          '<label for="pf-wa">ตร.วา (0–99)</label><input id="pf-wa" class="field" inputmode="numeric" value="' + rnw.wa + '">';
        window.ASP_MAP.picker(body.querySelector("#pf-map"), { satellite: true, locate: true, lat: pin ? pin.lat : undefined, lng: pin ? pin.lng : undefined,
          onChange: function (pt) { pin = pt; body.querySelector("#pf-pin").textContent = "ปักหมุดแล้ว"; }, onError: function (t) { say(t, true); } }).then(function (k) { picker = k; }).catch(function (e) { say(e.message, true); });
      } else {
        var pts = p && p.polygon && p.method === method ? p.polygon : [];
        body.innerHTML = '<p class="meta">' + (method === "แตะมุม" ? "แตะแผนที่เพื่อซูมเข้าไปหาแปลง แล้วแตะมุมแปลงไปตามแนวรอบแปลง จุดไม่ตรงมุม ลากเลื่อนได้ · จุดสีทอง = จุดแรก" : "กด “เริ่มเดิน” แล้วเดินรอบแปลงให้ครบ 1 รอบ ระบบจดจุดอัตโนมัติ (ถ้าสัญญาณ GPS ไม่ดี ใช้วิธีแตะมุมแทน)") + '</p>' +
          '<div class="map-box tall" id="pf-map" role="application" aria-label="แผนที่วัดพื้นที่แปลง"></div><p id="pf-area" class="area-live" aria-live="polite">ยังไม่มีพื้นที่</p>' +
          '<div class="actions">' + (method === "เดินรอบ GPS" ? '<button type="button" id="pf-walk" class="asp-btn asp-btn-primary asp-block btn-tap">เริ่มเดิน</button>' : "") +
          '<button type="button" id="pf-undo" class="asp-btn asp-btn-quiet asp-block btn-tap">ลบจุดล่าสุด</button><button type="button" id="pf-clear" class="asp-btn asp-btn-quiet asp-block btn-tap">ล้างแล้ววัดใหม่</button></div>';
        window.ASP_MAP.drawer(body.querySelector("#pf-map"), { points: pts, onError: function (t) { say(t, true); }, onChange: function (a) {
          var el = body.querySelector("#pf-area"); if (!el) return;
          el.textContent = !a.length ? "ยังไม่มีจุด" : a.length < 3 ? "แตะแล้ว " + a.length + " จุด (ต้องอย่างน้อย 3 จุด)" : a.length + " จุด · พื้นที่ประมาณ " + areaText(polygonSqm(a)) + (polygonSqm(a) > 16000000 ? " — ใหญ่เกินจริง ซูมแผนที่เข้าใกล้แปลงแล้วแตะมุมใหม่" : "");
        } }).then(function (dr) {
          drawer = dr;
          body.querySelector("#pf-undo").addEventListener("click", function () { dr.undo(); });
          body.querySelector("#pf-clear").addEventListener("click", function () { dr.clear(); });
          var w = body.querySelector("#pf-walk");
          if (w) w.addEventListener("click", function () {
            if (watch != null) { stopWalk(); w.textContent = "เริ่มเดินต่อ"; return; }
            if (!navigator.geolocation) { say("เครื่องนี้ใช้ GPS ไม่ได้ ใช้วิธีแตะมุมแทน", true); return; }
            msg.innerHTML = ""; w.textContent = "หยุดเดิน"; var last = null;
            watch = navigator.geolocation.watchPosition(function (pos) {
              if (pos.coords.accuracy > 30) { say("สัญญาณ GPS ยังไม่แม่น (คลาดเคลื่อน ~" + Math.round(pos.coords.accuracy) + " ม.) รอสักครู่หรือเดินออกที่โล่ง"); return; }
              msg.innerHTML = "";
              var la = pos.coords.latitude, ln = pos.coords.longitude;
              if (last && window.ASP_MAP.km(last[0], last[1], la, ln) * 1000 < 4) return; // เก็บจุดทุก ~4 ม.
              if (dr.add(la, ln, true)) last = [la, ln];
            }, function () { stopWalk(); w.textContent = "เริ่มเดิน"; say("ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง เปิดสิทธิ์ตำแหน่งในเบราว์เซอร์/LINE หรือใช้วิธีแตะมุมแทน", true); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
          });
        }).catch(function (e) { say(e.message, true); });
      }
    }
    Array.prototype.forEach.call(box.querySelectorAll('input[name="pf-m"]'), function (r) { r.addEventListener("change", mode); });
    box.querySelector("#pf-cancel").addEventListener("click", function () { stopWalk(); list(); });
    box.querySelector("#pf-save").addEventListener("click", function () {
      var btn = this, payload = { plot_id: p ? p.plot_id : "", label: box.querySelector("#pf-label").value.trim(), district: box.querySelector("#pf-dist").value, subdistrict: box.querySelector("#pf-sub").value.trim(), method: method };
      if (method === "กรอกเอง") {
        var v = function (id) { return body.querySelector(id).value.trim(); };
        payload.rai = v("#pf-rai") || "0"; payload.ngan = v("#pf-ngan") || "0"; payload.wa = v("#pf-wa") || "0";
        if (!pin) { say("ปักหมุดตำแหน่งแปลงบนแผนที่ก่อน", true); return; }
        payload.lat = pin.lat; payload.lng = pin.lng;
      } else {
        payload.polygon = drawer ? drawer.get() : [];
        if (payload.polygon.length < 3) { say("ต้องมีมุมแปลงอย่างน้อย 3 จุด", true); return; }
      }
      stopWalk(); btn.disabled = true; say("กำลังบันทึก…");
      st.ctx.call("plots.save", payload).then(function () { reload(); }).catch(function (e) { btn.disabled = false; say(e.message, true); });
    });
    mode();
  }

  // ---------- รอบปลูก / เปลี่ยนพืช ----------
  function seasonForm(p) {
    var box = st.box, crops = st.data.crops, plotRai = Math.round(p.area_sqm / 1600 * 100) / 100, now = new Date(), ym = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
    box.innerHTML = '<section class="card"><h2>บอกว่าปลูกอะไร</h2><p>' + esc(p.label) + " · " + esc(areaText(p.area_sqm)) + (p.current ? '</p><p class="meta">รอบปลูกเดิม (' + esc(p.current.crop) + ") จะถูกบันทึกเป็นประวัติ ไม่ถูกลบ" : "") + "</p>" +
      '<label class="field-label" for="sf-crop">พืช</label><select id="sf-crop" class="field">' + crops.map(function (c) { return "<option>" + esc(c.crop) + "</option>"; }).join("") + "</select>" +
      '<div id="sf-other" hidden><label class="field-label" for="sf-other-in">พิมพ์ชื่อพืช</label><input id="sf-other-in" class="field" type="text" maxlength="40"></div>' +
      '<div id="sf-var"></div>' +
      '<label class="field-label" for="sf-month">เดือนที่ปลูก</label><input id="sf-month" class="field" type="month" value="' + ym + '">' +
      '<label class="field-label" for="sf-harv">วันคาดว่าจะเก็บเกี่ยว</label><input id="sf-harv" class="field" type="date"><p id="sf-hint" class="meta"></p>' +
      '<label class="field-label" for="sf-rai">พื้นที่ปลูก (ไร่) ไม่เกิน ' + plotRai + '</label><input id="sf-rai" class="field" inputmode="decimal" value="' + plotRai + '">' +
      '<div id="sf-msg" role="status" aria-live="polite"></div><div class="actions"><button type="button" id="sf-save" class="asp-btn asp-btn-primary asp-block btn-tap">บันทึกรอบปลูก</button><button type="button" id="sf-cancel" class="asp-btn asp-btn-quiet asp-block btn-tap">ยกเลิก</button></div></section>';
    var $ = function (id) { return box.querySelector(id); }, msg = $("#sf-msg"), harvTouched = false;
    function def() { return crops.filter(function (c) { return c.crop === $("#sf-crop").value; })[0]; }
    function upd() {
      var d = def(), isOther = d.crop === "อื่น ๆ";
      $("#sf-other").hidden = !isOther;
      $("#sf-var").innerHTML = d.varieties.length ? '<label class="field-label" for="sf-variety">พันธุ์</label><select id="sf-variety" class="field"><option value="">ไม่ระบุ</option>' + d.varieties.map(function (v) { return "<option>" + esc(v) + "</option>"; }).join("") + "</select>"
        : '<label class="field-label" for="sf-variety">พันธุ์ (ถ้ามี)</label><input id="sf-variety" class="field" type="text" maxlength="40">';
      var m = $("#sf-month").value;
      if (!harvTouched) $("#sf-harv").value = d.days && /^\d{4}-\d{2}$/.test(m) ? addDays(m, d.days) : "";
      $("#sf-hint").textContent = d.days ? "ระบบคาดการณ์จากอายุเฉลี่ยประมาณ " + d.days + " วัน เป็นค่าประมาณ แก้วันที่ได้" : "พืชนี้ไม่มีอายุมาตรฐาน กรอกวันคาดว่าจะเก็บเกี่ยวเองหรือเว้นว่างก็ได้";
    }
    $("#sf-crop").addEventListener("change", function () { harvTouched = false; upd(); });
    $("#sf-month").addEventListener("change", function () { harvTouched = false; upd(); });
    $("#sf-harv").addEventListener("input", function () { harvTouched = true; });
    $("#sf-cancel").addEventListener("click", list);
    $("#sf-save").addEventListener("click", function () {
      var btn = this; btn.disabled = true; msg.innerHTML = notice("กำลังบันทึก…");
      st.ctx.call("plots.season", { plot_id: p.plot_id, crop: $("#sf-crop").value, crop_other: $("#sf-other-in").value.trim(), variety: $("#sf-variety").value.trim(), plant_month: $("#sf-month").value,
        expected_harvest: $("#sf-harv").value, area_rai: $("#sf-rai").value.trim() }).then(reload).catch(function (e) { btn.disabled = false; msg.innerHTML = notice(esc(e.message), "err"); });
    });
    upd();
  }

  return { render: render, polygonSqm: polygonSqm, toRaiNganWa: toRaiNganWa, areaText: areaText, addDays: addDays };
})();
