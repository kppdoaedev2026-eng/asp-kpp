/** ราคาและค่าเคลื่อนย้ายของ ASP (ขั้น 1.6, D7/D28) · สูตรเดียวกับ web/js/pricing.js (เทสต์เทียบกันทุกกรณี) */
var FEE_MODES = ['ฟรี', 'ช่วงระยะ', 'ต่อกม.'];
var MAX_BANDS = 6, MAX_CROPS = 20, PRICE_MAX = 1000000;

/**
 * คิดราคารวมถึงแปลง
 * svc = {unit, price} · qty = จำนวนตามหน่วย (ไร่/ตัน/ชั่วโมง; เหมาแปลง = 1) · distKm = ระยะถึงแปลง
 * fee = {mode, free_km, bands:[{to,fee}], per_km, waive_rai, min_charge}
 * ผล: {base, travel (null = เกินพื้นที่ที่รับ ตามตกลง), waived, minApplied, total}
 */
function computePrice_(svc, qty, distKm, fee, opts) {
  opts = opts || {};
  var unitQty = svc.unit === 'เหมาแปลง' ? 1 : Number(qty);
  var base = Math.round(Number(svc.price) * unitQty);
  var travel = 0, waived = false, outOfRange = false;
  var free = Number(fee.free_km) || 0, mode = fee.mode || 'ฟรี';
  if (mode !== 'ฟรี' && distKm > free) {
    if (mode === 'ต่อกม.') travel = Math.round((distKm - free) * (Number(fee.per_km) || 0));
    else {
      var bands = (fee.bands || []).slice().sort(function (a, b) { return a.to - b.to; }), hit = null;
      for (var i = 0; i < bands.length; i++) if (distKm <= bands[i].to) { hit = bands[i]; break; }
      if (hit) travel = Math.round(hit.fee); else { travel = null; outOfRange = true; }
    }
  }
  if (travel && Number(fee.waive_rai) > 0 && svc.unit === 'ไร่' && unitQty >= Number(fee.waive_rai) && opts.sameSubdistrict !== false) { travel = 0; waived = true; }
  var sub = base + (travel || 0), total = sub, minApplied = false;
  if (Number(fee.min_charge) > 0 && sub < Number(fee.min_charge)) { total = Number(fee.min_charge); minApplied = true; }
  return { base: base, travel: travel, waived: waived, outOfRange: outOfRange, minApplied: minApplied, total: total };
}

function ownProvider_(ctx) {
  var p = providerByLine_(ctx.lineUserId);
  if (!p) throw apiError_('NOT_PROVIDER', 'บัญชี LINE นี้ยังไม่ได้สมัครเป็น ASP');
  return p;
}
function parseJson_(s, fallback) { try { var v = JSON.parse(s); return v == null ? fallback : v; } catch (e) { return fallback; } }

function pricingGet_(ctx) {
  var p = ownProvider_(ctx);
  var svcs = dbAll_('Services').filter(function (s) { return s.provider_id === p.provider_id && s.active === 'ใช่'; });
  return {
    provider_id: p.provider_id, name: p.name, status: p.status,
    fee: { mode: p.fee_mode || 'ฟรี', free_km: Number(p.free_km) || 0, bands: parseJson_(p.fee_bands, []), per_km: Number(p.fee_per_km) || 0, waive_rai: Number(p.waive_rai) || 0, min_charge: Number(p.min_charge) || 0 },
    services: svcs.map(function (s) { return { service_id: s.service_id, cat_id: s.cat_id, name: s.name, unit: s.unit, prices: parseJson_(s.price_by_crop, {}) }; })
  };
}

function num_(v, lo, hi, label) {
  var n = Number(v);
  if (v === '' || v == null || !isFinite(n) || n < lo || n > hi) throw apiError_('BAD_REQUEST', label + ' ต้องเป็นตัวเลขระหว่าง ' + lo + ' ถึง ' + hi);
  return n;
}

function pricingSave_(ctx, payload) {
  var p = ownProvider_(ctx);
  payload = payload || {};
  var f = payload.fee || {};
  if (FEE_MODES.indexOf(f.mode) < 0) throw apiError_('BAD_REQUEST', 'เลือกรูปแบบค่าเคลื่อนย้าย');
  var free = num_(f.free_km === '' || f.free_km == null ? 0 : f.free_km, 0, 100, 'ระยะฟรี (กม.)');
  var perKm = f.mode === 'ต่อกม.' ? num_(f.per_km, 0, 1000, 'ค่าต่อกิโลเมตร') : 0;
  var bands = [];
  if (f.mode === 'ช่วงระยะ') {
    if (!Array.isArray(f.bands) || !f.bands.length) throw apiError_('BAD_REQUEST', 'ใส่ช่วงระยะอย่างน้อย 1 ช่วง');
    if (f.bands.length > MAX_BANDS) throw apiError_('BAD_REQUEST', 'ใส่ช่วงระยะได้ไม่เกิน ' + MAX_BANDS + ' ช่วง');
    var prev = free;
    f.bands.forEach(function (b, i) {
      var to = num_(b.to, 0, 500, 'ช่วงที่ ' + (i + 1) + ' ถึง (กม.)'), fee = num_(b.fee, 0, 100000, 'ช่วงที่ ' + (i + 1) + ' ค่าเคลื่อนย้าย');
      if (to <= prev) throw apiError_('BAD_REQUEST', 'ช่วงที่ ' + (i + 1) + ': ระยะ "ถึง" ต้องมากกว่า ' + prev + ' กม. (ช่วงก่อนหน้า/ระยะฟรี)');
      bands.push({ to: to, fee: fee }); prev = to;
    });
  }
  var waive = f.waive_rai === '' || f.waive_rai == null ? 0 : num_(f.waive_rai, 0, 10000, 'งานใหญ่ยกเว้น (ไร่)');
  var minCharge = f.min_charge === '' || f.min_charge == null ? 0 : num_(f.min_charge, 0, PRICE_MAX, 'ค่าจ้างขั้นต่ำ');
  var own = dbAll_('Services').filter(function (s) { return s.provider_id === p.provider_id; }), byId = {};
  own.forEach(function (s) { byId[s.service_id] = s; });
  var updates = [];
  (payload.services || []).forEach(function (sv) {
    var s = byId[sv.service_id];
    if (!s) throw apiError_('FORBIDDEN', 'ไม่พบบริการนี้ในรายการของคุณ');
    if (PRICE_UNITS.indexOf(sv.unit) < 0) throw apiError_('BAD_REQUEST', '"' + s.name + '": หน่วยราคาไม่ถูกต้อง');
    var keys = Object.keys(sv.prices || {});
    if (!keys.length) throw apiError_('BAD_REQUEST', '"' + s.name + '": ใส่ราคาอย่างน้อย 1 ราคา');
    if (keys.length > MAX_CROPS) throw apiError_('BAD_REQUEST', '"' + s.name + '": แยกราคาตามพืชได้ไม่เกิน ' + MAX_CROPS + ' พืช');
    var clean = {};
    keys.forEach(function (k) {
      var name = clean_(k);
      if (!name || name.length > 40) throw apiError_('BAD_REQUEST', '"' + s.name + '": ชื่อพืชว่างหรือยาวเกินไป');
      var pr = Number(sv.prices[k]);
      if (!isFinite(pr) || pr <= 0 || pr > PRICE_MAX) throw apiError_('BAD_REQUEST', '"' + s.name + '" (' + name + '): ราคาต้องมากกว่า 0 และไม่เกิน ' + PRICE_MAX.toLocaleString());
      clean[name] = pr;
    });
    updates.push({ id: s.service_id, patch: { unit: sv.unit, price_by_crop: JSON.stringify(clean) } });
  });
  var actor = actorOf_(ctx);
  withLock_(function () {
    dbUpdateNoLock_('Providers', p.provider_id, { fee_mode: f.mode, free_km: free, fee_bands: JSON.stringify(bands), fee_per_km: perKm, waive_rai: waive, min_charge: minCharge }, actor);
    updates.forEach(function (u) { dbUpdateNoLock_('Services', u.id, u.patch, actor); });
  });
  return pricingGet_(ctx);
}
