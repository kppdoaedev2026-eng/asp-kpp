// ตรวจกระดิ่งและหน้าแจ้งเตือนฝั่งหน้าเว็บ รัน: node web/test/notes.test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const load = (w, f) => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), w, { filename: f });
const settle = () => new Promise(r => setImmediate(() => setImmediate(r)));

function boot() {
  const t = { timers: new Map(), calls: [], reply: () => Promise.resolve({ unread: 0 }), n: 0, on: {} };
  const document = { visibilityState: 'visible', addEventListener: (e, f) => { t.on[e] = f; } };
  const w = { document, setTimeout: (f, ms) => { t.timers.set(++t.n, { f, ms }); return t.n; }, clearTimeout: id => t.timers.delete(id), Date, Math, Promise, String, Number, Array, Object };
  w.window = w; vm.createContext(w); load(w, 'notes.js');
  t.N = w.ASP_NOTES; t.doc = document; t.call = (a, p, o) => { t.calls.push([a, p, o]); return t.reply(a, p); };
  t.tick = async () => { const [id, x] = [...t.timers][0]; t.timers.delete(id); x.f(); await settle(); return x.ms; };
  t.see = async v => { document.visibilityState = v ? 'visible' : 'hidden'; t.on.visibilitychange(); await settle(); };
  return t;
}
const bell = () => ({ attrs: {}, innerHTML: '', setAttribute(k, v) { this.attrs[k] = v; } });

(async () => {
  // ถามทุก 60 วินาที แบบเงียบ และบอกตัวเลขที่เปลี่ยน
  let t = boot(), seen = []; t.N.onChange(n => seen.push(n)); t.N.start(t.call, 2); assert.deepStrictEqual(seen, [2]); assert.strictEqual(t.calls.length, 0);
  t.reply = () => Promise.resolve({ unread: 3 }); assert.strictEqual(await t.tick(), 60000);
  assert.strictEqual(t.calls[0][0], 'notes.count'); assert.strictEqual(t.calls[0][2].quiet, true); assert.deepStrictEqual(seen, [2, 3]); assert.strictEqual(t.timers.size, 1);
  // พับจอไม่ถาม กลับมาถามทันที
  await t.see(false); assert.strictEqual(t.timers.size, 0); assert.strictEqual(t.calls.length, 1); await t.see(true); assert.strictEqual(t.calls.length, 2); assert.strictEqual(t.timers.size, 1);
  // สัญญาณหลุด: เงียบ ตัวเลขเดิม ถามต่อ
  t.reply = () => Promise.reject(new Error('net')); await t.tick(); assert.strictEqual(seen[seen.length - 1], 3); assert.strictEqual(t.timers.size, 1);
  // บัตรหมดอายุ: หยุดถาม ไม่พาออกจากหน้า
  t.reply = () => Promise.reject(Object.assign(new Error('x'), { code: 'AUTH_INVALID' })); await t.tick(); assert.strictEqual(t.timers.size, 0); const c = t.calls.length; await t.see(true); assert.strictEqual(t.calls.length, c);
  // ออกจากระบบแล้วหยุด คำตอบที่มาช้าไม่ถูกนำมาใช้
  t = boot(); let late; t.reply = () => new Promise(r => { late = r; }); t.N.start(t.call, 1); seen = []; t.N.onChange(n => seen.push(n)); await t.tick(); t.N.stop(); late({ unread: 9 }); await settle();
  assert.ok(!seen.includes(9)); assert.strictEqual(t.timers.size, 0); await t.see(false); await t.see(true); assert.strictEqual(t.calls.length, 1);
  // เริ่มซ้ำ มีตัวจับเวลาชุดเดียว
  t.N.start(t.call, 0); t.N.start(t.call, 0); assert.strictEqual(t.timers.size, 1);

  // กระดิ่ง
  const b = bell(); t.N.start(t.call, 3); t.N.bell(b); assert.strictEqual(b.attrs['aria-label'], 'แจ้งเตือน ยังไม่อ่าน 3 รายการ'); assert.ok(b.innerHTML.includes('>3<'));
  t.N.start(t.call, 120); t.N.bell(b); assert.ok(b.innerHTML.includes('99+')); t.N.start(t.call, 0); t.N.bell(b); assert.strictEqual(b.attrs['aria-label'], 'แจ้งเตือน ไม่มีรายการใหม่'); assert.ok(!b.innerHTML.includes('bell-n'));

  // ลิงก์: รับเฉพาะหน้าที่รู้จัก
  for (const ok of ['jobs/j_1', 'inbox/j-2', 'staff/issues', 'account', 'jobs']) assert.strictEqual(t.N.link(ok), '#' + ok);
  for (const bad of ['', null, 'javascript:alert(1)', 'https://evil.example', '//evil', 'jobs/"onclick=', 'jobs/a/b', 'home', 'jobsx/1']) assert.strictEqual(t.N.link(bad), '', String(bad));
  // รายการ: escape และบอกว่าใหม่ด้วยคำ
  const h = t.N.item({ id: '"><b>', title: '<img src=x>', body: 'a & <i>', link: 'jobs/1', created_at: new Date().toISOString(), unread: true });
  assert.ok(!/<img|<i>|"><b>/.test(h)); assert.ok(h.includes('ใหม่') && h.includes('href="#jobs/1"')); assert.ok(!t.N.item({ id: 'a', title: 't', body: '', link: 'x:y', created_at: '', unread: false }).includes('href'));
  // เวลา
  const now = new Date(2027, 0, 5, 14, 0), ago = m => t.N.when(new Date(now - m * 60000).toISOString(), now);
  assert.strictEqual(ago(0), 'เมื่อสักครู่'); assert.strictEqual(ago(5), '5 นาทีที่แล้ว'); assert.strictEqual(ago(180), '3 ชั่วโมงที่แล้ว'); assert.strictEqual(ago(60 * 20), 'เมื่อวาน'); assert.strictEqual(ago(60 * 48), '3 ม.ค.'); assert.strictEqual(ago(60 * 24 * 10), '26 ธ.ค. 2569'); assert.strictEqual(t.N.when('', now), '');

  // api.js: quiet แล้วบัตรหมดอายุ ไม่เรียก rejected
  const rej = [], w = { ASP_CONFIG: { API_URL: 'https://api' }, ASP_AUTH: { session: () => 's', rejected: s => rej.push(s) }, fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: false, error: { code: 'AUTH_INVALID', message: 'x' } }) }), setTimeout, clearTimeout, AbortController, JSON, Promise, Error, TypeError };
  w.window = w; vm.createContext(w); load(w, 'api.js');
  await assert.rejects(w.ASP_API.call('notes.count', {}, { quiet: true }), e => e.code === 'AUTH_INVALID'); assert.strictEqual(rej.length, 0);
  await assert.rejects(w.ASP_API.call('jobs.mine')); assert.strictEqual(rej.length, 1);
  console.log('ผ่านทั้งหมด: กระดิ่ง การถามจำนวน ลิงก์ เวลา และบัตรหมดอายุแบบเงียบ');
})().catch(e => { console.error(e); process.exit(1); });

// ปุ่มเบอร์โทร: เปิดให้ทุกคนด้วยค่า PHONE_OPEN เท่านั้น
{
  const vis = (cfg, hash, flag) => { const w = { ASP_CONFIG: cfg, location: { hash }, localStorage: { getItem: () => flag || null, setItem() {} }, addEventListener() {} }; w.window = w; vm.createContext(w); load(w, 'phone.js'); return w.ASP_PHONE.visible(); };
  assert.strictEqual(vis({ PHONE_OPEN: false }, ''), false); assert.strictEqual(vis({}, ''), false); assert.strictEqual(vis({ PHONE_OPEN: true }, ''), true); assert.strictEqual(vis({ PHONE_OPEN: false }, '#phone'), true); assert.strictEqual(vis({}, '', '1'), true);
  const c = { window: {} }; vm.createContext(c); load(c, 'config.js'); assert.strictEqual(c.window.ASP_CONFIG.PHONE_OPEN, false, 'ยังไม่เปิดให้ทุกคนจนกว่าเจ้าของสั่ง');
}
