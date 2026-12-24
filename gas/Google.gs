/**
 * เข้าสู่ระบบด้วย Gmail (D43, D48)
 * หน้าเว็บได้โทเค็นจากหน้า Google แล้วส่งมาครั้งเดียว ที่นี่ตรวจลายเซ็นกับกุญแจสาธารณะของ Google เองทุกครั้ง
 * จำผู้ใช้ด้วย sub (รหัสประจำบัญชี Google) ไม่ใช่อีเมล เพราะอีเมลเปลี่ยนมือได้
 * Script Properties: GOOGLE_CLIENT_ID · GOOGLE_TESTERS = อีเมลที่เปิดให้ใช้ คั่นด้วยจุลภาค ใส่คำว่า ทุกคน = เปิดทั้งหมด (ขั้น 4.4)
 */
var GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
var GOOGLE_KEYS_SEC = 21600, GOOGLE_KEYS_RETRY_MS = 5 * 60000;
var RSA_SHA256_PREFIX = '3031300d060960864801650304020105000420'; // หัวข้อมูลมาตรฐานของลายเซ็น RS256 (PKCS#1 v1.5)

function googleInvalid_() { return apiError_('GOOGLE_INVALID', 'Google หมดเวลาหรือข้อมูลไม่ถูกต้อง กดเข้าด้วย Gmail อีกครั้ง'); }
function googleClientId_(props) { var id = String(props.getProperty('GOOGLE_CLIENT_ID') || '').trim(); return /^[\w-]+\.apps\.googleusercontent\.com$/.test(id) ? id : ''; }
function b64urlBytes_(s) { while (s.length % 4) s += '='; return Utilities.base64DecodeWebSafe(s); }
function b64urlJson_(s) { return JSON.parse(Utilities.newBlob(b64urlBytes_(s)).getDataAsString('UTF-8')); }

/** กุญแจสาธารณะของ Google ตามเลข kid (เก็บแคช 6 ชั่วโมง) เลขที่ไม่รู้จักจึงขอใหม่ แต่ไม่ถี่กว่า 5 นาที */
function googleKey_(kid) {
  var cache = CacheService.getScriptCache(), hit = cache.get('google_keys'), saved = hit ? JSON.parse(hit) : null;
  if (saved && Object.prototype.hasOwnProperty.call(saved.keys, kid)) return saved.keys[kid];
  if (saved && Date.now() - saved.at < GOOGLE_KEYS_RETRY_MS) return null;
  var keys = {}, n = 0;
  try {
    var res = UrlFetchApp.fetch(GOOGLE_CERTS_URL, { muteHttpExceptions: true });
    if (res.getResponseCode() === 200) JSON.parse(res.getContentText()).keys.forEach(function (k) { if (k.kty === 'RSA' && k.e === 'AQAB') { keys[k.kid] = k.n; n++; } });
  } catch (e) { n = 0; }
  if (!n) throw apiError_('GOOGLE_BUSY', 'ติดต่อ Google ไม่ได้ชั่วคราว ลองใหม่อีกครั้ง หรือเข้าด้วย LINE');
  cache.put('google_keys', JSON.stringify({ at: Date.now(), keys: keys }), GOOGLE_KEYS_SEC);
  return Object.prototype.hasOwnProperty.call(keys, kid) ? keys[kid] : null;
}

/** ตรวจลายเซ็น RS256: ถอดลายเซ็นด้วยกุญแจสาธารณะ (เลขชี้กำลัง 65537) แล้วเทียบกับค่าที่ควรเป็นทั้งก้อน */
function rs256Ok_(text, sigB64, modulusB64) {
  var nHex = bytesHex_(b64urlBytes_(modulusB64)), sHex = bytesHex_(b64urlBytes_(sigB64));
  if (nHex.length < 512 || sHex.length !== nHex.length) return false;
  var n = BigInt('0x' + nHex), s = BigInt('0x' + sHex), m = s;
  if (s >= n) return false;
  for (var i = 0; i < 16; i++) m = (m * m) % n;
  m = (m * s) % n;
  var tail = '00' + RSA_SHA256_PREFIX + sha256Hex_(text), want = '0001';
  while (want.length + tail.length < nHex.length) want += 'ff';
  var got = m.toString(16);
  while (got.length < nHex.length) got = '0' + got;
  return got === want + tail;
}

/** คืน {sub, email, name} หรือโยน error · โทเค็นหนึ่งใบใช้ได้ครั้งเดียว */
function verifyGoogle_(idToken) {
  var props = PropertiesService.getScriptProperties(), clientId = googleClientId_(props);
  if (!clientId) throw apiError_('AUTH_NOT_READY', 'ทางเข้าด้วย Gmail ยังไม่พร้อมใช้ ตอนนี้เข้าด้วย LINE ได้ตามปกติ');
  if (typeof idToken !== 'string' || idToken.length > 4096 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(idToken)) throw googleInvalid_();
  var p = idToken.split('.'), head, c;
  try { head = b64urlJson_(p[0]); c = b64urlJson_(p[1]); } catch (e) { throw googleInvalid_(); }
  if (!head || !c || head.alg !== 'RS256' || typeof head.kid !== 'string') throw googleInvalid_();
  var now = Math.floor(Date.now() / 1000), key;
  if (c.aud !== clientId || (c.iss !== 'https://accounts.google.com' && c.iss !== 'accounts.google.com') || !(Number(c.exp) > now) || !c.sub || c.email_verified !== true) throw googleInvalid_();
  key = googleKey_(head.kid);
  if (!key || !rs256Ok_(p[0] + '.' + p[1], p[2], key)) throw googleInvalid_();
  var email = String(c.email || '').toLowerCase();
  if (!googleOpen_(props, email)) throw apiError_('GOOGLE_NOT_OPEN', 'ทางเข้าด้วย Gmail ยังเปิดเฉพาะผู้ทดสอบ ตอนนี้เข้าด้วย LINE ได้ตามปกติ');
  var cache = CacheService.getScriptCache(), used = 'gtok_' + sha256Hex_(p[0] + '.' + p[1]);
  if (cache.get(used)) throw googleInvalid_();
  cache.put(used, '1', Math.min(21600, Math.max(60, Math.ceil(Number(c.exp) - now) + 60)));
  return { sub: String(c.sub), email: email, name: clean_(c.name).slice(0, 60) };
}
function googleTesters_(props) { return String(props.getProperty('GOOGLE_TESTERS') || '').toLowerCase().split(/[,;\s]+/).filter(function (x) { return /^[^@]+@[^@]+$/.test(x); }); }
function googleOpen_(props, email) { return String(props.getProperty('GOOGLE_TESTERS') || '').trim() === 'ทุกคน' || googleTesters_(props).indexOf(email) >= 0; }
function userByGoogle_(sub) { return dbAll_('Users').filter(function (u) { return String(u.google_sub) === sub; })[0] || null; }

function loginGoogle_(p) {
  var g = verifyGoogle_(p.id_token);
  var u = withLock_(function () {
    var x = userByGoogle_(g.sub);
    if (!x) return dbInsertNoLock_('Users', { user_id: newId_('u'), name: g.name, google_sub: g.sub, google_email: g.email, created_at: new Date().toISOString(), status: 'ใช้งาน' }, 'system');
    if (x.status === 'ระงับ') throw apiError_('SUSPENDED', 'บัญชีนี้ถูกระงับการใช้งาน ติดต่อเจ้าหน้าที่ สนง.เกษตรจังหวัดกำแพงเพชร');
    if (x.google_email !== g.email) dbUpdateNoLock_('Users', x.user_id, { google_email: g.email }, 'user:' + x.user_id);
    return x;
  });
  return newSession_(u.user_id, 'google');
}

/** ผูก Gmail กับบัญชีที่ใช้อยู่ · Gmail ที่มีบัญชีว่างอยู่แล้วย้ายมาได้ ถ้ามีแปลงหรืองานแล้วไม่รวมให้ */
function meGoogleLink_(ctx, p) {
  var g = verifyGoogle_(p.id_token), actor = actorOf_(ctx);
  return withLock_(function () {
    var me = userById_(ctx.userId), other = userByGoogle_(g.sub);
    if (other && other.user_id === me.user_id) return { done: true };
    if (me.google_sub) throw apiError_('BAD_STATE', 'บัญชีนี้ผูก Gmail อื่นอยู่แล้ว เลิกผูกก่อน');
    if (other) {
      if (accountHasData_(other.user_id)) throw hasDataError_();
      detachNoLock_(other, 'google', actor);
    }
    dbUpdateNoLock_('Users', me.user_id, { google_sub: g.sub, google_email: g.email }, actor);
    return { done: true };
  });
}

/** เรียกจาก setupSystem: บอกว่าตั้งค่าครบไหม โดยไม่แสดงอีเมล */
function ensureGoogleSetup_(props, log) {
  if (!props.getProperty('GOOGLE_CLIENT_ID')) { log.push('เข้าด้วย Gmail: ยังไม่ได้ตั้ง GOOGLE_CLIENT_ID'); return; }
  if (!googleClientId_(props)) { log.push('เข้าด้วย Gmail: GOOGLE_CLIENT_ID ไม่ถูกรูปแบบ ต้องลงท้ายด้วย .apps.googleusercontent.com'); return; }
  var ready = 'พร้อม';
  try { googleKey_('-'); if (!rs256SelfTest_()) ready = 'ตรวจลายเซ็นไม่ผ่าน แจ้งผู้พัฒนา'; } catch (e) { ready = 'ไม่พร้อม: ' + e.message; }
  var open = String(props.getProperty('GOOGLE_TESTERS') || '').trim() === 'ทุกคน' ? 'เปิดให้ทุกอีเมล' : 'อีเมลทดสอบที่อ่านได้ ' + googleTesters_(props).length + ' อีเมล (ตั้งใน GOOGLE_TESTERS)';
  log.push('เข้าด้วย Gmail: ' + ready + ' · ' + open);
}

/** ตรวจว่าการคำนวณบน Apps Script ถูกต้อง ด้วยตัวอย่างที่รู้คำตอบ (กุญแจสาธารณะสุ่มทิ้ง ไม่ใช่ความลับ) */
function rs256SelfTest_() {
  var n = '7P0qhl0UTtxrKa_jUnjo6V_aeObLvBH_mCPzO2DUkrAYC-84orGCotoOQWYLRRMZxJMV9T4UIke0NqxsrvqRi1IlE5gbNbwwsaQMv0Df5BxJkE9I8YiINpe1awL0c0qcc1eXl-jPkXDuWur9e5fwJPOt-jumUDEgigNB-z6FiSa9BHyL6wDJUfnI40lG7Lm51VyguMbrWR4X34mUiQssU-KO91_Y7KYMc5sU7dstlLMyyj4Id8xG2Jv0Ch7VTiw7VD-kbbneXaNPionYjtTMXI11cayajGmbKaXIhsskyJmK6ZqsZd9Fr8YKiSVmPZ299son8L7OvqPCrJporRnc7Q';
  var s = 'x53eQ59IbzuBTI05LRAAEFk-OT30bjbHe9dRP1odU1Y7gKOC3ShaG4GNwIbrYMY1ToBGZ6rbgJ6kZ-FiZn3oYmqoAZ9JCMU0yt-bF7q-kVKw-isL19jOkeyPys1XZxvECnPS3DUtjJEpF_ZYEcEZNFFgc7G_EhEUIVA86bacMjrv-Kej0y_e1nmAkfBbZsTU-b1e_HUgHETYASp9Rmdrfg-LERHMFjTgyekTPjh48WaG-9kGRm-v07v2PgMUx6quvIBREzn0-o4-jXXD1ZowOrWmoZ7pKeYFKzYwM4bWyg25AdkaIpDQSmp5_i1OLBsRQQROuvJeI2O0q8Bdw3Dsow';
  return rs256Ok_('asp-kpp rs256 self test', s, n) && !rs256Ok_('asp-kpp rs256 self test!', s, n);
}
