/**
 * ชั้นเขียนข้อมูล: ทุกการเพิ่ม/แก้ผ่านฟังก์ชันเหล่านี้ → ล็อกกันชนกัน + เขียน AuditLog (D10, D12)
 * actor = อีเมลเจ้าหน้าที่ หรือ "user:<user_id>" หรือ "system"
 */
function ss_() {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('ยังไม่ได้ตั้งค่าระบบ รัน setupSystem() ก่อน');
  return SpreadsheetApp.openById(id);
}

function headers_(sheet) {
  return sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
}

function audit_(sheetName, recordId, action, oldVal, newVal, actor) {
  var s = ss_().getSheetByName('AuditLog');
  s.appendRow([new Date(), actor || 'system', sheetName, recordId, action,
    oldVal == null ? '' : JSON.stringify(oldVal), newVal == null ? '' : JSON.stringify(newVal)]);
}

function newId_(prefix) {
  return prefix + '_' + Utilities.getUuid().replace(/-/g, '').slice(0, 10);
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/** ปิดบังรหัสผู้ใช้ LINE เบอร์โทร และรหัสผูกบัญชี ก่อนลง AuditLog */
var AUDIT_HIDE = ['line_user_id', 'google_sub', 'google_email', 'phone', 'owner_phone', 'bind_code', 'bind_hash', 'pin_hash', 'reset_hash', 'boundary_geojson', 'lat', 'lng'];
function maskForAudit_(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  var o = {};
  Object.keys(obj).forEach(function (k) { o[k] = AUDIT_HIDE.indexOf(k) >= 0 ? '***' : obj[k]; });
  return o;
}

/** กัน Google Sheets แปลงข้อความเอง: เลข 0 หน้าเบอร์หาย รหัสบัญชี Google 21 หลักถูกปัดเลขท้าย และข้อความที่ขึ้นต้นด้วย = หรือ + กลายเป็นสูตร และวันที่ถูกแปลงชนิด (เครื่องหมาย ' นำหน้าไม่ติดมาตอนอ่าน) */
function cell_(v) { return typeof v === 'string' && /^([=+']|0\d+$|\d{12,}$|\d{4}-\d\d(-\d\d)?$)/.test(v) ? "'" + v : v; }

/** เพิ่มแถว (ไม่ล็อก ใช้ภายใน withLock_ เท่านั้น — LockService ไม่รองรับล็อกซ้อน) */
function dbInsertNoLock_(sheetName, obj, actor) {
  var sheet = ss_().getSheetByName(sheetName);
  if (!sheet) throw new Error('ไม่พบแผ่นงาน ' + sheetName);
  var hs = headers_(sheet);
  sheet.appendRow(hs.map(function (h) { return obj[h] == null ? '' : cell_(obj[h]); }));
  audit_(sheetName, obj[hs[0]], 'insert', null, maskForAudit_(obj), actor);
  return obj;
}

/** เพิ่มแถว: obj = {คอลัมน์: ค่า} คอลัมน์ที่ไม่ระบุเว้นว่าง */
function dbInsert_(sheetName, obj, actor) {
  return withLock_(function () { return dbInsertNoLock_(sheetName, obj, actor); });
}

/** แก้แถวตามคอลัมน์แรก (ไม่ล็อก) คืน {old, now} หรือโยน error ถ้าไม่พบ */
function dbUpdateNoLock_(sheetName, id, patch, actor) {
  var sheet = ss_().getSheetByName(sheetName);
  if (!sheet) throw new Error('ไม่พบแผ่นงาน ' + sheetName);
  var values = sheet.getDataRange().getValues();
  var hs = values[0];
  for (var r = 1; r < values.length; r++) {
    if (String(values[r][0]) === String(id)) {
      var oldObj = {}, newObj = {};
      hs.forEach(function (h, c) { oldObj[h] = values[r][c]; newObj[h] = values[r][c]; });
      var changed = {}, before = {};
      Object.keys(patch).forEach(function (k) {
        if (hs.indexOf(k) < 0) throw new Error('ไม่มีคอลัมน์ ' + k);
        if (String(oldObj[k]) !== String(patch[k])) { before[k] = oldObj[k]; changed[k] = patch[k]; newObj[k] = patch[k]; }
      });
      if (!Object.keys(changed).length) return { old: oldObj, now: newObj };
      sheet.getRange(r + 1, 1, 1, hs.length).setValues([hs.map(function (h) { return cell_(newObj[h]); })]);
      audit_(sheetName, id, 'update', maskForAudit_(before), maskForAudit_(changed), actor);
      return { old: oldObj, now: newObj };
    }
  }
  throw new Error('ไม่พบรายการ ' + id + ' ใน ' + sheetName);
}

function dbUpdate_(sheetName, id, patch, actor) {
  return withLock_(function () { return dbUpdateNoLock_(sheetName, id, patch, actor); });
}

/** อ่านทั้งแผ่นเป็นอาร์เรย์ของ object · เบอร์ที่ชีตเก็บเป็นตัวเลขไว้ก่อนหน้านี้คืนเป็น 10 หลัก และวันที่คืนเป็นข้อความ */
var PHONE_COLS = ['phone', 'owner_phone'], DATE_COLS = { plant_month: 7, wanted_date: 10 };
function readCell_(h, v) {
  if (v === '') return v;
  if (PHONE_COLS.indexOf(h) >= 0) return normalizePhone_(v) || String(v);
  if (DATE_COLS[h] && typeof v.getTime === 'function') return new Date(v.getTime() + 7 * 3600000).toISOString().slice(0, DATE_COLS[h]); // เวลาไทย
  return v;
}
function dbAll_(sheetName) {
  var values = ss_().getSheetByName(sheetName).getDataRange().getValues();
  var hs = values[0];
  return values.slice(1).filter(function (row) { return row[0] !== ''; }).map(function (row) {
    var o = {}; hs.forEach(function (h, c) { o[h] = readCell_(h, row[c]); }); return o;
  });
}
