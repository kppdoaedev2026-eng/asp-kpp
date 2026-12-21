// ตรวจโครงสร้างและตรรกะของ GAS ในเครื่องด้วย Node (จำลอง service ของ Google ไว้แค่ที่ใช้)
// รัน: node gas/test/gas.test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const dir = path.join(__dirname, '..');
const sandbox = { console, Date, JSON, Math, Object, Array, String, Error };
vm.createContext(sandbox);
// เก็บ log ที่จำลอง AuditLog / sheet ในหน่วยความจำ
const store = { sheets: {} };
function mkSheet(name, rows) {
  return { name, rows,
    getLastColumn: () => rows[0].length,
    getRange: (r, c, nr, nc) => ({ getValues: () => [rows[0].slice(c - 1, c - 1 + nc)], setValues: (v) => { rows[r - 1] = v[0]; } }),
    getDataRange: () => ({ getValues: () => rows.map(r => r.slice()) }),
    appendRow: (v) => rows.push(v),
    getRange_: null };
}
const props = { SHEET_ID: 'x' };
sandbox.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => props[k] || null }) };
const cacheStore = {};
sandbox.CacheService = { getScriptCache: () => ({ get: (k) => cacheStore[k] || null, put: (k, v) => { cacheStore[k] = v; } }) };
sandbox.Utilities = { getUuid: () => 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', DigestAlgorithm: { SHA_256: 'sha256' },
  computeDigest: (a, t) => Array.from(require('crypto').createHash('sha256').update(t).digest()),
  base64EncodeWebSafe: (b) => Buffer.from(b).toString('base64url') };
let fetchCalls = [];
let lineReply = { code: 200, body: {} };
sandbox.UrlFetchApp = { fetch: (url, opt) => { fetchCalls.push({ url, opt }); return { getResponseCode: () => lineReply.code, getContentText: () => JSON.stringify(lineReply.body) }; } };
sandbox.Logger = { log() {} };
sandbox.SpreadsheetApp = { openById: () => ({ getSheetByName: (n) => store.sheets[n] }) };
sandbox.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
sandbox.ContentService = { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ getContent: () => t, setMimeType() { return this; } }) };

for (const f of ['Schema.gs', 'Audit.gs', 'Auth.gs', 'Me.gs', 'Api.gs']) vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), sandbox, { filename: f });
const S = vm.runInContext('ASP_SCHEMA', sandbox);

// 1) โครงสร้าง 12 แผ่นงานตามแนวคิด
const names = S.map(s => s.name);
assert.strictEqual(JSON.stringify(names.slice().sort()), JSON.stringify(['AuditLog','Categories','ContactLogs','Farmers','Issues','Jobs','PlotSeasons','Plots','Providers','Reviews','Services','Staff'].sort()));
assert.strictEqual(S.length, 12);
for (const s of S) {
  assert.strictEqual(new Set(s.headers).size, s.headers.length, s.name + ' มีหัวคอลัมน์ซ้ำ');
  s.headers.forEach(h => assert.match(h, /^[a-z][a-z0-9_]*$/, s.name + '.' + h));
  (s.validations || []).forEach(v => assert.ok(s.headers.includes(v.col), s.name + ' validation ' + v.col));
}
const H = n => S.find(s => s.name === n).headers;
// คอลัมน์ที่แนวคิดบังคับ
['repeat_of','group_id','season_id','crop_confirmed_at','area_confirmed_at','booked_by'].forEach(c => assert.ok(H('Jobs').includes(c), 'Jobs.' + c));
['base_lat','base_lng','free_km','fee_mode','fee_bands','fee_per_km','waive_rai','min_charge','verified_by','consent_at'].forEach(c => assert.ok(H('Providers').includes(c), 'Providers.' + c));
// D11: ContactLogs ไม่มีชื่อ/เบอร์/userId ผู้กด
['name','phone','line_user_id','farmer_id'].forEach(c => assert.ok(!H('ContactLogs').includes(c), 'ContactLogs ต้องไม่มี ' + c));
assert.strictEqual(vm.runInContext('ASP_DISTRICTS.length', sandbox), 11);
assert.strictEqual(vm.runInContext('ASP_CATEGORIES_SEED.length', sandbox), 8);

// 2) ไม่มีความลับ/อีเมลในโค้ด GAS
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.gs') || f.endsWith('.json'))) {
  const t = fs.readFileSync(path.join(dir, f), 'utf8');
  assert.ok(!/[\w.+-]+@[\w-]+\.[\w.]+/.test(t.replace(/FIRST_ADMIN_EMAIL/g,'')), f + ' มีอีเมลในโค้ด');
  assert.ok(!/Bearer\s+[A-Za-z0-9]{20,}/.test(t), f + ' มี token');
}

// 3) API: ping / รู้จัก-ไม่รู้จัก action / auth / RBAC
store.sheets.Categories = mkSheet('Categories', [['cat_id','name','icon','color_token','sort'],['soil','เตรียมดิน','t','cat-soil',1],['plant','ปลูก','s','cat-plant',2]]);
store.sheets.Staff = mkSheet('Staff', [['email','name','level','districts','active','created_at'],
  ['prov@x','จ','จังหวัด','ทุกอำเภอ','ใช่',''],['amp@x','อ','อำเภอ','คลองขลุง, ลานกระบือ','ใช่',''],['off@x','ออก','จังหวัด','ทุกอำเภอ','ไม่','']]);
store.sheets.AuditLog = mkSheet('AuditLog', [['time','actor','sheet','record_id','action','old_value','new_value']]);
store.sheets.Reviews = mkSheet('Reviews', [['review_id','job_id','rating','comment','provider_reply','created_at','replied_at']]);
const get = (q) => JSON.parse(sandbox.doGet({ parameter: q }).getContent());
const post = (b) => JSON.parse(sandbox.doPost({ postData: { contents: typeof b === 'string' ? b : JSON.stringify(b) } }).getContent());
assert.strictEqual(get({}).data.version, '1.1');                       // ไม่ระบุ action = ping
assert.strictEqual(post({ action: 'categories.list' }).data.length, 2);
assert.strictEqual(post({ action: 'nope' }).error.code, 'UNKNOWN_ACTION');
assert.strictEqual(post('ไม่ใช่ json').error.code, 'BAD_REQUEST');
assert.strictEqual(post({ action: 'ping', idToken: 'abc' }).ok, true);  // action สาธารณะไม่ตรวจ token
assert.strictEqual(post({ action: 'staff.x', idToken: 'abc' }).error.code, 'AUTH_NOT_READY'); // ส่ง token มาแต่ยังไม่เปิดตรวจ = ปฏิเสธ ไม่ปล่อยผ่าน
const rs = sandbox.requireStaff_;
assert.throws(() => rs({ kind: 'anonymous' }, 'อำเภอ'), /ต้องเข้าสู่ระบบ/);
assert.throws(() => rs({ email: 'who@x' }, 'อำเภอ'), /ไม่พบสิทธิ์/);
assert.throws(() => rs({ email: 'off@x' }, 'อำเภอ'), /ไม่พบสิทธิ์/);          // ปิดใช้งาน
assert.throws(() => rs({ email: 'amp@x' }, 'จังหวัด'), /ระดับจังหวัด/);
assert.strictEqual(rs({ email: 'PROV@X' }, 'จังหวัด').level, 'จังหวัด');     // อีเมลไม่สนตัวพิมพ์
const amp = rs({ email: 'amp@x' }, 'อำเภอ');
assert.ok(sandbox.staffCanSee_(amp, 'คลองขลุง'));
assert.ok(sandbox.staffCanSee_(amp, 'ลานกระบือ'));
assert.ok(!sandbox.staffCanSee_(amp, 'เมืองกำแพงเพชร'));                      // ระดับอำเภอเห็นเฉพาะอำเภอตัวเอง
assert.ok(sandbox.staffCanSee_(rs({ email: 'prov@x' }, 'จังหวัด'), 'ไทรงาม'));

// 4) ชั้นเขียน: insert/update เขียน AuditLog, update ที่ไม่เปลี่ยนค่าไม่เขียน log
sandbox.dbInsert_('Reviews', { review_id: 'r1', job_id: 'j', rating: 5 }, 'tester');
assert.strictEqual(store.sheets.Reviews.rows.length, 2);
assert.strictEqual(store.sheets.AuditLog.rows.length, 2);
sandbox.dbUpdate_('Reviews', 'r1', { rating: 4 }, 'tester');
assert.strictEqual(store.sheets.AuditLog.rows.length, 3);
assert.strictEqual(JSON.parse(store.sheets.AuditLog.rows[2][5]).rating, 5);   // ค่าเดิม
assert.strictEqual(JSON.parse(store.sheets.AuditLog.rows[2][6]).rating, 4);   // ค่าใหม่
assert.throws(() => sandbox.dbUpdate_('Reviews', 'r1', { ไม่มี: 1 }, 't'), /ไม่มีคอลัมน์/);
assert.throws(() => sandbox.dbUpdate_('Reviews', 'zzz', { rating: 1 }, 't'), /ไม่พบรายการ/);

// เวอร์ชันข้อความความยินยอมฝั่งหน้าเว็บต้องตรงกับฝั่งหลังบ้าน
const webV = /VERSION = "([^"]+)"/.exec(fs.readFileSync(path.join(dir, '..', 'web', 'js', 'consent.js'), 'utf8'))[1];
assert.strictEqual(webV, vm.runInContext('CONSENT_VERSION', sandbox), 'CONSENT_VERSION หน้าเว็บกับหลังบ้านไม่ตรงกัน');
// 5) LINE ID token + ความยินยอม PDPA
store.sheets.Farmers = mkSheet('Farmers', [S.find(x => x.name === 'Farmers').headers.slice()]);
const CH = '2001234567';
const goodToken = (sub, name) => { lineReply = { code: 200, body: { iss: 'https://access.line.me', aud: CH, sub, name, exp: Math.floor(Date.now() / 1000) + 3600 } }; };
// ยังไม่ตั้ง LIFF_CHANNEL_ID → ปฏิเสธ ไม่ปล่อยผ่าน
assert.strictEqual(post({ action: 'me.get', idToken: 't' }).error.code, 'AUTH_NOT_READY');
props.LIFF_CHANNEL_ID = CH;
// ไม่ล็อกอิน
assert.strictEqual(post({ action: 'me.get' }).error.code, 'LOGIN_REQUIRED');
assert.strictEqual(post({ action: 'me.consent', payload: { accept: true } }).error.code, 'LOGIN_REQUIRED');
// token ไม่ผ่านการตรวจของ LINE
lineReply = { code: 400, body: { error: 'invalid_request' } };
assert.strictEqual(post({ action: 'me.get', idToken: 'bad' }).error.code, 'AUTH_INVALID');
// token ของ channel อื่น (aud ไม่ตรง) ต้องไม่ผ่านแม้ LINE ตอบ 200
lineReply = { code: 200, body: { iss: 'https://access.line.me', aud: '999', sub: 'Uevil', exp: 9999999999 } };
assert.strictEqual(post({ action: 'me.get', idToken: 'other-channel' }).error.code, 'AUTH_INVALID');
// ผู้ใช้ใหม่ ยังไม่ยินยอม
goodToken('Uabc1234567890', 'สมศักดิ์');
let r = post({ action: 'me.get', idToken: 'tok1' });
assert.ok(r.ok); assert.strictEqual(r.data.consented, false); assert.strictEqual(r.data.farmer, null); assert.strictEqual(r.data.display_name, 'สมศักดิ์');
assert.strictEqual(store.sheets.Farmers.rows.length, 1, 'me.get ต้องไม่สร้างแถวเกษตรกร');
// ส่ง token เดิมซ้ำ ใช้แคช ไม่เรียก LINE ซ้ำ
const n = fetchCalls.length; post({ action: 'me.get', idToken: 'tok1' }); assert.strictEqual(fetchCalls.length, n);
assert.ok(/client_id|id_token/.test(JSON.stringify(fetchCalls[0].opt.payload)));
// ไม่ยอมรับ → ไม่บันทึกอะไร
r = post({ action: 'me.consent', idToken: 'tok1', payload: { accept: false } });
assert.strictEqual(r.data.consented, false); assert.strictEqual(store.sheets.Farmers.rows.length, 1);
// เวอร์ชันข้อความไม่ตรง → ปฏิเสธ
assert.strictEqual(post({ action: 'me.consent', idToken: 'tok1', payload: { accept: true, version: 'old' } }).error.code, 'CONSENT_VERSION');
// ยอมรับ → สร้างเกษตรกร + consent_at
const V = sandbox.CONSENT_VERSION;
r = post({ action: 'me.consent', idToken: 'tok1', payload: { accept: true, version: V } });
assert.strictEqual(r.data.consented, true);
assert.strictEqual(store.sheets.Farmers.rows.length, 2);
const row = store.sheets.Farmers.rows[1], fh = store.sheets.Farmers.rows[0];
assert.strictEqual(row[fh.indexOf('line_user_id')], 'Uabc1234567890');
assert.ok(row[fh.indexOf('consent_at')]); assert.strictEqual(row[fh.indexOf('consent_version')], V);
// ผลลัพธ์ที่ส่งกลับหน้าเว็บไม่มี line_user_id
assert.ok(!JSON.stringify(r).includes('Uabc1234567890'), 'ห้ามส่ง LINE userId กลับไปหน้าเว็บ');
// AuditLog ไม่มี LINE userId เต็ม
assert.ok(!JSON.stringify(store.sheets.AuditLog.rows).includes('Uabc1234567890'), 'AuditLog ต้องปิดบัง LINE userId');
// ยอมรับซ้ำ ไม่สร้างแถวซ้ำ
post({ action: 'me.consent', idToken: 'tok1', payload: { accept: true, version: V } });
assert.strictEqual(store.sheets.Farmers.rows.length, 2);
// ผู้ใช้อีกคนได้แถวของตัวเอง ไม่เห็นของคนแรก
goodToken('Uother000000000', 'อีกคน');
r = post({ action: 'me.get', idToken: 'tok2' });
assert.strictEqual(r.data.consented, false); assert.strictEqual(r.data.farmer, null);
// เปลี่ยนเวอร์ชันข้อความ → ต้องยินยอมใหม่
sandbox.CONSENT_VERSION = 'next';
vm.runInContext("CONSENT_VERSION = 'next'", sandbox);
goodToken('Uabc1234567890', 'สมศักดิ์');
assert.strictEqual(post({ action: 'me.get', idToken: 'tok1b' }).data.consented, false);
// ข้อผิดพลาดภายในไม่หลุดรายละเอียดไปหน้าเว็บ
const savedCats = store.sheets.Categories; store.sheets.Categories = undefined;
r = get({ action: 'categories.list' });
assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, 'ERROR'); assert.ok(!/undefined|TypeError|getDataRange/.test(r.error.message));
store.sheets.Categories = savedCats;
console.log('ผ่านทั้งหมด: โครงสร้าง 12 แผ่นงาน, API, สิทธิ์, AuditLog, ตรวจ LINE token, ความยินยอม PDPA');
