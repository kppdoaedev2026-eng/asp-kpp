/**
 * บัญชีกลางและบัตรผ่านของระบบ (D43)
 * หน้าเว็บแลกโทเค็น LINE เป็นบัตรผ่าน 1 ครั้ง (auth.line) แล้วใช้บัตรผ่านทุกคำขอ อายุ 30 วัน
 * ในแผ่นงาน Sessions เก็บเฉพาะค่าแฮชของบัตร ไม่เก็บตัวจริง และหลังบ้านหา user_id จากบัตรเอง ไม่เชื่อค่าที่หน้าเว็บส่งมา
 */
var SESSION_DAYS = 30;
var SESSION_CACHE_SEC = 300;
var LINKED_SHEETS = ['Farmers', 'Providers', 'Staff']; // แผ่นงานที่อ้างถึง user_id

function bytesHex_(bytes) { return bytes.map(function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join(''); }
function sha256Hex_(text) { return bytesHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text)); }
function sessionHash_(session) { return 'h_' + sha256Hex_(session); }

function requireUser_(ctx) {
  if (!ctx || ctx.kind !== 'user' || !ctx.userId) throw apiError_('LOGIN_REQUIRED', 'กรุณาเข้าสู่ระบบก่อน');
  return ctx;
}

function userById_(userId) { return dbAll_('Users').filter(function (u) { return u.user_id === userId; })[0] || null; }

function userCtx_(u, method) {
  return { kind: 'user', userId: u.user_id, lineUserId: u.line_user_id || '', name: u.name || '', method: method };
}

/** เติม user_id ให้แถวเดิมที่ผูก LINE เดียวกันและยังไม่มีเจ้าของ (เรียกภายใน withLock_) คืนจำนวนแถวที่เติม */
function linkLineRowsNoLock_(userByLine) {
  var n = 0;
  LINKED_SHEETS.forEach(function (name) {
    var sheet = ss_().getSheetByName(name), values = sheet.getDataRange().getValues(), hs = values[0];
    var iL = hs.indexOf('line_user_id'), iU = hs.indexOf('user_id');
    if (iU < 0) throw new Error('แผ่นงาน ' + name + ' ยังไม่มีคอลัมน์ user_id รัน migrateAccounts() ก่อน');
    for (var r = 1; r < values.length; r++) {
      var uid = values[r][iL] && !values[r][iU] ? userByLine[values[r][iL]] : '';
      if (!uid) continue;
      sheet.getRange(r + 1, iU + 1).setValue(uid);   // เขียนเฉพาะช่องเดียว ไม่แตะข้อมูลอื่นในแถว
      audit_(name, values[r][0], 'update', { user_id: '' }, { user_id: uid }, 'system');
      n++;
    }
  });
  return n;
}

/** บัญชีของ LINE นี้ ถ้ายังไม่มีสร้างให้ (ล็อกกันสร้างซ้ำเมื่อกดเข้าพร้อมกัน) */
function findOrCreateLineUser_(sub, name) {
  return withLock_(function () {
    var u = dbAll_('Users').filter(function (x) { return x.line_user_id === sub; })[0];
    if (!u) {
      u = dbInsertNoLock_('Users', { user_id: newId_('u'), name: name || '', line_user_id: sub, created_at: new Date().toISOString(), status: 'ใช้งาน' }, 'system');
    }
    if (u.status === 'ระงับ') throw apiError_('SUSPENDED', 'บัญชีนี้ถูกระงับการใช้งาน ติดต่อเจ้าหน้าที่ สนง.เกษตรจังหวัดกำแพงเพชร');
    var map = {}; map[sub] = u.user_id;
    linkLineRowsNoLock_(map);
    return u;
  });
}

/** ออกบัตรผ่านใหม่ (ไม่ลง AuditLog เพราะไม่ใช่การแก้ข้อมูล) */
function newSession_(userId, method) {
  var session = 's_' + (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  var now = Date.now(), exp = new Date(now + SESSION_DAYS * 86400000).toISOString();
  var row = { session_hash: sessionHash_(session), user_id: userId, method: method, created_at: new Date(now).toISOString(), expires_at: exp };
  withLock_(function () {
    var sheet = ss_().getSheetByName('Sessions');
    sheet.appendRow(headers_(sheet).map(function (h) { return row[h] == null ? '' : row[h]; }));
  });
  return { session: session, expires_at: exp };
}

function loginLine_(idToken) {
  if (!idToken || typeof idToken !== 'string') throw apiError_('LOGIN_REQUIRED', 'กรุณาเข้าสู่ระบบด้วย LINE ก่อน');
  var line = verifyLine_(idToken);
  return newSession_(findOrCreateLineUser_(line.lineUserId, line.name).user_id, 'line');
}

function sessionError_() { return apiError_('AUTH_INVALID', 'หมดเวลาเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่อีกครั้ง'); }

function ctxFromSession_(session) {
  if (typeof session !== 'string' || !/^s_[0-9a-f]{64}$/.test(session)) throw sessionError_();
  var hash = sessionHash_(session), cache = CacheService.getScriptCache(), hit = cache.get('sess_' + hash);
  if (hit) return JSON.parse(hit);
  var row = dbAll_('Sessions').filter(function (s) { return s.session_hash === hash; })[0];
  var left = row ? Math.floor((new Date(row.expires_at).getTime() - Date.now()) / 1000) : 0;
  if (!(left > 0)) throw sessionError_();
  var u = userById_(row.user_id);
  if (!u || u.status === 'ระงับ') throw sessionError_();
  var ctx = userCtx_(u, row.method);
  ctx.sessionHash = hash;
  try { cache.put('sess_' + hash, JSON.stringify(ctx), Math.min(SESSION_CACHE_SEC, left)); } catch (e) { /* แคชไม่ได้ก็อ่านใหม่ครั้งหน้า */ }
  return ctx;
}

/** ลบแถวที่เข้าเงื่อนไขจากล่างขึ้นบน (เรียกภายใน withLock_) คืนแถวที่ลบ */
function deleteRowsNoLock_(sheetName, match) {
  var sheet = ss_().getSheetByName(sheetName), values = sheet.getDataRange().getValues(), hs = values[0], out = [];
  for (var r = values.length - 1; r >= 1; r--) {
    var o = {}; hs.forEach(function (h, c) { o[h] = values[r][c]; });
    if (match(o)) { sheet.deleteRows(r + 1, 1); out.push(o); }
  }
  return out;
}

function dropSessionsNoLock_(match) {
  var cache = CacheService.getScriptCache(), gone = deleteRowsNoLock_('Sessions', match);
  gone.forEach(function (s) { cache.remove('sess_' + s.session_hash); });
  return gone.length;
}

function authLogout_(ctx) {
  if (ctx.sessionHash) withLock_(function () { dropSessionsNoLock_(function (s) { return s.session_hash === ctx.sessionHash; }); });
  return { done: true };
}
function authLogoutAll_(ctx) {
  withLock_(function () { dropSessionsNoLock_(function (s) { return s.user_id === ctx.userId; }); });
  return { done: true };
}

/** ไม่ยอมรับความยินยอม: ลบบัญชีที่เพิ่งสร้าง ถ้ายังไม่มีข้อมูลอื่นผูกอยู่ */
function forgetNewUser_(ctx) {
  withLock_(function () {
    var used = LINKED_SHEETS.some(function (n) { return dbAll_(n).some(function (x) { return x.user_id === ctx.userId; }); });
    if (used) return;
    dropSessionsNoLock_(function (s) { return s.user_id === ctx.userId; });
    CacheService.getScriptCache().remove('lu_' + ctx.lineUserId);
    if (deleteRowsNoLock_('Users', function (u) { return u.user_id === ctx.userId; }).length) audit_('Users', ctx.userId, 'delete', null, { reason: 'ไม่ยอมรับความยินยอม' }, actorOf_(ctx));
  });
}

/** ล้างบัตรหมดอายุ เรียกจากตัวตั้งเวลาเดิม (ยังไม่มีแผ่นงาน = ไม่ทำอะไร) */
function purgeSessions_() {
  if (!ss_().getSheetByName('Sessions')) return 0;
  var now = Date.now(), old = function (s) { return !(new Date(s.expires_at).getTime() > now); };
  if (!dbAll_('Sessions').some(old)) return 0;
  return withLock_(function () { return dropSessionsNoLock_(old); });
}
