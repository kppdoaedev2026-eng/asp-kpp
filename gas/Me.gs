/** ข้อมูลของผู้ใช้ที่ล็อกอิน + ความยินยอม PDPA (D11) */
// เปลี่ยนเลขนี้เมื่อแก้ข้อความความยินยอม ผู้ใช้ทุกคนจะต้องกดยอมรับใหม่ (ต้องตรงกับ CONSENT_VERSION ใน web/js/consent.js)
var CONSENT_VERSION = '2569-12-v1';

function findFarmer_(lineUserId) {
  return dbAll_('Farmers').filter(function (f) { return f.line_user_id === lineUserId; })[0] || null;
}

function actorOf_(ctx) { return 'line:' + String(ctx.lineUserId).slice(0, 8); }

/** คืนเฉพาะข้อมูลของตัวเอง ไม่คืน line_user_id */
function meGet_(ctx) {
  var f = findFarmer_(ctx.lineUserId);
  return {
    display_name: ctx.name,
    consent_version: CONSENT_VERSION,
    consented: !!(f && f.consent_at && String(f.consent_version) === CONSENT_VERSION),
    farmer: f ? { farmer_id: f.farmer_id, name: f.name, district: f.district, subdistrict: f.subdistrict, font_size: f.font_size } : null
  };
}

/** accept=true บันทึก consent_at + เวอร์ชัน; ไม่ยอมรับไม่บันทึกอะไร (ผู้ใช้จะใช้ต่อไม่ได้) */
function meConsent_(ctx, payload) {
  if (!payload || payload.accept !== true) return { consented: false };
  if (payload.version !== CONSENT_VERSION) {
    throw apiError_('CONSENT_VERSION', 'ข้อความความยินยอมมีการปรับปรุง โปรดเปิดหน้าใหม่แล้วอ่านอีกครั้ง');
  }
  return withLock_(function () {
    var now = new Date().toISOString();
    var f = findFarmer_(ctx.lineUserId);
    if (f) {
      dbUpdateNoLock_('Farmers', f.farmer_id, { consent_at: now, consent_version: CONSENT_VERSION }, actorOf_(ctx));
    } else {
      dbInsertNoLock_('Farmers', {
        farmer_id: newId_('f'), line_user_id: ctx.lineUserId, name: ctx.name,
        consent_at: now, consent_version: CONSENT_VERSION, created_at: now
      }, actorOf_(ctx));
    }
    return meGet_(ctx);
  });
}
