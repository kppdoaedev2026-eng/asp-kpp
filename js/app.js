(function () {
  "use strict";
  var ICON = {
    home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
    plots: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>',
    staff: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    inbox: '<path d="M4 13h4l1 3h6l1-3h4"/><path d="M5 13 7 5h10l2 8v6H5z"/>',
    jobs: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 11h6M9 15h4"/>',
    account: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>'
  };
  var PAGES = {
    home: { nav: "หน้าแรก", title: "วันนี้จ้างงานอะไรดี", custom: "home" },
    plots: { nav: "แปลง", title: "แปลงของฉัน", custom: "plots" },
    jobs: { nav: "งาน", title: "งานของฉัน", custom: "jobs" }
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
  PAGES.account = { nav: "บัญชี", title: "บัญชีของฉัน", custom: "account" };
  PAGES.notes = { nav: "แจ้งเตือน", title: "แจ้งเตือน", custom: "notes", hidden: true };
  PAGES.status = { nav: "ตรวจการเชื่อมต่อ", title: "ตรวจการเชื่อมต่อ", cards: [["ระบบหลังบ้าน", "กำลังตรวจ…"]], hidden: true };
  var BASE_TITLE = "ASP กำแพงเพชร";

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }

  // เกษตรกร 4 ปุ่ม · ASP เพิ่ม "งานเข้า" · เมนูเจ้าหน้าที่แสดงเฉพาะจอคอมพิวเตอร์ (มือถืออยู่ในหน้าบัญชี)
  function buildNav() {
    var me = (gate && gate.me) || {};
    var keys = ORDER.concat(me.provider ? ["inbox"] : [], me.staff ? ["staff"] : [], ["account"]);
    $("nav").innerHTML = keys.map(function (k) {
      return '<a href="#' + k + '" data-page="' + k + '"' + (k === "staff" ? ' class="nav-wide"' : "") + '><span class="nav-pill"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[k] + "</svg></span>" + esc(PAGES[k].nav) + "</a>";
    }).join("");
  }

  // ส่วนหัวมี 3 แบบ: login (ภาพเต็มจอ) · home (ภาพแถบบน) · page (หัวเรื่องเรียบ)
  function setView(view, sub) {
    document.body.setAttribute("data-view", view);
    $("land").innerHTML = view === "login" ? window.ASP_LAND.svg(1100, 290) : view === "home" ? window.ASP_LAND.svg(260, 112) : "";
    $("head-top").innerHTML = view === "home" ? '<div class="app-name">' + BASE_TITLE + "</div>" : "";
    $("page-sub").textContent = sub || ""; $("page-sub").hidden = !sub;
  }

  // กล่องใหม่ทุกครั้งที่เปลี่ยนหน้า: ข้อมูลของหน้าเดิมที่เพิ่งโหลดเสร็จจะลงกล่องเก่าที่ถอดออกแล้ว ไม่ทับหน้าใหม่
  function freshPage() {
    var box = document.createElement("div");
    box.className = "page-view";
    $("page").replaceChildren(box);
    return box;
  }

  function render(first) {
    var key = location.hash.replace("#", ""), arg = "";
    if (key.indexOf("asp/") === 0) { arg = decodeURIComponent(key.slice(4)); key = "asp"; }
    else if (key.indexOf("inbox/") === 0) { arg = decodeURIComponent(key.slice(6)); key = "job"; }
    else if (key.indexOf("hiregroup/") === 0) { arg = decodeURIComponent(key.slice(10)); key = "hiregroup"; }
    else if (key.indexOf("hire/") === 0) { arg = decodeURIComponent(key.slice(5)); key = "hire"; }
    else if (key.indexOf("jobs/") === 0) { arg = decodeURIComponent(key.slice(5)); key = "jobs"; }
    else if (key.indexOf("staff/") === 0) { arg = key.slice(6); key = "staff"; }
    if (!PAGES[key]) key = "home";
    if (key !== "status" && gate.state !== "open") return renderGate(first);
    $("nav").hidden = false;
    setView(key === "home" ? "home" : "page");
    showBell(gate.state === "open" && !!gate.me);
    var p = PAGES[key];
    $("page-title").textContent = p.title;
    var box = freshPage();
    if (p.custom) {
      var ctx = {
        me: gate.me,
        call: window.ASP_API.call,
        top: $("head-top"),
        isBig: isBig,
        setBig: function (on) { setBig(on, true); },
        logout: function (all) { return window.ASP_AUTH.logout(all).then(function () { gate.me = null; location.hash = ""; setGate("login"); }); },
        reload: function (note) { if (note) window.ASP_AUTH.note(note); startGate(); },
        relogin: function (text) { window.ASP_AUTH.clear(); gate.me = null; setGate("login", text); },
        onBound: function () { startGate(); },
        onDone: function () { startGate(); }
      };
      if (p.custom === "staff") window.ASP_STAFF.render(box, ctx, arg);
      else if (p.custom === "notes") window.ASP_NOTES.render(box, ctx);
      else if (p.custom === "account") window.ASP_ACCOUNT.render(box, ctx);
      else if (p.custom === "register") window.ASP_REGISTER.render(box, ctx);
      else if (p.custom === "jobs") window.ASP_JOBS.renderList(box, ctx, arg);
      else if (p.custom === "inbox") window.ASP_INBOX.renderInbox(box, ctx);
      else if (p.custom === "job") window.ASP_INBOX.renderJob(box, ctx, arg);
      else if (p.custom === "calc") window.ASP_INBOX.renderCalc(box, ctx);
      else if (p.custom === "joblog") window.ASP_INBOX.renderLog(box, ctx);
      else if (p.custom === "hire") window.ASP_JOBS.renderHire(box, ctx, arg);
      else if (p.custom === "hiregroup") window.ASP_JOBS.renderGroup(box, ctx, arg);
      else if (p.custom === "plots") window.ASP_PLOTS.render(box, ctx);
      else if (p.custom === "pricing") window.ASP_PRICE.render(box, ctx);
      else if (p.custom === "asp") window.ASP_SEARCH.renderProfile(box, ctx, arg);
      else window.ASP_SEARCH.renderHome(box, ctx);
    } else {
      box.innerHTML = p.cards.map(function (c) {
        return '<section class="card"><h2>' + esc(c[0]) + "</h2><p>" + esc(c[1]) + "</p></section>";
      }).join("");
    }
    document.title = (key === "home" ? "" : p.nav + " – ") + BASE_TITLE;
    Array.prototype.forEach.call($("nav").querySelectorAll("a"), function (a) {
      if (a.getAttribute("data-page") === (key === "asp" || key === "hire" || key === "hiregroup" ? "home" : key === "register" || key === "pricing" ? "account" : key === "job" || key === "calc" || key === "joblog" ? "inbox" : key)) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
      a.classList.toggle("near", key === "staff" && a.getAttribute("data-page") === "account"); // มือถือ: หน้าเจ้าหน้าที่อยู่ใต้ "บัญชี"
    });
    if (key === "status") checkBackend();
    if (!first) { $("page-title").focus(); window.scrollTo(0, 0); }
  }

  // ด่านเข้าสู่ระบบ: ตั้ง LIFF_ID แล้วต้องเข้าสู่ระบบ + ยอมรับความยินยอมก่อนใช้งาน (ไม่ตั้ง = ใช้ได้เลย)
  var gate = { state: "loading", message: "" }; // loading | login | phone | consent | error | open

  // กระดิ่งอยู่มุมขวาบนทุกหน้าหลังเข้าสู่ระบบ
  function showBell(on) { $("bell").hidden = !on; document.body.classList.toggle("has-bell", on); if (on) window.ASP_NOTES.bell($("bell")); }
  window.ASP_NOTES.onChange(function () { if (!$("bell").hidden) window.ASP_NOTES.bell($("bell")); });

  function setGate(state, message) { if (state !== "open") window.ASP_NOTES.stop(); gate.state = state; gate.message = message || ""; render(false); }
  function sheet(html) { return '<div class="sheet-in">' + html + "</div>"; }

  // ปุ่ม Gmail: ในหน้าต่างของแอปอื่น Google ไม่ให้ล็อกอิน จึงบอกทางแทนการแสดงปุ่มที่กดแล้วไม่ผ่าน
  function googleHtml() {
    if (!window.ASP_AUTH.googleReady() || !window.ASP_PHONE.visible()) return "";
    if (window.ASP_AUTH.otherApp()) return '<p>อยากเข้าด้วย Gmail ให้เปิดเว็บนี้ด้วย Chrome หรือ Safari</p>';
    return '<button type="button" id="google-btn" class="asp-btn asp-btn-quiet asp-block btn-tap btn-google"><img src="assets/google-g.svg" alt="" width="24" height="24"><span>เข้าด้วย Gmail</span></button>';
  }

  function renderGate(first) {
    $("nav").hidden = true;
    showBell(false);
    var box = freshPage(), consent = gate.state === "consent", phone = gate.state === "phone";
    setView(consent || phone ? "page" : "login", consent || phone ? "" : "หาคนไถ ปลูก พ่นยา\nเก็บเกี่ยว ในกำแพงเพชร");
    $("page-title").textContent = consent ? "ขอความยินยอม" : phone ? "เข้าด้วยเบอร์โทร" : "จ้างเกษตร ใกล้บ้าน";
    document.title = { loading: "กำลังเข้าสู่ระบบ", login: "เข้าสู่ระบบ", phone: "เข้าด้วยเบอร์โทร", consent: "ขอความยินยอม", error: "เปิดระบบไม่สำเร็จ" }[gate.state] + " – " + BASE_TITLE;
    // ยังเข้าหน้าบัญชีไม่ได้ จึงมีปุ่มตัวใหญ่ให้ที่นี่
    $("head-top").innerHTML = '<div class="app-name">' + BASE_TITLE + '</div><button type="button" id="big-toggle" class="big-toggle btn-tap" aria-pressed="' + isBig() + '">Aa ตัวใหญ่</button>';
    $("big-toggle").addEventListener("click", function () { setBig(!isBig(), true); this.setAttribute("aria-pressed", String(isBig())); });
    if (gate.state === "loading") {
      box.innerHTML = sheet('<p role="status">กำลังเข้าสู่ระบบ…</p>');
    } else if (gate.state === "login") {
      box.innerHTML = sheet("<h2>เข้าสู่ระบบ</h2>" + (gate.message ? '<div class="notice" role="alert">' + esc(gate.message) + "</div>" : "") +
        '<button type="button" id="login-btn" class="asp-btn asp-btn-line-login asp-block btn-tap">เข้าด้วย LINE</button>' + googleHtml() + (window.ASP_PHONE.visible() ? '<button type="button" id="phone-btn" class="asp-btn asp-btn-quiet asp-block btn-tap">เข้าด้วยเบอร์โทร</button>' : "") + '<p>เข้าครั้งเดียว ใช้ได้ 30 วัน ใช้ครั้งแรก ระบบสร้างบัญชีให้</p>');
      $("login-btn").addEventListener("click", function () { this.disabled = true; this.textContent = "กำลังเปิด LINE…"; startLogin(); });
      if ($("google-btn")) $("google-btn").addEventListener("click", function () { this.disabled = true; this.lastChild.textContent = "กำลังเปิด Google…"; window.ASP_AUTH.google("login"); });
      if ($("phone-btn")) $("phone-btn").addEventListener("click", function () { setGate("phone"); });
    } else if (phone) {
      window.ASP_PHONE.renderLogin(box, { onDone: function () { startGate(); }, onBack: function () { setGate("login"); } });
    } else if (consent) {
      window.ASP_CONSENT.render(box, {
        again: !!(gate.me && gate.me.farmer),
        accept: function (version) { return window.ASP_API.call("me.consent", { accept: true, version: version }); },
        decline: function () { return window.ASP_API.call("me.consent", { accept: false }).then(function () { return window.ASP_AUTH.logout(false); }); },
        onDeclined: function () { gate.me = null; setGate("login", "คุณไม่ได้ยอมรับ จึงใช้ระบบนี้ไม่ได้ ยังโทรหา ASP โดยตรงได้ตามปกติ ถ้าเปลี่ยนใจ เข้าสู่ระบบใหม่ได้ทุกเมื่อ"); },
        onDone: function () { startGate(); }
      });
    } else {
      box.innerHTML = sheet('<h2>เปิดระบบไม่สำเร็จ</h2><div class="notice err" role="alert">' + esc(gate.message || "เกิดข้อผิดพลาด") + '</div>' +
        '<button type="button" id="retry-btn" class="asp-btn asp-btn-primary asp-block btn-tap">ลองอีกครั้ง</button>');
      $("retry-btn").addEventListener("click", function () { startGate(); });
    }
    if (!first) { $("page-title").focus(); window.scrollTo(0, 0); }
  }

  function loginFailed(e) {
    setGate("login", ((e && e.detail) ? "[" + e.detail + "] " : "") + ((e && e.message) || "เข้าสู่ระบบไม่สำเร็จ") + ((e && e.code === "AUTH_INVALID") ? " ถ้ายังไม่ได้ แจ้งเจ้าหน้าที่" : ""));
  }
  function startLogin() {
    window.ASP_AUTH.login().then(function (r) { if (r.loggedIn) startGate(); }).catch(loginFailed);
  }

  function startGate() {
    if (!window.ASP_AUTH.enabled()) { gate.state = "open"; return render(true); }
    setGate("loading");
    window.ASP_AUTH.start().then(function (st) {
      if (!st.loggedIn) return setGate("login", st.message);
      return window.ASP_API.call("me.get").then(function (me) {
        gate.me = me;
        buildNav();
        if (me.consented) window.ASP_NOTES.start(window.ASP_API.call, me.unread);
        setGate(me.consented ? "open" : "consent");
        if (me.consented) window.ASP_AFTERCALL.init(window.ASP_API.call);
      });
    }).catch(function (e) {
      if (e && e.code === "AUTH_INVALID") { if (gate.state !== "login") loginFailed(e); return; } // บัตรหมดอายุ onExpired เปลี่ยนหน้าให้แล้ว
      setGate("error", (e && e.message) || "เกิดข้อผิดพลาด ลองใหม่อีกครั้ง");
    });
  }
  window.ASP_AUTH.onExpired(function () { gate.me = null; setGate("login", "หมดเวลาเข้าสู่ระบบ เข้าอีกครั้งเพื่อใช้งานต่อ"); });

  // หน้า #status: เรียก ping ไปหลังบ้านแล้วบอกผลเป็นภาษาคนทั่วไป
  function checkBackend() {
    var el = document.querySelector("#page .card p");
    function say(t) { if (el) el.textContent = t; }
    window.ASP_API.call("ping").then(function (d) {
      say("เชื่อมต่อได้ " + d.name + " เวอร์ชัน " + d.version);
    }).catch(function (e) { say(e.message); });
  }

  // โหมดตัวใหญ่ (สวิตช์อยู่ในหน้าบัญชี และหน้าก่อนเข้าสู่ระบบ)
  function isBig() { return document.documentElement.classList.contains("big"); }
  function setBig(on, save) {
    document.documentElement.classList.toggle("big", on);
    if (save) { try { localStorage.setItem("asp-big", on ? "1" : "0"); } catch (e) {} }
  }
  function initBig() {
    var on = false;
    try { on = localStorage.getItem("asp-big") === "1"; } catch (e) {}
    setBig(on, false);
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
  // กดย้อนกลับจากหน้า LINE หรือ Google เบราว์เซอร์คืนหน้าเดิมที่ปุ่มยังค้างอยู่ จึงวาดใหม่ให้กดได้
  window.addEventListener("pageshow", function (e) {
    if (!e.persisted || !document.querySelector("#login-btn:disabled, #google-btn:disabled, .lk-acts button:disabled")) return;
    if (gate.state === "login") setGate("login"); else render(false);
  });
  startGate();

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    });
  }
})();
