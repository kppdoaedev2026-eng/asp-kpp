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
function maskForAudit_(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  var o = {};
  Object.keys(obj).forEach(function (k) { o[k] = (k === 'line_user_id' || k === 'google_sub' || k === 'google_email' || k === 'phone' || k === 'owner_phone' || k === 'bind_code' || k === 'boundary_geojson' || k === 'lat' || k === 'lng') ? '***' : obj[k]; });
  return o;
}

/** เพิ่มแถว (ไม่ล็อก ใช้ภายใน withLock_ เท่านั้น — LockService ไม่รองรับล็อกซ้อน) */
function dbInsertNoLock_(sheetName, obj, actor) {
  var sheet = ss_().getSheetByName(sheetName);
  if (!sheet) throw new Error('ไม่พบแผ่นงาน ' + sheetName);
  var hs = headers_(sheet);
  sheet.appendRow(hs.map(function (h) { return obj[h] == null ? '' : obj[h]; }));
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
      sheet.getRange(r + 1, 1, 1, hs.length).setValues([hs.map(function (h) { return newObj[h]; })]);
      audit_(sheetName, id, 'update', maskForAudit_(before), maskForAudit_(changed), actor);
      return { old: oldObj, now: newObj };
    }
  }
  throw new Error('ไม่พบรายการ ' + id + ' ใน ' + sheetName);
}

function dbUpdate_(sheetName, id, patch, actor) {
  return withLock_(function () { return dbUpdateNoLock_(sheetName, id, patch, actor); });
}

/** อ่านทั้งแผ่นเป็นอาร์เรย์ของ object */
function dbAll_(sheetName) {
  var values = ss_().getSheetByName(sheetName).getDataRange().getValues();
  var hs = values[0];
  return values.slice(1).filter(function (row) { return row[0] !== ''; }).map(function (row) {
    var o = {}; hs.forEach(function (h, c) { o[h] = row[c]; }); return o;
  });
}
