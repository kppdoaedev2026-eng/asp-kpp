// หน้างานเจ้าหน้าที่ (ขั้น 1.2): ผูกบัญชีด้วยรหัส · นำเข้ารายชื่อ ASP · ยืนยันตัวตน · ตั้งพิกัดจุดจอด
window.ASP_STAFF = (function () {
  "use strict";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
  function $(root, sel) { return root.querySelector(sel); }
  function notice(text, cls) { return text ? '<div class="notice ' + (cls || "") + '">' + text + "</div>" : ""; }

  // box = #page · ctx = {me, call(action,payload)→Promise, onBound()}
  function render(box, ctx) {
    if (!ctx.me || !ctx.me.staff) return renderBind(box, ctx);
    renderStaff(box, ctx);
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
    loadList();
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
        '<div class="base-msg" role="status" aria-live="polite"></div>' +
        '<div class="actions"><button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap" data-base="' + esc(p.provider_id) + '">บันทึกพิกัดจุดจอด</button>' +
        (ok ? "" : '<label class="check"><input type="checkbox" class="v-public"' + (p.show_public === "ใช่" ? " checked" : "") + '> ASP ยินยอมให้แสดงเบอร์โทรต่อสาธารณะ</label>' + (p.self_registered ? '<p class="meta">ASP สมัครเอง ตรวจชื่อ เบอร์ และบริการก่อนกดยืนยัน</p>' : "") +
        '<button type="button" class="asp-btn asp-btn-primary asp-block btn-tap" data-verify="' + esc(p.provider_id) + '">ยืนยันตัวตน ASP รายนี้</button>') + "</div></article>";
    }).join("");
  }

  return { render: render };
})();
