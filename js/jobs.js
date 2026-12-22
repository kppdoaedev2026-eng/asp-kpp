// ส่งคำขอจ้าง + ยืนยันพืช (ขั้น 2.2) และรายการ "งานของฉัน" · ราคาและกฎทุกข้อตรวจซ้ำที่หลังบ้าน หน้านี้แสดงเพื่อให้เห็นก่อนส่ง
window.ASP_JOBS = (function () {
  "use strict";
  var STALE_DAYS = 120;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
  function notice(t, c) { return t ? '<div class="notice ' + (c || "") + '">' + t + "</div>" : ""; }
  function baht(n) { return Number(n).toLocaleString("th-TH"); }
  function monthTh(ymd) { return ymd ? new Date(ymd.slice(0, 7) + "-15T00:00:00Z").toLocaleDateString("th-TH", { month: "long", year: "numeric", timeZone: "UTC" }) : ""; }
  function dateTh(ymd) { return ymd ? new Date(ymd + "T00:00:00Z").toLocaleDateString("th-TH", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : ""; }
  function todayStr(add) { var d = new Date(Date.now() + 7 * 3600 * 1000 + (add || 0) * 86400000); return d.toISOString().slice(0, 10); }

  // ---------- งานของฉัน ----------
  function renderList(box, ctx) {
    box.innerHTML = '<p role="status">กำลังโหลด…</p>';
    ctx.call("jobs.mine", {}).then(function (d) {
      var h = '<section class="card"><h2>งานของฉัน</h2><p>คำขอจ้างที่คุณส่งไว้ ASP จะตอบรับหรือเสนอราคา และสถานะจะแสดงที่นี่</p></section>';
      if (!d.jobs.length) h += '<section class="card"><p>ยังไม่มีคำขอ เลือก ASP จากหน้าแรก เปิดโปรไฟล์ แล้วกด “ส่งคำขอจ้าง”</p></section>';
      d.jobs.forEach(function (j) {
        h += '<section class="card" data-job="' + esc(j.job_id) + '"><h3>' + esc(j.service_name) + " · " + esc(j.provider_name) + ' <span class="chip ' + (j.status === "รอตอบ" ? "wait" : "ok") + '">' + esc(j.status) + "</span></h3>" +
          "<p>แปลง " + esc(j.plot_label) + " · " + esc(j.crop) + " · " + esc(j.area_rai) + " ไร่</p><p>วันที่ต้องการ " + esc(dateTh(j.wanted_date)) + "</p>" +
          "<p>ราคาประมาณ " + (j.estimate_total == null ? 'ตามตกลง' : "<b>" + baht(j.estimate_total) + " บาท</b>") + (j.booked_by === "แทน" ? ' <span class="meta">(จ้างแทนผู้อื่น)</span>' : "") + "</p>";
        if (j.crop_mismatch) h += notice("ASP แจ้งว่าพืชไม่ตรงกับที่แจ้ง กรุณายืนยันพืชของแปลงนี้อีกครั้ง ASP จึงจะเสนอราคาได้", "warn");
        if (j.quote) h += '<div class="asp-receipt"><div class="row"><span>ราคาต่อหน่วยที่ ASP เสนอ</span><span>' + baht(j.quote.unit_price) + "</span></div>" + (j.quote.travel_fee != null ? '<div class="row"><span>ค่าเคลื่อนย้าย</span><span>' + baht(j.quote.travel_fee) + "</span></div>" : "") +
          (Number(j.quote.discount) ? '<div class="row"><span>ส่วนลด</span><span>−' + baht(j.quote.discount) + "</span></div>" : "") + '<hr><div class="total"><span>ASP เสนอรวม</span><b>' + baht(j.quote.total) + ' บาท</b></div></div>';
        if (j.quote) h += '<div class="actions"><button type="button" class="asp-btn asp-btn-primary asp-block btn-tap jb-confirm" data-total="' + esc(j.quote.total) + '">ยืนยันจ้าง ' + baht(j.quote.total) + ' บาท</button></div><p class="meta">กดยืนยันแล้ว ASP จะเห็นชื่อ เบอร์โทร และตำแหน่งแปลงของคุณเพื่อติดต่อนัดหมาย</p><div class="jb-cmsg" role="status" aria-live="polite"></div>';
        if (j.status === "ยืนยัน") h += notice("ยืนยันจ้างแล้ว ASP จะติดต่อกลับเพื่อนัดหมาย");
        if (j.can_recrop) h += '<div class="actions"><button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap jb-recrop">' + (j.crop_mismatch ? "ยืนยันพืชอีกครั้ง" : "ยืนยัน/เปลี่ยนพืช") + '</button></div><div class="jb-area" role="status"></div>';
        h += "</section>";
      });
      box.innerHTML = h;
      Array.prototype.forEach.call(box.querySelectorAll(".jb-confirm"), function (b) { b.addEventListener("click", function () {
        var card = b.closest("[data-job]"), m = card.querySelector(".jb-cmsg"); b.disabled = true; m.innerHTML = notice("กำลังยืนยัน…");
        ctx.call("jobs.confirm", { job_id: card.getAttribute("data-job"), total: Number(b.getAttribute("data-total")) }).then(function () { renderList(box, ctx); })
          .catch(function (e) { b.disabled = false; m.innerHTML = notice(esc(e.message), "err"); });
      }); });
      Array.prototype.forEach.call(box.querySelectorAll(".jb-recrop"), function (b) { b.addEventListener("click", function () { recrop(box, ctx, b.closest("[data-job]"), d.jobs); }); });
    }).catch(function (e) { box.innerHTML = notice(esc(e.message), "err"); });
  }

  // ยืนยัน/เปลี่ยนพืชในคำขอที่ส่งไปแล้ว (พืชเปลี่ยนหลัง ASP เสนอราคา = ASP ต้องเสนอใหม่)
  function recrop(box, ctx, card, jobs) {
    var j = jobs.filter(function (x) { return x.job_id === card.getAttribute("data-job"); })[0], area = card.querySelector(".jb-area");
    area.innerHTML = "กำลังโหลด…";
    ctx.call("plots.list", {}).then(function (r) {
      var p = r.plots.filter(function (x) { return x.plot_id === j.plot_id; })[0], cur = p && p.current;
      function finish(promise) { promise.then(function () { return ctx.call("jobs.recrop", { job_id: j.job_id, crop_confirmed: true }); }).then(function () { renderList(box, ctx); }).catch(function (e) { area.innerHTML = notice(esc(e.message), "err"); }); }
      area.innerHTML = '<div class="notice warn">' + (cur ? "แปลงนี้ปลูก <b>" + esc(cur.crop) + "</b> ตอนนี้ใช่ไหม" : "แปลงนี้ยังไม่ได้บันทึกพืช") + "</div>" +
        '<label class="field-label">หรือเปลี่ยนเป็นพืช</label><select class="field jb-crop">' + r.crops.filter(function (c) { return c.crop !== "อื่น ๆ"; }).map(function (c) { return "<option>" + esc(c.crop) + "</option>"; }).join("") + "</select>" +
        '<label class="field-label">เดือนที่ปลูก</label><input class="field jb-month" type="month" value="' + todayStr().slice(0, 7) + '"><div class="actions">' + (cur ? '<button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap jb-same">ใช่ ยังปลูก' + esc(cur.crop) + "อยู่</button>" : "") +
        '<button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap jb-new">บันทึกเป็นพืชใหม่นี้</button></div>';
      var same = area.querySelector(".jb-same"); if (same) same.addEventListener("click", function () { same.disabled = true; finish(Promise.resolve()); });
      area.querySelector(".jb-new").addEventListener("click", function () { this.disabled = true; finish(ctx.call("plots.season", { plot_id: j.plot_id, crop: area.querySelector(".jb-crop").value, plant_month: area.querySelector(".jb-month").value })); });
    }).catch(function (e) { area.innerHTML = notice(esc(e.message), "err"); });
  }

  // ---------- ฟอร์มขอจ้าง ----------
  function renderHire(box, ctx, providerId) {
    var S = { plotId: "", serviceId: "", confirmed: false, quote: null, quoteErr: "", changing: false, other: false };
    var prov = null, plots = [], crops = [];
    box.innerHTML = '<p role="status">กำลังโหลด…</p>';
    Promise.all([ctx.call("asp.get", { provider_id: providerId }), ctx.call("plots.list", {})]).then(function (r) {
      prov = r[0]; plots = r[1].plots; crops = r[1].crops; draw();
    }).catch(function (e) { box.innerHTML = '<a class="back-link" href="#home">‹ กลับไปค้นหา</a>' + notice(esc(e.message), "err"); });

    function plot() { return plots.filter(function (p) { return p.plot_id === S.plotId; })[0]; }
    function svc() { return prov.services.filter(function (s) { return s.service_id === S.serviceId; })[0]; }
    function localReasons(c) {
      var rs = [], today = todayStr();
      if (c.expected_harvest && c.expected_harvest < today) rs.push("PAST_HARVEST");
      var last = String(c.confirmed_at || c.created_at || "").slice(0, 10);
      if (last && (new Date(today) - new Date(last)) / 86400000 > STALE_DAYS) rs.push("STALE");
      return rs;
    }
    function fitsCrop(s, crop) { return !s.crops.length || s.crops.indexOf("ทุกพืช") >= 0 || s.crops.indexOf(crop) >= 0; }

    function fetchQuote() {
      S.quote = null; S.quoteErr = "";
      if (!S.plotId || !S.serviceId || !plot().current) return draw();
      var qty = box.querySelector("#hq-qty");
      ctx.call("jobs.quote", { provider_id: providerId, service_id: S.serviceId, plot_id: S.plotId, qty: qty ? qty.value : "" })
        .then(function (q) { S.quote = q; draw(); }).catch(function (e) { S.quoteErr = e.message; draw(); });
    }

    function draw() {
      var keep = { date: val("#hq-date"), note: val("#hq-note"), qty: val("#hq-qty"), other: S.other, on: val("#hq-onm"), op: val("#hq-onp"), inf: chk("#hq-inf") };
      var p = plot(), cur = p && p.current, rs = cur ? localReasons(cur) : [], s = S.serviceId ? svc() : null;
      var h = '<a class="back-link" href="#asp/' + esc(providerId) + '">‹ กลับไปโปรไฟล์ ASP</a><section class="card"><h2>ขอจ้าง ' + esc(prov.name) + '</h2><p class="meta">ตอบทีละข้อ ส่งคำขอได้เมื่อครบทุกข้อ</p></section>';
      // 1 แปลง
      h += '<section class="card"><h3>1. เลือกแปลง</h3>';
      if (!plots.length) h += '<p>ยังไม่มีแปลง</p><div class="actions"><a class="asp-btn asp-btn-primary asp-block btn-tap" href="#plots">ไปเพิ่มแปลงของฉัน</a></div>';
      else h += '<div class="type-grid">' + plots.map(function (x) {
        return '<label class="type-opt"><input type="radio" name="hq-plot" value="' + esc(x.plot_id) + '"' + (x.plot_id === S.plotId ? " checked" : "") + '><span><b>' + esc(x.label) + "</b><small>ต." + esc(x.subdistrict) + " · " + esc(window.ASP_PLOTS.areaText(x.area_sqm)) + "</small></span></label>";
      }).join("") + "</div>";
      h += "</section>";
      // 2 พืช
      h += '<section class="card"><h3>2. ตอนนี้แปลงนี้ปลูกอะไร</h3>';
      if (!p) h += '<p class="meta">เลือกแปลงก่อน</p>';
      else if (!cur || S.changing) h += cropForm(cur);
      else {
        h += "<p><b>" + esc(cur.crop) + "</b>" + (cur.variety ? " (" + esc(cur.variety) + ")" : "") + " · ปลูก " + esc(monthTh(cur.plant_month + "-15")) + (cur.expected_harvest ? " · คาดเก็บเกี่ยว " + esc(monthTh(cur.expected_harvest)) : "") + " · " + esc(cur.area_rai) + " ไร่</p>";
        if (rs.length) h += '<div class="notice warn" role="alert">' + (rs.indexOf("PAST_HARVEST") >= 0 ? "เลยวันที่คาดว่าจะเก็บเกี่ยวแล้ว " : "") + (rs.indexOf("STALE") >= 0 ? "ไม่ได้อัปเดตพืชมานานกว่า 4 เดือน " : "") + "กรุณายืนยันว่ายังปลูกอยู่ หรือบันทึกพืชใหม่</div>";
        h += S.confirmed ? '<div class="notice" role="status">✓ ยืนยันพืชแล้ว</div>' : "";
        h += '<div class="actions">' + (S.confirmed ? "" : '<button type="button" id="hq-yes" class="asp-btn asp-btn-quiet asp-block btn-tap">ใช่ ยังปลูกอยู่</button>') + '<button type="button" id="hq-change" class="asp-btn asp-btn-quiet asp-block btn-tap">เปลี่ยนพืช</button></div>';
      }
      h += "</section>";
      // 3 บริการ
      h += '<section class="card"><h3>3. เลือกบริการ</h3><div class="type-grid">' + prov.services.map(function (x) {
        var bad = cur && !fitsCrop(x, cur.crop);
        return '<label class="type-opt' + (bad ? " is-off" : "") + '"><input type="radio" name="hq-svc" value="' + esc(x.service_id) + '"' + (x.service_id === S.serviceId ? " checked" : "") + (bad ? " disabled" : "") + '><span><b>' + esc(x.name) + "</b><small>" +
          (bad ? "ไม่ทำ" + esc(cur.crop) : x.price != null ? "ราคาเริ่มต้น " + baht(x.price) + " บาท/" + esc(x.unit) : "ราคาตามตกลง") + "</small></span></label>";
      }).join("") + "</div>";
      if (s && s.unit !== "ไร่" && s.unit !== "เหมาแปลง") h += '<label class="field-label" for="hq-qty">จำนวน' + esc(s.unit) + 'ที่ต้องการ</label><input id="hq-qty" class="field" inputmode="decimal" value="' + esc(keep.qty) + '">';
      h += "</section>";
      // 4 ใบราคา
      h += '<section class="card"><h3>4. ราคาถึงแปลงของคุณ</h3>' + receipt(S.quote, S.quoteErr, !!(p && cur && s)) + "</section>";
      // 5 วันที่ / จ้างแทน / หมายเหตุ
      h += '<section class="card"><h3>5. วันที่ต้องการ</h3><label class="field-label" for="hq-date">วันที่อยากให้ไปทำงาน</label><input id="hq-date" class="field" type="date" min="' + todayStr() + '" value="' + esc(keep.date || todayStr(3)) + '">' +
        '<label class="check"><input type="checkbox" id="hq-other"' + (S.other ? " checked" : "") + '> ฉันจ้างแทนเจ้าของแปลง (เช่น พ่อแม่ เพื่อนบ้าน)</label>';
      if (S.other) h += '<label class="field-label" for="hq-onm">ชื่อเจ้าของแปลง</label><input id="hq-onm" class="field" maxlength="60" value="' + esc(keep.on) + '"><label class="field-label" for="hq-onp">เบอร์โทรเจ้าของแปลง</label><input id="hq-onp" class="field" inputmode="tel" maxlength="12" value="' + esc(keep.op) + '">' +
        '<label class="check"><input type="checkbox" id="hq-inf"' + (keep.inf ? " checked" : "") + '> ฉันแจ้งเจ้าของแปลงแล้วว่าจะส่งชื่อและเบอร์ให้ ASP ติดต่อ</label>';
      h += '<label class="field-label" for="hq-note">หมายเหตุถึง ASP (ถ้ามี)</label><textarea id="hq-note" class="field" rows="3" maxlength="300" placeholder="เช่น แปลงเข้าทางซอยข้างวัด">' + esc(keep.note) + "</textarea></section>";
      var ready = !!(p && cur && S.confirmed && s && S.quote && S.quote.estimate && !S.changing);
      h += '<div id="hq-msg" role="status" aria-live="polite"></div><div class="actions"><button type="button" id="hq-send" class="asp-btn asp-btn-primary asp-block btn-tap"' + (ready ? "" : " disabled") + '>ส่งคำขอจ้างให้ ' + esc(prov.name) + "</button>" +
        (ready ? "" : '<p class="meta">ส่งได้เมื่อ: เลือกแปลง → ยืนยันพืช → เลือกบริการ และเห็นราคาแล้ว</p>') + "</div>";
      box.innerHTML = h; bind();
    }

    function val(sel) { var e = box.querySelector(sel); return e ? e.value : ""; }
    function chk(sel) { var e = box.querySelector(sel); return !!(e && e.checked); }

    function cropForm(cur) {
      var now = new Date(), ym = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
      return '<p class="meta">' + (cur ? "รอบปลูกเดิมจะถูกเก็บเป็นประวัติ" : "บันทึกพืชของแปลงนี้") + '</p><label class="field-label" for="hc-crop">พืช</label><select id="hc-crop" class="field">' + crops.map(function (c) { return "<option>" + esc(c.crop) + "</option>"; }).join("") + "</select>" +
        '<div id="hc-oth" hidden><label class="field-label" for="hc-oth-in">ชื่อพืช</label><input id="hc-oth-in" class="field" maxlength="40"></div><label class="field-label" for="hc-month">เดือนที่ปลูก</label><input id="hc-month" class="field" type="month" value="' + ym + '">' +
        '<div id="hc-msg" role="status"></div><div class="actions"><button type="button" id="hc-save" class="asp-btn asp-btn-quiet asp-block btn-tap">บันทึกพืชนี้</button>' + (cur ? '<button type="button" id="hc-cancel" class="asp-btn asp-btn-quiet asp-block btn-tap">ยกเลิก</button>' : "") + "</div>";
    }
    function receipt(q, err, ask) {
      if (err) return notice(esc(err), "err");
      if (!ask) return '<p class="meta">เลือกแปลง ยืนยันพืช และเลือกบริการเพื่อดูราคา</p>';
      if (!q) return '<p role="status">กำลังคำนวณ…</p>';
      if (q.reasons.indexOf("MISMATCH") >= 0) return notice("บริการนี้ไม่ได้ทำ" + esc(q.season.crop) + " เลือกบริการอื่น หรือแก้พืชของแปลงถ้าบันทึกผิด", "err");
      var e = q.estimate;
      return '<div class="asp-receipt"><div class="row"><span>ราคาเบื้องต้น (' + (e.unit === "เหมาแปลง" ? "เหมาแปลง" : baht(e.qty) + " " + esc(e.unit) + " × " + baht(e.unit_price)) + ")</span><span>" + baht(e.base) + "</span></div>" +
        '<div class="row"><span>ค่าเคลื่อนย้าย' + (e.km != null ? " ~" + e.km + " กม." : "") + "</span><span>" + (e.travel_unknown ? "ยังไม่รวม" : e.travel === null ? "ตามตกลง" : e.waived ? "ยกเว้น" : e.travel === 0 ? "ฟรี" : baht(e.travel)) + "</span></div>" +
        (e.min_applied ? '<div class="row"><span>ถึงค่าจ้างขั้นต่ำ</span><span>' + baht(e.total) + "</span></div>" : "") +
        '<hr><div class="total"><span>รวมประมาณ</span><b>' + (e.out_of_range ? "ตามตกลง" : baht(e.total)) + '</b></div><p class="note">' + (e.travel_unknown ? "ASP ยังไม่ได้ปักจุดจอด จึงยังไม่รวมค่าเดินทาง · " : "") + "เป็นราคาประมาณ ราคาจริงคือราคาที่ ASP เสนอและคุณกดยืนยัน</p></div>";
    }

    function bind() {
      Array.prototype.forEach.call(box.querySelectorAll('input[name="hq-plot"]'), function (r) { r.addEventListener("change", function () { S.plotId = r.value; S.confirmed = false; S.changing = false; if (S.serviceId && !fitsCrop(svc(), (plot().current || {}).crop || "")) S.serviceId = ""; fetchQuote(); }); });
      Array.prototype.forEach.call(box.querySelectorAll('input[name="hq-svc"]'), function (r) { r.addEventListener("change", function () { S.serviceId = r.value; fetchQuote(); }); });
      var yes = box.querySelector("#hq-yes"); if (yes) yes.addEventListener("click", function () { S.confirmed = true; draw(); });
      var ch = box.querySelector("#hq-change"); if (ch) ch.addEventListener("click", function () { S.changing = true; draw(); });
      var cc = box.querySelector("#hc-cancel"); if (cc) cc.addEventListener("click", function () { S.changing = false; draw(); });
      var qty = box.querySelector("#hq-qty"); if (qty) qty.addEventListener("change", fetchQuote);
      var oth = box.querySelector("#hq-other"); if (oth) oth.addEventListener("change", function () { S.other = oth.checked; draw(); });
      var cr = box.querySelector("#hc-crop");
      if (cr) {
        cr.addEventListener("change", function () { box.querySelector("#hc-oth").hidden = cr.value !== "อื่น ๆ"; });
        box.querySelector("#hc-save").addEventListener("click", function () {
          var b = this, m = box.querySelector("#hc-msg"); b.disabled = true; m.innerHTML = notice("กำลังบันทึก…");
          ctx.call("plots.season", { plot_id: S.plotId, crop: cr.value, crop_other: box.querySelector("#hc-oth-in").value.trim(), plant_month: box.querySelector("#hc-month").value }).then(function () {
            return ctx.call("plots.list", {});
          }).then(function (r) { plots = r.plots; S.changing = false; S.confirmed = true; // บันทึกพืชใหม่ = ยืนยันพืชแล้ว
            if (S.serviceId && !fitsCrop(svc(), plot().current.crop)) S.serviceId = ""; fetchQuote(); })
            .catch(function (e) { b.disabled = false; m.innerHTML = notice(esc(e.message), "err"); });
        });
      }
      var send = box.querySelector("#hq-send");
      if (send) send.addEventListener("click", function () {
        var m = box.querySelector("#hq-msg"), p = plot(), body = { provider_id: providerId, service_id: S.serviceId, plot_id: S.plotId, season_id: p.current.season_id, crop_confirmed: true,
          wanted_date: val("#hq-date"), note: val("#hq-note").trim(), qty: val("#hq-qty") };
        if (S.other) { body.for_other = { name: val("#hq-onm").trim(), phone: val("#hq-onp").trim() }; body.owner_informed = chk("#hq-inf"); }
        send.disabled = true; m.innerHTML = notice("กำลังส่ง…");
        ctx.call("jobs.create", body).then(function (r) { done(r); }).catch(function (e) {
          send.disabled = false; m.innerHTML = notice(esc(e.message), "err");
          if (e.code === "STALE") renderHire(box, ctx, providerId);
        });
      });
    }
    function done(r) {
      var e = r.estimate;
      box.innerHTML = '<section class="card"><h2>ส่งคำขอแล้ว</h2><p>ส่งคำขอจ้างให้ <b>' + esc(prov.name) + "</b> แล้ว ราคาประมาณ " + (e.out_of_range ? "ตามตกลง" : "<b>" + baht(e.total) + " บาท</b>") + '</p>' +
        '<p class="meta">ตอนนี้ระบบแจ้งเตือนฝั่ง ASP ยังกำลังสร้าง ถ้าต้องการให้ตอบเร็ว โทรบอก ASP ได้จากหน้าโปรไฟล์</p><div class="actions"><a class="asp-btn asp-btn-primary asp-block btn-tap" href="#jobs">ดูงานของฉัน</a>' +
        '<a class="asp-btn asp-btn-quiet asp-block btn-tap" href="#home">กลับหน้าแรก</a></div></section>';
    }
  }
  return { renderList: renderList, renderHire: renderHire };
})();
