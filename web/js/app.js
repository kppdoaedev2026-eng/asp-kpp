(function () {
  "use strict";
  var ICON = {
    home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    plots: '<path d="M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3z"/><path d="M9 4v13M15 7v13"/>',
    staff: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    inbox: '<path d="M4 13h4l1 3h6l1-3h4"/><path d="M5 13 7 5h10l2 8v6H5z"/>',
    jobs: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/>'
  };
  var PAGES = {
    home: { nav: "หน้าแรก", title: "วันนี้ต้องการจ้างงานอะไร?", custom: "home" },
    plots: { nav: "แปลงของฉัน", title: "แปลงของฉัน", custom: "plots" },
    jobs: { nav: "งานของฉัน", title: "งานของฉัน", custom: "jobs" }
  };
  var ORDER = ["home", "plots", "jobs"];
  PAGES.staff = { nav: "เจ้าหน้าที่", title: "งานเจ้าหน้าที่", custom: "staff", hidden: true };
  PAGES.register = { nav: "สมัครเป็น ASP", title: "สมัครเป็น ASP", custom: "register", hidden: true };
  PAGES.pricing = { nav: "ราคาของฉัน", title: "ราคาของฉัน", custom: "pricing", hidden: true };
  PAGES.inbox = { nav: "งานเข้า", title: "งานเข้า", custom: "inbox" };
  PAGES.job = { nav: "คำขอจ้าง", title: "คำขอจ้าง", custom: "job", hidden: true };
  PAGES.calc = { nav: "คำนวณค่าจ้าง", title: "คำนวณค่าจ้าง", custom: "calc", hidden: true };
  PAGES.joblog = { nav: "บันทึกงาน", title: "บันทึกงานทางโทรศัพท์", custom: "joblog", hidden: true };
  PAGES.hiregroup = { nav: "จ้างรวมกลุ่ม", title: "จ้างรวมกลุ่ม", custom: "hiregroup", hidden: true };
  PAGES.hire = { nav: "ขอจ้าง", title: "ขอจ้าง ASP", custom: "hire", hidden: true };
  PAGES.asp = { nav: "โปรไฟล์ ASP", title: "โปรไฟล์ ASP", custom: "asp", hidden: true };
  PAGES.status = { nav: "ตรวจการเชื่อมต่อ", title: "ตรวจการเชื่อมต่อ", cards: [["ระบบหลังบ้าน", "กำลังตรวจ…"]], hidden: true };
  var BASE_TITLE = "ASP กำแพงเพชร";

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }

  function buildNav() {
    var isStaff = !!(gate && gate.me && gate.me.staff);
    $("nav").innerHTML = ORDER.concat(gate && gate.me && gate.me.provider ? ["inbox"] : [], isStaff ? ["staff"] : []).map(function (k) {
      return '<a href="#' + k + '" data-page="' + k + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[k] + "</svg>" + esc(PAGES[k].nav) + "</a>";
    }).join("");
  }

  function render(first) {
    var key = location.hash.replace("#", ""), arg = "";
    if (key.indexOf("asp/") === 0) { arg = decodeURIComponent(key.slice(4)); key = "asp"; }
    else if (key.indexOf("inbox/") === 0) { arg = decodeURIComponent(key.slice(6)); key = "job"; }
    else if (key.indexOf("hiregroup/") === 0) { arg = decodeURIComponent(key.slice(10)); key = "hiregroup"; }
    else if (key.indexOf("hire/") === 0) { arg = decodeURIComponent(key.slice(5)); key = "hire"; }
    if (!PAGES[key]) key = "home";
    if (key !== "status" && gate.state !== "open") return renderGate(first);
    $("nav").hidden = false;
    var p = PAGES[key];
    $("page-title").textContent = p.title;
    if (p.custom) {
      var ctx = {
        me: gate.me,
        call: function (action, payload) { return window.ASP_AUTH.token().then(function (tk) { return window.ASP_API.call(action, payload, tk); }); },
        onBound: function () { startGate(); },
        onDone: function () { startGate(); }
      };
      if (p.custom === "staff") window.ASP_STAFF.render($("page"), ctx);
      else if (p.custom === "register") window.ASP_REGISTER.render($("page"), ctx);
      else if (p.custom === "jobs") window.ASP_JOBS.renderList($("page"), ctx);
      else if (p.custom === "inbox") window.ASP_INBOX.renderInbox($("page"), ctx);
      else if (p.custom === "job") window.ASP_INBOX.renderJob($("page"), ctx, arg);
      else if (p.custom === "calc") window.ASP_INBOX.renderCalc($("page"), ctx);
      else if (p.custom === "joblog") window.ASP_INBOX.renderLog($("page"), ctx);
      else if (p.custom === "hire") window.ASP_JOBS.renderHire($("page"), ctx, arg);
      else if (p.custom === "hiregroup") window.ASP_JOBS.renderGroup($("page"), ctx, arg);
      else if (p.custom === "plots") window.ASP_PLOTS.render($("page"), ctx);
      else if (p.custom === "pricing") window.ASP_PRICE.render($("page"), ctx);
      else if (p.custom === "asp") window.ASP_SEARCH.renderProfile($("page"), ctx, arg);
      else window.ASP_SEARCH.renderHome($("page"), ctx);
    } else {
      $("page").innerHTML = p.cards.map(function (c) {
        return '<section class="card"><h2>' + esc(c[0]) + "</h2><p>" + esc(c[1]) + "</p></section>";
      }).join("");
    }
    document.title = (key === "home" ? "" : p.nav + " – ") + BASE_TITLE;
    Array.prototype.forEach.call($("nav").querySelectorAll("a"), function (a) {
      if (a.getAttribute("data-page") === (key === "asp" || key === "register" || key === "pricing" || key === "hire" || key === "hiregroup" ? "home" : key === "job" || key === "calc" || key === "joblog" ? "inbox" : key)) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    if (key === "status") checkBackend();
    if (!first) { $("page-title").focus(); window.scrollTo(0, 0); }
  }

  // ด่านเข้าสู่ระบบ: ตั้ง LIFF_ID แล้วต้องล็อกอิน LINE + ยอมรับความยินยอมก่อนใช้งาน (ไม่ตั้ง = ใช้ได้เลย)
  var gate = { state: "loading", message: "" }; // loading | login | consent | error | open

  function setGate(state, message) { gate.state = state; gate.message = message || ""; render(false); }

  function renderGate(first) {
    $("nav").hidden = true;
    var t = { loading: "กำลังเข้าสู่ระบบ", login: "เข้าสู่ระบบ", consent: "ขอความยินยอม", error: "เข้าสู่ระบบไม่สำเร็จ" }[gate.state];
    $("page-title").textContent = t;
    document.title = t + " – " + BASE_TITLE;
    var box = $("page");
    if (gate.state === "loading") {
      box.innerHTML = '<section class="card"><p role="status">กำลังเชื่อมต่อ LINE…</p></section>';
    } else if (gate.state === "login") {
      box.innerHTML = '<section class="card"><h2>ใช้งานด้วยบัญชี LINE</h2><p>เข้าสู่ระบบด้วย LINE เพื่อจ้างงานและดูงานของคุณ</p></section>' +
        '<div class="actions"><button type="button" id="login-btn" class="asp-btn asp-btn-primary asp-block btn-tap">เข้าสู่ระบบด้วย LINE</button></div>';
      $("login-btn").addEventListener("click", function () { startLogin(); });
    } else if (gate.state === "consent") {
      window.ASP_CONSENT.render(box, {
        accept: function (version) {
          return window.ASP_AUTH.token().then(function (tk) { return window.ASP_API.call("me.consent", { accept: true, version: version }, tk); });
        },
        onDone: function () { gate.state = "open"; render(false); }
      });
    } else {
      box.innerHTML = '<section class="card"><p role="alert">' + esc(gate.message || "เกิดข้อผิดพลาด") + '</p></section>' +
        '<div class="actions"><button type="button" id="retry-btn" class="asp-btn asp-btn-primary asp-block btn-tap">ลองอีกครั้ง</button></div>';
      $("retry-btn").addEventListener("click", function () { startGate(); });
    }
    if (!first) { $("page-title").focus(); window.scrollTo(0, 0); }
  }

  function startLogin() {
    window.ASP_AUTH.login().catch(function (e) { setGate("error", e.message); });
  }

  // กันวนเข้าสู่ระบบซ้ำไม่จบ: ถ้าหลังบ้านปฏิเสธ token ซ้ำภายใน 2 นาที ให้แสดงข้อความแทน
  function relogin(why) {
    var now = Date.now(), last = 0;
    try { last = Number(sessionStorage.getItem("asp-relogin") || 0); sessionStorage.setItem("asp-relogin", String(now)); } catch (e) {}
    if (now - last < 120000) return setGate("error", (why ? "[" + why + "] " : "") + "เข้าสู่ระบบไม่สำเร็จ ปิดแล้วเปิดหน้านี้ใหม่อีกครั้ง ถ้ายังไม่ได้ แจ้งเจ้าหน้าที่");
    startLogin();
  }

  function startGate() {
    if (!window.ASP_AUTH.enabled()) { gate.state = "open"; return render(true); }
    setGate("loading");
    window.ASP_AUTH.init().then(function (st) {
      if (!st.loggedIn) return setGate("login");
      return window.ASP_AUTH.token().then(function (tk) { return window.ASP_API.call("me.get", {}, tk); }).then(function (me) {
        gate.me = me;
        buildNav();
        setGate(me.consented ? "open" : "consent");
        if (me.consented) window.ASP_AFTERCALL.init(function (action, payload) { return window.ASP_AUTH.token().then(function (tk) { return window.ASP_API.call(action, payload, tk); }); });
      });
    }).catch(function (e) {
      if (e && (e.code === "AUTH_INVALID" || e.code === "LOGIN_REQUIRED")) return relogin(e.detail || e.code);
      setGate("error", (e && e.message) || "เกิดข้อผิดพลาด ลองใหม่อีกครั้ง");
    });
  }

  // หน้า #status: เรียก ping ไปหลังบ้านแล้วบอกผลเป็นภาษาคนทั่วไป
  function checkBackend() {
    var el = document.querySelector("#page .card p");
    function say(t) { if (el) el.textContent = t; }
    window.ASP_API.call("ping").then(function (d) {
      say("เชื่อมต่อได้ " + d.name + " เวอร์ชัน " + d.version);
    }).catch(function (e) { say(e.message); });
  }

  // โหมดตัวใหญ่
  function setBig(on, save) {
    document.documentElement.classList.toggle("big", on);
    $("big-toggle").setAttribute("aria-pressed", on ? "true" : "false");
    if (save) { try { localStorage.setItem("asp-big", on ? "1" : "0"); } catch (e) {} }
  }
  function initBig() {
    var on = false;
    try { on = localStorage.getItem("asp-big") === "1"; } catch (e) {}
    setBig(on, false);
    $("big-toggle").addEventListener("click", function () {
      setBig(!document.documentElement.classList.contains("big"), true);
    });
  }

  // แจ้งเมื่อไม่มีอินเทอร์เน็ต
  function initOnline() {
    function upd() { $("offline").hidden = navigator.onLine !== false; }
    window.addEventListener("online", upd);
    window.addEventListener("offline", upd);
    upd();
  }

  buildNav();
  initBig();
  initOnline();
  window.addEventListener("hashchange", function () { render(false); });
  startGate();

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    });
  }
})();
