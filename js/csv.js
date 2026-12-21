// อ่านไฟล์ CSV / Excel ในเบราว์เซอร์ (ไฟล์ไม่ถูกส่งไปไหน อ่านแล้วส่งเฉพาะแถวข้อมูลให้หลังบ้านตรวจ)
window.ASP_CSV = (function () {
  "use strict";
  var SHEETJS = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.mini.min.js";

  // แม่แบบ (ตรงกับ gas/Providers.gs) ข้อมูลตัวอย่างเป็นข้อมูลสมมติ
  var COLUMNS = ["ชื่อ ASP", "ประเภท", "เบอร์โทร", "อำเภอที่ให้บริการ", "ตำบลฐาน", "หมวดบริการ", "ชื่อบริการ",
    "พืช", "หน่วยราคา", "ราคาต่อหน่วย (บาท)", "เครื่องจักร", "จำนวนเครื่อง"];
  var REQUIRED = ["ชื่อ ASP", "ประเภท", "เบอร์โทร", "อำเภอที่ให้บริการ", "หมวดบริการ", "ชื่อบริการ", "หน่วยราคา", "ราคาต่อหน่วย (บาท)"];
  var SAMPLE = [
    ["นายตัวอย่าง สมมติ", "บุคคล", "0800000001", "คลองขลุง", "ท่ามะเขือ", "โดรนพ่นยา", "โดรนพ่นยาฆ่าหญ้า", "มันสำปะหลัง, อ้อย", "ไร่", "80", "โดรน", "2"],
    ["นายตัวอย่าง สมมติ", "บุคคล", "0800000001", "คลองขลุง", "ท่ามะเขือ", "เตรียมดิน", "ไถพรวน", "มันสำปะหลัง", "ไร่", "350", "รถไถ", "1"]
  ];

  function q(v) { v = String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function templateCsv() {
    return "\ufeff" + [COLUMNS].concat(SAMPLE).map(function (r) { return r.map(q).join(","); }).join("\r\n") + "\r\n";
  }

  // CSV ตามมาตรฐาน RFC 4180 (มีเครื่องหมายคำพูด ขึ้นบรรทัดใหม่ในช่อง) ตัด BOM
  function parseCsv(text) {
    text = String(text).replace(/^\ufeff/, "");
    var rows = [], row = [], f = "", inQ = false, i, c;
    for (i = 0; i < text.length; i++) {
      c = text[i];
      if (inQ) {
        if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else inQ = false; } else f += c;
      } else if (c === '"') inQ = true;
      else if (c === ",") { row.push(f); f = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
      else f += c;
    }
    if (f !== "" || row.length) { row.push(f); rows.push(row); }
    return rows;
  }

  // แปลงตาราง (แถวแรก = หัวคอลัมน์) เป็น {headers, rows:[{หัว:ค่า}], missing:[หัวที่ขาด]}
  function toObjects(table) {
    while (table.length && table[table.length - 1].every(function (c) { return String(c).trim() === ""; })) table.pop(); // ตัดแถวว่างท้ายไฟล์
    if (!table.length) return { headers: [], rows: [], missing: REQUIRED.slice() };
    var headers = table[0].map(function (h) { return String(h).replace(/\s+/g, " ").trim(); });
    var missing = REQUIRED.filter(function (h) { return headers.indexOf(h) < 0; });
    var rows = table.slice(1).map(function (r) {
      var o = {};
      headers.forEach(function (h, i) { if (COLUMNS.indexOf(h) >= 0) o[h] = r[i] == null ? "" : String(r[i]); });
      return o;
    });
    return { headers: headers, rows: rows, missing: missing };
  }

  function loadSheetJs() {
    return new Promise(function (resolve, reject) {
      if (window.XLSX) return resolve(window.XLSX);
      var s = document.createElement("script");
      s.src = SHEETJS;
      s.onload = function () { resolve(window.XLSX); };
      s.onerror = function () { reject(new Error("โหลดตัวอ่านไฟล์ Excel ไม่ได้ ลองบันทึกไฟล์เป็น CSV UTF-8 แล้วเลือกใหม่ หรือตรวจสัญญาณอินเทอร์เน็ต")); };
      document.head.appendChild(s);
    });
  }

  // file → Promise<{rows, missing}>
  function readFile(file) {
    var name = (file.name || "").toLowerCase();
    if (/\.(xlsx|xls)$/.test(name)) {
      return Promise.all([loadSheetJs(), file.arrayBuffer()]).then(function (a) {
        var wb = a[0].read(a[1], { type: "array" });
        var ws = wb.Sheets[wb.SheetNames[0]];
        return toObjects(a[0].utils.sheet_to_json(ws, { header: 1, raw: false, defval: "" }));
      });
    }
    if (/\.(csv|txt)$/.test(name)) {
      return file.text().then(function (t) { return toObjects(parseCsv(t)); });
    }
    return Promise.reject(new Error("รองรับเฉพาะไฟล์ .csv .xlsx .xls เท่านั้น"));
  }

  return { COLUMNS: COLUMNS, REQUIRED: REQUIRED, templateCsv: templateCsv, parseCsv: parseCsv, toObjects: toObjects, readFile: readFile };
})();
