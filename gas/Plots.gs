/** แปลงของฉัน + รอบปลูก (ขั้น 2.1, D30) · เห็นเฉพาะเจ้าของแปลง · พื้นที่คำนวณฝั่งเซิร์ฟเวอร์เสมอ ไม่เชื่อค่าจากหน้าเว็บ */
var MAX_PLOTS = 30, MAX_POINTS = 200, MAX_SEASONS = 100, MAX_RAI = 10000, MIN_SQM = 100;
var PLOT_METHODS = ['แตะมุม', 'เดินรอบ GPS', 'กรอกเอง'];

/** พืชเริ่มต้น + อายุปลูกถึงเก็บเกี่ยว (วัน) แบบประมาณ — เจ้าของโครงการแก้ค่าได้ที่นี่ไฟล์เดียว · days=null → ให้เกษตรกรกรอกวันเก็บเกี่ยวเอง */
var CROPS = [
  { crop: 'มันสำปะหลัง', days: 300, varieties: ['ระยอง 72', 'ระยอง 9', 'ห้วยบง 80', 'เกษตรศาสตร์ 50', 'พันธุ์อื่น'] },
  { crop: 'อ้อยโรงงาน', days: 365, varieties: ['ขอนแก่น 3', 'LK 92-11', 'K 88-92', 'พันธุ์อื่น'] },
  { crop: 'ข้าว', days: 120, varieties: ['กข43', 'กข79', 'กข85', 'ปทุมธานี 1', 'พันธุ์อื่น'] },
  { crop: 'ข้าวโพด', days: 110, varieties: ['ข้าวโพดเลี้ยงสัตว์ (ลูกผสม)', 'ข้าวโพดหวาน', 'พันธุ์อื่น'] },
  { crop: 'กล้วย', days: 300, varieties: ['น้ำว้า', 'หอมทอง', 'ไข่', 'พันธุ์อื่น'] },
  { crop: 'ผัก', days: 60, varieties: [] },
  { crop: 'อื่น ๆ', days: null, varieties: [] }
];

// ---------- พื้นที่ ----------
/** พื้นที่รูปหลายเหลี่ยม (ตร.ม.) จากจุด [[lat,lng],...] · เส้นโครงสมมูลระยะรอบจุดกลาง (แม่นพอสำหรับแปลงเกษตร) */
function polygonSqm_(pts) {
  var n = pts.length, lat0 = 0, lng0 = 0, i;
  for (i = 0; i < n; i++) { lat0 += pts[i][0]; lng0 += pts[i][1]; }
  lat0 /= n; lng0 /= n;
  var kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 110574, xy = [];
  for (i = 0; i < n; i++) xy.push([(pts[i][1] - lng0) * kx, (pts[i][0] - lat0) * ky]);
  var a = 0;
  for (i = 0; i < n; i++) { var j = (i + 1) % n; a += xy[i][0] * xy[j][1] - xy[j][0] * xy[i][1]; }
  return Math.abs(a) / 2;
}
function segCross_(p1, p2, p3, p4) {
  function d(a, b, c) { return (c[0] - a[0]) * (b[1] - a[1]) - (b[0] - a[0]) * (c[1] - a[1]); }
  var d1 = d(p3, p4, p1), d2 = d(p3, p4, p2), d3 = d(p1, p2, p3), d4 = d(p1, p2, p4);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}
function selfIntersects_(pts) {
  var n = pts.length;
  for (var i = 0; i < n; i++) for (var j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    if (segCross_(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) return true;
  }
  return false;
}
/** ตร.ม. → ไร่-งาน-ตร.วา (1 ไร่ = 4 งาน = 400 ตร.วา = 1,600 ตร.ม.) ปัดเป็นตร.วาเต็ม */
function toRaiNganWa_(sqm) {
  var wa = Math.round(sqm / 4), rai = Math.floor(wa / 400), rest = wa - rai * 400, ngan = Math.floor(rest / 100);
  return { rai: rai, ngan: ngan, wa: rest - ngan * 100 };
}
function fromRaiNganWa_(rai, ngan, wa) { return (rai * 400 + ngan * 100 + wa) * 4; }

function inKpp_(lat, lng) { return lat >= KPP_BOUNDS.latMin && lat <= KPP_BOUNDS.latMax && lng >= KPP_BOUNDS.lngMin && lng <= KPP_BOUNDS.lngMax; }

// ---------- เจ้าของแปลง ----------
function farmerOf_(ctx) {
  var f = findFarmer_(ctx.lineUserId);
  if (!f) throw apiError_('NOT_FOUND', 'ไม่พบข้อมูลเกษตรกร');
  return f;
}
function ownPlot_(f, id) {
  var p = dbAll_('Plots').filter(function (x) { return x.plot_id === String(id || '') && x.farmer_id === f.farmer_id; })[0];
  if (!p) throw apiError_('NOT_FOUND', 'ไม่พบแปลงนี้');
  return p;
}
function ymOk_(s) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(s); }
function addDays_(ym, days) {
  var d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1));
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function plotView_(p, seasons) {
  var sq = Number(p.area_sqm) || 0, mine = seasons.filter(function (s) { return s.plot_id === p.plot_id; })
    .sort(function (a, b) { return a.plant_month < b.plant_month ? 1 : a.plant_month > b.plant_month ? -1 : 0; });
  var poly = null;
  try { var g = JSON.parse(p.boundary_geojson); if (g && g.coordinates) poly = g.coordinates[0].slice(0, -1).map(function (c) { return [c[1], c[0]]; }); } catch (e) {}
  return {
    plot_id: p.plot_id, label: p.label, district: p.district, subdistrict: p.subdistrict, lat: Number(p.lat), lng: Number(p.lng),
    polygon: poly, area_sqm: sq, area: toRaiNganWa_(sq), method: p.measure_method, area_confirmed: p.area_confirmed === 'ใช่',
    current: mine.filter(function (s) { return s.status === 'กำลังปลูก'; })[0] || null,
    seasons: mine.map(function (s) { return { season_id: s.season_id, crop: s.crop, variety: s.variety, plant_month: s.plant_month, expected_harvest: s.expected_harvest, area_rai: s.area_rai, status: s.status, confirmed_at: s.confirmed_at, created_at: s.created_at }; })
  };
}

function plotsList_(ctx) {
  var f = farmerOf_(ctx), plots = dbAll_('Plots').filter(function (p) { return p.farmer_id === f.farmer_id; });
  var ids = {}; plots.forEach(function (p) { ids[p.plot_id] = 1; });
  var seasons = dbAll_('PlotSeasons').filter(function (s) { return ids[s.plot_id]; });
  return { crops: CROPS, plots: plots.map(function (p) { return plotView_(p, seasons); }) };
}

function plotsSave_(ctx, payload) {
  payload = payload || {};
  var f = farmerOf_(ctx), label = clean_(payload.label), district = clean_(payload.district), sub = clean_(payload.subdistrict), method = clean_(payload.method);
  if (!label || label.length > 40) throw apiError_('BAD_REQUEST', 'ตั้งชื่อแปลง (ไม่เกิน 40 ตัวอักษร) เช่น "แปลงหลังบ้าน"');
  if (ASP_DISTRICTS.indexOf(district) < 0) throw apiError_('BAD_REQUEST', 'เลือกอำเภอของแปลง');
  if (!sub || sub.length > 40) throw apiError_('BAD_REQUEST', 'ใส่ชื่อตำบลของแปลง');
  if (PLOT_METHODS.indexOf(method) < 0) throw apiError_('BAD_REQUEST', 'เลือกวิธีวัดพื้นที่');
  var sqm, lat, lng, boundary = '';
  if (method === 'กรอกเอง') {
    var rai = Number(payload.rai || 0), ngan = Number(payload.ngan || 0), wa = Number(payload.wa || 0);
    if (![rai, ngan, wa].every(function (v) { return isFinite(v) && v >= 0 && Math.floor(v) === v; }) || ngan > 3 || wa > 99) throw apiError_('BAD_REQUEST', 'กรอกพื้นที่เป็นจำนวนเต็ม ไร่ ≥ 0, งาน 0–3, ตร.วา 0–99');
    sqm = fromRaiNganWa_(rai, ngan, wa);
    lat = Number(payload.lat); lng = Number(payload.lng);
    if (!isFinite(lat) || !isFinite(lng) || !inKpp_(lat, lng)) throw apiError_('OUT_OF_AREA', 'ปักหมุดแปลงบนแผนที่ในจังหวัดกำแพงเพชร');
  } else {
    var pts = payload.polygon;
    if (!Array.isArray(pts) || pts.length < 3 || pts.length > MAX_POINTS) throw apiError_('BAD_REQUEST', 'ต้องมีมุมแปลงอย่างน้อย 3 จุด (ไม่เกิน ' + MAX_POINTS + ')');
    pts = pts.map(function (p) { return [Number(p && p[0]), Number(p && p[1])]; });
    if (!pts.every(function (p) { return isFinite(p[0]) && isFinite(p[1]) && inKpp_(p[0], p[1]); })) throw apiError_('OUT_OF_AREA', 'มีมุมแปลงอยู่นอกจังหวัดกำแพงเพชร');
    if (selfIntersects_(pts)) throw apiError_('BAD_REQUEST', 'เส้นขอบแปลงไขว้กัน ลองลบจุดแล้วแตะมุมใหม่ตามลำดับรอบแปลง');
    sqm = polygonSqm_(pts);
    lat = pts.reduce(function (a, p) { return a + p[0]; }, 0) / pts.length; lng = pts.reduce(function (a, p) { return a + p[1]; }, 0) / pts.length;
    var ring = pts.map(function (p) { return [Math.round(p[1] * 1e6) / 1e6, Math.round(p[0] * 1e6) / 1e6]; }); ring.push(ring[0]);
    boundary = JSON.stringify({ type: 'Polygon', coordinates: [ring] });
  }
  if (sqm < MIN_SQM) throw apiError_('BAD_REQUEST', 'พื้นที่เล็กเกินไป (ขั้นต่ำ ' + MIN_SQM + ' ตร.ม.) ตรวจมุมแปลงอีกครั้ง');
  if (sqm > MAX_RAI * 1600) throw apiError_('BAD_REQUEST', 'พื้นที่เกิน ' + MAX_RAI.toLocaleString() + ' ไร่ ตรวจมุมแปลงอีกครั้ง');
  var vals = { label: label, district: district, subdistrict: sub, lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6,
    boundary_geojson: boundary, area_sqm: Math.round(sqm), measure_method: method, updated_at: new Date().toISOString() };
  var actor = actorOf_(ctx), id = clean_(payload.plot_id), out;
  withLock_(function () {
    if (id) {
      var old = ownPlot_(f, id);
      var changed = Number(old.area_sqm) !== vals.area_sqm || old.boundary_geojson !== vals.boundary_geojson || old.measure_method !== vals.measure_method;
      vals.area_confirmed = changed ? 'ไม่' : old.area_confirmed; // แก้ขอบ/พื้นที่ → ล้างสถานะยืนยันพื้นที่
      dbUpdateNoLock_('Plots', id, vals, actor); out = id;
    } else {
      var count = dbAll_('Plots').filter(function (p) { return p.farmer_id === f.farmer_id; }).length;
      if (count >= MAX_PLOTS) throw apiError_('LIMIT', 'เพิ่มแปลงได้ไม่เกิน ' + MAX_PLOTS + ' แปลง');
      vals.plot_id = newId_('pl'); vals.farmer_id = f.farmer_id; vals.area_confirmed = 'ไม่';
      dbInsertNoLock_('Plots', vals, actor); out = vals.plot_id;
    }
    if (!f.district) dbUpdateNoLock_('Farmers', f.farmer_id, { district: district, subdistrict: sub }, actor); // ใช้นับการติดต่อรายอำเภอ (ContactLogs)
  });
  return { plot_id: out };
}

function plotsSeason_(ctx, payload) {
  payload = payload || {};
  var f = farmerOf_(ctx), p = ownPlot_(f, payload.plot_id), crop = clean_(payload.crop), variety = clean_(payload.variety), ym = clean_(payload.plant_month);
  var def = CROPS.filter(function (c) { return c.crop === crop; })[0];
  if (!def) throw apiError_('BAD_REQUEST', 'เลือกพืช');
  if (def.crop === 'อื่น ๆ') { crop = clean_(payload.crop_other); if (!crop || crop.length > 40) throw apiError_('BAD_REQUEST', 'พิมพ์ชื่อพืช (ไม่เกิน 40 ตัวอักษร)'); }
  if (variety.length > 40) throw apiError_('BAD_REQUEST', 'ชื่อพันธุ์ยาวเกินไป');
  if (!ymOk_(ym)) throw apiError_('BAD_REQUEST', 'เลือกเดือนที่ปลูก');
  var nowYm = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 7), maxYm = String(Number(nowYm.slice(0, 4)) + 1) + nowYm.slice(4);
  if (ym > maxYm || ym < String(Number(nowYm.slice(0, 4)) - 3) + nowYm.slice(4)) throw apiError_('BAD_REQUEST', 'เดือนที่ปลูกต้องอยู่ในช่วง 3 ปีที่ผ่านมาถึงปีหน้า');
  var harvest = clean_(payload.expected_harvest);
  if (harvest) { if (!/^\d{4}-\d{2}-\d{2}$/.test(harvest) || isNaN(new Date(harvest).getTime()) || harvest < ym + '-01') throw apiError_('BAD_REQUEST', 'วันคาดว่าจะเก็บเกี่ยวต้องไม่ก่อนเดือนที่ปลูก'); }
  else harvest = def.days ? addDays_(ym, def.days) : '';
  var areaRai = payload.area_rai === '' || payload.area_rai == null ? Math.round(Number(p.area_sqm) / 1600 * 100) / 100 : Number(payload.area_rai);
  var plotRai = Number(p.area_sqm) / 1600;
  if (!isFinite(areaRai) || areaRai <= 0 || areaRai > plotRai + 0.005) throw apiError_('BAD_REQUEST', 'พื้นที่ปลูกต้องมากกว่า 0 และไม่เกินพื้นที่แปลง (' + (Math.round(plotRai * 100) / 100) + ' ไร่)');
  var actor = actorOf_(ctx), id;
  withLock_(function () {
    var all = dbAll_('PlotSeasons').filter(function (s) { return s.plot_id === p.plot_id; });
    if (all.length >= MAX_SEASONS) throw apiError_('LIMIT', 'บันทึกรอบปลูกได้ไม่เกิน ' + MAX_SEASONS + ' รอบต่อแปลง');
    all.filter(function (s) { return s.status === 'กำลังปลูก'; }).forEach(function (s) { dbUpdateNoLock_('PlotSeasons', s.season_id, { status: 'จบรอบ', updated_by: actor }, actor); }); // เปลี่ยนพืช: รอบเดิมจบ เก็บเป็นประวัติ ไม่เขียนทับ
    id = newId_('s');
    dbInsertNoLock_('PlotSeasons', { season_id: id, plot_id: p.plot_id, crop: crop, variety: variety, plant_month: ym, expected_harvest: harvest, area_rai: areaRai,
      status: 'กำลังปลูก', confirmed_at: '', updated_by: actor, created_at: new Date().toISOString() }, actor);
  });
  return { season_id: id, expected_harvest: harvest };
}

function plotsEndSeason_(ctx, payload) {
  var f = farmerOf_(ctx), id = clean_(payload && payload.season_id);
  var s = dbAll_('PlotSeasons').filter(function (x) { return x.season_id === id; })[0];
  if (!s) throw apiError_('NOT_FOUND', 'ไม่พบรอบปลูกนี้');
  ownPlot_(f, s.plot_id);
  if (s.status === 'กำลังปลูก') dbUpdate_('PlotSeasons', id, { status: 'จบรอบ', updated_by: actorOf_(ctx) }, actorOf_(ctx));
  return { ended: true };
}
