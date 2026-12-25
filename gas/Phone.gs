/**
 * เข้าสู่ระบบด้วยเบอร์โทร + PIN (D43) การผูกหลายทางเข้าในบัญชีเดียว และการตรวจเบอร์โดยเจ้าหน้าที่
 * PIN และรหัสทุกชนิดเก็บเฉพาะค่าที่เข้ารหัสทางเดียวด้วยกุญแจ PIN_KEY ใน Script Properties ไม่มีใครอ่านค่าจริงได้
 * ก่อนขั้น 4.4 ใช้ได้เฉพาะเบอร์ใน Script Property PHONE_TESTERS (คั่นด้วยจุลภาค) · ใส่คำว่า ทุกคน = เปิดให้ทุกเบอร์
 */
var PIN_FAIL_SHORT = 5, PIN_FAIL_LONG = 10, PIN_LOCK_SHORT_MS = 15 * 60000, PIN_LOCK_LONG_MS = 24 * 3600000;
var RESET_HOURS = 24, PROVIDER_BIND_DAYS = 7, CODE_FAIL_MAX = 5, MAX_PENDING_UNVERIFIED = 3;
var PIN_EMPTY = { pin_hash: '', pin_fails: 0, pin_locked_until: '', reset_hash: '', reset_expires: '', reset_requested_at: '' };
var FORGOT_HOURS = 24, FORGOT_MAX_PER_HOUR = 20, SIGNUP_MAX_PER_HOUR = 100, PIN_WRONG_ALERT = 100;

function secretHash_(scope, value) {
  var key = PropertiesService.getScriptProperties().getProperty('PIN_KEY');
  if (!key) throw apiError_('AUTH_NOT_READY', 'ทางเข้าด้วยเบอร์โทรยังไม่พร้อมใช้ (ผู้ดูแลระบบต้องรัน setupSystem ก่อน)');
  return 'k_' + bytesHex_(Utilities.computeHmacSha256Signature(scope + ':' + value, key));
}
function newDigits_(n) {
  var out = '';
  while (out.length < n) Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid()).forEach(function (b) {
    var v = (b + 256) % 256; if (v < 250 && out.length < n) out += v % 10;   // ตัด 250–255 ทิ้ง ให้ทุกเลขมีโอกาสเท่ากัน
  });
  return out;
}

function phoneOpen_(phone) {
  var list = String(PropertiesService.getScriptProperties().getProperty('PHONE_TESTERS') || '').trim();
  return list === 'ทุกคน' || list.split(/[,;\n]+/).map(normalizePhone_).indexOf(phone) >= 0;
}
function openPhone_(raw) {
  var phone = normalizePhone_(raw);
  if (!phone) throw apiError_('BAD_REQUEST', 'เบอร์โทรต้องเป็นตัวเลข 10 หลัก ขึ้นต้นด้วย 0');
  if (!phoneOpen_(phone)) throw apiError_('PHONE_NOT_OPEN', 'ทางเข้าด้วยเบอร์โทรยังเปิดเฉพาะผู้ทดสอบ ตอนนี้เข้าด้วย LINE ได้ตามปกติ');
  return phone;
}
function pinFormat_(pin) {
  if (typeof pin !== 'string' || !/^\d{6}$/.test(pin)) throw apiError_('BAD_REQUEST', 'PIN ต้องเป็นตัวเลข 6 หลัก');
  return pin;
}
function newPin_(pin, phone) {
  pinFormat_(pin);
  if (pin.split('').filter(function (d, i) { return pin.indexOf(d) === i; }).length < 3 || /^(\d{3})\1$|^(\d)\2(\d)\3(\d)\4$/.test(pin) || '01234567890'.indexOf(pin) >= 0 || '09876543210'.indexOf(pin) >= 0 || phone.slice(-6) === pin) {
    throw apiError_('PIN_WEAK', 'PIN นี้เดาง่ายเกินไป ใช้เลขต่างกันอย่างน้อย 3 ตัว ห้ามเลขเรียง เลขซ้ำเป็นชุดแบบ 123123 หรือ 112233 และ 6 ตัวท้ายของเบอร์');
  }
  return pin;
}
function userByPhone_(phone) { return phone ? dbAll_('Users').filter(function (u) { return u.phone === phone; })[0] || null : null; }

function lockedError_(until) {
  var d = new Date(until + 7 * 3600000).toISOString();
  return apiError_('PIN_LOCKED', 'ใส่ PIN ผิดหลายครั้ง ระบบล็อกเบอร์นี้ไว้ถึง ' + d.slice(11, 16) + ' น. วันที่ ' + Number(d.slice(8, 10)) + ' ถ้าผูก LINE หรือ Gmail ไว้ เข้าทางนั้นได้ทันที');
}
/** ตรวจ PIN และนับครั้งที่ผิด (เรียกภายใน withLock_) ระหว่างล็อกไม่รับแม้ PIN ถูก */
function checkPinNoLock_(u, pin) {
  var now = Date.now(), until = u.pin_locked_until ? new Date(u.pin_locked_until).getTime() : 0, actor = 'user:' + u.user_id;
  if (until > now) throw lockedError_(until);
  if (u.pin_hash && secretHash_(u.user_id, pin) === u.pin_hash) {
    if (Number(u.pin_fails) || u.pin_locked_until) dbUpdateNoLock_('Users', u.user_id, { pin_fails: 0, pin_locked_until: '' }, actor);
    return;
  }
  var n = (Number(u.pin_fails) || 0) + 1, ms = n >= PIN_FAIL_LONG ? PIN_LOCK_LONG_MS : n === PIN_FAIL_SHORT ? PIN_LOCK_SHORT_MS : 0;
  dbUpdateNoLock_('Users', u.user_id, { pin_fails: n >= PIN_FAIL_LONG ? 0 : n, pin_locked_until: ms ? new Date(now + ms).toISOString() : '' }, actor);
  if (ms) throw lockedError_(now + ms);
  throw apiError_('PIN_WRONG', 'เบอร์หรือ PIN ไม่ถูกต้อง ใส่ผิดได้อีก ' + ((n < PIN_FAIL_SHORT ? PIN_FAIL_SHORT : PIN_FAIL_LONG) - n) + ' ครั้งก่อนระบบล็อก');
}

// ---------- เข้า สมัคร ลืม PIN (ยังไม่ต้องมีบัตรผ่าน) ----------
function loginPhone_(p) {
  var phone = openPhone_(p.phone), pin = pinFormat_(p.pin);
  var u = withPinLock_(function () {
    var x = userByPhone_(phone);
    if (!x) throw apiError_('PIN_WRONG', 'เบอร์หรือ PIN ไม่ถูกต้อง ถ้ายังไม่เคยใช้เบอร์นี้ กด "สมัครใหม่"');
    checkPinNoLock_(x, pin);
    if (x.status === 'ระงับ') throw apiError_('SUSPENDED', 'บัญชีนี้ถูกระงับการใช้งาน ติดต่อเจ้าหน้าที่ สนง.เกษตรจังหวัดกำแพงเพชร');
    return x;
  });
  return newSession_(u.user_id, 'phone');
}

function signupPhone_(p) {
  var phone = openPhone_(p.phone), name = clean_(p.name), pin = newPin_(p.pin, phone);
  if (name.length < 2 || name.length > 60) throw apiError_('BAD_REQUEST', 'ใส่ชื่อ 2 ถึง 60 ตัวอักษร');
  if (hourCount_('signup', 0) >= SIGNUP_MAX_PER_HOUR) throw apiError_('TOO_MANY', 'ขณะนี้มีคนสมัครมาก ลองใหม่ในอีก 1 ชั่วโมง หรือเข้าด้วย LINE ได้เลย');
  var id = newId_('u'), hash = secretHash_(id, pin);
  withLock_(function () {
    if (userByPhone_(phone)) throw apiError_('PHONE_TAKEN', 'เบอร์นี้มีบัญชีแล้ว กลับไปเข้าสู่ระบบด้วยเบอร์และ PIN เดิม ถ้าคุณไม่เคยสมัคร โทรแจ้งเจ้าหน้าที่ สนง.เกษตร');
    dbInsertNoLock_('Users', { user_id: id, name: name, phone: phone, pin_hash: hash, pin_fails: 0, created_at: new Date().toISOString(), status: 'ใช้งาน' }, 'system');
  });
  if (hourCount_('signup') === SIGNUP_MAX_PER_HOUR) noteGuard_('signup', 'มีคนสมัครด้วยเบอร์ครบ ' + SIGNUP_MAX_PER_HOUR + ' บัญชีใน 1 ชั่วโมง', 'ระบบหยุดรับสมัครด้วยเบอร์จนถึงชั่วโมงถัดไป คนที่มีบัญชีแล้วเข้าได้ตามปกติ');
  return newSession_(id, 'phone');
}

/** กันเดารหัส 8 หลัก: ผิด 5 ครั้งต่อชั่วโมง */
function codeGuard_(key) {
  var cache = CacheService.getScriptCache(), n = Number(cache.get(key) || 0);
  if (n >= CODE_FAIL_MAX) throw apiError_('TOO_MANY', 'ใส่รหัสผิดหลายครั้ง กรุณารอ 1 ชั่วโมงแล้วลองใหม่ หรือขอรหัสใหม่จากเจ้าหน้าที่');
  return function () { cache.put(key, String(n + 1), 3600); return apiError_('CODE_INVALID', 'รหัสไม่ถูกต้องหรือหมดอายุ ตรวจรหัส 8 หลักอีกครั้ง หรือขอรหัสใหม่จากเจ้าหน้าที่'); };
}
function codeAlive_(hash, expires, want) { return !!hash && hash === want && new Date(expires).getTime() > Date.now(); }

function resetPhone_(p) {
  var phone = openPhone_(p.phone), pin = newPin_(p.pin, phone), code = String(p.code == null ? '' : p.code).replace(/\D/g, '');
  var u = withLock_(function () {
    var bad = codeGuard_('rstfail_' + phone), x = userByPhone_(phone);
    if (!x || !codeAlive_(x.reset_hash, x.reset_expires, secretHash_('reset:' + x.user_id, code))) throw bad();
    dbUpdateNoLock_('Users', x.user_id, { pin_hash: secretHash_(x.user_id, pin), pin_fails: 0, pin_locked_until: '', reset_hash: '', reset_expires: '', reset_requested_at: '' }, 'user:' + x.user_id);
    dropSessionsNoLock_(function (s) { return s.user_id === x.user_id && s.method === 'phone'; });
    return x;
  });
  if (u.status === 'ระงับ') throw apiError_('SUSPENDED', 'บัญชีนี้ถูกระงับการใช้งาน ติดต่อเจ้าหน้าที่ สนง.เกษตรจังหวัดกำแพงเพชร');
  return newSession_(u.user_id, 'phone');
}

/** นับเหตุการณ์ของทั้งระบบต่อชั่วโมง (แคชหายได้ ใช้เป็นเพดานกันก่อกวน ไม่ใช่ตัวเลขทางการ) คืนจำนวนหลังนับครั้งนี้ · add = 0 ดูอย่างเดียว */
function hourCount_(name, add) {
  var cache = CacheService.getScriptCache(), key = 'hr_' + name + '_' + Math.floor(Date.now() / 3600000), n = Number(cache.get(key) || 0) + (add === 0 ? 0 : 1);
  if (add !== 0) cache.put(key, String(n), 3600);
  return n;
}
/** แจ้งเจ้าหน้าที่จังหวัดเมื่อมีการใช้งานผิดปกติ เรื่องละ 1 ครั้งต่อชั่วโมง */
function noteGuard_(name, title, body) {
  noteStaff_([], { kind: 'guard', title: title, body: body, link: 'staff/phones', key: 'guard:' + name + ':' + Math.floor(Date.now() / 3600000) });
}
/** withLock_ ที่นับการใส่ PIN ผิดรวมทั้งระบบ · ครบเพดานแจ้งจังหวัดแต่ไม่ปิดทางเข้า ไม่ให้คนก่อกวนใช้ปิดระบบได้ */
function withPinLock_(fn) {
  try { return withLock_(fn); } catch (e) {
    if ((e.code === 'PIN_WRONG' || e.code === 'PIN_LOCKED') && hourCount_('pinwrong') === PIN_WRONG_ALERT) noteGuard_('pin', 'มีการใส่ PIN ผิดมากผิดปกติ', 'ครบ ' + PIN_WRONG_ALERT + ' ครั้งใน 1 ชั่วโมง อาจมีคนไล่เดา PIN ของหลายเบอร์ แจ้งผู้ดูแลระบบให้ตรวจ');
    throw e;
  }
}
/** ขอให้เจ้าหน้าที่โทรกลับเพื่อตั้ง PIN ใหม่ · คำตอบเหมือนกันทุกกรณี ไม่บอกว่าเบอร์นี้มีบัญชีหรือไม่ */
function forgotPhone_(p) {
  var phone = openPhone_(p.phone);
  if (hourCount_('forgot') > FORGOT_MAX_PER_HOUR) throw apiError_('TOO_MANY', 'ขณะนี้มีคนขอความช่วยเหลือมาก ลองใหม่ในอีก 1 ชั่วโมง หรือโทรหาเจ้าหน้าที่ สนง.เกษตร');
  var now = new Date().toISOString(), u = withLock_(function () {
    var x = userByPhone_(phone);
    if (!x || (x.reset_requested_at && Date.now() - new Date(x.reset_requested_at).getTime() < FORGOT_HOURS * 3600000)) return null;
    dbUpdateNoLock_('Users', x.user_id, { reset_requested_at: now }, 'system');
    return x;
  });
  if (u) { var d = (findFarmer_(u.user_id) || {}).district; noteStaff_(d ? [d] : [], { kind: 'pin_help', title: 'มีคนลืม PIN ขอให้โทรกลับ', body: d ? 'อ.' + d : '', link: 'staff/phones', key: 'pin_help:' + u.user_id + ':' + now }); }
  return { done: true };
}

// ---------- ผูกและเลิกผูกทางเข้า ----------
/** บัญชีนี้มีแปลง งาน ASP หรือสิทธิ์เจ้าหน้าที่แล้วหรือยัง */
function accountHasData_(userId) {
  var mine = function (x) { return x.user_id === userId; };
  if (dbAll_('Providers').some(mine) || dbAll_('Staff').some(mine)) return true;
  var ids = dbAll_('Farmers').filter(mine).map(function (f) { return f.farmer_id; });
  return ['Plots', 'Jobs'].some(function (n) { return dbAll_(n).some(function (x) { return x.farmer_id && ids.indexOf(x.farmer_id) >= 0; }); });
}
function hasDataError_() { return apiError_('HAS_DATA', 'บัญชีนั้นมีแปลงหรืองานอยู่แล้ว ระบบไม่รวมบัญชีให้เอง ติดต่อเจ้าหน้าที่ สนง.เกษตรจังหวัดกำแพงเพชร'); }

/** ล้างแคชของทุกบัตรในบัญชีนี้ ให้คำขอถัดไปอ่านข้อมูลใหม่ */
function refreshUser_(userId, lineUserId) {
  var cache = CacheService.getScriptCache();
  dbAll_('Sessions').forEach(function (s) { if (s.user_id === userId) cache.remove('sess_' + s.session_hash); });
  if (lineUserId) cache.remove('lu_' + lineUserId);
}
/** ถอดทางเข้าหนึ่งทาง และตัดบัตรผ่านของทางนั้น (เรียกภายใน withLock_) · ไม่เหลือทางเข้า = ตัดบัตรทั้งหมด */
function detachNoLock_(u, method, actor) {
  var patch = method === 'line' ? { line_user_id: '' } : method === 'google' ? { google_sub: '', google_email: '' } : { phone: '', phone_verified_at: '', phone_verified_by: '' };
  if (method === 'phone') Object.keys(PIN_EMPTY).forEach(function (k) { patch[k] = PIN_EMPTY[k]; });
  var left = (method !== 'line' && u.line_user_id) || (method !== 'phone' && u.phone) || (method !== 'google' && u.google_sub);
  refreshUser_(u.user_id, u.line_user_id);
  dbUpdateNoLock_('Users', u.user_id, patch, actor);
  dropSessionsNoLock_(function (s) { return s.user_id === u.user_id && (!left || s.method === method); });
  if (method === 'line') setLineOnRowsNoLock_(u.user_id, '', actor);
}
/** ปลายทางแจ้งเตือน LINE เดิมยังอ่านจากแถวเกษตรกรและ ASP (จนถึงขั้น 4.6) */
function setLineOnRowsNoLock_(userId, line, actor) {
  ['Farmers', 'Providers'].forEach(function (n) {
    var key = n === 'Farmers' ? 'farmer_id' : 'provider_id';
    dbAll_(n).forEach(function (x) { if (x.user_id === userId) dbUpdateNoLock_(n, x[key], { line_user_id: line }, actor); });
  });
}

function mePhoneSet_(ctx, p) {
  var phone = openPhone_(p.phone), pin = pinFormat_(p.pin), actor = actorOf_(ctx);
  return withPinLock_(function () {
    var me = userById_(ctx.userId), other = userByPhone_(phone), patch = { phone: phone, phone_verified_at: '', phone_verified_by: '', pin_fails: 0, pin_locked_until: '', reset_hash: '', reset_expires: '', reset_requested_at: '' };
    if (me.phone) throw apiError_('BAD_STATE', 'บัญชีนี้ผูกเบอร์อยู่แล้ว เลิกผูกเบอร์เดิมก่อน');
    if (other) {
      if (p.move !== true) throw apiError_('PHONE_TAKEN', 'เบอร์นี้มีบัญชีอยู่แล้ว ถ้าเป็นของคุณ ใส่ PIN เดิมของเบอร์นี้เพื่อย้ายมาผูกกับบัญชีนี้');
      checkPinNoLock_(other, pin);
      if (accountHasData_(other.user_id)) throw hasDataError_();
      patch.phone_verified_at = other.phone_verified_at; patch.phone_verified_by = other.phone_verified_by;
      detachNoLock_(other, 'phone', actor);
    } else newPin_(pin, phone);
    patch.pin_hash = secretHash_(me.user_id, pin);
    dbUpdateNoLock_('Users', me.user_id, patch, actor);
    var f = findFarmer_(me.user_id);
    if (f && !f.phone) dbUpdateNoLock_('Farmers', f.farmer_id, { phone: phone }, actor);
    return { done: true };
  });
}

/** เข้าด้วยเบอร์ต้องใส่ PIN เดิม · เข้าด้วย LINE ตั้งใหม่ได้เลย (ทางแก้เมื่อลืม PIN) · ทุกเครื่องที่เข้าด้วยเบอร์ต้องเข้าใหม่ */
function mePinChange_(ctx, p) {
  var actor = actorOf_(ctx);
  return withPinLock_(function () {
    var u = userById_(ctx.userId);
    if (!u.phone) throw apiError_('BAD_STATE', 'บัญชีนี้ยังไม่ได้ผูกเบอร์โทร');
    var pin = newPin_(p.pin, u.phone);
    if (ctx.method === 'phone') checkPinNoLock_(u, pinFormat_(p.old_pin));
    dbUpdateNoLock_('Users', u.user_id, { pin_hash: secretHash_(u.user_id, pin), pin_fails: 0, pin_locked_until: '', reset_hash: '', reset_expires: '', reset_requested_at: '' }, actor);
    dropSessionsNoLock_(function (s) { return s.user_id === u.user_id && s.method === 'phone'; });
    return { relogin: ctx.method === 'phone' };
  });
}

function meUnlink_(ctx, p) {
  var method = p.method;
  if (['line', 'phone', 'google'].indexOf(method) < 0) throw apiError_('BAD_REQUEST', 'เลือกทางเข้าที่จะเลิกผูก');
  return withLock_(function () {
    var u = userById_(ctx.userId), has = { line: !!u.line_user_id, phone: !!u.phone, google: !!u.google_sub };
    if (!has[method]) throw apiError_('BAD_STATE', 'ทางเข้านี้ไม่ได้ผูกอยู่');
    if (Number(has.line) + Number(has.phone) + Number(has.google) < 2) throw apiError_('LAST_LOGIN', 'ต้องเหลือทางเข้าอย่างน้อย 1 ทาง ผูกทางอื่นก่อนแล้วจึงเลิกผูกทางนี้');
    if (((method === 'line' && !has.google) || (method === 'google' && !has.line)) && staffByUser_(u.user_id)) throw apiError_('BAD_STATE', 'บัญชีเจ้าหน้าที่ต้องผูก LINE หรือ Gmail ไว้อย่างน้อยหนึ่งทาง เพราะเมนูเจ้าหน้าที่เข้าด้วยเบอร์โทรไม่ได้');
    detachNoLock_(u, method, actorOf_(ctx));
    return { relogin: ctx.method === method };
  });
}

function meLineLink_(ctx, p) {
  if (!p.id_token || typeof p.id_token !== 'string') throw apiError_('BAD_REQUEST', 'ยังไม่ได้เข้าสู่ระบบ LINE ลองกดผูก LINE อีกครั้ง');
  var sub, actor = actorOf_(ctx);
  try { sub = verifyLine_(p.id_token).lineUserId; } catch (e) { throw e.code === 'AUTH_INVALID' ? apiError_('LINE_INVALID', 'LINE หมดเวลา กดผูก LINE อีกครั้ง') : e; } // AUTH_INVALID ทำให้หน้าเว็บทิ้งบัตรผ่านที่ยังดีอยู่
  return withLock_(function () {
    var me = userById_(ctx.userId), other = dbAll_('Users').filter(function (u) { return u.line_user_id === sub; })[0];
    if (me.line_user_id === sub) return { done: true };
    if (me.line_user_id) throw apiError_('BAD_STATE', 'บัญชีนี้ผูก LINE อื่นอยู่แล้ว เลิกผูกก่อน');
    if (other) {
      if (accountHasData_(other.user_id)) throw hasDataError_();
      detachNoLock_(other, 'line', actor);
    }
    dbUpdateNoLock_('Users', me.user_id, { line_user_id: sub }, actor);
    setLineOnRowsNoLock_(me.user_id, sub, actor);
    refreshUser_(me.user_id, sub);
    return { done: true };
  });
}

// ---------- การยืนยันเบอร์ ----------
/** บัญชีที่มีแค่เบอร์โทรและยังไม่มีใครยืนยันเบอร์ (ผูก LINE แล้วไม่นับ เพราะตรวจตัวตนกับ LINE ได้) */
function phoneUnverified_(u) { return !!(u && u.phone && !u.phone_verified_at && !u.line_user_id && !u.google_sub); }
function pendingLimit_(ctx) { return phoneUnverified_(userById_(ctx.userId)) ? MAX_PENDING_UNVERIFIED : MAX_PENDING_JOBS; }
function pendingError_(limit) {
  return apiError_('LIMIT', limit < MAX_PENDING_JOBS
    ? 'เบอร์ของคุณยังไม่ได้ยืนยัน จึงมีคำขอที่รอตอบได้ไม่เกิน ' + limit + ' รายการ รอ ASP ตอบก่อน หรือโทรแจ้งเจ้าหน้าที่ สนง.เกษตรให้ยืนยันเบอร์'
    : 'มีคำขอที่รอตอบอยู่ ' + limit + ' รายการแล้ว รอ ASP ตอบก่อน');
}
/** ยืนยันเมื่อเบอร์ที่ติดต่อได้จริงตรงกับเบอร์ของบัญชี */
function verifyPhoneOf_(userId, phone, by, actor) {
  var u = userId ? userById_(userId) : null;
  if (!u || !u.phone || u.phone !== normalizePhone_(phone) || u.phone_verified_at) return;
  dbUpdate_('Users', u.user_id, { phone_verified_at: new Date().toISOString(), phone_verified_by: by }, actor);
}

function phoneRow_(u, f) {
  return { phone: u.phone, name: (f && f.name) || u.name, district: (f && f.district) || '', verified: !!u.phone_verified_at, line: !!u.line_user_id, wants_reset: !!u.reset_requested_at,
    locked: !!u.pin_locked_until && new Date(u.pin_locked_until).getTime() > Date.now(), created_at: u.created_at };
}
/** ระบุเบอร์ = ค้นเบอร์นั้น · ไม่ระบุ = บัญชีที่รอยืนยันเบอร์ในพื้นที่ */
function phonesList_(staff, p) {
  if (clean_(p.phone)) { var hit = staffPhone_(staff, p.phone); return { items: [phoneRow_(hit.u, hit.f)] }; }
  var fs = {}; dbAll_('Farmers').forEach(function (f) { if (f.user_id) fs[f.user_id] = f; });
  var rows = dbAll_('Users').filter(function (u) {
    var d = (fs[u.user_id] || {}).district;
    return u.phone && (!u.phone_verified_at || u.reset_requested_at) && (staff.level === 'จังหวัด' || (d && staffCanSee_(staff, d)));
  }).map(function (u) { return phoneRow_(u, fs[u.user_id]); });
  rows.sort(function (a, b) { return a.wants_reset !== b.wants_reset ? (a.wants_reset ? -1 : 1) : a.created_at < b.created_at ? 1 : -1; });
  return { items: rows.slice(0, 50), total: rows.length };
}
function staffPhone_(staff, raw) {
  var phone = normalizePhone_(raw);
  if (!phone) throw apiError_('BAD_REQUEST', 'เบอร์โทรต้องเป็นตัวเลข 10 หลัก ขึ้นต้นด้วย 0');
  var u = userByPhone_(phone);
  if (!u) throw apiError_('NOT_FOUND', 'ไม่พบบัญชีที่ใช้เบอร์นี้เข้าสู่ระบบ');
  var f = findFarmer_(u.user_id);
  if (f && f.district && !staffCanSee_(staff, f.district)) throw apiError_('FORBIDDEN', 'บัญชีของเบอร์นี้อยู่นอกอำเภอที่คุณดูแล ติดต่อเจ้าหน้าที่จังหวัด');
  return { u: u, f: f };
}
function phonesVerify_(ctx, staff, p) {
  var u = staffPhone_(staff, p.phone).u;
  verifyPhoneOf_(u.user_id, u.phone, staff.name || 'เจ้าหน้าที่', actorOf_(ctx));
  return { verified: true };
}
/** รหัสตั้ง PIN ใหม่ 8 หลัก แสดงให้เจ้าหน้าที่ครั้งเดียว บอกเจ้าของเบอร์ทางโทรศัพท์ */
function phonesResetCode_(ctx, staff, p) {
  var u = staffPhone_(staff, p.phone).u, code = newDigits_(8), exp = new Date(Date.now() + RESET_HOURS * 3600000).toISOString();
  dbUpdate_('Users', u.user_id, { reset_hash: secretHash_('reset:' + u.user_id, code), reset_expires: exp, reset_requested_at: '' }, actorOf_(ctx));
  CacheService.getScriptCache().remove('rstfail_' + u.phone);
  return { code: code, expires_at: exp };
}
/** ปลดเบอร์ที่คนอื่นใช้สมัคร: เบอร์ว่างให้เจ้าของจริงสมัครใหม่ ข้อมูลในบัญชีเดิมไม่ถูกส่งต่อ */
function phonesRelease_(ctx, staff, p) {
  var hit = staffPhone_(staff, p.phone), actor = actorOf_(ctx);
  withLock_(function () {
    detachNoLock_(hit.u, 'phone', actor);
    if (hit.f && hit.f.phone === hit.u.phone) dbUpdateNoLock_('Farmers', hit.f.farmer_id, { phone: '' }, actor);
    audit_('Users', hit.u.user_id, 'release_phone', null, { by: staff.name || staff.email }, actor);
  });
  return { released: true };
}

// ---------- รหัสผูกบัญชีของ ASP ที่นำเข้าจากไฟล์ ----------
function providerBindCode_(ctx, staff, p) {
  var pr = findVisibleProvider_(staff, p.provider_id);
  if (pr.user_id) throw apiError_('BAD_STATE', 'ASP รายนี้ผูกบัญชีแล้ว');
  var code = newDigits_(8), exp = new Date(Date.now() + PROVIDER_BIND_DAYS * 86400000).toISOString();
  dbUpdate_('Providers', pr.provider_id, { bind_hash: secretHash_('provider', code), bind_expires: exp }, actorOf_(ctx));
  return { code: code, expires_at: exp };
}
function providerBind_(ctx, p) {
  if (p.accept !== true) throw apiError_('CONSENT_REQUIRED', 'ต้องกดยอมรับข้อความความยินยอมของ ASP ก่อนผูกบัญชี');
  if (p.version !== ASP_CONSENT_VERSION) throw apiError_('CONSENT_VERSION', 'ข้อความความยินยอมมีการปรับปรุง โปรดเปิดหน้าใหม่แล้วอ่านอีกครั้ง');
  var code = String(p.code == null ? '' : p.code).replace(/\D/g, ''), actor = actorOf_(ctx);
  var pr = withLock_(function () {
    if (providerByUser_(ctx.userId)) throw apiError_('ALREADY_REGISTERED', 'บัญชีนี้เป็น ASP อยู่แล้ว');
    var bad = codeGuard_('aspbind_' + ctx.userId), want = secretHash_('provider', code);
    var row = dbAll_('Providers').filter(function (x) { return !x.user_id && codeAlive_(x.bind_hash, x.bind_expires, want); })[0];
    if (!row) throw bad();
    dbUpdateNoLock_('Providers', row.provider_id, { user_id: ctx.userId, line_user_id: ctx.lineUserId, consent_at: new Date().toISOString(), bind_hash: '', bind_expires: '' }, actor);
    return row;
  });
  verifyPhoneOf_(ctx.userId, pr.phone, 'รหัสผูก ASP', actor); // เจ้าหน้าที่บอกรหัสทางโทรศัพท์ที่เบอร์นี้แล้ว
  return { provider_id: pr.provider_id, name: pr.name, status: pr.status };
}
