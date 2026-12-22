/** ค้นหาและดู ASP สำหรับเกษตรกร (ขั้น 1.3) · ส่งเฉพาะ ASP ที่ยืนยันแล้ว (status = ใช้งาน) และเฉพาะข้อมูลที่เปิดเผยได้ */
var SEARCH_MAX = 100;
// คำที่เกษตรกรพิมพ์ → หมวด (cat_id) ให้ค้นหา "ไถ" "โดรน" เจอถูกหมวดแม้ชื่อบริการไม่มีคำนั้น
var SEARCH_SYNONYMS = {
  'ไถ': 'soil', 'พรวน': 'soil', 'ยกร่อง': 'soil', 'เตรียมดิน': 'soil',
  'ปลูก': 'plant', 'หยอด': 'plant',
  'ปุ๋ย': 'care', 'ดูแล': 'care', 'ตัดหญ้า': 'care',
  'โดรน': 'drone', 'พ่นยา': 'drone', 'พ่น': 'drone',
  'เกี่ยว': 'harvest', 'รถเกี่ยว': 'harvest', 'เก็บเกี่ยว': 'harvest', 'ขุด': 'harvest',
  'ขนส่ง': 'haul', 'บรรทุก': 'haul', 'รถสิบล้อ': 'haul',
  'เศษซาก': 'residue', 'ไม่เผา': 'residue', 'อัดฟาง': 'residue', 'สับ': 'residue',
  'ตรวจดิน': 'lab', 'ที่ปรึกษา': 'lab'
};

function requireConsented_(ctx) {
  var f = findFarmer_(ctx.lineUserId);
  if (!f || !f.consent_at || String(f.consent_version) !== CONSENT_VERSION) throw apiError_('CONSENT_REQUIRED', 'กรุณายอมรับความยินยอมข้อมูลส่วนบุคคลก่อนใช้งาน');
  return ctx;
}

function priceOf_(service) {
  try {
    var m = JSON.parse(service.price_by_crop || '{}'), vals = Object.keys(m).map(function (k) { return Number(m[k]); }).filter(isFinite);
    return vals.length ? Math.min.apply(null, vals) : null;
  } catch (e) { return null; }
}

function publicService_(s) {
  return { service_id: s.service_id, cat_id: s.cat_id, name: s.name, crops: String(s.crops || '').split(',').map(clean_).filter(Boolean), unit: s.unit, price: priceOf_(s), machine: s.machine || '' };
}

/** รูปแบบ ASP ที่ส่งไปหน้าเว็บ: เบอร์โทรเฉพาะที่ ASP ยินยอมแสดง ไม่ส่งพิกัด/รหัส LINE/ข้อมูลภายใน */
function publicProvider_(p, svcs) {
  return {
    provider_id: p.provider_id, name: p.name, type: p.type,
    districts: String(p.districts).split(',').map(clean_).filter(Boolean),
    subdistrict: p.base_subdistrict || '', available: p.availability !== 'เต็ม',
    machine_count: p.machine_count === '' ? null : p.machine_count,
    phone: p.show_public === 'ใช่' ? String(p.phone) : null,
    lat: pinOk_(p) ? Number(p.base_lat) : null, lng: pinOk_(p) ? Number(p.base_lng) : null, // จุดจอดแสดงเฉพาะ ASP ที่ยินยอม (show_public)
    trained: hasTraining_(p), // ป้าย "ผ่านการอบรมจาก สนง.เกษตร" มาจากบันทึกของเจ้าหน้าที่เท่านั้น
    verified: true, verified_by_office: true, rating_avg: p.rating_avg === '' ? null : p.rating_avg,
    services: svcs.map(publicService_)
  };
}

function pinOk_(p) { return p.show_public === 'ใช่' && p.base_lat !== '' && p.base_lat != null && p.base_lng !== '' && p.base_lng != null; }

function verifiedProviders_() { return dbAll_('Providers').filter(function (p) { return p.status === 'ใช้งาน'; }); }

function aspSearch_(ctx, payload) {
  payload = payload || {};
  var q = clean_(payload.q).toLowerCase(), catId = clean_(payload.cat_id), district = clean_(payload.district), crop = clean_(payload.crop);
  var synCats = [];
  if (q) Object.keys(SEARCH_SYNONYMS).forEach(function (k) { if (q.indexOf(k) >= 0 && synCats.indexOf(SEARCH_SYNONYMS[k]) < 0) synCats.push(SEARCH_SYNONYMS[k]); });
  var allSvc = dbAll_('Services').filter(function (s) { return s.active === 'ใช่'; });
  var byProv = {}; allSvc.forEach(function (s) { (byProv[s.provider_id] = byProv[s.provider_id] || []).push(s); });
  var out = [];
  verifiedProviders_().forEach(function (p) {
    if (district && String(p.districts).split(',').map(clean_).indexOf(district) < 0) return;
    var match = (byProv[p.provider_id] || []).filter(function (s) {
      if (catId && s.cat_id !== catId) return false;
      if (crop) {
        var cs = String(s.crops || '').split(',').map(clean_).filter(Boolean);
        if (cs.length && cs.indexOf(crop) < 0 && cs.indexOf('ทุกพืช') < 0) return false;
      }
      if (q) {
        var hay = (s.name + ' ' + s.crops + ' ' + s.machine + ' ' + p.name).toLowerCase();
        if (hay.indexOf(q) < 0 && synCats.indexOf(s.cat_id) < 0) return false;
      }
      return true;
    });
    if (!match.length) return;
    var pub = publicProvider_(p, match);
    pub.min_price = Math.min.apply(null, match.map(function (s) { return priceOf_(s); }).filter(function (x) { return x != null; }).concat([Infinity]));
    if (pub.min_price === Infinity) pub.min_price = null;
    out.push(pub);
  });
  // ลำดับเริ่มต้น (D23): ว่างก่อน แล้วราคาเบื้องต้นถูกสุด แล้วชื่อ
  out.sort(function (a, b) {
    if (a.available !== b.available) return a.available ? -1 : 1;
    var pa = a.min_price == null ? Infinity : a.min_price, pb = b.min_price == null ? Infinity : b.min_price;
    if (pa !== pb) return pa - pb;
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  });
  return { total: out.length, items: out.slice(0, SEARCH_MAX) };
}

function aspGet_(ctx, payload) {
  var id = clean_(payload && payload.provider_id);
  var p = verifiedProviders_().filter(function (x) { return x.provider_id === id; })[0];
  if (!p) throw apiError_('NOT_FOUND', 'ไม่พบ ASP รายนี้ หรือยังไม่ได้รับการยืนยัน');
  var svcs = dbAll_('Services').filter(function (s) { return s.provider_id === id && s.active === 'ใช่'; });
  var out = publicProvider_(p, svcs); out.reviews = recentReviews_(id); return out;
}
