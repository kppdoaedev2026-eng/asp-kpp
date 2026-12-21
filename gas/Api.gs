/**
 * API (Web App): หน้าเว็บบน GitHub Pages เรียกด้วย
 *   GET  <URL>?action=ping
 *   POST <URL>  Content-Type: text/plain  body = {"action":"...","payload":{...},"idToken":"..."}
 * (text/plain เลี่ยง CORS preflight — D10) ตอบเป็น JSON {ok:true,data} หรือ {ok:false,error:{code,message}}
 * ขั้น 0.3: เปิดเฉพาะ action สาธารณะแบบอ่านอย่างเดียว การเขียนข้อมูลและการตรวจ LINE ID token เปิดในขั้น 1.1
 */
var API_VERSION = '0.3';

var PUBLIC_ACTIONS = {
  ping: function () { return { name: 'ASP กำแพงเพชร', version: API_VERSION, time: new Date().toISOString() }; },
  'categories.list': function () {
    return dbAll_('Categories').sort(function (a, b) { return a.sort - b.sort; });
  }
};

// action ที่ต้องเป็นเจ้าหน้าที่ (เพิ่มในขั้นถัดไป) รูปแบบ: { minLevel: 'อำเภอ'|'จังหวัด', run: function (ctx, staff, payload) }
var STAFF_ACTIONS = {};

function doGet(e) {
  return respond_((e && e.parameter && e.parameter.action) || 'ping', {}, null);
}

function doPost(e) {
  var req;
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: { code: 'BAD_REQUEST', message: 'ข้อมูลที่ส่งมาอ่านไม่ได้ ส่งเป็น JSON ในรูปแบบ {"action":"..."}' } });
  }
  return respond_(req.action, req.payload || {}, req.idToken || null);
}

function respond_(action, payload, idToken) {
  try {
    return json_({ ok: true, data: route_(action, payload, idToken) });
  } catch (err) {
    var code = err.code || 'ERROR';
    return json_({ ok: false, error: { code: code, message: err.message } });
  }
}

function route_(action, payload, idToken) {
  if (PUBLIC_ACTIONS[action]) return PUBLIC_ACTIONS[action](payload);
  var ctx = authenticate_(idToken);
  var sa = STAFF_ACTIONS[action];
  if (sa) {
    var staff = requireStaff_(ctx, sa.minLevel);
    return sa.run(ctx, staff, payload);
  }
  throw apiError_('UNKNOWN_ACTION', 'ไม่รู้จักคำสั่ง "' + action + '"');
}

function apiError_(code, message) {
  var e = new Error(message);
  e.code = code;
  return e;
}

/** ตรวจตัวตนจาก token คืน ctx {kind, email?, lineUserId?} ขั้น 0.3 ยังไม่เปิดการตรวจ token */
function authenticate_(idToken) {
  if (!idToken) return { kind: 'anonymous' };
  throw apiError_('AUTH_NOT_READY', 'ระบบยังไม่เปิดให้เข้าสู่ระบบ (จะเปิดในขั้น LINE Login)');
}

/** ต้องเป็นเจ้าหน้าที่ที่ใช้งานอยู่ และระดับไม่ต่ำกว่า minLevel ('อำเภอ' < 'จังหวัด') */
function requireStaff_(ctx, minLevel) {
  if (!ctx || !ctx.email) throw apiError_('FORBIDDEN', 'ต้องเข้าสู่ระบบเจ้าหน้าที่ก่อน');
  var order = ['อำเภอ', 'จังหวัด'];
  var me = dbAll_('Staff').filter(function (s) {
    return String(s.email).toLowerCase() === String(ctx.email).toLowerCase() && s.active === 'ใช่';
  })[0];
  if (!me) throw apiError_('FORBIDDEN', 'ไม่พบสิทธิ์เจ้าหน้าที่สำหรับบัญชีนี้');
  if (order.indexOf(me.level) < order.indexOf(minLevel || 'อำเภอ')) throw apiError_('FORBIDDEN', 'ต้องเป็นเจ้าหน้าที่ระดับ' + minLevel + 'ขึ้นไป');
  return me;
}

/** เจ้าหน้าที่ระดับอำเภอเห็นเฉพาะอำเภอที่ดูแล ระดับจังหวัดเห็นทั้งหมด */
function staffCanSee_(staff, district) {
  if (staff.level === 'จังหวัด') return true;
  return String(staff.districts).split(',').map(function (d) { return d.trim(); }).indexOf(district) >= 0;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
