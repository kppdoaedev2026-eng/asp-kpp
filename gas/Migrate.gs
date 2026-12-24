/**
 * migrateAccounts() — รันครั้งเดียวตอนเปลี่ยนเป็นบัญชีกลาง (ขั้น 4.1) รันซ้ำได้ ไม่สร้างซ้ำ
 * วิธีใช้: Apps Script → เลือกฟังก์ชัน migrateAccounts → Run
 * ลำดับ: สำรองไฟล์ → เพิ่มแผ่นงาน/คอลัมน์ใหม่ (setupSystem) → สร้างบัญชีให้ผู้ใช้ LINE เดิม → ตรวจจำนวนแถว
 * ข้อมูลทดสอบ (LINE id ขึ้นต้น Udemo_) ไม่สร้างบัญชี เพราะไม่มีใครเข้าสู่ระบบ
 */
function migrateAccounts() {
  var name = 'สำรองก่อนย้ายบัญชี ' + new Date().toISOString().slice(0, 16).replace('T', ' ');
  try { ss_().copy(name); } catch (e) { throw new Error('สำรองไฟล์ไม่สำเร็จ จึงยังไม่ได้แก้ข้อมูลใด ๆ (' + e.message + ')'); }
  setupSystem();
  var out = withLock_(function () {
    var count = function () { var o = {}; LINKED_SHEETS.forEach(function (n) { o[n] = dbAll_(n).length; }); return o; };
    var before = count(), users = dbAll_('Users'), map = {}, usersBefore = users.length;
    users.forEach(function (u) { if (u.line_user_id) map[u.line_user_id] = u.user_id; });
    LINKED_SHEETS.forEach(function (n) {
      dbAll_(n).forEach(function (x) {
        var sub = x.line_user_id;
        if (!sub || map[sub] || isDemoLine_(sub)) return;
        map[sub] = dbInsertNoLock_('Users', { user_id: newId_('u'), name: x.name || '', line_user_id: sub, created_at: new Date().toISOString(), status: 'ใช้งาน' }, 'system').user_id;
      });
    });
    var linked = linkLineRowsNoLock_(map), after = count(), unlinked = 0, demo = 0, noLine = 0;
    LINKED_SHEETS.forEach(function (n) {
      dbAll_(n).forEach(function (x) {
        if (x.user_id) return;
        if (!x.line_user_id) noLine++; else if (isDemoLine_(x.line_user_id)) demo++; else unlinked++;
      });
    });
    return { users_before: usersBefore, users_after: dbAll_('Users').length, linked: linked, unlinked: unlinked, demo: demo, no_line: noLine, rows_before: before, rows_after: after, same: JSON.stringify(before) === JSON.stringify(after) };
  });
  Logger.log((out.same && !out.unlinked ? 'ย้ายบัญชีสำเร็จ' : 'ย้ายบัญชีไม่ครบ ส่งข้อความนี้ให้ผู้พัฒนา') +
    '\nไฟล์สำรองใน Google Drive: ' + name +
    '\nบัญชีผู้ใช้ ก่อน ' + out.users_before + ' หลัง ' + out.users_after + ' · ผูกข้อมูลเดิม ' + out.linked + ' แถว · ผูกไม่ได้ ' + out.unlinked +
    '\nไม่มี LINE (เช่น ASP ที่นำเข้า) ' + out.no_line + ' แถว · ข้อมูลทดสอบ ' + out.demo + ' แถว' +
    '\nจำนวนแถวก่อน ' + JSON.stringify(out.rows_before) + ' หลัง ' + JSON.stringify(out.rows_after));
  return out;
}
function isDemoLine_(sub) { return String(sub).indexOf('Udemo_') === 0; }
