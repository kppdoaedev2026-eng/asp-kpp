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
