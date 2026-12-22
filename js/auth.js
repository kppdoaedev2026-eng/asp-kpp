// เข้าสู่ระบบด้วย LINE ผ่าน LIFF (D4, D9, D10)
// เปิดใน LINE = เข้าอัตโนมัติ · เปิดจากเบราว์เซอร์ = กดปุ่มเข้าสู่ระบบ
// หน้าเว็บส่งแค่ ID token ให้หลังบ้านตรวจ ไม่ส่ง/ไม่เชื่อ userId จากฝั่งหน้าเว็บ
window.ASP_AUTH = (function () {
  "use strict";
  var SDK = "https://static.line-scdn.net/liff/edge/2/sdk.js";
  var inited = null;

  function enabled() { return !!((window.ASP_CONFIG || {}).LIFF_ID); }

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

  // คืน {enabled, loggedIn}
  function init() {
    if (!enabled()) return Promise.resolve({ enabled: false, loggedIn: false });
    if (inited) return inited;
    inited = loadSdk().then(function () {
      return window.liff.init({ liffId: window.ASP_CONFIG.LIFF_ID });
    }).then(function () {
      return { enabled: true, loggedIn: window.liff.isLoggedIn() };
    }, function (e) {
      inited = null;
      throw (e && e.message && /[ก-๙]/.test(e.message)) ? e : new Error("เชื่อมต่อ LINE ไม่สำเร็จ ลองใหม่อีกครั้ง");
    });
    return inited;
  }

  // ล้างโทเค็นเก่าที่ค้างในเบราว์เซอร์ก่อนขอใหม่ (ถ้าไม่ล้าง LIFF จะส่งโทเค็นหมดอายุตัวเดิมซ้ำ แล้ววนไม่จบ)
  function login() {
    return init().then(function () {
      if (window.liff.isLoggedIn()) window.liff.logout();
      window.liff.login({ redirectUri: location.origin + location.pathname });
    });
  }
  function expired(t) {
    try { var p = JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); return !p.exp || p.exp * 1000 < Date.now() + 60000; } catch (e) { return false; }
  }

  // ID token สดทุกครั้ง (หมดอายุเร็ว) ถ้าไม่มี = ยังไม่ได้ล็อกอิน
  function token() {
    return init().then(function () {
      var t = window.liff.isLoggedIn() ? window.liff.getIDToken() : null;
      if (!t || expired(t)) { var e = new Error("กรุณาเข้าสู่ระบบด้วย LINE ก่อน"); e.code = "LOGIN_REQUIRED"; e.detail = t ? "โทเค็นหมดอายุ ขอใหม่อัตโนมัติ" : ""; throw e; }
      return t;
    });
  }

  function logout() {
    return init().then(function () { if (window.liff.isLoggedIn()) window.liff.logout(); location.reload(); });
  }

  return { enabled: enabled, init: init, login: login, token: token, logout: logout };
})();
