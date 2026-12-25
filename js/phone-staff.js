// งานเจ้าหน้าที่: ตรวจเบอร์โทร ออกรหัสตั้ง PIN ใหม่ และปลดเบอร์ (ขั้น 4.2, D43)
window.ASP_PHONE_STAFF = (function () {
  "use strict";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
  function codeHtml(r, what) {
    var d = new Date(r.expires_at);
    return '<div class="notice"><p>' + what + '</p><p class="code-big">' + esc(r.code.slice(0, 4) + " " + r.code.slice(4)) + '</p><p>ใช้ได้ถึง ' + d.toLocaleDateString("th-TH", { day: "numeric", month: "short" }) + " " + d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" }) + " น. แสดงครั้งเดียว ห้ามส่งทางแชตหรือบอกคนอื่น</p></div>";
  }
  function item(x, province) {
    var b = function (a, t, c) { return '<button type="button" class="asp-btn ' + (c || "asp-btn-quiet") + ' asp-block btn-tap" data-ph="' + a + '" data-no="' + esc(x.phone) + '">' + t + "</button>"; };
    return '<article class="asp-item"><h3>' + esc(x.name) + ' <span class="chip ' + (x.verified ? "ok" : "wait") + '">' + (x.verified ? "ยืนยันแล้ว" : "ยังไม่ยืนยัน") + "</span>" + (x.wants_reset ? ' <span class="chip wait">ลืม PIN รอโทรกลับ</span>' : "") + "</h3><p>โทร " + esc(x.phone) + (x.district ? " · อ." + esc(x.district) : "") + (x.line ? " · ผูก LINE แล้ว" : "") + (x.locked ? " · ถูกล็อกเพราะใส่ PIN ผิด" : "") + '</p><div class="ph-out" role="status" aria-live="polite"></div><div class="actions"><a class="asp-btn asp-btn-call asp-block btn-tap" href="tel:' + esc(x.phone) + '">โทรหาเบอร์นี้</a>' +
      (x.verified ? "" : b("verify", "โทรแล้ว ยืนยันเบอร์นี้")) + b("resetCode", "ออกรหัสตั้ง PIN ใหม่") + (province ? b("release", "ปลดเบอร์ออกจากบัญชีนี้", "asp-btn-danger") : "") + "</div></article>";
  }
  function mount(el, ctx) {
    var province = ctx.me.staff.level === "จังหวัด";
    el.innerHTML = '<p>โทรไปที่เบอร์นั้นและคุยกับเจ้าของก่อนทุกครั้ง แล้วจึงกดยืนยันหรือออกรหัส</p><form class="ph-form" novalidate><div><label class="field-label" for="phs-no">ค้นหาด้วยเบอร์โทร</label><input id="phs-no" class="field" type="tel" inputmode="numeric" maxlength="14" autocomplete="off"></div><button type="submit" class="asp-btn asp-btn-quiet asp-block btn-tap">ค้นหา</button></form><div class="phs-list"><p role="status">กำลังโหลด…</p></div>';
    var list = el.querySelector(".phs-list");
    function load(no) {
      list.innerHTML = '<p role="status">กำลังโหลด…</p>';
      ctx.call("phones.list", no ? { phone: no } : {}).then(function (r) {
        list.innerHTML = (no ? "" : '<h3>รอคุณโทรหา</h3>') + (r.items.length ? r.items.map(function (x) { return item(x, province); }).join("") + (r.total > r.items.length ? "<p>แสดง " + r.items.length + " จาก " + r.total + " บัญชี ค้นหาด้วยเบอร์เพื่อดูรายอื่น</p>" : "") : "<p>ไม่มีเบอร์ที่รอยืนยันหรือขอตั้ง PIN ใหม่</p>");
      }).catch(function (e) { list.innerHTML = '<div class="notice err">' + esc(e.message) + "</div>"; });
    }
    el.querySelector("form").addEventListener("submit", function (ev) { ev.preventDefault(); load(el.querySelector("#phs-no").value.trim()); });
    list.addEventListener("click", function (ev) {
      var b = ev.target.closest("[data-ph]"); if (!b) return;
      var a = b.getAttribute("data-ph"), no = b.getAttribute("data-no"), out = b.closest(".asp-item").querySelector(".ph-out");
      if (a === "release" && !b.getAttribute("data-armed")) { b.setAttribute("data-armed", "1"); b.textContent = "กดอีกครั้งเพื่อปลดเบอร์"; out.innerHTML = '<div class="notice">ใช้เมื่อคนอื่นนำเบอร์นี้ไปสมัคร บัญชีนี้จะเข้าด้วยเบอร์ไม่ได้อีก เจ้าของเบอร์สมัครใหม่ได้ โดยไม่เห็นข้อมูลของบัญชีนี้</div>'; return; }
      b.disabled = true;
      ctx.call("phones." + a, { phone: no }).then(function (r) {
        if (a === "resetCode") { b.disabled = false; out.innerHTML = codeHtml(r, 'บอกรหัสนี้กับเจ้าของเบอร์ทางโทรศัพท์ ให้กด "ลืม PIN" ในหน้าเข้าสู่ระบบ'); } else load(a === "verify" ? no : "");
      }).catch(function (e) { b.disabled = false; out.innerHTML = '<div class="notice err">' + esc(e.message) + "</div>"; });
    });
    load("");
  }
  return { mount: mount, codeHtml: codeHtml };
})();
