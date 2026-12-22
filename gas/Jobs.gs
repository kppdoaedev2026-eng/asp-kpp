/** ส่งคำขอจ้าง + ยืนยันพืช (ขั้น 2.2, D15/D31) · ราคาและเงื่อนไขคำนวณ/ตรวจที่หลังบ้านทุกครั้ง ไม่เชื่อค่าจากหน้าเว็บ */
var STALE_DAYS = 120, MAX_PENDING_JOBS = 10, MAX_NOTE = 300, DETOUR = 1.3;

/** Jobs ต้องมีคอลัมน์ผู้ว่าจ้างแทน (owner_name, owner_phone) · ถ้าชีตเก่ายังไม่มี เติมให้เองครั้งเดียว ไม่ต้องรัน setupSystem ซ้ำ */
var JOBS_EXTRA = ['owner_name', 'owner_phone'];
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

function jobsCreate_(ctx, payload) {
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
    var mine = dbAll_('Jobs').filter(function (j) { return j.farmer_id === c.f.farmer_id && j.status === 'รอตอบ'; });
    if (mine.length >= MAX_PENDING_JOBS) throw apiError_('LIMIT', 'มีคำขอที่รอตอบอยู่ ' + MAX_PENDING_JOBS + ' รายการแล้ว รอ ASP ตอบก่อน');
    if (mine.some(function (j) { return j.provider_id === c.prov.provider_id && j.plot_id === c.plot.plot_id && j.service_id === c.svc.service_id; })) throw apiError_('DUPLICATE', 'คุณส่งคำขอเรื่องนี้ไปแล้วและกำลังรอ ASP ตอบ');
    job = dbInsertNoLock_('Jobs', {
      job_id: newId_('j'), farmer_id: c.f.farmer_id, plot_id: c.plot.plot_id, season_id: c.season.season_id, crop_at_request: c.season.crop, crop_confirmed_at: now,
      provider_id: c.prov.provider_id, service_id: c.svc.service_id, booked_by: bookedBy, wanted_date: date, area_rai: c.season.area_rai,
      unit_price: est.unit_price, travel_fee: est.travel === null ? '' : est.travel, discount: 0, estimate_total: est.out_of_range ? '' : est.total,
      status: 'รอตอบ', channel: 'ระบบ', pay_status: '', note: note, requested_at: now, owner_name: ownerName, owner_phone: ownerPhone
    }, actor);
    dbUpdateNoLock_('PlotSeasons', c.season.season_id, { confirmed_at: now, updated_by: actor }, actor);
  });
  return { job_id: job.job_id, estimate: est };
}

/** รายการคำขอของฉัน (ไม่ส่งเบอร์/พิกัดใคร) */
function jobsMine_(ctx) {
  var f = farmerOf_(ctx), provs = {}, svcs = {}, plots = {};
  dbAll_('Providers').forEach(function (p) { provs[p.provider_id] = p; });
  dbAll_('Services').forEach(function (s) { svcs[s.service_id] = s; });
  dbAll_('Plots').forEach(function (p) { if (p.farmer_id === f.farmer_id) plots[p.plot_id] = p; });
  var out = dbAll_('Jobs').filter(function (j) { return j.farmer_id === f.farmer_id; }).map(function (j) {
    return { job_id: j.job_id, provider_name: provs[j.provider_id] ? provs[j.provider_id].name : '', service_name: svcs[j.service_id] ? svcs[j.service_id].name : '', plot_label: plots[j.plot_id] ? plots[j.plot_id].label : '',
      crop: j.crop_at_request, area_rai: j.area_rai, wanted_date: j.wanted_date, status: j.status, estimate_total: j.estimate_total === '' ? null : j.estimate_total, booked_by: j.booked_by, requested_at: j.requested_at };
  });
  out.sort(function (a, b) { return a.requested_at < b.requested_at ? 1 : -1; });
  return { jobs: out.slice(0, 100) };
}
