// หน้างานเจ้าหน้าที่ (ขั้น 1.2): ผูกบัญชีด้วยรหัส · นำเข้ารายชื่อ ASP · ยืนยันตัวตน · ตั้งพิกัดจุดจอด
window.ASP_STAFF = (function () {
  "use strict";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
  function $(root, sel) { return root.querySelector(sel); }
  function notice(text, cls) { return text ? '<div class="notice ' + (cls || "") + '">' + text + "</div>" : ""; }

  // box = #page · ctx = {me, call(action,payload)→Promise, onBound()}
  function render(box, ctx, part) {
    if (ctx.me && ctx.me.method === "phone") { box.innerHTML = '<section class="card"><h2>ต้องเข้าด้วย LINE หรือ Gmail</h2><p>เมนูเจ้าหน้าที่เห็นข้อมูลหลายคน จึงเข้าด้วยเบอร์โทรไม่ได้ ไปที่หน้า "บัญชี" ออกจากระบบ แล้วเข้าใหม่ด้วย LINE หรือ Gmail</p></section>'; return; }
    if (!ctx.me || !ctx.me.staff) return renderBind(box, ctx);
    renderStaff(box, ctx);
    // มาจากแจ้งเตือน: ยกส่วนที่เกี่ยวข้องขึ้นบนสุด
    var top = { issues: "#ilist", phones: "#ph-staff", providers: "#plist" }[part];
    if (top) box.prepend($(box, top).closest(".card"));
  }

  function renderBind(box, ctx) {
    box.innerHTML = '<section class="card"><h2>ผูกบัญชีเจ้าหน้าที่</h2>' +
      "<p>สำหรับเจ้าหน้าที่ สนง.เกษตร เท่านั้น ขอรหัส 8 ตัวจากผู้ดูแลระบบ แล้วกรอกด้านล่าง ผูกครั้งเดียว รหัสใช้ได้ครั้งเดียว</p></section>" +
      '<section class="card"><label class="field-label" for="bind-code">รหัสผูกบัญชี</label>' +
      '<input id="bind-code" class="field" type="text" inputmode="text" autocomplete="off" autocapitalize="characters" maxlength="16" placeholder="เช่น AB12CD34"></section>' +
      '<div id="bind-msg" role="status" aria-live="polite"></div>' +
      '<div class="actions"><button type="button" id="bind-go" class="asp-btn asp-btn-primary asp-block btn-tap">ผูกบัญชีเจ้าหน้าที่</button></div>';
    var msg = $(box, "#bind-msg"), btn = $(box, "#bind-go");
    btn.addEventListener("click", function () {
      var code = $(box, "#bind-code").value.trim();
      if (code.length < 8) { msg.innerHTML = notice("ใส่รหัสให้ครบอย่างน้อย 8 ตัว", "err"); return; }
      btn.disabled = true; msg.innerHTML = notice("กำลังตรวจรหัส…");
      ctx.call("staff.bind", { code: code }).then(function () { ctx.onBound(); }).catch(function (e) {
        btn.disabled = false; msg.innerHTML = notice(esc(e.message), "err");
      });
    });
  }

  function renderStaff(box, ctx) {
    devCtx = ctx;
    var CSV = window.ASP_CSV, parsed = null;
    box.innerHTML =
      '<section class="card"><h2>นำเข้ารายชื่อ ASP</h2>' +
      "<p>1 แถวในไฟล์ = 1 บริการของ 1 ASP ถ้า ASP ให้บริการหลายอย่าง ใส่หลายแถวด้วยชื่อและเบอร์เดียวกัน</p>" +
      '<div class="actions"><button type="button" id="tpl" class="asp-btn asp-btn-quiet asp-block btn-tap">ดาวน์โหลดแม่แบบ (CSV)</button>' +
      '<label class="file-pick asp-btn asp-btn-quiet asp-block btn-tap" for="file">เลือกไฟล์ .csv หรือ .xlsx</label>' +
      '<input id="file" class="sr-only" type="file" accept=".csv,.xlsx,.xls,text/csv"></div>' +
      '<div id="imp-msg" role="status" aria-live="polite"></div>' +
      '<div class="actions"><button type="button" id="imp-go" class="asp-btn asp-btn-primary asp-block btn-tap" disabled>นำเข้า</button></div></section>' +
      '<div id="imp-report"></div>' +
      '<section class="card"><h2>เพิ่ม ASP ทีละราย</h2><p>ไม่ต้องใช้ไฟล์ กรอกข้อมูลที่นี่ได้เลย (ASP สมัครเองจากหน้าแรกก็ได้ แล้วมารอให้คุณยืนยัน)</p><div id="man-form"></div>' +
      '<label class="check"><input type="checkbox" id="man-public"> ASP ยินยอมให้แสดงเบอร์โทรต่อสาธารณะ (ถามเจ้าตัวแล้ว)</label>' +
      '<div id="man-msg" role="status" aria-live="polite"></div>' +
      '<div class="actions"><button type="button" id="man-go" class="asp-btn asp-btn-quiet asp-block btn-tap">บันทึก ASP รายนี้</button></div></section>' +
      '<section class="card"><h2>ASP ที่ควรดูแล</h2><div id="wt-out"><p role="status">กำลังโหลด…</p></div></section>' +
      '<section class="card"><h2>รายงานผลการส่งเสริม ASP</h2><p class="meta">นับตามเดือนที่เกษตรกรส่งคำขอ ไม่นับงานที่ยกเลิก ไร่และมูลค่านับเฉพาะงานที่เสร็จแล้ว</p>' +
      '<label class="field-label" for="rp-from">ตั้งแต่เดือน</label><input id="rp-from" class="field" type="month"><label class="field-label" for="rp-to">ถึงเดือน</label><input id="rp-to" class="field" type="month">' +
      '<div class="actions"><button type="button" id="rp-go" class="asp-btn asp-btn-primary asp-block btn-tap">ดูรายงาน</button><button type="button" id="rp-csv" class="asp-btn asp-btn-quiet asp-block btn-tap" disabled>ดาวน์โหลดเป็นตาราง (CSV)</button></div><div id="rp-out" role="status" aria-live="polite"></div></section>' +
      '<section class="card"><h2>งานที่กำลังจะมา (พยากรณ์รายตำบล)</h2><div id="fc-out"><p role="status">กำลังโหลด…</p></div></section>' +
      '<section class="card"><h2>เรื่องที่เกษตรกรแจ้งปัญหา</h2><div id="ilist"><p role="status">กำลังโหลด…</p></div></section>' +
      '<section class="card"><h2>เบอร์โทรและ PIN ของผู้ใช้</h2><div id="ph-staff"></div></section>' +
      '<section class="card"><h2>รายชื่อ ASP ในพื้นที่ของคุณ</h2><div id="plist"><p role="status">กำลังโหลด…</p></div></section>';
    var msg = $(box, "#imp-msg"), go = $(box, "#imp-go"), rep = $(box, "#imp-report");

    $(box, "#tpl").addEventListener("click", function () {
      var url = URL.createObjectURL(new Blob([CSV.templateCsv()], { type: "text/csv;charset=utf-8" }));
      var a = document.createElement("a"); a.href = url; a.download = "แม่แบบนำเข้า-ASP.csv";
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    });

    $(box, "#file").addEventListener("change", function (ev) {
      var f = ev.target.files && ev.target.files[0];
      parsed = null; go.disabled = true; go.textContent = "นำเข้า"; rep.innerHTML = "";
      if (!f) return;
      msg.innerHTML = notice("กำลังอ่านไฟล์ " + esc(f.name) + "…");
      CSV.readFile(f).then(function (r) {
        if (r.missing.length) { msg.innerHTML = notice("ไฟล์ขาดคอลัมน์: <strong>" + r.missing.map(esc).join(", ") + "</strong> ตรวจหัวคอลัมน์ในแถวแรกให้ตรงกับแม่แบบ", "err"); return; }
        if (!r.rows.length) { msg.innerHTML = notice("ไฟล์มีแต่หัวคอลัมน์ ไม่พบแถวข้อมูล", "err"); return; }
        parsed = r.rows;
        msg.innerHTML = notice("อ่านได้ " + r.rows.length + " แถว พร้อมนำเข้า");
        go.textContent = "นำเข้า " + r.rows.length + " แถว"; go.disabled = false;
      }).catch(function (e) { msg.innerHTML = notice(esc(e.message), "err"); });
    });

    go.addEventListener("click", function () {
      if (!parsed) return;
      go.disabled = true; msg.innerHTML = notice("กำลังนำเข้า อาจใช้เวลาสักครู่ อย่าปิดหน้านี้…");
      ctx.call("providers.import", { rows: parsed }).then(function (r) {
        msg.innerHTML = ""; parsed = null; go.textContent = "นำเข้า"; $(box, "#file").value = "";
        rep.innerHTML = reportHtml(r); loadList();
      }).catch(function (e) { go.disabled = false; msg.innerHTML = notice(esc(e.message), "err"); });
    });

    var man = window.ASP_FORM.mount($(box, "#man-form")), manMsg = $(box, "#man-msg"), manGo = $(box, "#man-go");
    manGo.addEventListener("click", function () {
      var bad = man.check();
      if (bad) { manMsg.innerHTML = notice(esc(bad), "err"); return; }
      manGo.disabled = true; manMsg.innerHTML = notice("กำลังบันทึก…");
      ctx.call("providers.import", { rows: man.getRows(), show_public: $(box, "#man-public").checked }).then(function (r) {
        manGo.disabled = false;
        if (r.imported_providers + r.imported_services > 0 && !r.errors.length) {
          manMsg.innerHTML = notice("บันทึกแล้ว ASP อยู่ในรายชื่อด้านล่าง รอยืนยันตัวตน");
          man = window.ASP_FORM.mount($(box, "#man-form")); $(box, "#man-public").checked = false; loadList();
        } else if (r.skipped_duplicates && !r.errors.length) manMsg.innerHTML = notice("มี ASP และบริการนี้ในระบบแล้ว ไม่ได้บันทึกซ้ำ");
        else manMsg.innerHTML = notice(r.errors.map(function (e) { return esc(e.message); }).join("<br>") || "บันทึกไม่สำเร็จ", "err");
      }).catch(function (e) { manGo.disabled = false; manMsg.innerHTML = notice(esc(e.message), "err"); });
    });

    function loadList() {
      ctx.call("providers.list", {}).then(function (list) { $(box, "#plist").innerHTML = listHtml(list); bindList(); })
        .catch(function (e) { $(box, "#plist").innerHTML = notice(esc(e.message), "err"); });
    }

    function bindList() {
      Array.prototype.forEach.call(box.querySelectorAll("[data-verify]"), function (b) {
        b.addEventListener("click", function () {
          b.disabled = true;
          var item = b.closest(".asp-item"), pub = item.querySelector(".v-public");
          ctx.call("providers.verify", { provider_id: b.getAttribute("data-verify"), show_public: !!(pub && pub.checked) }).then(loadList).catch(function (e) { b.disabled = false; alert(e.message); });
        });
      });
      Array.prototype.forEach.call(box.querySelectorAll("[data-bind]"), function (b) {
        b.addEventListener("click", function () {
          var out = b.closest(".asp-item").querySelector(".bind-out"); b.disabled = true;
          ctx.call("providers.bindCode", { provider_id: b.getAttribute("data-bind") }).then(function (r) { b.disabled = false; out.innerHTML = window.ASP_PHONE_STAFF.codeHtml(r, 'โทรบอกรหัสนี้กับ ASP ที่เบอร์ในรายชื่อ ให้ ASP เข้าสู่ระบบ ไปที่ "บัญชี" แล้วกด "สมัครเป็น ASP" เพื่อใส่รหัส'); })
            .catch(function (e) { b.disabled = false; out.innerHTML = notice(esc(e.message), "err"); });
        });
      });
      Array.prototype.forEach.call(box.querySelectorAll(".dev-box"), bindDev);
      Array.prototype.forEach.call(box.querySelectorAll("[data-base]"), function (b) {
        b.addEventListener("click", function () {
          var id = b.getAttribute("data-base"), item = b.closest(".asp-item"), out = item.querySelector(".base-msg");
          var lat = item.querySelector(".in-lat").value.trim(), lng = item.querySelector(".in-lng").value.trim();
          b.disabled = true; out.innerHTML = "";
          ctx.call("providers.setBase", { provider_id: id, lat: lat, lng: lng }).then(loadList).catch(function (e) {
            b.disabled = false; out.innerHTML = notice(esc(e.message), "err");
          });
        });
      });
    }
    window.ASP_PHONE_STAFF.mount($(box, "#ph-staff"), ctx);
    loadList(); loadIssues(); loadForecast(); bindReport(); loadWatch();
    function loadWatch() {
      ctx.call("providers.watch", {}).then(function (r) {
        var el = $(box, "#wt-out");
        el.innerHTML = r.items.length ? '<p class="meta">ASP ที่เข้าเกณฑ์อย่างน้อย 1 ข้อ ในอำเภอของคุณ ควรโทรสอบถามหรือให้คำแนะนำ ตัวเลขนี้เป็นสัญญาณ ไม่ใช่คำตัดสิน</p>' + r.items.map(function (x) {
          return '<article class="asp-item"><h3>' + esc(x.name) + ' <span class="chip wait">' + x.reasons.length + ' ข้อ</span></h3><p class="meta">อ.' + esc(x.districts) + (x.rating_avg != null ? " · ดาวเฉลี่ย " + x.rating_avg + " (" + x.reviews + " รีวิว)" : "") + "</p><ul class=\"rep-list\">" + x.reasons.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" +
            '<div class="actions"><a class="asp-btn asp-btn-call asp-block btn-tap" href="tel:' + esc(x.phone) + '">โทรหา ' + esc(x.name) + "</a></div></article>";
        }).join("") : "<p>ตอนนี้ไม่มี ASP ในอำเภอของคุณที่เข้าเกณฑ์ที่ควรดูแล</p>";
      }).catch(function (e) { $(box, "#wt-out").innerHTML = notice(esc(e.message), "err"); });
    }
    function loadForecast() {
      ctx.call("forecast.staff", {}).then(function (f) {
        $(box, "#fc-out").innerHTML = f.items.length ? '<p class="meta">ครบอายุเก็บเกี่ยวใน ' + f.weeks + ' สัปดาห์ข้างหน้า รวมรายตำบล ตั้งแต่ ' + f.min_rai + ' ไร่ขึ้นไป</p>' + f.items.map(function (x) { return "<p><b>ต." + esc(x.subdistrict) + " อ." + esc(x.district) + "</b> · " + esc(x.crop) + " ~" + x.rai + " ไร่ · " + esc(x.harvest_from) + " ถึง " + esc(x.harvest_to) + "</p>"; }).join("") : "<p>ยังไม่มีตำบลที่เข้าเกณฑ์ในช่วงนี้</p>";
      }).catch(function (e) { $(box, "#fc-out").innerHTML = notice(esc(e.message), "err"); });
    }
    function bindReport() {
      var last = null, out = $(box, "#rp-out"), csvBtn = $(box, "#rp-csv");
      $(box, "#rp-go").addEventListener("click", function () {
        out.innerHTML = notice("กำลังสรุป…");
        ctx.call("reports.summary", { from: $(box, "#rp-from").value, to: $(box, "#rp-to").value }).then(function (r) {
          last = r; csvBtn.disabled = !r.rows.length;
          out.innerHTML = '<p>รวม <b>' + r.total.jobs + "</b> งาน · เสร็จ <b>" + r.total.done + "</b> · " + r.total.rai + " ไร่ · มูลค่า <b>" + r.total.value.toLocaleString("th-TH") + "</b> บาท</p>" +
            (r.rows.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>เดือน</th><th>อำเภอ</th><th>งาน</th><th>เสร็จ</th><th>ไร่</th><th>มูลค่า</th><th>เกษตรกร</th><th>ASP</th></tr></thead><tbody>' + r.rows.map(function (x) { return "<tr><td>" + esc(x.month) + "</td><td>" + esc(x.district) + "</td><td>" + x.jobs + "</td><td>" + x.done + "</td><td>" + x.rai + "</td><td>" + x.value.toLocaleString("th-TH") + "</td><td>" + x.farmers + "</td><td>" + x.asps + "</td></tr>"; }).join("") + "</tbody></table></div>" : "<p>ไม่มีงานในช่วงนี้</p>") + '<p class="meta">' + esc(r.note) + "</p>";
        }).catch(function (e) { out.innerHTML = notice(esc(e.message), "err"); });
      });
      csvBtn.addEventListener("click", function () {
        if (!last) return;
        var head = ["เดือน", "อำเภอ", "จำนวนงาน", "งานเสร็จ", "ไร่ที่ให้บริการ", "มูลค่าบริการ(บาท)", "รายได้ ASP(บาท)", "เกษตรกรที่ได้รับบริการ", "ASP ที่ให้บริการ", "ประหยัดเวลา(ตอบใช่)", "ตอบข้อประหยัดเวลา", "ราคาดีกว่าเดิม", "ตอบข้อราคา"];
        function q(v) { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
        var lines = [head].concat(last.rows.map(function (x) { return [x.month, x.district, x.jobs, x.done, x.rai, x.value, x.asp_income, x.farmers, x.asps, x.saved_yes, x.saved_answers, x.price_better, x.price_answers]; }));
        var url = URL.createObjectURL(new Blob(["\ufeff" + lines.map(function (r) { return r.map(q).join(","); }).join("\r\n")], { type: "text/csv;charset=utf-8" }));
        var a = document.createElement("a"); a.href = url; a.download = "รายงานผลส่งเสริม-ASP.csv"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      });
    }
    function loadIssues() {
      ctx.call("issues.list", {}).then(function (r) {
        var el = $(box, "#ilist");
        if (!r.issues.length) { el.innerHTML = "<p>ยังไม่มีเรื่องแจ้งปัญหาในพื้นที่ของคุณ</p>"; return; }
        el.innerHTML = r.issues.map(function (i) {
          return '<article class="asp-item" data-issue="' + esc(i.issue_id) + '"><h3>' + esc(i.type) + ' <span class="chip ' + (i.status === "ปิดเรื่อง" ? "ok" : "wait") + '">' + esc(i.status) + "</span></h3>" +
            "<p>" + esc(i.detail) + '</p><p class="meta">อ.' + esc(i.district) + " · ASP: " + esc(i.provider_name) + " · " + esc(i.service_name) + " · " + esc(String(i.created_at).slice(0, 10)) + (i.handled_by ? " · ดูแลโดย " + esc(i.handled_by) : "") + "</p>" +
            '<label class="field-label">เปลี่ยนสถานะ</label><select class="field is-st">' + ["ใหม่", "กำลังดำเนินการ", "ปิดเรื่อง"].map(function (x) { return "<option" + (x === i.status ? " selected" : "") + ">" + x + "</option>"; }).join("") + "</select>" +
            '<div class="actions"><button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap is-save">บันทึกสถานะ</button></div></article>';
        }).join("");
        Array.prototype.forEach.call(el.querySelectorAll(".is-save"), function (b) { b.addEventListener("click", function () {
          var a = b.closest("[data-issue]"); b.disabled = true;
          ctx.call("issues.update", { issue_id: a.getAttribute("data-issue"), status: a.querySelector(".is-st").value }).then(loadIssues).catch(function (e) { b.disabled = false; alert(e.message); });
        }); });
      }).catch(function (e) { $(box, "#ilist").innerHTML = notice(esc(e.message), "err"); });
    }
  }

  function reportHtml(r) {
    var h = '<section class="card"><h2>ผลการนำเข้า</h2><p>ASP ใหม่ <strong>' + r.imported_providers + "</strong> ราย · บริการใหม่ <strong>" + r.imported_services +
      "</strong> รายการ · ข้ามเพราะมีแล้ว " + r.skipped_duplicates + " · แถวที่มีปัญหา <strong>" + r.errors.length + "</strong> จากทั้งหมด " + r.total + " แถว" +
      (r.blank ? " (แถวว่าง " + r.blank + ")" : "") + "</p>";
    if (r.errors.length) {
      h += '<p class="rep-head">แถวที่ไม่ได้นำเข้า แก้ในไฟล์แล้วนำเข้าอีกครั้ง (แถวที่ผ่านแล้วไม่ถูกนำเข้าซ้ำ)</p><ul class="rep-list">' +
        r.errors.map(function (e) { return "<li><strong>แถว " + e.row + ":</strong> " + esc(e.message) + "</li>"; }).join("") + "</ul>";
    }
    if (r.notes.length) {
      h += '<p class="rep-head">หมายเหตุ</p><ul class="rep-list">' +
        r.notes.map(function (e) { return "<li>แถว " + e.row + ": " + esc(e.message) + "</li>"; }).join("") + "</ul>";
    }
    return h + "</section>";
  }

  function trRow(t) {
    return '<div class="tr-row"><input class="field tr-course" type="text" maxlength="120" aria-label="ชื่อหลักสูตร" placeholder="ชื่อหลักสูตร" value="' + esc(t.course) + '">' +
      '<input class="field tr-date" type="date" aria-label="วันที่อบรม" value="' + esc(t.date) + '">' +
      '<input class="field tr-org" type="text" maxlength="120" aria-label="ผู้จัด" placeholder="ผู้จัด เช่น สนง.เกษตรจังหวัด" value="' + esc(t.organizer) + '">' +
      '<button type="button" class="asp-btn asp-btn-quiet tr-del" aria-label="ลบการอบรมนี้">ลบ</button></div>';
  }
  function devHtml(p) {
    var lv = ["เริ่มต้น", "พร้อมรับงาน", "เต็มรูปแบบ"], tr = p.trainings || [];
    return '<details class="dev-box" data-pid="' + esc(p.provider_id) + '"><summary>ทะเบียนพัฒนา ASP' + (tr.length ? " · อบรมแล้ว " + tr.length + " หลักสูตร" : " · ยังไม่มีบันทึกอบรม") + '</summary>' +
      '<label class="field-label">ระดับความพร้อม</label><select class="field dev-level"><option value="">ยังไม่ประเมิน</option>' + lv.map(function (x) { return "<option" + (x === p.readiness_level ? " selected" : "") + ">" + x + "</option>"; }).join("") + "</select>" +
      '<label class="field-label">จำนวนเครื่องจักร (เครื่อง)</label><input class="field dev-mc" type="text" inputmode="numeric" value="' + esc(p.machine_count) + '">' +
      '<p class="meta">ประวัติการอบรม (มีอย่างน้อย 1 รายการ ป้าย “ผ่านการอบรมจาก สนง.เกษตร” จะขึ้นบนการ์ด ASP)</p><div class="tr-rows">' + tr.map(trRow).join("") + '</div>' +
      '<div class="actions"><button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap tr-add">+ เพิ่มการอบรม</button>' +
      '<div class="dev-msg" role="status" aria-live="polite"></div><button type="button" class="asp-btn asp-btn-primary asp-block btn-tap dev-save">บันทึกทะเบียนพัฒนา</button></div></details>';
  }
  function bindDev(d) {
    var rows = d.querySelector(".tr-rows"), msg = d.querySelector(".dev-msg");
    d.querySelector(".tr-add").addEventListener("click", function () { rows.insertAdjacentHTML("beforeend", trRow({ course: "", date: "", organizer: "" })); });
    d.addEventListener("click", function (e) { if (e.target.classList.contains("tr-del")) e.target.closest(".tr-row").remove(); });
    d.querySelector(".dev-save").addEventListener("click", function () {
      var b = this, tr = Array.prototype.map.call(rows.querySelectorAll(".tr-row"), function (r) {
        return { course: r.querySelector(".tr-course").value.trim(), date: r.querySelector(".tr-date").value, organizer: r.querySelector(".tr-org").value.trim() };
      });
      b.disabled = true; msg.innerHTML = notice("กำลังบันทึก…");
      devCtx.call("providers.develop", { provider_id: d.getAttribute("data-pid"), readiness_level: d.querySelector(".dev-level").value, machine_count: d.querySelector(".dev-mc").value.trim(), trainings: tr })
        .then(function () { b.disabled = false; msg.innerHTML = notice("บันทึกแล้ว"); d.querySelector("summary").textContent = "ทะเบียนพัฒนา ASP · " + (tr.length ? "อบรมแล้ว " + tr.length + " หลักสูตร" : "ยังไม่มีบันทึกอบรม"); })
        .catch(function (er) { b.disabled = false; msg.innerHTML = notice(esc(er.message), "err"); });
    });
  }
  var devCtx = null;

  function listHtml(list) {
    if (!list.length) return "<p>ยังไม่มี ASP ในพื้นที่ของคุณ นำเข้าไฟล์ด้านบนเพื่อเริ่มต้น</p>";
    return list.map(function (p) {
      var ok = p.status === "ใช้งาน", hasBase = p.base_lat !== "" && p.base_lat != null;
      return '<article class="asp-item"><h3>' + esc(p.name) + ' <span class="chip ' + (ok ? "ok" : "wait") + '">' + esc(p.status) + "</span></h3>" +
        "<p>" + esc(p.type) + " · โทร " + esc(p.phone) + " · " + esc(p.districts) + (p.base_subdistrict ? " (ตำบล" + esc(p.base_subdistrict) + ")" : "") + "</p>" +
        "<p>บริการ: " + (p.services.length ? p.services.map(function (s) { return esc(s.name); }).join(", ") : "ยังไม่มี") + "</p>" +
        (hasBase ? "<p>จุดจอด: " + esc(p.base_lat) + ", " + esc(p.base_lng) + "</p>" : '<p class="warn-text">ยังไม่ได้ตั้งพิกัดจุดจอด</p>') +
        '<div class="coord-row"><div><label>ละติจูด</label><input class="field in-lat" inputmode="decimal" placeholder="16.4827" value="' + (hasBase ? esc(p.base_lat) : "") + '"></div>' +
        '<div><label>ลองจิจูด</label><input class="field in-lng" inputmode="decimal" placeholder="99.5226" value="' + (hasBase ? esc(p.base_lng) : "") + '"></div></div>' +
        '<div class="base-msg" role="status" aria-live="polite"></div>' + devHtml(p) +
        '<div class="actions"><button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap" data-base="' + esc(p.provider_id) + '">บันทึกพิกัดจุดจอด</button>' +
        (p.linked ? "" : '<button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap" data-bind="' + esc(p.provider_id) + '">ออกรหัสให้ ASP ผูกบัญชี</button><div class="bind-out" role="status" aria-live="polite"></div>') +
        (ok ? "" : '<label class="check"><input type="checkbox" class="v-public"' + (p.show_public === "ใช่" ? " checked" : "") + '> ASP ยินยอมให้แสดงเบอร์โทรต่อสาธารณะ</label>' + (p.self_registered ? '<p class="meta">ASP สมัครเอง ตรวจชื่อ เบอร์ และบริการก่อนกดยืนยัน</p>' : "") +
        '<button type="button" class="asp-btn asp-btn-primary asp-block btn-tap" data-verify="' + esc(p.provider_id) + '">ยืนยันตัวตน ASP รายนี้</button>') + "</div></article>";
    }).join("");
  }

  return { render: render };
})();
