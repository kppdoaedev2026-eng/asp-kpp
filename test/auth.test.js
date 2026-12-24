// ตรวจการเข้าสู่ระบบฝั่งหน้าเว็บ (จำลองเบราว์เซอร์และ LIFF) รัน: node web/test/auth.test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const jwt = (exp) => 'h.' + Buffer.from(JSON.stringify({ exp })).toString('base64url') + '.s';
const soon = () => jwt(Math.floor(Date.now() / 1000) + 3600);

// o = {stored, storageBroken, inClient, lineLoggedIn, idToken, hash, search, reply(body)}
function boot(o) {
  const log = { sdk: 0, requests: [], login: [], liffLogout: 0, replaced: [] };
  const mem = {}; if (o.stored) mem['asp-session'] = o.stored;
  const storage = (m) => ({ getItem: k => { if (o.storageBroken) throw new Error('blocked'); return k in m ? m[k] : null; }, setItem: (k, v) => { if (o.storageBroken) throw new Error('blocked'); m[k] = String(v); }, removeItem: k => { if (o.storageBroken) throw new Error('blocked'); delete m[k]; } });
  const smem = o.sessionMem || {};
  const location = { origin: 'https://x.io', pathname: '/asp-kpp/', hash: o.hash || '', search: o.search || '', reload() {} };
  let logged = !!o.lineLoggedIn;
  const liff = { init: () => Promise.resolve(), isInClient: () => !!o.inClient, isLoggedIn: () => logged, getIDToken: () => o.idToken === undefined ? soon() : o.idToken, login: (a) => { log.login.push(a); }, logout: () => { logged = false; log.liffLogout++; } };
  const w = { ASP_CONFIG: { LIFF_ID: 'L', API_URL: 'https://api' }, localStorage: storage(mem), sessionStorage: storage(smem), location, navigator: { userAgent: o.inClient ? 'Line/13' : 'Chrome' },
    history: { replaceState: (a, b, u) => { log.replaced.push(u); } }, setTimeout, clearTimeout, atob, Date, JSON, Promise, Error, TypeError, console, AbortController, URLSearchParams,
    document: { createElement: () => ({}), head: { appendChild: (s) => { log.sdk++; w.liff = liff; setTimeout(() => s.onload(), 0); } } },
    fetch: (u, q) => { const b = JSON.parse(q.body); log.requests.push(b); return Promise.resolve({ ok: true, json: () => Promise.resolve(o.reply ? o.reply(b) : { ok: true, data: b.action === 'auth.line' ? { session: 's_new', expires_at: 'x' } : {} }) }); } };
  w.window = w; vm.createContext(w);
  for (const f of ['api.js', 'auth.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), w, { filename: f });
  return { w, log, mem, smem, A: w.ASP_AUTH, API: w.ASP_API };
}
const code = (p) => p.then(() => null, e => e.code || e.message);

(async () => {
  // มีบัตรอยู่แล้ว → ไม่โหลด LIFF และแนบบัตรทุกคำขอ
  let t = boot({ stored: 's_old' });
  assert.strictEqual((await t.A.start()).loggedIn, true); assert.strictEqual(t.log.sdk, 0);
  await t.API.call('me.get'); assert.strictEqual(t.log.requests[0].session, 's_old'); assert.ok(!('idToken' in t.log.requests[0]));

  // เปิดครั้งแรกในเบราว์เซอร์ → ไม่โหลด LIFF รอให้กดปุ่ม
  t = boot({}); assert.strictEqual((await t.A.start()).loggedIn, false); assert.strictEqual(t.log.sdk, 0); assert.strictEqual(t.log.requests.length, 0);

  // กดปุ่ม → ไป LINE และจำหน้าปลายทาง
  t = boot({ hash: '#inbox/j1' }); await t.A.login(); assert.strictEqual(t.log.login.length, 1); assert.strictEqual(t.log.login[0].redirectUri, 'https://x.io/asp-kpp/');
  const smem = t.smem;
  // กลับจาก LINE → แลกบัตรครั้งเดียว ล้างโทเค็น LINE กลับหน้าเดิม
  t = boot({ search: '?code=a&state=b&liffClientId=1', lineLoggedIn: true, sessionMem: smem });
  assert.strictEqual((await t.A.start()).loggedIn, true);
  assert.strictEqual(t.log.requests.filter(r => r.action === 'auth.line').length, 1); assert.strictEqual(t.mem['asp-session'], 's_new'); assert.strictEqual(t.log.liffLogout, 1);
  assert.strictEqual(t.log.replaced.pop(), '/asp-kpp/#inbox/j1');
  await t.API.call('me.get'); assert.strictEqual(t.log.requests.pop().session, 's_new');

  // ผู้ใช้กดยกเลิกที่ LINE → กลับมาหน้าเข้าสู่ระบบ ไม่เด้งไป LINE เอง
  t = boot({ search: '?error=access_denied&state=b' }); assert.strictEqual((await t.A.start()).loggedIn, false); assert.strictEqual(t.log.login.length, 0);

  // เปิดในแอป LINE → เข้าอัตโนมัติ ไม่ logout ของแอป และไม่แตะ URL ที่ปุ่มในแชตส่งมา
  t = boot({ inClient: true, lineLoggedIn: true, hash: '#jobs' }); assert.strictEqual((await t.A.start()).loggedIn, true); assert.strictEqual(t.log.liffLogout, 0); assert.strictEqual(t.mem['asp-session'], 's_new'); assert.strictEqual(t.log.replaced.length, 0);

  // ปุ่มในแชต LINE เปิดด้วย liff.state นอกแอป → ให้ LIFF พาไปหน้าที่ถูก
  t = boot({ search: '?liff.state=%23jobs', stored: 's_old' }); assert.strictEqual((await t.A.start()).loggedIn, true); assert.strictEqual(t.log.replaced.pop(), '/asp-kpp/#jobs'); assert.strictEqual(t.log.sdk, 0);
  t = boot({ search: '?liff.state=%2F%2Fevil.com', stored: 's_old' }); await t.A.start(); assert.ok(!t.log.replaced.some(u => /evil/.test(u)));

  // โทเค็น LINE ที่ค้างหมดอายุ → ไม่ส่งไปหลังบ้าน ให้กดเข้าใหม่ ไม่วน
  t = boot({ search: '?code=a&state=b', lineLoggedIn: true, idToken: jwt(1) }); assert.strictEqual((await t.A.start()).loggedIn, false); assert.strictEqual(t.log.requests.length, 0); assert.strictEqual(t.log.login.length, 0); assert.strictEqual(t.log.liffLogout, 1);

  // เบราว์เซอร์ไม่ให้เก็บข้อมูล → ยังใช้ได้จนปิดหน้า
  t = boot({ storageBroken: true, search: '?code=a&state=b', lineLoggedIn: true }); assert.strictEqual((await t.A.start()).loggedIn, true); assert.strictEqual(t.A.session(), 's_new'); await t.API.call('me.get'); assert.strictEqual(t.log.requests.pop().session, 's_new');

  // บัตรหมดอายุระหว่างใช้ → ล้างบัตร แจ้งหน้าเว็บ ไม่เด้งไป LINE เอง
  t = boot({ stored: 's_old', reply: () => ({ ok: false, error: { code: 'AUTH_INVALID', message: 'หมดเวลา' } }) }); let told = 0; t.A.onExpired(() => told++);
  assert.strictEqual(await code(t.API.call('jobs.mine')), 'AUTH_INVALID'); assert.strictEqual(t.A.session(), null); assert.ok(!('asp-session' in t.mem)); assert.strictEqual(told, 1); assert.strictEqual(t.log.login.length, 0);
  // หลังบ้านขัดข้องชั่วคราว → ต้องไม่ล้างบัตร
  t = boot({ stored: 's_old', reply: () => ({ ok: false, error: { code: 'ERROR', message: 'ขัดข้อง' } }) }); await code(t.API.call('me.get')); assert.strictEqual(t.A.session(), 's_old');

  // ออกจากระบบ: ล้างบัตรในเครื่องแม้ไม่มีสัญญาณ · ทุกเครื่องต้องสำเร็จที่หลังบ้านก่อน
  t = boot({ stored: 's_old' }); await t.A.logout(false); assert.strictEqual(t.log.requests[0].action, 'auth.logout'); assert.strictEqual(t.log.requests[0].session, 's_old'); assert.strictEqual(t.A.session(), null);
  t = boot({ stored: 's_old' }); t.w.fetch = () => Promise.reject(new TypeError('net')); await t.A.logout(false); assert.strictEqual(t.A.session(), null);
  t = boot({ stored: 's_old' }); t.w.fetch = () => Promise.reject(new TypeError('net')); assert.ok(await code(t.A.logout(true))); assert.strictEqual(t.A.session(), 's_old');
  // ออกแล้วเปิดในแอป LINE ต้องไม่เข้าให้เองทันที จนกว่าจะกดปุ่ม
  t = boot({ inClient: true, lineLoggedIn: true, stored: 's_old' }); await t.A.logout(false); assert.strictEqual((await t.A.start()).loggedIn, false); assert.strictEqual((await t.A.login()).loggedIn, true);
  // เบอร์ + PIN: ไม่แนบบัตรเก่า ไม่โหลด LIFF ได้บัตรใหม่ · PIN ผิดไม่มีบัตร
  t = boot({ stored: 's_old', reply: b => ({ ok: true, data: { session: 's_ph' } }) }); await t.A.phone('auth.phoneLogin', { phone: '0890000001', pin: '258036' }); assert.strictEqual(t.log.requests[0].session, undefined); assert.strictEqual(t.A.session(), 's_ph'); assert.strictEqual(t.log.sdk, 0);
  t = boot({ reply: () => ({ ok: false, error: { code: 'PIN_WRONG', message: 'ผิด' } }) }); assert.strictEqual(await code(t.A.phone('auth.phoneLogin', {})), 'PIN_WRONG'); assert.strictEqual(t.A.session(), null);
  // ผูก LINE: ไป LINE แล้วกลับมาผูกกับบัญชีเดิม ไม่ออกบัตรใหม่ · ยกเลิกหรือผูกไม่ได้ ยังอยู่ในบัญชีเดิม · ไม่ได้กดผูกเอง ไม่ผูก
  t = boot({ stored: 's_ph' }); assert.strictEqual((await t.A.linkLine()).leaving, true); const lk = { ...t.smem };
  t = boot({ stored: 's_ph', search: '?code=a&state=b', lineLoggedIn: true, sessionMem: { ...lk } }); assert.strictEqual((await t.A.start()).loggedIn, true); assert.deepStrictEqual(t.log.requests.map(r => r.action + r.session), ['me.lineLinks_ph']); assert.strictEqual(t.log.replaced.pop(), '/asp-kpp/#account'); assert.match(t.A.note(), /ผูก LINE แล้ว/); assert.strictEqual(t.A.note(), null);
  t = boot({ stored: 's_ph', search: '?error=access_denied&state=b', sessionMem: { ...lk } }); assert.strictEqual((await t.A.start()).loggedIn, true); assert.strictEqual(t.log.requests.length, 0); assert.match(t.A.note(), /ยังไม่ได้ผูก/);
  t = boot({ stored: 's_ph', search: '?code=a&state=b', lineLoggedIn: true, sessionMem: { ...lk }, reply: () => ({ ok: false, error: { code: 'HAS_DATA', message: 'มีข้อมูล' } }) }); await t.A.start(); assert.strictEqual(t.A.session(), 's_ph'); assert.strictEqual(t.A.note(), 'มีข้อมูล');
  t = boot({ stored: 's_ph', search: '?code=a&state=b', lineLoggedIn: true }); await t.A.start(); assert.ok(!t.log.requests.some(r => r.action === 'me.lineLink'));
  // ลิงก์ทดสอบ #phone: จำเครื่องนี้ตั้งแต่เปิด แม้ล็อกอินด้วย LINE อยู่แล้วและยังไม่เปิดหน้าบัญชี · เครื่องอื่นไม่เห็น
  const flagOf = (hash, later) => { const m = {}, on = {}, loc = { hash }, w = { location: loc, localStorage: { getItem: k => m[k] || null, setItem: (k, v) => { m[k] = v; } }, addEventListener: (n, f) => { on[n] = f; } }; w.window = w; vm.createContext(w);
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'phone.js'), 'utf8'), w); if (later) { loc.hash = later; if (on.hashchange) on.hashchange(); } loc.hash = '#account'; return w.ASP_PHONE.visible(); };
  assert.strictEqual(flagOf('#phone'), true); assert.strictEqual(flagOf('#home', '#phone'), true); assert.strictEqual(flagOf('#home'), false);
  console.log('ผ่านทั้งหมด: เข้าสู่ระบบฝั่งหน้าเว็บ');
})().catch(e => { console.error(e); process.exit(1); });
