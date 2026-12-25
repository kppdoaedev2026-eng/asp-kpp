/**
 * API (Web App): หน้าเว็บบน GitHub Pages เรียกด้วย
 *   GET  <URL>?action=ping
 *   POST <URL>  Content-Type: text/plain  body = {"action":"...","payload":{...},"session":"s_..."}
 * (text/plain เลี่ยง CORS preflight — D10) ตอบเป็น JSON {ok:true,data} หรือ {ok:false,error:{code,message}}
 * action 3 กลุ่ม: สาธารณะ (อ่านอย่างเดียว) · ผู้ใช้ (ต้องส่งบัตรผ่านที่ได้จาก auth.line) · เจ้าหน้าที่ (ขั้นถัดไป)
 */
var API_VERSION = '3.3';

var PUBLIC_ACTIONS = {
  ping: function () { return { name: 'ASP กำแพงเพชร', version: API_VERSION, time: new Date().toISOString() }; },
  'auth.line': function (payload) { return loginLine_(payload.id_token); },
  'auth.google': function (payload) { return loginGoogle_(payload); },
  'auth.phoneLogin': function (payload) { return loginPhone_(payload); },
  'auth.phoneSignup': function (payload) { return signupPhone_(payload); },
  'auth.phoneReset': function (payload) { return resetPhone_(payload); },
  'auth.phoneForgot': function (payload) { return forgotPhone_(payload); },
  'categories.list': function () {
    return dbAll_('Categories').sort(function (a, b) { return a.sort - b.sort; });
  }
};

// action ของผู้ใช้ที่เข้าสู่ระบบแล้ว: run(ctx, payload)
var USER_ACTIONS = {
  'auth.logout': function (ctx) { return authLogout_(ctx); },
  'auth.logoutAll': function (ctx) { return authLogoutAll_(ctx); },
  'me.get': function (ctx) { return meGet_(ctx); },
  'notes.count': function (ctx) { return notesCount_(ctx); },
  'notes.list': function (ctx) { return notesList_(requireConsented_(ctx)); },
  'notes.read': function (ctx, payload) { return notesRead_(requireConsented_(ctx), payload); },
  'me.consent': function (ctx, payload) { return meConsent_(ctx, payload); },
  'me.phoneSet': function (ctx, payload) { return mePhoneSet_(ctx, payload); },
  'me.pinChange': function (ctx, payload) { return mePinChange_(ctx, payload); },
  'me.unlink': function (ctx, payload) { return meUnlink_(ctx, payload); },
  'me.googleLink': function (ctx, payload) { return meGoogleLink_(ctx, payload); },
  'me.lineLink': function (ctx, payload) { return meLineLink_(ctx, payload); },
  'provider.bind': function (ctx, payload) { return providerBind_(requireConsented_(ctx), payload); },
  'staff.bind': function (ctx, payload) { return staffBind_(ctx, payload); },
  'provider.register': function (ctx, payload) { return providerRegister_(ctx, payload); },
  'asp.search': function (ctx, payload) { return aspSearch_(requireConsented_(ctx), payload); },
  'asp.get': function (ctx, payload) { return aspGet_(requireConsented_(ctx), payload); },
  'pricing.get': function (ctx) { return pricingGet_(ctx); },
  'pricing.save': function (ctx, payload) { return pricingSave_(ctx, payload); },
  'plots.list': function (ctx) { return plotsList_(requireConsented_(ctx)); },
  'plots.save': function (ctx, payload) { return plotsSave_(requireConsented_(ctx), payload); },
  'plots.season': function (ctx, payload) { return plotsSeason_(requireConsented_(ctx), payload); },
  'plots.endSeason': function (ctx, payload) { return plotsEndSeason_(requireConsented_(ctx), payload); },
  'jobs.quote': function (ctx, payload) { return jobsQuote_(requireConsented_(ctx), payload); },
  'jobs.create': function (ctx, payload) { return jobsCreate_(requireConsented_(ctx), payload); },
  'jobs.mine': function (ctx) { return jobsMine_(requireConsented_(ctx)); },
  'jobs.recrop': function (ctx, payload) { return jobsRecrop_(requireConsented_(ctx), payload); },
  'jobs.confirm': function (ctx, payload) { return jobsConfirm_(requireConsented_(ctx), payload); },
  'jobs.start': function (ctx, payload) { return jobsStart_(requireConsented_(ctx), payload); },
  'jobs.finish': function (ctx, payload) { return jobsFinish_(requireConsented_(ctx), payload); },
  'jobs.paid': function (ctx, payload) { return jobsPaid_(requireConsented_(ctx), payload); },
  'jobs.cancel': function (ctx, payload) { return jobsCancel_(requireConsented_(ctx), payload); },
  'reviews.create': function (ctx, payload) { return reviewsCreate_(requireConsented_(ctx), payload); },
  'reviews.reply': function (ctx, payload) { return reviewsReply_(requireConsented_(ctx), payload); },
  'issues.create': function (ctx, payload) { return issuesCreate_(requireConsented_(ctx), payload); },
  'jobs.createGroup': function (ctx, payload) { return jobsCreateGroup_(requireConsented_(ctx), payload); },
  'jobs.offerGroup': function (ctx, payload) { return jobsOfferGroup_(requireConsented_(ctx), payload); },
  'jobs.confirmGroup': function (ctx, payload) { return jobsConfirmGroup_(requireConsented_(ctx), payload); },
  'forecast.get': function (ctx) { return forecastAsp_(requireConsented_(ctx)); },
  'jobs.incoming': function (ctx) { return jobsIncoming_(requireConsented_(ctx)); },
  'jobs.aspGet': function (ctx, payload) { return jobsAspGet_(requireConsented_(ctx), payload); },
  'jobs.offer': function (ctx, payload) { return jobsOffer_(requireConsented_(ctx), payload); },
  'jobs.decline': function (ctx, payload) { return jobsDecline_(requireConsented_(ctx), payload); },
  'jobs.cropMismatch': function (ctx, payload) { return jobsCropMismatch_(requireConsented_(ctx), payload); },
  'jobs.log': function (ctx, payload) { return jobsLog_(requireConsented_(ctx), payload); },
  'contact.log': function (ctx, payload) { return contactLog_(requireConsented_(ctx), payload); },
  'contact.answer': function (ctx, payload) { return contactAnswer_(requireConsented_(ctx), payload); }
};

// action ที่ต้องเป็นเจ้าหน้าที่ (เพิ่มในขั้นถัดไป) รูปแบบ: { minLevel: 'อำเภอ'|'จังหวัด', run: function (ctx, staff, payload) }
var STAFF_ACTIONS = {
  'phones.list': { minLevel: 'อำเภอ', run: function (ctx, staff, p) { return phonesList_(staff, p); } },
  'phones.verify': { minLevel: 'อำเภอ', run: function (ctx, staff, p) { return phonesVerify_(ctx, staff, p); } },
  'phones.resetCode': { minLevel: 'อำเภอ', run: function (ctx, staff, p) { return phonesResetCode_(ctx, staff, p); } },
  'phones.release': { minLevel: 'จังหวัด', run: function (ctx, staff, p) { return phonesRelease_(ctx, staff, p); } },
  'providers.bindCode': { minLevel: 'อำเภอ', run: function (ctx, staff, p) { return providerBindCode_(ctx, staff, p); } },
  'providers.import': { minLevel: 'อำเภอ', run: function (ctx, staff, p) { return providersImport_(ctx, staff, p); } },
  'providers.list': { minLevel: 'อำเภอ', run: function (ctx, staff) { return providersList_(staff); } },
  'providers.verify': { minLevel: 'อำเภอ', run: function (ctx, staff, p) { return providersVerify_(ctx, staff, p); } },
  'providers.setBase': { minLevel: 'อำเภอ', run: function (ctx, staff, p) { return providersSetBase_(ctx, staff, p); } },
  'reports.summary': { minLevel: 'อำเภอ', run: function (ctx, staff, p) { return reportSummary_(staff, p); } },
  'forecast.staff': { minLevel: 'อำเภอ', run: function (ctx, staff) { return forecastStaff_(staff); } },
  'providers.watch': { minLevel: 'อำเภอ', run: function (ctx, staff) { return providersWatch_(staff); } },
  'issues.list': { minLevel: 'อำเภอ', run: function (ctx, staff) { return issuesList_(staff); } },
  'issues.update': { minLevel: 'อำเภอ', run: function (ctx, staff, p) { return issuesUpdate_(ctx, staff, p); } },
  'providers.develop': { minLevel: 'อำเภอ', run: function (ctx, staff, p) { return providersDevelop_(ctx, staff, p); } }
};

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
  return respond_(req.action, req.payload || {}, { session: req.session, idToken: req.idToken });
}

function respond_(action, payload, auth) {
  try {
    return json_({ ok: true, data: route_(action, payload, auth) });
  } catch (err) {
    if (!err.code) { Logger.log('ERROR ' + err.message); return json_({ ok: false, error: { code: 'ERROR', message: 'ระบบหลังบ้านขัดข้อง ลองใหม่อีกครั้ง' } }); }
    return json_({ ok: false, error: { code: err.code, message: err.message, detail: err.detail || undefined } });
  }
}

function route_(action, payload, auth) {
  if (PUBLIC_ACTIONS[action]) return PUBLIC_ACTIONS[action](payload);
  var ctx = authenticate_(auth);
  var ua = USER_ACTIONS[action];
  if (ua) return ua(requireUser_(ctx), payload);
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

/** เจ้าหน้าที่ที่ผูกกับบัญชีนี้ (ผูกด้วยรหัสครั้งเดียว: staff.bind) หรือ null */
function staffByUser_(userId) {
  if (!userId) return null;
  return dbAll_('Staff').filter(function (s) { return s.user_id === userId && s.active === 'ใช่'; })[0] || null;
}

function staffMethodError_() { return apiError_('STAFF_METHOD', 'เมนูเจ้าหน้าที่เห็นข้อมูลหลายคน ต้องเข้าด้วย LINE หรือ Gmail ออกจากระบบแล้วเข้าใหม่'); }

/** ต้องเป็นเจ้าหน้าที่ที่ใช้งานอยู่ และระดับไม่ต่ำกว่า minLevel ('อำเภอ' < 'จังหวัด') */
function requireStaff_(ctx, minLevel) {
  if (!ctx || ctx.kind !== 'user') throw apiError_('FORBIDDEN', 'ต้องเข้าสู่ระบบก่อน');
  if (ctx.method === 'phone') throw staffMethodError_();
  var order = ['อำเภอ', 'จังหวัด'];
  var me = staffByUser_(ctx.userId);
  if (!me) throw apiError_('FORBIDDEN', 'บัญชีนี้ยังไม่ได้เป็นเจ้าหน้าที่ ถ้าเป็นเจ้าหน้าที่ ให้ผูกบัญชีด้วยรหัสจากผู้ดูแลระบบ');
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
