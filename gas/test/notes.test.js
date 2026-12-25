// กล่องแจ้งเตือนในเว็บแอป (ขั้น 4.4, D44) · รัน: node gas/test/notes.test.js
const assert = require('assert'), harness = require('./harness');
const DAY = 86400000, iso = ms => new Date(Date.now() + ms).toISOString();
const test = (name, fn) => { try { fn(harness()); console.log('ผ่าน  ' + name); } catch (e) { console.log('ล้ม   ' + name + '\n' + e.stack); process.exitCode = 1; } };
const kinds = (E, u) => E.all('Notifications').filter(n => n.user_id === u.uid).map(n => n.kind);

test('แกน: ไม่ซ้ำ เห็นเฉพาะของตัวเอง อ่านแล้วนับลด', E => {
  const a = E.user('ก'), b = E.user('ข'), it = (u, key, o) => ({ user_id: u.uid, kind: 'new', title: 'หัว', body: '=1+1', link: 'jobs/j1', key, ...o });
  assert.strictEqual(E.s.notePush_([it(a, 'k1'), it(a, 'k1'), it(b, 'k1')]), 2);
  assert.strictEqual(E.s.notePush_([it(a, 'k1')]), 0);
  assert.strictEqual(E.s.notePush_([it(a, 'k2')], a.uid), 0, 'ผู้กดเองไม่ได้รับ');
  assert.strictEqual(E.s.notePush_([it({ uid: '' }, 'k2')]), 0);
  const la = E.ok('notes.list', {}, a.s), lb = E.ok('notes.list', {}, b.s);
  assert.strictEqual(la.items.length, 1); assert.strictEqual(la.unread, 1); assert.strictEqual(la.items[0].body, '=1+1'); assert.strictEqual(la.items[0].unread, true);
  assert.deepStrictEqual(Object.keys(la.items[0]).sort(), ['body', 'created_at', 'id', 'kind', 'link', 'title', 'unread']);
  assert.strictEqual(E.ok('notes.read', { id: lb.items[0].id }, a.s).unread, 1); assert.strictEqual(E.ok('notes.count', {}, b.s).unread, 1, 'อ่านของคนอื่นไม่ได้');
  assert.strictEqual(E.ok('me.get', {}, a.s).unread, 1);
  assert.strictEqual(E.ok('notes.read', { id: la.items[0].id }, a.s).unread, 0); assert.strictEqual(E.ok('notes.count', {}, a.s).unread, 0);
  // again: อ่านแล้วจึงเพิ่มใหม่ได้
  assert.strictEqual(E.s.notePush_([it(a, 'k1')]), 0); assert.strictEqual(E.s.notePush_([it(a, 'k1', { again: true })]), 1); assert.strictEqual(E.s.notePush_([it(a, 'k1', { again: true })]), 0);
  assert.strictEqual(E.ok('notes.count', {}, a.s).unread, 1); E.s.notePush_([it(a, 'k9')]);
  assert.strictEqual(E.ok('notes.count', {}, a.s).unread, 2, 'เพิ่มแล้วจำนวนเปลี่ยนทันที'); assert.strictEqual(E.ok('notes.read', { all: true }, a.s).unread, 0); assert.strictEqual(E.ok('notes.count', {}, b.s).unread, 1);
  assert.strictEqual(E.code(E.call('notes.list', {})), 'LOGIN_REQUIRED'); assert.strictEqual(E.code(E.call('notes.read', {}, a.s)), 'BAD_REQUEST');
});
test('ถามจำนวนซ้ำไม่เปิดแผ่นงาน', E => {
  const a = E.user('ก'); E.ok('notes.count', {}, a.s); const n = E.reads; E.ok('notes.count', {}, a.s); assert.strictEqual(E.reads, n);
});
test('ใหม่ไปเก่า ไม่เกิน 50 · ลบตามอายุ · ยังไม่มีแผ่นงานไม่ล้ม', E => {
  const a = E.user('ก');
  for (let i = 0; i < 60; i++) E.add('Notifications', { note_id: 'n' + i, user_id: a.uid, kind: 'new', title: 't', dedupe_key: 'k' + i, created_at: iso(-i * 60000) });
  const l = E.ok('notes.list', {}, a.s); assert.strictEqual(l.items.length, 50); assert.strictEqual(l.items[0].id, 'n0'); assert.strictEqual(l.unread, 60);
  E.set('Notifications', 'n1', { created_at: iso(-91 * DAY), read_at: iso(-90 * DAY) }); E.set('Notifications', 'n2', { created_at: iso(-91 * DAY) }); E.set('Notifications', 'n3', { created_at: iso(-181 * DAY) });
  E.cache['nc_' + a.uid] = '7'; E.ok('notes.list', {}, a.s); assert.strictEqual(E.ok('notes.count', {}, a.s).unread, 59, 'เปิดรายการแล้ว ตัวเลขที่จำไว้ต้องถูกต้อง');
  assert.strictEqual(E.s.purgeNotes_(), 2); const ids = E.all('Notifications').map(n => n.note_id); assert.ok(!ids.includes('n1') && ids.includes('n2') && !ids.includes('n3'));
  delete E.sheets.Notifications; delete E.cache['nc_' + a.uid];
  assert.strictEqual(E.s.notePush_([{ user_id: a.uid, key: 'x' }]), 0); assert.strictEqual(E.s.purgeNotes_(), 0); assert.strictEqual(E.ok('notes.count', {}, a.s).unread, 0); assert.strictEqual(E.ok('notes.list', {}, a.s).items.length, 0); assert.strictEqual(E.ok('me.get', {}, a.s).unread, 0);
});

// ---------- เหตุการณ์ของงานจ้าง ----------
const TOKEN = { LINE_CHANNEL_ACCESS_TOKEN: 'tok' };
function market(E) {
  const f = E.user('สมหญิงลับ'), b = E.user('ช่างบี'), p = E.asp(b);
  ['a1', 'a2', 'a3'].forEach(id => E.plot(f, id));
  const day = E.s.todayBkk_(), make = id => E.ok('jobs.create', { provider_id: p.pid, service_id: p.sid, plot_id: id, season_id: 'z_' + id, crop_confirmed: true, wanted_date: day }, f.s).job_id;
  const group = () => E.ok('jobs.createGroup', { provider_id: p.pid, service_id: p.sid, plots: ['a1', 'a2', 'a3'].map(id => ({ plot_id: id, season_id: 'z_' + id })), crop_confirmed: true, wanted_date: day }, f.s);
  return { f, b, p, make, group, last: u => E.ok('notes.list', {}, u.s).items[0], clear: () => { E.sheets.Notifications.rows.length = 1; } };
}
test('งานเดี่ยวครบวงจร: ถูกคน ครั้งเดียว ไม่มีข้อมูลส่วนตัว', E => {
  Object.assign(E.props, TOKEN); const { f, b, make, last } = market(E), j = { job_id: make('a1') };
  assert.deepStrictEqual(kinds(E, b), ['new']); assert.deepStrictEqual(kinds(E, f), []);
  assert.strictEqual(last(b).link, 'inbox/' + j.job_id); assert.match(last(b).body, /ไถดะ · ข้าว · 10 ไร่ · ต้องการวันที่ \d+ \S+/);
  E.ok('jobs.offer', { ...j, unit_price: 300 }, b.s); assert.strictEqual(last(f).title, 'ASP เสนอราคาแล้ว'); assert.match(last(f).body, /รวม 3,000 บาท/); assert.strictEqual(last(f).link, 'jobs/' + j.job_id);
  E.set('Jobs', j.job_id, { quoted_at: iso(-60000) });
  E.ok('jobs.offer', { ...j, unit_price: 280 }, b.s); assert.deepStrictEqual(kinds(E, f), ['offer', 'offer']); assert.ok(E.all('Notifications').some(n => n.title === 'ASP แก้ราคาแล้ว'));
  E.ok('jobs.confirm', j, f.s); E.ok('jobs.start', j, b.s); E.ok('jobs.finish', j, b.s); E.ok('jobs.paid', j, b.s);
  E.ok('reviews.create', { ...j, rating: 5, comment: 'ดี' }, f.s); E.ok('reviews.reply', { ...j, reply: 'ขอบคุณ' }, b.s);
  assert.deepStrictEqual(kinds(E, b), ['new', 'confirm', 'review']); assert.deepStrictEqual(kinds(E, f), ['offer', 'offer', 'start', 'finish', 'paid', 'reply']);
  const all = JSON.stringify(E.sheets.Notifications.rows); ['สมหญิงลับ', '0810000001', '0820000001', 'ตำบลลับ', '16.3', '99.7'].forEach(x => assert.ok(!all.includes(x), 'พบ ' + x));
  assert.strictEqual(E.fetches.length, 4, 'LINE ยังส่งตามเพดานเดิม');
});
test('ไม่รับงาน ยกเลิก พืชไม่ตรง ยืนยันพืช', E => {
  const { f, b, make } = market(E), j1 = { job_id: make('a1') }, j2 = { job_id: make('a2') }, j3 = { job_id: make('a3') };
  E.ok('jobs.decline', j1, b.s); E.ok('jobs.cancel', j2, f.s);
  E.ok('jobs.recrop', { ...j3, crop_confirmed: true }, f.s); assert.ok(!kinds(E, b).includes('recrop'), 'ยืนยันพืชเดิมโดย ASP ไม่ได้ทัก ไม่ต้องแจ้ง');
  E.ok('jobs.cropMismatch', j3, b.s); E.ok('jobs.recrop', { ...j3, crop_confirmed: true }, f.s);
  assert.deepStrictEqual(kinds(E, f), ['decline', 'mismatch']); assert.deepStrictEqual(kinds(E, b), ['new', 'new', 'new', 'cancel', 'recrop']);
});
test('งานกลุ่ม 3 แปลง: เหตุการณ์ละ 1 รายการ ยกเลิกครั้งหลังไม่หายเงียบ', E => {
  const { f, b, group, clear } = market(E), g = group(), ids = g.job_ids.map(job_id => ({ job_id }));
  assert.match(E.all('Notifications')[0].body, /จ้างรวมกลุ่ม 3 แปลง · ข้าว · 30 ไร่/);
  E.ok('jobs.offerGroup', { ...ids[0], unit_price: 300 }, b.s); E.ok('jobs.confirmGroup', ids[0], f.s);
  ids.forEach(j => E.ok('jobs.start', j, b.s)); ids.slice(0, 2).forEach(j => { E.ok('jobs.finish', j, b.s); E.ok('jobs.paid', j, b.s); }); assert.ok(!kinds(E, f).includes('finish') && !kinds(E, f).includes('paid'));
  E.ok('jobs.finish', ids[2], b.s); E.ok('jobs.paid', ids[2], b.s);
  assert.deepStrictEqual(kinds(E, b), ['new', 'confirm']); assert.deepStrictEqual(kinds(E, f), ['offer', 'start', 'finish', 'paid']);
  clear(); const k = group().job_ids.map(job_id => ({ job_id })); E.ok('jobs.cancel', k[0], f.s); E.ok('jobs.cancel', k[1], f.s); assert.deepStrictEqual(kinds(E, b), ['new', 'cancel']);
  E.ok('notes.read', { all: true }, b.s); E.ok('jobs.cancel', k[2], f.s); assert.deepStrictEqual(kinds(E, b), ['new', 'cancel', 'cancel']);
});
test('จ้างตัวเองไม่แจ้ง · ASP ไม่ผูกบัญชีไม่แจ้ง · เขียนแจ้งเตือนล้ม งานหลักยังสำเร็จ', E => {
  const { f, b, p, make } = market(E); E.set('Providers', p.pid, { user_id: f.uid }); const j = { job_id: make('a1') }; E.ok('jobs.offer', { ...j, unit_price: 300 }, f.s); E.ok('jobs.confirm', j, f.s); assert.strictEqual(E.all('Notifications').length, 0);
  E.set('Providers', p.pid, { user_id: '' }); make('a2'); assert.strictEqual(E.all('Notifications').length, 0);
  E.set('Providers', p.pid, { user_id: b.uid }); E.failAppend = 'Notifications'; assert.ok(make('a3')); assert.strictEqual(E.all('Jobs').length, 3); assert.ok(E.logs.some(l => /แจ้งเตือนไม่สำเร็จ/.test(l)));
});

// ---------- เหตุการณ์ตามเวลา เจ้าหน้าที่ ลืม PIN ----------
const HOUR = 3600000;
test('ไม่มีคนตอบ 24 ชม. แจ้งสองฝ่ายครั้งเดียว แม้ไม่มี LINE', E => {
  const { f, b, make, clear } = market(E), id = make('a1'), id2 = make('a2'); clear();
  E.set('Jobs', id, { requested_at: iso(-25 * HOUR) });
  E.s.followupUnanswered(); E.s.followupUnanswered();
  assert.deepStrictEqual(kinds(E, f), ['unanswered']); assert.deepStrictEqual(kinds(E, b), ['unanswered']);
  assert.notStrictEqual(E.all('Notifications')[0].title, E.all('Notifications')[1].title); assert.ok(E.all('Jobs')[0].followup_at); assert.ok(!E.all('Jobs')[1].followup_at);
});
test('ราคาใกล้หมดอายุ และหมดอายุ', E => {
  const { f, b, make, clear } = market(E), id = make('a1'), id2 = make('a2'); [id, id2].forEach(job_id => E.ok('jobs.offer', { job_id, unit_price: 300 }, b.s)); clear();
  E.set('Jobs', id, { quoted_at: iso(-6 * DAY - HOUR) }); E.s.expireQuotesTrigger(); E.s.expireQuotesTrigger();
  assert.deepStrictEqual(kinds(E, f), ['expiring']); assert.deepStrictEqual(kinds(E, b), []); clear();
  E.set('Jobs', id, { quoted_at: iso(-7 * DAY - 1000) }); E.ok('jobs.mine', {}, f.s); E.s.expireQuotesTrigger();
  assert.deepStrictEqual(kinds(E, f), ['expired']); assert.deepStrictEqual(kinds(E, b), ['expired']); assert.strictEqual(E.all('Jobs')[1].status, 'เสนอราคา');
});
test('งานที่เพิ่งยืนยันก่อนระบบล็อก ต้องไม่ถูกยกเลิก', E => {
  const { f, b, make, clear } = market(E), id = make('a1'); E.ok('jobs.offer', { job_id: id, unit_price: 300 }, b.s); clear();
  E.set('Jobs', id, { quoted_at: iso(-7 * DAY - 1000) }); const iS = E.sheets.Jobs.rows[0].indexOf('status');
  E.onLock = () => { E.sheets.Jobs.rows[1][iS] = 'ยืนยัน'; }; assert.strictEqual(E.s.expireQuotes_(), 0);
  assert.strictEqual(E.all('Jobs')[0].status, 'ยืนยัน'); assert.strictEqual(E.all('Notifications').length, 0);
});
test('เสร็จเกิน 3 วันยังไม่บันทึกรับเงิน', E => {
  const { f, b, make, clear } = market(E), j = { job_id: make('a1') }; E.ok('jobs.offer', { ...j, unit_price: 300 }, b.s); E.ok('jobs.confirm', j, f.s); E.ok('jobs.start', j, b.s); E.ok('jobs.finish', j, b.s); clear();
  E.s.followupUnanswered(); assert.strictEqual(E.all('Notifications').length, 0);
  E.set('Jobs', j.job_id, { done_at: iso(-3 * DAY - 1000) }); E.s.followupUnanswered(); E.s.followupUnanswered(); assert.deepStrictEqual(kinds(E, b), ['unpaid']); assert.deepStrictEqual(kinds(E, f), []);
});
const staff = (E, u, level, districts) => E.add('Staff', { email: 'st' + u.uid, name: 'จนท.', level, districts, active: 'ใช่', user_id: u.uid });
test('ASP สมัคร อนุมัติ แจ้งปัญหา: เจ้าหน้าที่อำเภอก่อน ไม่มีจึงถึงจังหวัด', E => {
  E.add('Categories', { cat_id: 'soil', name: 'เตรียมดิน' });
  const pv = E.user('จังหวัด'), dt = E.user('อำเภอ'), x = E.user('อยากเป็น ASP'), { f, b, make, clear } = market(E); staff(E, pv, 'จังหวัด', 'ทุกอำเภอ');
  const reg = (u, phone) => E.ok('provider.register', { accept: true, version: '2569-12-asp-v1', rows: [{ 'ชื่อ ASP': 'ช่างใหม่', 'ประเภท': 'บุคคล', 'เบอร์โทร': phone, 'อำเภอที่ให้บริการ': 'คลองขลุง', 'หมวดบริการ': 'เตรียมดิน', 'ชื่อบริการ': 'ไถ', 'พืช': '', 'หน่วยราคา': 'ไร่', 'ราคาต่อหน่วย (บาท)': '300' }] }, u.s);
  assert.ok(reg(x, '0830000001').registered); assert.deepStrictEqual(kinds(E, pv), ['asp_new']); clear();
  staff(E, dt, 'อำเภอ', 'คลองขลุง, ไทรงาม'); const y = E.user('อีกราย'); reg(y, '0830000002'); assert.deepStrictEqual(kinds(E, dt), ['asp_new']); assert.deepStrictEqual(kinds(E, pv), []);
  assert.strictEqual(E.all('Notifications')[0].link, 'staff/providers'); assert.ok(!JSON.stringify(E.all('Notifications')).includes('0830000002'));
  const pid = E.all('Providers').find(p => p.user_id === y.uid).provider_id; clear();
  E.ok('providers.verify', { provider_id: pid }, dt.s); E.ok('providers.verify', { provider_id: pid, show_public: true }, dt.s); assert.deepStrictEqual(kinds(E, y), ['approved']); clear();
  const j = { job_id: make('a1') }; clear(); const i = E.ok('issues.create', { ...j, type: 'อื่น ๆ', detail: 'ความลับของฉัน' }, f.s); assert.deepStrictEqual(kinds(E, dt), ['issue_new']); assert.ok(!JSON.stringify(E.all('Notifications')).includes('ความลับ'));
  const up = status => E.ok('issues.update', { issue_id: i.issue_id, status }, dt.s); up('ใหม่'); up('กำลังดำเนินการ'); up('กำลังดำเนินการ'); up('ปิดเรื่อง'); assert.deepStrictEqual(kinds(E, f), ['issue_update', 'issue_update']);
});
test('ลืม PIN: ขอให้เจ้าหน้าที่ช่วย', E => {
  const pv = E.user('จังหวัด'), u = E.user('มีเบอร์', { phone: '0840000001', pin_hash: 'x' }); staff(E, pv, 'จังหวัด', 'ทุกอำเภอ');
  const ask = phone => E.call('auth.phoneForgot', { phone });
  const r1 = ask('0840000001'), r2 = ask('0849999999'); assert.ok(r1.ok); assert.deepStrictEqual(r1, r2, 'คำตอบต้องไม่บอกว่ามีบัญชีหรือไม่');
  ask('0840000001'); assert.deepStrictEqual(kinds(E, pv), ['pin_help']); assert.strictEqual(E.all('Notifications')[0].link, 'staff/phones'); assert.ok(!JSON.stringify(E.all('Notifications')).includes('0840000001'));
  E.user('ยืนยันแล้ว', { phone: '0840000002', phone_verified_at: 'x' }); let l = E.ok('phones.list', {}, pv.s).items; assert.strictEqual(l[0].phone, '0840000001'); assert.strictEqual(l[0].wants_reset, true);
  E.ok('phones.verify', { phone: '0840000001' }, pv.s); assert.strictEqual(E.ok('phones.list', {}, pv.s).items.length, 1, 'ยืนยันเบอร์แล้วแต่ยังรอรหัสต้องยังอยู่');
  E.ok('phones.resetCode', { phone: '0840000001' }, pv.s); assert.strictEqual(E.ok('phones.list', {}, pv.s).items.length, 0);
  E.ok('notes.read', { all: true }, pv.s); ask('0840000001'); assert.strictEqual(kinds(E, pv).length, 2, 'ได้รหัสแล้วขอใหม่ได้');
  assert.strictEqual(E.code(ask('12')), 'BAD_REQUEST'); for (let i = 0; i < 20; i++) ask('08500000' + (10 + i)); assert.strictEqual(E.code(ask('0850000099')), 'TOO_MANY');
});

// ---------- ความยินยอมรุ่นใหม่ และกันก่อกวน ----------
const signup = (E, i, pin) => E.call('auth.phoneSignup', { phone: '08600' + String(10000 + i), pin: pin || '258036', name: 'ผู้สมัคร' });
test('ยอมรับรุ่นเก่า ถูกถามใหม่ ข้อมูลเดิมอยู่ครบแม้กดไม่ยอมรับ', E => {
  const u = E.user('คนเดิม'); E.plot(u, 'a1'); E.set('Farmers', u.fid, { consent_version: '2569-12-v1' });
  assert.strictEqual(E.ok('me.get', {}, u.s).consented, false); assert.strictEqual(E.code(E.call('notes.list', {}, u.s)), 'CONSENT_REQUIRED');
  E.ok('me.consent', { accept: false }, u.s); assert.strictEqual(E.all('Users').length, 1); assert.strictEqual(E.all('Plots').length, 1);
  assert.strictEqual(E.ok('me.consent', { accept: true, version: '2569-12-v2' }, u.s).consented, true); assert.strictEqual(E.all('Farmers').length, 1);
});
test('PIN ใหม่ที่เดาง่ายใช้ไม่ได้ คนที่ตั้งไว้แล้วยังเข้าได้', E => {
  ['121212', '112233', '123123', '111222', '100100', '777777', '345678'].forEach(p => assert.strictEqual(E.code(signup(E, 1, p)), 'PIN_WEAK', p));
  ['258036', '112358', '482915'].forEach((p, i) => assert.strictEqual(E.code(signup(E, i, p)), 'ok', p));
  E.set('Users', E.all('Users')[0].user_id, { pin_hash: E.s.secretHash_(E.all('Users')[0].user_id, '123123') }); assert.strictEqual(E.code(E.call('auth.phoneLogin', { phone: E.all('Users')[0].phone, pin: '123123' })), 'ok');
});
test('สมัครรัวถึงเพดาน หยุดรับและแจ้งจังหวัดครั้งเดียว คนเดิมยังเข้าได้', E => {
  const pv = E.user('จังหวัด'); staff(E, pv, 'จังหวัด', 'ทุกอำเภอ');
  for (let i = 0; i < 100; i++) assert.strictEqual(E.code(signup(E, i)), 'ok');
  assert.strictEqual(E.code(signup(E, 200)), 'TOO_MANY'); signup(E, 201); assert.deepStrictEqual(kinds(E, pv), ['guard']); assert.strictEqual(E.code(E.call('auth.phoneLogin', { phone: '0860010000', pin: '258036' })), 'ok');
});
test('ไล่เดา PIN หลายเบอร์: แจ้งจังหวัดครั้งเดียวต่อชั่วโมง ไม่ปิดทางเข้า', E => {
  const pv = E.user('จังหวัด'); staff(E, pv, 'จังหวัด', 'ทุกอำเภอ'); signup(E, 1);
  const guess = i => E.code(E.call('auth.phoneLogin', { phone: '08700' + (10000 + i), pin: '258036' }));
  for (let i = 0; i < 99; i++) guess(i); assert.deepStrictEqual(kinds(E, pv), []);
  for (let i = 0; i < 30; i++) assert.strictEqual(guess(i), 'PIN_WRONG'); assert.deepStrictEqual(kinds(E, pv), ['guard']);
  assert.strictEqual(E.code(E.call('auth.phoneLogin', { phone: '0860010001', pin: '258036' })), 'ok');
});
test('ตัวตั้งเวลาทำงานได้แม้ยังไม่รัน setupSystem', E => {
  const { f, b, make } = market(E), id = make('a1'), id2 = make('a2'); E.ok('jobs.offer', { job_id: id2, unit_price: 300 }, b.s);
  E.set('Jobs', id, { requested_at: iso(-25 * HOUR) }); E.set('Jobs', id2, { quoted_at: iso(-7 * DAY - 1000) }); delete E.sheets.Notifications;
  E.s.followupUnanswered(); assert.ok(!E.all('Jobs')[0].followup_at, 'ยังไม่มีกล่อง ต้องรอแจ้งรอบหน้า'); assert.strictEqual(E.s.expireQuotesTrigger(), 1);
});
