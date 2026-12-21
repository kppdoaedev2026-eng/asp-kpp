// ASP สมัครเอง (ขั้น 1.3) — ยอมรับความยินยอมของ ASP → กรอกข้อมูล → รอเจ้าหน้าที่ยืนยัน
// ข้อความร่างทั่วไป รอหน่วยงานตรวจก่อนใช้จริง · เปลี่ยน VERSION เมื่อแก้ ต้องตรงกับ ASP_CONSENT_VERSION ใน gas/Providers.gs
window.ASP_REGISTER = (function () {
  "use strict";
  var VERSION = "2569-12-asp-v1";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
  function notice(t, c) { return t ? '<div class="notice ' + (c || "") + '">' + t + "</div>" : ""; }

  function render(box, ctx) {
    var p = ctx.me && ctx.me.provider;
    if (p) {
      box.innerHTML = '<section class="card"><h2>' + esc(p.name) + '</h2><p>' + (p.status === "ใช้งาน"
        ? "ได้รับการยืนยันจาก สนง.เกษตรแล้ว เกษตรกรค้นหาและเห็นคุณได้"
        : "สมัครแล้ว กำลังรอเจ้าหน้าที่ สนง.เกษตรตรวจและยืนยัน ยังไม่แสดงให้เกษตรกรเห็น") + "</p></section>";
      return;
    }
    box.innerHTML =
      '<section class="card"><h2>สมัครเป็นผู้ให้บริการ (ASP)</h2><p>กรอกข้อมูลบริการและราคา เจ้าหน้าที่ สนง.เกษตรจังหวัดกำแพงเพชรจะตรวจและยืนยันก่อนแสดงให้เกษตรกรเห็น ฟรี ไม่มีค่าสมัคร</p></section>' +
      '<section class="card consent"><h2>ข้อมูลของคุณที่จะแสดง</h2><ul>' +
      "<li>ชื่อ ประเภท อำเภอที่ให้บริการ บริการ ราคา และเครื่องจักร จะแสดงให้เกษตรกรเห็นหลังเจ้าหน้าที่ยืนยัน</li>" +
      "<li>เบอร์โทรแสดงต่อสาธารณะเฉพาะเมื่อคุณติ๊กยินยอมด้านล่าง ถ้าไม่ติ๊ก เกษตรกรจะเห็นเฉพาะคุณเมื่อคุณรับงานผ่านระบบ</li>" +
      "<li>เก็บข้อมูลตลอดเวลาที่คุณเป็น ASP ในระบบ ขอแก้ไขหรือลบได้โดยแจ้งเจ้าหน้าที่ สนง.เกษตร ไม่ขายข้อมูลให้บุคคลภายนอก</li></ul></section>" +
      '<section class="card"><div id="reg-form"></div></section>' +
      '<section class="card"><label class="check"><input type="checkbox" id="reg-public"> ยินยอมให้แสดงเบอร์โทรของฉันต่อสาธารณะ (ช่วยให้เกษตรกรโทรหาได้เลย)</label>' +
      '<label class="check"><input type="checkbox" id="reg-accept"> ฉันอ่านและยอมรับการเก็บและใช้ข้อมูลข้างต้น</label></section>' +
      '<div id="reg-msg" role="status" aria-live="polite"></div>' +
      '<div class="actions"><button type="button" id="reg-go" class="asp-btn asp-btn-primary asp-block btn-tap">ส่งใบสมัคร</button></div>';
    var form = window.ASP_FORM.mount(box.querySelector("#reg-form")), msg = box.querySelector("#reg-msg"), go = box.querySelector("#reg-go");
    go.addEventListener("click", function () {
      var bad = form.check();
      if (bad) { msg.innerHTML = notice(esc(bad), "err"); return; }
      if (!box.querySelector("#reg-accept").checked) { msg.innerHTML = notice("ติ๊กยอมรับก่อนส่งใบสมัคร", "err"); return; }
      go.disabled = true; msg.innerHTML = notice("กำลังส่งใบสมัคร…");
      ctx.call("provider.register", { accept: true, version: VERSION, show_public: box.querySelector("#reg-public").checked, rows: form.getRows() }).then(function (r) {
        if (r.registered) { ctx.onDone(); return; }
        go.disabled = false;
        msg.innerHTML = notice(r.errors.map(function (e) { return esc(e.message); }).join("<br>") || "ส่งใบสมัครไม่สำเร็จ", "err");
      }).catch(function (e) { go.disabled = false; msg.innerHTML = notice(esc(e.message), "err"); });
    });
  }
  return { render: render };
})();
