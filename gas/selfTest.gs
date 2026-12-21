/** รันใน Apps Script หลัง setupSystem() เพื่อตรวจว่าทุกอย่างทำงาน (ทิ้งข้อมูลทดสอบไว้ 0 แถว) */
function selfTest() {
  var out = [];
  var sheets = ss_().getSheets().map(function (s) { return s.getName(); });
  ASP_SCHEMA.forEach(function (d) { if (sheets.indexOf(d.name) < 0) throw new Error('ขาดแผ่นงาน ' + d.name); });
  out.push('✓ มีครบ ' + ASP_SCHEMA.length + ' แผ่นงาน');

  var ping = JSON.parse(doGet({ parameter: { action: 'ping' } }).getContent());
  if (!ping.ok) throw new Error('ping ไม่ผ่าน');
  var cats = JSON.parse(doGet({ parameter: { action: 'categories.list' } }).getContent());
  if (!cats.ok || cats.data.length < 8) throw new Error('หมวดบริการไม่ครบ 8');
  out.push('✓ ping และ categories.list ทำงาน');

  var bad = JSON.parse(doGet({ parameter: { action: 'ไม่มีคำสั่งนี้' } }).getContent());
  if (bad.ok || bad.error.code !== 'UNKNOWN_ACTION') throw new Error('คำสั่งที่ไม่รู้จักต้องถูกปฏิเสธ');
  out.push('✓ คำสั่งที่ไม่รู้จักถูกปฏิเสธ');

  var before = ss_().getSheetByName('AuditLog').getLastRow();
  var id = newId_('test');
  dbInsert_('Reviews', { review_id: id, job_id: 'x', rating: 5 }, 'selfTest');
  dbUpdate_('Reviews', id, { rating: 4 }, 'selfTest');
  var after = ss_().getSheetByName('AuditLog').getLastRow();
  if (after - before !== 2) throw new Error('AuditLog ต้องเพิ่ม 2 แถว (เพิ่ม+แก้) แต่ได้ ' + (after - before));
  var rv = ss_().getSheetByName('Reviews');
  var rows = rv.getDataRange().getValues();
  for (var r = rows.length - 1; r >= 1; r--) if (rows[r][0] === id) rv.deleteRow(r + 1);
  out.push('✓ เพิ่ม/แก้ข้อมูลแล้วเขียน AuditLog ครบ (ลบแถวทดสอบแล้ว)');

  var staff = dbAll_('Staff').filter(function (s) { return s.level === 'จังหวัด' && s.active === 'ใช่'; });
  if (!staff.length) throw new Error('ไม่มีแอดมินจังหวัดในแผ่นงาน Staff');
  out.push('✓ มีแอดมินจังหวัด ' + staff.length + ' คน');
  Logger.log(out.join('\n'));
  return out;
}
