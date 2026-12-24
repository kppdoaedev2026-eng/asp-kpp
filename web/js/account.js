// หน้าบัญชี: ข้อมูลของฉัน ทางเข้าสู่ระบบ ขนาดตัวหนังสือ เมนู ASP/เจ้าหน้าที่ และออกจากระบบ (ขั้น 4.1)
window.ASP_ACCOUNT = (function () {
  "use strict";
  var GO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
  function link(href, title, sub) { return '<a class="row-link" href="' + href + '"><span>' + esc(title) + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span>" + GO + "</a>"; }

  // ctx = {me, call, reload(note), relogin(message), isBig(), setBig(on), logout(all) → Promise}
  function render(box, ctx) {
    var me = ctx.me || {}, f = me.farmer || {}, p = me.provider, st = me.staff;
    box.innerHTML =
      '<section class="card"><h2>' + esc(f.name || me.display_name || "ผู้ใช้งาน") + "</h2>" +
      (f.district ? "<p>อ." + esc(f.district) + (f.subdistrict ? " ต." + esc(f.subdistrict) : "") + "</p>" : "") +
      "</section>" +
      '<section class="card"><h2>ทางเข้าสู่ระบบ</h2><div id="ac-logins"></div></section>' +
      '<section class="card"><h2>การแสดงผล</h2><button type="button" id="ac-big" class="row-link" role="switch" aria-checked="' + ctx.isBig() + '"><span>ตัวหนังสือใหญ่<small>ขยายตัวหนังสือและปุ่มทุกหน้า</small></span><span class="switch" aria-hidden="true"></span></button></section>' +
      '<section class="card"><h2>ผู้ให้บริการ (ASP)</h2>' + (p
        ? link("#inbox", "งานเข้า", p.name) + link("#pricing", "ราคาของฉัน", "ราคาบริการและค่าเคลื่อนย้าย")
        : link("#register", "สมัครเป็น ASP", "รับงานจากเกษตรกรใกล้บ้าน")) + "</section>" +
      '<section class="card"><h2>เจ้าหน้าที่ สนง.เกษตร</h2>' + (me.method === "phone" ? "<p>เมนูเจ้าหน้าที่ใช้ได้เมื่อเข้าด้วย LINE หรือ Gmail</p>" : link("#staff", st ? "งานเจ้าหน้าที่" : "ผูกบัญชีเจ้าหน้าที่", st ? "ระดับ" + st.level : "ใช้รหัสจากผู้ดูแลระบบ")) + "</section>" +
      '<div id="ac-msg" role="status" aria-live="polite"></div><div class="actions">' +
      '<button type="button" id="ac-out" class="asp-btn asp-btn-quiet asp-block btn-tap">ออกจากระบบ</button>' +
      '<button type="button" id="ac-out-all" class="asp-btn asp-btn-danger asp-block btn-tap">ออกจากระบบทุกเครื่อง</button></div>';
    window.ASP_PHONE.mountAccount(box.querySelector("#ac-logins"), ctx);
    var msg = box.querySelector("#ac-msg"), big = box.querySelector("#ac-big"), out = box.querySelector("#ac-out"), all = box.querySelector("#ac-out-all"), armed = false;
    function say(t, bad) { msg.innerHTML = t ? '<div class="notice' + (bad ? " err" : "") + '">' + esc(t) + "</div>" : ""; }
    big.addEventListener("click", function () { var on = !ctx.isBig(); ctx.setBig(on); big.setAttribute("aria-checked", String(on)); });
    out.addEventListener("click", function () { out.disabled = all.disabled = true; ctx.logout(false); });
    all.addEventListener("click", function () {
      if (!armed) { armed = true; all.textContent = "กดอีกครั้งเพื่อออกทุกเครื่อง"; say("มือถือและคอมพิวเตอร์ทุกเครื่องที่ใช้บัญชีนี้ต้องเข้าสู่ระบบใหม่ ใช้เมื่อมือถือหายหรือเคยเข้าในเครื่องคนอื่น"); return; }
      out.disabled = all.disabled = true; say("กำลังออกจากระบบทุกเครื่อง…");
      ctx.logout(true).catch(function (e) { out.disabled = all.disabled = false; armed = false; all.textContent = "ออกจากระบบทุกเครื่อง"; say((e && e.message) || "ออกจากระบบไม่สำเร็จ ลองอีกครั้ง", true); });
    });
  }
  return { render: render };
})();
