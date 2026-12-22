/** ทะเบียนพัฒนา ASP (ขั้น 1.7, D29) · เจ้าหน้าที่บันทึกประวัติอบรม ระดับความพร้อม จำนวนเครื่องจักร · ป้ายอบรมแสดงเมื่อมีบันทึกอบรม ≥ 1 รายการ */
var READINESS_LEVELS = ['เริ่มต้น', 'พร้อมรับงาน', 'เต็มรูปแบบ'];
var MAX_TRAININGS = 20;

function trainingsOf_(p) {
  var v = parseJson_(p.trainings, []);
  return Array.isArray(v) ? v : [];
}
function hasTraining_(p) { return trainingsOf_(p).length > 0; }

function providersDevelop_(ctx, staff, payload) {
  var p = findVisibleProvider_(staff, payload && payload.provider_id);
  payload = payload || {};
  var lvl = clean_(payload.readiness_level);
  if (lvl && READINESS_LEVELS.indexOf(lvl) < 0) throw apiError_('BAD_REQUEST', 'ระดับความพร้อมต้องเป็น ' + READINESS_LEVELS.join(' / '));
  var mc = payload.machine_count;
  if (mc === '' || mc == null) mc = '';
  else {
    mc = Number(mc);
    if (!isFinite(mc) || mc < 0 || mc > 999 || Math.floor(mc) !== mc) throw apiError_('BAD_REQUEST', 'จำนวนเครื่องจักรต้องเป็นจำนวนเต็ม 0–999');
  }
  var list = payload.trainings == null ? [] : payload.trainings;
  if (!Array.isArray(list) || list.length > MAX_TRAININGS) throw apiError_('BAD_REQUEST', 'บันทึกการอบรมได้ไม่เกิน ' + MAX_TRAININGS + ' รายการ');
  var today = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10), out = [];
  list.forEach(function (t, i) {
    var course = clean_(t && t.course), date = clean_(t && t.date), org = clean_(t && t.organizer);
    if (!course || course.length > 120) throw apiError_('BAD_REQUEST', 'การอบรมที่ ' + (i + 1) + ': ใส่ชื่อหลักสูตร (ไม่เกิน 120 ตัวอักษร)');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(new Date(date).getTime()) || date > today) throw apiError_('BAD_REQUEST', 'การอบรมที่ ' + (i + 1) + ': วันที่ต้องเป็นปี-เดือน-วัน (ค.ศ.) และไม่เกินวันนี้');
    if (org.length > 120) throw apiError_('BAD_REQUEST', 'การอบรมที่ ' + (i + 1) + ': ชื่อผู้จัดยาวเกินไป');
    out.push({ course: course, date: date, organizer: org });
  });
  dbUpdate_('Providers', p.provider_id, { readiness_level: lvl, machine_count: mc, trainings: JSON.stringify(out) }, actorOf_(ctx));
  return { provider_id: p.provider_id, readiness_level: lvl, machine_count: mc, trainings: out };
}
