/**
 * setupSystem() — รันครั้งเดียวเพื่อสร้างฐานข้อมูล 14 แผ่นงาน (รันซ้ำได้ ไม่ลบข้อมูลเดิม)
 * วิธีใช้: Apps Script → เลือกฟังก์ชัน setupSystem → Run
 * - ถ้ามี Script Property SHEET_ID ใช้ไฟล์นั้น ถ้าไม่มีสร้างไฟล์ใหม่ใน Drive ของผู้รัน
 * - แอดมินจังหวัดคนแรก: Script Property FIRST_ADMIN_EMAIL (ถ้าไม่ตั้ง ใช้อีเมลของผู้รัน)
 */
function setupSystem() {
  var props = PropertiesService.getScriptProperties();
  var ss = null, created = false, log = [];
  var id = props.getProperty('SHEET_ID');
  if (id) {
    ss = SpreadsheetApp.openById(id);
  } else {
    ss = SpreadsheetApp.create('ASP กำแพงเพชร – ฐานข้อมูล');
    props.setProperty('SHEET_ID', ss.getId());
    created = true;
    log.push('สร้างไฟล์ Google Sheets ใหม่: ' + ss.getUrl());
  }

  ASP_SCHEMA.forEach(function (def) {
    var sheet = ss.getSheetByName(def.name);
    if (!sheet) {
      sheet = ss.insertSheet(def.name);
      log.push('สร้างแผ่นงาน ' + def.name);
    }
    syncHeaders_(sheet, def, log);
    applyValidations_(sheet, def);
  });

  // ลบแผ่นงานเปล่าที่ Google สร้างให้ตอนสร้างไฟล์ใหม่
  ['Sheet1', 'ชีต1'].forEach(function (n) {
    var s = ss.getSheetByName(n);
    if (s && ss.getSheets().length > 1 && s.getLastRow() === 0) ss.deleteSheet(s);
  });

  seedCategories_(ss, log);
  seedFirstAdmin_(ss, log);
  ensureAdminBindCode_(ss, log);

  ensurePhoneSetup_(props, log);
  ensureGoogleSetup_(props, log);

  props.setProperties({ SYSTEM_VERSION: '0.5', SETUP_AT: new Date().toISOString() });
  var summary = 'setupSystem เสร็จ' + (created ? ' (ไฟล์ใหม่)' : '') + '\n' + log.join('\n') + '\nแผ่นงานทั้งหมด: ' +
    ss.getSheets().map(function (s) { return s.getName(); }).join(', ');
  Logger.log(summary);
  return { ok: true, url: ss.getUrl(), sheets: ss.getSheets().length, log: log };
}

/** กุญแจเข้ารหัส PIN สร้างครั้งเดียว ห้ามเปลี่ยน (เปลี่ยนแล้ว PIN ทุกคนใช้ไม่ได้) · รายงานเฉพาะจำนวนเบอร์ทดสอบ ไม่แสดงเบอร์ */
function ensurePhoneSetup_(props, log) {
  if (!props.getProperty('PIN_KEY')) {
    props.setProperty('PIN_KEY', sha256Hex_(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid()));
    log.push('สร้างกุญแจเข้ารหัส PIN แล้ว');
  }
  var list = String(props.getProperty('PHONE_TESTERS') || '').trim();
  log.push(list === 'ทุกคน' ? 'เข้าด้วยเบอร์โทร: เปิดให้ทุกเบอร์' : 'เข้าด้วยเบอร์โทร: เบอร์ทดสอบที่อ่านได้ ' + list.split(/[,;\n]+/).filter(normalizePhone_).length + ' เบอร์ (ตั้งใน PHONE_TESTERS)');
}

function syncHeaders_(sheet, def, log) {
  var want = def.headers;
  var have = sheet.getLastRow() > 0 ? sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0].filter(String) : [];
  if (!have.length) {
    sheet.getRange(1, 1, 1, want.length).setValues([want]);
  } else {
    // ต่อคอลัมน์ใหม่ท้ายตาราง ไม่แตะลำดับเดิม
    var missing = want.filter(function (h) { return have.indexOf(h) < 0; });
    if (missing.length) {
      sheet.getRange(1, have.length + 1, 1, missing.length).setValues([missing]);
      log.push(def.name + ': เพิ่มคอลัมน์ ' + missing.join(', '));
    }
  }
  var n = sheet.getLastColumn();
  sheet.getRange(1, 1, 1, n).setBackground('#154A2E').setFontColor('#FFFFFF').setFontWeight('bold');
  sheet.setFrozenRows(1);
}

function applyValidations_(sheet, def) {
  if (!def.validations) return;
  var hs = headers_(sheet);
  def.validations.forEach(function (v) {
    var c = hs.indexOf(v.col) + 1;
    if (!c) return;
    var rule = SpreadsheetApp.newDataValidation().requireValueInList(v.values, true).setAllowInvalid(false).build();
    sheet.getRange(2, c, 2000, 1).setDataValidation(rule);
  });
}

function seedCategories_(ss, log) {
  var sheet = ss.getSheetByName('Categories');
  if (sheet.getLastRow() > 1) return;
  sheet.getRange(2, 1, ASP_CATEGORIES_SEED.length, 5).setValues(ASP_CATEGORIES_SEED);
  log.push('ใส่หมวดบริการตั้งต้น ' + ASP_CATEGORIES_SEED.length + ' หมวด');
}

function seedFirstAdmin_(ss, log) {
  var sheet = ss.getSheetByName('Staff');
  if (sheet.getLastRow() > 1) return;
  var email = PropertiesService.getScriptProperties().getProperty('FIRST_ADMIN_EMAIL') || Session.getEffectiveUser().getEmail();
  if (!email) { log.push('ข้ามการเพิ่มแอดมิน: ไม่พบอีเมล ตั้ง FIRST_ADMIN_EMAIL แล้วรันซ้ำ'); return; }
  sheet.appendRow([email, 'ผู้ดูแลจังหวัด', 'จังหวัด', 'ทุกอำเภอ', 'ใช่', new Date(), '', '', '']);
  audit_('Staff', email, 'insert', null, { level: 'จังหวัด' }, 'setupSystem');
  log.push('เพิ่มแอดมินจังหวัดคนแรกแล้ว (อีเมลอยู่ในแผ่นงาน Staff เท่านั้น)');
}

/** ถ้ายังไม่มีเจ้าหน้าที่คนไหนผูก LINE สร้างรหัสผูกบัญชี (อายุ 7 วัน) ให้แอดมินคนแรก แสดงในบันทึกการรัน */
function ensureAdminBindCode_(ss, log) {
  var sheet = ss.getSheetByName('Staff');
  var hs = headers_(sheet), vals = sheet.getDataRange().getValues();
  if (vals.length < 2) return;
  var iL = hs.indexOf('line_user_id'), iU = hs.indexOf('user_id'), iC = hs.indexOf('bind_code'), iE = hs.indexOf('bind_expires');
  var anyLinked = vals.slice(1).some(function (r) { return r[iL] || r[iU]; });
  if (anyLinked) return;
  var code = vals[1][iC];
  var expired = vals[1][iE] && new Date(vals[1][iE]).getTime() < Date.now();
  if (!code || expired) {
    code = newBindCode_();
    sheet.getRange(2, iC + 1).setValue(code);
    sheet.getRange(2, iE + 1).setValue(new Date(Date.now() + 7 * 86400000).toISOString());
  }
  log.push('รหัสผูกบัญชีเจ้าหน้าที่ของแอดมินคนแรก (ใช้ในหน้าเว็บภายใน 7 วัน): ' + code);
}
