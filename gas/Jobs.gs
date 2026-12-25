/** ส่งคำขอจ้าง + ยืนยันพืช (ขั้น 2.2, D15/D31) · ราคาและเงื่อนไขคำนวณ/ตรวจที่หลังบ้านทุกครั้ง ไม่เชื่อค่าจากหน้าเว็บ */
var STALE_DAYS = 120, MAX_PENDING_JOBS = 10, MAX_NOTE = 300, DETOUR = 1.3;

/** Jobs ต้องมีคอลัมน์ผู้ว่าจ้างแทน (owner_name, owner_phone) · ถ้าชีตเก่ายังไม่มี เติมให้เองครั้งเดียว ไม่ต้องรัน setupSystem ซ้ำ */
var JOBS_EXTRA = ['owner_name', 'owner_phone', 'crop_mismatch_at', 'notify_count', 'followup_at', 'cancel_reason'];
function ensureJobColumns_() {
  var sheet = ss_().getSheetByName('Jobs');
  if (!sheet) throw new Error('ไม่พบแผ่นงาน Jobs');
  var have = headers_(sheet), missing = JOBS_EXTRA.filter(function (h) { return have.indexOf(h) < 0; });
  if (missing.length) syncHeaders_(sheet, ASP_SCHEMA.filter(function (d) { return d.name === 'Jobs'; })[0], []);
}

function cropsOf_(s) { return String(s.crops || '').split(',').map(clean_).filter(Boolean); }
function serviceFitsCrop_(s, crop) { var cs = cropsOf_(s); return !cs.length || cs.indexOf('ทุกพืช') >= 0 || cs.indexOf(crop) >= 0; }
function priceForCrop_(s, crop) {
  var m = parseJson_(s.price_by_crop, {});
  if (m[crop] != null && Number(m[crop]) > 0) return Number(m[crop]);
  if (m['ทุกพืช'] != null && Number(m['ทุกพืช']) > 0) return Number(m['ทุกพืช']);
  return null;
}
function todayBkk_() { return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10); }
function distKm_(a, b, c, d) {
  var R = 6371, r = Math.PI / 180, dLa = (c - a) * r, dLo = (d - b) * r;
  var x = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

/** เหตุที่ต้องให้เกษตรกรยืนยันพืช (D15): PAST_HARVEST, STALE, MISMATCH */
function cropReasons_(season, service) {
  var r = [], today = todayBkk_();
  if (season.expected_harvest && String(season.expected_harvest) < today) r.push('PAST_HARVEST');
  var last = String(season.confirmed_at || season.created_at || '').slice(0, 10);
  if (last && (new Date(today).getTime() - new Date(last).getTime()) / 86400000 > STALE_DAYS) r.push('STALE');
  if (!serviceFitsCrop_(service, season.crop)) r.push('MISMATCH');
  return r;
}

/** ใบราคาถึงแปลง · คืน {crop, unit, unit_price, qty, base, travel, travel_unknown, total, km, waived, min_applied, out_of_range} */
function estimate_(provider, service, plot, season, qty) {
  var price = priceForCrop_(service, season.crop);
  if (price == null) throw apiError_('NO_PRICE', 'ASP รายนี้ยังไม่ได้ตั้งราคาสำหรับ' + season.crop + ' ลองโทรสอบถามหรือเลือกบริการอื่น');
  var unit = service.unit, q = unit === 'ไร่' ? Number(season.area_rai) : unit === 'เหมาแปลง' ? 1 : Number(qty);
  if (!isFinite(q) || q <= 0) throw apiError_('BAD_REQUEST', 'ใส่จำนวน' + unit + 'ที่ต้องการ');
  var hasBase = provider.base_lat !== '' && provider.base_lng !== '' && isFinite(Number(provider.base_lat)) && isFinite(Number(provider.base_lng));
  var km = hasBase ? distKm_(Number(provider.base_lat), Number(provider.base_lng), Number(plot.lat), Number(plot.lng)) * DETOUR : 0;
  var fee = { mode: provider.fee_mode || 'ฟรี', free_km: Number(provider.free_km) || 0, bands: parseJson_(provider.fee_bands, []), per_km: Number(provider.fee_per_km) || 0,
    waive_rai: Number(provider.waive_rai) || 0, min_charge: Number(provider.min_charge) || 0 };
  var c = computePrice_({ unit: unit, price: price }, q, km, fee, { sameSubdistrict: !!provider.base_subdistrict && provider.base_subdistrict === plot.subdistrict });
  return { crop: season.crop, unit: unit, unit_price: price, qty: q, base: c.base, travel: c.travel, travel_unknown: !hasBase, total: c.total, km: hasBase ? Math.round(km * 10) / 10 : null,
    waived: c.waived, min_applied: c.minApplied, out_of_range: c.outOfRange };
}

/** โหลดและตรวจความเป็นเจ้าของ/สถานะ แล้วคืน {f, p, svc, plot, season} */
function jobContext_(ctx, payload) {
  var f = farmerOf_(ctx), plot = ownPlot_(f, payload.plot_id);
  var prov = verifiedProviders_().filter(function (x) { return x.provider_id === clean_(payload.provider_id); })[0];
  if (!prov) throw apiError_('NOT_FOUND', 'ไม่พบ ASP รายนี้ หรือยังไม่ได้รับการยืนยัน');
  var svc = dbAll_('Services').filter(function (s) { return s.service_id === clean_(payload.service_id) && s.provider_id === prov.provider_id && s.active === 'ใช่'; })[0];
  if (!svc) throw apiError_('NOT_FOUND', 'ไม่พบบริการนี้ของ ASP');
  var seasons = dbAll_('PlotSeasons').filter(function (s) { return s.plot_id === plot.plot_id && s.status === 'กำลังปลูก'; });
  if (!seasons.length) throw apiError_('NO_SEASON', 'แปลงนี้ยังไม่ได้บอกว่าปลูกอะไร ไปที่ "แปลงของฉัน" แล้วบันทึกพืชก่อน');
  seasons.sort(function (a, b) { return a.plant_month < b.plant_month ? 1 : -1; });
  return { f: f, prov: prov, svc: svc, plot: plot, season: seasons[0] };
}

/** ดูใบราคา + เหตุที่ต้องยืนยันพืช ก่อนส่งจริง */
function jobsQuote_(ctx, payload) {
  payload = payload || {};
  var c = jobContext_(ctx, payload), reasons = cropReasons_(c.season, c.svc);
  var out = { season: { season_id: c.season.season_id, crop: c.season.crop, variety: c.season.variety, plant_month: c.season.plant_month, expected_harvest: c.season.expected_harvest, area_rai: c.season.area_rai },
    reasons: reasons, service: { service_id: c.svc.service_id, name: c.svc.name, unit: c.svc.unit }, estimate: null };
  if (reasons.indexOf('MISMATCH') < 0) out.estimate = estimate_(c.prov, c.svc, c.plot, c.season, payload.qty);
  return out;
}

function jobsCreate_(ctx, payload, opts) {
  opts = opts || {};
  payload = payload || {};
  var c = jobContext_(ctx, payload);
  if (clean_(payload.season_id) !== c.season.season_id) throw apiError_('STALE', 'ข้อมูลพืชของแปลงเปลี่ยนไปแล้ว กรุณาเปิดฟอร์มใหม่แล้วยืนยันพืชอีกครั้ง');
  var reasons = cropReasons_(c.season, c.svc);
  if (reasons.indexOf('MISMATCH') >= 0) throw apiError_('CROP_MISMATCH', 'บริการนี้ไม่ได้ทำ' + c.season.crop + ' เลือกบริการอื่น หรือแก้พืชของแปลงถ้าบันทึกผิด');
  if (payload.crop_confirmed !== true) { var e = apiError_('CROP_CONFIRM_REQUIRED', 'กรุณายืนยันว่าตอนนี้แปลงนี้ปลูก' + c.season.crop + ' หรือบันทึกพืชใหม่'); e.reasons = reasons; throw e; }
  var date = clean_(payload.wanted_date), today = todayBkk_();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(new Date(date).getTime()) || date < today || date > addDays_(today.slice(0, 7), 400)) throw apiError_('BAD_REQUEST', 'เลือกวันที่ต้องการให้ไปทำงาน (ตั้งแต่วันนี้เป็นต้นไป)');
  var note = clean_(payload.note);
  if (note.length > MAX_NOTE) throw apiError_('BAD_REQUEST', 'หมายเหตุยาวเกิน ' + MAX_NOTE + ' ตัวอักษร');
  var bookedBy = 'ตนเอง', ownerName = '', ownerPhone = '';
  if (payload.for_other) {
    ownerName = clean_(payload.for_other.name); ownerPhone = normalizePhone_(payload.for_other.phone);
    if (!ownerName || ownerName.length > 60) throw apiError_('BAD_REQUEST', 'ใส่ชื่อเจ้าของแปลง');
    if (!ownerPhone) throw apiError_('BAD_REQUEST', 'เบอร์เจ้าของแปลงต้องเป็นตัวเลข 10 หลัก ขึ้นต้นด้วย 0');
    if (payload.owner_informed !== true) throw apiError_('BAD_REQUEST', 'ต้องแจ้งเจ้าของแปลงก่อนว่าจะส่งชื่อและเบอร์ให้ ASP ติดต่อ แล้วติ๊กยืนยัน');
    bookedBy = 'แทน';
  }
  var est = estimate_(c.prov, c.svc, c.plot, c.season, payload.qty), actor = actorOf_(ctx), now = new Date().toISOString(), job;
  ensureJobColumns_();
  withLock_(function () {
    var limit = pendingLimit_(ctx), mine = dbAll_('Jobs').filter(function (j) { return j.farmer_id === c.f.farmer_id && j.status === 'รอตอบ'; });
    if (mine.length >= limit) throw pendingError_(limit);
    if (mine.some(function (j) { return j.provider_id === c.prov.provider_id && j.plot_id === c.plot.plot_id && j.service_id === c.svc.service_id; })) throw apiError_('DUPLICATE', 'คุณส่งคำขอเรื่องนี้ไปแล้วและกำลังรอ ASP ตอบ');
    job = dbInsertNoLock_('Jobs', {
      job_id: newId_('j'), farmer_id: c.f.farmer_id, plot_id: c.plot.plot_id, season_id: c.season.season_id, crop_at_request: c.season.crop, crop_confirmed_at: now,
      provider_id: c.prov.provider_id, service_id: c.svc.service_id, booked_by: bookedBy, wanted_date: date, area_rai: c.season.area_rai,
      unit_price: est.unit_price, travel_fee: est.travel === null ? '' : est.travel, discount: 0, estimate_total: est.out_of_range ? '' : est.total,
      status: 'รอตอบ', channel: 'ระบบ', pay_status: '', note: note, requested_at: now, owner_name: ownerName, owner_phone: ownerPhone, group_id: opts.group_id || ''
    }, actor);
    dbUpdateNoLock_('PlotSeasons', c.season.season_id, { confirmed_at: now, updated_by: actor }, actor);
  });
  if (!opts.silent) notifyNewJob_(job, ctx.userId);
  return { job_id: job.job_id, estimate: est };
}

/** รายการคำขอของฉัน (ไม่ส่งเบอร์/พิกัดใคร) */
function jobsMine_(ctx) {
  expireQuotes_();
  var f = farmerOf_(ctx), provs = {}, svcs = {}, plots = {}, revs = {};
  dbAll_('Reviews').forEach(function (r) { revs[r.job_id] = r; });
  dbAll_('Providers').forEach(function (p) { provs[p.provider_id] = p; });
  dbAll_('Services').forEach(function (s) { svcs[s.service_id] = s; });
  dbAll_('Plots').forEach(function (p) { if (p.farmer_id === f.farmer_id) plots[p.plot_id] = p; });
  var allJobs = dbAll_('Jobs');
  var out = allJobs.filter(function (j) { return j.farmer_id === f.farmer_id; }).map(function (j) {
    return { job_id: j.job_id, provider_name: provs[j.provider_id] ? provs[j.provider_id].name : '', service_name: svcs[j.service_id] ? svcs[j.service_id].name : '', plot_label: plots[j.plot_id] ? plots[j.plot_id].label : '',
      crop: j.crop_at_request, area_rai: j.area_rai, wanted_date: j.wanted_date, status: j.status, estimate_total: j.estimate_total === '' ? null : j.estimate_total, booked_by: j.booked_by, requested_at: j.requested_at,
      group_id: j.group_id || '', cancel_reason: j.cancel_reason || '', group: groupSummary_(j, allJobs), plot_id: j.plot_id, provider_id: j.provider_id, service_id: j.service_id, pay_status: j.pay_status || '', crop_mismatch: !!j.crop_mismatch_at,
      can_cancel: ['รอตอบ', 'เสนอราคา', 'ยืนยัน'].indexOf(j.status) >= 0, can_review: j.status === 'เสร็จ' && !revs[j.job_id], review: revs[j.job_id] ? { rating: Number(revs[j.job_id].rating), comment: revs[j.job_id].comment, reply: revs[j.job_id].provider_reply || '' } : null, can_recrop: j.status === 'รอตอบ' || j.status === 'เสนอราคา',
      quote: j.status === 'เสนอราคา' && j.agreed_total !== '' ? { expires_at: quoteExpiry_(j), unit_price: j.unit_price, travel_fee: j.travel_fee === '' ? null : j.travel_fee, discount: j.discount || 0, total: j.agreed_total } : null };
  });
  out.sort(function (a, b) { return a.requested_at < b.requested_at ? 1 : -1; });
  return { jobs: out.slice(0, 100) };
}

// ===== ขั้น 2.3: ฝั่ง ASP =====
var REVEAL_STATUSES = ['ยืนยัน', 'กำลังทำ', 'เสร็จ'];   // D32: เบอร์/พิกัดถึง ASP หลังเกษตรกรยืนยันจ้างเท่านั้น
function monthsSince_(ym) {
  if (!/^\d{4}-\d{2}/.test(String(ym || ''))) return null;
  var t = todayBkk_(); return (Number(t.slice(0, 4)) - Number(ym.slice(0, 4))) * 12 + Number(t.slice(5, 7)) - Number(ym.slice(5, 7));
}
function ownJob_(p, id) {
  var j = dbAll_('Jobs').filter(function (x) { return x.job_id === clean_(id) && x.provider_id === p.provider_id; })[0];
  if (!j) throw apiError_('NOT_FOUND', 'ไม่พบงานนี้');
  return j;
}
function activeProvider_(ctx) {
  var p = ownProvider_(ctx);
  if (p.status !== 'ใช้งาน') throw apiError_('NOT_VERIFIED', 'บัญชี ASP ของคุณยังไม่ได้รับการยืนยันจากเจ้าหน้าที่');
  return p;
}
/** อ่านชีตครั้งเดียวแล้วทำดัชนี (กันอ่านซ้ำต่องาน: หน้างานเข้าเคยอ่านชีต 66 ครั้งต่อการเปิดหนึ่งครั้ง) */
function jobLookups_(providerJobs) {
  var by = function (sheet, key) { var m = {}; dbAll_(sheet).forEach(function (r) { m[r[key]] = r; }); return m; };
  var gc = {}; (providerJobs || []).forEach(function (x) { if (x.group_id && x.status !== 'ยกเลิก') gc[x.group_id] = (gc[x.group_id] || 0) + 1; });
  return { users: by('Users', 'user_id'), farmers: by('Farmers', 'farmer_id'), plots: by('Plots', 'plot_id'), seasons: by('PlotSeasons', 'season_id'), svcs: by('Services', 'service_id'), reviews: by('Reviews', 'job_id'), groupCount: providerJobs ? gc : null };
}
function jobForAsp_(j, p, L) {
  L = L || jobLookups_(null);
  var f = L.farmers[j.farmer_id] || {}, plot = L.plots[j.plot_id] || {}, season = L.seasons[j.season_id] || {}, svc = L.svcs[j.service_id] || {};
  var hasBase = p.base_lat !== '' && p.base_lng !== '' && isFinite(Number(p.base_lat)) && plot.lat !== '' && plot.lat != null && isFinite(Number(plot.lat));
  var km = hasBase ? Math.round(distKm_(Number(p.base_lat), Number(p.base_lng), Number(plot.lat), Number(plot.lng)) * DETOUR * 10) / 10 : null;
  var reveal = REVEAL_STATUSES.indexOf(j.status) >= 0, proxy = j.booked_by === 'แทน';
  var out = { job_id: j.job_id, group_id: j.group_id || '', group_count: j.group_id ? (L.groupCount ? (L.groupCount[j.group_id] || 0) : groupJobs_(j.group_id, function (x) { return x.provider_id === j.provider_id && x.status !== 'ยกเลิก'; }).length) : 0, status: j.status, channel: j.channel, service_id: j.service_id, service_name: svc.name || '', unit: svc.unit || '', crop: j.crop_at_request, crop_confirmed_at: j.crop_confirmed_at,
    plant_month: season.plant_month || '', crop_age_months: monthsSince_(season.plant_month), area_rai: j.area_rai, wanted_date: j.wanted_date, district: plot.district || '', subdistrict: plot.subdistrict || '',
    km: km, note: j.note, requested_at: j.requested_at, estimate_total: j.estimate_total === '' ? null : j.estimate_total, unit_price: j.unit_price, travel_fee: j.travel_fee === '' ? null : j.travel_fee,
    discount: j.discount || 0, agreed_total: j.agreed_total === '' ? null : j.agreed_total, pay_status: j.pay_status || '', done_at: j.done_at || '', quote_expires_at: j.status === 'เสนอราคา' ? quoteExpiry_(j) : null, cancel_reason: j.cancel_reason || '', review: (function () { var r = L.reviews[j.job_id]; return r ? { rating: Number(r.rating), comment: r.comment, reply: r.provider_reply || '' } : null; })(), crop_mismatch: !!j.crop_mismatch_at, booked_by: j.booked_by,
    farmer_name: j.farmer_id ? (proxy ? j.owner_name : f.name) : j.owner_name, revealed: reveal || !j.farmer_id, contact_unverified: phoneUnverified_(L.users[f.user_id]) };
  if (out.revealed) { out.phone = proxy || !j.farmer_id ? j.owner_phone : f.phone; if (plot.lat !== '' && plot.lat != null) { out.lat = Number(plot.lat); out.lng = Number(plot.lng); } }
  out.farmer_name = reveal || !j.farmer_id ? out.farmer_name : '';   // ก่อนยืนยันจ้าง ไม่เปิดชื่อ
  return out;
}

function jobsIncoming_(ctx) {
  expireQuotes_();
  var p = activeProvider_(ctx);
  var mine = dbAll_('Jobs').filter(function (j) { return j.provider_id === p.provider_id; });
  mine.sort(function (a, b) { return a.requested_at < b.requested_at ? 1 : -1; });
  var L = jobLookups_(mine);
  return { jobs: mine.slice(0, 100).map(function (j) { return jobForAsp_(j, p, L); }) };
}
function jobsAspGet_(ctx, payload) {
  var p = activeProvider_(ctx); return jobForAsp_(ownJob_(p, (payload || {}).job_id), p);
}

/** ASP ส่งราคา: คิดยอดรวมที่หลังบ้านเอง = จำนวน × ราคาต่อหน่วย + ค่าเคลื่อนย้าย (ไม่ต่ำกว่าค่าจ้างขั้นต่ำ) − ส่วนลด */
function jobsOffer_(ctx, payload) {
  payload = payload || {};
  var p = activeProvider_(ctx), j = ownJob_(p, payload.job_id);
  if (j.status !== 'รอตอบ' && j.status !== 'เสนอราคา') throw apiError_('BAD_STATE', 'งานนี้อยู่ในสถานะ "' + j.status + '" เสนอราคาไม่ได้แล้ว');
  if (!j.crop_confirmed_at) throw apiError_('BAD_STATE', 'รอเกษตรกรยืนยันพืชใหม่ก่อน จึงจะเสนอราคาได้');
  var svc = dbAll_('Services').filter(function (s) { return s.service_id === j.service_id; })[0];
  var price = num_(payload.unit_price, 1, PRICE_MAX, 'ราคาต่อหน่วย'), disc = payload.discount === '' || payload.discount == null ? 0 : num_(payload.discount, 0, PRICE_MAX, 'ส่วนลด');
  var travel = payload.travel_fee === '' || payload.travel_fee == null ? (j.travel_fee === '' ? 0 : Number(j.travel_fee)) : num_(payload.travel_fee, 0, PRICE_MAX, 'ค่าเคลื่อนย้าย');
  var qty = svc.unit === 'ไร่' ? Number(j.area_rai) : svc.unit === 'เหมาแปลง' ? 1 : num_(payload.qty, 0.01, 100000, 'จำนวน' + svc.unit);
  var sub = Math.round(price * qty) + travel, minC = Number(p.min_charge) || 0;
  if (minC > sub) sub = minC;
  var total = Math.max(0, sub - disc), now = new Date().toISOString(), actor = actorOf_(ctx);
  withLock_(function () { dbUpdateNoLock_('Jobs', j.job_id, { unit_price: price, travel_fee: travel, discount: disc, agreed_total: total, status: 'เสนอราคา', quoted_at: now }, actor); });
  notifyOffer_(j, total, ctx.userId, now);
  return { job_id: j.job_id, status: 'เสนอราคา', total: total };
}
function jobsDecline_(ctx, payload) {
  var p = activeProvider_(ctx), j = ownJob_(p, (payload || {}).job_id);
  if (j.status !== 'รอตอบ' && j.status !== 'เสนอราคา') throw apiError_('BAD_STATE', 'งานนี้อยู่ในสถานะ "' + j.status + '" ปฏิเสธไม่ได้แล้ว');
  withLock_(function () { dbUpdateNoLock_('Jobs', j.job_id, { status: 'ยกเลิก', cancelled_at: new Date().toISOString() }, actorOf_(ctx)); });
  noteJob_('decline', j, ctx.userId);
  return { job_id: j.job_id, status: 'ยกเลิก' };
}
/** "พืชไม่ตรงกับที่แจ้ง": กลับไปรอเกษตรกรยืนยันพืช ไม่นับเป็นการปฏิเสธงาน */
function jobsCropMismatch_(ctx, payload) {
  ensureJobColumns_();
  var p = activeProvider_(ctx), j = ownJob_(p, (payload || {}).job_id);
  if (['รอตอบ', 'เสนอราคา', 'ยืนยัน', 'กำลังทำ'].indexOf(j.status) < 0) throw apiError_('BAD_STATE', 'งานนี้อยู่ในสถานะ "' + j.status + '" แล้ว');
  withLock_(function () { dbUpdateNoLock_('Jobs', j.job_id, { status: 'รอตอบ', crop_mismatch_at: new Date().toISOString(), crop_confirmed_at: '', agreed_total: '', quoted_at: '', confirmed_at: '', started_at: '' }, actorOf_(ctx)); });
  noteJob_('mismatch', j, ctx.userId);
  return { job_id: j.job_id, status: 'รอตอบ' };
}
/** เกษตรกรยืนยัน/เปลี่ยนพืชในคำขอที่ส่งไปแล้ว · พืชเปลี่ยนหลังเสนอราคา = กลับไปรอเสนอราคา (D15) */
function jobsRecrop_(ctx, payload) {
  payload = payload || {};
  ensureJobColumns_();
  var f = farmerOf_(ctx), j = dbAll_('Jobs').filter(function (x) { return x.job_id === clean_(payload.job_id) && x.farmer_id === f.farmer_id; })[0];
  if (!j) throw apiError_('NOT_FOUND', 'ไม่พบงานนี้');
  if (j.status !== 'รอตอบ' && j.status !== 'เสนอราคา') throw apiError_('BAD_STATE', 'งานนี้ยืนยันจ้างหรือปิดไปแล้ว เปลี่ยนพืชไม่ได้ ยกเลิกแล้วขอใหม่ หรือโทรคุยกับ ASP');
  if (payload.crop_confirmed !== true) throw apiError_('CROP_CONFIRM_REQUIRED', 'กรุณายืนยันพืชของแปลงนี้');
  var plot = ownPlot_(f, j.plot_id), svc = dbAll_('Services').filter(function (s) { return s.service_id === j.service_id; })[0], prov = dbAll_('Providers').filter(function (x) { return x.provider_id === j.provider_id; })[0];
  var seasons = dbAll_('PlotSeasons').filter(function (s) { return s.plot_id === plot.plot_id && s.status === 'กำลังปลูก'; });
  if (!seasons.length) throw apiError_('NO_SEASON', 'แปลงนี้ยังไม่ได้บอกว่าปลูกอะไร ไปที่ "แปลงของฉัน" แล้วบันทึกพืชก่อน');
  seasons.sort(function (a, b) { return a.plant_month < b.plant_month ? 1 : -1; });
  var season = seasons[0];
  if (!serviceFitsCrop_(svc, season.crop)) throw apiError_('CROP_MISMATCH', 'บริการนี้ไม่ได้ทำ' + season.crop + ' ยกเลิกคำขอนี้แล้วเลือกบริการอื่น');
  var now = new Date().toISOString(), patch = { season_id: season.season_id, crop_at_request: season.crop, area_rai: season.area_rai, crop_confirmed_at: now, crop_mismatch_at: '' };
  var changed = season.season_id !== j.season_id || season.crop !== j.crop_at_request;
  if (changed) {
    if (j.status === 'เสนอราคา') { patch.status = 'รอตอบ'; patch.agreed_total = ''; patch.quoted_at = ''; }
    if (svc.unit === 'ไร่' || svc.unit === 'เหมาแปลง') {
      var est = estimate_(prov, svc, plot, season, 1); patch.unit_price = est.unit_price; patch.travel_fee = est.travel === null ? '' : est.travel; patch.estimate_total = est.out_of_range ? '' : est.total;
    }
  }
  withLock_(function () { dbUpdateNoLock_('Jobs', j.job_id, patch, actorOf_(ctx)); dbUpdateNoLock_('PlotSeasons', season.season_id, { confirmed_at: now, updated_by: actorOf_(ctx) }, actorOf_(ctx)); });
  if (changed || j.crop_mismatch_at) { j.crop_at_request = season.crop; j.area_rai = season.area_rai; noteJob_('recrop', j, ctx.userId); }
  return { job_id: j.job_id, status: patch.status || j.status, crop: season.crop };
}
/** ASP บันทึกงานที่ตกลงกันทางโทรศัพท์ (ไม่มีบัญชีเกษตรกร) */
function jobsLog_(ctx, payload) {
  payload = payload || {};
  var p = activeProvider_(ctx);
  var svc = dbAll_('Services').filter(function (s) { return s.service_id === clean_(payload.service_id) && s.provider_id === p.provider_id && s.active === 'ใช่'; })[0];
  if (!svc) throw apiError_('NOT_FOUND', 'ไม่พบบริการนี้ของคุณ');
  var name = clean_(payload.customer_name), crop = clean_(payload.crop), phone = payload.customer_phone ? normalizePhone_(payload.customer_phone) : '';
  if (!name || name.length > 60) throw apiError_('BAD_REQUEST', 'ใส่ชื่อผู้ว่าจ้าง');
  if (payload.customer_phone && !phone) throw apiError_('BAD_REQUEST', 'เบอร์โทรต้องเป็นตัวเลข 10 หลัก ขึ้นต้นด้วย 0 หรือเว้นว่างไว้');
  if (!crop || crop.length > 40) throw apiError_('BAD_REQUEST', 'ใส่ชื่อพืช');
  var rai = num_(payload.area_rai, 0.01, 10000, 'พื้นที่ (ไร่)'), total = num_(payload.agreed_total, 0, PRICE_MAX, 'ราคาที่ตกลง');
  var date = clean_(payload.wanted_date); if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(new Date(date).getTime())) throw apiError_('BAD_REQUEST', 'เลือกวันที่ทำงาน');
  var note = clean_(payload.note); if (note.length > MAX_NOTE) throw apiError_('BAD_REQUEST', 'หมายเหตุยาวเกิน ' + MAX_NOTE + ' ตัวอักษร');
  ensureJobColumns_();
  var now = new Date().toISOString(), job;
  withLock_(function () {
    job = dbInsertNoLock_('Jobs', { job_id: newId_('j'), farmer_id: '', plot_id: '', season_id: '', crop_at_request: crop, provider_id: p.provider_id, service_id: svc.service_id, booked_by: 'ASP บันทึก',
      wanted_date: date, area_rai: rai, agreed_total: total, status: 'ยืนยัน', channel: 'โทร', note: note, requested_at: now, confirmed_at: now, owner_name: name, owner_phone: phone }, actorOf_(ctx));
  });
  return { job_id: job.job_id };
}
