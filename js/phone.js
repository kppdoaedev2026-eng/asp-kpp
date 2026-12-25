// เข้าด้วยเบอร์โทร + PIN และการผูกหลายทางเข้าในหน้าบัญชี (ขั้น 4.2, D43)
// PHONE_OPEN ใน config.js เป็น false = เปิดเฉพาะผู้ทดสอบ: ปุ่มเห็นเฉพาะเครื่องที่เปิดลิงก์ #phone และหลังบ้านรับเฉพาะเบอร์ในรายชื่อ
window.ASP_PHONE = (function () {
  "use strict";
  var FLAG = "asp-phone-test";
  var RULE = "ตัวเลข 6 หลัก มีเลขต่างกันอย่างน้อย 3 ตัว ห้ามเลขเรียง เลขซ้ำเป็นชุดแบบ 123123 หรือ 112233 และ 6 ตัวท้ายของเบอร์";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }

  function visible() {
    if (location.hash === "#phone") { try { localStorage.setItem(FLAG, "1"); } catch (e) {} return true; }
    if ((window.ASP_CONFIG || {}).PHONE_OPEN === true) return true;
    try { return localStorage.getItem(FLAG) === "1"; } catch (e) { return false; }
  }

  // จำเครื่องทดสอบทันทีที่เปิดลิงก์ ก่อนผู้ใช้ไปหน้าอื่น
  visible(); window.addEventListener("hashchange", visible);

  function phoneField(auto) { return '<div><label class="field-label" for="ph-no">เบอร์โทรมือถือ 10 หลัก</label><input id="ph-no" class="field" type="tel" inputmode="numeric" autocomplete="' + auto + '" maxlength="14" placeholder="08x xxx xxxx"></div>'; }
  function pinField(id, label, isNew, hint) {
    return '<div><label class="field-label" for="' + id + '">' + label + '</label><input id="' + id + '" class="field pin-in" type="password" inputmode="numeric" maxlength="6" autocomplete="' + (isNew ? "new-password" : "current-password") + '"' + (hint ? ' aria-describedby="' + id + '-h"' : "") + ">" + (hint ? '<p class="meta" id="' + id + '-h">' + hint + "</p>" : "") + "</div>";
  }
  var CODE = '<div><label class="field-label" for="ph-code">รหัส 8 หลักจากเจ้าหน้าที่</label><input id="ph-code" class="field" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="10"></div>';
  var NAME = '<div><label class="field-label" for="ph-name">ชื่อ นามสกุล</label><input id="ph-name" class="field" type="text" autocomplete="name" maxlength="60"></div>';
  var SHOW = '<label class="check"><input type="checkbox" class="pin-show"> แสดง PIN</label>';
  function submit(text, cls) { return '<div class="ph-msg" role="status" aria-live="polite"></div><button type="submit" class="asp-btn ' + (cls || "asp-btn-primary") + ' asp-block btn-tap">' + text + "</button>"; }
  function quiet(go, text) { return '<button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap" data-go="' + go + '">' + text + "</button>"; }

  // ตรวจในเครื่องก่อนส่ง (หลังบ้านตรวจซ้ำทุกข้อ) คืนข้อความผิดพลาดหรือ ""
  function badPin(pin, phone) {
    if (!/^\d{6}$/.test(pin)) return "PIN ต้องเป็นตัวเลข 6 หลัก";
    if (pin.split("").filter(function (d, i) { return pin.indexOf(d) === i; }).length < 3 || /^(\d{3})\1$|^(\d)\2(\d)\3(\d)\4$/.test(pin) || "01234567890".indexOf(pin) >= 0 || "09876543210".indexOf(pin) >= 0 || (phone && phone.slice(-6) === pin)) return "PIN นี้เดาง่ายเกินไป ใช้" + RULE;
    return "";
  }
  function digits(v) { return String(v || "").replace(/\D/g, ""); }

  // ผูกฟอร์ม: check(v) คืนข้อความผิด · send(v) คืน Promise · v(id) อ่านค่าช่อง
  function wire(form, check, send, onFail) {
    var msg = form.querySelector(".ph-msg"), btn = form.querySelector("[type=submit]"), label = btn.textContent;
    function v(id) { var e = form.querySelector("#" + id); return e ? e.value.trim() : ""; }
    function say(t, bad) { msg.innerHTML = t ? '<div class="notice' + (bad ? " err" : "") + '">' + esc(t) + "</div>" : ""; }
    var show = form.querySelector(".pin-show");
    if (show) show.addEventListener("change", function () { Array.prototype.forEach.call(form.querySelectorAll(".pin-in"), function (i) { i.type = show.checked ? "text" : "password"; }); });
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (btn.disabled) return;
      var bad = check(v);
      if (bad) { say(bad, true); return; }
      btn.disabled = true; btn.textContent = "กำลังตรวจ…"; say("");
      send(v).catch(function (e) { btn.disabled = false; btn.textContent = label; say((e && e.message) || "ทำรายการไม่สำเร็จ ลองอีกครั้ง", true); if (onFail) onFail(e); });
    });
  }
  function needPhone(v) { return okPhone(v("ph-no")); }
  function okPhone(no) { return /^0\d{9}$/.test(digits(no)) ? "" : "เบอร์โทรต้องเป็นตัวเลข 10 หลัก ขึ้นต้นด้วย 0"; }
  function pair(v) { return badPin(v("ph-pin"), digits(v("ph-no"))) || (v("ph-pin") === v("ph-pin2") ? "" : "PIN สองช่องไม่ตรงกัน ใส่ใหม่อีกครั้ง"); }

  // หน้าก่อนเข้าสู่ระบบ · opts = {onDone(), onBack()}
  function renderLogin(box, opts, mode) {
    function go(m) { if (m === "back") return opts.onBack(); renderLogin(box, opts, m); window.scrollTo(0, 0); }
    var h = mode === "signup"
      ? '<section class="card"><h2>สมัครใหม่ด้วยเบอร์โทร</h2><div class="notice">เคยใช้ด้วย LINE หรือ Gmail ไหม เข้าทางเดิมก่อน แล้วผูกเบอร์ที่หน้า "บัญชี" จะเห็นแปลงและงานเดิมครบ</div><form class="ph-form" novalidate>' + NAME + phoneField("username") + pinField("ph-pin", "ตั้ง PIN", true, RULE) + pinField("ph-pin2", "ใส่ PIN อีกครั้ง", true) + SHOW + submit("สมัครและเข้าใช้งาน") + "</form></section>" + '<div class="actions">' + quiet("login", "มีบัญชีเบอร์นี้แล้ว เข้าสู่ระบบ") + "</div>"
      : mode === "forgot"
      ? '<section class="card gap-p"><h2>ลืม PIN</h2><p><strong>ผูก LINE หรือ Gmail ไว้:</strong> เข้าทางนั้น แล้วตั้ง PIN ใหม่ที่หน้า "บัญชี"</p><p><strong>ไม่ได้ผูกไว้:</strong> ใส่เบอร์ของคุณ เจ้าหน้าที่ สนง.เกษตร จะโทรกลับที่เบอร์นั้น แล้วบอกรหัส 8 หลัก ใช้ได้ 24 ชั่วโมง</p><form class="ph-form ask-form" novalidate><div><label class="field-label" for="pf-no">เบอร์ที่ให้โทรกลับ</label><input id="pf-no" class="field" type="tel" inputmode="numeric" autocomplete="username" maxlength="14" placeholder="08x xxx xxxx"></div>' + submit("ขอให้เจ้าหน้าที่ช่วยตั้ง PIN ใหม่", "asp-btn-quiet") + '</form></section>' +
        '<section class="card"><h2>ได้รหัสแล้ว ตั้ง PIN ใหม่</h2><form class="ph-form" novalidate>' + phoneField("username") + CODE + pinField("ph-pin", "PIN ใหม่", true, RULE) + pinField("ph-pin2", "ใส่ PIN ใหม่อีกครั้ง", true) + SHOW + submit("ตั้ง PIN ใหม่และเข้าใช้งาน") + "</form></section>" + '<div class="actions">' + quiet("login", "กลับไปเข้าสู่ระบบ") + "</div>"
      : '<section class="card"><form class="ph-form" novalidate>' + phoneField("username") + pinField("ph-pin", "PIN 6 หลัก", false) + SHOW + submit("เข้าสู่ระบบ") + "</form></section>" + '<div class="actions">' + quiet("signup", "สมัครใหม่") + quiet("forgot", "ลืม PIN") + quiet("back", "กลับไปเลือกทางเข้า") + "</div>";
    box.innerHTML = h;
    Array.prototype.forEach.call(box.querySelectorAll("[data-go]"), function (b) { b.addEventListener("click", function () { go(b.getAttribute("data-go")); }); });
    var form = box.querySelector("form:not(.ask-form)"), askForm = box.querySelector(".ask-form");
    if (askForm) wire(askForm, function (v) { return okPhone(v("pf-no")); }, function (v) {
      var no = digits(v("pf-no"));
      return window.ASP_API.call("auth.phoneForgot", { phone: no }).then(function () {
        askForm.innerHTML = '<div class="notice" role="status" tabindex="-1">ส่งคำขอแล้ว ถ้าเบอร์นี้มีบัญชี เจ้าหน้าที่จะโทรกลับในเวลาราชการ ได้รหัสแล้วใส่ด้านล่าง</div>';
        askForm.firstChild.focus(); form.querySelector("#ph-no").value = no;
      });
    });
    if (mode === "signup") wire(form, function (v) { return (v("ph-name").length < 2 ? "ใส่ชื่อของคุณ" : "") || needPhone(v) || pair(v); }, function (v) { return window.ASP_AUTH.phone("auth.phoneSignup", { phone: digits(v("ph-no")), name: v("ph-name"), pin: v("ph-pin") }).then(opts.onDone); });
    else if (mode === "forgot") wire(form, function (v) { return needPhone(v) || (digits(v("ph-code")).length === 8 ? "" : "ใส่รหัสให้ครบ 8 หลัก") || pair(v); }, function (v) { return window.ASP_AUTH.phone("auth.phoneReset", { phone: digits(v("ph-no")), code: digits(v("ph-code")), pin: v("ph-pin") }).then(opts.onDone); });
    else wire(form, function (v) { return needPhone(v) || (/^\d{6}$/.test(v("ph-pin")) ? "" : "PIN ต้องเป็นตัวเลข 6 หลัก"); }, function (v) { return window.ASP_AUTH.phone("auth.phoneLogin", { phone: digits(v("ph-no")), pin: v("ph-pin") }).then(opts.onDone); });
  }

  // การ์ด "ทางเข้าสู่ระบบ" ในหน้าบัญชี · ctx = {me, call, reload(note), relogin(message)}
  function mountAccount(el, ctx) {
    var me = ctx.me, ph = me.phone, line = me.logins.line, gm = me.google, ways = (line ? 1 : 0) + (ph ? 1 : 0) + (gm ? 1 : 0), canGoogle = window.ASP_AUTH.googleReady() && visible(), note = window.ASP_AUTH.note();
    if (!visible() && !ph && !gm) { el.innerHTML = line ? "<p>เข้าสู่ระบบด้วย LINE</p>" : ""; return; }
    function row(name, sub, chip) { return '<div class="login-row"><div><strong>' + name + "</strong>" + (sub ? "<span>" + sub + "</span>" : "") + "</div>" + chip + "</div>"; }
    function danger(m, text) { return '<button type="button" class="asp-btn asp-btn-danger asp-block btn-tap" data-off="' + m + '">' + text + "</button>"; }
    var on = '<span class="chip ok">ผูกแล้ว</span>', off = '<span class="chip off">ยังไม่ผูก</span>';
    el.innerHTML = '<div class="login-rows">' + row("LINE", "", line ? on : off) + (gm || canGoogle ? row("Gmail", gm ? esc(gm.email) : "", gm ? on : off) : "") + row("เบอร์โทร", ph ? esc(ph.number) : "", !ph ? off : ph.verified ? '<span class="chip ok">ยืนยันแล้ว</span>' : line || gm ? on : '<span class="chip wait">ยังไม่ยืนยัน</span>') + "</div>" +
      (ph && !ph.verified && !line && !gm ? '<p class="meta">เบอร์ที่ยังไม่ยืนยัน มีคำขอที่รอ ASP ตอบได้ไม่เกิน 3 รายการ ระบบยืนยันให้เมื่องานแรกเสร็จ หรือโทรแจ้งเจ้าหน้าที่ สนง.เกษตร</p>' : "") +
      '<div class="lk-msg" role="status" aria-live="polite">' + (note ? '<div class="notice">' + esc(note) + "</div>" : "") + '</div><div class="lk-form"></div><div class="actions lk-acts">' +
      (!line ? quiet("line", "ผูก LINE") : "") + (!gm && canGoogle && !window.ASP_AUTH.otherApp() ? quiet("google", "ผูก Gmail") : "") + (!ph ? quiet("add", "ผูกเบอร์โทร") : quiet("pin", "เปลี่ยน PIN")) +
      (ways > 1 ? (ph ? danger("phone", "เลิกผูกเบอร์โทร") : "") + (gm ? danger("google", "เลิกผูก Gmail") : "") + (line ? danger("line", "เลิกผูก LINE") : "") : "") + "</div>";
    var msg = el.querySelector(".lk-msg"), slot = el.querySelector(".lk-form"), acts = el.querySelector(".lk-acts");
    function say(t, bad) { msg.innerHTML = t ? '<div class="notice' + (bad ? " err" : "") + '">' + esc(t) + "</div>" : ""; }
    function open(html) { slot.innerHTML = '<form class="ph-form" novalidate>' + html + "</form>" + quiet("close", "ยกเลิก"); acts.hidden = true; say(""); slot.querySelector("[data-go=close]").addEventListener("click", close); slot.querySelector("input").focus(); return slot.querySelector("form"); }
    function close() { slot.innerHTML = ""; acts.hidden = false; }
    function add() {
      wire(open(phoneField("username") + pinField("ph-pin", "ตั้ง PIN", true, RULE) + pinField("ph-pin2", "ใส่ PIN อีกครั้ง", true) + SHOW + submit("ผูกเบอร์โทร")), function (v) { return needPhone(v) || pair(v); },
        function (v) { var no = digits(v("ph-no")); return ctx.call("me.phoneSet", { phone: no, pin: v("ph-pin") }).then(function () { ctx.reload("ผูกเบอร์โทรแล้ว ครั้งหน้าเข้าด้วยเบอร์และ PIN ได้"); }).catch(function (e) { if (e.code !== "PHONE_TAKEN") throw e; move(no, e.message); }); });
    }
    // เบอร์มีบัญชีอยู่แล้ว: พิสูจน์ด้วย PIN เดิมของเบอร์นั้นก่อนย้าย
    function move(no, why) {
      wire(open('<div class="notice">' + esc(why) + "</div>" + pinField("ph-pin", "PIN เดิมของเบอร์ " + esc(no), false) + SHOW + submit("ย้ายเบอร์มาบัญชีนี้")), function (v) { return /^\d{6}$/.test(v("ph-pin")) ? "" : "PIN ต้องเป็นตัวเลข 6 หลัก"; },
        function (v) { return ctx.call("me.phoneSet", { phone: no, pin: v("ph-pin"), move: true }).then(function () { ctx.reload("ผูกเบอร์โทรแล้ว ใช้ PIN เดิมของเบอร์นี้"); }); });
    }
    function changePin() {
      var old = me.method === "phone";
      wire(open((old ? pinField("ph-old", "PIN เดิม", false) : "") + pinField("ph-pin", "PIN ใหม่", true, RULE) + pinField("ph-pin2", "ใส่ PIN ใหม่อีกครั้ง", true) + SHOW + '<p class="meta">เปลี่ยนแล้ว ทุกเครื่องที่เข้าด้วยเบอร์นี้ต้องเข้าใหม่ด้วย PIN ใหม่</p>' + submit("เปลี่ยน PIN")),
        function (v) { return (old && !/^\d{6}$/.test(v("ph-old")) ? "ใส่ PIN เดิม 6 หลัก" : "") || badPin(v("ph-pin"), ph.number) || pair(v); },
        function (v) { return ctx.call("me.pinChange", { old_pin: v("ph-old"), pin: v("ph-pin") }).then(function (r) { if (r.relogin) ctx.relogin("เปลี่ยน PIN แล้ว เข้าใหม่ด้วย PIN ใหม่"); else ctx.reload("ตั้ง PIN ใหม่แล้ว"); }); });
    }
    acts.addEventListener("click", function (ev) {
      var b = ev.target.closest("button"); if (!b) return;
      var go = b.getAttribute("data-go"), m = b.getAttribute("data-off");
      if (go === "add") add(); else if (go === "pin") changePin();
      else if (go === "google") { b.disabled = true; say("กำลังเปิด Google…"); window.ASP_AUTH.google("link"); }
      else if (go === "line") { b.disabled = true; say("กำลังเปิด LINE…"); window.ASP_AUTH.linkLine().then(function (r) { if (!r.leaving) ctx.reload(); }).catch(function (e) { b.disabled = false; say((e && e.message) || "ผูก LINE ไม่สำเร็จ ลองอีกครั้ง", true); }); }
      else if (m && !b.getAttribute("data-armed")) { b.setAttribute("data-armed", "1"); b.textContent = "กดอีกครั้งเพื่อเลิกผูก"; say({ line: "เลิกผูกแล้ว เข้าด้วย LINE ไม่เห็นบัญชีนี้ และไม่ได้รับแจ้งเตือนทาง LINE", google: "เลิกผูกแล้ว Gmail นี้ใช้เข้าบัญชีไม่ได้", phone: "เลิกผูกแล้ว เบอร์และ PIN นี้ใช้เข้าบัญชีไม่ได้" }[m] + " ใช้ " + [line && m !== "line" ? "LINE" : "", gm && m !== "google" ? "Gmail" : "", ph && m !== "phone" ? "เบอร์และ PIN" : ""].filter(Boolean).join(" หรือ ") + " เข้าแทน"); }
      else if (m) { b.disabled = true; ctx.call("me.unlink", { method: m }).then(function (r) { if (r.relogin) ctx.relogin("เลิกผูกแล้ว เข้าใหม่ด้วยอีกทางที่ผูกไว้"); else ctx.reload("เลิกผูกแล้ว"); }).catch(function (e) { b.disabled = false; say(e.message, true); }); }
    });
  }

  return { visible: visible, renderLogin: renderLogin, mountAccount: mountAccount };
})();
