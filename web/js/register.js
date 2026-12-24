// ASP สมัครเอง (ขั้น 1.3) — ยอมรับความยินยอมของ ASP → กรอกข้อมูล → รอเจ้าหน้าที่ยืนยัน
// ข้อความร่างทั่วไป รอหน่วยงานตรวจก่อนใช้จริง · เปลี่ยน VERSION เมื่อแก้ ต้องตรงกับ ASP_CONSENT_VERSION ใน gas/Providers.gs
window.ASP_REGISTER = (function () {
  "use strict";
  var VERSION = "2569-12-asp-v1";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
  function notice(t, c) { return t ? '<div class="notice ' + (c || "") + '">' + t + "</div>" : ""; }

  var STEPS = '<ol class="steps"><li><b>กรอกข้อมูล</b> ใช้เวลาไม่ถึง 5 นาที</li><li><b>เจ้าหน้าที่ สนง.เกษตรตรวจ</b> โทรยืนยันได้ถ้าจำเป็น</li><li><b>เกษตรกรเห็นคุณ</b> หลังได้รับการยืนยัน</li></ol>';

  function summaryHtml(rows, pt, pub, form) {
    var r0 = rows[0];
    return '<section class="card"><h2>ตรวจข้อมูลก่อนส่ง</h2><dl class="sum">' +
      "<dt>ชื่อ</dt><dd>" + esc(r0["ชื่อ ASP"]) + " (" + esc(r0["ประเภท"]) + ")</dd>" +
      "<dt>เบอร์โทร</dt><dd>" + esc(r0["เบอร์โทร"]) + (pub ? " · แสดงให้เกษตรกรเห็น" : " · ไม่แสดงต่อสาธารณะ") + "</dd>" +
      "<dt>พื้นที่</dt><dd>" + esc(r0["อำเภอที่ให้บริการ"]) + (r0["ตำบลฐาน"] ? " (ฐาน ต." + esc(r0["ตำบลฐาน"]) + ")" : "") + "</dd>" +
      "<dt>จุดจอด</dt><dd>" + (pt ? "ปักหมุดแล้ว" + (pub ? " · แสดงบนแผนที่" : " · ไม่แสดงบนแผนที่") : "ยังไม่ได้ปัก (เจ้าหน้าที่ตั้งให้ภายหลัง)") + "</dd>" +
      "<dt>บริการ</dt><dd>" + rows.map(function (r) { return esc(r["ชื่อบริการ"]) + " " + esc(r["ราคาต่อหน่วย (บาท)"]) + " บาท/" + esc(r["หน่วยราคา"]); }).join("<br>") + "</dd></dl></section>";
  }

  function render(box, ctx) {
    var p = ctx.me && ctx.me.provider;
    if (p) {
      box.innerHTML = '<section class="card"><h2>' + esc(p.name) + "</h2><p>" + (p.status === "ใช้งาน"
        ? "ได้รับการยืนยันจาก สนง.เกษตรแล้ว เกษตรกรค้นหาและเห็นคุณได้"
        : "ส่งใบสมัครแล้ว กำลังรอเจ้าหน้าที่ สนง.เกษตรตรวจและยืนยัน ยังไม่แสดงให้เกษตรกรเห็น ถ้าข้อมูลไม่ครบ เจ้าหน้าที่อาจโทรหาตามเบอร์ที่ให้ไว้") + "</p></section>" + STEPS;
      return;
    }
    box.innerHTML =
      '<section class="card"><h2>สมัครเป็นผู้ให้บริการ (ASP)</h2><p>ให้เกษตรกรในกำแพงเพชรหาและเรียกใช้บริการของคุณได้ง่ายขึ้น ฟรี ไม่มีค่าสมัคร ดูแลโดย สนง.เกษตรจังหวัดกำแพงเพชร</p>' + STEPS +
      '<p class="meta">เราไม่เก็บเลขบัตรประชาชน ตรวจตัวตนด้วยเบอร์โทร บัญชี LINE และเจ้าหน้าที่</p></section>' +
      '<details class="card" id="reg-code"><summary>มีรหัส 8 หลักจากเจ้าหน้าที่แล้ว</summary><p>ใช้เมื่อเจ้าหน้าที่ใส่ข้อมูล ASP ของคุณไว้แล้ว ไม่ต้องกรอกใหม่</p><label class="field-label" for="rc-code">รหัส 8 หลัก</label><input id="rc-code" class="field" type="text" inputmode="numeric" autocomplete="off" maxlength="10"><label class="check"><input type="checkbox" id="rc-accept"> ฉันยอมรับการเก็บและใช้ข้อมูล ASP ตามหัวข้อ "ความยินยอม" ในหน้านี้</label><div id="rc-msg" role="status" aria-live="polite"></div><button type="button" id="rc-go" class="asp-btn asp-btn-quiet asp-block btn-tap">ผูกกับบัญชีนี้</button></details>' +
      '<div id="reg-form"></div>' +
      '<section class="card consent"><h2>ความยินยอม</h2><ul>' +
      "<li>เก็บและใช้ชื่อ เบอร์ ที่ตั้ง บริการ และราคา เพื่อให้เกษตรกรค้นหาและจ้างงาน และให้ สนง.เกษตรส่งเสริม ASP</li>" +
      "<li>ไม่ขายข้อมูลให้บุคคลภายนอก ขอแก้ไข ลบ หรือถอนความยินยอมได้โดยแจ้งเจ้าหน้าที่ สนง.เกษตร</li></ul>" +
      '<label class="check"><input type="checkbox" id="reg-accept"> ฉันยอมรับการเก็บและใช้ข้อมูลข้างต้น</label>' +
      '<label class="check"><input type="checkbox" id="reg-public"> ยินยอมให้แสดง <b>เบอร์โทรและจุดจอดเครื่อง</b> ต่อสาธารณะ (ช่วยให้เกษตรกรโทรหาและเห็นบนแผนที่ ถ้าไม่ติ๊ก เบอร์และจุดจอดจะไม่แสดง)</label></section>' +
      '<div id="reg-msg" role="status" aria-live="polite"></div>' +
      '<div id="reg-sum"></div>' +
      '<div class="actions" id="reg-act"><button type="button" id="reg-review" class="asp-btn asp-btn-primary asp-block btn-tap">ตรวจข้อมูลก่อนส่ง</button></div>';
    var form = window.ASP_FORM.mount(box.querySelector("#reg-form"), { sections: true, location: true });
    var msg = box.querySelector("#reg-msg"), sum = box.querySelector("#reg-sum"), act = box.querySelector("#reg-act");
    function reviewMode() {
      var bad = form.check();
      if (bad) { msg.innerHTML = notice(esc(bad), "err"); return; }
      if (!box.querySelector("#reg-accept").checked) { msg.innerHTML = notice("ติ๊กยอมรับการเก็บและใช้ข้อมูลก่อนส่งใบสมัคร", "err"); return; }
      msg.innerHTML = "";
      var pub = box.querySelector("#reg-public").checked;
      sum.innerHTML = summaryHtml(form.getRows(), form.getPoint(), pub);
      box.querySelector("#reg-form").hidden = true; box.querySelector(".consent").hidden = true;
      act.innerHTML = '<button type="button" id="reg-send" class="asp-btn asp-btn-primary asp-block btn-tap">ยืนยันและส่งใบสมัคร</button><button type="button" id="reg-edit" class="asp-btn asp-btn-quiet asp-block btn-tap">กลับไปแก้ไข</button>';
      window.scrollTo(0, 0);
      box.querySelector("#reg-edit").addEventListener("click", editMode);
      box.querySelector("#reg-send").addEventListener("click", send);
    }
    function editMode() {
      sum.innerHTML = ""; box.querySelector("#reg-form").hidden = false; box.querySelector(".consent").hidden = false;
      act.innerHTML = '<button type="button" id="reg-review" class="asp-btn asp-btn-primary asp-block btn-tap">ตรวจข้อมูลก่อนส่ง</button>';
      box.querySelector("#reg-review").addEventListener("click", reviewMode);
    }
    function send() {
      var btn = box.querySelector("#reg-send"), pt = form.getPoint(), payload = { accept: true, version: VERSION, show_public: box.querySelector("#reg-public").checked, rows: form.getRows() };
      if (pt) { payload.lat = pt.lat; payload.lng = pt.lng; }
      btn.disabled = true; msg.innerHTML = notice("กำลังส่งใบสมัคร…");
      ctx.call("provider.register", payload).then(function (r) {
        if (r.registered) { ctx.onDone(); return; }
        btn.disabled = false; editMode();
        msg.innerHTML = notice(r.errors.map(function (e) { return esc(e.message); }).join("<br>") || "ส่งใบสมัครไม่สำเร็จ", "err");
      }).catch(function (e) { btn.disabled = false; editMode(); msg.innerHTML = notice(esc(e.message), "err"); });
    }
    box.querySelector("#reg-review").addEventListener("click", reviewMode);
    box.querySelector("#rc-go").addEventListener("click", function () {
      var b = this, m = box.querySelector("#rc-msg"), code = box.querySelector("#rc-code").value.replace(/\D/g, "");
      if (code.length !== 8) { m.innerHTML = notice("ใส่รหัสให้ครบ 8 หลัก", "err"); return; }
      if (!box.querySelector("#rc-accept").checked) { m.innerHTML = notice("ติ๊กยอมรับการเก็บและใช้ข้อมูลก่อน", "err"); return; }
      b.disabled = true; m.innerHTML = notice("กำลังตรวจรหัส…");
      ctx.call("provider.bind", { code: code, accept: true, version: VERSION }).then(function () { ctx.onDone(); }).catch(function (e) { b.disabled = false; m.innerHTML = notice(esc(e.message), "err"); });
    });
  }
  return { render: render };
})();
