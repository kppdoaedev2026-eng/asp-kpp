// ราคาและค่าเคลื่อนย้ายของ ASP (ขั้น 1.6): สูตรคิดราคา (เหมือน gas/Pricing.gs ทุกกรณี) + หน้า "ราคาของฉัน"
window.ASP_PRICE = (function () {
  "use strict";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
  function notice(t, c) { return t ? '<div class="notice ' + (c || "") + '">' + t + "</div>" : ""; }
  function baht(n) { return Number(n).toLocaleString("th-TH"); }

  // svc={unit,price} qty distKm fee={mode,free_km,bands:[{to,fee}],per_km,waive_rai,min_charge}
  function compute(svc, qty, distKm, fee, opts) {
    opts = opts || {};
    var unitQty = svc.unit === "เหมาแปลง" ? 1 : Number(qty);
    var base = Math.round(Number(svc.price) * unitQty), travel = 0, waived = false, outOfRange = false;
    var free = Number(fee.free_km) || 0, mode = fee.mode || "ฟรี";
    if (mode !== "ฟรี" && distKm > free) {
      if (mode === "ต่อกม.") travel = Math.round((distKm - free) * (Number(fee.per_km) || 0));
      else {
        var bands = (fee.bands || []).slice().sort(function (a, b) { return a.to - b.to; }), hit = null;
        for (var i = 0; i < bands.length; i++) if (distKm <= bands[i].to) { hit = bands[i]; break; }
        if (hit) travel = Math.round(hit.fee); else { travel = null; outOfRange = true; }
      }
    }
    if (travel && Number(fee.waive_rai) > 0 && svc.unit === "ไร่" && unitQty >= Number(fee.waive_rai) && opts.sameSubdistrict !== false) { travel = 0; waived = true; }
    var sub = base + (travel || 0), total = sub, minApplied = false;
    if (Number(fee.min_charge) > 0 && sub < Number(fee.min_charge)) { total = Number(fee.min_charge); minApplied = true; }
    return { base: base, travel: travel, waived: waived, outOfRange: outOfRange, minApplied: minApplied, total: total };
  }

  // ---------- หน้าจอ ----------
  function render(box, ctx) {
    box.innerHTML = '<p role="status">กำลังโหลด…</p>';
    ctx.call("pricing.get", {}).then(function (d) { draw(box, ctx, d); }).catch(function (e) {
      box.innerHTML = notice(esc(e.code === "NOT_PROVIDER" ? "หน้านี้สำหรับ ASP ที่สมัครแล้ว สมัครได้จากหน้าแรก" : e.message), "err");
    });
  }

  function priceRowHtml(crop, price) {
    return '<div class="pr-row"><input class="field pr-crop" type="text" maxlength="40" aria-label="พืช" value="' + esc(crop) + '" placeholder="ทุกพืช">' +
      '<input class="field pr-price" type="text" inputmode="decimal" aria-label="ราคา (บาท)" value="' + esc(price) + '" placeholder="320">' +
      '<button type="button" class="asp-btn asp-btn-quiet pr-del" aria-label="ลบราคานี้">ลบ</button></div>';
  }
  function bandRowHtml(to, fee) {
    return '<div class="pr-row"><label class="pr-lab">ถึง กม.<input class="field bd-to" type="text" inputmode="decimal" value="' + esc(to) + '"></label>' +
      '<label class="pr-lab">บาท<input class="field bd-fee" type="text" inputmode="decimal" value="' + esc(fee) + '"></label>' +
      '<button type="button" class="asp-btn asp-btn-quiet bd-del" aria-label="ลบช่วงนี้">ลบ</button></div>';
  }

  function draw(box, ctx, d) {
    var f = d.fee;
    var h = '<section class="card"><h2>ราคาของฉัน</h2><p>' + esc(d.name) + (d.status === "ใช้งาน" ? "" : " · รอเจ้าหน้าที่ยืนยัน ราคาจะแสดงให้เกษตรกรเห็นหลังยืนยัน") +
      '</p><p class="meta">ราคาเบื้องต้นต่อหน่วย ไม่รวมค่าเดินทาง ราคาจริงคือราคาที่คุณเสนอและเกษตรกรกดยืนยัน</p></section>';
    d.services.forEach(function (s, i) {
      var rows = Object.keys(s.prices).map(function (k) { return priceRowHtml(k, s.prices[k]); }).join("") || priceRowHtml("ทุกพืช", "");
      h += '<section class="card svc-card" data-sid="' + esc(s.service_id) + '"><h2>' + esc(s.name) + '</h2>' +
        '<label class="field-label" for="un' + i + '">คิดราคาต่อ</label><select id="un' + i + '" class="field sv-unit">' +
        ["ไร่", "ตัน", "ชั่วโมง", "เหมาแปลง"].map(function (u) { return '<option' + (u === s.unit ? " selected" : "") + ">" + u + "</option>"; }).join("") + "</select>" +
        '<p class="meta">ราคา (บาท) แยกตามพืชได้ เว้นชื่อพืชเป็น “ทุกพืช” ถ้าราคาเท่ากัน</p><div class="pr-rows">' + rows + '</div>' +
        '<div class="actions"><button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap pr-add">+ เพิ่มราคาตามพืช</button></div></section>';
    });
    if (!d.services.length) h += '<section class="card"><p>ยังไม่มีบริการ ติดต่อเจ้าหน้าที่ สนง.เกษตรเพื่อเพิ่มบริการ</p></section>';
    h += '<section class="card" id="fee-card"><h2>ค่าเคลื่อนย้ายเครื่องจักร</h2><fieldset class="svc"><legend>รูปแบบ</legend><div class="type-grid">' +
      [["ฟรี", "ไม่คิดค่าเคลื่อนย้าย"], ["ช่วงระยะ", "เหมาตามช่วงระยะทาง"], ["ต่อกม.", "คิดต่อกิโลเมตรส่วนที่เกินระยะฟรี"]].map(function (m) {
        return '<label class="type-opt"><input type="radio" name="fm" class="fe-mode" value="' + m[0] + '"' + (m[0] === f.mode ? " checked" : "") + '><span><b>' + m[0] + "</b><small>" + m[1] + "</small></span></label>";
      }).join("") + "</div></fieldset>" +
      '<div id="fe-free"><label class="field-label" for="fe-freekm">ฟรีในรัศมี (กม.)</label><input id="fe-freekm" class="field" type="text" inputmode="decimal" value="' + esc(f.free_km) + '"></div>' +
      '<div id="fe-bands"><p class="meta">นับต่อจากระยะฟรี เช่น ถึง 15 กม. 300 บาท ถึง 25 กม. 500 บาท (เกินช่วงสุดท้าย = ตามตกลง)</p><div class="bd-rows">' +
      (f.bands.length ? f.bands.map(function (b) { return bandRowHtml(b.to, b.fee); }).join("") : bandRowHtml("", "")) + '</div><div class="actions"><button type="button" class="asp-btn asp-btn-quiet asp-block btn-tap bd-add">+ เพิ่มช่วงระยะ</button></div></div>' +
      '<div id="fe-perkm"><label class="field-label" for="fe-pkm">บาทต่อกิโลเมตร (ส่วนที่เกินระยะฟรี)</label><input id="fe-pkm" class="field" type="text" inputmode="decimal" value="' + esc(f.per_km || "") + '"></div>' +
      '<label class="field-label" for="fe-waive">ไม่คิดค่าเคลื่อนย้ายเมื่องานตั้งแต่ (ไร่) เว้นว่างถ้าไม่มี</label><input id="fe-waive" class="field" type="text" inputmode="decimal" value="' + (f.waive_rai || "") + '">' +
      '<label class="field-label" for="fe-min">ค่าจ้างขั้นต่ำต่อครั้ง (บาท) เว้นว่างถ้าไม่มี</label><input id="fe-min" class="field" type="text" inputmode="decimal" value="' + (f.min_charge || "") + '"></section>' +
      '<section class="card"><h2>ตัวอย่างที่เกษตรกรจะเห็น</h2><div class="coord-row"><div><label for="ex-rai">พื้นที่ (ไร่)</label><input id="ex-rai" class="field" type="text" inputmode="decimal" value="15.6"></div>' +
      '<div><label for="ex-km">ระยะถึงแปลง (กม.)</label><input id="ex-km" class="field" type="text" inputmode="decimal" value="7.9"></div></div>' +
      '<label class="field-label" for="ex-svc">บริการ</label><select id="ex-svc" class="field"></select><div id="ex-rcpt" aria-live="polite"></div></section>' +
      '<div id="pr-msg" role="status" aria-live="polite"></div><div class="actions"><button type="button" id="pr-save" class="asp-btn asp-btn-primary asp-block btn-tap">บันทึกราคา</button></div>';
    box.innerHTML = h;

    function modeNow() { return box.querySelector(".fe-mode:checked").value; }
    function vis() {
      var m = modeNow();
      box.querySelector("#fe-free").hidden = m === "ฟรี"; box.querySelector("#fe-bands").hidden = m !== "ช่วงระยะ"; box.querySelector("#fe-perkm").hidden = m !== "ต่อกม.";
    }
    function readFee() {
      var m = modeNow(), v = function (s) { return box.querySelector(s).value.trim(); };
      var bands = Array.prototype.map.call(box.querySelectorAll(".bd-rows .pr-row"), function (r) { return { to: r.querySelector(".bd-to").value.trim(), fee: r.querySelector(".bd-fee").value.trim() }; })
        .filter(function (b) { return b.to !== "" || b.fee !== ""; });
      return { mode: m, free_km: m === "ฟรี" ? 0 : v("#fe-freekm"), bands: m === "ช่วงระยะ" ? bands : [], per_km: v("#fe-pkm"), waive_rai: v("#fe-waive"), min_charge: v("#fe-min") };
    }
    function readServices() {
      return Array.prototype.map.call(box.querySelectorAll(".svc-card"), function (c) {
        var prices = {};
        Array.prototype.forEach.call(c.querySelectorAll(".pr-row"), function (r) {
          var cr = r.querySelector(".pr-crop").value.trim() || "ทุกพืช", pr = r.querySelector(".pr-price").value.trim().replace(/,/g, "");
          if (pr !== "") prices[cr] = pr;
        });
        return { service_id: c.getAttribute("data-sid"), unit: c.querySelector(".sv-unit").value, prices: prices };
      });
    }
    function num(s) { var n = Number(String(s).replace(/,/g, "")); return isFinite(n) && s !== "" ? n : NaN; }

    function example() {
      var sel = box.querySelector("#ex-svc"), svcs = readServices(), out = box.querySelector("#ex-rcpt");
      var keep = sel.value; sel.innerHTML = svcs.map(function (s, i) { return '<option value="' + i + '">' + esc(d.services[i].name) + "</option>"; }).join(""); if (keep && sel.options[keep]) sel.value = keep;
      var s = svcs[Number(sel.value) || 0], rai = num(box.querySelector("#ex-rai").value), km = num(box.querySelector("#ex-km").value);
      var fr = readFee(), fee = { mode: fr.mode, free_km: num(fr.free_km) || 0, per_km: num(fr.per_km) || 0, waive_rai: num(fr.waive_rai) || 0, min_charge: num(fr.min_charge) || 0,
        bands: fr.bands.map(function (b) { return { to: num(b.to), fee: num(b.fee) }; }).filter(function (b) { return isFinite(b.to) && isFinite(b.fee); }) };
      var first = s && Object.keys(s.prices)[0], price = first ? num(s.prices[first]) : NaN;
      if (!s || !(price > 0) || !(rai > 0) || !(km >= 0)) { out.innerHTML = notice("ใส่ราคา พื้นที่ และระยะตัวอย่างให้ครบเพื่อดูใบราคา"); return; }
      var r = compute({ unit: s.unit, price: price }, rai, km, fee);
      var unitTxt = s.unit === "เหมาแปลง" ? "เหมาแปลง" : baht(rai) + " " + esc(s.unit) + " × " + baht(price);
      out.innerHTML = '<div class="asp-receipt"><div class="row"><span>ราคาเบื้องต้น (' + unitTxt + ')</span><span>' + baht(r.base) + '</span></div>' +
        '<div class="row"><span>ค่าเคลื่อนย้าย ~' + km + ' กม.</span><span>' + (r.travel === null ? "ตามตกลง" : r.waived ? "ยกเว้น" : r.travel === 0 ? "ฟรี" : baht(r.travel)) + "</span></div>" +
        (r.minApplied ? '<div class="row"><span>ถึงค่าจ้างขั้นต่ำ</span><span>' + baht(r.total) + "</span></div>" : "") +
        '<hr><div class="total"><span>รวมประมาณ</span><b>' + (r.travel === null ? "—" : baht(r.total)) + '</b></div>' +
        '<p class="note">เป็นราคาประมาณ ราคาจริงคือราคาที่ ASP เสนอ</p></div>';
    }
    box.addEventListener("input", example); box.addEventListener("change", function () { vis(); example(); });
    box.addEventListener("click", function (e) {
      var t = e.target;
      if (t.classList.contains("pr-add")) { t.closest(".svc-card").querySelector(".pr-rows").insertAdjacentHTML("beforeend", priceRowHtml("", "")); }
      else if (t.classList.contains("pr-del")) { var rows = t.closest(".pr-rows"); if (rows.children.length > 1) t.closest(".pr-row").remove(); else t.closest(".pr-row").querySelector(".pr-price").value = ""; example(); }
      else if (t.classList.contains("bd-add")) { box.querySelector(".bd-rows").insertAdjacentHTML("beforeend", bandRowHtml("", "")); }
      else if (t.classList.contains("bd-del")) { var br = t.closest(".bd-rows"); if (br.children.length > 1) t.closest(".pr-row").remove(); else Array.prototype.forEach.call(t.closest(".pr-row").querySelectorAll("input"), function (x) { x.value = ""; }); example(); }
    });
    box.querySelector("#pr-save").addEventListener("click", function () {
      var btn = this, msg = box.querySelector("#pr-msg"), fee = readFee();
      btn.disabled = true; msg.innerHTML = notice("กำลังบันทึก…");
      ctx.call("pricing.save", { fee: fee, services: readServices() }).then(function () {
        btn.disabled = false; msg.innerHTML = notice("บันทึกแล้ว เกษตรกรจะเห็นราคาใหม่ทันที"); window.scrollTo(0, document.body.scrollHeight);
      }).catch(function (e) { btn.disabled = false; msg.innerHTML = notice(esc(e.message), "err"); });
    });
    vis(); example();
  }
  return { compute: compute, render: render };
})();
