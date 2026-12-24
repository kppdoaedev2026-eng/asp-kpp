/**
 * ตรวจตัวตนผู้ใช้ (D43): ทุกคำขอต้องมีบัตรผ่านของระบบ (Accounts.gs) ส่วนโทเค็น LINE ตรวจกับ LINE ตอนเข้าสู่ระบบ ไม่เชื่อ userId ที่หน้าเว็บส่งมา
 * ต้องตั้ง Script Property LIFF_CHANNEL_ID = Channel ID ของ LINE Login channel ที่ผูกกับ LIFF
 */
var LINE_VERIFY_URL = 'https://api.line.me/oauth2/v2.1/verify';
var LINE_ISSUER = 'https://access.line.me';

/** auth = {session, idToken} · มีบัตรผ่านใช้บัตรเท่านั้น · idToken รองรับหน้าเว็บรุ่นเก่าที่ยังค้างในเครื่องผู้ใช้ */
function authenticate_(auth) {
  if (auth && auth.session) return ctxFromSession_(auth.session);
  if (!auth || !auth.idToken) return { kind: 'anonymous' };
  var line = verifyLine_(auth.idToken);
  var cache = CacheService.getScriptCache(), key = 'lu_' + line.lineUserId, hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var ctx = userCtx_(findOrCreateLineUser_(line.lineUserId, line.name), 'line');
  try { cache.put(key, JSON.stringify(ctx), SESSION_CACHE_SEC); } catch (e) { /* แคชไม่ได้ก็อ่านใหม่ครั้งหน้า */ }
  return ctx;
}

/** ตรวจ ID token กับ LINE คืน {kind:'line', lineUserId, name} */
function verifyLine_(idToken) {
  var channelId = PropertiesService.getScriptProperties().getProperty('LIFF_CHANNEL_ID');
  if (!channelId) throw apiError_('AUTH_NOT_READY', 'ระบบยังไม่เปิดให้เข้าสู่ระบบ (ยังไม่ได้ตั้งค่า LINE Login)');

  var cache = CacheService.getScriptCache();
  var key = 'idt_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, idToken));
  var hit = cache.get(key);
  if (hit) return JSON.parse(hit);

  var res = UrlFetchApp.fetch(LINE_VERIFY_URL, {
    method: 'post', payload: { id_token: idToken, client_id: channelId }, muteHttpExceptions: true
  });
  var body = {};
  try { body = JSON.parse(res.getContentText() || '{}'); } catch (e) { body = {}; }
  if (res.getResponseCode() !== 200 || !body.sub || body.aud !== channelId || body.iss !== LINE_ISSUER) {
    var why = res.getResponseCode() !== 200 ? 'LINE ตอบ ' + res.getResponseCode() + ' ' + String(body.error_description || body.error || '').slice(0, 80)
      : body.aud !== channelId ? 'รหัส channel ไม่ตรง (ตรวจ Script Property LIFF_CHANNEL_ID)' : 'ข้อมูลโทเค็นไม่ถูกต้อง';
    var ae = apiError_('AUTH_INVALID', 'การเข้าสู่ระบบหมดอายุ กรุณาเข้าสู่ระบบด้วย LINE ใหม่อีกครั้ง'); ae.detail = why; throw ae;
  }
  var ctx = { kind: 'line', lineUserId: body.sub, name: body.name || '' };
  var ttl = Math.max(1, Math.min(300, (body.exp || 0) - Math.floor(Date.now() / 1000)));
  try { cache.put(key, JSON.stringify(ctx), ttl); } catch (e) { /* แคชไม่ได้ก็ตรวจใหม่ครั้งหน้า */ }
  return ctx;
}

/** รหัสผูกบัญชี 8 ตัว (ไม่มี 0/O/1/I สับสน) */
function newBindCode_() {
  var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid());
  var out = '';
  for (var i = 0; i < 8; i++) out += abc.charAt(bytes[i] & 31);
  return out;
}
