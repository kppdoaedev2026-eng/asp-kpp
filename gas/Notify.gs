/** แจ้งเตือน LINE (ขั้น 2.4, D33) · ส่งแบบ push จาก GAS ปุ่มเปิดหน้าในแอปผ่าน LIFF · ไม่เกิน 4 ข้อความต่องาน
 *  Script Property ที่ต้องตั้ง: LINE_CHANNEL_ACCESS_TOKEN (ห้ามใส่ในโค้ด/ git) · ไม่มี token = ข้ามเงียบ ๆ ระบบยังทำงานปกติ
 *  ข้อความไม่มีเบอร์โทร/ชื่อเกษตรกร/พิกัด */
var NOTIFY_MAX_PER_JOB = 4, LIFF_ID_PUBLIC = '2013321100-iM7Jf67a', FOLLOWUP_HOURS = 24;
var JOBS_NOTIFY_COLS = ['notify_count', 'followup_at'];

function liffUrl_(hash) {
  var id = PropertiesService.getScriptProperties().getProperty('LIFF_ID') || LIFF_ID_PUBLIC;
  return 'https://liff.line.me/' + id + (hash ? '#' + hash : '');
}
function flexMsg_(altText, title, lines, button, hash) {
  return { type: 'flex', altText: altText, contents: { type: 'bubble', body: { type: 'box', layout: 'vertical', spacing: 'md', contents:
    [{ type: 'text', text: title, weight: 'bold', size: 'lg', wrap: true, color: '#1B5E20' }].concat(lines.map(function (t) { return { type: 'text', text: t, wrap: true, size: 'md' }; })) },
    footer: { type: 'box', layout: 'vertical', contents: [{ type: 'button', style: 'primary', color: '#2E7D32', height: 'md', action: { type: 'uri', label: button, uri: liffUrl_(hash) } }] } } };
}
function pushLine_(userId, message) {
  var token = PropertiesService.getScriptProperties().getProperty('LINE_CHANNEL_ACCESS_TOKEN');
  if (!token || !userId) return false;
  try {
    var r = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/push', { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + token }, payload: JSON.stringify({ to: userId, messages: [message] }) });
    var code = r.getResponseCode();
    if (code !== 200) Logger.log('LINE push ' + code);
    return code === 200;
  } catch (e) { Logger.log('LINE push error: ' + e.message); return false; }
}
function ensureNotifyColumns_() {
  var sheet = ss_().getSheetByName('Jobs'), have = headers_(sheet);
  if (JOBS_NOTIFY_COLS.some(function (h) { return have.indexOf(h) < 0; })) syncHeaders_(sheet, ASP_SCHEMA.filter(function (d) { return d.name === 'Jobs'; })[0], []);
}
/** ส่งให้ผู้รับ 1 คนต่อ 1 เหตุการณ์ · นับต่องาน ครบ 4 แล้วไม่ส่งอีก · ไม่โยน error ใส่งานหลัก */
function notifyJob_(jobId, userId, message) {
  try {
    if (!userId || !PropertiesService.getScriptProperties().getProperty('LINE_CHANNEL_ACCESS_TOKEN')) return false;
    ensureNotifyColumns_();
    var j = dbAll_('Jobs').filter(function (x) { return x.job_id === jobId; })[0];
    if (!j || (Number(j.notify_count) || 0) >= NOTIFY_MAX_PER_JOB) return false;
    if (!pushLine_(userId, message)) return false;
    withLock_(function () { dbUpdateNoLock_('Jobs', jobId, { notify_count: (Number(j.notify_count) || 0) + 1 }, 'system'); });
    return true;
  } catch (e) { Logger.log('notify error: ' + e.message); return false; }
}
function farmerLine_(farmerId) { var f = dbAll_('Farmers').filter(function (x) { return x.farmer_id === farmerId; })[0]; return f ? f.line_user_id : ''; }
function providerLine_(providerId) { var p = dbAll_('Providers').filter(function (x) { return x.provider_id === providerId; })[0]; return p ? p.line_user_id : ''; }
function svcName_(sid) { var s = dbAll_('Services').filter(function (x) { return x.service_id === sid; })[0]; return s ? s.name : 'บริการ'; }

function notifyNewJob_(job, actorUserId) {
  noteJob_('new', job, actorUserId);
  var plot = dbAll_('Plots').filter(function (x) { return x.plot_id === job.plot_id; })[0] || {};
  notifyJob_(job.job_id, providerLine_(job.provider_id), flexMsg_('มีคำขอจ้างใหม่', 'มีคำขอจ้างใหม่',
    [svcName_(job.service_id) + ' ' + job.area_rai + ' ไร่', 'พืช: ' + job.crop_at_request + (plot.subdistrict ? ' · ต.' + plot.subdistrict : ''), 'ต้องการวันที่ ' + job.wanted_date], 'ดูและเสนอราคา', 'inbox/' + job.job_id));
}
function notifyOffer_(job, total, actorUserId, stamp) {
  noteJob_(job.status === 'เสนอราคา' ? 'reoffer' : 'offer', job, actorUserId, { total: total, stamp: stamp });
  notifyJob_(job.job_id, farmerLine_(job.farmer_id), flexMsg_('ASP เสนอราคาแล้ว', 'ASP เสนอราคาแล้ว', [svcName_(job.service_id), 'ราคารวม ' + Number(total).toLocaleString('th-TH') + ' บาท', 'กดเพื่อดูรายละเอียดและยืนยันจ้าง'], 'ดูราคาและยืนยันจ้าง', 'jobs'));
}
function notifyConfirmed_(job, actorUserId, stamp) {
  noteJob_('confirm', job, actorUserId, { stamp: stamp });
  notifyJob_(job.job_id, providerLine_(job.provider_id), flexMsg_('เกษตรกรยืนยันจ้างแล้ว', 'เกษตรกรยืนยันจ้างแล้ว', [svcName_(job.service_id) + ' ' + job.area_rai + ' ไร่', 'วันที่ ' + job.wanted_date, 'ดูเบอร์โทรและแผนที่แปลงได้ในแอป'], 'ดูรายละเอียดงาน', 'inbox/' + job.job_id));
  notifyJob_(job.job_id, farmerLine_(job.farmer_id), flexMsg_('ยืนยันจ้างเรียบร้อย', 'ยืนยันจ้างเรียบร้อย', [svcName_(job.service_id) + ' วันที่ ' + job.wanted_date, 'ASP จะติดต่อกลับเพื่อนัดหมาย'], 'ดูงานของฉัน', 'jobs'));
}

/** ตัวตั้งเวลา (ทุกชั่วโมง): งานรอตอบเกิน 24 ชม. → แจ้งเกษตรกรและ ASP (ครั้งเดียวต่องาน) · งานเสร็จเกิน 3 วันยังไม่บันทึกรับเงิน → แจ้ง ASP */
function followupUnanswered() {
  ensureNotifyColumns_();
  var cutoff = Date.now() - FOLLOWUP_HOURS * 3600 * 1000, n = 0, notes = [], box = !!ss_().getSheetByName('Notifications');
  dbAll_('Jobs').forEach(function (j) {
    if (j.status !== 'รอตอบ' || !j.farmer_id || !j.crop_confirmed_at || j.followup_at || !j.requested_at) return;
    if (new Date(j.requested_at).getTime() > cutoff) return;
    var sent = notifyJob_(j.job_id, farmerLine_(j.farmer_id), flexMsg_('ยังไม่มี ASP ตอบ', 'ยังไม่มี ASP ตอบคำขอของคุณ', ['คำขอ ' + svcName_(j.service_id) + ' ส่งไปแล้วเกิน 1 วัน', 'ลองเลือก ASP รายอื่น หรือโทรหา ASP ใกล้แปลง'], 'หา ASP รายอื่น', 'home'));
    if (sent) n++;
    notes.push({ kind: 'unanswered', job: j }, { kind: 'unansweredAsp', job: j });
    if (sent || box) withLock_(function () { dbUpdateNoLock_('Jobs', j.job_id, { followup_at: new Date().toISOString() }, 'system'); });
  });
  noteJobs_(notes.concat(unpaidNotes_()));
  return n;
}
/** เสร็จเกิน 3 วัน (D41) ยังไม่บันทึกรับเงิน · ไม่ย้อนเกิน 30 วัน กันแจ้งซ้ำหลังรายการเก่าถูกล้าง */
var UNPAID_DAYS = 3, UNPAID_MAX_DAYS = 30;
function unpaidNotes_() {
  return dbAll_('Jobs').filter(function (j) {
    var age = (Date.now() - Date.parse(j.done_at)) / 86400000;
    return j.status === 'เสร็จ' && j.pay_status !== 'จ่ายแล้ว' && age > UNPAID_DAYS && age < UNPAID_MAX_DAYS;
  }).map(function (j) { return { kind: 'unpaid', job: j }; });
}
/** คำเสนอราคามีอายุ QUOTE_DAYS วัน (D39): เกินแล้วงานเปลี่ยนเป็น "ยกเลิก" เหตุผล "เสนอราคาหมดอายุ" · เช็กทุกครั้งที่เปิดรายการงาน/กดยืนยัน และทุกชั่วโมงจากตัวตั้งเวลา · แจ้งในกล่องแจ้งเตือน ไม่ส่ง LINE */
var QUOTE_DAYS = 7;
function quoteExpiry_(j) { var t = Date.parse(j.quoted_at); return isNaN(t) ? null : new Date(t + QUOTE_DAYS * 86400000).toISOString(); }
function expireQuotes_() {
  var find = function () { var now = Date.now(); return dbAll_('Jobs').filter(function (j) { var e = j.status === 'เสนอราคา' ? quoteExpiry_(j) : null; return e && Date.parse(e) < now; }); }, old;
  try { if (!find().length) return 0; } catch (e) { return 0; }
  ensureJobColumns_();
  withLock_(function () { old = find(); old.forEach(function (j) { dbUpdateNoLock_('Jobs', j.job_id, { status: 'ยกเลิก', cancelled_at: new Date().toISOString(), cancel_reason: 'เสนอราคาหมดอายุ' }, 'system'); }); }); // อ่านใหม่ในล็อก: งานที่เพิ่งยืนยันต้องไม่ถูกยกเลิก
  var notes = []; old.forEach(function (j) { notes.push({ kind: 'expired', job: j, stamp: j.quoted_at }, { kind: 'expiredAsp', job: j, stamp: j.quoted_at }); });
  noteJobs_(notes);
  return old.length;
}
/** เหลือไม่เกิน 24 ชม. เตือนเกษตรกรครั้งเดียวต่อราคาหนึ่งรอบ */
function noteExpiring_() {
  noteJobs_(dbAll_('Jobs').filter(function (j) { var e = j.status === 'เสนอราคา' ? quoteExpiry_(j) : null; return e && Date.parse(e) - Date.now() < 86400000; })
    .map(function (j) { return { kind: 'expiring', job: j, stamp: j.quoted_at, total: j.group_id ? null : j.agreed_total }; }));
}
function expireQuotesTrigger() { purgeSessions_(); purgeNotes_(); var n = expireQuotes_(); noteExpiring_(); return n; }

/** รันครั้งเดียวใน GAS editor เพื่อตั้งตัวตั้งเวลา (ไม่สร้างซ้ำ) · รันซ้ำได้เมื่อเพิ่มตัวตั้งเวลาใหม่ */
function installTriggers() {
  var have = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); }), made = [];
  ['followupUnanswered', 'expireQuotesTrigger'].forEach(function (fn) { if (have.indexOf(fn) < 0) { ScriptApp.newTrigger(fn).timeBased().everyHours(1).create(); made.push(fn); } });
  return made.length ? 'ตั้งตัวตั้งเวลาเพิ่ม: ' + made.join(', ') : 'มีตัวตั้งเวลาครบแล้ว';
}

/** เกษตรกรกด "ยืนยันจ้าง" หลัง ASP เสนอราคา · หลังนี้ ASP เห็นชื่อ เบอร์ และพิกัดแปลง (D32) */
function jobsConfirm_(ctx, payload) {
  expireQuotes_();
  var f = farmerOf_(ctx), j = dbAll_('Jobs').filter(function (x) { return x.job_id === clean_((payload || {}).job_id) && x.farmer_id === f.farmer_id; })[0];
  if (!j) throw apiError_('NOT_FOUND', 'ไม่พบงานนี้');
  if (j.cancel_reason === 'เสนอราคาหมดอายุ' && j.status === 'ยกเลิก') throw apiError_('EXPIRED', 'ราคาที่ ASP เสนอหมดอายุแล้ว (เกิน ' + QUOTE_DAYS + ' วัน) กรุณาส่งคำขอใหม่หรือติดต่อ ASP');
  if (j.status !== 'เสนอราคา' || j.agreed_total === '' || !j.crop_confirmed_at) throw apiError_('BAD_STATE', 'งานนี้ยังไม่มีราคาที่ ASP เสนอ หรือถูกเปลี่ยนแล้ว โหลดหน้าใหม่แล้วดูอีกครั้ง');
  if (payload.total != null && Number(payload.total) !== Number(j.agreed_total)) throw apiError_('STALE', 'ราคาที่ ASP เสนอเปลี่ยนไปแล้ว กรุณาดูราคาใหม่ก่อนยืนยัน');
  var now = new Date().toISOString();
  withLock_(function () { dbUpdateNoLock_('Jobs', j.job_id, { status: 'ยืนยัน', confirmed_at: now }, actorOf_(ctx)); });
  j.status = 'ยืนยัน'; notifyConfirmed_(j, ctx.userId, now);
  return { job_id: j.job_id, status: 'ยืนยัน' };
}

