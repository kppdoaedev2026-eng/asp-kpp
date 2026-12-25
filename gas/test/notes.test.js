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
