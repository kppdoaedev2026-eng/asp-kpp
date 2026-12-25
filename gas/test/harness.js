// หลังบ้านจำลองสำหรับเทสต์: เริ่มจากฐานข้อมูลว่างทุกครั้ง · แผ่นงานเก็บในหน่วยความจำและแปลงชนิดข้อมูลเหมือน Google Sheets
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const dir = path.join(__dirname, '..');
const FILES = ['Schema.gs', 'Audit.gs', 'Auth.gs', 'Accounts.gs', 'Phone.gs', 'Google.gs', 'Migrate.gs', 'Me.gs', 'Providers.gs', 'Search.gs', 'Contact.gs', 'Pricing.gs', 'Training.gs', 'Plots.gs', 'Jobs.gs', 'Notes.gs', 'Notify.gs', 'Lifecycle.gs', 'Group.gs', 'Reports.gs', 'Demo.gs', 'Api.gs'];
const asCell = v => typeof v !== 'string' ? v : v[0] === "'" ? v.slice(1) : /^\d+$/.test(v) ? Number(v) : /^\d{4}-\d\d(-\d\d)?$/.test(v) ? new Date((v + '-01').slice(0, 10) + 'T00:00:00+07:00') : /^[=+]/.test(v) ? '#ERROR!' : v;

module.exports = function () {
  const env = { props: { SHEET_ID: 'x', PIN_KEY: 'test-key', PHONE_TESTERS: 'ทุกคน' }, cache: {}, sheets: {}, reads: 0, fetches: [], logs: [], locked: false, onLock: null };
  const mk = (name, headers) => {
    const rows = [headers.slice()];
    env.sheets[name] = { rows, getLastColumn: () => rows[0].length, getLastRow: () => rows.length,
      getRange: (r, c, nr, nc) => ({ getValues: () => [rows[0].slice(c - 1, c - 1 + nc)], setValues: v => { rows[r - 1] = v[0].map(asCell); }, setValue: v => { rows[r - 1][c - 1] = asCell(v); } }),
      getDataRange: () => ({ getValues: () => { env.reads++; return rows.map(r => r.slice()); } }), deleteRows: (st, n) => rows.splice(st - 1, n),
      appendRow: v => { if (env.failAppend === name) throw new Error('เขียนไม่ได้'); rows.push(v.map(asCell)); } };
  };
  const s = env.s = vm.createContext({ console, Date, JSON, Math, Object, Array, String, Error, Number });
  s.PropertiesService = { getScriptProperties: () => ({ getProperty: k => env.props[k] || null }) };
  s.CacheService = { getScriptCache: () => ({ get: k => env.cache[k] || null, put: (k, v) => { env.cache[k] = v; }, remove: k => { delete env.cache[k]; } }) };
  s.Utilities = { getUuid: () => crypto.randomUUID(), DigestAlgorithm: { SHA_256: 1 }, computeDigest: (a, t) => Array.from(crypto.createHash('sha256').update(t).digest()), computeHmacSha256Signature: (t, k) => Array.from(crypto.createHmac('sha256', k).update(t).digest()) };
  s.UrlFetchApp = { fetch: (url, opt) => { env.fetches.push(JSON.parse(opt.payload)); return { getResponseCode: () => 200, getContentText: () => '{}' }; } };
  s.Logger = { log: m => env.logs.push(m) };
  s.SpreadsheetApp = { openById: () => ({ getSheetByName: n => env.sheets[n] || null }), flush() {} };
  // LockService จริงไม่รับล็อกซ้อน จำลองให้ล้มเพื่อจับการเรียกผิดที่
  s.LockService = { getScriptLock: () => ({ waitLock() { if (env.locked) throw new Error('ล็อกซ้อน'); if (env.onLock) { const f = env.onLock; env.onLock = null; f(); } env.locked = true; }, releaseLock() { env.locked = false; } }) };
  s.ContentService = { MimeType: { JSON: 1 }, createTextOutput: t => ({ getContent: () => t, setMimeType() { return this; } }) };
  FILES.forEach(f => vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), s, { filename: f }));
  vm.runInContext('ASP_SCHEMA', s).forEach(d => mk(d.name, Array.from(d.headers)));
  env.all = n => s.dbAll_(n);
  env.add = (n, o) => { s.dbInsert_(n, o, 'test'); return o; };
  env.set = (n, id, o) => s.dbUpdate_(n, id, o, 'test');
  env.call = (action, payload, session) => JSON.parse(s.doPost({ postData: { contents: JSON.stringify({ action, payload, session }) } }).getContent());
  env.ok = (action, payload, session) => { const r = env.call(action, payload, session); if (!r.ok) throw new Error(action + ': ' + JSON.stringify(r.error)); return r.data; };
  env.code = r => r.ok ? 'ok' : r.error.code;
  // สร้างบัญชีที่ยอมรับความยินยอมแล้ว คืน {uid, fid, s}
  let n = 0;
  env.user = (name, o = {}) => {
    const k = ++n, uid = 'u_' + k, fid = 'f_' + k;
    env.add('Users', { user_id: uid, name, line_user_id: 'U' + k, status: 'ใช้งาน', ...o });
    env.add('Farmers', { farmer_id: fid, user_id: uid, line_user_id: 'U' + k, name, phone: '08100000' + String(k).padStart(2, '0'), district: 'คลองขลุง', consent_at: 'x', consent_version: vm.runInContext('CONSENT_VERSION', s) });
    return { uid, fid, s: s.newSession_(uid, o.method || 'line').session };
  };
  env.asp = (u, o = {}) => {
    const pid = 'p_' + u.uid, sid = 's_' + u.uid;
    env.add('Providers', { provider_id: pid, name: 'ช่างไถ', phone: '0820000001', user_id: u.uid, line_user_id: 'L' + u.uid, districts: 'คลองขลุง', fee_mode: 'ฟรี', status: 'ใช้งาน', availability: 'ว่าง', ...o });
    env.add('Services', { service_id: sid, provider_id: pid, cat_id: 'soil', name: 'ไถดะ', crops: '', unit: 'ไร่', price_by_crop: '{"ทุกพืช":350}', active: 'ใช่' });
    return { pid, sid };
  };
  env.plot = (u, id) => {
    env.add('Plots', { plot_id: id, farmer_id: u.fid, label: 'นา ' + id, district: 'คลองขลุง', subdistrict: 'ตำบลลับ', lat: 16.3, lng: 99.7 });
    env.add('PlotSeasons', { season_id: 'z_' + id, plot_id: id, crop: 'ข้าว', plant_month: s.todayBkk_().slice(0, 7), area_rai: 10, status: 'กำลังปลูก', confirmed_at: new Date().toISOString(), created_at: new Date().toISOString() });
  };
  return env;
};
