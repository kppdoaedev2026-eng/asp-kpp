// หน้าความยินยอมข้อมูลส่วนบุคคล (PDPA, D11) — ร่างแบบทั่วไป รอหน่วยงานตรวจก่อนใช้จริง (ดู docs/06-consent-draft.md)
// เปลี่ยนเลขเวอร์ชันเมื่อแก้ข้อความ ต้องตรงกับ CONSENT_VERSION ใน gas/Me.gs (ผู้ใช้ทุกคนจะต้องกดยอมรับใหม่)
window.ASP_CONSENT = (function () {
  "use strict";
  var VERSION = "2569-12-v2";

  var SECTIONS = [
    ["ข้อมูลที่เก็บ", [
      "ชื่อของคุณ และรหัสผู้ใช้ LINE (เมื่อเข้าด้วย LINE)",
      "อีเมล Google (เมื่อเข้าด้วย Gmail)",
      "เบอร์โทร (เมื่อใช้เข้าสู่ระบบหรือกรอกเอง) ส่วน PIN เก็บแบบเข้ารหัส ไม่มีใครอ่านได้",
      "อำเภอ ตำบล ที่ตั้ง ขอบเขต และพื้นที่ของแปลง",
      "พืชที่ปลูก ประวัติการจ้างงาน ราคา และรีวิว"]],
    ["ใช้ทำอะไร", [
      "หา ASP ใกล้แปลง และคำนวณราคารวมถึงแปลง",
      "ส่งคำขอจ้าง และแจ้งสถานะงานในเว็บแอป (ช่วงเปลี่ยนระบบ แจ้งทาง LINE ด้วย)",
      "รายงานผลโครงการส่งเสริม ASP เป็นตัวเลขรวมรายอำเภอ ไม่ระบุตัวบุคคล"]],
    ["ใครเห็นข้อมูลของคุณ", [
      "ASP ที่รับงานของคุณ เห็นชื่อ เบอร์ และตำแหน่งแปลง เฉพาะงานนั้น",
      "เจ้าหน้าที่ สนง.เกษตร เห็นเฉพาะอำเภอที่ดูแล",
      "คนทั่วไปและ ASP รายอื่นไม่เห็นตำแหน่งแปลงของคุณ",
      "ไม่ขายหรือส่งข้อมูลให้บุคคลภายนอก"]],
    ["เก็บนานเท่าไร", [
      "ตลอดเวลาที่คุณใช้งาน และไม่เกิน 2 ปีหลังหยุดใช้"]],
    ["สิทธิของคุณ", [
      "ขอดู แก้ไข หรือลบข้อมูลของคุณได้ทุกเมื่อ",
      "ถอนความยินยอมได้ทุกเมื่อ โดยแจ้งเจ้าหน้าที่ สนง.เกษตรจังหวัดกำแพงเพชร"]]
  ];

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }

  // box = กล่องเนื้อหา (#page) · opts = {again: เคยยอมรับรุ่นก่อน, accept(version), decline(): Promise, onDone(), onDeclined()} ไม่ยอมรับ = หลังบ้านลบบัญชีที่เพิ่งสร้าง แล้วออกจากระบบ
  function render(box, opts) {
    var html = (opts.again ? '<div class="notice">เราปรับข้อความนี้ให้ตรงกับระบบใหม่ ขอให้อ่านและกดยอมรับอีกครั้ง แปลงและงานเดิมของคุณอยู่ครบ</div>' : "") + '<section class="card consent"><p>ผู้เก็บข้อมูล: <strong>สำนักงานเกษตรจังหวัดกำแพงเพชร</strong></p></section>';
    SECTIONS.forEach(function (s) {
      html += '<section class="card consent"><h2>' + esc(s[0]) + "</h2><ul>" +
        s[1].map(function (li) { return "<li>" + esc(li) + "</li>"; }).join("") + "</ul></section>";
    });
    html += '<div id="consent-msg" role="status" aria-live="polite"></div>' +
      '<div class="actions">' +
      '<button type="button" id="consent-yes" class="asp-btn asp-btn-primary asp-block btn-tap">ยอมรับและใช้งานต่อ</button>' +
      '<button type="button" id="consent-no" class="asp-btn asp-btn-quiet asp-block btn-tap">ไม่ยอมรับ</button></div>';
    box.innerHTML = html;

    var msg = box.querySelector("#consent-msg"), yes = box.querySelector("#consent-yes");
    function say(text, cls) { msg.innerHTML = text ? '<div class="notice ' + (cls || "") + '">' + esc(text) + "</div>" : ""; }

    yes.addEventListener("click", function () {
      yes.disabled = true; say("กำลังบันทึก…");
      opts.accept(VERSION).then(function () { opts.onDone(); }).catch(function (e) {
        yes.disabled = false;
        say((e && e.message) || "บันทึกไม่สำเร็จ ลองกดอีกครั้ง", "err");
        msg.setAttribute("role", "alert");
      });
    });
    box.querySelector("#consent-no").addEventListener("click", function () {
var no = this; no.disabled = yes.disabled = true; say("กำลังออกจากระบบ…");
      opts.decline().then(function () { opts.onDeclined(); }).catch(function (e) { no.disabled = yes.disabled = false; say((e && e.message) || "ลองกดอีกครั้ง", "err"); });
    });
  }

  return { VERSION: VERSION, render: render };
})();
