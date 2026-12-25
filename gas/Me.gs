/** ข้อมูลของผู้ใช้ที่ล็อกอิน + ความยินยอม PDPA (D11) */
// เปลี่ยนเลขนี้เมื่อแก้ข้อความความยินยอม ผู้ใช้ทุกคนจะต้องกดยอมรับใหม่ (ต้องตรงกับ CONSENT_VERSION ใน web/js/consent.js)
var CONSENT_VERSION = '2569-12-v1';

function findFarmer_(userId) {
  if (!userId) return null;
  return dbAll_('Farmers').filter(function (f) { return f.user_id === userId; })[0] || null;
}

function actorOf_(ctx) { return 'user:' + ctx.userId; }

/** คืนเฉพาะข้อมูลของตัวเอง ไม่คืนรหัสบัญชีหรือ line_user_id */
function meGet_(ctx) {
  var f = findFarmer_(ctx.userId), u = userById_(ctx.userId) || {};
  return {
    logins: { line: !!u.line_user_id, google: !!u.google_sub, phone: !!u.phone },
    method: ctx.method, phone: u.phone ? { number: u.phone, verified: !!u.phone_verified_at } : null,
    google: u.google_sub ? { email: u.google_email } : null,
    staff_blocked: ctx.method === 'phone' && !!staffByUser_(ctx.userId), // เมนูเจ้าหน้าที่ต้องเข้าด้วย LINE หรือ Gmail
    display_name: ctx.name,
    unread: noteUnread_(ctx.userId),
    consent_version: CONSENT_VERSION,
    consented: !!(f && f.consent_at && String(f.consent_version) === CONSENT_VERSION),
    staff: (function () { var st = ctx.method === 'phone' ? null : staffByUser_(ctx.userId); return st ? { name: st.name, level: st.level } : null; })(),
    provider: (function () { var pr = providerByUser_(ctx.userId); return pr ? { provider_id: pr.provider_id, name: pr.name, status: pr.status } : null; })(),
    farmer: f ? { farmer_id: f.farmer_id, name: f.name, district: f.district, subdistrict: f.subdistrict, font_size: f.font_size } : null
  };
}

/** accept=true บันทึก consent_at + เวอร์ชัน; ไม่ยอมรับ = ลบบัญชีที่เพิ่งสร้าง (ผู้ใช้จะใช้ต่อไม่ได้) */
function meConsent_(ctx, payload) {
  if (!payload || payload.accept !== true) { forgetNewUser_(ctx); return { consented: false }; }
  if (payload.version !== CONSENT_VERSION) {
    throw apiError_('CONSENT_VERSION', 'ข้อความความยินยอมมีการปรับปรุง โปรดเปิดหน้าใหม่แล้วอ่านอีกครั้ง');
  }
  return withLock_(function () {
    var now = new Date().toISOString();
    var f = findFarmer_(ctx.userId);
    if (f) {
      dbUpdateNoLock_('Farmers', f.farmer_id, { consent_at: now, consent_version: CONSENT_VERSION }, actorOf_(ctx));
    } else {
      dbInsertNoLock_('Farmers', {
        farmer_id: newId_('f'), user_id: ctx.userId, line_user_id: ctx.lineUserId, name: ctx.name, phone: (userById_(ctx.userId) || {}).phone || '',
        consent_at: now, consent_version: CONSENT_VERSION, created_at: now
      }, actorOf_(ctx));
    }
    return meGet_(ctx);
  });
}

/** ผูกบัญชีกับแถวเจ้าหน้าที่ด้วยรหัสครั้งเดียว (แอดมินสร้างรหัส ≥ 8 ตัวใน Staff.bind_code) */
function staffBind_(ctx, payload) {
  if (ctx.method === 'phone') throw staffMethodError_();
  var cache = CacheService.getScriptCache(), key = 'bindfail_' + ctx.userId;
  if (Number(cache.get(key) || 0) >= 5) throw apiError_('TOO_MANY', 'ใส่รหัสผิดหลายครั้ง กรุณารอ 1 ชั่วโมงแล้วลองใหม่ หรือขอรหัสใหม่จากผู้ดูแลระบบ');
  var code = String((payload && payload.code) || '').trim().toUpperCase();
  var bad = function () {
    cache.put(key, String(Number(cache.get(key) || 0) + 1), 3600);
    return apiError_('BIND_INVALID', 'รหัสไม่ถูกต้องหรือหมดอายุ ตรวจรหัสอีกครั้ง หรือขอรหัสใหม่จากผู้ดูแลระบบ');
  };
  if (code.length < 8) throw bad();
  return withLock_(function () {
    var row = dbAll_('Staff').filter(function (s) {
      return s.active === 'ใช่' && String(s.bind_code).trim().toUpperCase() === code;
    })[0];
    if (!row) throw bad();
    if (row.bind_expires && new Date(row.bind_expires).getTime() < Date.now()) throw bad();
    if (staffByUser_(ctx.userId)) throw apiError_('ALREADY_STAFF', 'บัญชีนี้เป็นเจ้าหน้าที่อยู่แล้ว');
    dbUpdateNoLock_('Staff', row.email, { user_id: ctx.userId, line_user_id: ctx.lineUserId, bind_code: '', bind_expires: '' }, actorOf_(ctx));
    return { name: row.name, level: row.level };
  });
}
