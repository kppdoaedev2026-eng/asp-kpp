// กล่องแจ้งเตือนในเว็บแอป (ขั้น 4.4, D44): กระดิ่ง หน้ารายการ และการถามจำนวนที่ยังไม่อ่าน
window.ASP_NOTES = (function () {
  "use strict";
  var EVERY_MS = 60000, MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
  var call = null, count = 0, timer = null, run = 0, asking = false, listeners = [];
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }

  function set(n) { count = Math.max(0, Number(n) || 0); listeners.forEach(function (f) { f(count); }); }
  function visible() { return document.visibilityState !== "hidden"; }
  function wait() { clearTimeout(timer); timer = call && visible() ? setTimeout(ask, EVERY_MS) : null; }

  // run เปลี่ยนเมื่อเริ่ม หยุด หรือกดอ่าน: คำตอบที่ถามไว้ก่อนหน้านั้นเก่าแล้ว ไม่นำมาใช้
  function ask() {
    clearTimeout(timer); timer = null;
    if (!call || asking) return;
    var mine = run; asking = true;
    call("notes.count", {}, { quiet: true }).then(function (d) { if (mine === run) set(d.unread); }, function (e) {
      if (mine === run && e && e.code === "AUTH_INVALID") stop(); // ไม่พาออกจากหน้าที่กำลังกรอก ให้หน้านั้นแจ้งเองเมื่อผู้ใช้กด
    }).then(function () { asking = false; wait(); });
  }
  function start(fn, unread) { run++; call = fn; set(unread); wait(); }
  function stop() { run++; call = null; clearTimeout(timer); timer = null; }
  function onChange(f) { listeners.push(f); }
  document.addEventListener("visibilitychange", function () { if (visible()) ask(); else { clearTimeout(timer); timer = null; } });

  function bell(el) {
    el.setAttribute("aria-label", count ? "แจ้งเตือน ยังไม่อ่าน " + count + " รายการ" : "แจ้งเตือน ไม่มีรายการใหม่");
    el.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15z"/><path d="M10 21.5h4"/></svg>' + (count ? '<span class="bell-n" aria-hidden="true">' + (count > 99 ? "99+" : count) + "</span>" : "");
  }

  // ไปได้เฉพาะหน้าที่รู้จักในแอป
  function link(s) { return /^(jobs|inbox|staff|account)(\/[\w-]+)?$/.test(String(s || "")) ? "#" + s : ""; }

  function when(iso, now) {
    var d = new Date(iso); now = now || new Date();
    if (!iso || isNaN(d)) return "";
    var min = Math.floor((now - d) / 60000), day = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
    if (min < 1) return "เมื่อสักครู่";
    if (min < 60) return min + " นาทีที่แล้ว";
    if (day <= 0) return Math.floor(min / 60) + " ชั่วโมงที่แล้ว";
    if (day === 1) return "เมื่อวาน";
    return d.getDate() + " " + MONTHS[d.getMonth()] + (d.getFullYear() === now.getFullYear() ? "" : " " + (d.getFullYear() + 543));
  }
  function item(n) {
    var to = link(n.link), t = to ? "a" : "button";
    return "<li><" + t + (to ? ' href="' + esc(to) + '"' : ' type="button"') + ' class="note btn-tap' + (n.unread ? " is-new" : "") + '" data-note="' + esc(n.id) + '"><span class="note-h"><strong>' + esc(n.title) + "</strong>" + (n.unread ? '<span class="chip ok">ใหม่</span>' : "") + "</span>" + (n.body ? "<span>" + esc(n.body) + "</span>" : "") + '<span class="meta">' + esc(when(n.created_at)) + "</span></" + t + "></li>";
  }

  // หน้า #notes · รายการไม่ขยับเอง มีรายการใหม่ให้ขึ้นแถบแล้วผู้ใช้แตะเอง
  function render(box, ctx) {
    box.innerHTML = '<p role="status">กำลังโหลด…</p>';
    var shown = null;
    ctx.call("notes.list", {}).then(function (d) {
      if (!box.isConnected) return;
      run++; shown = d.unread; set(d.unread);
      box.innerHTML = '<div class="note-more" role="status"></div>' + (d.items.length
        ? (d.unread ? '<button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap note-all">อ่านแล้วทั้งหมด</button>' : "") + '<div class="note-msg" role="status" aria-live="polite"></div><ul class="notes">' + d.items.map(item).join("") + "</ul>"
        : '<section class="card"><h2>ยังไม่มีแจ้งเตือน</h2><p>เมื่อมีคนเสนอราคา ยืนยันจ้าง หรืองานมีความคืบหน้า จะเห็นที่นี่</p></section>');
      var all = box.querySelector(".note-all"), list = box.querySelector(".notes");
      if (all) all.addEventListener("click", function () {
        all.disabled = true; run++;
        ctx.call("notes.read", { all: true }).then(function () { render(box, ctx); }).catch(function (e) { all.disabled = false; box.querySelector(".note-msg").innerHTML = '<div class="notice err">' + esc(e.message) + "</div>"; });
      });
      if (list) list.addEventListener("click", function (ev) {
        var a = ev.target.closest("[data-note]"); if (!a || !a.classList.contains("is-new")) return;
        a.classList.remove("is-new"); var c = a.querySelector(".chip"); if (c) c.remove();
        var mine = ++run; shown = Math.max(0, shown - 1); set(count - 1);
        ctx.call("notes.read", { id: a.getAttribute("data-note") }, { quiet: true }).then(function (r) { if (mine === run) { shown = r.unread; set(r.unread); } }, function () {});
      });
    }).catch(function (e) { box.innerHTML = '<div class="notice err">' + esc(e.message) + '</div><button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap">ลองอีกครั้ง</button>'; box.querySelector("button").addEventListener("click", function () { render(box, ctx); }); });
    if (box.noteWatch) return;
    box.noteWatch = true;
    onChange(function watch(n) {
      if (!box.isConnected) { listeners = listeners.filter(function (f) { return f !== watch; }); return; }
      var bar = box.querySelector(".note-more");
      if (!bar || n <= shown || bar.firstChild) return;
      bar.innerHTML = '<button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap">มีรายการใหม่ แตะเพื่อดู</button>';
      bar.firstChild.addEventListener("click", function () { render(box, ctx); window.scrollTo(0, 0); });
    });
  }

  return { start: start, stop: stop, render: render, bell: bell, onChange: onChange, link: link, when: when, item: item };
})();
