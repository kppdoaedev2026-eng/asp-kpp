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
  var n = noteRows_().filter(function (x) { return x.user_id === userId && !x.read_at; }).length;
  try { cache.put('nc_' + userId, String(n), NOTE_COUNT_SEC); } catch (e) { /* ครั้งหน้านับใหม่ */ }
  return n;
}
/** ถูกเรียกทุกนาทีจากทุกเครื่องที่เปิดอยู่: ใช้แคช และคืนแค่ตัวเลข */
function notesCount_(ctx) { return { unread: noteUnread_(ctx.userId) }; }

function notesList_(ctx) {
  var mine = noteRows_().filter(function (n) { return n.user_id === ctx.userId; });
  mine.sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; });
  return { unread: mine.filter(function (n) { return !n.read_at; }).length, items: mine.slice(0, NOTE_LIST_MAX).map(function (n) {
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
