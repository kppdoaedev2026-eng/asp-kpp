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
sandbox.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => k === 'SHEET_ID' ? 'x' : null }) };
sandbox.SpreadsheetApp = { openById: () => ({ getSheetByName: (n) => store.sheets[n] }) };
sandbox.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
sandbox.Utilities = { getUuid: () => 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' };
sandbox.ContentService = { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ getContent: () => t, setMimeType() { return this; } }) };

for (const f of ['Schema.gs', 'Audit.gs', 'Api.gs']) vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), sandbox, { filename: f });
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
assert.strictEqual(get({}).data.version, '0.3');                       // ไม่ระบุ action = ping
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
console.log('ผ่านทั้งหมด: โครงสร้าง 12 แผ่นงาน, API, สิทธิ์, AuditLog');
