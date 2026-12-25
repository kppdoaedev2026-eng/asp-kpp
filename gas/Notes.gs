/**
 * กล่องแจ้งเตือนในเว็บแอป (ขั้น 4.4, D44) · notePush_ เป็นทางเดียวที่เขียนแผ่นงาน Notifications
 * เรียกหลังงานหลักบันทึกเสร็จและอยู่นอก withLock_ เท่านั้น · เขียนไม่สำเร็จไม่กระทบงานหลัก
 * ข้อความไม่มีเบอร์ ชื่อเกษตรกร ตำบล หรือพิกัด รายละเอียดดูในหน้างานตามสิทธิ์
 */
var NOTE_LIST_MAX = 50, NOTE_COUNT_SEC = 300, NOTE_READ_DAYS = 90, NOTE_UNREAD_DAYS = 180;

/** ตัวตั้งเวลาใช้โค้ดใหม่ก่อนที่เจ้าของจะรัน setupSystem จึงต้องทำงานได้แม้ยังไม่มีแผ่นงาน */
function noteRows_() { return ss_().getSheetByName('Notifications') ? dbAll_('Notifications') : []; }

/**
 * items = [{user_id, kind, title, body, link, key, again}] คืนจำนวนที่เพิ่ม
 * key เดิมของคนเดิมไม่เพิ่มซ้ำ · again = เพิ่มใหม่ได้เมื่อรายการเดิมอ่านแล้ว · actorUserId = ผู้กดเอง ไม่ต้องแจ้ง
 */
function notePush_(items, actorUserId) {
  try {
    var list = items.filter(function (i) { return i && i.user_id && i.user_id !== actorUserId; });
    var sheet = list.length ? ss_().getSheetByName('Notifications') : null;
    if (!sheet) return 0;
    var got = withLock_(function () {
      var state = {}, hs = headers_(sheet), out = [];
      noteRows_().forEach(function (n) { var k = n.user_id + '|' + n.dedupe_key; if (state[k] !== 'unread') state[k] = n.read_at ? 'read' : 'unread'; });
      list.forEach(function (i) {
        var k = i.user_id + '|' + i.key;
        if (state[k] === 'unread' || (state[k] && !i.again)) return;
        state[k] = 'unread';
        var row = { note_id: newId_('n'), user_id: i.user_id, kind: i.kind, title: i.title, body: i.body, link: i.link, dedupe_key: i.key, created_at: new Date().toISOString() };
        sheet.appendRow(hs.map(function (h) { return row[h] == null ? '' : cell_(row[h]); }));
        out.push(i.user_id);
      });
      SpreadsheetApp.flush();   // ให้คำขอถัดไปที่รอล็อกเห็นแถวใหม่ จึงกันซ้ำได้
      return out;
    });
    got.forEach(noteForget_);
    return got.length;
  } catch (e) { Logger.log('แจ้งเตือนไม่สำเร็จ: ' + e.message); return 0; }
}

function noteForget_(userId) { CacheService.getScriptCache().remove('nc_' + userId); }
function noteUnread_(userId) {
  var cache = CacheService.getScriptCache(), hit = cache.get('nc_' + userId);
  if (hit !== null) return Number(hit);
  return noteKeep_(userId, noteRows_().filter(function (x) { return x.user_id === userId && !x.read_at; }).length);
}
function noteKeep_(userId, n) {
  try { CacheService.getScriptCache().put('nc_' + userId, String(n), NOTE_COUNT_SEC); } catch (e) { /* ครั้งหน้านับใหม่ */ }
  return n;
}
/** ถูกเรียกทุกนาทีจากทุกเครื่องที่เปิดอยู่: ใช้แคช และคืนแค่ตัวเลข */
function notesCount_(ctx) { return { unread: noteUnread_(ctx.userId) }; }

function notesList_(ctx) {
  var mine = noteRows_().filter(function (n) { return n.user_id === ctx.userId; });
  mine.sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; });
  return { unread: noteKeep_(ctx.userId, mine.filter(function (n) { return !n.read_at; }).length), items: mine.slice(0, NOTE_LIST_MAX).map(function (n) {
    return { id: n.note_id, kind: n.kind, title: n.title, body: n.body, link: n.link, created_at: n.created_at, unread: !n.read_at };
  }) };
}
function notesRead_(ctx, p) {
  var id = clean_(p && p.id), all = !!p && p.all === true;
  if (!id && !all) throw apiError_('BAD_REQUEST', 'ไม่พบรายการแจ้งเตือนนี้');
  var sheet = ss_().getSheetByName('Notifications');
  if (sheet) withLock_(function () {
    var values = sheet.getDataRange().getValues(), hs = values[0], iId = hs.indexOf('note_id'), iU = hs.indexOf('user_id'), iR = hs.indexOf('read_at'), now = new Date().toISOString();
    for (var r = 1; r < values.length; r++) {
      if (values[r][iU] === ctx.userId && !values[r][iR] && (all || values[r][iId] === id)) sheet.getRange(r + 1, iR + 1).setValue(now);
    }
    SpreadsheetApp.flush();
  });
  noteForget_(ctx.userId);
  return notesCount_(ctx);
}

/** อ่านแล้วเก็บ 90 วัน ยังไม่อ่านเก็บ 180 วัน (เรียกจากตัวตั้งเวลารายชั่วโมง) */
function purgeNotes_() {
  var now = Date.now(), old = function (n) {
    return n.read_at ? now - new Date(n.read_at).getTime() >= NOTE_READ_DAYS * 86400000 : now - new Date(n.created_at).getTime() >= NOTE_UNREAD_DAYS * 86400000;
  };
  if (!noteRows_().some(old)) return 0;
  var gone = withLock_(function () { return deleteRowsNoLock_('Notifications', old); });
  gone.forEach(function (n) { noteForget_(n.user_id); });
  return gone.length;
}

// ---------- เหตุการณ์ของงานจ้าง ----------
/** again = เกิดได้หลายครั้งในงานเดียว: แจ้งใหม่เมื่อรายการเดิมอ่านแล้ว */
var NOTE_JOB = {
  'new': { to: 'asp', title: 'มีคำขอจ้างใหม่' },
  offer: { to: 'farmer', title: 'ASP เสนอราคาแล้ว' },
  reoffer: { to: 'farmer', title: 'ASP แก้ราคาแล้ว', kind: 'offer' },
  decline: { to: 'farmer', title: 'ASP ไม่รับงานนี้ ลองเลือกรายอื่น', again: true },
  confirm: { to: 'asp', title: 'เกษตรกรยืนยันจ้างแล้ว' },
  mismatch: { to: 'farmer', title: 'ASP แจ้งว่าพืชไม่ตรง ช่วยยืนยันพืชอีกครั้ง', again: true },
  recrop: { to: 'asp', title: 'เกษตรกรยืนยันพืชแล้ว เสนอราคาได้เลย', again: true },
  cancel: { to: 'asp', title: 'เกษตรกรยกเลิกคำขอ', again: true },
  start: { to: 'farmer', title: 'ASP เริ่มงานแล้ว' },
  finish: { to: 'farmer', title: 'งานเสร็จแล้ว ให้ดาว ASP ได้เลย' },
  paid: { to: 'farmer', title: 'ASP บันทึกรับเงินแล้ว' },
  unanswered: { to: 'farmer', title: 'ยังไม่มี ASP ตอบเกิน 1 วัน ลองเลือกรายอื่น' },
  unansweredAsp: { to: 'asp', title: 'มีคำขอรอคุณตอบเกิน 1 วันแล้ว', kind: 'unanswered' },
  expiring: { to: 'farmer', title: 'ราคาที่ ASP เสนอจะหมดอายุภายใน 1 วัน' },
  expired: { to: 'farmer', title: 'ราคาหมดอายุแล้ว ยังต้องการจ้าง ส่งคำขอใหม่ได้' },
  expiredAsp: { to: 'asp', title: 'ราคาที่คุณเสนอหมดอายุแล้ว', kind: 'expired' },
  unpaid: { to: 'asp', title: 'งานเสร็จแล้ว ยังไม่ได้บันทึกรับเงิน' },
  review: { to: 'asp', title: 'มีรีวิวใหม่', perJob: true },
  reply: { to: 'farmer', title: 'ASP ตอบรีวิวของคุณแล้ว', perJob: true }
};
var MONTHS_TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
function noteDate_(ymd) { var m = /^\d{4}-(\d\d)-(\d\d)/.exec(String(ymd || '')); return m ? Number(m[2]) + ' ' + MONTHS_TH[Number(m[1]) - 1] : ''; }

/**
 * list = [{kind, job, stamp, total}] แปลงเป็นรายการถึงเกษตรกรหรือ ASP ของงาน · งานกลุ่มรวมเป็น 1 รายการ (key ใช้ group_id)
 * stamp = เวลาของเหตุการณ์ ใช้เมื่อเหตุการณ์ชนิดเดียวกันเกิดใหม่ได้ เช่น เสนอราคารอบใหม่
 */
function noteJobs_(list, actorUserId) {
  try {
    if (!list.length || !ss_().getSheetByName('Notifications')) return 0;
    var users = { farmer: {}, asp: {} }, svcs = {}, groups = {};
    dbAll_('Farmers').forEach(function (f) { users.farmer[f.farmer_id] = f.user_id; });
    dbAll_('Providers').forEach(function (p) { users.asp[p.provider_id] = p.user_id; });
    dbAll_('Services').forEach(function (s) { svcs[s.service_id] = s.name; });
    if (list.some(function (x) { return x.job.group_id; })) dbAll_('Jobs').forEach(function (j) { if (j.group_id) (groups[j.group_id] = groups[j.group_id] || []).push(j); });
    return notePush_(list.map(function (x) {
      var d = NOTE_JOB[x.kind], j = x.job, kind = d.kind || x.kind, g = !d.perJob && groups[j.group_id] || null;
      var rai = g ? g.reduce(function (a, y) { return a + Number(y.area_rai); }, 0) : Number(j.area_rai);
      var body = [svcs[j.service_id] || 'บริการ', g ? 'จ้างรวมกลุ่ม ' + g.length + ' แปลง' : '', j.crop_at_request, Math.round(rai * 100) / 100 + ' ไร่',
        x.total == null ? '' : 'รวม ' + Number(x.total).toLocaleString('en-US') + ' บาท', j.wanted_date ? 'ต้องการวันที่ ' + noteDate_(j.wanted_date) : ''].filter(Boolean).join(' · ');
      return { user_id: users[d.to][d.to === 'asp' ? j.provider_id : j.farmer_id], kind: kind, title: d.title, body: body, link: (d.to === 'asp' ? 'inbox/' : 'jobs/') + j.job_id,
        key: [kind, d.to, d.perJob ? j.job_id : j.group_id || j.job_id].concat(x.stamp || []).join(':'), again: d.again };
    }), actorUserId);
  } catch (e) { Logger.log('แจ้งเตือนไม่สำเร็จ: ' + e.message); return 0; }
}
function noteJob_(kind, job, actorUserId, extra) {
  return noteJobs_([{ kind: kind, job: job, stamp: extra && extra.stamp, total: extra && extra.total }], actorUserId);
}
/** งานเดี่ยว = จริงเสมอ · งานกลุ่ม = ทุกแปลงที่ไม่ยกเลิกเข้าเงื่อนไขแล้ว (อ่านหลังบันทึก) */
function groupDone_(j, test) {
  try { return !j.group_id || groupJobs_(j.group_id, function (x) { return x.status !== 'ยกเลิก'; }).every(test); } catch (e) { return false; }
}

// ---------- เหตุการณ์ถึงเจ้าหน้าที่ ----------
/** เจ้าหน้าที่อำเภอที่ดูแลพื้นที่นั้นและผูกบัญชีแล้ว · ไม่มีเลย = เจ้าหน้าที่จังหวัด */
function staffUsers_(districts) {
  var on = dbAll_('Staff').filter(function (s) { return s.user_id && s.active === 'ใช่'; });
  var near = on.filter(function (s) { return s.level !== 'จังหวัด' && districts.some(function (d) { return staffCanSee_(s, d); }); });
  return (near.length ? near : on.filter(function (s) { return s.level === 'จังหวัด'; })).map(function (s) { return s.user_id; });
}
/** note = {kind, title, body, link, key} */
function noteStaff_(districts, note, actorUserId) {
  try {
    return notePush_(staffUsers_(districts).map(function (uid) { return { user_id: uid, kind: note.kind, title: note.title, body: note.body, link: note.link, key: note.key }; }), actorUserId);
  } catch (e) { Logger.log('แจ้งเตือนไม่สำเร็จ: ' + e.message); return 0; }
}
function noteUser_(userId, note, actorUserId) {
  return notePush_([{ user_id: userId, kind: note.kind, title: note.title, body: note.body, link: note.link, key: note.key }], actorUserId);
}
