/** นำเข้ารายชื่อ ASP (ขั้น 1.2) · 1 แถวในไฟล์ = 1 บริการของ 1 ASP (ASP หลายบริการ = หลายแถว เบอร์เดียวกัน) */
var IMPORT_MAX_ROWS = 200;
var PROVIDER_TYPES = ['บุคคล', 'กลุ่ม', 'ผู้ประกอบการ'];
var PRICE_UNITS = ['ไร่', 'ตัน', 'ชั่วโมง', 'เหมาแปลง'];
// พิกัดโดยประมาณของกรอบจังหวัดกำแพงเพชร (กันกรอกพิกัดผิดที่ เช่น สลับละติจูด/ลองจิจูด)
var KPP_BOUNDS = { latMin: 15.5, latMax: 17.2, lngMin: 98.9, lngMax: 100.3 };

function clean_(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }

function normalizePhone_(v) {
  var d = String(v == null ? '' : v).replace(/[\s\-().]/g, '');
  if (/^\+?66\d{9}$/.test(d)) d = '0' + d.replace(/^\+?66/, '');
  if (/^\d{9}$/.test(d)) d = '0' + d; // Excel ตัดเลข 0 หน้าเบอร์ทิ้ง
  return /^0\d{9}$/.test(d) ? d : null;
}

function parseDistricts_(v) {
  return clean_(v).split(/[,،/;\n]/).map(function (d) { return clean_(d).replace(/^(อำเภอ|อ\.)\s*/, ''); }).filter(Boolean);
}

function parseList_(v) { return clean_(v).split(/[,،;\n]/).map(clean_).filter(Boolean); }

function staffDistricts_(staff) {
  return staff.level === 'จังหวัด' ? ASP_DISTRICTS.slice() : String(staff.districts).split(',').map(clean_).filter(Boolean);
}

function providerVisibleTo_(staff, provider) {
  if (staff.level === 'จังหวัด') return true;
  var mine = staffDistricts_(staff);
  return String(provider.districts).split(',').map(clean_).some(function (d) { return mine.indexOf(d) >= 0; });
}

/**
 * ตรวจแถวเดียว คืน {errors:[...], value:{...}}
 * cats = ตารางหมวด [{cat_id,name}] · mine = อำเภอที่เจ้าหน้าที่ดูแล
 */
function validateImportRow_(r, cats, mine) {
  var errors = [], v = {};
  v.name = clean_(r['ชื่อ ASP']);
  if (!v.name) errors.push('ยังไม่ได้ใส่ชื่อ ASP');
  v.type = clean_(r['ประเภท']);
  if (PROVIDER_TYPES.indexOf(v.type) < 0) errors.push('ประเภทต้องเป็น บุคคล / กลุ่ม / ผู้ประกอบการ (ที่ใส่มา: "' + v.type + '")');
  v.phone = normalizePhone_(r['เบอร์โทร']);
  if (!v.phone) errors.push('เบอร์โทรต้องเป็นตัวเลข 10 หลัก ขึ้นต้นด้วย 0 (ที่ใส่มา: "' + clean_(r['เบอร์โทร']) + '")');
  v.districts = parseDistricts_(r['อำเภอที่ให้บริการ']);
  if (!v.districts.length) errors.push('ยังไม่ได้ใส่อำเภอที่ให้บริการ');
  v.districts.forEach(function (d) {
    if (ASP_DISTRICTS.indexOf(d) < 0) errors.push('อำเภอ "' + d + '" ไม่อยู่ในรายชื่อ 11 อำเภอของจังหวัด');
    else if (mine.indexOf(d) < 0) errors.push('อำเภอ "' + d + '" ไม่อยู่ในพื้นที่ที่คุณดูแล');
  });
  v.subdistrict = clean_(r['ตำบลฐาน']);
  var catName = clean_(r['หมวดบริการ']);
  var cat = cats.filter(function (c) { return c.name === catName || c.cat_id === catName; })[0];
  if (!cat) errors.push('หมวดบริการ "' + catName + '" ไม่ตรงกับหมวดในระบบ (' + cats.map(function (c) { return c.name; }).join(', ') + ')');
  else v.cat_id = cat.cat_id;
  v.service = clean_(r['ชื่อบริการ']);
  if (!v.service) errors.push('ยังไม่ได้ใส่ชื่อบริการ');
  v.crops = parseList_(r['พืช']).join(', ');
  v.unit = clean_(r['หน่วยราคา']);
  if (PRICE_UNITS.indexOf(v.unit) < 0) errors.push('หน่วยราคาต้องเป็น ไร่ / ตัน / ชั่วโมง / เหมาแปลง (ที่ใส่มา: "' + v.unit + '")');
  var priceText = clean_(r['ราคาต่อหน่วย (บาท)']).replace(/,/g, '');
  v.price = Number(priceText);
  if (!priceText || !isFinite(v.price) || v.price <= 0 || v.price > 1000000) errors.push('ราคาต่อหน่วยต้องเป็นตัวเลขมากกว่า 0 (ที่ใส่มา: "' + clean_(r['ราคาต่อหน่วย (บาท)']) + '")');
  v.machine = clean_(r['เครื่องจักร']);
  var mc = clean_(r['จำนวนเครื่อง']);
  if (mc === '') v.machine_count = '';
  else if (/^\d{1,3}$/.test(mc)) v.machine_count = Number(mc);
  else errors.push('จำนวนเครื่องต้องเป็นจำนวนเต็ม 0–999 (ที่ใส่มา: "' + mc + '")');
  return { errors: errors, value: v };
}

// เวอร์ชันข้อความความยินยอมของ ASP (ต้องตรงกับ VERSION ใน web/js/asp-form.js)
var ASP_CONSENT_VERSION = '2569-12-asp-v1';
var REGISTER_MAX_ROWS = 10;

/**
 * แกนกลางการเพิ่ม ASP จากแถวข้อมูล ใช้ร่วมกัน 3 ทาง: นำเข้าไฟล์ · เจ้าหน้าที่กรอกทีละราย · ASP สมัครเอง
 * opts = { actor, mine:[อำเภอที่เพิ่มได้], staff|null, newProvider:{ฟิลด์เพิ่มของ ASP ใหม่}, selfRegister:bool }
 * แถวที่ถูกเข้าระบบเลย แถวผิดไม่เข้าและมีรายงานรายแถว
 */
function importRows_(rows, opts) {
  var cats = dbAll_('Categories');
  return withLock_(function () {
    var report = { total: rows.length, imported_providers: 0, imported_services: 0, skipped_duplicates: 0, blank: 0, errors: [], notes: [] };
    var providers = dbAll_('Providers'), services = dbAll_('Services');
    var byPhone = {}; providers.forEach(function (p) { byPhone[String(p.phone)] = p; });
    var fileFirst = {}; // เบอร์ → แถวแรกในไฟล์ (เทียบความขัดแย้ง)
    var seenSvc = {};
    services.forEach(function (s) { seenSvc[s.provider_id + '|' + s.cat_id + '|' + s.name] = true; });
    rows.forEach(function (raw, i) {
      var n = i + 2; // เลขแถวตามไฟล์ (แถว 1 = หัวคอลัมน์)
      if (!raw || Object.keys(raw).every(function (k) { return clean_(raw[k]) === ''; })) { report.blank++; return; } // แถวว่างข้ามเงียบ ๆ
      var res = validateImportRow_(raw || {}, cats, opts.mine), v = res.value, errs = res.errors;
      var dkey = v.districts ? v.districts.slice().sort().join(',') : '';
      if (!errs.length) {
        var first = fileFirst[v.phone];
        if (first && (first.name !== v.name || first.type !== v.type || first.dkey !== dkey)) {
          errs.push('เบอร์นี้ปรากฏในแถว ' + first.row + ' ด้วยชื่อ/ประเภท/อำเภอไม่ตรงกัน แถวที่เบอร์เดียวกันต้องใส่ข้อมูล ASP เหมือนกัน');
        }
      }
      var existing = !errs.length ? byPhone[v.phone] : null;
      if (existing && opts.selfRegister) errs.push('เบอร์นี้มีในระบบแล้ว ถ้าเป็นของคุณ ให้ติดต่อเจ้าหน้าที่ สนง.เกษตรเพื่อผูกบัญชี');
      else if (existing && opts.staff && !providerVisibleTo_(opts.staff, existing)) errs.push('เบอร์นี้เป็นของ ASP ที่อยู่นอกพื้นที่ที่คุณดูแล ติดต่อเจ้าหน้าที่จังหวัด');
      if (errs.length) { report.errors.push({ row: n, message: errs.join(' · ') }); return; }
      if (!fileFirst[v.phone]) fileFirst[v.phone] = { row: n, name: v.name, type: v.type, dkey: dkey };
      var provider = existing;
      if (!provider) {
        var rec = {
          provider_id: newId_('p'), name: v.name, type: v.type, phone: v.phone, districts: v.districts.join(', '),
          base_subdistrict: v.subdistrict, show_public: 'ไม่', availability: 'ว่าง', machine_count: v.machine_count,
          created_at: new Date().toISOString(), status: 'รอยืนยัน'
        };
        Object.keys(opts.newProvider || {}).forEach(function (k) { rec[k] = opts.newProvider[k]; });
        provider = dbInsertNoLock_('Providers', rec, opts.actor);
        byPhone[v.phone] = provider;
        report.imported_providers++;
      } else if (provider.name !== v.name) {
        report.notes.push({ row: n, message: 'เบอร์นี้มีในระบบแล้วในชื่อ "' + provider.name + '" เพิ่มบริการให้ ASP รายเดิม' });
      }
      var skey = provider.provider_id + '|' + v.cat_id + '|' + v.service;
      if (seenSvc[skey]) { report.skipped_duplicates++; report.notes.push({ row: n, message: 'ข้าม: มีบริการ "' + v.service + '" ของ ASP รายนี้ในหมวดนี้แล้ว' }); return; }
      seenSvc[skey] = true;
      dbInsertNoLock_('Services', {
        service_id: newId_('s'), provider_id: provider.provider_id, cat_id: v.cat_id, name: v.service, crops: v.crops,
        unit: v.unit, price_by_crop: JSON.stringify({ 'ทุกพืช': v.price }), machine: v.machine, active: 'ใช่'
      }, opts.actor);
      report.imported_services++;
    });
    return report;
  });
}

/** เจ้าหน้าที่: นำเข้าไฟล์ หรือกรอกทีละราย (show_public=true = ASP ยินยอมแสดงเบอร์ เจ้าหน้าที่รับรอง) */
function providersImport_(ctx, staff, payload) {
  var rows = payload && payload.rows;
  if (!Array.isArray(rows) || !rows.length) throw apiError_('BAD_REQUEST', 'ไม่พบข้อมูลในไฟล์ ตรวจว่าแถวแรกเป็นหัวคอลัมน์ตามแม่แบบ');
  if (rows.length > IMPORT_MAX_ROWS) throw apiError_('TOO_LARGE', 'ไฟล์ใหญ่เกินไป (' + rows.length + ' แถว) นำเข้าได้ครั้งละไม่เกิน ' + IMPORT_MAX_ROWS + ' แถว กรุณาแบ่งไฟล์');
  var np = {};
  if (payload.show_public === true) np.show_public = 'ใช่';
  return importRows_(rows, { actor: actorOf_(ctx), mine: staffDistricts_(staff), staff: staff, newProvider: np });
}

/** ASP สมัครเอง ได้ 1 ราย/บัญชี รอเจ้าหน้าที่ยืนยันก่อนแสดงสาธารณะ */
function providerRegister_(ctx, payload) {
  payload = payload || {};
  if (payload.accept !== true) throw apiError_('CONSENT_REQUIRED', 'ต้องกดยอมรับข้อความความยินยอมของ ASP ก่อนสมัคร');
  if (payload.version !== ASP_CONSENT_VERSION) throw apiError_('CONSENT_VERSION', 'ข้อความความยินยอมมีการปรับปรุง โปรดเปิดหน้าใหม่แล้วอ่านอีกครั้ง');
  var rows = payload.rows;
  if (!Array.isArray(rows) || !rows.length) throw apiError_('BAD_REQUEST', 'กรุณาใส่บริการอย่างน้อย 1 อย่าง');
  if (rows.length > REGISTER_MAX_ROWS) throw apiError_('TOO_LARGE', 'สมัครครั้งแรกใส่บริการได้ไม่เกิน ' + REGISTER_MAX_ROWS + ' อย่าง');
  if (providerByUser_(ctx.userId)) throw apiError_('ALREADY_REGISTERED', 'บัญชีนี้สมัครเป็น ASP แล้ว');
  var np = { user_id: ctx.userId, line_user_id: ctx.lineUserId, consent_at: new Date().toISOString(), show_public: payload.show_public === true ? 'ใช่' : 'ไม่' };
  if (payload.lat !== undefined && payload.lat !== '' && payload.lat !== null) { var pt = parseBase_(payload.lat, payload.lng); np.base_lat = pt.lat; np.base_lng = pt.lng; }
  var report = importRows_(rows, {
    actor: actorOf_(ctx), mine: ASP_DISTRICTS.slice(), selfRegister: true,
    newProvider: np
  });
  report.registered = report.imported_providers > 0;
  if (report.registered) { var pr = providerByUser_(ctx.userId) || {}; noteStaff_(parseDistricts_(pr.districts), { kind: 'asp_new', title: 'มี ASP สมัครใหม่ รอยืนยัน', body: pr.districts ? 'อ.' + pr.districts : '', link: 'staff/providers', key: 'asp_new:' + pr.provider_id }, ctx.userId); }
  return report;
}

function providerByUser_(userId) {
  if (!userId) return null;
  return dbAll_('Providers').filter(function (p) { return p.user_id === userId; })[0] || null;
}

/** รายชื่อ ASP ที่เจ้าหน้าที่เห็นได้ (เห็นเบอร์ได้ เพราะเป็นเจ้าหน้าที่ที่ยืนยันตัวตน) */
function providersList_(staff) {
  var svc = dbAll_('Services');
  return dbAll_('Providers').filter(function (p) { return providerVisibleTo_(staff, p); }).map(function (p) {
    return {
      provider_id: p.provider_id, name: p.name, type: p.type, phone: p.phone, districts: p.districts, status: p.status, show_public: p.show_public, self_registered: !!(p.user_id || p.line_user_id), linked: !!p.user_id,
      base_subdistrict: p.base_subdistrict, base_lat: p.base_lat, base_lng: p.base_lng,
      verified_at: p.verified_at, verified_by: p.verified_by,
      readiness_level: p.readiness_level, machine_count: p.machine_count, trainings: trainingsOf_(p),
      services: svc.filter(function (s) { return s.provider_id === p.provider_id; }).map(function (s) {
        return { cat_id: s.cat_id, name: s.name, unit: s.unit, price_by_crop: s.price_by_crop };
      })
    };
  });
}

function findVisibleProvider_(staff, id) {
  var p = dbAll_('Providers').filter(function (x) { return x.provider_id === String(id || ''); })[0];
  if (!p || !providerVisibleTo_(staff, p)) throw apiError_('NOT_FOUND', 'ไม่พบ ASP รายนี้ในพื้นที่ที่คุณดูแล');
  return p;
}

function providersVerify_(ctx, staff, payload) {
  var p = findVisibleProvider_(staff, payload && payload.provider_id);
  if (p.status === 'ระงับ') throw apiError_('BAD_STATE', 'ASP รายนี้ถูกระงับ ติดต่อผู้ดูแลจังหวัดก่อนยืนยัน');
  var patch = { status: 'ใช้งาน', verified_by: staff.name, verified_at: new Date().toISOString() };
  if (payload.show_public === true) patch.show_public = 'ใช่';
  if (payload.show_public === false) patch.show_public = 'ไม่';
  dbUpdate_('Providers', p.provider_id, patch, actorOf_(ctx));
  verifyPhoneOf_(p.user_id, p.phone, staff.name || 'เจ้าหน้าที่', actorOf_(ctx));
  if (p.status !== 'ใช้งาน') noteUser_(p.user_id, { kind: 'approved', title: 'บัญชี ASP ของคุณได้รับการยืนยันแล้ว', body: 'เกษตรกรค้นหาคุณเจอแล้ว ตรวจราคาของคุณให้ครบ', link: 'account', key: 'approved:' + p.provider_id + ':' + patch.verified_at }, ctx.userId);
  return { provider_id: p.provider_id, status: 'ใช้งาน' };
}

/** ตรวจพิกัดจุดจอด: ต้องเป็นตัวเลขและอยู่ในกรอบจังหวัด (กันสลับละติจูด/ลองจิจูด) */
function parseBase_(rawLat, rawLng) {
  var lat = Number(rawLat), lng = Number(rawLng);
  if (!isFinite(lat) || !isFinite(lng) || rawLat === '' || rawLng === '' || rawLat == null || rawLng == null) throw apiError_('BAD_REQUEST', 'พิกัดต้องเป็นตัวเลข เช่น ละติจูด 16.4827 ลองจิจูด 99.5226');
  if (lat < KPP_BOUNDS.latMin || lat > KPP_BOUNDS.latMax || lng < KPP_BOUNDS.lngMin || lng > KPP_BOUNDS.lngMax) {
    throw apiError_('OUT_OF_AREA', 'พิกัดนี้อยู่นอกจังหวัดกำแพงเพชร ตรวจว่าไม่ได้สลับละติจูด (ราว 16) กับลองจิจูด (ราว 99.5)');
  }
  return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
}

function providersSetBase_(ctx, staff, payload) {
  var p = findVisibleProvider_(staff, payload && payload.provider_id);
  var pt = parseBase_(payload && payload.lat, payload && payload.lng);
  var lat = pt.lat, lng = pt.lng;
  dbUpdate_('Providers', p.provider_id, { base_lat: Math.round(lat * 1e6) / 1e6, base_lng: Math.round(lng * 1e6) / 1e6 }, actorOf_(ctx));
  return { provider_id: p.provider_id, base_lat: lat, base_lng: lng };
}
