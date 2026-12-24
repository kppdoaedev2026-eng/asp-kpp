// เข้าสู่ระบบและบัตรผ่านของระบบ (D43)
// กดเข้าด้วย LINE → แลกโทเค็น LINE เป็นบัตรผ่าน 1 ครั้ง (auth.line) → ใช้บัตรผ่านได้ 30 วัน ไม่ต้องถาม LINE ซ้ำ
// เปิดในแอป LINE = เข้าอัตโนมัติ · เปิดจากเบราว์เซอร์ = กดปุ่ม · หน้าเว็บไม่ส่งและไม่เชื่อรหัสผู้ใช้จากฝั่งนี้
window.ASP_AUTH = (function () {
  "use strict";
  var SDK = "https://static.line-scdn.net/liff/edge/2/sdk.js";
  var KEY = "asp-session", K_BACK = "asp-back", K_OUT = "asp-logged-out", K_LINK = "asp-link-line", K_NOTE = "asp-note", K_GOOGLE = "asp-google";
  var GOOGLE_URL = "https://accounts.google.com/o/oauth2/v2/auth", GOOGLE_WAIT_MS = 15 * 60000;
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

  function keep(d) { set("localStorage", KEY, d.session); del("sessionStorage", K_OUT); return { loggedIn: true }; }
  // เข้า สมัคร หรือตั้ง PIN ใหม่ด้วยเบอร์โทร (auth.phoneLogin / auth.phoneSignup / auth.phoneReset)
  function phone(action, payload) { return window.ASP_API.call(action, payload).then(keep); }

  // ผูก LINE เข้ากับบัญชีที่ใช้อยู่ (ไม่ใช่การเข้าสู่ระบบใหม่) ไปหน้า LINE แล้วกลับมาที่ start()
  function sendLink(t) { return window.ASP_API.call("me.lineLink", { id_token: t }).then(function () { dropLine(); set("sessionStorage", K_NOTE, "ผูก LINE แล้ว ครั้งหน้าเข้าด้วย LINE ได้"); return { linked: true }; }); }
  function linkLine() {
    return init().then(function () {
      var t = window.liff.isInClient() ? freshToken() : null;
      if (t) return sendLink(t);
      set("sessionStorage", K_LINK, "1");
      if (window.liff.isLoggedIn()) window.liff.logout();
      window.liff.login({ redirectUri: location.origin + location.pathname });
      return { leaving: true };
    });
  }
  function finishLink(back) {
    del("sessionStorage", K_LINK);
    var p = back ? init().then(function () { var t = freshToken(); if (!t) throw new Error("ยังไม่ได้ผูก LINE กดผูก LINE อีกครั้ง"); return sendLink(t); }) : Promise.reject(new Error("ยังไม่ได้ผูก LINE"));
    return p.catch(function (e) { dropLine(); set("sessionStorage", K_NOTE, (e && e.message) || "ผูก LINE ไม่สำเร็จ ลองอีกครั้ง"); }).then(function () { goTo("#account"); return { loggedIn: !!session() }; });
  }
  // ---------- Gmail (D48) ไปหน้า Google แล้วกลับมาพร้อมโทเค็นใน # ของที่อยู่ ----------
  function otherApp() { return /\bLine\/|FBAN|FBAV|Instagram|MicroMessenger|; wv\)/i.test(navigator.userAgent || ""); } // Google ไม่ให้ล็อกอินในหน้าต่างของแอปอื่น
  function googleReady() { return !!(window.ASP_CONFIG || {}).GOOGLE_CLIENT_ID; }
  function randomHex() { return Array.prototype.map.call(window.crypto.getRandomValues(new Uint8Array(16)), function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }
  function google(mode) {
    var w = { state: randomHex(), nonce: randomHex(), mode: mode === "link" ? "link" : "login", back: location.hash || "", at: Date.now() };
    set("localStorage", K_GOOGLE, JSON.stringify(w));
    var q = new URLSearchParams({ client_id: window.ASP_CONFIG.GOOGLE_CLIENT_ID, response_type: "id_token", scope: "openid email profile", prompt: "select_account",
      redirect_uri: location.origin + location.pathname.replace(/index\.html$/, ""), state: w.state, nonce: w.nonce });
    location.assign(GOOGLE_URL + "?" + q.toString());
  }
  // คำตอบจาก Google ในที่อยู่ หรือ null
  function googleReply() {
    var h = (location.hash || "").replace(/^#/, "");
    if (!/(^|&)state=/.test(h) || !/(^|&)(id_token|error)=/.test(h)) return null;
    var q = new URLSearchParams(h); return { state: q.get("state"), token: q.get("id_token"), error: q.get("error") };
  }
  // รับเฉพาะคำตอบของการกดปุ่มในเครื่องนี้ (state และ nonce ตรงกัน) กันลิงก์ที่แนบโทเค็นของคนอื่นมา
  function finishGoogle(r) {
    var w = null, nonce = null;
    try { w = JSON.parse(get("localStorage", K_GOOGLE)); } catch (e) {}
    del("localStorage", K_GOOGLE);
    goTo("");                                    // ลบโทเค็นออกจากที่อยู่และประวัติทันที
    if (w && w.state === r.state && w.mode !== "link") goTo(w.back);
    if (r.token) try { nonce = JSON.parse(atob(r.token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).nonce; } catch (e) {}
    var mine = !!w && w.state === r.state && Date.now() - w.at < GOOGLE_WAIT_MS, ok = mine && !!r.token && nonce === w.nonce, link = !!w && w.mode === "link";
    if (session() && !link && !ok) return Promise.resolve({ loggedIn: true });
    if (link && !session()) ok = false;
    if (!ok) {
      var cancelled = mine && r.error === "access_denied";
      if (link && session()) { set("sessionStorage", K_NOTE, "ยังไม่ได้ผูก Gmail"); goTo("#account"); return Promise.resolve({ loggedIn: true }); }
      return Promise.resolve({ loggedIn: false, message: cancelled ? "" : "เข้าด้วย Gmail ไม่สำเร็จ กดเข้าด้วย Gmail อีกครั้ง" });
    }
    if (link) return window.ASP_API.call("me.googleLink", { id_token: r.token }).then(function () { return "ผูก Gmail แล้ว ครั้งหน้าเข้าด้วย Gmail ได้"; }, function (e) { return (e && e.message) || "ผูก Gmail ไม่สำเร็จ ลองอีกครั้ง"; })
      .then(function (t) { set("sessionStorage", K_NOTE, t); goTo("#account"); return { loggedIn: !!session() }; });
    return window.ASP_API.call("auth.google", { id_token: r.token }).then(keep, function (e) { return { loggedIn: !!session(), message: (e && e.message) || "เข้าด้วย Gmail ไม่สำเร็จ ลองอีกครั้ง" }; });
  }

  function note(text) { if (text) return set("sessionStorage", K_NOTE, text); var t = get("sessionStorage", K_NOTE); del("sessionStorage", K_NOTE); return t; }

  function exchange(idToken) {
    return window.ASP_API.call("auth.line", { id_token: idToken }).then(function (d) {
      keep(d);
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
    var g = googleReply();
    if (g) return finishGoogle(g);
    if (session() && get("sessionStorage", K_LINK)) return finishLink(!!params().get("code") && !!params().get("state"));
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

  return { google: google, googleReady: googleReady, otherApp: otherApp, phone: phone, linkLine: linkLine, note: note, enabled: enabled, start: start, login: login, logout: logout, session: session, clear: clear, rejected: rejected, onExpired: function (cb) { expiredCb = cb; } };
})();
