/** วงจรงาน (ขั้น 2.5, D34): เริ่มงาน · งานเสร็จ · รับเงิน · ยกเลิก · รีวิว · คำตอบ ASP · แจ้งปัญหา
 *  สถานะเดินตามลำดับเท่านั้น: รอตอบ → เสนอราคา → ยืนยัน → กำลังทำ → เสร็จ (หรือ ยกเลิก) ระบบไม่แตะต้องการโอนเงิน แค่บันทึกว่าจ่ายแล้ว */
var ISSUE_TYPES = ['งานไม่เสร็จ', 'ราคาไม่ตรงที่ตกลง', 'พืชหรือแปลงเสียหาย', 'มารยาทหรือพฤติกรรม', 'อื่น ๆ'];
var SAVED_TIME = ['ใช่', 'ไม่ใช่', 'ไม่แน่ใจ'], PRICE_VS = ['ดีกว่าเดิม', 'เท่าเดิม', 'แพงกว่าเดิม'];
var MAX_REVIEW_TEXT = 300, MAX_ISSUE_TEXT = 500;

function setStatus_(ctx, j, from, patch, msg) {
  if (from.indexOf(j.status) < 0) throw apiError_('BAD_STATE', msg || ('งานนี้อยู่ในสถานะ "' + j.status + '" ทำรายการนี้ไม่ได้'));
  withLock_(function () { dbUpdateNoLock_('Jobs', j.job_id, patch, actorOf_(ctx)); });
}
function jobsStart_(ctx, payload) {
  var p = activeProvider_(ctx), j = ownJob_(p, (payload || {}).job_id);
  setStatus_(ctx, j, ['ยืนยัน'], { status: 'กำลังทำ', started_at: new Date().toISOString() }, 'เริ่มงานได้เมื่อเกษตรกรยืนยันจ้างแล้วเท่านั้น');
  noteJob_('start', j, ctx.userId, { stamp: j.confirmed_at });
  return { job_id: j.job_id, status: 'กำลังทำ' };
}
function jobsFinish_(ctx, payload) {
  payload = payload || {};
  var p = activeProvider_(ctx), j = ownJob_(p, payload.job_id), patch = { status: 'เสร็จ', done_at: new Date().toISOString(), pay_status: j.pay_status || 'ยังไม่จ่าย' };
  if (payload.final_total !== '' && payload.final_total != null) patch.agreed_total = num_(payload.final_total, 0, PRICE_MAX, 'ยอดที่ได้จริง');
  setStatus_(ctx, j, ['กำลังทำ'], patch, 'กด "งานเสร็จ" ได้เมื่องานอยู่ในสถานะ "กำลังทำ" (กด "เริ่มงาน" ก่อน)');
  var f = j.farmer_id ? dbAll_('Farmers').filter(function (x) { return x.farmer_id === j.farmer_id; })[0] : null;
  if (f && j.channel === 'ระบบ' && f.user_id !== p.user_id) try { verifyPhoneOf_(f.user_id, f.phone, 'งานเสร็จครั้งแรก', 'system'); } catch (e) { Logger.log('ยืนยันเบอร์ไม่สำเร็จ: ' + e.message); } // ASP ติดต่อเบอร์นี้และทำงานจนเสร็จแล้ว
  if (groupDone_(j, function (x) { return x.status === 'เสร็จ'; })) noteJob_('finish', j, ctx.userId);
  return { job_id: j.job_id, status: 'เสร็จ', total: patch.agreed_total == null ? j.agreed_total : patch.agreed_total };
}
function jobsPaid_(ctx, payload) {
  var p = activeProvider_(ctx), j = ownJob_(p, (payload || {}).job_id);
  setStatus_(ctx, j, ['กำลังทำ', 'เสร็จ'], { pay_status: 'จ่ายแล้ว' }, 'บันทึกรับเงินได้เมื่อเริ่มงานแล้ว');
  if (groupDone_(j, function (x) { return x.pay_status === 'จ่ายแล้ว'; })) noteJob_('paid', j, ctx.userId);
  return { job_id: j.job_id, pay_status: 'จ่ายแล้ว' };
}
function jobsCancel_(ctx, payload) {
  var f = farmerOf_(ctx), j = dbAll_('Jobs').filter(function (x) { return x.job_id === clean_((payload || {}).job_id) && x.farmer_id === f.farmer_id; })[0];
  if (!j) throw apiError_('NOT_FOUND', 'ไม่พบงานนี้');
  setStatus_(ctx, j, ['รอตอบ', 'เสนอราคา', 'ยืนยัน'], { status: 'ยกเลิก', cancelled_at: new Date().toISOString() }, 'งานที่เริ่มแล้วหรือเสร็จแล้วยกเลิกเองไม่ได้ ติดต่อ ASP หรือแจ้งปัญหา');
  noteJob_('cancel', j, ctx.userId);
  return { job_id: j.job_id, status: 'ยกเลิก' };
}

function ownFarmerJob_(f, id) {
  var j = dbAll_('Jobs').filter(function (x) { return x.job_id === clean_(id) && x.farmer_id === f.farmer_id; })[0];
  if (!j) throw apiError_('NOT_FOUND', 'ไม่พบงานนี้');
  return j;
}
function reviewOf_(jobId) { return dbAll_('Reviews').filter(function (r) { return r.job_id === jobId; })[0] || null; }

function reviewsCreate_(ctx, payload) {
  payload = payload || {};
  var f = farmerOf_(ctx), j = ownFarmerJob_(f, payload.job_id);
  if (j.status !== 'เสร็จ') throw apiError_('BAD_STATE', 'ให้ดาวได้หลังงานเสร็จแล้ว');
  if (reviewOf_(j.job_id)) throw apiError_('DUPLICATE', 'คุณให้ดาวงานนี้ไปแล้ว');
  var rating = Number(payload.rating);
  if (!(rating >= 1 && rating <= 5) || Math.floor(rating) !== rating) throw apiError_('BAD_REQUEST', 'เลือกดาว 1 ถึง 5');
  var comment = clean_(payload.comment); if (comment.length > MAX_REVIEW_TEXT) throw apiError_('BAD_REQUEST', 'ความเห็นยาวเกิน ' + MAX_REVIEW_TEXT + ' ตัวอักษร');
  var saved = clean_(payload.saved_time), pv = clean_(payload.price_vs);
  if (saved && SAVED_TIME.indexOf(saved) < 0) throw apiError_('BAD_REQUEST', 'คำตอบ "ประหยัดเวลา" ไม่ถูกต้อง');
  if (pv && PRICE_VS.indexOf(pv) < 0) throw apiError_('BAD_REQUEST', 'คำตอบ "ราคา" ไม่ถูกต้อง');
  var r;
  withLock_(function () {
    r = dbInsertNoLock_('Reviews', { review_id: newId_('r'), job_id: j.job_id, rating: rating, comment: comment, created_at: new Date().toISOString() }, actorOf_(ctx));
    dbUpdateNoLock_('Jobs', j.job_id, { after_saved_time: saved, after_price_vs_before: pv }, actorOf_(ctx));
    var jobIds = {}; dbAll_('Jobs').forEach(function (x) { if (x.provider_id === j.provider_id) jobIds[x.job_id] = 1; });
    var rs = dbAll_('Reviews').filter(function (x) { return jobIds[x.job_id]; }), sum = 0; rs.forEach(function (x) { sum += Number(x.rating); });
    dbUpdateNoLock_('Providers', j.provider_id, { rating_avg: Math.round(sum / rs.length * 10) / 10 }, 'system');
  });
  noteJob_('review', j, ctx.userId);
  return { review_id: r.review_id };
}
function reviewsReply_(ctx, payload) {
  payload = payload || {};
  var p = activeProvider_(ctx), j = ownJob_(p, payload.job_id), r = reviewOf_(j.job_id);
  if (!r) throw apiError_('NOT_FOUND', 'งานนี้ยังไม่มีรีวิว');
  if (r.provider_reply) throw apiError_('DUPLICATE', 'คุณตอบรีวิวนี้ไปแล้ว');
  var text = clean_(payload.reply); if (!text || text.length > MAX_REVIEW_TEXT) throw apiError_('BAD_REQUEST', 'พิมพ์คำตอบไม่เกิน ' + MAX_REVIEW_TEXT + ' ตัวอักษร');
  withLock_(function () { dbUpdateNoLock_('Reviews', r.review_id, { provider_reply: text, replied_at: new Date().toISOString() }, actorOf_(ctx)); });
  noteJob_('reply', j, ctx.userId);
  return { review_id: r.review_id };
}
function recentReviews_(providerId) {
  if (!ss_().getSheetByName('Reviews') || !ss_().getSheetByName('Jobs')) return [];
  var jobIds = {}; dbAll_('Jobs').forEach(function (x) { if (x.provider_id === providerId) jobIds[x.job_id] = 1; });
  return dbAll_('Reviews').filter(function (x) { return jobIds[x.job_id]; }).sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; }).slice(0, 10)
    .map(function (r) { return { rating: Number(r.rating), comment: r.comment, reply: r.provider_reply || '', date: String(r.created_at).slice(0, 10) }; });   // ไม่มีชื่อผู้รีวิว
}

/** เกษตรกรแจ้งปัญหา → เจ้าหน้าที่ในอำเภอของแปลงเห็น (ขั้น 2.6) */
function issuesCreate_(ctx, payload) {
  payload = payload || {};
  var f = farmerOf_(ctx), j = ownFarmerJob_(f, payload.job_id), type = clean_(payload.type), detail = clean_(payload.detail);
  if (ISSUE_TYPES.indexOf(type) < 0) throw apiError_('BAD_REQUEST', 'เลือกประเภทปัญหา');
  if (!detail || detail.length > MAX_ISSUE_TEXT) throw apiError_('BAD_REQUEST', 'เล่าปัญหาสั้น ๆ ไม่เกิน ' + MAX_ISSUE_TEXT + ' ตัวอักษร');
  var plot = dbAll_('Plots').filter(function (x) { return x.plot_id === j.plot_id; })[0] || {}, i;
  withLock_(function () { i = dbInsertNoLock_('Issues', { issue_id: newId_('i'), job_id: j.job_id, reporter: 'เกษตรกร', type: type, detail: detail, district: plot.district || f.district || '', status: 'ใหม่', created_at: new Date().toISOString() }, actorOf_(ctx)); });
  noteStaff_([i.district], { kind: 'issue_new', title: 'มีเรื่องแจ้งปัญหาใหม่', body: type + (i.district ? ' · อ.' + i.district : ''), link: 'staff/issues', key: 'issue_new:' + i.issue_id }, ctx.userId);
  return { issue_id: i.issue_id };
}
function issuesList_(staff) {
  var mine = staffDistricts_(staff), provs = {}, svcs = {}, jobs = {};
  dbAll_('Providers').forEach(function (p) { provs[p.provider_id] = p; }); dbAll_('Services').forEach(function (s) { svcs[s.service_id] = s; }); dbAll_('Jobs').forEach(function (j) { jobs[j.job_id] = j; });
  var rows = dbAll_('Issues').filter(function (i) { return staff.level === 'จังหวัด' || mine.indexOf(i.district) >= 0; });
  rows.sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; });
  return { issues: rows.slice(0, 200).map(function (i) { var j = jobs[i.job_id] || {};
    return { issue_id: i.issue_id, job_id: i.job_id, type: i.type, detail: i.detail, district: i.district, status: i.status, handled_by: i.handled_by, created_at: i.created_at,
      provider_name: provs[j.provider_id] ? provs[j.provider_id].name : '', service_name: svcs[j.service_id] ? svcs[j.service_id].name : '' }; }) };
}
function issuesUpdate_(ctx, staff, payload) {
  payload = payload || {};
  var i = dbAll_('Issues').filter(function (x) { return x.issue_id === clean_(payload.issue_id); })[0];
  if (!i || (staff.level !== 'จังหวัด' && staffDistricts_(staff).indexOf(i.district) < 0)) throw apiError_('NOT_FOUND', 'ไม่พบเรื่องนี้ในอำเภอของคุณ');
  var st = clean_(payload.status); if (['ใหม่', 'กำลังดำเนินการ', 'ปิดเรื่อง'].indexOf(st) < 0) throw apiError_('BAD_REQUEST', 'สถานะไม่ถูกต้อง');
  withLock_(function () { dbUpdateNoLock_('Issues', i.issue_id, { status: st, handled_by: staff.name || staff.email }, actorOf_(ctx)); });
  if (st !== i.status) {
    var j = dbAll_('Jobs').filter(function (x) { return x.job_id === i.job_id; })[0], f = j && dbAll_('Farmers').filter(function (x) { return x.farmer_id === j.farmer_id; })[0];
    if (f) noteUser_(f.user_id, { kind: 'issue_update', title: st === 'ปิดเรื่อง' ? 'เรื่องที่คุณแจ้ง ปิดเรื่องแล้ว' : st === 'ใหม่' ? 'เรื่องที่คุณแจ้ง เปิดใหม่อีกครั้ง' : 'เจ้าหน้าที่กำลังดูแลเรื่องที่คุณแจ้ง', body: i.type, link: 'jobs/' + j.job_id, key: 'issue:' + i.issue_id + ':' + st + ':' + Date.now() }, ctx.userId);
  }
  return { issue_id: i.issue_id, status: st };
}
