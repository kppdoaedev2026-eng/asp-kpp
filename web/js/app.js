(function () {
  "use strict";
  var ICON = {
    home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    plots: '<path d="M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3z"/><path d="M9 4v13M15 7v13"/>',
    jobs: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/>'
  };
  var PAGES = {
    home: { nav: "หน้าแรก", title: "วันนี้ต้องการจ้างงานอะไร?", cards: [
      ["ค้นหา ASP ใกล้แปลงคุณ", "กำลังสร้าง เร็ว ๆ นี้จะค้นหา ASP ได้จากหน้านี้"],
      ["จ้างซ้ำ ASP ที่เคยใช้", "กำลังสร้าง"]] },
    plots: { nav: "แปลงของฉัน", title: "แปลงของฉัน", cards: [
      ["แปลงและรอบปลูก", "กำลังสร้าง เร็ว ๆ นี้จะวัดพื้นที่และบันทึกแปลงได้ที่นี่"]] },
    jobs: { nav: "งานของฉัน", title: "งานของฉัน", cards: [
      ["งานที่จ้างไว้", "กำลังสร้าง เร็ว ๆ นี้จะดูสถานะงานได้ที่นี่"]] }
  };
  var ORDER = ["home", "plots", "jobs"];
  PAGES.status = { nav: "ตรวจการเชื่อมต่อ", title: "ตรวจการเชื่อมต่อ", cards: [["ระบบหลังบ้าน", "กำลังตรวจ…"]], hidden: true };
  var BASE_TITLE = "ASP กำแพงเพชร";

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }

  function buildNav() {
    $("nav").innerHTML = ORDER.map(function (k) {
      return '<a href="#' + k + '" data-page="' + k + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[k] + "</svg>" + esc(PAGES[k].nav) + "</a>";
    }).join("");
  }

  function render(first) {
    var key = location.hash.replace("#", "");
    if (!PAGES[key]) key = "home";
    var p = PAGES[key];
    $("page-title").textContent = p.title;
    $("page").innerHTML = p.cards.map(function (c) {
      return '<section class="card"><h2>' + esc(c[0]) + "</h2><p>" + esc(c[1]) + "</p></section>";
    }).join("");
    document.title = (key === "home" ? "" : p.nav + " – ") + BASE_TITLE;
    Array.prototype.forEach.call($("nav").querySelectorAll("a"), function (a) {
      if (a.getAttribute("data-page") === key) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    if (key === "status") checkBackend();
    if (!first) { $("page-title").focus(); window.scrollTo(0, 0); }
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
  render(true);

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    });
  }
})();
