// เข้าสู่ระบบและบัตรผ่านของระบบ (D43)
// กดเข้าด้วย LINE → แลกโทเค็น LINE เป็นบัตรผ่าน 1 ครั้ง (auth.line) → ใช้บัตรผ่านได้ 30 วัน ไม่ต้องถาม LINE ซ้ำ
// เปิดในแอป LINE = เข้าอัตโนมัติ · เปิดจากเบราว์เซอร์ = กดปุ่ม · หน้าเว็บไม่ส่งและไม่เชื่อรหัสผู้ใช้จากฝั่งนี้
window.ASP_AUTH = (function () {
  "use strict";
  var SDK = "https://static.line-scdn.net/liff/edge/2/sdk.js";
  var KEY = "asp-session", K_BACK = "asp-back", K_OUT = "asp-logged-out";
  var inited = null, mem = {}, expiredCb = null;

  // เก็บในเครื่อง ถ้าเบราว์เซอร์ไม่ให้เก็บ (โหมดส่วนตัว) ใช้หน่วยความจำจนปิดหน้า
  function get(area, k) { try { var v = window[area].getItem(k); return v == null ? (mem[k] || null) : v; } catch (e) { return mem[k] || null; } }
  function set(area, k, v) { mem[k] = v; try { window[area].setItem(k, v); } catch (e) {} }
  function del(area, k) { delete mem[k]; try { window[area].removeItem(k); } catch (e) {} }

  function enabled() { return !!((window.ASP_CONFIG || {}).LIFF_ID); }
  function session() { return get("localStorage", KEY); }
  function clear() { del("localStorage", KEY); }
  function params() { return new URLSearchParams(location.search); }
  function inLineApp() { return /\bLine\//i.test(navigator.userAgent || ""); }

  function loadSdk() {
    return new Promise(function (resolve, reject) {
      if (window.liff) return resolve();
      var s = document.createElement("script");
      s.src = SDK;
      s.onload = resolve;
      s.onerror = function () { reject(new Error("โหลดตัวเชื่อม LINE ไม่ได้ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่")); };
      document.head.appendChild(s);
    });
  }

  function init() {
    if (inited) return inited;
    inited = loadSdk().then(function () { return window.liff.init({ liffId: window.ASP_CONFIG.LIFF_ID }); }).catch(function (e) {
      inited = null;
      throw (e && e.message && /[ก-๙]/.test(e.message)) ? e : new Error("เชื่อมต่อ LINE ไม่สำเร็จ ลองใหม่อีกครั้ง");
    });
    return inited;
  }

  // โทเค็น LINE ที่ยังไม่หมดอายุ หรือ null
  function freshToken() {
    var t = window.liff.isLoggedIn() ? window.liff.getIDToken() : null;
    if (!t) return null;
    try { var p = JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); if (!p.exp || p.exp * 1000 < Date.now() + 60000) return null; } catch (e) { return null; }
    return t;
  }

  function dropLine() { if (window.liff && !window.liff.isInClient() && window.liff.isLoggedIn()) window.liff.logout(); }

  function exchange(idToken) {
    return window.ASP_API.call("auth.line", { id_token: idToken }).then(function (d) {
      set("localStorage", KEY, d.session);
      del("sessionStorage", K_OUT);
      dropLine();
      return { loggedIn: true };
    }).catch(function (e) {
      if (e && e.code === "AUTH_INVALID" && window.liff.isLoggedIn()) window.liff.logout(); // LINE ไม่รับโทเค็นนี้ ครั้งหน้าต้องขอใหม่
      throw e;
    });
  }

  function goTo(hash) { history.replaceState(null, "", location.pathname + (hash || "")); }
  // ปุ่มในแชต LINE เปิดมาด้วย ?liff.state=#หน้า (รับเฉพาะที่ขึ้นต้น # เพื่อไม่ให้พาออกนอกเว็บ)
  function stateHash() { var s = params().get("liff.state") || ""; return s.charAt(0) === "#" ? s : ""; }

  // เรียกตอนเปิดเว็บ คืน {loggedIn}
  function start() {
    if (session()) { if (params().get("liff.state") != null) goTo(stateHash()); return Promise.resolve({ loggedIn: true }); }
    var q = params(), back = !!q.get("code") && !!q.get("state");
    if (!back && !inLineApp()) {
      if (q.get("liff.state") != null || q.get("error")) goTo(stateHash() || (q.get("error") ? get("sessionStorage", K_BACK) : ""));
      return Promise.resolve({ loggedIn: false });
    }
    if (!back && get("sessionStorage", K_OUT)) return Promise.resolve({ loggedIn: false }); // เพิ่งกดออกจากระบบในแอป LINE
    return init().then(function () {
      var t = freshToken();
      if (!t) { dropLine(); return { loggedIn: false }; }
      return exchange(t).then(function (r) {
        if (back) { goTo(get("sessionStorage", K_BACK)); del("sessionStorage", K_BACK); }
        return r;
      });
    });
  }

  // กดปุ่มเข้าด้วย LINE: มีโทเค็นใช้ได้อยู่แล้วแลกบัตรทันที ไม่มีจึงไปหน้า LINE
  function login() {
    return init().then(function () {
      var t = freshToken();
      if (t) return exchange(t);
      set("sessionStorage", K_BACK, location.hash || "");
      if (window.liff.isLoggedIn()) window.liff.logout(); // ล้างโทเค็นหมดอายุ ไม่งั้น LIFF ส่งตัวเดิมซ้ำ
      window.liff.login({ redirectUri: location.origin + location.pathname });
      return { loggedIn: false, leaving: true };
    });
  }

  // all = ออกทุกเครื่อง (ต้องสำเร็จที่หลังบ้านก่อน) · เครื่องนี้เครื่องเดียว ล้างในเครื่องเสมอแม้ไม่มีสัญญาณ
  function logout(all) {
    var p = window.ASP_API.call(all ? "auth.logoutAll" : "auth.logout");
    function done() { clear(); set("sessionStorage", K_OUT, "1"); dropLine(); }
    if (all) return p.then(done);
    done();
    return p.then(function () {}, function () {});
  }

  // api.js แจ้งเมื่อหลังบ้านไม่รับบัตร: ล้างเฉพาะบัตรใบที่ถูกปฏิเสธ
  function rejected(used) { if (used !== session()) return; clear(); if (expiredCb) expiredCb(); }

  return { enabled: enabled, start: start, login: login, logout: logout, session: session, clear: clear, rejected: rejected, onExpired: function (cb) { expiredCb = cb; } };
})();
