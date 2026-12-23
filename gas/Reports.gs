/** รายงานผลการส่งเสริม ASP (ขั้น 2.8, D36) + พยากรณ์ความต้องการรายตำบล (ขั้น 2.9, D37)
 *  รายงาน: เจ้าหน้าที่อำเภอเห็นเฉพาะอำเภอตัวเอง จังหวัดเห็นทุกอำเภอ · ไม่มีชื่อ/เบอร์เกษตรกร มีแต่ตัวเลขรวม
 *  พยากรณ์: แสดงเป็นยอดรวมรายตำบลเท่านั้น ไม่เปิดเผยแปลงรายตัว ตำบลที่มีแปลงน้อยกว่า FORECAST_MIN_PLOTS ไม่แสดง */
var FORECAST_WEEKS = 4, FORECAST_MIN_RAI = 50, FORECAST_MIN_PLOTS = 3;

function jobDistrict_(j, plots, provs) {
  if (j.plot_id && plots[j.plot_id]) return plots[j.plot_id].district;
  var p = provs[j.provider_id]; return p ? clean_(String(p.districts).split(',')[0]) : '';   // งานที่ ASP จดเอง (ไม่มีแปลง) นับที่อำเภอแรกของ ASP
}
function monthOfJob_(j) { return String(j.requested_at || j.confirmed_at || '').slice(0, 7); }

/** from/to = 'YYYY-MM' (นับตามเดือนที่ส่งคำขอ) · คืนแถวรายอำเภอ×เดือน */
function reportSummary_(staff, payload) {
  payload = payload || {};
  var from = clean_(payload.from) || '0000-00', to = clean_(payload.to) || '9999-99';
  if (!/^\d{4}-\d{2}$/.test(from) || !/^\d{4}-\d{2}$/.test(to) || from > to) throw apiError_('BAD_REQUEST', 'เลือกช่วงเดือนให้ถูกต้อง (เดือนเริ่มต้องไม่เกินเดือนสิ้นสุด)');
  var mine = staffDistricts_(staff), plots = {}, provs = {}, rows = {};
  dbAll_('Plots').forEach(function (p) { plots[p.plot_id] = p; }); dbAll_('Providers').forEach(function (p) { provs[p.provider_id] = p; });
  dbAll_('Jobs').forEach(function (j) {
    var m = monthOfJob_(j); if (!m || m < from || m > to || j.status === 'ยกเลิก') return;
    var d = jobDistrict_(j, plots, provs); if (staff.level !== 'จังหวัด' && mine.indexOf(d) < 0) return;
    var k = m + '|' + d, r = rows[k] = rows[k] || { month: m, district: d, jobs: 0, done: 0, rai: 0, value: 0, _f: {}, _a: {}, saved_yes: 0, saved_answers: 0, price_better: 0, price_answers: 0 };
    r.jobs++;
    if (j.status === 'เสร็จ') {
      r.done++; r.rai += Number(j.area_rai) || 0; r.value += Number(j.agreed_total) || 0;
      if (j.farmer_id) r._f[j.farmer_id] = 1; r._a[j.provider_id] = 1;
      if (j.after_saved_time) { r.saved_answers++; if (j.after_saved_time === 'ใช่') r.saved_yes++; }
      if (j.after_price_vs_before) { r.price_answers++; if (j.after_price_vs_before === 'ดีกว่าเดิม') r.price_better++; }
    }
  });
  var out = Object.keys(rows).sort().map(function (k) { var r = rows[k];
    return { month: r.month, district: r.district, jobs: r.jobs, done: r.done, rai: Math.round(r.rai * 100) / 100, value: r.value, asp_income: r.value, farmers: Object.keys(r._f).length, asps: Object.keys(r._a).length,
      saved_yes: r.saved_yes, saved_answers: r.saved_answers, price_better: r.price_better, price_answers: r.price_answers }; });
  var t = { jobs: 0, done: 0, rai: 0, value: 0 }; out.forEach(function (r) { t.jobs += r.jobs; t.done += r.done; t.rai += r.rai; t.value += r.value; }); t.rai = Math.round(t.rai * 100) / 100;
  return { from: from, to: to, rows: out, total: t, note: 'งานที่ยกเลิกไม่นับ · ไร่/มูลค่า/รายได้ นับเฉพาะงานที่สถานะ "เสร็จ" · มูลค่าคือยอดที่ตกลงหรือที่ ASP บันทึกตอนปิดงาน' };
}

/** พยากรณ์: พื้นที่ที่จะครบอายุเก็บเกี่ยวใน FORECAST_WEEKS สัปดาห์ข้างหน้า รวมรายตำบล×พืช */
function forecastRows_(districts, cropFilter) {
  var today = todayBkk_(), end = new Date(Date.parse(today) + FORECAST_WEEKS * 7 * 86400000).toISOString().slice(0, 10);
  var plots = {}; dbAll_('Plots').forEach(function (p) { plots[p.plot_id] = p; });
  var acc = {};
  dbAll_('PlotSeasons').forEach(function (s) {
    if (s.status !== 'กำลังปลูก' || !s.expected_harvest) return;
    var h = String(s.expected_harvest).slice(0, 10); if (h < today || h > end) return;
    var p = plots[s.plot_id]; if (!p || districts.indexOf(p.district) < 0) return;
    if (cropFilter && !cropFilter(s.crop)) return;
    var k = p.district + '|' + p.subdistrict + '|' + s.crop, a = acc[k] = acc[k] || { district: p.district, subdistrict: p.subdistrict, crop: s.crop, rai: 0, plots: {}, from: h, to: h };
    a.rai += Number(s.area_rai) || 0; a.plots[s.plot_id] = 1; if (h < a.from) a.from = h; if (h > a.to) a.to = h;
  });
  return Object.keys(acc).map(function (k) { var a = acc[k];
    return { district: a.district, subdistrict: a.subdistrict, crop: a.crop, rai: Math.round(a.rai), harvest_from: a.from, harvest_to: a.to, _plots: Object.keys(a.plots).length }; })
    .filter(function (a) { return a.rai >= FORECAST_MIN_RAI && a._plots >= FORECAST_MIN_PLOTS; })
    .map(function (a) { delete a._plots; return a; }).sort(function (a, b) { return b.rai - a.rai; });
}
function forecastAsp_(ctx) {
  var p = activeProvider_(ctx), ds = String(p.districts).split(',').map(clean_).filter(Boolean);
  var svcs = dbAll_('Services').filter(function (s) { return s.provider_id === p.provider_id && s.active === 'ใช่'; });
  return { weeks: FORECAST_WEEKS, min_rai: FORECAST_MIN_RAI, items: forecastRows_(ds, function (crop) { return svcs.some(function (s) { return serviceFitsCrop_(s, crop); }); }) };
}
function forecastStaff_(staff) { return { weeks: FORECAST_WEEKS, min_rai: FORECAST_MIN_RAI, items: forecastRows_(staffDistricts_(staff), null) }; }

/** ASP ที่ควรดูแล (D40): เจ้าหน้าที่เห็นเฉพาะ ASP ในอำเภอตัวเอง · มีแต่ตัวเลขและเหตุผล ไม่มีชื่อหรือเบอร์เกษตรกร
 *  เกณฑ์ (ปรับเลขได้): ดาวเฉลี่ย < 3.5 เมื่อมีรีวิว ≥ 3 · รีวิว ≤ 2 ดาว ≥ 2 รายการ · งานรอตอบเกิน 24 ชม. ≥ 3 งาน · เรื่องแจ้งปัญหาที่ยังไม่ปิด ≥ 2 เรื่อง · เสนอราคาหมดอายุ ≥ 3 งาน */
var WATCH = { lowAvg: 3.5, minReviews: 3, lowStars: 2, lowCount: 2, staleJobs: 3, openIssues: 2, expired: 3 };
function providersWatch_(staff) {
  var jobs = dbAll_('Jobs'), provOfJob = {}, now = Date.now(), by = {};
  jobs.forEach(function (j) { provOfJob[j.job_id] = j.provider_id; });
  var get = function (id) { return by[id] = by[id] || { reviews: 0, sum: 0, low: 0, stale: 0, issues: 0, expired: 0 }; };
  dbAll_('Reviews').forEach(function (r) { var p = provOfJob[r.job_id]; if (!p) return; var a = get(p); a.reviews++; a.sum += Number(r.rating); if (Number(r.rating) <= WATCH.lowStars) a.low++; });
  dbAll_('Issues').forEach(function (i) { var p = provOfJob[i.job_id]; if (p && i.status !== 'ปิดเรื่อง') get(p).issues++; });
  jobs.forEach(function (j) {
    if (j.status === 'รอตอบ' && j.crop_confirmed_at && now - Date.parse(j.requested_at) > 24 * 3600 * 1000) get(j.provider_id).stale++;
    if (j.status === 'ยกเลิก' && j.cancel_reason === 'เสนอราคาหมดอายุ') get(j.provider_id).expired++;
  });
  var out = [];
  dbAll_('Providers').forEach(function (p) {
    if (p.status !== 'ใช้งาน' || !providerVisibleTo_(staff, p)) return;
    var a = by[p.provider_id]; if (!a) return;
    var avg = a.reviews ? Math.round(a.sum / a.reviews * 10) / 10 : null, why = [];
    if (a.reviews >= WATCH.minReviews && avg < WATCH.lowAvg) why.push('ดาวเฉลี่ย ' + avg + ' จาก ' + a.reviews + ' รีวิว');
    if (a.low >= WATCH.lowCount) why.push('รีวิว ' + WATCH.lowStars + ' ดาวหรือต่ำกว่า ' + a.low + ' รายการ');
    if (a.stale >= WATCH.staleJobs) why.push('มี ' + a.stale + ' คำขอที่รอตอบเกิน 24 ชม.');
    if (a.issues >= WATCH.openIssues) why.push('มีเรื่องแจ้งปัญหายังไม่ปิด ' + a.issues + ' เรื่อง');
    if (a.expired >= WATCH.expired) why.push('เสนอราคาแล้วหมดอายุ ' + a.expired + ' งาน');
    if (why.length) out.push({ provider_id: p.provider_id, name: p.name, districts: p.districts, phone: p.phone, rating_avg: avg, reviews: a.reviews, reasons: why, score: why.length });
  });
  out.sort(function (a, b) { return b.score - a.score || (a.rating_avg || 9) - (b.rating_avg || 9); });
  return { rules: WATCH, items: out };
}
