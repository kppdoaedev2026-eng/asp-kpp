/**
 * โครงสร้างฐานข้อมูล 15 แผ่นงาน (ตาม docs/01-concept.md หัวข้อ "โครงสร้างฐานข้อมูล")
 * หัวคอลัมน์เป็นชื่ออังกฤษ snake_case เพื่อให้ API คงที่ ส่วนความหมายภาษาไทยอยู่ในคอมเมนต์
 * เพิ่มคอลัมน์ใหม่: ต่อท้ายรายการ headers แล้วรัน setupSystem() ซ้ำ (ไม่ลบข้อมูลเดิม)
 */
var ASP_DISTRICTS = ['เมืองกำแพงเพชร', 'ไทรงาม', 'คลองลาน', 'ขาณุวรลักษบุรี', 'คลองขลุง', 'พรานกระต่าย',
  'ลานกระบือ', 'ทรายทองวัฒนา', 'ปางศิลาทอง', 'บึงสามัคคี', 'โกสัมพีนคร'];

var JOB_STATUSES = ['รอตอบ', 'เสนอราคา', 'ยืนยัน', 'กำลังทำ', 'เสร็จ', 'ยกเลิก'];

var ASP_SCHEMA = [
  { name: 'Categories', // หมวดบริการ
    headers: ['cat_id', 'name', 'icon', 'color_token', 'sort'] },

  { name: 'Providers', // ผู้ให้บริการ ASP
    headers: ['provider_id', 'name', 'type', 'phone', 'line_user_id', 'districts',
      'base_lat', 'base_lng', 'show_public', // show_public = ASP ยินยอมให้แสดงเบอร์และจุดจอดต่อสาธารณะ
      'fee_mode', 'free_km', 'fee_bands', 'fee_per_km', 'waive_rai', 'min_charge',
      'availability', 'machine_count', 'readiness_level', 'trainings',
      'verified_by', 'verified_at', 'rating_avg', 'consent_at', 'created_at', 'status', 'base_subdistrict', 'user_id', 'bind_hash', 'bind_expires'],
    validations: [
      { col: 'fee_mode', values: ['ฟรี', 'ช่วงระยะ', 'ต่อกม.'] },
      { col: 'availability', values: ['ว่าง', 'เต็ม'] },
      { col: 'show_public', values: ['ใช่', 'ไม่'] },
      { col: 'status', values: ['รอยืนยัน', 'ใช้งาน', 'ระงับ'] }
    ] },

  { name: 'Services', // บริการและราคาเบื้องต้น
    headers: ['service_id', 'provider_id', 'cat_id', 'name', 'crops', 'unit', 'price_by_crop', 'machine', 'active'],
    validations: [
      { col: 'unit', values: ['ไร่', 'ตัน', 'ชั่วโมง', 'เหมาแปลง'] },
      { col: 'active', values: ['ใช่', 'ไม่'] }
    ] },

  { name: 'Farmers', // เกษตรกร
    headers: ['farmer_id', 'line_user_id', 'name', 'phone', 'district', 'subdistrict', 'font_size', 'consent_at', 'consent_version', 'created_at', 'user_id'] },

  { name: 'Plots', // แปลง (สิ่งที่ไม่ค่อยเปลี่ยน)
    headers: ['plot_id', 'farmer_id', 'label', 'district', 'subdistrict', 'lat', 'lng',
      'boundary_geojson', 'area_sqm', 'measure_method', 'area_confirmed', 'updated_at'],
    validations: [
      { col: 'measure_method', values: ['แตะมุม', 'เดินรอบ GPS', 'กรอกเอง'] },
      { col: 'area_confirmed', values: ['ใช่', 'ไม่'] }
    ] },

  { name: 'PlotSeasons', // รอบปลูก เก็บทุกฤดู ไม่เขียนทับ
    headers: ['season_id', 'plot_id', 'crop', 'variety', 'plant_month', 'expected_harvest',
      'area_rai', 'status', 'confirmed_at', 'updated_by', 'created_at'],
    validations: [{ col: 'status', values: ['กำลังปลูก', 'จบรอบ'] }] },

  { name: 'Jobs', // คำขอจ้างและงานทุกสถานะ
    headers: ['job_id', 'farmer_id', 'plot_id', 'season_id', 'crop_at_request', 'crop_confirmed_at',
      'provider_id', 'service_id', 'booked_by', 'wanted_date', 'area_rai', 'area_confirmed_at',
      'unit_price', 'travel_fee', 'discount', 'estimate_total', 'agreed_total',
      'status', 'channel', 'pay_status', 'repeat_of', 'group_id',
      'after_saved_time', 'after_price_vs_before', 'note',
      'requested_at', 'quoted_at', 'confirmed_at', 'started_at', 'done_at', 'cancelled_at', 'owner_name', 'owner_phone', 'crop_mismatch_at', 'notify_count', 'followup_at', 'cancel_reason'],
    validations: [
      { col: 'status', values: JOB_STATUSES },
      { col: 'channel', values: ['ระบบ', 'โทร', 'LINE'] },
      { col: 'pay_status', values: ['ยังไม่จ่าย', 'จ่ายแล้ว'] }
    ] },

  { name: 'ContactLogs', // นับการกดโทร/LINE ไม่เก็บชื่อหรือเบอร์ผู้กด (D11)
    headers: ['log_id', 'time', 'provider_id', 'channel', 'cat_id', 'district', 'subdistrict', 'answer', 'job_id'],
    validations: [
      { col: 'channel', values: ['โทร', 'LINE'] },
      { col: 'answer', values: ['ตกลง', 'ยัง', 'ไม่ตอบ'] }
    ] },

  { name: 'Reviews', // ดาว ความเห็น คำตอบ ASP
    headers: ['review_id', 'job_id', 'rating', 'comment', 'provider_reply', 'created_at', 'replied_at'] },

  { name: 'Issues', // แจ้งปัญหา
    headers: ['issue_id', 'job_id', 'reporter', 'type', 'detail', 'district', 'handled_by', 'status', 'created_at'],
    validations: [{ col: 'status', values: ['ใหม่', 'กำลังดำเนินการ', 'ปิดเรื่อง'] }] },

  { name: 'Staff', // เจ้าหน้าที่และสิทธิ์ 2 ระดับ (D12)
    headers: ['email', 'name', 'level', 'districts', 'active', 'created_at', 'line_user_id', 'bind_code', 'bind_expires', 'user_id'],
    validations: [
      { col: 'level', values: ['จังหวัด', 'อำเภอ'] },
      { col: 'active', values: ['ใช่', 'ไม่'] }
    ] },

  { name: 'Users', // บัญชีกลาง 1 คน 1 แถว ผูกได้หลายทางเข้า (D43)
    headers: ['user_id', 'name', 'line_user_id', 'google_sub', 'google_email', 'phone', 'phone_verified_at', 'phone_verified_by', 'created_at', 'status',
      'pin_hash', 'pin_fails', 'pin_locked_until', 'reset_hash', 'reset_expires', 'reset_requested_at'],
    validations: [{ col: 'status', values: ['ใช้งาน', 'ระงับ'] }] },

  { name: 'Sessions', // บัตรผ่าน 30 วัน เก็บเฉพาะค่าแฮช
    headers: ['session_hash', 'user_id', 'method', 'created_at', 'expires_at'] },

  { name: 'Notifications', // กล่องแจ้งเตือนในเว็บแอป (D44) read_at ว่าง = ยังไม่อ่าน
    headers: ['note_id', 'user_id', 'kind', 'title', 'body', 'link', 'dedupe_key', 'created_at', 'read_at'] },

  { name: 'AuditLog', // บันทึกการแก้ไข
    headers: ['time', 'actor', 'sheet', 'record_id', 'action', 'old_value', 'new_value'] }
];

// หมวดบริการตั้งต้น 8 หมวด (color_token ตรงกับ design/tokens.json)
var ASP_CATEGORIES_SEED = [
  ['soil', 'เตรียมดิน', 'tractor', 'cat-soil', 1],
  ['plant', 'ปลูก', 'sprout', 'cat-plant', 2],
  ['care', 'ใส่ปุ๋ย ดูแล', 'drop', 'cat-care', 3],
  ['drone', 'โดรนพ่นยา', 'drone', 'cat-drone', 4],
  ['harvest', 'เก็บเกี่ยว', 'harvest', 'cat-harvest', 5],
  ['haul', 'ขนส่ง', 'truck', 'cat-haul', 6],
  ['residue', 'จัดการเศษซาก ไม่เผา', 'residue', 'cat-residue', 7],
  ['lab', 'ตรวจดิน ที่ปรึกษา', 'flask', 'cat-lab', 8]
];
