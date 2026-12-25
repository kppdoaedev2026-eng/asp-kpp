// ตรวจโครงสร้างและตรรกะของ GAS ในเครื่องด้วย Node (จำลอง service ของ Google ไว้แค่ที่ใช้)
// รัน: node gas/test/gas.test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const dir = path.join(__dirname, '..');
const sandbox = { console, Date, JSON, Math, Object, Array, String, Error };
vm.createContext(sandbox);
// เก็บ log ที่จำลอง AuditLog / sheet ในหน่วยความจำ
const store = { sheets: {} };
// เหมือน Google Sheets: ข้อความที่เป็นตัวเลขกลายเป็นตัวเลข (เลข 0 หน้าเบอร์หาย) ขึ้นต้นด้วย ' = เก็บเป็นข้อความ
const asCell = v => typeof v !== 'string' ? v : v[0] === "'" ? v.slice(1) : /^\d+$/.test(v) ? Number(v) : /^\d{4}-\d\d(-\d\d)?$/.test(v) ? new Date((v + '-01').slice(0, 10) + 'T00:00:00+07:00') : /^[=+]/.test(v) ? '#ERROR!' : v;
function mkSheet(name, rows) {
  return { name, rows,
    getLastColumn: () => rows[0].length,
    getRange: (r, c, nr, nc) => ({ getValues: () => [rows[0].slice(c - 1, c - 1 + nc)], setValues: (v) => { rows[r - 1] = v[0].map(asCell); }, setValue: (v) => { while (rows[r - 1].length < c) rows[r - 1].push(''); rows[r - 1][c - 1] = asCell(v); } }),
    getDataRange: () => ({ getValues: () => rows.map(r => r.slice()) }), deleteRows: (st, n) => rows.splice(st - 1, n),
    appendRow: (v) => rows.push(v.map(asCell)),
    getRange_: null };
}
const props = { SHEET_ID: 'x', PIN_KEY: 'test-key' };
sandbox.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => props[k] || null }) };
const cacheStore = {};
sandbox.CacheService = { getScriptCache: () => ({ get: (k) => cacheStore[k] || null, put: (k, v) => { cacheStore[k] = v; }, remove: (k) => { delete cacheStore[k]; } }) };
sandbox.Utilities = { getUuid: () => require('crypto').randomUUID(), DigestAlgorithm: { SHA_256: 'sha256' },
  computeDigest: (a, t) => Array.from(require('crypto').createHash('sha256').update(t).digest()),
  computeHmacSha256Signature: (t, k) => Array.from(require('crypto').createHmac('sha256', k).update(t).digest()).map(b => b > 127 ? b - 256 : b),
  base64EncodeWebSafe: (b) => Buffer.from(b).toString('base64url'),
  base64DecodeWebSafe: (s) => { if (s.length % 4) throw new Error('padding'); return Array.from(Buffer.from(s, 'base64url')).map(b => b > 127 ? b - 256 : b); },
  newBlob: (b) => ({ getDataAsString: () => Buffer.from(b.map(x => (x + 256) % 256)).toString('utf8') }) };
let fetchCalls = [];
let lineReply = { code: 200, body: {} };
let googleKeys = null; // ขั้น 4.3: กุญแจสาธารณะจำลองของ Google
sandbox.UrlFetchApp = { fetch: (url, opt) => { fetchCalls.push({ url, opt }); if (/googleapis/.test(url)) return { getResponseCode: () => googleKeys ? 200 : 500, getContentText: () => JSON.stringify({ keys: googleKeys }) }; return { getResponseCode: () => lineReply.code, getContentText: () => JSON.stringify(lineReply.body) }; } };
sandbox.Logger = { log(m) { if (process.env.DBG) console.log(m); } };
sandbox.SpreadsheetApp = { openById: () => ({ getSheetByName: (n) => store.sheets[n], copy: (n) => { if (store.copyFails) throw new Error('copy'); (store.copies = store.copies || []).push(n); return { getUrl: () => 'url' }; } }) };
sandbox.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
sandbox.ContentService = { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ getContent: () => t, setMimeType() { return this; } }) };

for (const f of ['Schema.gs', 'Audit.gs', 'Auth.gs', 'Accounts.gs', 'Phone.gs', 'Google.gs', 'Migrate.gs', 'Me.gs', 'Providers.gs', 'Search.gs', 'Contact.gs', 'Pricing.gs', 'Training.gs', 'Plots.gs', 'Jobs.gs', 'Notes.gs', 'Notify.gs', 'Lifecycle.gs', 'Group.gs', 'Reports.gs', 'Demo.gs', 'Api.gs']) vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), sandbox, { filename: f });
const S = vm.runInContext('ASP_SCHEMA', sandbox);

// 1) โครงสร้าง 15 แผ่นงานตามแนวคิด
const names = S.map(s => s.name);
assert.strictEqual(JSON.stringify(names.slice().sort()), JSON.stringify(['AuditLog','Categories','ContactLogs','Farmers','Issues','Jobs','Notifications','PlotSeasons','Plots','Providers','Reviews','Services','Sessions','Staff','Users'].sort()));
assert.strictEqual(S.length, 15);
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
store.sheets.Providers = mkSheet('Providers', [S.find(x => x.name === 'Providers').headers.slice()]);
store.sheets.Services = mkSheet('Services', [S.find(x => x.name === 'Services').headers.slice()]);
store.sheets.Staff = mkSheet('Staff', [S.find(x => x.name === 'Staff').headers.slice(),
  ['prov@x','จ','จังหวัด','ทุกอำเภอ','ใช่','','Uprov','',''],['amp@x','อ','อำเภอ','คลองขลุง, ลานกระบือ','ใช่','','Uamp','',''],['off@x','ออก','จังหวัด','ทุกอำเภอ','ไม่','','Uoff','','']]);
for (const n of ['Users', 'Sessions']) store.sheets[n] = mkSheet(n, [S.find(x => x.name === n).headers.slice()]);
store.sheets.Farmers = mkSheet('Farmers', [S.find(x => x.name === 'Farmers').headers.slice()]);
store.sheets.AuditLog = mkSheet('AuditLog', [['time','actor','sheet','record_id','action','old_value','new_value']]);
store.sheets.Issues = mkSheet('Issues', [S.find(x => x.name === 'Issues').headers.slice()]);
store.sheets.Reviews = mkSheet('Reviews', [['review_id','job_id','rating','comment','provider_reply','created_at','replied_at']]);
const get = (q) => JSON.parse(sandbox.doGet({ parameter: q }).getContent());
const post = (b) => JSON.parse(sandbox.doPost({ postData: { contents: typeof b === 'string' ? b : JSON.stringify(b) } }).getContent());
assert.strictEqual(get({}).data.version, '3.3');                       // ไม่ระบุ action = ping
assert.strictEqual(post({ action: 'categories.list' }).data.length, 2);
assert.strictEqual(post({ action: 'nope' }).error.code, 'UNKNOWN_ACTION');
assert.strictEqual(post('ไม่ใช่ json').error.code, 'BAD_REQUEST');
assert.strictEqual(post({ action: 'ping', idToken: 'abc' }).ok, true);  // action สาธารณะไม่ตรวจ token
assert.strictEqual(post({ action: 'staff.x', idToken: 'abc' }).error.code, 'AUTH_NOT_READY'); // ส่ง token มาแต่ยังไม่เปิดตรวจ = ปฏิเสธ ไม่ปล่อยผ่าน
const rs = sandbox.requireStaff_;
assert.throws(() => rs({ kind: 'anonymous' }, 'อำเภอ'), /ต้องเข้าสู่ระบบ/);
const L = (id) => ({ kind: 'user', userId: sandbox.findOrCreateLineUser_(id, '').user_id, lineUserId: id });
assert.throws(() => rs(L('Unobody'), 'อำเภอ'), /ยังไม่ได้เป็นเจ้าหน้าที่/);
assert.throws(() => rs(L('Uoff'), 'อำเภอ'), /ยังไม่ได้เป็นเจ้าหน้าที่/);        // ปิดใช้งาน
assert.throws(() => rs(L('Uamp'), 'จังหวัด'), /ระดับจังหวัด/);
assert.strictEqual(rs(L('Uprov'), 'จังหวัด').level, 'จังหวัด');
assert.throws(() => rs({ email: 'prov@x' }, 'อำเภอ'), /เข้าสู่ระบบ/);   // อีเมลจากหน้าเว็บไม่ใช่ตัวตนอีกต่อไป
const amp = rs(L('Uamp'), 'อำเภอ');
assert.ok(sandbox.staffCanSee_(amp, 'คลองขลุง'));
assert.ok(sandbox.staffCanSee_(amp, 'ลานกระบือ'));
assert.ok(!sandbox.staffCanSee_(amp, 'เมืองกำแพงเพชร'));                      // ระดับอำเภอเห็นเฉพาะอำเภอตัวเอง
assert.ok(sandbox.staffCanSee_(rs(L('Uprov'), 'จังหวัด'), 'ไทรงาม'));

// 4) ชั้นเขียน: insert/update เขียน AuditLog, update ที่ไม่เปลี่ยนค่าไม่เขียน log
store.sheets.AuditLog.rows.splice(1);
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
if(!r.ok) console.log(JSON.stringify(r)); assert.ok(r.ok); assert.strictEqual(r.data.consented, false); assert.strictEqual(r.data.farmer, null); assert.strictEqual(r.data.display_name, 'สมศักดิ์');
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
// 6) ผูกบัญชีเจ้าหน้าที่ + นำเข้ารายชื่อ ASP (ขั้น 1.2)
const asLine = (sub, name) => { goodToken(sub, name); post({ action: 'me.get', idToken: 'tok-' + sub }); return 'tok-' + sub; }; // me.get เพื่อให้แคชจำ token นี้ไว้กับผู้ใช้นี้
store.sheets.Staff.rows.push(['new@x','ใหม่','อำเภอ','คลองขลุง','ใช่','','','ABCD2345', new Date(Date.now() + 86400000).toISOString()]);
store.sheets.Staff.rows.push(['old@x','เก่า','อำเภอ','ไทรงาม','ใช่','','','EXPIRED99', new Date(Date.now() - 1000).toISOString()]);
let t = asLine('Unew', 'ใหม่');
assert.strictEqual(post({ action: 'providers.list', idToken: t }).error.code, 'FORBIDDEN');        // ยังไม่ผูก = ไม่ใช่เจ้าหน้าที่
assert.strictEqual(post({ action: 'me.get', idToken: t }).data.staff, null);
assert.strictEqual(post({ action: 'staff.bind', idToken: t, payload: { code: 'short' } }).error.code, 'BIND_INVALID');
assert.strictEqual(post({ action: 'staff.bind', idToken: t, payload: { code: 'EXPIRED99' } }).error.code, 'BIND_INVALID');
r = post({ action: 'staff.bind', idToken: t, payload: { code: 'abcd2345' } });                        // ไม่สนตัวพิมพ์
assert.ok(r.ok, JSON.stringify(r));
const newRow = store.sheets.Staff.rows.find(x => x[0] === 'new@x'), sh = store.sheets.Staff.rows[0];
assert.strictEqual(newRow[sh.indexOf('line_user_id')], 'Unew');
assert.strictEqual(newRow[sh.indexOf('bind_code')], '', 'รหัสต้องถูกล้างหลังใช้');
assert.strictEqual(post({ action: 'staff.bind', idToken: asLine('Uother', 'x'), payload: { code: 'ABCD2345' } }).error.code, 'BIND_INVALID'); // ใช้ซ้ำไม่ได้
assert.strictEqual(post({ action: 'me.get', idToken: t }).data.staff.level, 'อำเภอ');
// เดารหัส: ผิด 5 ครั้งแล้วถูกล็อก
const g = asLine('Ugess', 'g');
for (let i = 0; i < 5; i++) assert.strictEqual(post({ action: 'staff.bind', idToken: g, payload: { code: 'WRONG' + i + 'XYZ' } }).error.code, 'BIND_INVALID');
assert.strictEqual(post({ action: 'staff.bind', idToken: g, payload: { code: 'ABCD2345' } }).error.code, 'TOO_MANY');
assert.ok(!JSON.stringify(store.sheets.AuditLog.rows).includes('ABCD2345'), 'AuditLog ต้องไม่มีรหัสผูกบัญชี');

store.sheets.Categories.rows.push(['drone','โดรนพ่นยา','d','cat-drone',4]);
const mk = (o) => Object.assign({ 'ชื่อ ASP': 'นายสมชาย ใจดี', 'ประเภท': 'บุคคล', 'เบอร์โทร': '0812345678', 'อำเภอที่ให้บริการ': 'คลองขลุง',
  'ตำบลฐาน': 'ท่ามะเขือ', 'หมวดบริการ': 'โดรนพ่นยา', 'ชื่อบริการ': 'โดรนพ่นยาฆ่าหญ้า', 'พืช': 'มันสำปะหลัง, อ้อย', 'หน่วยราคา': 'ไร่',
  'ราคาต่อหน่วย (บาท)': '80', 'เครื่องจักร': 'โดรน', 'จำนวนเครื่อง': '2' }, o);
const imp = (tok, rows) => post({ action: 'providers.import', idToken: tok, payload: { rows } });
const amT = asLine('Unew', 'ใหม่'), prT = asLine('Uprov', 'จ');
assert.strictEqual(imp(asLine('Unobody', 'n'), [mk({})]).error.code, 'FORBIDDEN');
assert.strictEqual(imp(amT, []).error.code, 'BAD_REQUEST');
assert.strictEqual(imp(amT, new Array(201).fill(mk({}))).error.code, 'TOO_LARGE');
// แถวผิดทุกแบบ ต้องรายงานเป็นรายแถว (แถว 1 = หัวคอลัมน์ ข้อมูลเริ่มแถว 2) และแถวถูกยังเข้า
const bad = [
  mk({}),                                                      // 2 ถูก
  mk({ 'ชื่อ ASP': '' }),                                       // 3
  mk({ 'เบอร์โทร': '081-234' }),                                // 4
  mk({ 'ประเภท': 'อื่น ๆ' }),                                   // 5
  mk({ 'อำเภอที่ให้บริการ': 'เมืองกำแพงเพชร' }),                 // 6 นอกพื้นที่ที่ดูแล
  mk({ 'อำเภอที่ให้บริการ': 'บางกอก' }),                         // 7 ไม่ใช่อำเภอของจังหวัด
  mk({ 'หมวดบริการ': 'ขับเครื่องบิน' }),                         // 8
  mk({ 'หน่วยราคา': 'วา' }),                                    // 9
  mk({ 'ราคาต่อหน่วย (บาท)': 'ฟรี' }),                           // 10
  mk({ 'ราคาต่อหน่วย (บาท)': '-5' }),                            // 11
  mk({ 'จำนวนเครื่อง': 'สอง' }),                                 // 12
  mk({ 'ชื่อบริการ': '' }),                                     // 13
  mk({ 'ชื่อ ASP': 'คนละคน', 'ชื่อบริการ': 'อีกบริการ' }),        // 14 เบอร์เดียวกับแถว 2 แต่ชื่อไม่ตรง
  mk({ 'ชื่อบริการ': 'โดรนพ่นยาฆ่าหญ้า' }),                      // 15 ซ้ำกับแถว 2 → ข้าม
  mk({ 'เบอร์โทร': '812345679', 'ชื่อ ASP': 'นางสาวแก้ว', 'ชื่อบริการ': 'โดรนหว่านปุ๋ย' }), // 16 เบอร์ขาด 0 (Excel) แก้ให้
];
r = imp(amT, bad).data;
assert.strictEqual(r.total, 15);
assert.deepStrictEqual(r.errors.map(e => e.row), [3,4,5,6,7,8,9,10,11,12,13,14]);
assert.ok(r.errors.find(e => e.row === 6).message.includes('ไม่อยู่ในพื้นที่ที่คุณดูแล'));
assert.ok(r.errors.find(e => e.row === 7).message.includes('11 อำเภอ'));
assert.ok(r.errors.find(e => e.row === 14).message.includes('แถว 2'));
assert.strictEqual(r.imported_providers, 2); assert.strictEqual(r.imported_services, 2); assert.strictEqual(r.skipped_duplicates, 1);
assert.strictEqual(store.sheets.Providers.rows.length, 3);
const ph = store.sheets.Providers.rows[0], p1 = store.sheets.Providers.rows[1];
assert.strictEqual(p1[ph.indexOf('status')], 'รอยืนยัน');                // ยังไม่ยืนยัน = ไม่แสดงสาธารณะ
assert.strictEqual(p1[ph.indexOf('show_public')], 'ไม่');
assert.strictEqual(store.sheets.Providers.rows[2][ph.indexOf('phone')], '0812345679');
assert.ok(!JSON.stringify(store.sheets.AuditLog.rows).includes('0812345678'), 'AuditLog ต้องปิดบังเบอร์โทร');
r = imp(amT, [{}, mk({ 'ชื่อบริการ': 'โดรนพ่นยาฆ่าหญ้า' }), { 'ชื่อ ASP': '  ' }]).data; assert.strictEqual(r.blank, 2); assert.strictEqual(r.errors.length, 0); // แถวว่างไม่ใช่ข้อผิดพลาด
// นำเข้าซ้ำ = ไม่สร้างซ้ำ
r = imp(amT, [mk({})]).data; assert.strictEqual(r.imported_providers, 0); assert.strictEqual(r.imported_services, 0); assert.strictEqual(r.skipped_duplicates, 1);
// เจ้าหน้าที่อำเภออื่นเพิ่มบริการให้ ASP นอกพื้นที่ผ่านเบอร์เดียวกันไม่ได้
store.sheets.Staff.rows.push(['k@x','อ2','อำเภอ','ไทรงาม','ใช่','','Uk','','']);
r = imp(asLine('Uk', 'k'), [mk({ 'อำเภอที่ให้บริการ': 'ไทรงาม' })]).data;
assert.ok(r.errors[0].message.includes('นอกพื้นที่'), JSON.stringify(r));
// list: อำเภอเห็นเฉพาะของตน, จังหวัดเห็นทั้งหมด
assert.strictEqual(post({ action: 'providers.list', idToken: asLine('Uk', 'k') }).data.length, 0);
assert.strictEqual(post({ action: 'providers.list', idToken: amT }).data.length, 2);
r = post({ action: 'providers.list', idToken: prT }).data; assert.strictEqual(r.length, 2); assert.strictEqual(r[0].services.length, 1);
// ยืนยัน + พิกัด
const pid = r[0].provider_id;
assert.strictEqual(post({ action: 'providers.verify', idToken: asLine('Uk', 'k'), payload: { provider_id: pid } }).error.code, 'NOT_FOUND');
assert.strictEqual(post({ action: 'providers.verify', idToken: amT, payload: { provider_id: pid } }).data.status, 'ใช้งาน');
assert.strictEqual(store.sheets.Providers.rows[1][ph.indexOf('verified_by')], 'ใหม่');
assert.strictEqual(post({ action: 'providers.setBase', idToken: amT, payload: { provider_id: pid, lat: 99.5, lng: 16.4 } }).error.code, 'OUT_OF_AREA'); // สลับ lat/lng
assert.strictEqual(post({ action: 'providers.setBase', idToken: amT, payload: { provider_id: pid, lat: 'abc', lng: 99.5 } }).error.code, 'BAD_REQUEST');
assert.strictEqual(post({ action: 'providers.setBase', idToken: amT, payload: { provider_id: pid, lat: '', lng: '' } }).error.code, 'BAD_REQUEST');
assert.strictEqual(post({ action: 'providers.setBase', idToken: amT, payload: { provider_id: pid, lat: 16.4827, lng: 99.5226 } }).data.base_lat, 16.4827);
assert.strictEqual(store.sheets.Providers.rows[1][ph.indexOf('base_lat')], 16.4827);

// ===== 7) ขั้น 1.3: ASP สมัครเอง · เจ้าหน้าที่ให้ยินยอมแสดงเบอร์ · ค้นหา · โปรไฟล์ =====
const reg = (tok, rows, extra) => post({ action: 'provider.register', idToken: tok, payload: Object.assign({ accept: true, version: vm.runInContext('ASP_CONSENT_VERSION', sandbox), rows }, extra || {}) });
// ต้องยินยอม PDPA ของเกษตรกรก่อนใช้ค้นหา (ผู้ใช้ทั่วไปที่ยังไม่ยินยอม)
const tNew = asLine('Uvisitor0123456789', 'ผู้เยี่ยม');
assert.strictEqual(post({ action: 'asp.search', idToken: tNew, payload: {} }).error.code, 'CONSENT_REQUIRED');
assert.strictEqual(post({ action: 'asp.search', payload: {} }).error.code, 'LOGIN_REQUIRED');
// สมัครเอง: ไม่ติ๊กยอมรับ/เวอร์ชันผิด ต้องไม่ผ่าน
assert.strictEqual(post({ action: 'provider.register', idToken: tNew, payload: { rows: [mk({})] } }).error.code, 'CONSENT_REQUIRED');
assert.strictEqual(post({ action: 'provider.register', idToken: tNew, payload: { accept: true, version: 'old', rows: [mk({})] } }).error.code, 'CONSENT_VERSION');
assert.strictEqual(reg(tNew, []).error.code, 'BAD_REQUEST');
assert.strictEqual(reg(tNew, new Array(11).fill(mk({}))).error.code, 'TOO_LARGE');
// เบอร์ที่มีในระบบแล้ว (นำเข้าโดยเจ้าหน้าที่) สมัครเองซ้ำไม่ได้ และไม่ถูกผูกบัญชีเอง
r = reg(tNew, [mk({})]).data; assert.strictEqual(r.registered, false); assert.ok(r.errors[0].message.includes('มีในระบบแล้ว'));
// สมัครด้วยเบอร์ใหม่ สำเร็จ ผูก LINE + บันทึกความยินยอม + รอยืนยัน + ไม่แสดงเบอร์ตามค่าเริ่มต้น
r = reg(tNew, [mk({ 'เบอร์โทร': '0899999991', 'ชื่อ ASP': 'ลุงสมหมาย', 'อำเภอที่ให้บริการ': 'ลานกระบือ' })]).data;
assert.strictEqual(r.registered, true); assert.strictEqual(r.imported_services, 1);
const selfRow = store.sheets.Providers.rows.find(x => x[ph.indexOf('phone')] === '0899999991');
assert.strictEqual(selfRow[ph.indexOf('line_user_id')], 'Uvisitor0123456789'); assert.strictEqual(selfRow[ph.indexOf('status')], 'รอยืนยัน');
assert.strictEqual(selfRow[ph.indexOf('show_public')], 'ไม่'); assert.ok(selfRow[ph.indexOf('consent_at')]);
assert.ok(!JSON.stringify(store.sheets.AuditLog.rows).includes('Uvisitor0123456789'), 'AuditLog ต้องไม่มี LINE id เต็ม');
// 1 บัญชี LINE = 1 ASP
assert.strictEqual(reg(tNew, [mk({ 'เบอร์โทร': '0899999992' })]).error.code, 'ALREADY_REGISTERED');
// me.get บอกว่าเป็น ASP แล้ว (รอยืนยัน)
assert.strictEqual(post({ action: 'me.get', idToken: tNew }).data.provider.status, 'รอยืนยัน');
// ยังไม่ยืนยัน → ไม่โผล่ในค้นหา/โปรไฟล์ของเกษตรกร
const farmer = asLine('Ufarmer', 'ชาวนา'); post({ action: 'me.consent', idToken: farmer, payload: { accept: true, version: vm.runInContext('CONSENT_VERSION', sandbox), name: 'ชาวนา', district: 'คลองขลุง', subdistrict: 'ท่ามะเขือ' } });
const srch = (p) => post({ action: 'asp.search', idToken: farmer, payload: p || {} });
r = srch({}); assert.ok(r.ok, JSON.stringify(r)); 
const selfId = selfRow[ph.indexOf('provider_id')];
assert.ok(!r.data.items.find(x => x.provider_id === selfId), 'ASP ที่ยังไม่ยืนยันต้องไม่แสดง');
assert.strictEqual(post({ action: 'asp.get', idToken: farmer, payload: { provider_id: selfId } }).error.code, 'NOT_FOUND');
// เจ้าหน้าที่ยืนยัน + ติ๊กยินยอมแสดงเบอร์ → โผล่พร้อมเบอร์; ยืนยันโดยไม่ติ๊ก → โผล่แต่ไม่มีเบอร์
assert.strictEqual(post({ action: 'providers.verify', idToken: asLine('Uamp', 'อ'), payload: { provider_id: selfId, show_public: true } }).data.status, 'ใช้งาน');
const dr = (r2) => r2.data.items.find(x => x.provider_id === selfId);
assert.strictEqual(dr(srch({})).phone, '0899999991');
// pid (นำเข้าโดยเจ้าหน้าที่ ยืนยันแล้วด้านบนโดยไม่ติ๊ก) ต้องไม่เปิดเผยเบอร์
const noPhone = srch({}).data.items.find(x => x.provider_id === pid); assert.ok(noPhone); assert.strictEqual(noPhone.phone, null);
// ข้อมูลที่ส่งออกต้องไม่มีฟิลด์ลับ
const wire = JSON.stringify(srch({}).data); ['line_user_id', 'base_lat', 'base_lng', 'consent_at', 'verified_by', 'bind_code'].forEach(k => assert.ok(!wire.includes('"' + k + '"'), 'รั่ว: ' + k));
// ค้นหา: คำพ้อง "โดรน" "ไถ" · กรองหมวด/อำเภอ/พืช
assert.ok(srch({ q: 'โดรน' }).data.total >= 1); assert.strictEqual(srch({ q: 'ไถ' }).data.total, 0);
assert.ok(srch({ cat_id: 'drone' }).data.total >= 1); assert.strictEqual(srch({ cat_id: 'soil' }).data.total, 0);
assert.strictEqual(srch({ district: 'ไทรงาม' }).data.total, 0); assert.ok(srch({ district: 'คลองขลุง' }).data.total >= 1);
assert.strictEqual(srch({ crop: 'ข้าว' }).data.total >= 0, true);
// เรียง: ว่างก่อน แล้วราคาถูก
store.sheets.Providers.rows.forEach((row, i) => { if (i && row[ph.indexOf('provider_id')] === pid) row[ph.indexOf('availability')] = 'เต็ม'; });
const order = srch({}).data.items; assert.strictEqual(order[order.length - 1].provider_id, pid, 'ASP ที่เต็มต้องอยู่ท้าย');
// โปรไฟล์
r = post({ action: 'asp.get', idToken: farmer, payload: { provider_id: selfId } }).data; assert.strictEqual(r.name, 'ลุงสมหมาย'); assert.strictEqual(r.services.length, 1);
// เจ้าหน้าที่กรอกให้ทีละราย พร้อมยินยอมแสดงเบอร์
r = post({ action: 'providers.import', idToken: amT, payload: { show_public: true, rows: [mk({ 'เบอร์โทร': '0877777771', 'ชื่อ ASP': 'กลุ่มทดสอบ' })] } }).data;
assert.strictEqual(r.imported_providers, 1); assert.strictEqual(store.sheets.Providers.rows.find(x => x[ph.indexOf('phone')] === '0877777771')[ph.indexOf('show_public')], 'ใช่');

// ===== 8) ขั้น 1.4: จุดจอดตอนสมัคร + หมุดแผนที่ (เฉพาะรายที่ยินยอม) =====
const t2 = asLine('Upinner0123456789', 'หมุด');
assert.strictEqual(reg(t2, [mk({ 'เบอร์โทร': '0866666661' })], { lat: 99.5, lng: 16.4 }).error.code, 'OUT_OF_AREA');
assert.strictEqual(reg(t2, [mk({ 'เบอร์โทร': '0866666661' })], { lat: 'abc', lng: 99.5 }).error.code, 'BAD_REQUEST');
assert.strictEqual(post({ action: 'me.get', idToken: t2 }).data.provider, null, 'สมัครไม่สำเร็จต้องไม่สร้าง ASP');
r = reg(t2, [mk({ 'เบอร์โทร': '0866666661', 'ชื่อ ASP': 'ป้าหมุด' })], { lat: 16.4827123456, lng: 99.5226, show_public: true }).data; assert.strictEqual(r.registered, true);
const pinRow = store.sheets.Providers.rows.find(x => x[ph.indexOf('phone')] === '0866666661');
assert.strictEqual(pinRow[ph.indexOf('base_lat')], 16.482712);
const pinId = pinRow[ph.indexOf('provider_id')];
// ยังไม่ยืนยัน = ไม่มีหมุด/ไม่มีในผลค้นหา
assert.ok(!srch({}).data.items.find(x => x.provider_id === pinId));
post({ action: 'providers.verify', idToken: asLine('Uamp', 'อ'), payload: { provider_id: pinId } });
let pin = srch({}).data.items.find(x => x.provider_id === pinId); assert.strictEqual(pin.lat, 16.482712); assert.strictEqual(pin.phone, '0866666661');
// ASP ที่มีพิกัดแต่ไม่ยินยอมแสดง ต้องไม่มีหมุด
store.sheets.Providers.rows.find(x => x[ph.indexOf('provider_id')] === pinId)[ph.indexOf('show_public')] = 'ไม่';
pin = srch({}).data.items.find(x => x.provider_id === pinId); assert.strictEqual(pin.lat, null); assert.strictEqual(pin.lng, null); assert.strictEqual(pin.phone, null);

// ===== 9) ขั้น 1.5: บันทึกการโทร + คำตอบหลังโทร =====
store.sheets.ContactLogs = mkSheet('ContactLogs', [S.find(x => x.name === 'ContactLogs').headers.slice()]);
(function () { const fh = store.sheets.Farmers.rows[0]; store.sheets.Farmers.rows.slice(1).forEach(r => { r[fh.indexOf('district')] = 'คลองขลุง'; r[fh.indexOf('subdistrict')] = 'ท่ามะเขือ'; }); })();
const clog = (tok, p) => post({ action: 'contact.log', idToken: tok, payload: p });
const cans = (tok, p) => post({ action: 'contact.answer', idToken: tok, payload: p });
const CHD = store.sheets.ContactLogs.rows[0];
assert.strictEqual(clog(tNew, { provider_id: pinId }).error.code, 'CONSENT_REQUIRED');
assert.strictEqual(clog(farmer, { provider_id: 'p_nope' }).error.code, 'NOT_FOUND');
assert.strictEqual(clog(farmer, { provider_id: selfId }).data.duplicate, false); // selfId ยืนยัน+ยินยอมแสดง
// ASP ที่ไม่ยินยอมแสดงเบอร์ (pid) ไม่มีปุ่มโทร จึงบันทึกไม่ได้
assert.strictEqual(clog(farmer, { provider_id: pid }).error.code, 'NOT_FOUND');
// กดซ้ำใน 30 วิ = ครั้งเดียว ได้ log_id เดิม
const l1 = clog(farmer, { provider_id: selfId }).data; assert.strictEqual(l1.duplicate, true);
assert.strictEqual(store.sheets.ContactLogs.rows.length, 2);
const lr = store.sheets.ContactLogs.rows[1];
assert.strictEqual(lr[CHD.indexOf('channel')], 'โทร'); assert.strictEqual(lr[CHD.indexOf('district')], 'คลองขลุง'); assert.strictEqual(lr[CHD.indexOf('answer')], '');
// ไม่เก็บข้อมูลส่วนบุคคล: ทั้งแถวต้องไม่มีเบอร์/ชื่อ/รหัส LINE
const rowTxt = JSON.stringify(lr); ['0899999991', 'ชาวนา', 'Ufarmer'].forEach(x => assert.ok(!rowTxt.includes(x), 'ContactLogs รั่ว: ' + x));
// อำเภอต้องมาจากโปรไฟล์ ไม่ใช่ค่าที่หน้าเว็บส่ง
clog(farmer, { provider_id: selfId, district: 'ไทรงาม' });
assert.strictEqual(lr[CHD.indexOf('district')], 'คลองขลุง');
// ตอบ
assert.strictEqual(cans(farmer, { log_id: l1.log_id, answer: 'บ้าบอ' }).error.code, 'BAD_REQUEST');
assert.strictEqual(cans(farmer, { log_id: 'c_zzz', answer: 'ตกลง' }).error.code, 'NOT_FOUND');
assert.strictEqual(cans(farmer, { log_id: l1.log_id, answer: 'ตกลง' }).data.answered, true);
assert.strictEqual(store.sheets.ContactLogs.rows[1][CHD.indexOf('answer')], 'ตกลง');
assert.strictEqual(cans(farmer, { log_id: l1.log_id, answer: 'ยัง' }).data.answered, false); // ตอบได้ครั้งเดียว
assert.strictEqual(store.sheets.ContactLogs.rows[1][CHD.indexOf('answer')], 'ตกลง');
// หมดเวลา 24 ชม.
store.sheets.ContactLogs.rows.push(['c_old', new Date(Date.now() - 25 * 3600e3).toISOString(), selfId, 'โทร', '', '', '', '', '']);
assert.strictEqual(cans(farmer, { log_id: 'c_old', answer: 'ยัง' }).error.code, 'EXPIRED');

// ===== 10) ขั้น 1.6: สูตรราคา + หน้าตั้งราคา =====
const webSb = { window: {}, Math, Number, Object, String, isFinite };
vm.createContext(webSb); vm.runInContext(fs.readFileSync(path.join(dir, '..', 'web', 'js', 'pricing.js'), 'utf8'), webSb);
const gP = sandbox.computePrice_, wP = webSb.window.ASP_PRICE.compute;
const bandsFee = { mode: 'ช่วงระยะ', free_km: 5, bands: [{ to: 15, fee: 300 }, { to: 25, fee: 500 }], waive_rai: 30, min_charge: 1500 };
const vec = [
  // ตัวอย่างตามเช็กลิสต์: 15.6 ไร่ × 320 + 300 (7.9 กม.) = 5,292
  [{ unit: 'ไร่', price: 320 }, 15.6, 7.9, bandsFee, { total: 5292, base: 4992, travel: 300 }],
  [{ unit: 'ไร่', price: 320 }, 15.6, 3.2, bandsFee, { total: 4992, travel: 0 }],       // ในรัศมีฟรี
  [{ unit: 'ไร่', price: 320 }, 15.6, 5, bandsFee, { travel: 0 }],                      // พอดีขอบระยะฟรี = ฟรี
  [{ unit: 'ไร่', price: 320 }, 15.6, 15, bandsFee, { travel: 300 }],                   // พอดีขอบช่วง 1 = ช่วง 1
  [{ unit: 'ไร่', price: 320 }, 15.6, 15.1, bandsFee, { travel: 500 }],
  [{ unit: 'ไร่', price: 320 }, 15.6, 30, bandsFee, { travel: null, outOfRange: true }],// เกินช่วงสุดท้าย = ตามตกลง
  [{ unit: 'ไร่', price: 320 }, 40, 12, bandsFee, { travel: 0, waived: true, total: 12800 }], // งานใหญ่ยกเว้น
  [{ unit: 'ไร่', price: 100 }, 2, 3, bandsFee, { total: 1500, minApplied: true }],       // ค่าจ้างขั้นต่ำ
  [{ unit: 'ไร่', price: 320 }, 10, 12, { mode: 'ต่อกม.', free_km: 5, per_km: 20 }, { travel: 140, total: 3340 }],
  [{ unit: 'ไร่', price: 320 }, 10, 5, { mode: 'ต่อกม.', free_km: 5, per_km: 20 }, { travel: 0 }],
  [{ unit: 'ไร่', price: 320 }, 10, 99, { mode: 'ฟรี' }, { travel: 0, total: 3200 }],
  [{ unit: 'เหมาแปลง', price: 2500 }, 99, 7, { mode: 'ต่อกม.', free_km: 0, per_km: 10 }, { base: 2500, travel: 70, total: 2570 }],
  [{ unit: 'ชั่วโมง', price: 800 }, 3, 20, bandsFee, { base: 2400, travel: 500, total: 2900 }],
  [{ unit: 'ตัน', price: 150 }, 20, 10, { mode: 'ช่วงระยะ', free_km: 0, bands: [{ to: 10, fee: 200 }], waive_rai: 5 }, { travel: 200 }], // ยกเว้นใช้กับ "ไร่" เท่านั้น
];
vec.forEach((v, i) => {
  const g = gP(v[0], v[1], v[2], v[3]), w = wP(v[0], v[1], v[2], v[3]);
  assert.strictEqual(JSON.stringify(g), JSON.stringify(w), 'สูตรหลังบ้านกับหน้าเว็บต้องตรงกัน กรณี ' + i);
  Object.keys(v[4]).forEach(k => assert.strictEqual(g[k], v[4][k], 'กรณี ' + i + ' ' + k));
});
// หน้าตั้งราคา: เฉพาะ ASP เจ้าของ
const pT = asLine('Uprice0123456789', 'ป้าราคา');
assert.strictEqual(post({ action: 'pricing.get', idToken: pT }).error.code, 'NOT_PROVIDER');
assert.strictEqual(reg(pT, [mk({ 'เบอร์โทร': '0855555551', 'ชื่อ ASP': 'ป้าราคา' })]).data.registered, true);
let pg = post({ action: 'pricing.get', idToken: pT }).data; assert.strictEqual(pg.services.length, 1); assert.strictEqual(pg.fee.mode, 'ฟรี'); assert.deepStrictEqual(pg.services[0].prices, { 'ทุกพืช': 80 });
const sid = pg.services[0].service_id, save = (b) => post({ action: 'pricing.save', idToken: pT, payload: b });
const okFee = { mode: 'ช่วงระยะ', free_km: 5, bands: [{ to: 15, fee: 300 }, { to: 25, fee: 500 }], waive_rai: 30, min_charge: 1500 };
assert.strictEqual(save({ fee: { mode: 'บ้า' }, services: [] }).error.code, 'BAD_REQUEST');
assert.strictEqual(save({ fee: Object.assign({}, okFee, { bands: [{ to: 15, fee: 300 }, { to: 10, fee: 500 }] }), services: [] }).error.code, 'BAD_REQUEST'); // ช่วงต้องเพิ่มขึ้น
assert.strictEqual(save({ fee: Object.assign({}, okFee, { bands: [{ to: 3, fee: 300 }] }), services: [] }).error.code, 'BAD_REQUEST'); // น้อยกว่าระยะฟรี
assert.strictEqual(save({ fee: Object.assign({}, okFee, { free_km: -1 }), services: [] }).error.code, 'BAD_REQUEST');
assert.strictEqual(save({ fee: { mode: 'ต่อกม.', free_km: 5, per_km: '' }, services: [] }).error.code, 'BAD_REQUEST');
assert.strictEqual(save({ fee: okFee, services: [{ service_id: sid, unit: 'ไร่', prices: { 'ข้าว': 0 } }] }).error.code, 'BAD_REQUEST');
assert.strictEqual(save({ fee: okFee, services: [{ service_id: sid, unit: 'ไร่', prices: { 'ข้าว': 2000000 } }] }).error.code, 'BAD_REQUEST');
assert.strictEqual(save({ fee: okFee, services: [{ service_id: sid, unit: 'ไร่', prices: {} }] }).error.code, 'BAD_REQUEST');
assert.strictEqual(save({ fee: okFee, services: [{ service_id: sid, unit: 'ตารางวา', prices: { 'ข้าว': 90 } }] }).error.code, 'BAD_REQUEST');
// ผิดที่ไหนต้องไม่บันทึกอะไรเลย (ทั้งชุด)
assert.strictEqual(post({ action: 'pricing.get', idToken: pT }).data.fee.mode, 'ฟรี');
// ห้ามแก้บริการของ ASP รายอื่น
assert.strictEqual(save({ fee: okFee, services: [{ service_id: store.sheets.Services.rows[1][0], unit: 'ไร่', prices: { 'ข้าว': 1 } }] }).error.code, 'FORBIDDEN');
r = save({ fee: okFee, services: [{ service_id: sid, unit: 'ไร่', prices: { 'ทุกพืช': 320, 'ข้าว': '350' } }] }).data;
assert.strictEqual(r.fee.mode, 'ช่วงระยะ'); assert.strictEqual(r.fee.bands.length, 2); assert.deepStrictEqual(r.services[0].prices, { 'ทุกพืช': 320, 'ข้าว': 350 }); assert.strictEqual(r.fee.min_charge, 1500);
assert.ok(!JSON.stringify(store.sheets.AuditLog.rows).includes('0855555551'));

// ===== 11) ขั้น 1.7: ทะเบียนพัฒนา ASP =====
const tProv = store.sheets.Providers.rows[1][0];
const dev = (tok, b) => post({ action: 'providers.develop', idToken: tok, payload: b });
const okTr = [{ course: 'ช่างซ่อมเครื่องจักรกลเกษตรเบื้องต้น', date: '2026-11-20', organizer: 'สนง.เกษตรจังหวัด' }];
assert.strictEqual(dev(farmer, { provider_id: tProv }).error.code, 'FORBIDDEN'); // เกษตรกรทั่วไปทำไม่ได้
assert.strictEqual(dev(pT, { provider_id: tProv }).error.code, 'FORBIDDEN');     // ASP ตั้งป้ายเองไม่ได้
assert.strictEqual(dev(prT, { provider_id: 'p_nope' }).error.code, 'NOT_FOUND');
assert.strictEqual(dev(prT, { provider_id: tProv, readiness_level: 'เทพ' }).error.code, 'BAD_REQUEST');
assert.strictEqual(dev(prT, { provider_id: tProv, machine_count: -1 }).error.code, 'BAD_REQUEST');
assert.strictEqual(dev(prT, { provider_id: tProv, machine_count: 2.5 }).error.code, 'BAD_REQUEST');
assert.strictEqual(dev(prT, { provider_id: tProv, trainings: [{ course: '', date: '2026-11-20' }] }).error.code, 'BAD_REQUEST');
assert.strictEqual(dev(prT, { provider_id: tProv, trainings: [{ course: 'x', date: '20/11/2569' }] }).error.code, 'BAD_REQUEST');
assert.strictEqual(dev(prT, { provider_id: tProv, trainings: [{ course: 'x', date: '2999-01-01' }] }).error.code, 'BAD_REQUEST');
assert.strictEqual(dev(prT, { provider_id: tProv, trainings: new Array(21).fill(okTr[0]) }).error.code, 'BAD_REQUEST');
// ก่อนบันทึก: ไม่มีป้าย
assert.ok(!sandbox.hasTraining_(store.sheets.Providers.rows[1].reduce((o, v, i) => (o[store.sheets.Providers.rows[0][i]] = v, o), {})));
assert.strictEqual(dev(prT, { provider_id: tProv, readiness_level: 'พร้อมรับงาน', machine_count: 3, trainings: okTr }).data.trainings.length, 1);
const lst = post({ action: 'providers.list', idToken: prT }).data.filter(x => x.provider_id === tProv)[0];
assert.strictEqual(lst.readiness_level, 'พร้อมรับงาน'); assert.strictEqual(lst.machine_count, 3); assert.strictEqual(lst.trainings[0].course, okTr[0].course);
// ลบการอบรมทั้งหมด = ป้ายหาย
dev(prT, { provider_id: tProv, trainings: [] });
assert.strictEqual(post({ action: 'providers.list', idToken: prT }).data.filter(x => x.provider_id === tProv)[0].trainings.length, 0);

// ===== 12) ขั้น 2.1: แปลง + รอบปลูก =====
['Plots', 'PlotSeasons'].forEach(n => { store.sheets[n] = mkSheet(n, [S.find(x => x.name === n).headers.slice()]); });
const pl = (a, tok, p) => post({ action: a, idToken: tok, payload: p });
const fm2 = asLine('Ufarm2_0123456789', 'ลุงสอง'); { const rc = post({ action: 'me.consent', idToken: fm2, payload: { accept: true, version: sandbox.CONSENT_VERSION } }); assert.ok(rc.data, JSON.stringify(rc)); }
// คำนวณพื้นที่: 15.60 ไร่ = 24,960 ตร.ม. = 15 ไร่ 2 งาน 40 ตร.วา (คำนวณมือ)
assert.strictEqual(JSON.stringify(sandbox.toRaiNganWa_(24960)), JSON.stringify({ rai: 15, ngan: 2, wa: 40 }));
assert.strictEqual(JSON.stringify(sandbox.toRaiNganWa_(1600)), JSON.stringify({ rai: 1, ngan: 0, wa: 0 }));
assert.strictEqual(JSON.stringify(sandbox.toRaiNganWa_(399 * 4)), JSON.stringify({ rai: 0, ngan: 3, wa: 99 }));
assert.strictEqual(sandbox.fromRaiNganWa_(15, 2, 40), 24960);
// สี่เหลี่ยม 40 ม. x 40 ม. ≈ 1 ไร่ (ละติจูด 16.5)
const mdeg = 1 / 110574, ndeg = 1 / (111320 * Math.cos(16.5 * Math.PI / 180));
const sq = [[16.5, 99.5], [16.5 + 40 * mdeg, 99.5], [16.5 + 40 * mdeg, 99.5 + 40 * ndeg], [16.5, 99.5 + 40 * ndeg]];
assert.ok(Math.abs(sandbox.polygonSqm_(sq) - 1600) < 2, 'พื้นที่ 40x40 ม.');
assert.ok(sandbox.selfIntersects_([[0, 0], [1, 1], [1, 0], [0, 1]]) && !sandbox.selfIntersects_([[0, 0], [0, 1], [1, 1], [1, 0]]));
const base = { label: 'แปลงหลังบ้าน', district: 'คลองขลุง', subdistrict: 'ท่ามะเขือ', method: 'แตะมุม', polygon: sq };
assert.strictEqual(pl('plots.list', tNew, {}).error.code, 'CONSENT_REQUIRED');
assert.strictEqual(pl('plots.save', fm2, Object.assign({}, base, { label: '' })).error.code, 'BAD_REQUEST');
assert.strictEqual(pl('plots.save', fm2, Object.assign({}, base, { district: 'ที่ไหน' })).error.code, 'BAD_REQUEST');
assert.strictEqual(pl('plots.save', fm2, Object.assign({}, base, { polygon: sq.slice(0, 2) })).error.code, 'BAD_REQUEST');
assert.strictEqual(pl('plots.save', fm2, Object.assign({}, base, { polygon: [[10, 99], [10, 99.1], [10.1, 99.1]] })).error.code, 'OUT_OF_AREA');
assert.strictEqual(pl('plots.save', fm2, Object.assign({}, base, { polygon: [sq[0], sq[2], sq[1], sq[3]] })).error.code, 'BAD_REQUEST'); // ขอบไขว้
assert.strictEqual(pl('plots.save', fm2, Object.assign({}, base, { polygon: [[16.5, 99.5], [16.5, 99.50001], [16.50001, 99.50001]] })).error.code, 'BAD_REQUEST'); // เล็กเกิน
assert.strictEqual(pl('plots.save', fm2, { label: 'x', district: 'คลองขลุง', subdistrict: 'ก', method: 'กรอกเอง', rai: 15, ngan: 4, wa: 0, lat: 16.5, lng: 99.5 }).error.code, 'BAD_REQUEST');
assert.strictEqual(pl('plots.save', fm2, { label: 'x', district: 'คลองขลุง', subdistrict: 'ก', method: 'กรอกเอง', rai: 15, ngan: 2, wa: 40 }).error.code, 'OUT_OF_AREA'); // ไม่ปักหมุด
let pr = pl('plots.save', fm2, base).data; assert.ok(pr.plot_id);
let lst2 = pl('plots.list', fm2, {}).data; assert.strictEqual(lst2.plots.length, 1); assert.strictEqual(lst2.crops.length, 7);
assert.ok(Math.abs(lst2.plots[0].area_sqm - 1600) < 2); assert.strictEqual(lst2.plots[0].area_confirmed, false); assert.strictEqual(lst2.plots[0].polygon.length, 4);
// กรอกเอง 15-2-40 ไร่ = 24,960 ตร.ม.
let pm = pl('plots.save', fm2, { label: 'แปลงนา', district: 'คลองขลุง', subdistrict: 'ท่ามะเขือ', method: 'กรอกเอง', rai: 15, ngan: 2, wa: 40, lat: 16.5, lng: 99.5 }).data;
const mine = () => pl('plots.list', fm2, {}).data.plots.filter(x => x.plot_id === pm.plot_id)[0];
assert.strictEqual(mine().area_sqm, 24960); assert.strictEqual(JSON.stringify(mine().area), JSON.stringify({ rai: 15, ngan: 2, wa: 40 }));
// Farmers.district ถูกเติมจากแปลงแรก (ใช้กับ ContactLogs)
(function () { const h = store.sheets.Farmers.rows[0], r = store.sheets.Farmers.rows.filter(x => x[h.indexOf('name')] === 'ลุงสอง')[0]; assert.strictEqual(r[h.indexOf('district')], 'คลองขลุง'); })();
// ล้างสถานะยืนยันพื้นที่เมื่อแก้พื้นที่/ขอบ แต่ไม่ล้างเมื่อแก้แค่ชื่อ
(function () { const h = store.sheets.Plots.rows[0], r = store.sheets.Plots.rows.filter(x => x[0] === pm.plot_id)[0]; r[h.indexOf('area_confirmed')] = 'ใช่'; })();
pl('plots.save', fm2, { plot_id: pm.plot_id, label: 'แปลงนาหน้าบ้าน', district: 'คลองขลุง', subdistrict: 'ท่ามะเขือ', method: 'กรอกเอง', rai: 15, ngan: 2, wa: 40, lat: 16.5, lng: 99.5 });
assert.strictEqual(mine().area_confirmed, true);
pl('plots.save', fm2, { plot_id: pm.plot_id, label: 'แปลงนาหน้าบ้าน', district: 'คลองขลุง', subdistrict: 'ท่ามะเขือ', method: 'กรอกเอง', rai: 16, ngan: 0, wa: 0, lat: 16.5, lng: 99.5 });
assert.strictEqual(mine().area_confirmed, false);
// เจ้าของเท่านั้น
const fm3 = asLine('Ufarm3_0123456789', 'ป้าสาม'); post({ action: 'me.consent', idToken: fm3, payload: { accept: true, version: sandbox.CONSENT_VERSION } });
assert.strictEqual(pl('plots.list', fm3, {}).data.plots.length, 0);
assert.strictEqual(pl('plots.save', fm3, Object.assign({ plot_id: pm.plot_id }, base)).error.code, 'NOT_FOUND');
assert.strictEqual(pl('plots.season', fm3, { plot_id: pm.plot_id, crop: 'ข้าว', plant_month: '2026-11' }).error.code, 'NOT_FOUND');
// รอบปลูก: มันสำปะหลัง ปลูก 2026-03 → +300 วัน
const ss = (b) => pl('plots.season', fm2, Object.assign({ plot_id: pm.plot_id }, b));
assert.strictEqual(ss({ crop: 'กล้วยไม้', plant_month: '2026-03' }).error.code, 'BAD_REQUEST');
assert.strictEqual(ss({ crop: 'ข้าว', plant_month: '2026-13' }).error.code, 'BAD_REQUEST');
assert.strictEqual(ss({ crop: 'ข้าว', plant_month: '2019-01' }).error.code, 'BAD_REQUEST');
assert.strictEqual(ss({ crop: 'อื่น ๆ', plant_month: '2026-03' }).error.code, 'BAD_REQUEST');
assert.strictEqual(ss({ crop: 'ข้าว', plant_month: '2026-03', area_rai: 99 }).error.code, 'BAD_REQUEST');
assert.strictEqual(ss({ crop: 'ข้าว', plant_month: '2026-03', expected_harvest: '2026-02-01' }).error.code, 'BAD_REQUEST');
let s1 = ss({ crop: 'มันสำปะหลัง', variety: 'ระยอง 72', plant_month: '2026-03' }).data; assert.strictEqual(s1.expected_harvest, '2026-12-26');
assert.strictEqual(mine().current.crop, 'มันสำปะหลัง'); assert.strictEqual(mine().current.area_rai, 16);
// เปลี่ยนพืช: รอบเดิมจบ เก็บเป็นประวัติ มีรอบกำลังปลูกรอบเดียว
let s2 = ss({ crop: 'อื่น ๆ', crop_other: 'ถั่วเขียว', plant_month: '2027-01', area_rai: 8 }).data; assert.strictEqual(s2.expected_harvest, '');
assert.strictEqual(mine().seasons.length, 2); assert.strictEqual(mine().seasons.filter(x => x.status === 'กำลังปลูก').length, 1);
assert.strictEqual(mine().current.crop, 'ถั่วเขียว'); assert.strictEqual(mine().seasons.filter(x => x.season_id === s1.season_id)[0].status, 'จบรอบ');
assert.strictEqual(pl('plots.endSeason', fm3, { season_id: s2.season_id }).error.code, 'NOT_FOUND');
assert.strictEqual(pl('plots.endSeason', fm2, { season_id: s2.season_id }).data.ended, true); assert.strictEqual(mine().current, null);
// ไม่รั่วพิกัดลง AuditLog
assert.ok(!JSON.stringify(store.sheets.AuditLog.rows).includes('boundary_geojson":"{'), 'AuditLog ต้องไม่เก็บขอบแปลง');
// ===== 13) ขั้น 2.2: ส่งคำขอจ้าง + ยืนยันพืช =====
store.sheets.Jobs = mkSheet('Jobs', [S.find(x => x.name === 'Jobs').headers.slice()]);
const jb = (a, tok, p) => post({ action: a, idToken: tok, payload: p });
const rowOf = (sheet, key, val) => { const h = store.sheets[sheet].rows[0]; return { h, r: store.sheets[sheet].rows.filter((x, i) => i > 0 && x[h.indexOf(key)] === val)[0] }; };
const setCell = (sheet, key, val, col, v) => { const o = rowOf(sheet, key, val); o.r[o.h.indexOf(col)] = v; };
// ASP ที่ยืนยันแล้ว (selfId): จุดจอดห่างแปลงนา (16.5, 99.5) เส้นตรง ~6.08 กม. × 1.3 ≈ 7.9 กม. · ฟรี 5 กม. · ช่วง 5–15 กม. = 300 บาท · ราคา 320/ไร่
setCell('Providers', 'provider_id', selfId, 'base_lat', 16.5 + 6.0769 / 110.574); setCell('Providers', 'provider_id', selfId, 'base_lng', 99.5);
setCell('Providers', 'provider_id', selfId, 'base_subdistrict', 'ที่อื่น');
setCell('Providers', 'provider_id', selfId, 'fee_mode', 'ช่วงระยะ'); setCell('Providers', 'provider_id', selfId, 'free_km', 5);
setCell('Providers', 'provider_id', selfId, 'fee_bands', JSON.stringify([{ to: 15, fee: 300 }, { to: 25, fee: 500 }])); setCell('Providers', 'provider_id', selfId, 'min_charge', 1500);
const svc = rowOf('Services', 'provider_id', selfId), svcId = svc.r[0];
setCell('Services', 'service_id', svcId, 'unit', 'ไร่'); setCell('Services', 'service_id', svcId, 'price_by_crop', JSON.stringify({ 'ทุกพืช': 320 })); setCell('Services', 'service_id', svcId, 'crops', '');
const thisYm = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7);
// ฟาร์มลุงสอง (fm2) + แปลงนา pm ตั้งกลับเป็น 15-2-40 ไร่ (15.6 ไร่)
pl('plots.save', fm2, { plot_id: pm.plot_id, label: 'แปลงนาหน้าบ้าน', district: 'คลองขลุง', subdistrict: 'ท่ามะเขือ', method: 'กรอกเอง', rai: 15, ngan: 2, wa: 40, lat: 16.5, lng: 99.5 });
assert.strictEqual(jb('plots.season', fm2, { plot_id: pm.plot_id, crop: 'มันสำปะหลัง', plant_month: thisYm }).ok, true);
const q = (b) => jb('jobs.quote', fm2, Object.assign({ provider_id: selfId, service_id: svcId, plot_id: pm.plot_id }, b));
let qq = q({}).data; assert.strictEqual(qq.estimate.total, 5292); assert.strictEqual(qq.estimate.base, 4992); assert.strictEqual(qq.estimate.travel, 300); assert.strictEqual(qq.reasons.length, 0);
assert.ok(qq.estimate.km > 7.8 && qq.estimate.km < 8.0, 'ระยะ ' + qq.estimate.km);
const mkJob = (b) => jb('jobs.create', fm2, Object.assign({ provider_id: selfId, service_id: svcId, plot_id: pm.plot_id, season_id: qq.season.season_id, crop_confirmed: true, wanted_date: addD(7) }, b));
function addD(n) { return new Date(Date.now() + 7 * 3600e3 + n * 86400e3).toISOString().slice(0, 10); }
assert.strictEqual(jb('jobs.quote', fm3, { provider_id: selfId, service_id: svcId, plot_id: pm.plot_id }).error.code, 'NOT_FOUND');   // แปลงคนอื่น
assert.strictEqual(jb('jobs.quote', tNew, {}).error.code, 'CONSENT_REQUIRED');
assert.strictEqual(q({ provider_id: 'p_nope' }).error.code, 'NOT_FOUND');
assert.strictEqual(q({ service_id: 's_nope' }).error.code, 'NOT_FOUND');
// กฎ: ต้องยืนยันพืชเสมอ
assert.strictEqual(mkJob({ crop_confirmed: false }).error.code, 'CROP_CONFIRM_REQUIRED');
assert.strictEqual(mkJob({ crop_confirmed: undefined }).error.code, 'CROP_CONFIRM_REQUIRED');
assert.strictEqual(mkJob({ season_id: 's_old' }).error.code, 'STALE');
assert.strictEqual(mkJob({ wanted_date: addD(-1) }).error.code, 'BAD_REQUEST');
assert.strictEqual(mkJob({ wanted_date: 'พรุ่งนี้' }).error.code, 'BAD_REQUEST');
assert.strictEqual(mkJob({ note: 'x'.repeat(301) }).error.code, 'BAD_REQUEST');
assert.strictEqual(store.sheets.Jobs.rows.length, 1); // ยังไม่มีคำขอเข้า
// กฎ 3: บริการไม่เข้ากับพืช
setCell('Services', 'service_id', svcId, 'crops', 'ข้าว');
assert.ok(q({}).data.reasons.includes('MISMATCH')); assert.strictEqual(q({}).data.estimate, null);
assert.strictEqual(mkJob({}).error.code, 'CROP_MISMATCH');
setCell('Services', 'service_id', svcId, 'crops', 'มันสำปะหลัง, ข้าว'); assert.strictEqual(q({}).data.reasons.length, 0);
// ไม่มีราคาสำหรับพืชนี้
setCell('Services', 'service_id', svcId, 'price_by_crop', JSON.stringify({ 'ข้าว': 350 }));
assert.strictEqual(q({}).error.code, 'NO_PRICE'); setCell('Services', 'service_id', svcId, 'price_by_crop', JSON.stringify({ 'ทุกพืช': 100, 'มันสำปะหลัง': 320 }));
assert.strictEqual(q({}).data.estimate.unit_price, 320); // ราคาตามพืชชนะ "ทุกพืช"
// กฎ 1: เลยวันเก็บเกี่ยว · กฎ 2: ไม่อัปเดตเกิน 4 เดือน
setCell('PlotSeasons', 'season_id', qq.season.season_id, 'expected_harvest', '2020-01-01'); assert.ok(q({}).data.reasons.includes('PAST_HARVEST'));
setCell('PlotSeasons', 'season_id', qq.season.season_id, 'expected_harvest', addD(200));
setCell('PlotSeasons', 'season_id', qq.season.season_id, 'created_at', new Date(Date.now() - 130 * 86400e3).toISOString()); assert.ok(q({}).data.reasons.includes('STALE'));
// ขอจ้างจ้างแทน: ต้องมีชื่อ เบอร์ถูก และติ๊กแจ้งเจ้าของแปลง
assert.strictEqual(mkJob({ for_other: { name: '', phone: '0811111111' }, owner_informed: true }).error.code, 'BAD_REQUEST');
assert.strictEqual(mkJob({ for_other: { name: 'ลุงเอก', phone: '12345' }, owner_informed: true }).error.code, 'BAD_REQUEST');
assert.strictEqual(mkJob({ for_other: { name: 'ลุงเอก', phone: '0811111111' } }).error.code, 'BAD_REQUEST');
// ส่งสำเร็จ (ยืนยันพืชแล้ว แม้เคยเลย 4 เดือน)
const ok = mkJob({ note: 'ขอมาช่วงเช้า' }).data; assert.ok(ok.job_id); assert.strictEqual(ok.estimate.total, 5292);
const jr = rowOf('Jobs', 'job_id', ok.job_id);
['status', 'season_id', 'crop_at_request', 'estimate_total', 'unit_price', 'travel_fee', 'booked_by', 'channel'].forEach(() => {});
const J = k => jr.r[jr.h.indexOf(k)];
assert.strictEqual(J('status'), 'รอตอบ'); assert.strictEqual(J('season_id'), qq.season.season_id); assert.strictEqual(J('crop_at_request'), 'มันสำปะหลัง');
assert.strictEqual(J('estimate_total'), 5292); assert.strictEqual(J('unit_price'), 320); assert.strictEqual(J('travel_fee'), 300); assert.strictEqual(J('booked_by'), 'ตนเอง'); assert.strictEqual(J('channel'), 'ระบบ');
assert.ok(J('crop_confirmed_at')); assert.strictEqual(J('owner_phone'), '');
assert.ok(rowOf('PlotSeasons', 'season_id', qq.season.season_id).r[rowOf('PlotSeasons', 'season_id', qq.season.season_id).h.indexOf('confirmed_at')], 'บันทึกวันยืนยันพืช');
assert.ok(!q({}).data.reasons.includes('STALE')); // ยืนยันแล้ว ไม่ค้างเตือน
assert.strictEqual(mkJob({}).error.code, 'DUPLICATE');
// จ้างแทน บนแปลงที่สอง
let ps = jb('plots.season', fm2, { plot_id: pr.plot_id, crop: 'ข้าว', plant_month: thisYm }).data; setCell('Services', 'service_id', svcId, 'crops', '');
const jo = jb('jobs.create', fm2, { provider_id: selfId, service_id: svcId, plot_id: pr.plot_id, season_id: ps.season_id, crop_confirmed: true, wanted_date: addD(3), for_other: { name: 'ลุงเอก', phone: '081-111-1111' }, owner_informed: true });
assert.ok(jo.ok, JSON.stringify(jo)); const jr2 = rowOf('Jobs', 'job_id', jo.data.job_id);
assert.strictEqual(jr2.r[jr2.h.indexOf('booked_by')], 'แทน'); assert.strictEqual(jr2.r[jr2.h.indexOf('owner_name')], 'ลุงเอก'); assert.strictEqual(jr2.r[jr2.h.indexOf('owner_phone')], '0811111111');
assert.ok(!JSON.stringify(store.sheets.AuditLog.rows).includes('0811111111'), 'เบอร์เจ้าของแปลงรั่วลง AuditLog');
// งานของฉัน: เห็นเฉพาะของตัวเอง ไม่มีเบอร์/พิกัด
const mj = jb('jobs.mine', fm2, {}).data.jobs; assert.strictEqual(mj.length, 2); assert.strictEqual(jb('jobs.mine', fm3, {}).data.jobs.length, 0);
['0811111111', 'owner_phone', 'lat', 'lng', 'line_user_id'].forEach(k => assert.ok(!JSON.stringify(mj).includes(k), 'jobs.mine รั่ว ' + k));
// หน่วยชั่วโมงต้องระบุจำนวน
setCell('Services', 'service_id', svcId, 'unit', 'ชั่วโมง'); assert.strictEqual(q({}).error.code, 'BAD_REQUEST'); assert.strictEqual(q({ qty: 3 }).data.estimate.base, 960);
// ===== 14) ขั้น 2.3: ฝั่ง ASP งานเข้า เสนอราคา =====
setCell('Services', 'service_id', svcId, 'unit', 'ไร่'); setCell('Services', 'service_id', svcId, 'price_by_crop', JSON.stringify({ 'ทุกพืช': 320 }));
setCell('Farmers', 'line_user_id', 'Ufarm2_0123456789', 'phone', '0822222222');
const asp = tNew, A = (a, p2, tok) => post({ action: a, idToken: tok || asp, payload: p2 || {} });
assert.strictEqual(A('jobs.incoming', {}, farmer).error.code, 'NOT_PROVIDER');
post({ action: 'me.consent', idToken: tNew, payload: { accept: true, version: sandbox.CONSENT_VERSION, name: 'ลุงสมหมาย', district: 'คลองขลุง', subdistrict: 'ที่อื่น' } });
let inc = A('jobs.incoming').data.jobs; assert.strictEqual(inc.length, 2);
const j1 = inc.find(x => x.job_id === ok.job_id), j2 = inc.find(x => x.job_id === jo.data.job_id);
assert.strictEqual(j1.status, 'รอตอบ'); assert.strictEqual(j1.subdistrict, 'ท่ามะเขือ'); assert.ok(j1.km > 7.8 && j1.km < 8.0); assert.strictEqual(j1.revealed, false); assert.strictEqual(j1.farmer_name, '');
// ก่อนยืนยันจ้าง ไม่มีเบอร์/พิกัด/ชื่อ ทั้งงานตนเองและจ้างแทน
['0822222222', '0811111111', 'ลุงเอก', 'ลุงสอง', '"lat"', '"lng"', 'phone'].forEach(k => assert.ok(!JSON.stringify(inc).includes(k), 'รั่วก่อนยืนยันจ้าง: ' + k));
// ASP คนอื่นเห็นไม่ได้
const other = asLine('Uasp2_0123456789', 'ASP อื่น'); post({ action: 'me.consent', idToken: other, payload: { accept: true, version: sandbox.CONSENT_VERSION, name: 'อื่น', district: 'คลองขลุง', subdistrict: 'ท่ามะเขือ' } });
assert.strictEqual(A('jobs.incoming', {}, other).error.code, 'NOT_PROVIDER');
assert.strictEqual(A('jobs.aspGet', { job_id: ok.job_id }, other).error.code, 'NOT_PROVIDER');
// เสนอราคา: คิดที่หลังบ้าน ไม่เชื่อยอดจากหน้าเว็บ
assert.strictEqual(A('jobs.offer', { job_id: 'j_nope', unit_price: 300 }).error.code, 'NOT_FOUND');
assert.strictEqual(A('jobs.offer', { job_id: ok.job_id, unit_price: 0 }).error.code, 'BAD_REQUEST');
assert.strictEqual(A('jobs.offer', { job_id: ok.job_id, unit_price: 300, discount: -5 }).error.code, 'BAD_REQUEST');
let of = A('jobs.offer', { job_id: ok.job_id, unit_price: 300, discount: 100, total: 1 }).data; assert.strictEqual(of.status, 'เสนอราคา'); assert.strictEqual(of.total, 15.6 * 300 + 300 - 100);
let mjq = jb('jobs.mine', fm2, {}).data.jobs.find(x => x.job_id === ok.job_id); assert.strictEqual(mjq.status, 'เสนอราคา'); assert.strictEqual(mjq.quote.total, 4880); assert.strictEqual(mjq.quote.discount, 100); assert.strictEqual(mjq.can_recrop, true);
assert.strictEqual(rowOf('Jobs', 'job_id', ok.job_id).r[rowOf('Jobs', 'job_id', ok.job_id).h.indexOf('quoted_at')] !== '', true);
// ค่าจ้างขั้นต่ำ (1500) ใช้เมื่อยอดต่ำกว่า · เสนอซ้ำได้ทับของเดิม
assert.strictEqual(A('jobs.offer', { job_id: ok.job_id, unit_price: 10, travel_fee: 0 }).data.total, 1500);
// เกษตรกรเปลี่ยนพืชหลังเสนอราคา → กลับไปรอตอบ ราคาเสนอหาย
assert.strictEqual(jb('jobs.recrop', fm2, { job_id: ok.job_id }).error.code, 'CROP_CONFIRM_REQUIRED');
assert.strictEqual(jb('jobs.recrop', fm3, { job_id: ok.job_id, crop_confirmed: true }).error.code, 'NOT_FOUND');
const keepTotal = A('jobs.aspGet', { job_id: ok.job_id }).data.agreed_total; assert.strictEqual(keepTotal, 1500);
let rc = jb('jobs.recrop', fm2, { job_id: ok.job_id, crop_confirmed: true }).data; assert.strictEqual(rc.status, 'เสนอราคา', 'พืชเดิม ยืนยันซ้ำ ไม่ล้างราคา');
assert.ok(jb('plots.season', fm2, { plot_id: pm.plot_id, crop: 'ข้าว', plant_month: thisYm }).ok);
rc = jb('jobs.recrop', fm2, { job_id: ok.job_id, crop_confirmed: true }); assert.ok(rc.ok, JSON.stringify(rc)); assert.strictEqual(rc.data.status, 'รอตอบ'); assert.strictEqual(rc.data.crop, 'ข้าว');
let gg = A('jobs.aspGet', { job_id: ok.job_id }).data; assert.strictEqual(gg.status, 'รอตอบ'); assert.strictEqual(gg.agreed_total, null); assert.strictEqual(gg.crop, 'ข้าว');
assert.strictEqual(jb('jobs.mine', fm2, {}).data.jobs.find(x => x.job_id === ok.job_id).quote, null);
// พืชไม่ตรงกับที่แจ้ง: กลับไปรอตอบ ต้องยืนยันพืชใหม่ก่อนเสนอราคา
A('jobs.offer', { job_id: ok.job_id, unit_price: 320 });
let mm = A('jobs.cropMismatch', { job_id: ok.job_id }).data; assert.strictEqual(mm.status, 'รอตอบ');
gg = A('jobs.aspGet', { job_id: ok.job_id }).data; assert.strictEqual(gg.crop_mismatch, true); assert.strictEqual(gg.agreed_total, null);
assert.strictEqual(A('jobs.offer', { job_id: ok.job_id, unit_price: 320 }).error.code, 'BAD_STATE');
assert.strictEqual(jb('jobs.mine', fm2, {}).data.jobs.find(x => x.job_id === ok.job_id).crop_mismatch, true);
assert.ok(jb('jobs.recrop', fm2, { job_id: ok.job_id, crop_confirmed: true }).ok);
gg = A('jobs.aspGet', { job_id: ok.job_id }).data; assert.strictEqual(gg.crop_mismatch, false); assert.strictEqual(A('jobs.offer', { job_id: ok.job_id, unit_price: 320 }).data.total, 5292);
// ปฏิเสธงาน
assert.strictEqual(A('jobs.decline', { job_id: jo.data.job_id }).data.status, 'ยกเลิก'); assert.strictEqual(A('jobs.decline', { job_id: jo.data.job_id }).error.code, 'BAD_STATE');
assert.strictEqual(A('jobs.offer', { job_id: jo.data.job_id, unit_price: 100 }).error.code, 'BAD_STATE');
// หลังเกษตรกรยืนยันจ้าง (ขั้น 2.4 จะเป็นผู้เปลี่ยนสถานะ) → ASP เห็นเบอร์/พิกัด/ชื่อ · เปลี่ยนพืชโดยเกษตรกรไม่ได้แล้ว
setCell('Jobs', 'job_id', ok.job_id, 'status', 'ยืนยัน');
gg = A('jobs.aspGet', { job_id: ok.job_id }).data; assert.strictEqual(gg.revealed, true); assert.strictEqual(gg.phone, '0822222222'); assert.strictEqual(gg.farmer_name, 'ลุงสอง'); assert.strictEqual(gg.lat, 16.5);
assert.strictEqual(jb('jobs.recrop', fm2, { job_id: ok.job_id, crop_confirmed: true }).error.code, 'BAD_STATE');
setCell('Jobs', 'job_id', jo.data.job_id, 'status', 'ยืนยัน'); gg = A('jobs.aspGet', { job_id: jo.data.job_id }).data; assert.strictEqual(gg.phone, '0811111111'); assert.strictEqual(gg.farmer_name, 'ลุงเอก');
assert.strictEqual(A('jobs.cropMismatch', { job_id: ok.job_id }).data.status, 'รอตอบ'); // ไปถึงแปลงแล้วพบพืชไม่ตรง
// บันทึกงานที่ตกลงทางโทรศัพท์
const lg = (b) => A('jobs.log', Object.assign({ service_id: svcId, customer_name: 'ป้าแดง', customer_phone: '0833333333', crop: 'อ้อย', area_rai: 8, wanted_date: addD(5), agreed_total: 3000 }, b));
assert.strictEqual(lg({ customer_name: '' }).error.code, 'BAD_REQUEST'); assert.strictEqual(lg({ customer_phone: '123' }).error.code, 'BAD_REQUEST');
assert.strictEqual(lg({ area_rai: 0 }).error.code, 'BAD_REQUEST'); assert.strictEqual(lg({ service_id: 's_nope' }).error.code, 'NOT_FOUND'); assert.strictEqual(lg({ wanted_date: 'x' }).error.code, 'BAD_REQUEST');
assert.strictEqual(A('jobs.log', {}, other).error.code, 'NOT_PROVIDER');
const lgr = lg({}); assert.ok(lgr.ok, JSON.stringify(lgr)); const lgj = rowOf('Jobs', 'job_id', lgr.data.job_id);
assert.strictEqual(lgj.r[lgj.h.indexOf('channel')], 'โทร'); assert.strictEqual(lgj.r[lgj.h.indexOf('status')], 'ยืนยัน'); assert.strictEqual(lgj.r[lgj.h.indexOf('agreed_total')], 3000);
assert.ok(A('jobs.incoming').data.jobs.find(x => x.job_id === lgr.data.job_id).revealed);
assert.ok(!JSON.stringify(store.sheets.AuditLog.rows).includes('0833333333') && !JSON.stringify(store.sheets.AuditLog.rows).includes('0822222222'), 'เบอร์รั่วลง AuditLog');
// เกษตรกรไม่เห็นเบอร์ ASP ผ่าน jobs.mine
assert.ok(!JSON.stringify(jb('jobs.mine', fm2, {}).data).includes('0833333333'));
// ===== 15) ขั้น 2.4: แจ้งเตือน LINE + ยืนยันจ้าง =====
const pushes = () => fetchCalls.filter(c => c.url.includes('/message/push')).map(c => ({ to: JSON.parse(c.opt.payload).to, msg: JSON.parse(c.opt.payload).messages[0], auth: c.opt.headers.Authorization }));
const mkPlot = (label) => { const o = pl('plots.save', fm2, { label, district: 'คลองขลุง', subdistrict: 'ท่ามะเขือ', method: 'กรอกเอง', rai: 5, ngan: 0, wa: 0, lat: 16.5, lng: 99.5 }).data; jb('plots.season', fm2, { plot_id: o.plot_id, crop: 'มันสำปะหลัง', plant_month: thisYm }); return o.plot_id; };
const newJob = (plotId) => { const sn = jb('jobs.quote', fm2, { provider_id: selfId, service_id: svcId, plot_id: plotId }).data.season.season_id; return jb('jobs.create', fm2, { provider_id: selfId, service_id: svcId, plot_id: plotId, season_id: sn, crop_confirmed: true, wanted_date: addD(4) }); };
const cnt = (id) => { const o = rowOf('Jobs', 'job_id', id); return o.r[o.h.indexOf('notify_count')]; };
// ยังไม่มี token → ไม่ส่ง งานยังเกิดปกติ
fetchCalls.length = 0; delete props.LINE_CHANNEL_ACCESS_TOKEN; const p3 = mkPlot('แปลงสาม'); const n0 = newJob(p3); assert.ok(n0.ok); assert.strictEqual(pushes().length, 0);
assert.strictEqual(A('jobs.decline', { job_id: n0.data.job_id }).data.status, 'ยกเลิก');
props.LINE_CHANNEL_ACCESS_TOKEN = 'tok-test'; fetchCalls.length = 0;
const p4 = mkPlot('แปลงสี่'); const n1 = newJob(p4); assert.ok(n1.ok, JSON.stringify(n1)); const J1 = n1.data.job_id;
let pu = pushes(); assert.strictEqual(pu.length, 1); assert.strictEqual(pu[0].to, 'Uvisitor0123456789'); assert.strictEqual(pu[0].auth, 'Bearer tok-test');
assert.strictEqual(pu[0].msg.type, 'flex'); const uri = pu[0].msg.contents.footer.contents[0].action.uri; assert.ok(uri.startsWith('https://liff.line.me/2013321100-iM7Jf67a#inbox/' + J1), uri);
assert.strictEqual(cnt(J1), 1);
// เสนอราคา → แจ้งเกษตรกร (ผู้รับคือเกษตรกร ไม่ใช่ ASP)
fetchCalls.length = 0; assert.strictEqual(A('jobs.offer', { job_id: J1, unit_price: 320 }).data.total, 1900);
pu = pushes(); assert.strictEqual(pu.length, 1); assert.strictEqual(pu[0].to, 'Ufarm2_0123456789'); assert.ok(JSON.stringify(pu[0].msg).includes('1,900')); assert.ok(pu[0].msg.contents.footer.contents[0].action.uri.endsWith('#jobs'));
// ยืนยันจ้าง: ต้องเป็นเจ้าของงาน, ราคาต้องตรงที่เห็น, ต้องมีราคาเสนอแล้ว
assert.strictEqual(jb('jobs.confirm', fm3, { job_id: J1 }).error.code, 'NOT_FOUND');
assert.strictEqual(jb('jobs.confirm', fm2, { job_id: J1, total: 999 }).error.code, 'STALE');
const n2 = newJob(mkPlot('แปลงห้า')); assert.strictEqual(jb('jobs.confirm', fm2, { job_id: n2.data.job_id }).error.code, 'BAD_STATE'); // ยังไม่ได้เสนอราคา
// ก่อนยืนยัน ASP ยังไม่เห็นเบอร์ → หลังยืนยันเห็น
assert.strictEqual(A('jobs.aspGet', { job_id: J1 }).data.revealed, false);
fetchCalls.length = 0; assert.strictEqual(jb('jobs.confirm', fm2, { job_id: J1, total: 1900 }).data.status, 'ยืนยัน');
pu = pushes(); assert.strictEqual(pu.length, 2); assert.deepStrictEqual(pu.map(x => x.to).sort(), ['Ufarm2_0123456789', 'Uvisitor0123456789']); assert.strictEqual(cnt(J1), 4);
assert.strictEqual(A('jobs.aspGet', { job_id: J1 }).data.revealed, true); assert.strictEqual(A('jobs.aspGet', { job_id: J1 }).data.phone, '0822222222');
assert.strictEqual(jb('jobs.confirm', fm2, { job_id: J1 }).error.code, 'BAD_STATE'); // กดซ้ำไม่ได้
// ไม่เกิน 4 ข้อความต่องาน: ข้อความที่ 5 ถูกกัน
fetchCalls.length = 0; assert.strictEqual(vm.runInContext('notifyJob_', sandbox)(J1, 'Ufarm2_0123456789', { type: 'text', text: 'x' }), false); assert.strictEqual(pushes().length, 0); assert.strictEqual(cnt(J1), 4);
// ไม่มีเบอร์/ชื่อ/พิกัดในข้อความใดเลย
// ตามงานที่ไม่มีใครตอบเกิน 24 ชม.: ส่งครั้งเดียว ถึงเกษตรกร
const n3 = newJob(mkPlot('แปลงหก')); const J3 = n3.data.job_id; fetchCalls.length = 0;
assert.strictEqual(vm.runInContext('followupUnanswered', sandbox)(), 0); assert.strictEqual(pushes().length, 0); // เพิ่งส่ง ยังไม่ถึง 24 ชม.
setCell('Jobs', 'job_id', J3, 'requested_at', new Date(Date.now() - 30 * 3600e3).toISOString());
assert.strictEqual(vm.runInContext('followupUnanswered', sandbox)(), 1); pu = pushes(); assert.strictEqual(pu.length, 1); assert.strictEqual(pu[0].to, 'Ufarm2_0123456789'); assert.ok(pu[0].msg.contents.footer.contents[0].action.uri.endsWith('#home'));
assert.strictEqual(vm.runInContext('followupUnanswered', sandbox)(), 0); assert.strictEqual(pushes().length, 1); assert.strictEqual(cnt(J3), 2);
// ข้อความทั้งหมดที่ส่งออกไม่มีข้อมูลส่วนตัว
const allSent = JSON.stringify(pu); ['0822222222', 'ลุงสอง', '16.5', '99.5'].forEach(k => assert.ok(!allSent.includes(k), 'ข้อความรั่ว ' + k));
// ASP ที่ไม่มี LINE id ผูก (นำเข้าโดยเจ้าหน้าที่) → ข้ามเงียบ ๆ ไม่ทำให้งานล้ม
const noLine = vm.runInContext('notifyJob_', sandbox)(J3, '', { type: 'text', text: 'x' }); assert.strictEqual(noLine, false);
// ปุ่ม confirm ของหน้าเว็บมีอยู่ และ token ไม่อยู่ในซอร์ส
assert.ok(fs.readFileSync(path.join(dir, '..', 'web', 'js', 'jobs.js'), 'utf8').includes('jobs.confirm'));
['Notify.gs', 'Jobs.gs', 'Api.gs'].forEach(f => assert.ok(!/Bearer [A-Za-z0-9+\/=]{20,}/.test(fs.readFileSync(path.join(dir, f), 'utf8')), 'token ในซอร์ส ' + f));
// ===== 16) ขั้น 2.5: วงจรงาน รีวิว แจ้งปัญหา =====
const L1 = newJob(mkPlot('แปลงเจ็ด')).data.job_id;
assert.strictEqual(A('jobs.start', { job_id: L1 }).error.code, 'BAD_STATE'); // ข้ามขั้นไม่ได้ (ยังรอตอบ)
A('jobs.offer', { job_id: L1, unit_price: 300 });
assert.strictEqual(A('jobs.start', { job_id: L1 }).error.code, 'BAD_STATE'); // ยังไม่ยืนยันจ้าง
assert.strictEqual(jb('jobs.confirm', fm2, { job_id: L1 }).data.status, 'ยืนยัน');
assert.strictEqual(A('jobs.finish', { job_id: L1 }).error.code, 'BAD_STATE'); // ต้องเริ่มงานก่อน
assert.strictEqual(jb('jobs.start', other, { job_id: L1 }).error.code !== undefined, true); // ASP คนอื่นทำไม่ได้
assert.strictEqual(A('jobs.start', { job_id: L1 }).data.status, 'กำลังทำ');
assert.strictEqual(jb('jobs.cancel', fm2, { job_id: L1 }).error.code, 'BAD_STATE'); // เริ่มแล้วยกเลิกเองไม่ได้
assert.strictEqual(jb('reviews.create', fm2, { job_id: L1, rating: 5 }).error.code, 'BAD_STATE'); // ยังไม่เสร็จให้ดาวไม่ได้
fetchCalls.length = 0;
assert.strictEqual(A('jobs.finish', { job_id: L1, final_total: 1450 }).data.status, 'เสร็จ');
assert.strictEqual(pushes().length, 0); /* ครบโควตา 4 ข้อความต่องานแล้ว ไม่ส่ง LINE ตอนงานเสร็จ */ assert.strictEqual(rowOf('Jobs', 'job_id', L1).r[rowOf('Jobs', 'job_id', L1).h.indexOf('pay_status')], 'ยังไม่จ่าย');
assert.strictEqual(A('jobs.paid', { job_id: L1 }).data.pay_status, 'จ่ายแล้ว');
// รีวิว
assert.strictEqual(jb('reviews.create', fm2, { job_id: L1, rating: 9 }).error.code, 'BAD_REQUEST');
assert.strictEqual(jb('reviews.create', fm3, { job_id: L1, rating: 5 }).error.code, 'NOT_FOUND'); // ไม่ใช่เจ้าของงาน
assert.ok(jb('reviews.create', fm2, { job_id: L1, rating: 4, comment: 'ทำเรียบร้อย', saved_time: 'ใช่', price_vs: 'ดีกว่าเดิม' }).ok);
assert.strictEqual(jb('reviews.create', fm2, { job_id: L1, rating: 5 }).error.code, 'DUPLICATE');
assert.strictEqual(A('reviews.reply', { job_id: L1, reply: 'ขอบคุณครับ' }).ok, true);
assert.strictEqual(A('reviews.reply', { job_id: L1, reply: 'อีกครั้ง' }).error.code, 'DUPLICATE');
const rv = jb('jobs.mine', fm2).data.jobs.filter(x => x.job_id === L1)[0]; assert.strictEqual(rv.review.rating, 4); assert.strictEqual(rv.review.reply, 'ขอบคุณครับ'); assert.strictEqual(rv.can_review, false);
assert.strictEqual(rowOf('Providers', 'provider_id', selfId).r[rowOf('Providers', 'provider_id', selfId).h.indexOf('rating_avg')] > 0, true);
const pub = jb('asp.get', fm2, { provider_id: selfId }).data; assert.ok(pub.reviews.length >= 1); assert.ok(!JSON.stringify(pub.reviews).includes('ลุงสอง'));
// ยกเลิก
const C1 = newJob(mkPlot('แปลงแปด')).data.job_id; assert.strictEqual(jb('jobs.cancel', fm3, { job_id: C1 }).error.code, 'NOT_FOUND');
assert.strictEqual(jb('jobs.cancel', fm2, { job_id: C1 }).data.status, 'ยกเลิก'); assert.strictEqual(jb('jobs.cancel', fm2, { job_id: C1 }).error.code, 'BAD_STATE');
// แจ้งปัญหา
assert.strictEqual(jb('issues.create', fm2, { job_id: L1, type: 'ไม่มีประเภทนี้', detail: 'x' }).error.code, 'BAD_REQUEST');
assert.strictEqual(jb('issues.create', fm3, { job_id: L1, type: 'งานไม่เสร็จ', detail: 'x' }).error.code, 'NOT_FOUND');
const is1 = jb('issues.create', fm2, { job_id: L1, type: 'ราคาไม่ตรงที่ตกลง', detail: 'เก็บเกินที่ตกลง' }); assert.ok(is1.ok);
assert.strictEqual(rowOf('Issues', 'issue_id', is1.data.issue_id).r[rowOf('Issues', 'issue_id', is1.data.issue_id).h.indexOf('district')], 'คลองขลุง');
// ขั้น 2.6: เจ้าหน้าที่เห็นเรื่องแจ้งปัญหาเฉพาะอำเภอตัวเอง
const tAmp2 = asLine('Uamp', 'อ'), tProv2 = asLine('Uprov', 'จ'), tOther2 = asLine('Uk', 'อ2');
assert.ok(jb('issues.list', tAmp2).data.issues.some(x => x.issue_id === is1.data.issue_id));
assert.ok(jb('issues.list', tProv2).data.issues.some(x => x.issue_id === is1.data.issue_id));
assert.ok(!jb('issues.list', tOther2).data.issues.some(x => x.issue_id === is1.data.issue_id)); // อำเภอไทรงามไม่เห็นเรื่องของคลองขลุง
assert.strictEqual(jb('issues.update', tOther2, { issue_id: is1.data.issue_id, status: 'ปิดเรื่อง' }).error.code, 'NOT_FOUND');
assert.strictEqual(jb('issues.update', tAmp2, { issue_id: is1.data.issue_id, status: 'มั่ว' }).error.code, 'BAD_REQUEST');
assert.strictEqual(jb('issues.update', tAmp2, { issue_id: is1.data.issue_id, status: 'กำลังดำเนินการ' }).data.status, 'กำลังดำเนินการ');
assert.strictEqual(jb('issues.list', farmer).error.code !== undefined, true); // เกษตรกรเรียกไม่ได้
assert.ok(store.sheets.AuditLog.rows.some(r => r[2] === 'Issues' && r[3] === is1.data.issue_id && String(r[4]).length)); // มีรอยแก้ใน AuditLog
// ===== 17) ขั้น 2.7: จ้างรวมกลุ่ม =====
const sOf = (id) => ({ plot_id: id, season_id: jb('jobs.quote', fm2, { provider_id: selfId, service_id: svcId, plot_id: id }).data.season.season_id });
const gp = [mkPlot('กลุ่ม ก'), mkPlot('กลุ่ม ข'), mkPlot('กลุ่ม ค')].map(sOf);
const gBase = { provider_id: selfId, service_id: svcId, crop_confirmed: true, wanted_date: addD(6) };
assert.strictEqual(jb('jobs.createGroup', fm2, Object.assign({}, gBase, { plots: [gp[0]] })).error.code, 'BAD_REQUEST'); // ต้องมีอย่างน้อย 2 แปลง
assert.strictEqual(jb('jobs.createGroup', fm2, Object.assign({}, gBase, { plots: [gp[0], gp[0]] })).error.code, 'BAD_REQUEST'); // ซ้ำ
assert.strictEqual(jb('jobs.createGroup', fm3, Object.assign({}, gBase, { plots: [gp[0], gp[1]] })).error.code !== undefined, true); // แปลงของคนอื่น
// ต่างตำบล → ปฏิเสธ
const farP = pl('plots.save', fm2, { label: 'ไกล', district: 'คลองขลุง', subdistrict: 'ตำบลอื่น', method: 'กรอกเอง', rai: 5, ngan: 0, wa: 0, lat: 16.5, lng: 99.5 }).data.plot_id; jb('plots.season', fm2, { plot_id: farP, crop: 'มันสำปะหลัง', plant_month: thisYm });
assert.strictEqual(jb('jobs.createGroup', fm2, Object.assign({}, gBase, { plots: [gp[0], sOf(farP)] })).error.code, 'BAD_REQUEST');
fetchCalls.length = 0;
const gr = jb('jobs.createGroup', fm2, Object.assign({}, gBase, { plots: gp })); assert.ok(gr.ok, JSON.stringify(gr)); assert.strictEqual(gr.data.job_ids.length, 3);
assert.strictEqual(pushes().length, 1); // แจ้ง ASP ครั้งเดียวต่อกลุ่ม ไม่ใช่ 3 ครั้ง
let gm = jb('jobs.mine', fm2).data.jobs.filter(x => x.group_id === gr.data.group_id); assert.strictEqual(gm.length, 3); assert.strictEqual(gm[0].group.count, 3);
const travelSum = gm.reduce((a, x) => a + (x.estimate_total == null ? 0 : 1), 0);
// ASP เสนอราคาทั้งกลุ่ม: ค่าเคลื่อนย้ายรวม 300 แบ่งตามไร่ (แปลงละ 5 ไร่ → 100 ต่อแปลง) ส่วนลดรวม 30 → 10 ต่อแปลง
fetchCalls.length = 0;
const og = A('jobs.offerGroup', { job_id: gr.data.job_ids[0], unit_price: 100, travel_fee: 300, discount: 30 });
assert.ok(og.ok, JSON.stringify(og)); assert.strictEqual(og.data.count, 3); assert.deepStrictEqual(og.data.totals, [590, 590, 590]); assert.strictEqual(og.data.total, 1770);
assert.strictEqual(pushes().length, 1);
gm = jb('jobs.mine', fm2).data.jobs.filter(x => x.group_id === gr.data.group_id); assert.ok(gm.every(x => x.status === 'เสนอราคา')); assert.strictEqual(gm[0].group.quoted_total, 1770);
assert.strictEqual(jb('jobs.confirmGroup', fm2, { job_id: gr.data.job_ids[1], total: 999 }).error.code, 'STALE');
assert.strictEqual(jb('jobs.confirmGroup', fm3, { job_id: gr.data.job_ids[1] }).error.code, 'NOT_FOUND');
assert.strictEqual(jb('jobs.confirmGroup', fm2, { job_id: gr.data.job_ids[1], total: 1770 }).data.count, 3);
gm = jb('jobs.mine', fm2).data.jobs.filter(x => x.group_id === gr.data.group_id); assert.ok(gm.every(x => x.status === 'ยืนยัน'));
assert.strictEqual(A('jobs.incoming').data.jobs.filter(x => x.group_id === gr.data.group_id)[0].group_count, 3);
// ===== 18) ขั้น 2.8 รายงานผล + 2.9 พยากรณ์ =====
const rp = jb('reports.summary', tProv2, {}).data, rpA = jb('reports.summary', tAmp2, {}).data, rpO = jb('reports.summary', tOther2, {}).data;
(function () {
  // นับมือจากแผ่นงาน Jobs แล้วเทียบกับรายงาน (จังหวัดเห็นทุกอำเภอ)
  const hj = store.sheets.Jobs.rows[0], rowsJ = store.sheets.Jobs.rows.slice(1).filter(r => r[0] !== '');
  const col = (r, n) => r[hj.indexOf(n)];
  const live = rowsJ.filter(r => col(r, 'status') !== 'ยกเลิก' && String(col(r, 'requested_at') || col(r, 'confirmed_at')).length);
  const done = live.filter(r => col(r, 'status') === 'เสร็จ');
  assert.strictEqual(rp.total.jobs, live.length); assert.strictEqual(rp.total.done, done.length);
  assert.strictEqual(rp.total.value, done.reduce((a, r) => a + (Number(col(r, 'agreed_total')) || 0), 0));
  assert.strictEqual(Math.round(rp.total.rai * 100), Math.round(done.reduce((a, r) => a + (Number(col(r, 'area_rai')) || 0), 0) * 100));
  assert.strictEqual(rp.rows.reduce((a, r) => a + r.jobs, 0), rp.total.jobs);
})();
assert.ok(rp.total.done >= 1); assert.ok(rp.rows.some(r => r.saved_yes >= 1 && r.price_better >= 1)); // คำตอบหลังงานเสร็จถูกนับ
assert.ok(rpA.rows.every(r => ['คลองขลุง', 'ลานกระบือ'].includes(r.district)));               // อำเภอเห็นเฉพาะของตัวเอง
assert.ok(rpO.rows.every(r => r.district === 'ไทรงาม')); assert.ok(rpA.total.jobs <= rp.total.jobs);
assert.strictEqual(jb('reports.summary', tProv2, { from: '2030-05', to: '2030-01' }).error.code, 'BAD_REQUEST');
assert.strictEqual(jb('reports.summary', farmer, {}).error.code !== undefined, true);          // เกษตรกรเรียกไม่ได้
assert.ok(!JSON.stringify(rp).includes('0822222222') && !JSON.stringify(rp).includes('ลุงสอง')); // ไม่มีข้อมูลส่วนตัว
// พยากรณ์: 3 แปลง × 20 ไร่ ในตำบลเดียวที่ครบเก็บเกี่ยวใน 10 วัน → รวม 60 ไร่ แสดงเป็นยอดรวมเท่านั้น
const fp = [1, 2, 3].map(i => { const o = pl('plots.save', fm2, { label: 'พยากรณ์' + i, district: 'ลานกระบือ', subdistrict: 'ตำบลพยากรณ์', method: 'กรอกเอง', rai: 20, ngan: 0, wa: 0, lat: 16.5, lng: 99.5 }).data; jb('plots.season', fm2, { plot_id: o.plot_id, crop: 'มันสำปะหลัง', plant_month: thisYm, expected_harvest: addD(10) }); return o.plot_id; });
const fa = A('forecast.get').data; const fr = fa.items.filter(x => x.subdistrict === 'ตำบลพยากรณ์')[0];
assert.ok(fr, JSON.stringify(fa)); assert.strictEqual(fr.rai, 60); assert.strictEqual(fr.crop, 'มันสำปะหลัง');
assert.ok(!JSON.stringify(fa).includes(fp[0]) && !JSON.stringify(fa).includes('plot_id') && !JSON.stringify(fa).includes('ลุงสอง')); // ไม่เปิดเผยแปลงรายตัว/เจ้าของ
assert.ok(jb('forecast.staff', tAmp2).data.items.some(x => x.subdistrict === 'ตำบลพยากรณ์'));
assert.ok(!jb('forecast.staff', tOther2).data.items.some(x => x.subdistrict === 'ตำบลพยากรณ์')); // ไทรงามไม่เห็นของลานกระบือ
// ต่ำกว่าเกณฑ์ (2 แปลง/น้อยกว่า 50 ไร่) ไม่แสดง
const fl = pl('plots.save', fm2, { label: 'เล็ก', district: 'ลานกระบือ', subdistrict: 'ตำบลเล็ก', method: 'กรอกเอง', rai: 10, ngan: 0, wa: 0, lat: 16.5, lng: 99.5 }).data; jb('plots.season', fm2, { plot_id: fl.plot_id, crop: 'มันสำปะหลัง', plant_month: thisYm, expected_harvest: addD(5) });
assert.ok(!A('forecast.get').data.items.some(x => x.subdistrict === 'ตำบลเล็ก'));
// ===== 19.5) ASP ที่ควรดูแล (D40) =====
const jobsOfSelf = store.sheets.Jobs.rows.slice(1).filter(r => r[store.sheets.Jobs.rows[0].indexOf('provider_id')] === selfId).map(r => r[0]);
assert.ok(jobsOfSelf.length >= 4);
jobsOfSelf.slice(-3).forEach((jid, i) => store.sheets.Reviews.rows.push(['rw_' + i, jid, 1, 'ทดสอบ', '', new Date().toISOString(), '']));
const w1 = jb('providers.watch', tAmp2).data; const wi = w1.items.filter(x => x.provider_id === selfId)[0];
assert.ok(wi, JSON.stringify(w1)); assert.ok(wi.reasons.some(x => x.includes('ดาวเฉลี่ย'))); assert.ok(wi.rating_avg < 3.5);
assert.ok(jb('providers.watch', tProv2).data.items.some(x => x.provider_id === selfId));
assert.ok(!jb('providers.watch', tOther2).data.items.some(x => x.provider_id === selfId)); // อำเภออื่นไม่เห็น
assert.strictEqual(jb('providers.watch', farmer).error.code !== undefined, true);
assert.ok(!JSON.stringify(w1).includes('ลุงสอง')); // ไม่มีชื่อเกษตรกร
// ===== 19.6) เตือนรับเงิน (D41): jobs.incoming ส่ง done_at และ pay_status =====
const incPay = A('jobs.incoming').data.jobs.filter(x => x.status === 'เสร็จ');
assert.ok(incPay.length && incPay.every(x => 'done_at' in x && 'pay_status' in x));
// ===== 19) ข้อมูลทดสอบ (seedDemo / cleanDemo) =====
const cntAll = () => Object.keys(store.sheets).reduce((o, k) => { o[k] = store.sheets[k].rows.length; return o; }, {});
const before = cntAll();
const sd = vm.runInContext('seedDemo', sandbox)(); assert.strictEqual(sd.providers, 12); assert.strictEqual(sd.farmers, 60); assert.ok(sd.jobs >= 140); assert.ok(sd.reviews > 20);
assert.strictEqual(typeof vm.runInContext('seedDemo', sandbox)(), 'string'); // ไม่ใส่ซ้ำ
const demoRowsOf = (n) => store.sheets[n].rows.slice(1).filter(r => String(r[0]).startsWith('demo_'));
['Providers', 'Services', 'Farmers', 'Plots', 'PlotSeasons', 'Jobs', 'Reviews', 'Issues'].forEach(n => assert.ok(demoRowsOf(n).length > 0, n));
assert.ok(demoRowsOf('Providers').every(r => String(r[1]).includes('[ทดสอบ]')) && demoRowsOf('Farmers').every(r => String(r[2]).includes('[ทดสอบ]')));
assert.ok(demoRowsOf('Farmers').every(r => /^0000000/.test(String(r[3])) && String(r[1]).startsWith('Udemo_'))); // เบอร์/LINE id ปลอม ใช้จริงไม่ได้
// ข้อมูลทดสอบผ่านกติกาจริงของระบบ: ค้นหา ASP เจอ และรายงานไม่พัง
assert.ok(srch({}).data.items.some(x => x.provider_id.startsWith('demo_')));
assert.ok(jb('reports.summary', tProv2, {}).data.total.done > 20);
const cd = vm.runInContext('cleanDemo', sandbox)();
assert.deepStrictEqual(cntAll(), before); // ลบแล้วกลับเท่าเดิมทุกแผ่นงาน
// ===== 20) ขั้น (D39): คำเสนอราคามีอายุ 7 วัน =====
const X1 = newJob(mkPlot('แปลงหมดอายุ')).data.job_id; A('jobs.offer', { job_id: X1, unit_price: 300 });
let xm = jb('jobs.mine', fm2).data.jobs.filter(x => x.job_id === X1)[0]; assert.strictEqual(xm.status, 'เสนอราคา'); assert.ok(xm.quote.expires_at > new Date().toISOString());
setCell('Jobs', 'job_id', X1, 'quoted_at', new Date(Date.now() - 6 * 86400e3).toISOString()); assert.strictEqual(jb('jobs.mine', fm2).data.jobs.filter(x => x.job_id === X1)[0].status, 'เสนอราคา'); // 6 วันยังไม่หมด
setCell('Jobs', 'job_id', X1, 'quoted_at', new Date(Date.now() - 8 * 86400e3).toISOString());
assert.strictEqual(jb('jobs.confirm', fm2, { job_id: X1 }).error.code, 'EXPIRED');
xm = jb('jobs.mine', fm2).data.jobs.filter(x => x.job_id === X1)[0]; assert.strictEqual(xm.status, 'ยกเลิก'); assert.strictEqual(xm.cancel_reason, 'เสนอราคาหมดอายุ');
assert.strictEqual(A('jobs.offer', { job_id: X1, unit_price: 300 }).error.code, 'BAD_STATE');
// ตัวตั้งเวลาก็เก็บงานหมดอายุได้ และไม่แตะงานที่ยืนยันแล้ว/ยังไม่หมด
const X2 = newJob(mkPlot('แปลงหมดอายุ2')).data.job_id; A('jobs.offer', { job_id: X2, unit_price: 300 }); setCell('Jobs', 'job_id', X2, 'quoted_at', new Date(Date.now() - 9 * 86400e3).toISOString());
assert.ok(vm.runInContext('expireQuotesTrigger', sandbox)() >= 1); assert.strictEqual(rowOf('Jobs', 'job_id', X2).r[rowOf('Jobs', 'job_id', X2).h.indexOf('status')], 'ยกเลิก');
assert.strictEqual(rowOf('Jobs', 'job_id', J1).r[rowOf('Jobs', 'job_id', J1).h.indexOf('status')], 'ยืนยัน');
// หน้าเว็บคำนวณพื้นที่ตรงกับหลังบ้าน
const plSb = { window: {}, Math, Number, Object, String, isFinite, Date }; vm.createContext(plSb); vm.runInContext(fs.readFileSync(path.join(dir, '..', 'web', 'js', 'plots.js'), 'utf8'), plSb);
const wp = plSb.window.ASP_PLOTS;
[sq, [[16.4, 99.4], [16.41, 99.4], [16.41, 99.42], [16.4, 99.42]], [[16.5, 99.5], [16.5003, 99.5], [16.5004, 99.5004], [16.5, 99.5006], [16.4999, 99.5003]]].forEach(pp => assert.ok(Math.abs(wp.polygonSqm(pp) - sandbox.polygonSqm_(pp)) < 1e-6));
[0, 1, 3, 4, 399, 400, 1599, 1600, 24960, 123457].forEach(v => assert.strictEqual(JSON.stringify(wp.toRaiNganWa(v)), JSON.stringify(sandbox.toRaiNganWa_(v))));
assert.strictEqual(wp.areaText(24960), '15 ไร่ 2 งาน 40 ตร.วา'); assert.strictEqual(wp.addDays('2026-03', 300), '2026-12-26');
// ---------- ขั้น 4.1: บัญชีกลาง บัตรผ่าน 30 วัน และการย้ายผู้ใช้เดิม ----------
{
  const col = (sheet, name) => store.sheets[sheet].rows[0].indexOf(name);
  const rowFor = (sheet, o) => store.sheets[sheet].rows[0].map(h => o[h] === undefined ? '' : o[h]);
  const login = (sub, name) => { goodToken(sub, name); return post({ action: 'auth.line', payload: { id_token: 'login-' + sub } }); };
  for (const n of ['Farmers', 'Staff']) assert.strictEqual(H(n)[H(n).length - 1], 'user_id', n);
  assert.deepStrictEqual([...H('Providers')].slice(-3), ['user_id', 'bind_hash', 'bind_expires']); assert.deepStrictEqual([...H('Users')].slice(-7), ['status', 'pin_hash', 'pin_fails', 'pin_locked_until', 'reset_hash', 'reset_expires', 'reset_requested_at']);
  // ล็อกอินก่อนย้ายบัญชี → เห็นข้อมูลเดิม
  store.sheets.Farmers.rows.push(rowFor('Farmers', { farmer_id: 'f_old1', line_user_id: 'Ulegacy1', name: 'ป้าเดิม' }));
  const s1 = login('Ulegacy1', 'ป้าเดิม').data;
  assert.match(s1.session, /^s_[0-9a-f]{64}$/);
  assert.ok(Math.abs(Date.parse(s1.expires_at) - Date.now() - 30 * 86400000) < 60000);
  assert.deepStrictEqual(Object.keys(s1).sort(), ['expires_at', 'session']);
  assert.ok(!JSON.stringify(store.sheets).includes(s1.session), 'ห้ามเก็บบัตรผ่านตัวจริงในชีต');
  const calls = fetchCalls.length;
  let m = post({ action: 'me.get', session: s1.session });
  assert.strictEqual(m.data.farmer.farmer_id, 'f_old1'); assert.strictEqual(fetchCalls.length, calls, 'ใช้บัตรแล้วไม่ถาม LINE อีก');
  assert.deepStrictEqual({ ...m.data.logins }, { line: true, google: false, phone: false });
  assert.ok(!/Ulegacy1|"u_/.test(JSON.stringify(m)), 'ไม่คืนรหัสจริงให้หน้าเว็บ');
  // ล็อกอินซ้ำ = บัญชีเดียว สองบัตร
  const s2 = login('Ulegacy1', 'ป้าเดิม').data;
  assert.strictEqual(store.sheets.Users.rows.filter(x => x.includes('Ulegacy1')).length, 1); assert.notStrictEqual(s1.session, s2.session);
  // หน้าเว็บรุ่นเก่า (idToken) ได้บัญชีเดียวกัน
  assert.strictEqual(post({ action: 'me.get', idToken: asLine('Ulegacy1', 'ป้าเดิม') }).data.farmer.farmer_id, 'f_old1');
  assert.strictEqual(store.sheets.Users.rows.filter(x => x.includes('Ulegacy1')).length, 1);
  // ส่ง user_id คนอื่นมา = ไม่มีผล · บัตรมั่ว = ไม่ผ่าน และไม่ถอยไปใช้ทางอื่น
  const so = login('Ustranger1', 'อื่น').data, uid = store.sheets.Users.rows.find(x => x.includes('Ulegacy1'))[0];
  assert.strictEqual(post({ action: 'me.get', session: so.session, payload: { user_id: uid }, user_id: uid }).data.farmer, null);
  for (const bad of ['s_' + '0'.repeat(64), 'x', 123, { a: 1 }]) assert.strictEqual(post({ action: 'me.get', session: bad }).error.code, 'AUTH_INVALID');
  // ออกจากระบบ: เฉพาะเครื่องนี้ / ทุกเครื่อง
  assert.ok(post({ action: 'auth.logout', session: s1.session }).ok);
  assert.strictEqual(post({ action: 'me.get', session: s1.session }).error.code, 'AUTH_INVALID');
  assert.ok(post({ action: 'me.get', session: s2.session }).ok);
  const s3 = login('Ulegacy1', 'ป้าเดิม').data; post({ action: 'me.get', session: s3.session });
  assert.ok(post({ action: 'auth.logoutAll', session: s2.session }).ok);
  for (const x of [s2, s3]) assert.strictEqual(post({ action: 'me.get', session: x.session }).error.code, 'AUTH_INVALID');
  assert.ok(post({ action: 'me.get', session: so.session }).ok, 'ไม่กระทบคนอื่น');
  // หมดอายุ + ล้างบัตรเก่า
  const s4 = login('Ulegacy1', 'ป้าเดิม').data, last = store.sheets.Sessions.rows[store.sheets.Sessions.rows.length - 1];
  last[col('Sessions', 'expires_at')] = new Date(Date.now() - 1000).toISOString();
  assert.strictEqual(post({ action: 'me.get', session: s4.session }).error.code, 'AUTH_INVALID');
  const before = store.sheets.Sessions.rows.length; assert.strictEqual(sandbox.purgeSessions_(), 1);
  assert.strictEqual(store.sheets.Sessions.rows.length, before - 1); assert.ok(post({ action: 'me.get', session: so.session }).ok);
  const keep = store.sheets.Sessions; store.sheets.Sessions = undefined; assert.strictEqual(sandbox.purgeSessions_(), 0); store.sheets.Sessions = keep; // ตัวตั้งเวลารันก่อนสร้างแผ่นงานต้องไม่พัง
  // บัญชีถูกระงับ
  const sus = login('Ususpend1', 'ระงับ').data, su = store.sheets.Users.rows.find(x => x.includes('Ususpend1')); su[col('Users', 'status')] = 'ระงับ';
  assert.strictEqual(post({ action: 'me.get', session: sus.session }).error.code, 'AUTH_INVALID'); assert.strictEqual(login('Ususpend1', 'ระงับ').error.code, 'SUSPENDED');
  // ไม่ยอมรับความยินยอม = ลบบัญชีที่เพิ่งสร้าง แต่ไม่ลบคนที่มีข้อมูลอยู่แล้ว
  const sn = login('Udecline1', 'ไม่รับ').data; assert.strictEqual(post({ action: 'me.consent', session: sn.session, payload: { accept: false } }).data.consented, false);
  assert.ok(!JSON.stringify([store.sheets.Users.rows, store.sheets.Sessions.rows]).includes('Udecline1')); assert.strictEqual(post({ action: 'me.get', session: sn.session }).error.code, 'AUTH_INVALID');
  const s5 = login('Ulegacy1', 'ป้าเดิม').data; post({ action: 'me.consent', session: s5.session, payload: { accept: false } }); assert.ok(post({ action: 'me.get', session: s5.session }).data.farmer);
  // ยอมรับผ่านบัตร → แถวเกษตรกรมีทั้ง user_id และ line_user_id (LINE ยังใช้ส่งข้อความจนถึง 4.6)
  const sy = login('Uaccept1', 'รับ').data; assert.strictEqual(post({ action: 'me.consent', session: sy.session, payload: { accept: true, version: vm.runInContext('CONSENT_VERSION', sandbox) } }).data.consented, true);
  const fy = store.sheets.Farmers.rows.find(x => x.includes('Uaccept1')); assert.match(fy[col('Farmers', 'user_id')], /^u_/);
  assert.ok(!/Uaccept1|Ulegacy1/.test(JSON.stringify(store.sheets.AuditLog.rows)));

  // ย้ายบัญชี
  store.sheets.Farmers.rows.push(rowFor('Farmers', { farmer_id: 'f_m', line_user_id: 'Umig1', name: 'ย้าย' }), rowFor('Farmers', { farmer_id: 'demo_f9', line_user_id: 'Udemo_f9' }));
  store.sheets.Providers.rows.push(rowFor('Providers', { provider_id: 'p_m', line_user_id: 'Umig1', name: 'ย้าย', phone: '0812345678' }), rowFor('Providers', { provider_id: 'p_imp', name: 'นำเข้า' }));
  store.sheets.Staff.rows.push(rowFor('Staff', { email: 'mig@x', line_user_id: 'Umig1', level: 'อำเภอ', active: 'ใช่' }));
  const count = () => ['Farmers', 'Plots', 'Jobs', 'Providers', 'Staff'].map(n => store.sheets[n].rows.length).join();
  const c0 = count(), u0 = store.sheets.Users.rows.length; let setups = 0; sandbox.setupSystem = () => { setups++; };
  store.copyFails = true; assert.throws(() => sandbox.migrateAccounts(), /สำรอง/); assert.strictEqual(store.sheets.Users.rows.length, u0); assert.strictEqual(setups, 0, 'สำรองไม่ได้ต้องไม่แตะข้อมูล');
  store.copyFails = false; const mg = sandbox.migrateAccounts();
  assert.strictEqual(store.copies.length, 1); assert.strictEqual(setups, 1); assert.strictEqual(count(), c0); assert.strictEqual(mg.unlinked, 0);
  const g3 = (sh, id) => { const x = store.sheets[sh].rows.find(y => y[0] === id); return x[col(sh, 'user_id')] || ''; };
  assert.match(g3('Farmers', 'f_m'), /^u_/); assert.strictEqual(g3('Farmers', 'f_m'), g3('Providers', 'p_m')); assert.strictEqual(g3('Farmers', 'f_m'), g3('Staff', 'mig@x'));
  assert.strictEqual(g3('Providers', 'p_imp'), ''); assert.strictEqual(g3('Farmers', 'demo_f9'), '');
  assert.strictEqual(store.sheets.Providers.rows.find(x => x[0] === 'p_m')[col('Providers', 'phone')], '0812345678');
  const m2 = sandbox.migrateAccounts(); assert.strictEqual(m2.users_after, mg.users_after); assert.strictEqual(m2.linked, 0);
  assert.strictEqual(post({ action: 'me.get', session: login('Umig1', 'ย้าย').data.session }).data.provider.provider_id, 'p_m');
}

// ---------- ขั้น 4.2: เบอร์โทร + PIN ----------
{
  const rowFor = (sheet, o) => store.sheets[sheet].rows[0].map(h => o[h] === undefined ? '' : o[h]);
  const user = (ph) => sandbox.dbAll_('Users').find(u => u.phone === ph), code = r => r.ok ? 'ok' : r.error.code;
  const call = (action, payload, session) => post({ action, payload, session });
  const line = (sub, name) => { goodToken(sub, name); return call('auth.line', { id_token: 'p-' + sub }).data.session; };
  const setU = (ph, o) => sandbox.dbUpdate_('Users', user(ph).user_id, o, 't');
  const V = vm.runInContext('CONSENT_VERSION', sandbox), AV = vm.runInContext('ASP_CONSENT_VERSION', sandbox);
  const consent = s => assert.ok(call('me.consent', { accept: true, version: V }, s).ok);
  const A = '0890000001', B = '0890000002', C = '0890000003', PIN = '258036';
  // ไม่ตั้งรายชื่อ = ปิดทุกเบอร์ · ในรายชื่อเท่านั้นที่ใช้ได้
  for (const a of ['auth.phoneLogin', 'auth.phoneSignup', 'auth.phoneReset']) assert.strictEqual(code(call(a, { phone: A, pin: PIN, name: 'ทดสอบ', code: '1' })), 'PHONE_NOT_OPEN');
  props.PHONE_TESTERS = '089-000-0001, 0890000002,0890000003 , 0890000004,0890000005,0890000006';
  assert.strictEqual(code(call('auth.phoneSignup', { phone: '0891111111', pin: PIN, name: 'ทดสอบ' })), 'PHONE_NOT_OPEN');
  // กติกา PIN
  for (const p of ['111111', '123456', '987654', '567890', '000001']) assert.strictEqual(code(call('auth.phoneSignup', { phone: A, pin: p, name: 'ทดสอบ' })), 'PIN_WEAK', p);
  for (const p of ['12345', '1234567', 'abcdef', 258036, null, { a: 1 }]) assert.strictEqual(code(call('auth.phoneSignup', { phone: A, pin: p, name: 'ทดสอบ' })), 'BAD_REQUEST');
  assert.strictEqual(code(call('auth.phoneSignup', { phone: A, pin: PIN, name: ' ' })), 'BAD_REQUEST');
  assert.strictEqual(user(A), undefined);
  // สมัคร · เบอร์ครบ 10 หลัก · ชื่อที่ขึ้นต้นด้วย = ไม่เป็นสูตร · PIN ไม่อยู่ในชีตหรือ AuditLog
  const sA = call('auth.phoneSignup', { phone: '089 000 0001', pin: PIN, name: '=IMPORTXML("x")' }).data.session;
  assert.strictEqual(user(A).name, '=IMPORTXML("x")'); assert.match(user(A).pin_hash, /^k_[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(store.sheets).includes(PIN)); assert.ok(!JSON.stringify(store.sheets.AuditLog.rows).includes(user(A).pin_hash));
  store.sheets.Users.rows.find(r => r[0] === user(A).user_id)[H('Users').indexOf('phone')] = 890000001; // ชีตตัดเลข 0
  assert.strictEqual(code(call('auth.phoneSignup', { phone: A, pin: PIN, name: 'ซ้ำ' })), 'PHONE_TAKEN');
  assert.strictEqual(code(call('auth.phoneLogin', { phone: A, pin: PIN })), 'ok');
  consent(sA); let me = call('me.get', {}, sA).data;
  assert.strictEqual(me.method, 'phone'); assert.deepStrictEqual({ ...me.phone }, { number: A, verified: false }); assert.strictEqual(sandbox.dbAll_('Farmers').find(f => f.user_id === user(A).user_id).phone, A);
  assert.ok(!/k_[0-9a-f]{20}|"u_/.test(JSON.stringify(me)));
  // ผิด 5 → 15 นาที · ระหว่างล็อก PIN ถูกก็ไม่รับและไม่นับ · ครบ 10 → 24 ชั่วโมง
  const wrong = () => code(call('auth.phoneLogin', { phone: A, pin: '864209' })), mins = () => Math.round((Date.parse(user(A).pin_locked_until) - Date.now()) / 60000);
  assert.deepStrictEqual([1, 2, 3, 4, 5].map(wrong), ['PIN_WRONG', 'PIN_WRONG', 'PIN_WRONG', 'PIN_WRONG', 'PIN_LOCKED']); assert.strictEqual(mins(), 15);
  assert.strictEqual(code(call('auth.phoneLogin', { phone: A, pin: PIN })), 'PIN_LOCKED'); assert.strictEqual(user(A).pin_fails, 5);
  setU(A, { pin_locked_until: '2020-01-01T00:00:00.000Z' });
  assert.deepStrictEqual([6, 7, 8, 9, 10].map(wrong), ['PIN_WRONG', 'PIN_WRONG', 'PIN_WRONG', 'PIN_WRONG', 'PIN_LOCKED']); assert.strictEqual(mins(), 1440);
  setU(A, { pin_locked_until: '2020-01-01T00:00:00.000Z' });
  assert.strictEqual(wrong(), 'PIN_WRONG'); assert.strictEqual(code(call('auth.phoneLogin', { phone: A, pin: PIN })), 'ok'); assert.strictEqual(user(A).pin_fails, 0);
  assert.strictEqual(code(call('auth.phoneLogin', { phone: B, pin: PIN })), 'PIN_WRONG');
  // เจ้าหน้าที่: ค้นเบอร์ ออกรหัส ปลดเบอร์ · อำเภออื่นไม่ได้ · เข้าด้วยเบอร์ใช้เมนูไม่ได้
  const mkStaff = (sub, level, districts) => { const s = line(sub, sub); sandbox.dbInsert_('Staff', { email: sub, name: sub, level, districts, active: 'ใช่', user_id: sandbox.dbAll_('Users').find(u => u.line_user_id === sub).user_id }, 't'); return s; };
  const prov = mkStaff('Upv', 'จังหวัด', 'ทุกอำเภอ'), dist = mkStaff('Udt', 'อำเภอ', 'คลองขลุง');
  const fa = () => sandbox.dbAll_('Farmers').find(f => f.user_id === user(A).user_id);
  sandbox.dbUpdate_('Farmers', fa().farmer_id, { district: 'ลานกระบือ' }, 't');
  for (const a of ['phones.list', 'phones.verify', 'phones.resetCode']) { assert.strictEqual(code(call(a, { phone: A }, dist)), 'FORBIDDEN', a); assert.strictEqual(code(call(a, { phone: A }, sA)), 'STAFF_METHOD'); }
  assert.strictEqual(code(call('phones.release', { phone: A }, dist)), 'FORBIDDEN');
  assert.ok(!call('phones.list', {}, dist).data.items.some(x => x.phone === A)); assert.ok(call('phones.list', {}, prov).data.items.some(x => x.phone === A && !x.verified));
  assert.ok(!/k_[0-9a-f]{20}|"u_/.test(JSON.stringify(call('phones.list', {}, prov))));
  // ลืม PIN: รหัสใช้ได้ครั้งเดียว ปลดล็อก และตัดทุกเครื่องที่เข้าด้วยเบอร์
  setU(A, { pin_locked_until: new Date(Date.now() + 9e5).toISOString() });
  const rc = call('phones.resetCode', { phone: A }, prov).data.code; assert.match(rc, /^\d{8}$/); assert.ok(!JSON.stringify(store.sheets).includes(rc));
  assert.strictEqual(code(call('auth.phoneReset', { phone: A, code: '00000000', pin: '736251' })), 'CODE_INVALID');
  const sA2 = call('auth.phoneReset', { phone: A, code: rc.slice(0, 4) + ' ' + rc.slice(4), pin: '736251' }).data.session;
  assert.strictEqual(code(call('me.get', {}, sA)), 'AUTH_INVALID'); assert.ok(call('me.get', {}, sA2).ok);
  assert.strictEqual(code(call('auth.phoneReset', { phone: A, code: rc, pin: '736251' })), 'CODE_INVALID');
  const rc2 = call('phones.resetCode', { phone: A }, prov).data.code; setU(A, { reset_expires: '2020-01-01T00:00:00.000Z' });
  for (let i = 0; i < 5; i++) assert.strictEqual(code(call('auth.phoneReset', { phone: A, code: rc2, pin: '736251' })), 'CODE_INVALID');
  assert.strictEqual(code(call('auth.phoneReset', { phone: A, code: rc2, pin: '736251' })), 'TOO_MANY');
  // เปลี่ยน PIN: ต้องใส่ PIN เดิมเมื่อเข้าด้วยเบอร์
  assert.strictEqual(code(call('me.pinChange', { pin: '482915' }, sA2)), 'BAD_REQUEST'); assert.strictEqual(code(call('me.pinChange', { old_pin: '111222', pin: '482915' }, sA2)), 'PIN_WRONG');
  assert.strictEqual(call('me.pinChange', { old_pin: '736251', pin: '482915' }, sA2).data.relogin, true); assert.strictEqual(code(call('me.get', {}, sA2)), 'AUTH_INVALID');
  // ผูกเบอร์กับบัญชี LINE · ต้องเหลือ 1 ทาง · เลิกผูกแล้วบัตรของทางนั้นตาย
  const sL = line('Ulk1', 'ลุงไลน์'); consent(sL);
  assert.strictEqual(code(call('me.unlink', { method: 'line' }, sL)), 'LAST_LOGIN');
  assert.strictEqual(code(call('me.phoneSet', { phone: B, pin: '123456' }, sL)), 'PIN_WEAK'); assert.strictEqual(code(call('me.phoneSet', { phone: B, pin: PIN }, sL)), 'ok');
  const sB = call('auth.phoneLogin', { phone: B, pin: PIN }).data.session, fid = call('me.get', {}, sL).data.farmer.farmer_id;
  assert.strictEqual(call('me.get', {}, sB).data.farmer.farmer_id, fid, 'เข้าทางไหนก็บัญชีเดียวกัน'); assert.strictEqual(user(B).line_user_id, 'Ulk1');
  assert.strictEqual(call('me.pinChange', { pin: '482915' }, sL).data.relogin, false); assert.strictEqual(code(call('me.get', {}, sB)), 'AUTH_INVALID'); // ลืม PIN แต่มี LINE
  // เลิกผูก LINE จากทางเบอร์ แล้วผูกกลับ
  const sB2 = call('auth.phoneLogin', { phone: B, pin: '482915' }).data.session;
  assert.strictEqual(call('me.unlink', { method: 'line' }, sB2).data.relogin, false); assert.strictEqual(code(call('me.get', {}, sL)), 'AUTH_INVALID');
  assert.strictEqual(sandbox.dbAll_('Farmers').find(f => f.farmer_id === fid).line_user_id, '');
  goodToken('Ulk1', 'ลุงไลน์'); assert.ok(call('me.lineLink', { id_token: 'k1' }, sB2).ok); assert.strictEqual(sandbox.dbAll_('Farmers').find(f => f.farmer_id === fid).line_user_id, 'Ulk1');
  assert.strictEqual(call('me.get', {}, line('Ulk1', 'x')).data.farmer.farmer_id, fid);
  lineReply = { code: 400, body: { error: 'expired' } }; assert.strictEqual(code(call('me.lineLink', { id_token: 'expired' }, sB2)), 'LINE_INVALID');
  // เบอร์ของบัญชีอื่น: ว่าง = ย้ายได้เมื่อ PIN ถูก · มีแปลง = ปฏิเสธ ไม่มีอะไรเปลี่ยน
  const sC = call('auth.phoneSignup', { phone: C, pin: PIN, name: 'ว่าง' }).data.session, oldC = user(C).user_id, sM = line('Umv1', 'ย้าย'); consent(sM);
  assert.strictEqual(code(call('me.phoneSet', { phone: C, pin: PIN }, sM)), 'PHONE_TAKEN'); assert.strictEqual(code(call('me.phoneSet', { phone: C, pin: '482915', move: true }, sM)), 'PIN_WRONG'); assert.strictEqual(user(C).user_id, oldC);
  assert.ok(call('me.phoneSet', { phone: C, pin: PIN, move: true }, sM).ok); assert.notStrictEqual(user(C).user_id, oldC); assert.strictEqual(sandbox.dbAll_('Users').filter(u => u.phone === C).length, 1);
  assert.strictEqual(code(call('me.get', {}, sC)), 'AUTH_INVALID'); assert.strictEqual(code(call('auth.phoneLogin', { phone: C, pin: PIN })), 'ok');
  sandbox.dbInsert_('Plots', { plot_id: 'pl_ph', farmer_id: fa().farmer_id, district: 'ลานกระบือ' }, 't');
  const sN = line('Umv2', 'ย้าย2'), before = JSON.stringify(user(A)); assert.strictEqual(code(call('me.phoneSet', { phone: A, pin: '482915', move: true }, sN)), 'HAS_DATA'); assert.strictEqual(JSON.stringify(user(A)), before);
  const sA3 = call('auth.phoneLogin', { phone: A, pin: '482915' }).data.session; goodToken('Umv1', 'x'); assert.strictEqual(code(call('me.lineLink', { id_token: 'k2' }, sA3)), 'ok', 'LINE ของบัญชีว่างย้ายมาได้');
  assert.ok(call('me.unlink', { method: 'line' }, sA3).ok); goodToken('Ulk1', 'x'); sandbox.dbInsert_('Plots', { plot_id: 'pl_ph2', farmer_id: fid }, 't'); assert.strictEqual(code(call('me.lineLink', { id_token: 'k3' }, sA3)), 'HAS_DATA');
  // เจ้าหน้าที่ผูกเบอร์ได้ แต่เข้าด้วยเบอร์แล้วไม่ได้สิทธิ์ และเลิกผูก LINE ไม่ได้
  assert.ok(call('me.phoneSet', { phone: '0890000004', pin: PIN }, prov).ok); const sSt = call('auth.phoneLogin', { phone: '0890000004', pin: PIN }).data.session;
  me = call('me.get', {}, sSt).data; assert.strictEqual(me.staff, null); assert.strictEqual(me.staff_blocked, true); assert.strictEqual(code(call('providers.list', {}, sSt)), 'STAFF_METHOD'); assert.strictEqual(code(call('staff.bind', { code: 'ABCD2345' }, sSt)), 'STAFF_METHOD');
  assert.strictEqual(code(call('me.unlink', { method: 'line' }, prov)), 'BAD_STATE');
  // เพดานคำขอ 3 → 10 หลังยืนยัน · ยืนยันอัตโนมัติเมื่องานเสร็จ
  const lim = s => sandbox.pendingLimit_({ userId: user(s).user_id }); assert.strictEqual(lim(A), 3); assert.strictEqual(lim(B), 10, 'ผูก LINE แล้วใช้เพดานปกติ');
  assert.ok(call('phones.verify', { phone: A }, prov).ok); assert.strictEqual(lim(A), 10); assert.strictEqual(user(A).phone_verified_by, 'Upv'); setU(A, { phone_verified_at: '', phone_verified_by: '' });
  // ASP นำเข้าจากไฟล์: เบอร์ตรงกันไม่ได้สิทธิ์ ต้องใช้รหัส · รหัสใช้ครั้งเดียว
  const D = '0890000005'; sandbox.dbInsert_('Providers', { provider_id: 'p_ph', name: 'ร้านไถ', phone: D, districts: 'คลองขลุง', status: 'ใช้งาน' }, 't');
  const sD = call('auth.phoneSignup', { phone: D, pin: PIN, name: 'ช่างไถ' }).data.session; consent(sD); assert.strictEqual(call('me.get', {}, sD).data.provider, null);
  const bc = call('providers.bindCode', { provider_id: 'p_ph' }, dist).data.code; assert.match(bc, /^\d{8}$/);
  assert.strictEqual(code(call('provider.bind', { code: bc }, sD)), 'CONSENT_REQUIRED'); assert.strictEqual(code(call('provider.bind', { code: '11111111', accept: true, version: AV }, sD)), 'CODE_INVALID');
  assert.ok(call('provider.bind', { code: bc, accept: true, version: AV }, sD).ok); assert.strictEqual(call('me.get', {}, sD).data.provider.provider_id, 'p_ph'); assert.ok(user(D).phone_verified_at);
  assert.strictEqual(code(call('provider.bind', { code: bc, accept: true, version: AV }, sA3)), 'CODE_INVALID'); assert.strictEqual(code(call('providers.bindCode', { provider_id: 'p_ph' }, dist)), 'BAD_STATE');
  const addJob = (id, o) => sandbox.dbInsert_('Jobs', Object.assign({ job_id: id, farmer_id: fa().farmer_id, provider_id: 'p_ph', status: 'กำลังทำ', channel: 'ระบบ', booked_by: 'เอง', agreed_total: 100 }, o), 't');
  addJob('j_ph1', { status: 'รอตอบ' }); let j = call('jobs.aspGet', { job_id: 'j_ph1' }, sD).data; assert.strictEqual((j.job || j).contact_unverified, true); assert.ok(!JSON.stringify(j).includes(A), 'ยังไม่เห็นเบอร์ก่อนยืนยันจ้าง');
  addJob('j_ph2', {}); assert.ok(call('jobs.finish', { job_id: 'j_ph2' }, sD).ok); assert.strictEqual(user(A).phone_verified_by, 'งานเสร็จครั้งแรก');
  // ปลดเบอร์: บัญชีเดิมเข้าไม่ได้ ข้อมูลไม่ตกถึงคนสมัครใหม่
  const oldA = user(A).user_id; assert.ok(call('phones.release', { phone: A }, prov).ok); assert.strictEqual(user(A), undefined); assert.strictEqual(code(call('me.get', {}, sA3)), 'AUTH_INVALID');
  assert.strictEqual(sandbox.dbAll_('Farmers').find(f => f.user_id === oldA).phone, '');
  const sNew = call('auth.phoneSignup', { phone: A, pin: '482915', name: 'เจ้าของจริง' }).data.session; assert.strictEqual(call('me.get', {}, sNew).data.farmer, null);
  assert.ok(store.sheets.AuditLog.rows.some(r => r[4] === 'release_phone')); assert.ok(![A, B, C, D].some(p => JSON.stringify(store.sheets.AuditLog.rows).includes(p)), 'AuditLog ไม่มีเบอร์');
  // ไม่ยอมรับความยินยอม = ลบบัญชีที่เพิ่งสมัคร · ยังไม่รัน setupSystem = บอกว่ายังไม่พร้อม
  assert.ok(call('me.consent', { accept: false }, sNew).ok); assert.strictEqual(user(A), undefined);
  delete props.PIN_KEY; assert.strictEqual(code(call('auth.phoneSignup', { phone: A, pin: PIN, name: 'ทดสอบ' })), 'AUTH_NOT_READY'); props.PIN_KEY = 'test-key';
  // setupSystem: กุญแจ PIN สร้างครั้งเดียว ไม่เขียนทับ และบันทึกผลไม่มีกุญแจหรือเบอร์
  vm.runInContext(fs.readFileSync(path.join(dir, 'Setup.gs'), 'utf8'), sandbox);
  const fp = { PHONE_TESTERS: '0890000001, x ,0890000002' }, fake = { getProperty: k => fp[k] || null, setProperty: (k, v) => { fp[k] = v; } }, lg = [];
  sandbox.ensurePhoneSetup_(fake, lg); const key1 = fp.PIN_KEY; assert.match(key1, /^[0-9a-f]{64}$/); sandbox.ensurePhoneSetup_(fake, lg); assert.strictEqual(fp.PIN_KEY, key1);
  assert.ok(lg.join().includes('2 เบอร์')); assert.ok(!lg.join().includes(key1) && !lg.join().includes('0890000001'));
  // วันที่ที่ชีตแปลงชนิดอ่านกลับเป็นข้อความเดิม
  assert.strictEqual(sandbox.readCell_('wanted_date', new Date('2026-12-24T00:00:00+07:00')), '2026-12-24'); assert.strictEqual(sandbox.readCell_('plant_month', new Date('2026-10-01T00:00:00+07:00')), '2026-10');
}

// ---------- ขั้น 4.3 เข้าด้วย Gmail ----------
{
  const crypto = require('crypto'), GID = 'test-1.apps.googleusercontent.com', b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const pair = () => crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), k1 = pair(), k2 = pair(), jwk = (k, kid) => ({ kid, kty: 'RSA', alg: 'RS256', use: 'sig', ...k.publicKey.export({ format: 'jwk' }) });
  const now = () => Math.floor(Date.now() / 1000);
  let seq = 0; const G100 = '108234567890123456789', G200 = '108234567890123456700'; // ยาว 21 หลักเหมือนของจริง ชีตต้องไม่ปัดเลข
  const tok = (o = {}, key = k1, head = {}) => { const h = b64({ alg: 'RS256', kid: 'g1', typ: 'JWT', ...head }), p = b64({ iss: 'https://accounts.google.com', aud: GID, sub: G100, email: 'one@example.com', email_verified: true, name: 'สมศรี ทดสอบ', exp: now() + 3000, jti: String(++seq), ...o }); return h + '.' + p + '.' + crypto.sign('sha256', Buffer.from(h + '.' + p), key.privateKey).toString('base64url'); };
  const call = (action, payload, session) => post({ action, payload, session }), code = r => r.ok ? 'ok' : r.error.code, login = (o, k, h) => call('auth.google', { id_token: tok(o, k, h) });
  const users = () => sandbox.dbAll_('Users'), bySub = s => users().filter(u => u.google_sub === s)[0], V1 = vm.runInContext('CONSENT_VERSION', sandbox);
  assert.strictEqual(code(login()), 'AUTH_NOT_READY');
  props.GOOGLE_CLIENT_ID = GID; props.GOOGLE_TESTERS = 'One@Example.com, two@example.com,three@example.com';
  assert.strictEqual(code(login()), 'GOOGLE_BUSY');            // ขอกุญแจ Google ไม่ได้ ต้องไม่ปล่อยผ่าน
  googleKeys = [jwk(k1, 'g1')];
  const before = users().length;
  // โทเค็นที่ต้องไม่ผ่าน
  assert.strictEqual(code(login({}, k2)), 'GOOGLE_INVALID');   // ลายเซ็นคนอื่น
  { const t = tok().split('.'); t[1] = b64({ iss: 'https://accounts.google.com', aud: GID, sub: 'g999', email: 'one@example.com', email_verified: true, exp: now() + 3000 }); assert.strictEqual(code(call('auth.google', { id_token: t.join('.') })), 'GOOGLE_INVALID'); }
  for (const bad of [{ aud: 'other.apps.googleusercontent.com' }, { iss: 'https://evil.example' }, { exp: now() - 10 }, { exp: undefined }, { email_verified: false }, { sub: '' }]) assert.strictEqual(code(login(bad)), 'GOOGLE_INVALID', JSON.stringify(bad));
  assert.strictEqual(code(login({}, k1, { alg: 'none' })), 'GOOGLE_INVALID'); assert.strictEqual(code(login({}, k1, { alg: 'HS256' })), 'GOOGLE_INVALID');
  for (const junk of ['', 'a.b', 'a.b.c', null, 5, {}, tok().split('.').slice(0, 2).join('.') + '.']) assert.notStrictEqual(code(call('auth.google', { id_token: junk })), 'ok');
  assert.strictEqual(code(login({ email: 'stranger@example.com' })), 'GOOGLE_NOT_OPEN'); assert.strictEqual(users().length, before);
  // เข้าครั้งแรกสร้างบัญชี ครั้งต่อไปบัญชีเดิม แม้เปลี่ยนอีเมล · โทเค็นใช้ได้ครั้งเดียว
  const t1 = tok(); const r1 = call('auth.google', { id_token: t1 }); assert.ok(r1.ok, JSON.stringify(r1)); assert.strictEqual(code(call('auth.google', { id_token: t1 })), 'GOOGLE_INVALID');
  const u1 = bySub(G100); assert.strictEqual(u1.name, 'สมศรี ทดสอบ'); assert.strictEqual(u1.google_email, 'one@example.com');
  assert.ok(login({ email: 'two@example.com' }).ok); assert.strictEqual(users().length, before + 1); assert.strictEqual(bySub(G100).google_email, 'two@example.com');
  const s1 = r1.data.session, me1 = call('me.get', {}, s1).data; assert.strictEqual(me1.method, 'google'); assert.deepStrictEqual({ ...me1.google }, { email: 'two@example.com' }); assert.ok(!JSON.stringify(me1).includes(G100));
  // สองบัญชีที่ต่างกันเฉพาะเลขท้าย ต้องเป็นคนละคน
  { const x = login({ sub: '108234567890123456790', email: 'three@example.com' }); assert.ok(x.ok); assert.strictEqual(users().length, before + 2); assert.strictEqual(bySub(G100).google_email, 'two@example.com'); assert.ok(call('me.consent', { accept: false }, x.data.session).ok); assert.strictEqual(users().length, before + 1); }
  // กุญแจ Google หมุนเวียน: ขอชุดใหม่ แต่ไม่ขอซ้ำถี่เมื่อเจอเลขกุญแจมั่ว
  googleKeys = [jwk(k1, 'g1'), jwk(k2, 'g2')]; const n0 = fetchCalls.length; assert.strictEqual(code(login({}, k2, { kid: 'g2' })), 'GOOGLE_INVALID'); assert.strictEqual(fetchCalls.length, n0);
  { const c = JSON.parse(cacheStore.google_keys); c.at -= 600000; cacheStore.google_keys = JSON.stringify(c); } assert.ok(login({}, k2, { kid: 'g2' }).ok);
  // ผูกกับบัญชี LINE เดิม: Gmail มีบัญชีว่าง → ย้าย · มีข้อมูล → ไม่รวม
  goodToken('Ugm1', 'คนไลน์'); const sL = call('auth.line', { id_token: 'gm1' }).data.session; assert.ok(call('me.consent', { accept: true, version: V1 }, sL).ok);
  const link = (o, s) => call('me.googleLink', { id_token: tok(o) }, s);
  assert.notStrictEqual(code(link({}, undefined)), 'ok');
  assert.ok(link({ email: 'one@example.com' }, sL).ok); const uL = users().filter(u => u.line_user_id === 'Ugm1')[0]; assert.strictEqual(uL.google_sub, G100); assert.strictEqual(users().filter(u => u.google_sub === G100).length, 1);
  assert.strictEqual(code(call('me.get', {}, s1)), 'AUTH_INVALID');  // บัญชีว่างเดิมไม่เหลือทางเข้า บัตรถูกตัด
  assert.ok(link({ email: 'one@example.com' }, sL).ok); assert.strictEqual(code(link({ sub: G200, email: 'three@example.com' }, sL)), 'BAD_STATE');
  const sG = login().data.session; assert.strictEqual(call('me.get', {}, sG).data.farmer.farmer_id, call('me.get', {}, sL).data.farmer.farmer_id);
  assert.strictEqual(code(link({ email: 'stranger@example.com' }, sL)), 'GOOGLE_NOT_OPEN'); assert.strictEqual(code(call('me.googleLink', { id_token: tok({}, k2) }, sL)), 'GOOGLE_INVALID'); assert.ok(call('me.get', {}, sL).ok);
  goodToken('Ugm2', 'คนไลน์สอง'); const sL2 = call('auth.line', { id_token: 'gm2' }).data.session; call('me.consent', { accept: true, version: V1 }, sL2);
  sandbox.dbInsert_('Plots', { plot_id: 'pl_gm', farmer_id: call('me.get', {}, sL).data.farmer.farmer_id }, 't'); assert.strictEqual(code(link({ email: 'one@example.com' }, sL2)), 'HAS_DATA');
  // เจ้าหน้าที่: Gmail เข้าเมนูเจ้าหน้าที่ได้ และต้องเหลือ LINE หรือ Gmail
  sandbox.dbInsert_('Staff', { email: 'st-gm', name: 'จนท. จีเมล', level: 'จังหวัด', districts: 'ทุกอำเภอ', active: 'ใช่', user_id: uL.user_id }, 't');
  const sG2 = login().data.session; assert.strictEqual(call('me.get', {}, sG2).data.staff.level, 'จังหวัด'); assert.ok(call('phones.list', {}, sG2).ok);
  const off = (m, s) => call('me.unlink', { method: m }, s);
  sandbox.dbUpdate_('Users', uL.user_id, { phone: '0890000006', pin_hash: 'k_x' }, 't');
  assert.ok(off('line', sG2).ok); assert.strictEqual(code(off('google', sG2)), 'BAD_STATE'); assert.ok(off('phone', sG2).ok); assert.strictEqual(code(off('google', sG2)), 'LAST_LOGIN');
  // เลิกผูก Gmail ของคนทั่วไป: บัตรที่เข้าด้วย Gmail ถูกตัด บัญชียังอยู่
  assert.ok(link({ sub: G200, email: 'three@example.com' }, sL2).ok); const sG3 = login({ sub: G200, email: 'three@example.com' }).data.session;
  assert.strictEqual(off('google', sL2).data.relogin, false); assert.strictEqual(code(call('me.get', {}, sG3)), 'AUTH_INVALID'); assert.ok(call('me.get', {}, sL2).ok); assert.strictEqual(bySub(G200), undefined);
  sandbox.dbUpdate_('Users', uL.user_id, { status: 'ระงับ' }, 't'); assert.strictEqual(code(login()), 'SUSPENDED');
  // AuditLog และบันทึกผลติดตั้งไม่มีอีเมลหรือรหัสบัญชี Google
  const al = JSON.stringify(store.sheets.AuditLog.rows || sandbox.dbAll_('AuditLog')); assert.ok(!al.includes('one@example.com') && !al.includes(G100));
  const lg = []; sandbox.ensureGoogleSetup_({ getProperty: k => props[k] || null }, lg); assert.ok(lg.join().includes('3 อีเมล') && lg.join().includes('พร้อม')); assert.ok(!/example\.com/.test(lg.join()));
  const lg2 = []; sandbox.ensureGoogleSetup_({ getProperty: k => k === 'GOOGLE_CLIENT_ID' ? 'ผิด' : null }, lg2); assert.ok(lg2.join().includes('ไม่ถูกรูปแบบ'));
}

console.log('ผ่านทั้งหมด: โครงสร้าง 15 แผ่นงาน, บัญชีกลาง, บัตรผ่าน, ย้ายบัญชี, API, สิทธิ์, AuditLog, ตรวจ LINE token, ความยินยอม PDPA, ผูกบัญชีเจ้าหน้าที่, นำเข้า ASP, สมัครเอง, ค้นหา, ความเป็นส่วนตัวของเบอร์');
