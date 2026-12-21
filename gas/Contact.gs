/** บันทึกการกดโทรและคำตอบหลังโทร (ขั้น 1.5, D11) · ContactLogs ไม่เก็บชื่อ/เบอร์/รหัส LINE ของผู้กด */
var CONTACT_DEDUPE_SEC = 30;
var CONTACT_ANSWERS = ['ตกลง', 'ยัง', 'ไม่ตอบ'];
var CONTACT_ANSWER_WINDOW_MS = 24 * 3600 * 1000;

function contactLog_(ctx, payload) {
  payload = payload || {};
  var pid = clean_(payload.provider_id), channel = 'โทร'; // ยังไม่มีปุ่ม LINE ของ ASP
  var p = verifiedProviders_().filter(function (x) { return x.provider_id === pid; })[0];
  if (!p || p.show_public !== 'ใช่') throw apiError_('NOT_FOUND', 'ไม่พบ ASP รายนี้');
  var cache = CacheService.getScriptCache(), key = 'clog_' + ctx.lineUserId + '_' + pid;
  var again = cache.get(key);
  if (again) return { log_id: again, duplicate: true }; // กดซ้ำใน 30 วินาที นับครั้งเดียว
  var cat = clean_(payload.cat_id);
  if (cat && !dbAll_('Categories').some(function (c) { return c.cat_id === cat; })) cat = '';
  var f = findFarmer_(ctx.lineUserId); // อำเภอ/ตำบลมาจากโปรไฟล์ฝั่งหลังบ้าน ไม่รับจากหน้าเว็บ
  var row = withLock_(function () {
    return dbInsertNoLock_('ContactLogs', {
      log_id: newId_('c'), time: new Date().toISOString(), provider_id: pid, channel: channel, cat_id: cat,
      district: f ? f.district : '', subdistrict: f ? f.subdistrict : '', answer: '', job_id: ''
    }, actorOf_(ctx));
  });
  cache.put(key, row.log_id, CONTACT_DEDUPE_SEC);
  return { log_id: row.log_id, duplicate: false, provider_name: p.name };
}

function contactAnswer_(ctx, payload) {
  payload = payload || {};
  var id = clean_(payload.log_id), ans = clean_(payload.answer);
  if (CONTACT_ANSWERS.indexOf(ans) < 0) throw apiError_('BAD_REQUEST', 'คำตอบไม่ถูกต้อง');
  var rec = dbAll_('ContactLogs').filter(function (r) { return r.log_id === id; })[0];
  if (!rec) throw apiError_('NOT_FOUND', 'ไม่พบรายการติดต่อนี้');
  if (rec.answer) return { answered: false, message: 'รายการนี้ตอบไปแล้ว' }; // ตอบได้ครั้งเดียว
  if (Date.now() - new Date(rec.time).getTime() > CONTACT_ANSWER_WINDOW_MS) throw apiError_('EXPIRED', 'รายการนี้หมดเวลาตอบแล้ว');
  dbUpdate_('ContactLogs', id, { answer: ans }, actorOf_(ctx));
  return { answered: true };
}
