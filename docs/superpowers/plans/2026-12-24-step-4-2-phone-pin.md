# ขั้น 4.2 เบอร์โทร + PIN – แผนลงมือ

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** สมัครและเข้าใช้ด้วยเบอร์ + PIN ได้ (เฉพาะเบอร์ทดสอบ) ผูกหลายทางในบัญชีเดียว และเจ้าหน้าที่ตรวจเบอร์/ออกรหัสได้

**Architecture:** ตรรกะเบอร์ทั้งหมดอยู่ใน `gas/Phone.gs` ออกบัตรผ่านเดิมจาก `Accounts.gs` ด้วย method `phone` หน้าเว็บเพิ่ม `web/js/phone.js` (เข้า/สมัคร/ลืม PIN/ผูก) และ `web/js/phone-staff.js`

**Tech Stack:** GAS + Sheets, HTML/CSS/JS ล้วน, เทสต์ Node

**Spec:** `docs/superpowers/specs/2026-12-24-account-and-inapp-notifications-design.md` ข้อ 3, 4, 6, 8 (D43)

## Global Constraints

- PIN 6 หลัก ห้ามเลขซ้ำหมด เลขเรียง หรือ 6 ตัวท้ายของเบอร์
- ผิด 5 ครั้งล็อก 15 นาที ผิดครบ 10 ครั้งล็อก 24 ชั่วโมง นับต่อเบอร์ เก็บในชีต · LINE ยังเข้าได้
- PIN และรหัสทุกชนิดเก็บเฉพาะ HMAC-SHA256 ด้วย Script Property `PIN_KEY` ที่ `setupSystem` สร้างครั้งเดียวและไม่เขียนทับ
- เปิดเฉพาะเบอร์ใน Script Property `PHONE_TESTERS` ไม่ตั้ง = ปิดทุกเบอร์
- คำขอรอตอบของบัญชีเบอร์ที่ยังไม่ยืนยันไม่เกิน 3 · รหัสตั้ง PIN ใหม่ 24 ชั่วโมง · รหัสผูก ASP 7 วัน
- เบอร์ + PIN ใช้เมนูเจ้าหน้าที่ไม่ได้ · ข้อความความยินยอมไม่เปลี่ยนจนถึง 4.4
- โค้ดใหม่ต้องไม่ทำให้ตัวตั้งเวลา (รัน HEAD) พังบนชีตที่ยังไม่มีคอลัมน์ใหม่

## Review Focus

- Sheets ตัดเลข 0 หน้าเบอร์ → ยังหาเบอร์เจอ (งาน 1)
- กรอก PIN ถูกระหว่างถูกล็อก → ยังไม่ให้เข้า และไม่นับเพิ่ม (งาน 2)
- ผูกเบอร์ที่เป็นของบัญชีที่มีข้อมูล → ปฏิเสธ ไม่มีอะไรเปลี่ยน (งาน 3)
- เลิกผูก/ปลดเบอร์ → บัตรผ่านและแคชของทางนั้นใช้ไม่ได้ทันที (งาน 3, 4)
- ชื่อที่ขึ้นต้นด้วย `=` → เก็บเป็นข้อความ ไม่กลายเป็นสูตร (งาน 1)

### Task 1: ชั้นข้อมูล
**Files:** `gas/Schema.gs` (Users + `pin_hash,pin_fails,pin_locked_until,reset_hash,reset_expires`; Providers + `bind_hash,bind_expires` ต่อท้าย), `gas/Audit.gs` (`cell_(v)`, `dbAll_` คืนเบอร์ 10 หลัก, ปิดบังค่าแฮช), `gas/Setup.gs` (`ensurePhoneSetup_(props, log)`), `gas/test/gas.test.js`
- [ ] เทสต์: ชีตจำลองแปลงข้อความตัวเลขเป็น number เหมือนของจริง แล้วเบอร์ `0…` อ่านกลับได้ครบ 10 หลัก → เห็นว่าไม่ผ่าน → เขียนโค้ด → ผ่าน → commit

### Task 2: สมัคร เข้า ล็อก ลืม PIN
**Files:** `gas/Phone.gs`, `gas/Api.gs`
**Produces:** สาธารณะ `auth.phoneLogin{phone,pin}`, `auth.phoneSignup{phone,name,pin}`, `auth.phoneReset{phone,code,pin}` → `{session, expires_at}` · รหัสผิดพลาด `PHONE_NOT_OPEN PIN_WRONG PIN_LOCKED PIN_WEAK PHONE_TAKEN CODE_INVALID`
- [ ] เทสต์กติกา PIN, นับ 5/10, หมดล็อก, เบอร์นอกรายชื่อ, รหัสหมดอายุ/ใช้ซ้ำ → โค้ด → commit

### Task 3: ผูกหลายทาง
**Produces:** `me.phoneSet{phone,pin,move?}`, `me.pinChange{old_pin?,pin}` → `{relogin}`, `me.unlink{method}` → `{relogin}`, `me.lineLink{id_token,move?}` · `me.get` เพิ่ม `phone{number,verified}`, `method`, `staff_blocked`
- [ ] เทสต์ผูก ย้ายจากบัญชีว่าง ปฏิเสธบัญชีมีข้อมูล เหลือ 1 ทาง → โค้ด → commit

### Task 4: เจ้าหน้าที่ การยืนยันเบอร์ และรหัสผูก ASP
**Produces:** `phones.list{phone?}`, `phones.verify{phone}`, `phones.resetCode{phone}`, `phones.release{phone}` (จังหวัด), `providers.bindCode{provider_id}`, `provider.bind{code,accept,version}` · งานฝั่ง ASP เพิ่ม `contact_unverified`
- [ ] เทสต์สิทธิ์อำเภอ/จังหวัด, เพดาน 3 → 10, ยืนยันเมื่องานเสร็จครั้งแรก, เบอร์ตรง ASP นำเข้าไม่ได้สิทธิ์ → โค้ด → commit

### Task 5: หน้าเว็บ
**Files:** `web/js/phone.js`, `web/js/phone-staff.js`, แก้ `api.js auth.js app.js account.js staff.js register.js inbox.js index.html sw.js base.css`, `web/test/auth.test.js`
- [ ] ปุ่มเบอร์เห็นเฉพาะเครื่องที่เปิดลิงก์ `#phone` · ผูก LINE กลับจากหน้า LINE แล้วลงบัญชีเดิม
- [ ] ตรวจ 360/390/ตัวใหญ่/คอม และเดินขั้นตอนจริงในเบราว์เซอร์กับหลังบ้านจำลอง → commit

### Task 6: ส่งขึ้น
- [ ] `clasp push -f` → เจ้าของตั้ง `PHONE_TESTERS` แล้วรัน `setupSystem` → ได้ผลแล้วจึง `clasp redeploy` + เผยแพร่เว็บ → เจ้าของทดสอบบนมือถือ
