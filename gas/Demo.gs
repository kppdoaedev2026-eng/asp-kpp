/** ข้อมูลทดสอบ (สมมติทั้งหมด ไม่มีข้อมูลจริง) · รันใน GAS editor: seedDemo() ใส่ / cleanDemo() ลบทิ้ง
 *  ทุกแถวที่ใส่มี id ขึ้นต้น "demo_" และชื่อมีป้าย [ทดสอบ] · เบอร์เป็น 0000000xxx (ไม่ใช่เบอร์จริง) · LINE id เป็น Udemo_ (ใช้ล็อกอินจริงไม่ได้)
 *  ต้อง cleanDemo() ก่อนเปิดใช้งานกับเกษตรกรจริง รอบเดียวกันไม่ซ้ำ (ถ้ามีข้อมูลทดสอบอยู่แล้ว seedDemo จะไม่ใส่ซ้ำ) */
var DEMO_PREFIX = 'demo_';
var DEMO_CENTER = { 'เมืองกำแพงเพชร': [16.48, 99.52], 'ไทรงาม': [16.42, 99.62], 'คลองลาน': [16.20, 99.25], 'ขาณุวรลักษบุรี': [16.05, 99.88],
  'คลองขลุง': [16.30, 99.72], 'พรานกระต่าย': [16.65, 99.58], 'ลานกระบือ': [16.62, 99.85], 'ทรายทองวัฒนา': [16.70, 99.72], 'ปางศิลาทอง': [16.95, 99.50], 'บึงสามัคคี': [16.50, 100.05], 'โกสัมพีนคร': [16.82, 99.65] };
var DEMO_DISTRICTS = ['เมืองกำแพงเพชร', 'คลองขลุง', 'ลานกระบือ', 'พรานกระต่าย', 'ขาณุวรลักษบุรี', 'คลองลาน'];
var DEMO_SUBS = ['ทดสอบ-ก', 'ทดสอบ-ข', 'ทดสอบ-ค'];

function demoRng_(seed) { var a = seed; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function demoPad_(n, w) { return ('000' + n).slice(-w); }
function demoDate_(offsetDays) { return new Date(Date.now() + 7 * 3600 * 1000 + offsetDays * 86400000).toISOString().slice(0, 10); }
function demoIso_(offsetDays, hour) { return demoDate_(offsetDays) + 'T' + demoPad_(hour, 2) + ':00:00.000Z'; }
function demoHas_() { return ['Providers', 'Farmers', 'Jobs'].some(function (n) { return dbAll_(n).some(function (r) { return String(r[Object.keys(r)[0]]).indexOf(DEMO_PREFIX) === 0; }); }); }
function demoAdd_(sheetName, obj) { var sheet = ss_().getSheetByName(sheetName), hs = headers_(sheet); sheet.appendRow(hs.map(function (h) { return obj[h] == null ? '' : cell_(obj[h]); })); }

function seedDemo() {
  if (demoHas_()) return 'มีข้อมูลทดสอบอยู่แล้ว ไม่ใส่ซ้ำ (ถ้าต้องการเริ่มใหม่ รัน cleanDemo ก่อน)';
  ensureJobColumns_();
  var R = demoRng_(2570), pick = function (a) { return a[Math.floor(R() * a.length)]; }, between = function (a, b) { return a + Math.floor(R() * (b - a + 1)); };
  var cats = dbAll_('Categories').map(function (c) { return c.cat_id; }); if (!cats.length) throw new Error('ยังไม่มีหมวดบริการ รัน setupSystem() ก่อน');
  var nowIso = new Date().toISOString(), counts = { providers: 0, services: 0, farmers: 0, plots: 0, seasons: 0, jobs: 0, reviews: 0, issues: 0 };
  var cropMix = ['มันสำปะหลัง', 'มันสำปะหลัง', 'มันสำปะหลัง', 'มันสำปะหลัง', 'อ้อยโรงงาน', 'อ้อยโรงงาน', 'ข้าว', 'ข้าวโพด'], daysOf = { 'มันสำปะหลัง': 300, 'อ้อยโรงงาน': 365, 'ข้าว': 120, 'ข้าวโพด': 110 };
  var basePrice = { 'มันสำปะหลัง': 350, 'อ้อยโรงงาน': 450, 'ข้าว': 600, 'ข้าวโพด': 400 };

  // ASP 12 ราย (2 รายต่ออำเภอ) · บริการ 1–2 อย่าง
  var provs = [], svcs = [];
  for (var i = 1; i <= 12; i++) {
    var d = DEMO_DISTRICTS[(i - 1) % DEMO_DISTRICTS.length], c = DEMO_CENTER[d], pid = DEMO_PREFIX + 'p' + demoPad_(i, 2);
    var p = { provider_id: pid, name: '[ทดสอบ] ASP ' + demoPad_(i, 2), type: pick(['บุคคล', 'บุคคล', 'กลุ่ม', 'ผู้ประกอบการ']), phone: '00000000' + demoPad_(i, 2), line_user_id: '', districts: d,
      base_lat: c[0] + (R() - 0.5) * 0.06, base_lng: c[1] + (R() - 0.5) * 0.06, show_public: 'ใช่', fee_mode: pick(['ฟรี', 'ต่อกม.']), free_km: 5, fee_bands: '[]', fee_per_km: 10, waive_rai: 0, min_charge: pick([0, 500, 1000]),
      availability: i % 7 === 0 ? 'เต็ม' : 'ว่าง', machine_count: between(1, 4), readiness_level: pick(['เริ่มต้น', 'พร้อมรับงาน', 'เต็มรูปแบบ']), trainings: i % 2 ? JSON.stringify([{ course: 'ทดสอบ: อบรม ASP', date: '2026-06-01', organizer: 'สนง.เกษตรจังหวัด' }]) : '[]',
      verified_by: 'demo', verified_at: nowIso, rating_avg: '', consent_at: nowIso, created_at: nowIso, status: 'ใช้งาน', base_subdistrict: pick(DEMO_SUBS) };
    provs.push(p);
    for (var k = 0; k < between(1, 2); k++) {
      var crops = pick([['มันสำปะหลัง', 'อ้อยโรงงาน'], ['ข้าว', 'ข้าวโพด'], ['มันสำปะหลัง'], ['ทุกพืช']]), price = {};
      crops.forEach(function (cr) { price[cr] = (basePrice[cr] || 400) + between(-50, 80); });
      svcs.push({ service_id: DEMO_PREFIX + 's' + demoPad_(i, 2) + k, provider_id: pid, cat_id: cats[(i + k) % cats.length], name: '[ทดสอบ] บริการ ' + demoPad_(i, 2) + '-' + (k + 1), crops: crops.join(', '), unit: 'ไร่', price_by_crop: JSON.stringify(price), machine: 'รถ/เครื่องสมมติ', active: 'ใช่' });
    }
  }
  // เกษตรกร 60 ราย แปลง 1–3 แปลง/ราย รอบปลูกปัจจุบัน 1 รอบ/แปลง (กลุ่มที่เก็บเกี่ยวใน 4 สัปดาห์ข้างหน้าเพื่อทดสอบพยากรณ์)
  var farmers = [], plots = [], seasons = [];
  for (var f = 1; f <= 60; f++) {
    var dist = DEMO_DISTRICTS[f % DEMO_DISTRICTS.length], fid = DEMO_PREFIX + 'f' + demoPad_(f, 2), cc = DEMO_CENTER[dist], sub = DEMO_SUBS[f % 3];
    farmers.push({ farmer_id: fid, line_user_id: 'Udemo_f' + demoPad_(f, 2), name: '[ทดสอบ] เกษตรกร ' + demoPad_(f, 2), phone: '00000001' + demoPad_(f, 2), district: dist, subdistrict: sub, font_size: 'ปกติ', consent_at: nowIso, consent_version: CONSENT_VERSION, created_at: nowIso });
    for (var q = 0; q < between(1, 3); q++) {
      var plid = DEMO_PREFIX + 'pl' + demoPad_(f, 2) + q, rai = between(3, 40), crop = pick(cropMix), plantAgo = f % 4 === 0 ? daysOf[crop] - between(3, 25) : between(20, Math.max(30, daysOf[crop] - 40));
      plots.push({ plot_id: plid, farmer_id: fid, label: 'แปลงทดสอบ ' + (q + 1), district: dist, subdistrict: sub, lat: cc[0] + (R() - 0.5) * 0.08, lng: cc[1] + (R() - 0.5) * 0.08, boundary_geojson: '', area_sqm: rai * 1600, measure_method: 'กรอกเอง', area_confirmed: 'ใช่', updated_at: nowIso });
      seasons.push({ season_id: DEMO_PREFIX + 'ss' + demoPad_(f, 2) + q, plot_id: plid, crop: crop, variety: '', plant_month: demoDate_(-plantAgo).slice(0, 7), expected_harvest: demoDate_(daysOf[crop] - plantAgo), area_rai: rai, status: 'กำลังปลูก', confirmed_at: nowIso, updated_by: 'demo', created_at: nowIso });
    }
  }
  // งาน ~140 งาน: เกษตรกรสุ่ม + ASP ที่อยู่อำเภอเดียวกัน และรับพืชนั้น
  var jobs = [], reviews = [], issues = [], jn = 0, plotBy = {}; plots.forEach(function (pl) { plotBy[pl.plot_id] = pl; });
  var seasonByPlot = {}; seasons.forEach(function (s) { seasonByPlot[s.plot_id] = s; });
  var stat = ['เสร็จ', 'เสร็จ', 'เสร็จ', 'เสร็จ', 'เสร็จ', 'เสร็จ', 'ยืนยัน', 'กำลังทำ', 'เสนอราคา', 'เสนอราคา', 'รอตอบ', 'รอตอบ', 'ยกเลิก'];
  function addJob(pl, sv, pv, status, daysAgo, groupId) {
    var se = seasonByPlot[pl.plot_id], price = JSON.parse(sv.price_by_crop), up = price[se.crop] || price['ทุกพืช'] || 400, travel = pv.fee_mode === 'ฟรี' ? 0 : between(0, 8) * 10, jid = DEMO_PREFIX + 'j' + demoPad_(++jn, 3);
    var total = Math.round(up * se.area_rai) + travel, req = demoIso_(-daysAgo, between(7, 17)), o = { job_id: jid, farmer_id: pl.farmer_id, plot_id: pl.plot_id, season_id: se.season_id, crop_at_request: se.crop, crop_confirmed_at: req, provider_id: pv.provider_id, service_id: sv.service_id,
      booked_by: 'ตนเอง', wanted_date: demoDate_(-daysAgo + between(3, 10)), area_rai: se.area_rai, area_confirmed_at: req, unit_price: up, travel_fee: travel, discount: 0, estimate_total: total, agreed_total: '', status: status, channel: 'ระบบ', pay_status: '', group_id: groupId || '', requested_at: req, notify_count: status === 'รอตอบ' ? 1 : 2, followup_at: status === 'รอตอบ' ? req : '' };
    if (status !== 'รอตอบ' && status !== 'ยกเลิก') { o.agreed_total = total; o.quoted_at = demoIso_(-daysAgo + 1, 9); }
    if (['ยืนยัน', 'กำลังทำ', 'เสร็จ'].indexOf(status) >= 0) o.confirmed_at = demoIso_(-daysAgo + 2, 10);
    if (status === 'กำลังทำ' || status === 'เสร็จ') o.started_at = demoIso_(-daysAgo + 4, 8);
    if (status === 'เสร็จ') { o.done_at = demoIso_(-daysAgo + 5, 16); o.pay_status = R() < 0.8 ? 'จ่ายแล้ว' : 'ยังไม่จ่าย'; if (R() < 0.8) { o.after_saved_time = pick(['ใช่', 'ใช่', 'ใช่', 'ไม่แน่ใจ', 'ไม่ใช่']); o.after_price_vs_before = pick(['ดีกว่าเดิม', 'ดีกว่าเดิม', 'เท่าเดิม', 'แพงกว่าเดิม']); } }
    if (status === 'ยกเลิก') o.cancelled_at = demoIso_(-daysAgo + 1, 11);
    jobs.push(o); return o;
  }
  var n = 0;
  while (jobs.length < 140 && n++ < 2000) {
    var pl = pick(plots), se = seasonByPlot[pl.plot_id], cand = provs.filter(function (pv) { return pv.districts === pl.district; });
    if (!cand.length) continue;
    var pv = pick(cand), sv = svcs.filter(function (s) { return s.provider_id === pv.provider_id && (s.crops.indexOf(se.crop) >= 0 || s.crops.indexOf('ทุกพืช') >= 0); })[0];
    if (!sv) continue;
    var st = pick(stat), daysAgo = st === 'เสร็จ' ? between(8, 120) : st === 'ยกเลิก' ? between(3, 100) : st === 'รอตอบ' ? between(0, 6) : between(1, 14);
    addJob(pl, sv, pv, st, daysAgo, '');
  }
  // จ้างรวมกลุ่ม 3 กลุ่ม (ตำบลเดียวกัน ASP เดียวกัน) · ค่าเคลื่อนย้ายแบ่งตามไร่
  for (var g = 1; g <= 3; g++) {
    var fidG = DEMO_PREFIX + 'f' + demoPad_(g * 5, 2), mine = plots.filter(function (x) { return x.farmer_id === fidG; });
    if (mine.length < 2) continue;
    var pv2 = provs.filter(function (pv) { return pv.districts === mine[0].district; })[0], sv2 = svcs.filter(function (s) { return s.provider_id === pv2.provider_id; })[0];
    var gid = DEMO_PREFIX + 'g' + g; mine.forEach(function (pl) { addJob(pl, sv2, pv2, 'เสนอราคา', 2, gid); });
  }
  // รีวิว (70% ของงานเสร็จ) + คำตอบ ASP บางส่วน · แจ้งปัญหา 6 เรื่อง
  jobs.filter(function (j) { return j.status === 'เสร็จ'; }).forEach(function (j, ix) {
    if (R() < 0.7) reviews.push({ review_id: DEMO_PREFIX + 'r' + demoPad_(ix + 1, 3), job_id: j.job_id, rating: pick([5, 5, 5, 4, 4, 3, 2]), comment: pick(['ทำเรียบร้อย ตรงเวลา', 'ราคาโอเค', 'มาช้านิดหน่อย', '', 'แนะนำครับ']), provider_reply: R() < 0.4 ? 'ขอบคุณครับ' : '', created_at: j.done_at, replied_at: '' });
  });
  var doneJobs = jobs.filter(function (j) { return j.status === 'เสร็จ' || j.status === 'กำลังทำ'; });
  for (var m = 1; m <= 6 && m <= doneJobs.length; m++) { var jj = doneJobs[m * 3 % doneJobs.length]; issues.push({ issue_id: DEMO_PREFIX + 'i' + m, job_id: jj.job_id, reporter: 'เกษตรกร', type: pick(ISSUE_TYPES), detail: 'ข้อความทดสอบ: ' + pick(['งานยังไม่เสร็จตามที่ตกลง', 'ราคาไม่ตรง', 'ขอให้เจ้าหน้าที่โทรกลับ']), district: plotBy[jj.plot_id].district, handled_by: '', status: pick(['ใหม่', 'ใหม่', 'กำลังดำเนินการ', 'ปิดเรื่อง']), created_at: jj.done_at || jj.started_at || jj.requested_at }); }
  // คะแนนเฉลี่ยของ ASP
  provs.forEach(function (pv) {
    var mine = reviews.filter(function (r) { return jobs.some(function (j) { return j.job_id === r.job_id && j.provider_id === pv.provider_id; }); });
    pv.rating_avg = mine.length ? Math.round(mine.reduce(function (a, r) { return a + r.rating; }, 0) / mine.length * 10) / 10 : '';
  });
  provs.forEach(function (x) { demoAdd_('Providers', x); }); svcs.forEach(function (x) { demoAdd_('Services', x); }); farmers.forEach(function (x) { demoAdd_('Farmers', x); });
  plots.forEach(function (x) { demoAdd_('Plots', x); }); seasons.forEach(function (x) { demoAdd_('PlotSeasons', x); }); jobs.forEach(function (x) { demoAdd_('Jobs', x); });
  reviews.forEach(function (x) { demoAdd_('Reviews', x); }); issues.forEach(function (x) { demoAdd_('Issues', x); });
  counts = { providers: provs.length, services: svcs.length, farmers: farmers.length, plots: plots.length, seasons: seasons.length, jobs: jobs.length, reviews: reviews.length, issues: issues.length };
  Logger.log('ใส่ข้อมูลทดสอบแล้ว ' + JSON.stringify(counts));
  return counts;
}

/** ลบทุกแถวที่ id ขึ้นต้น demo_ (และ AuditLog/ContactLogs ที่อ้างถึง) */
function cleanDemo() {
  var removed = {};
  ['Providers', 'Services', 'Farmers', 'Plots', 'PlotSeasons', 'Jobs', 'Reviews', 'Issues', 'ContactLogs', 'AuditLog'].forEach(function (name) {
    var sheet = ss_().getSheetByName(name); if (!sheet) return;
    var values = sheet.getDataRange().getValues(), hs = values[0], isDemo = function (row) {
      if (name === 'ContactLogs') return String(row[hs.indexOf('provider_id')]).indexOf(DEMO_PREFIX) === 0;
      if (name === 'AuditLog') return String(row[hs.indexOf('record_id')]).indexOf(DEMO_PREFIX) === 0;
      return String(row[0]).indexOf(DEMO_PREFIX) === 0;
    };
    var r = values.length - 1, n = 0;
    while (r >= 1) {            // ลบจากล่างขึ้นบน เป็นช่วงต่อเนื่อง
      if (!isDemo(values[r])) { r--; continue; }
      var end = r; while (r >= 1 && isDemo(values[r])) r--;
      sheet.deleteRows(r + 2, end - r); n += end - r;
    }
    removed[name] = n;
  });
  Logger.log('ลบข้อมูลทดสอบแล้ว ' + JSON.stringify(removed));
  return removed;
}
