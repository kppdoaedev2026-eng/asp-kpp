// ฝั่ง ASP (ขั้น 2.3): งานเข้า · เสนอราคา · เครื่องคำนวณค่าจ้าง · บันทึกงานที่ตกลงทางโทรศัพท์
// ยอดรวมที่ส่งจริงคิดที่หลังบ้านอีกครั้ง หน้านี้คำนวณเพื่อให้เห็นก่อนกดส่ง
window.ASP_INBOX = (function () {
  "use strict";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
  function notice(t, c) { return t ? '<div class="notice ' + (c || "") + '">' + t + "</div>" : ""; }
  function baht(n) { return Number(n).toLocaleString("th-TH"); }
  function num(v) { var n = parseFloat(String(v).replace(/,/g, "")); return isFinite(n) ? n : NaN; }
  function dateTh(ymd) { return ymd ? new Date(ymd + "T00:00:00Z").toLocaleDateString("th-TH", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : ""; }
  function dayTh(iso) { return iso ? new Date(iso).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit", timeZone: "Asia/Bangkok" }) : ""; }
  function todayStr(add) { return new Date(Date.now() + 7 * 3600 * 1000 + (add || 0) * 86400000).toISOString().slice(0, 10); }
  function back(href, text) { return '<a class="back-link" href="' + href + '">‹ ' + text + "</a>"; }
  function notAsp(box) { box.innerHTML = '<section class="card"><h2>สำหรับ ASP</h2><p>หน้านี้สำหรับผู้ให้บริการ (ASP) ที่ได้รับการยืนยันจากเจ้าหน้าที่แล้ว</p><div class="actions"><a class="asp-btn asp-btn-primary asp-block btn-tap" href="#home">กลับหน้าแรก</a></div></section>'; }
  function ok(ctx) { return ctx.me && ctx.me.provider && ctx.me.provider.status === "ใช้งาน"; }
  var CHIP = { "รอตอบ": "wait", "เสนอราคา": "ok", "ยืนยัน": "ok", "กำลังทำ": "ok", "เสร็จ": "ok", "ยกเลิก": "" };

  // ---------- งานเข้า ----------
  function renderInbox(box, ctx) {
    if (!ok(ctx)) return notAsp(box);
    box.innerHTML = '<p role="status">กำลังโหลด…</p>';
    ctx.call("jobs.incoming", {}).then(function (d) {
      var jobs = d.jobs, wait = jobs.filter(function (j) { return j.status === "รอตอบ" && j.crop_confirmed_at; }).length;
      var h = '<section class="card"><p>' + (wait ? "มี <b>" + wait + " คำขอ</b> รอคุณตอบ" : "ตอนนี้ไม่มีคำขอใหม่ที่รอตอบ") + '</p><div class="actions"><a class="asp-btn asp-btn-quiet asp-block btn-tap" href="#calc">คำนวณค่าจ้าง</a><a class="asp-btn asp-btn-quiet asp-block btn-tap" href="#joblog">+ บันทึกงานที่ตกลงทางโทรศัพท์</a></div></section>';
      var PAY_DAYS = 3, unpaid = jobs.filter(function (j) { return j.status === "เสร็จ" && j.pay_status !== "จ่ายแล้ว" && j.done_at && Date.now() - Date.parse(j.done_at) > PAY_DAYS * 86400000; });
      if (unpaid.length) h += '<section class="card"><h2>งานเสร็จแล้วแต่ยังไม่ได้บันทึกรับเงิน</h2><p class="meta">เสร็จมาเกิน ' + PAY_DAYS + ' วัน ถ้าได้รับเงินแล้ว กดบันทึกไว้ ระบบจะได้สรุปรายได้ของคุณถูกต้อง</p>' + unpaid.map(function (j) {
        return '<p><b>' + esc(j.service_name) + " " + esc(j.area_rai) + ' ไร่</b> · เสร็จ ' + esc(dayTh(j.done_at)) + (j.agreed_total != null ? " · " + baht(j.agreed_total) + " บาท" : "") + '</p><button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap" data-paid="' + esc(j.job_id) + '">รับเงินแล้ว (บันทึก)</button>';
      }).join("") + '<div role="status" id="pay-msg"></div></section>';
      jobs.forEach(function (j) {
        h += '<a class="card job-link" href="#inbox/' + esc(j.job_id) + '"><h3>' + esc(j.service_name) + " " + esc(j.area_rai) + ' ไร่ <span class="chip ' + (CHIP[j.status] || "") + '">' + esc(j.status === "รอตอบ" && !j.crop_confirmed_at ? "รอยืนยันพืช" : j.status) + "</span></h3>" +
          "<p>" + esc(j.crop) + (j.subdistrict ? " · ต." + esc(j.subdistrict) : "") + (j.km != null ? " · ~" + j.km + " กม." : "") + "</p><p>ต้องการ " + esc(dateTh(j.wanted_date)) + " · ส่งมา " + esc(dayTh(j.requested_at)) + "</p>" +
          '<p class="meta">แตะเพื่อดูรายละเอียด' + (j.status === "รอตอบ" && j.crop_confirmed_at ? "และเสนอราคา" : "") + " ›</p></a>";
      });
      if (!jobs.length) h += '<section class="card"><p>เมื่อเกษตรกรส่งคำขอจ้าง จะขึ้นที่นี่</p></section>';
      box.innerHTML = h;
      Array.prototype.forEach.call(box.querySelectorAll("[data-paid]"), function (b) {
        b.addEventListener("click", function () {
          b.disabled = true;
          ctx.call("jobs.paid", { job_id: b.getAttribute("data-paid") }).then(function () { renderInbox(box, ctx); })
            .catch(function (e) { b.disabled = false; box.querySelector("#pay-msg").innerHTML = notice(esc(e.message), "err"); });
        });
      });
      ctx.call("forecast.get", {}).then(function (f) {
        if (!f.items.length) return;
        box.insertAdjacentHTML("beforeend", '<section class="card"><h2>งานที่กำลังจะมา</h2><p class="meta">พื้นที่ในอำเภอของคุณที่จะครบอายุเก็บเกี่ยวใน ' + f.weeks + ' สัปดาห์ข้างหน้า (รวมรายตำบล ตั้งแต่ ' + f.min_rai + ' ไร่ขึ้นไป ไม่มีข้อมูลรายแปลง)</p>' +
          f.items.map(function (x) { return '<p><b>ต.' + esc(x.subdistrict) + " อ." + esc(x.district) + "</b> · " + esc(x.crop) + " ~" + baht(x.rai) + " ไร่ · เก็บเกี่ยว " + esc(dateTh(x.harvest_from)) + (x.harvest_to !== x.harvest_from ? " – " + esc(dateTh(x.harvest_to)) : "") + "</p>"; }).join("") + "</section>");
      }).catch(function () {});
    }).catch(function (e) { box.innerHTML = notice(esc(e.message), "err"); });
  }

  // ---------- รายละเอียดคำขอ + เสนอราคา ----------
  function renderJob(box, ctx, id) {
    if (!ok(ctx)) return notAsp(box);
    box.innerHTML = '<p role="status">กำลังโหลด…</p>';
    Promise.all([ctx.call("jobs.aspGet", { job_id: id }), ctx.call("pricing.get", {})]).then(function (r) { draw(r[0], r[1].fee); })
      .catch(function (e) { box.innerHTML = back("#inbox", "กลับงานเข้า") + notice(esc(e.message), "err"); });
    function draw(j, fee) {
      var canOffer = (j.status === "รอตอบ" || j.status === "เสนอราคา") && !!j.crop_confirmed_at;
      var needQty = j.unit && j.unit !== "ไร่" && j.unit !== "เหมาแปลง";
      var h = back("#inbox", "กลับงานเข้า") + '<section class="card"><h2>' + esc(j.service_name) + " " + esc(j.area_rai) + ' ไร่ <span class="chip ' + (CHIP[j.status] || "") + '">' + esc(j.status) + "</span></h2>" + (j.contact_unverified ? '<p><span class="chip wait">เบอร์ยังไม่ยืนยัน</span></p><p class="meta">ผู้ว่าจ้างยังไม่ได้ยืนยันเบอร์กับเจ้าหน้าที่ โทรคุยก่อนออกเดินทาง</p>' : "") +
        '<dl class="kv"><dt>พืช</dt><dd>' + esc(j.crop) + (j.crop_age_months != null ? " (อายุ ~" + j.crop_age_months + " เดือน)" : "") + "</dd>" +
        (j.crop_confirmed_at ? "<dt>เกษตรกรยืนยันพืชเมื่อ</dt><dd>" + esc(dayTh(j.crop_confirmed_at)) + "</dd>" : "") +
        "<dt>วันที่ต้องการ</dt><dd>" + esc(dateTh(j.wanted_date)) + "</dd><dt>ที่ตั้งแปลง</dt><dd>" + (j.subdistrict ? "ต." + esc(j.subdistrict) + " อ." + esc(j.district) : "-") + (j.km != null ? " · ~" + j.km + " กม." : "") + "</dd>" +
        (j.note ? "<dt>หมายเหตุ</dt><dd>“" + esc(j.note) + "”</dd>" : "") + (j.revealed ? "<dt>ผู้ว่าจ้าง</dt><dd>" + esc(j.farmer_name) + "</dd>" : "") + "</dl>";
      if (j.revealed) {
        h += '<div class="actions">' + (j.phone ? '<a class="asp-btn asp-btn-call asp-block btn-tap" href="tel:' + esc(j.phone) + '">โทรหา ' + esc(j.farmer_name || "ผู้ว่าจ้าง") + "</a>" : "") +
          (j.lat != null ? '<a class="asp-btn asp-btn-quiet asp-block btn-tap" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + j.lat + "," + j.lng + '">นำทางไปแปลง</a>' : "") + "</div>";
      } else h += '<p class="meta">เบอร์โทรและตำแหน่งแปลงจะแสดงหลังเกษตรกรกดยืนยันจ้าง</p>';
      h += "</section>";
      if (j.crop_mismatch && !j.crop_confirmed_at) h += notice("คุณแจ้งว่าพืชไม่ตรง รอเกษตรกรยืนยันพืชใหม่ก่อน จึงจะเสนอราคาได้", "warn");
      if (canOffer && j.group_count > 1) h += notice('งานนี้เป็นการจ้างรวมกลุ่ม ' + j.group_count + ' แปลง ติ๊กด้านล่างเพื่อเสนอราคาทั้งกลุ่มพร้อมกัน ระบบแบ่งค่าเคลื่อนย้ายและส่วนลดตามไร่ให้');
      if (canOffer) {
        h += '<section class="card"><h3>เสนอราคา</h3><p class="meta">' + (j.estimate_total != null ? "ราคาประมาณที่เกษตรกรเห็น " + baht(j.estimate_total) + " บาท" : "") + "</p>" +
          '<label class="field-label" for="of-price">ราคาต่อ' + esc(j.unit || "หน่วย") + ' (บาท)</label><input id="of-price" class="field" inputmode="decimal" value="' + esc(j.unit_price) + '">' +
          (needQty ? '<label class="field-label" for="of-qty">จำนวน' + esc(j.unit) + '</label><input id="of-qty" class="field" inputmode="decimal">' : "") +
          '<label class="field-label" for="of-travel">ค่าเคลื่อนย้าย (บาท)</label><input id="of-travel" class="field" inputmode="decimal" value="' + esc(j.travel_fee == null ? 0 : j.travel_fee) + '">' + (j.travel_fee == null ? '<p class="meta">แปลงอยู่นอกระยะที่คุณตั้งไว้ ใส่ค่าเคลื่อนย้ายที่ตกลงกัน</p>' : "") +
          '<label class="field-label" for="of-disc">ส่วนลด (บาท ถ้ามี)</label><input id="of-disc" class="field" inputmode="decimal" value="' + esc(j.discount || 0) + '"><div id="of-sum"></div>' +
          (j.group_count > 1 ? '<label class="check"><input type="checkbox" id="of-group" checked> เสนอราคาทั้งกลุ่ม ' + j.group_count + ' แปลง (ค่าเคลื่อนย้ายและส่วนลดที่กรอกคือยอดรวมทั้งกลุ่ม จำนวนหน่วยก็รวมทั้งกลุ่ม)</label>' : "") + '<div id="of-msg" role="status" aria-live="polite"></div><div class="actions"><button type="button" id="of-send" class="asp-btn asp-btn-primary asp-block btn-tap">ส่งราคา</button></div></section>';
      }
      if (j.status === "เสนอราคา" && j.quote_expires_at) h += '<p class="meta">ราคาที่คุณเสนอใช้ได้ถึง ' + esc(dateTh(String(j.quote_expires_at).slice(0, 10))) + ' ถ้าเกษตรกรไม่ยืนยัน ระบบยกเลิกให้อัตโนมัติ</p>';
      if (j.status === "ยกเลิก" && j.cancel_reason) h += notice(esc(j.cancel_reason));
      var life = "";
      if (j.status === "ยืนยัน") life += '<div class="actions"><button type="button" id="lf-start" class="asp-btn asp-btn-primary asp-block btn-tap">เริ่มงาน</button></div>';
      if (j.status === "กำลังทำ") life += '<label class="field-label" for="lf-total">ยอดที่ได้จริง (บาท) ถ้าต่างจากที่เสนอ</label><input id="lf-total" class="field" inputmode="decimal" placeholder="' + esc(j.agreed_total == null ? "" : j.agreed_total) + '"><div class="actions"><button type="button" id="lf-finish" class="asp-btn asp-btn-primary asp-block btn-tap">งานเสร็จแล้ว</button></div>';
      if ((j.status === "กำลังทำ" || j.status === "เสร็จ") && j.pay_status !== "จ่ายแล้ว") life += '<div class="actions"><button type="button" id="lf-paid" class="asp-btn asp-btn-quiet asp-block btn-tap">รับเงินแล้ว</button></div><p class="meta">ระบบแค่จดว่าได้รับเงินแล้ว ไม่ได้รับโอนเงินแทนคุณ</p>';
      if (j.pay_status === "จ่ายแล้ว") life += '<p class="notice">บันทึกแล้ว: รับเงินแล้ว</p>';
      if (j.review) life += '<div class="asp-receipt"><p><b>รีวิวจากเกษตรกร ' + "★".repeat(j.review.rating) + "</b></p>" + (j.review.comment ? "<p>“" + esc(j.review.comment) + "”</p>" : "") + (j.review.reply ? '<p class="meta">คำตอบของคุณ: ' + esc(j.review.reply) + "</p>" : '<label class="field-label" for="lf-reply">ตอบรีวิว (ไม่เกิน 300 ตัวอักษร)</label><textarea id="lf-reply" class="field" maxlength="300" rows="2"></textarea><div class="actions"><button type="button" id="lf-replygo" class="asp-btn asp-btn-quiet asp-block btn-tap">ส่งคำตอบ</button></div>') + "</div>";
      if (life) h += '<section class="card"><h3>ความคืบหน้างาน</h3>' + life + '<div id="lf-msg" role="status" aria-live="polite"></div></section>';
      var more = [];
      if (["รอตอบ", "เสนอราคา", "ยืนยัน", "กำลังทำ"].indexOf(j.status) >= 0) more.push('<button type="button" id="jb-mismatch" class="asp-btn asp-btn-quiet asp-block btn-tap">พืชไม่ตรงกับที่แจ้ง</button><p class="meta">“พืชไม่ตรง” ขอให้เกษตรกรยืนยันพืชใหม่ ไม่นับเป็นการปฏิเสธงาน</p>');
      if (j.status === "รอตอบ" || j.status === "เสนอราคา") more.push('<button type="button" id="jb-decline" class="asp-btn asp-btn-quiet asp-block btn-tap">ปฏิเสธงานนี้</button>');
      if (more.length) h += '<section class="card"><div class="actions">' + more.join("") + '</div><div id="jb-msg" role="status" aria-live="polite"></div></section>';
      box.innerHTML = h;
      var sum = box.querySelector("#of-sum");
      function recalc() {
        if (!sum) return;
        var p = num(box.querySelector("#of-price").value), t = num(box.querySelector("#of-travel").value) || 0, dsc = num(box.querySelector("#of-disc").value) || 0, q = box.querySelector("#of-qty") ? num(box.querySelector("#of-qty").value) : (j.unit === "เหมาแปลง" ? 1 : Number(j.area_rai));
        if (!(p > 0) || !(q > 0)) { sum.innerHTML = ""; return; }
        var sub = Math.round(p * q) + t; if (fee.min_charge > sub) sub = fee.min_charge;
        var total = Math.max(0, sub - dsc);
        sum.innerHTML = '<div class="asp-receipt"><div class="total"><span>รวมที่เกษตรกรจะเห็น</span><b>' + baht(total) + ' บาท</b></div><p class="note">ระบบคิดยอดสุดท้ายอีกครั้งตอนส่ง' + (fee.min_charge > Math.round(p * q) + t ? " (ใช้ค่าจ้างขั้นต่ำ " + baht(fee.min_charge) + ")" : "") + "</p></div>";
        box.querySelector("#of-send").textContent = "ส่งราคา " + baht(total) + " บาท";
      }
      box.addEventListener("input", recalc); recalc();
      var send = box.querySelector("#of-send");
      if (send) send.addEventListener("click", function () {
        var m = box.querySelector("#of-msg"); send.disabled = true; m.innerHTML = notice("กำลังส่ง…");
        ctx.call(box.querySelector("#of-group") && box.querySelector("#of-group").checked ? "jobs.offerGroup" : "jobs.offer", { job_id: j.job_id, unit_price: box.querySelector("#of-price").value, travel_fee: box.querySelector("#of-travel").value, discount: box.querySelector("#of-disc").value, qty: box.querySelector("#of-qty") ? box.querySelector("#of-qty").value : "" })
          .then(function (r) { box.innerHTML = back("#inbox", "กลับงานเข้า") + '<section class="card"><h2>ส่งราคาแล้ว</h2><p>เกษตรกรจะเห็นราคา <b>' + baht(r.total) + ' บาท</b> ในหน้า “งานของฉัน” ตอนนี้ระบบแจ้งเตือนทาง LINE ยังกำลังสร้าง ถ้าต้องการให้ตอบเร็ว โทรบอกเกษตรกรอีกทาง</p><div class="actions"><a class="asp-btn asp-btn-primary asp-block btn-tap" href="#inbox">กลับงานเข้า</a></div></section>'; })
          .catch(function (e) { send.disabled = false; m.innerHTML = notice(esc(e.message), "err"); });
      });
      function twoTap(sel, action, label) {
        var b = box.querySelector(sel); if (!b) return; var armed = false;
        b.addEventListener("click", function () {
          var m = box.querySelector("#jb-msg");
          if (!armed) { armed = true; b.textContent = "กดอีกครั้งเพื่อยืนยัน: " + label; return; }
          b.disabled = true; m.innerHTML = notice("กำลังบันทึก…");
          ctx.call(action, { job_id: j.job_id }).then(function () { location.hash = "#inbox"; }).catch(function (e) { b.disabled = false; armed = false; m.innerHTML = notice(esc(e.message), "err"); });
        });
      }
      function lf(sel, action, extra) {
        var b = box.querySelector(sel); if (!b) return;
        b.addEventListener("click", function () {
          var m = box.querySelector("#lf-msg"), p = { job_id: j.job_id }; if (extra) extra(p);
          b.disabled = true; m.innerHTML = notice("กำลังบันทึก…");
          ctx.call(action, p).then(function () { renderJob(box, ctx, id); }).catch(function (e) { b.disabled = false; m.innerHTML = notice(esc(e.message), "err"); });
        });
      }
      lf("#lf-start", "jobs.start"); lf("#lf-finish", "jobs.finish", function (p) { p.final_total = box.querySelector("#lf-total").value; }); lf("#lf-paid", "jobs.paid");
      lf("#lf-replygo", "reviews.reply", function (p) { p.reply = box.querySelector("#lf-reply").value; });
      twoTap("#jb-mismatch", "jobs.cropMismatch", "พืชไม่ตรงกับที่แจ้ง"); twoTap("#jb-decline", "jobs.decline", "ปฏิเสธงานนี้");
    }
  }

  // ---------- เครื่องคำนวณค่าจ้าง ----------
  function renderCalc(box, ctx) {
    if (!ok(ctx)) return notAsp(box);
    box.innerHTML = '<p role="status">กำลังโหลด…</p>';
    ctx.call("pricing.get", {}).then(function (d) {
      if (!d.services.length) { box.innerHTML = back("#inbox", "กลับงานเข้า") + notice('ยังไม่มีบริการ ไปตั้งที่ <a href="#pricing">ราคาของฉัน</a> ก่อน'); return; }
      var h = back("#inbox", "กลับงานเข้า") + '<section class="card"><h2>คำนวณค่าจ้าง</h2><p class="meta">ใช้สูตรเดียวกับที่เกษตรกรเห็น</p><h3>1. พื้นที่</h3><div class="triple"><label>ไร่<input id="c-rai" class="field" inputmode="numeric" value="0"></label><label>งาน<input id="c-ngan" class="field" inputmode="numeric" value="0"></label><label>ตร.วา<input id="c-wa" class="field" inputmode="decimal" value="0"></label></div>' +
        '<h3>2. บริการและราคา</h3><label class="field-label" for="c-svc">บริการ</label><select id="c-svc" class="field">' + d.services.map(function (s, i) { return '<option value="' + i + '">' + esc(s.name) + " (" + esc(s.unit) + ")</option>"; }).join("") + '</select>' +
        '<label class="field-label" for="c-price">ราคาต่อหน่วย (บาท)</label><input id="c-price" class="field" inputmode="decimal"><label class="field-label" for="c-qty" id="c-qty-l" hidden>จำนวน</label><input id="c-qty" class="field" inputmode="decimal" hidden>' +
        '<h3>3. ค่าเคลื่อนย้าย</h3><label class="field-label" for="c-km">ระยะทางถึงแปลง (กม.)</label><input id="c-km" class="field" inputmode="decimal" value="0"><label class="field-label" for="c-disc">ส่วนลด (บาท ถ้ามี)</label><input id="c-disc" class="field" inputmode="decimal" value="0"></section><section class="card"><div id="c-out"></div></section>';
      box.innerHTML = h;
      function svc() { return d.services[Number(box.querySelector("#c-svc").value) || 0]; }
      function setPrice() { var s = svc(), k = Object.keys(s.prices)[0]; box.querySelector("#c-price").value = k ? s.prices[k] : ""; var q = s.unit !== "ไร่" && s.unit !== "เหมาแปลง"; box.querySelector("#c-qty").hidden = !q; box.querySelector("#c-qty-l").hidden = !q; if (q) box.querySelector("#c-qty-l").textContent = "จำนวน" + s.unit; }
      function calc() {
        var s = svc(), out = box.querySelector("#c-out"), rai = (num(box.querySelector("#c-rai").value) || 0) + (num(box.querySelector("#c-ngan").value) || 0) / 4 + (num(box.querySelector("#c-wa").value) || 0) / 400;
        var qty = s.unit === "ไร่" ? rai : s.unit === "เหมาแปลง" ? 1 : num(box.querySelector("#c-qty").value), price = num(box.querySelector("#c-price").value), km = num(box.querySelector("#c-km").value) || 0, dsc = num(box.querySelector("#c-disc").value) || 0;
        if (!(price > 0) || !(qty > 0)) { out.innerHTML = notice("ใส่พื้นที่หรือจำนวน และราคาให้ครบเพื่อดูยอด"); return; }
        var r = window.ASP_PRICE.compute({ unit: s.unit, price: price }, qty, km, d.fee), total = Math.max(0, r.total - dsc);
        out.innerHTML = '<div class="asp-receipt"><div class="row"><span>' + (s.unit === "ไร่" ? "พื้นที่ " + (Math.round(rai * 100) / 100) + " ไร่" : baht(qty) + " " + esc(s.unit)) + " × " + baht(price) + "</span><span>" + baht(r.base) + "</span></div>" +
          '<div class="row"><span>ค่าเคลื่อนย้าย ' + km + " กม.</span><span>" + (r.travel === null ? "ตามตกลง" : r.waived ? "ยกเว้น" : r.travel === 0 ? "ฟรี" : baht(r.travel)) + "</span></div>" + (r.minApplied ? '<div class="row"><span>ใช้ค่าจ้างขั้นต่ำ</span><span>' + baht(r.total) + "</span></div>" : "") +
          (dsc ? '<div class="row"><span>ส่วนลด</span><span>−' + baht(dsc) + "</span></div>" : "") + '<hr><div class="total"><span>รวมทั้งแปลง</span><b>' + (r.travel === null ? "—" : baht(total)) + " บาท</b></div></div>";
      }
      box.addEventListener("input", calc); box.querySelector("#c-svc").addEventListener("change", function () { setPrice(); calc(); }); setPrice(); calc();
    }).catch(function (e) { box.innerHTML = notice(esc(e.message), "err"); });
  }

  // ---------- บันทึกงานที่ตกลงทางโทรศัพท์ ----------
  function renderLog(box, ctx) {
    if (!ok(ctx)) return notAsp(box);
    box.innerHTML = '<p role="status">กำลังโหลด…</p>';
    ctx.call("pricing.get", {}).then(function (d) {
      box.innerHTML = back("#inbox", "กลับงานเข้า") + '<section class="card"><h2>บันทึกงานที่ตกลงทางโทรศัพท์</h2><p class="meta">จดงานที่คุยกับเกษตรกรไว้ในระบบ เพื่อเก็บประวัติและสรุปรายได้</p>' +
        '<label class="field-label" for="l-svc">บริการ</label><select id="l-svc" class="field">' + d.services.map(function (s) { return '<option value="' + esc(s.service_id) + '">' + esc(s.name) + "</option>"; }).join("") + "</select>" +
        '<label class="field-label" for="l-name">ชื่อผู้ว่าจ้าง</label><input id="l-name" class="field" maxlength="60"><label class="field-label" for="l-phone">เบอร์โทร (ถ้ามี)</label><input id="l-phone" class="field" inputmode="tel" maxlength="12">' +
        '<label class="field-label" for="l-crop">พืช</label><input id="l-crop" class="field" maxlength="40" placeholder="เช่น มันสำปะหลัง"><label class="field-label" for="l-rai">พื้นที่ (ไร่)</label><input id="l-rai" class="field" inputmode="decimal">' +
        '<label class="field-label" for="l-date">วันที่ทำงาน</label><input id="l-date" class="field" type="date" value="' + todayStr(1) + '"><label class="field-label" for="l-total">ราคาที่ตกลง (บาท)</label><input id="l-total" class="field" inputmode="decimal">' +
        '<label class="field-label" for="l-note">หมายเหตุ (ถ้ามี)</label><textarea id="l-note" class="field" rows="2" maxlength="300"></textarea><div id="l-msg" role="status" aria-live="polite"></div>' +
        '<div class="actions"><button type="button" id="l-save" class="asp-btn asp-btn-primary asp-block btn-tap">บันทึกงานนี้</button></div></section>';
      var v = function (id) { return box.querySelector(id).value.trim(); };
      box.querySelector("#l-save").addEventListener("click", function () {
        var b = this, m = box.querySelector("#l-msg"); b.disabled = true; m.innerHTML = notice("กำลังบันทึก…");
        ctx.call("jobs.log", { service_id: v("#l-svc"), customer_name: v("#l-name"), customer_phone: v("#l-phone"), crop: v("#l-crop"), area_rai: v("#l-rai"), wanted_date: v("#l-date"), agreed_total: v("#l-total"), note: v("#l-note") })
          .then(function () { location.hash = "#inbox"; }).catch(function (e) { b.disabled = false; m.innerHTML = notice(esc(e.message), "err"); });
      });
    }).catch(function (e) { box.innerHTML = notice(esc(e.message), "err"); });
  }
  return { renderInbox: renderInbox, renderJob: renderJob, renderCalc: renderCalc, renderLog: renderLog };
})();
