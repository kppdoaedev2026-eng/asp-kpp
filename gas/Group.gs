/** จ้างรวมกลุ่ม (ขั้น 2.7, D35): เกษตรกรจองหลายแปลงของตัวเองในตำบลเดียวกันพร้อมกัน (group_id เดียวกัน)
 *  ค่าเคลื่อนย้ายคิดเที่ยวเดียวแล้วแบ่งตามสัดส่วนไร่ · ASP เสนอราคา/เกษตรกรยืนยันทั้งกลุ่มพร้อมกัน · แจ้ง LINE ครั้งเดียวต่อกลุ่ม */
var GROUP_MIN = 2, GROUP_MAX = 10;

function groupJobs_(groupId, filter, all) { return (all || dbAll_('Jobs')).filter(function (j) { return j.group_id === groupId && (!filter || filter(j)); }); }
function splitByArea_(total, jobs) {
  var sum = 0; jobs.forEach(function (j) { sum += Number(j.area_rai); });
  var out = [], used = 0;
  jobs.forEach(function (j, i) { var v = i === jobs.length - 1 ? total - used : Math.round(total * Number(j.area_rai) / sum); used += v; out.push(v); });
  return out;
}

function jobsCreateGroup_(ctx, payload) {
  payload = payload || {};
  var items = payload.plots || [];
  if (!Array.isArray(items) || items.length < GROUP_MIN || items.length > GROUP_MAX) throw apiError_('BAD_REQUEST', 'เลือกแปลงตั้งแต่ ' + GROUP_MIN + ' ถึง ' + GROUP_MAX + ' แปลง');
  var f = farmerOf_(ctx), ids = {}, seasonOf = {}, plots = items.map(function (x) { var id = clean_(x && x.plot_id); seasonOf[id] = clean_(x && x.season_id); if (ids[id]) throw apiError_('BAD_REQUEST', 'เลือกแปลงซ้ำกัน'); ids[id] = 1; return ownPlot_(f, id); });
  var sub = plots[0].subdistrict;
  plots.forEach(function (p) { if (p.subdistrict !== sub || p.district !== plots[0].district) throw apiError_('BAD_REQUEST', 'จ้างรวมกลุ่มได้เฉพาะแปลงในตำบลเดียวกัน ตอนนี้เลือกต่างตำบลกัน'); });
  var pending = dbAll_('Jobs').filter(function (j) { return j.farmer_id === f.farmer_id && j.status === 'รอตอบ'; }).length;
  var limit = pendingLimit_(ctx);
  if (limit < MAX_PENDING_JOBS && pending + plots.length > limit) throw pendingError_(limit);
  if (pending + plots.length > limit) throw apiError_('LIMIT', 'มีคำขอที่รอตอบอยู่แล้ว ส่งเพิ่มอีก ' + plots.length + ' แปลงไม่ได้ รอ ASP ตอบก่อน');
  var gid = newId_('g'), made = [];
  plots.forEach(function (p) {
    var r = jobsCreate_(ctx, { provider_id: payload.provider_id, service_id: payload.service_id, plot_id: p.plot_id, season_id: seasonOf[p.plot_id], crop_confirmed: payload.crop_confirmed, wanted_date: payload.wanted_date, note: payload.note }, { group_id: gid, silent: true });
    made.push(r.job_id);
  });
  // เที่ยวเดียว: ค่าเคลื่อนย้ายที่มากที่สุดเป็นค่าของทั้งกลุ่ม แล้วแบ่งตามไร่
  var jobs = groupJobs_(gid), travels = jobs.map(function (j) { return j.travel_fee === '' ? null : Number(j.travel_fee); }).filter(function (v) { return v !== null; });
  if (travels.length) {
    var T = Math.max.apply(null, travels), shares = splitByArea_(T, jobs);
    withLock_(function () { jobs.forEach(function (j, i) {
      var patch = { travel_fee: shares[i] };
      if (j.estimate_total !== '') patch.estimate_total = Number(j.estimate_total) - (j.travel_fee === '' ? 0 : Number(j.travel_fee)) + shares[i];
      dbUpdateNoLock_('Jobs', j.job_id, patch, actorOf_(ctx));
    }); });
  }
  notifyNewJob_(groupJobs_(gid)[0], ctx.userId);
  return { group_id: gid, job_ids: made };
}

/** ASP เสนอราคาทั้งกลุ่ม: ราคาต่อหน่วยเท่ากัน · ค่าเคลื่อนย้ายรวมและส่วนลดรวมแบ่งตามไร่ */
function jobsOfferGroup_(ctx, payload) {
  payload = payload || {};
  var p = activeProvider_(ctx), j0 = ownJob_(p, payload.job_id);
  if (!j0.group_id) throw apiError_('BAD_REQUEST', 'งานนี้ไม่ใช่งานจ้างรวมกลุ่ม');
  var jobs = groupJobs_(j0.group_id, function (j) { return j.provider_id === p.provider_id && (j.status === 'รอตอบ' || j.status === 'เสนอราคา'); });
  if (!jobs.length) throw apiError_('BAD_STATE', 'งานในกลุ่มนี้เสนอราคาไม่ได้แล้ว');
  if (jobs.some(function (j) { return !j.crop_confirmed_at; })) throw apiError_('BAD_STATE', 'มีแปลงที่รอเกษตรกรยืนยันพืชใหม่ ยังเสนอราคาทั้งกลุ่มไม่ได้');
  var svc = dbAll_('Services').filter(function (s) { return s.service_id === j0.service_id; })[0];
  var price = num_(payload.unit_price, 1, PRICE_MAX, 'ราคาต่อหน่วย');
  var discTotal = payload.discount === '' || payload.discount == null ? 0 : num_(payload.discount, 0, PRICE_MAX, 'ส่วนลดรวม');
  var travelTotal = payload.travel_fee === '' || payload.travel_fee == null ? jobs.reduce(function (a, j) { return a + (Number(j.travel_fee) || 0); }, 0) : num_(payload.travel_fee, 0, PRICE_MAX, 'ค่าเคลื่อนย้ายรวม');
  var qtyTotal = svc.unit === 'ไร่' ? null : svc.unit === 'เหมาแปลง' ? jobs.length : num_(payload.qty, 0.01, 100000, 'จำนวน' + svc.unit + 'รวม');
  var tShare = splitByArea_(travelTotal, jobs), dShare = splitByArea_(discTotal, jobs), qShare = qtyTotal === null ? null : svc.unit === 'เหมาแปลง' ? jobs.map(function () { return 1; }) : splitByArea_(qtyTotal * 100, jobs).map(function (v) { return v / 100; });
  var now = new Date().toISOString(), actor = actorOf_(ctx), totals = [];
  withLock_(function () { jobs.forEach(function (j, i) {
    var qty = qShare === null ? Number(j.area_rai) : qShare[i], total = Math.max(0, Math.round(price * qty) + tShare[i] - dShare[i]);
    totals.push(total);
    dbUpdateNoLock_('Jobs', j.job_id, { unit_price: price, travel_fee: tShare[i], discount: dShare[i], agreed_total: total, status: 'เสนอราคา', quoted_at: now }, actor);
  }); });
  var sum = totals.reduce(function (a, v) { return a + v; }, 0);
  notifyOffer_(jobs[0], sum, ctx.userId, now);
  return { group_id: j0.group_id, count: jobs.length, total: sum, totals: totals };
}

/** เกษตรกรยืนยันจ้างทั้งกลุ่ม */
function jobsConfirmGroup_(ctx, payload) {
  expireQuotes_();
  payload = payload || {};
  var f = farmerOf_(ctx), j0 = dbAll_('Jobs').filter(function (x) { return x.job_id === clean_(payload.job_id) && x.farmer_id === f.farmer_id; })[0];
  if (!j0 || !j0.group_id) throw apiError_('NOT_FOUND', 'ไม่พบงานกลุ่มนี้');
  var jobs = groupJobs_(j0.group_id, function (j) { return j.farmer_id === f.farmer_id && j.status === 'เสนอราคา' && j.agreed_total !== '' && j.crop_confirmed_at; });
  if (!jobs.length) throw apiError_('BAD_STATE', 'กลุ่มนี้ยังไม่มีราคาที่ ASP เสนอ หรือถูกเปลี่ยนแล้ว โหลดหน้าใหม่แล้วดูอีกครั้ง');
  var sum = jobs.reduce(function (a, j) { return a + Number(j.agreed_total); }, 0);
  if (payload.total != null && Number(payload.total) !== sum) throw apiError_('STALE', 'ราคาที่ ASP เสนอเปลี่ยนไปแล้ว กรุณาดูราคาใหม่ก่อนยืนยัน');
  var now = new Date().toISOString();
  withLock_(function () { jobs.forEach(function (j) { dbUpdateNoLock_('Jobs', j.job_id, { status: 'ยืนยัน', confirmed_at: now }, actorOf_(ctx)); }); });
  jobs[0].status = 'ยืนยัน'; notifyConfirmed_(jobs[0], ctx.userId, now);
  return { group_id: j0.group_id, count: jobs.length, total: sum };
}

/** สรุปกลุ่มสำหรับใบราคา: ยอดรวมกลุ่ม + ยอดของแต่ละแปลง (เกษตรกรเห็นเฉพาะงานของตัวเอง) */
function groupSummary_(j, all) {
  if (!j.group_id) return null;
  var jobs = groupJobs_(j.group_id, function (x) { return x.farmer_id === j.farmer_id && x.status !== 'ยกเลิก'; }, all), tot = 0, est = 0;
  jobs.forEach(function (x) { tot += x.agreed_total === '' ? 0 : Number(x.agreed_total); est += x.estimate_total === '' ? 0 : Number(x.estimate_total); });
  return { count: jobs.length, estimate_total: est, quoted_total: jobs.every(function (x) { return x.status !== 'รอตอบ' && x.agreed_total !== ''; }) ? tot : null };
}
