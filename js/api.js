// ตัวเรียก API (Google Apps Script Web App) — POST แบบ text/plain เลี่ยง CORS preflight (D10)
// แนบบัตรผ่านของระบบให้ทุกคำขอ (auth.js) ไม่ส่งรหัสผู้ใช้จากหน้าเว็บ หลังบ้านหาเจ้าของบัตรเอง
window.ASP_API = (function () {
  "use strict";
  var TIMEOUT_MS = 15000;

  // opt.quiet = งานเบื้องหลัง: บัตรหมดอายุแล้วไม่พาผู้ใช้ออกจากหน้าที่กำลังทำอยู่
  function call(action, payload, opt) {
    var session = /^auth\.(line|phone|google)/.test(action) || action === "ping" || !window.ASP_AUTH ? null : window.ASP_AUTH.session();
    var url = (window.ASP_CONFIG || {}).API_URL;
    if (!url) {
      return Promise.reject(new Error("ยังไม่ได้ตั้งค่าที่อยู่ระบบหลังบ้าน (API_URL ใน js/config.js)"));
    }
    var ctl = typeof AbortController === "function" ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, TIMEOUT_MS) : null;
    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: action, payload: payload || {}, session: session || undefined }),
      signal: ctl ? ctl.signal : undefined
    }).then(function (res) {
      if (!res.ok) throw new Error("ระบบหลังบ้านตอบผิดปกติ (" + res.status + ") ลองใหม่อีกครั้ง");
      return res.json();
    }).then(function (body) {
      if (!body.ok) {
        var err = new Error((body.error && body.error.message) || "เกิดข้อผิดพลาด ลองใหม่อีกครั้ง");
        err.code = body.error && body.error.code; err.detail = body.error && body.error.detail;
        if (err.code === "AUTH_INVALID" && session && !(opt && opt.quiet)) window.ASP_AUTH.rejected(session);
        throw err;
      }
      return body.data;
    }).catch(function (e) {
      if (e && e.name === "AbortError") throw new Error("ระบบหลังบ้านตอบช้าเกินไป ตรวจสัญญาณแล้วลองใหม่");
      if (e instanceof TypeError) throw new Error("เชื่อมต่อระบบหลังบ้านไม่ได้ ตรวจสัญญาณอินเทอร์เน็ตแล้วลองใหม่");
      throw e;
    }).then(function (v) { if (timer) clearTimeout(timer); return v; },
            function (e) { if (timer) clearTimeout(timer); throw e; });
  }

  return { call: call };
})();
