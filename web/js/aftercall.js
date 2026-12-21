// ถามหลังโทร (ขั้น 1.5): กดโทร → บันทึกการติดต่อ (ไม่เก็บเบอร์/ชื่อผู้กด) → กลับมาที่แอปแล้วถาม "ตกลงจ้างไหม?"
window.ASP_AFTERCALL = (function () {
  "use strict";
  var KEY = "asp-pending-call", MIN_AWAY_MS = 3000, MAX_AGE_MS = 24 * 3600 * 1000;
  var call = null, showing = false;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } }
  function save(v) { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch (e) {} }

  // กดปุ่มโทร (a[data-call]) → บันทึก แล้วปล่อยให้ลิงก์ tel: ทำงานตามปกติ ไม่ขวางการโทร
  function onClick(ev) {
    var a = ev.target.closest && ev.target.closest("a[data-call]");
    if (!a || !call) return;
    var pend = { pid: a.getAttribute("data-call"), name: a.getAttribute("data-name") || "ASP", cat: a.getAttribute("data-cat") || "", t: Date.now(), logId: "" };
    save(pend);
    call("contact.log", { provider_id: pend.pid, cat_id: pend.cat }).then(function (r) {
      var cur = load(); if (cur && cur.t === pend.t) { cur.logId = r.log_id; save(cur); }
    }).catch(function () { var cur = load(); if (cur && cur.t === pend.t) save(null); }); // บันทึกไม่ได้ = ไม่ถามต่อ
  }

  function close() { var el = document.getElementById("ac-sheet"); if (el) el.remove(); showing = false; }

  function answer(pend, ans, then) {
    save(null);
    if (!pend.logId) { then(); return; }
    call("contact.answer", { log_id: pend.logId, answer: ans }).catch(function () {}).then(then);
  }

  function show() {
    var pend = load();
    if (showing || !pend || !call || !pend.logId) return;
    var age = Date.now() - pend.t;
    if (age > MAX_AGE_MS) { save(null); return; }
    if (age < MIN_AWAY_MS) return;
    showing = true;
    var el = document.createElement("div");
    el.id = "ac-sheet"; el.className = "ac-wrap";
    el.innerHTML = '<div class="ac-scrim"></div><div class="asp-sheet is-opening ac-sheet" role="dialog" aria-modal="true" aria-labelledby="ac-t"><div class="grab"></div>' +
      '<h3 id="ac-t" class="asp-h">ตกลงจ้างงานไหม?</h3><p class="ac-p">เพิ่งโทรหา <strong>' + esc(pend.name) + "</strong></p>" +
      '<div id="ac-body"><div class="actions"><button type="button" class="asp-btn asp-btn-primary asp-block btn-tap" data-ans="ตกลง">ตกลงจ้างแล้ว</button>' +
      '<button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap" data-ans="ยัง">ยังไม่ตกลง / ไม่ได้คุย</button>' +
      '<button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap" data-ans="ไม่ตอบ">ไว้ทีหลัง</button></div>' +
      '<p class="meta">ตอบเพื่อให้เจ้าหน้าที่รู้ว่าระบบช่วยเกษตรกรได้จริง ไม่เก็บชื่อหรือเบอร์ของคุณในบันทึกนี้</p></div></div>';
    document.body.appendChild(el);
    var first = el.querySelector("button"); if (first) first.focus();
    function done(msg, extra) {
      el.querySelector("#ac-body").innerHTML = '<p class="ac-p" role="status">' + msg + '</p><div class="actions">' + (extra || "") +
        '<button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap" data-close>ปิด</button></div>';
      el.querySelector("[data-close]").addEventListener("click", close);
      var other = el.querySelector("[data-other]"); if (other) other.addEventListener("click", function () { close(); location.hash = "#home"; });
      (other || el.querySelector("[data-close]")).focus();
    }
    Array.prototype.forEach.call(el.querySelectorAll("[data-ans]"), function (b) {
      b.addEventListener("click", function () {
        var ans = b.getAttribute("data-ans");
        el.querySelectorAll("button").forEach(function (x) { x.disabled = true; });
        answer(pend, ans, function () {
          if (ans === "ตกลง") done("ขอบคุณครับ บันทึกแล้ว เร็ว ๆ นี้จะบันทึกงานและให้ดาว ASP ได้จากที่นี่");
          else if (ans === "ยัง") done("ไม่เป็นไรครับ ลองดู ASP รายอื่นที่ว่างใกล้คุณ", '<button type="button" class="asp-btn asp-btn-primary asp-block btn-tap" data-other>ดู ASP ว่างรายอื่น</button>');
          else close();
        });
      });
    });
    el.addEventListener("keydown", function (e) { if (e.key === "Escape") { answer(pend, "ไม่ตอบ", close); } });
  }

  function init(callFn) {
    call = callFn;
    if (init.done) return; init.done = true;
    document.addEventListener("click", onClick, true);
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") show(); });
    window.addEventListener("focus", show);
    window.addEventListener("pageshow", show);
    setTimeout(show, 600);
  }
  return { init: init, check: show };
})();
