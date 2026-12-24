# ขั้น 4.1 บัญชีกลาง + หน้าตาใหม่ "ทุ่งเช้า" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ผู้ใช้ LINE เดิมเข้าด้วยบัญชีกลางที่อยู่ในระบบ 30 วัน เห็นข้อมูลเดิมครบ และทุกหน้าใช้หน้าตาใหม่แบบ A

**Architecture:** หน้าเว็บแลกโทเค็น LINE เป็นบัตรผ่านของระบบ 1 ครั้ง หลังจากนั้นทุกคำขอใช้บัตรผ่าน หลังบ้านหา `user_id` จากบัตรผ่านแล้วใช้แทน `line_user_id` ในการหาเกษตรกร ASP และเจ้าหน้าที่ หน้าเว็บรุ่นเก่าที่ยังส่งโทเค็น LINE ใช้ต่อได้ระหว่างเปลี่ยนรุ่น

**Tech Stack:** Google Apps Script (ES5 + V8), Google Sheets, HTML/CSS/JS ไม่มี build step, LIFF v2, Node สำหรับเทสต์

**Spec:** `docs/superpowers/specs/2026-12-24-account-and-inapp-notifications-design.md` · หน้าตา: `design/mockups/redesign/index.html` ชุด A (D45)

## Global Constraints

- บัตรผ่านอายุ 30 วัน ในชีตเก็บเฉพาะค่า SHA-256
- หลังบ้านไม่เชื่อ `user_id` ที่หน้าเว็บส่งมา
- เบอร์และตำแหน่งแปลงให้เฉพาะ ASP ที่รับงาน
- LINE ยังส่งข้อความตามเดิมจนถึงขั้น 4.6 จึงต้องคง `line_user_id` ไว้
- ไม่มีความลับในโค้ดหรือ git
- ตัวหนังสือ ≥ 16 px, จุดแตะ ≥ 48 px, คอนทราสต์ ≥ 4.5:1, มีวงโฟกัส, โหมดตัวใหญ่ไม่ล้น
- สีและขนาดมาจาก token เท่านั้น ปุ่มหลักหน้าละหนึ่ง การเคลื่อนไหว ≤ 300 ms และปิดเมื่อ `prefers-reduced-motion`
- ปุ่มของสิ่งที่ยังไม่มี (Gmail, เบอร์โทร, กระดิ่ง) ไม่แสดงจนกว่าจะถึงขั้นของมัน

## Review Focus

1. ล็อกอินก่อนเจ้าของรัน `migrateAccounts` → เห็นแปลงและงานเดิมครบ (Task 1)
2. กดล็อกอินซ้ำสองครั้งพร้อมกัน → ได้บัญชีเดียว (Task 1)
3. บัตรหมดอายุหรือถูกยกเลิกระหว่างใช้งาน → กลับหน้าเข้าสู่ระบบ ไม่วน (Task 3)
4. เบราว์เซอร์ปิดการเก็บข้อมูล (โหมดส่วนตัว) → ยังใช้ได้จนปิดหน้า (Task 3)
5. ไม่มีแปลงหรือไม่มีงานรอตอบ → หน้าแรกไม่มีช่องว่างหรือแถบเปล่า (Task 5)

---

### Task 1: บัญชีกลางและบัตรผ่านฝั่งหลังบ้าน

**Files:**
- Create: `gas/Accounts.gs`
- Modify: `gas/Schema.gs`, `gas/Auth.gs`, `gas/Api.gs`, `gas/Audit.gs`, `gas/Notify.gs`
- Test: `gas/test/gas.test.js` (เพิ่ม `Accounts` ในรายการไฟล์ และ `CacheService.remove` ในตัวจำลอง)

**Interfaces:**
- Produces:
  - ชีต `Users`: `user_id, name, line_user_id, google_sub, google_email, phone, phone_verified_at, phone_verified_by, created_at, status`
  - ชีต `Sessions`: `session_hash, user_id, method, created_at, expires_at`
  - คอลัมน์ `user_id` ต่อท้าย `Farmers`, `Providers`, `Staff`
  - `loginLine_(idToken) -> {session, expires_at}` ค่า `session` ขึ้นต้น `s_`
  - `ctxFromSession_(session) -> {kind:'user', userId, lineUserId, name, method}` ไม่ผ่าน = `AUTH_INVALID`
  - `findOrCreateLineUser_(sub, name) -> user` ทำใน `withLock_` และเติม `user_id` ให้แถวเดิมที่ `line_user_id` ตรงกัน
  - `requireUser_(ctx)` แทน `requireLine_`
  - action `auth.line` (สาธารณะ, payload `{id_token}`), `auth.logout`, `auth.logoutAll`

- [ ] **Step 1: เขียนเทสต์ที่ยังไม่ผ่าน**

```js
goodToken('Ulegacy1', 'ป้าเดิม');
store.sheets.Farmers.rows.push(rowFor('Farmers', { farmer_id: 'f_old1', line_user_id: 'Ulegacy1', name: 'ป้าเดิม' }));
const s1 = post({ action: 'auth.line', payload: { id_token: 'x.y.z' } }).data;
assert.ok(/^s_/.test(s1.session));
assert.ok(Math.abs(Date.parse(s1.expires_at) - Date.now() - 30 * 86400000) < 60000);
assert.ok(!JSON.stringify(store.sheets.Sessions.rows).includes(s1.session));
assert.strictEqual(post({ action: 'me.get', session: s1.session }).data.farmer.farmer_id, 'f_old1');
post({ action: 'auth.line', payload: { id_token: 'x.y.z' } });
assert.strictEqual(store.sheets.Users.rows.filter(r => r.includes('Ulegacy1')).length, 1);
post({ action: 'auth.logout', session: s1.session });
assert.strictEqual(post({ action: 'me.get', session: s1.session }).error.code, 'AUTH_INVALID');
```

เพิ่มอีก 4 กรณี: บัตรหมดอายุ → `AUTH_INVALID` · `auth.logoutAll` ปิดทุกบัตรของคนนั้นแต่ไม่กระทบคนอื่น · ส่ง `payload.user_id` ของคนอื่นแล้วยังได้ข้อมูลตัวเอง · คำขอแบบเดิมที่ใช้ `idToken` ยังผ่าน `rowFor(sheet, obj)` เป็นตัวช่วยเทสต์ที่เรียงค่าตามหัวคอลัมน์

- [ ] **Step 2: รัน `node gas/test/gas.test.js`** คาดว่าไม่ผ่านที่ `auth.line` (`UNKNOWN_ACTION`)
- [ ] **Step 3: เขียน `gas/Accounts.gs` ตาม Interfaces** บัตรผ่านสร้างจาก UUID 2 ตัว แคช ctx 300 วินาทีด้วยกุญแจ `sess_<hash>` และลบแคชเมื่อออกจากระบบ `Sessions` ไม่บันทึกลง AuditLog
- [ ] **Step 4: ต่อเข้า `route_`** ถ้ามี `session` ใช้ `ctxFromSession_` ถ้ามีแต่ `idToken` ตรวจ LINE แบบเดิมแล้วผ่าน `findOrCreateLineUser_` เพิ่ม `line_user_id, google_sub, google_email` ในรายการปิดบังของ `maskForAudit_`
- [ ] **Step 5: เพิ่ม `purgeSessions_()`** ลบบัตรหมดอายุ เรียกจาก `expireQuotesTrigger` เพื่อไม่ต้องติดตั้งตัวตั้งเวลาเพิ่ม พร้อมเทสต์ว่าบัตรที่ยังไม่หมดอายุไม่ถูกลบ
- [ ] **Step 6: รันเทสต์ให้ผ่าน แล้ว commit** `บัญชีกลางและบัตรผ่าน 30 วัน`

### Task 2: เปลี่ยนการหาเจ้าของข้อมูลเป็น user_id และย้ายผู้ใช้เดิม

**Files:**
- Modify: `gas/Me.gs`, `gas/Api.gs`, `gas/Providers.gs`, `gas/Pricing.gs`, `gas/Plots.gs`, `gas/Search.gs`, `gas/Contact.gs`, `gas/Setup.gs`, `gas/Demo.gs`
- Create: `gas/Migrate.gs`
- Test: `gas/test/gas.test.js`

**Interfaces:**
- Consumes: `ctx.userId`, `findOrCreateLineUser_`
- Produces:
  - `findFarmer_(userId)`, `providerByUser_(userId)`, `staffByUser_(userId)` แทนตัวเดิมที่รับ LINE id
  - `meGet_` เพิ่ม `logins: {line: true|false, google: false, phone: false}` ไม่คืนรหัสจริง
  - `migrateAccounts() -> {users_before, users_after, farmers, providers, staff, skipped}`

- [ ] **Step 1: เขียนเทสต์ที่ยังไม่ผ่าน** สำหรับ `migrateAccounts`: เกษตรกร ASP และเจ้าหน้าที่ที่ใช้ LINE เดียวกันได้ `user_id` เดียวกัน · ASP นำเข้าที่ไม่มี LINE คงว่าง · จำนวนแถว `Farmers`, `Plots`, `Jobs` เท่าเดิม · รันซ้ำแล้ว `users_after` เท่าเดิม · บัญชีของข้อมูล `Udemo_` ใช้ id ขึ้นต้น `demo_` และ `cleanDemo()` ลบได้
- [ ] **Step 2: รันเทสต์** คาดว่าไม่ผ่านเพราะไม่มี `migrateAccounts`
- [ ] **Step 3: เปลี่ยนทุกจุดที่ใช้ `ctx.lineUserId` เป็น `ctx.userId`** การสมัคร ASP และผูกเจ้าหน้าที่ให้เขียนทั้ง `user_id` และ `line_user_id` ข้อความผิดพลาดเปลี่ยน "บัญชี LINE นี้" เป็น "บัญชีนี้" ตรวจด้วย `grep -n "ctx.lineUserId" gas/*.gs` ต้องเหลือเฉพาะจุดที่เขียน `line_user_id`
- [ ] **Step 4: เขียน `migrateAccounts()`** สำรองไฟล์ด้วย `DriveApp.getFileById(SHEET_ID).makeCopy('สำรองก่อนย้ายบัญชี <วันเวลา>')` ถ้าสำรองไม่สำเร็จให้หยุดโดยไม่แก้ข้อมูล จบแล้วแสดงจำนวนใน Logger เป็นภาษาไทย
- [ ] **Step 5: รันเทสต์ทั้งหมดให้ผ่าน แล้ว commit** `ย้ายเจ้าของข้อมูลเป็น user_id`

### Task 3: หน้าเว็บใช้บัตรผ่านของระบบ

**Files:**
- Modify: `web/js/auth.js`, `web/js/api.js`, `web/js/app.js`
- Create: `web/test/auth.test.js`

**Interfaces:**
- Consumes: `auth.line`, `auth.logout`, `auth.logoutAll`
- Produces: `ASP_AUTH.session() -> string|null`, `ASP_AUTH.start() -> Promise<{loggedIn}>`, `ASP_AUTH.login()`, `ASP_AUTH.clear()`, `ASP_AUTH.logout(all)` และ `ASP_API.call(action, payload)` ที่แนบบัตรให้เอง

- [ ] **Step 1: เขียนเทสต์ Node ที่ยังไม่ผ่าน**: มีบัตรอยู่แล้ว → ไม่โหลด LIFF · กลับจาก LINE → เรียก `auth.line` ครั้งเดียวแล้วเก็บบัตร · `localStorage` โยน error → ใช้บัตรในหน่วยความจำ · `AUTH_INVALID` → ล้างบัตรและคืนหน้าเข้าสู่ระบบ ไม่เรียก `login()` เอง · เปิดในแอป LINE → เข้าอัตโนมัติ
- [ ] **Step 2: รัน `node web/test/auth.test.js`** คาดว่าไม่ผ่าน
- [ ] **Step 3: แก้ 3 ไฟล์** เก็บบัตรที่กุญแจ `asp-session` และตัด `ASP_AUTH.token()` ออกจากทุกจุดใน `app.js` หลังแลกบัตรแล้วเรียก `liff.logout()` เฉพาะเมื่อไม่ได้เปิดในแอป LINE จำหน้าปลายทางเดิมไว้ก่อนล็อกอิน เพื่อให้ปุ่มในข้อความ LINE ยังพาไปถูกงาน
- [ ] **Step 4: รันเทสต์ให้ผ่าน แล้ว commit** `หน้าเว็บใช้บัตรผ่าน 30 วัน`

### Task 4: ระบบการออกแบบชุด "ทุ่งเช้า"

**Files:**
- Modify: `design/tokens.json`, `design/tokens.css`, `design/components.css`, `design/README.md`, `web/css/tokens.css`, `web/css/components.css`, `web/css/base.css`, `web/index.html`

**Interfaces:**
- Produces: token `sky-100 #FCE9BE`, `sky-50 #F4F3DD`, `hill-300 #8DB98A`, `field-600 #2C7A4B`, `field-700 #236A40`, `mist #F6F8F3`, `shadow-card`, `text-nav 16px` · ฟอนต์หัวข้อ Anuphan และเนื้อหา IBM Plex Sans Thai Looped · คลาส `.land`, `.hero`, `.todo-band`, `.nav-pill`

- [ ] **Step 1: เพิ่ม token** ให้ค่าตรงกันใน `tokens.json` และ `tokens.css` แล้วคัดลอก CSS ไป `web/css` ตรวจด้วย `diff -q design/tokens.css web/css/tokens.css` ต้องไม่มีผลต่าง
- [ ] **Step 2: ปรับหัวเว็บ การ์ด ปุ่ม ช่องกรอก ชิป และเมนูล่าง** ตาม mockup A โดยคงชื่อคลาสเดิม เพื่อให้หน้า ASP เจ้าหน้าที่ แปลง และงานได้หน้าตาใหม่พร้อมกัน
- [ ] **Step 3: เปลี่ยนสีที่พิมพ์ตรงใน `base.css`** เป็น token ตรวจด้วย `grep -nE "#[0-9A-Fa-f]{3,6}" web/css/base.css` ต้องไม่พบ
- [ ] **Step 4: วัดคอนทราสต์คู่สีใหม่ทุกคู่** ต้อง ≥ 4.5:1 บันทึกค่าใน `design/README.md` แล้ว commit `ระบบการออกแบบทุ่งเช้า`

### Task 5: หน้าเข้าสู่ระบบ หน้าแรก เมนู และหน้าบัญชี

**Files:**
- Modify: `web/js/app.js`, `web/js/search.js`, `web/js/consent.js`, `web/css/base.css`, `web/sw.js`, `web/manifest.webmanifest`
- Create: `web/js/landscape.js`, `web/js/account.js`

**Interfaces:**
- Consumes: คลาสจาก Task 4, `ASP_AUTH.logout(all)`, `me.logins`, `jobs.mine`, `plots.list`
- Produces: `ASP_LAND.svg(height, horizon) -> string`, `ASP_ACCOUNT.render(box, ctx)`, route `#account`

- [ ] **Step 1: หน้าเข้าสู่ระบบ** ตาม mockup A แสดงเฉพาะปุ่ม LINE ข้อความใต้ปุ่ม "เข้าครั้งเดียว ใช้ได้ 30 วัน"
- [ ] **Step 2: หน้าแรก** ภาพทุ่ง ช่องค้นหา หมวดครบ 8 แถบ "มีราคารอคุณตอบ" และรายการ ASP คงตัวกรองอำเภอ มุมมองแผนที่ และลำดับ ASP เดิม (D42) แถบแสดงเฉพาะเมื่อมีงานสถานะ "เสนอราคา" ถ้ามีหลายงานเขียน "มี N ราคารอคุณตอบ" และพาไปหน้างาน ป้ายชื่อแปลงแสดงเมื่อมีแปลงเท่านั้น ข้อมูล 2 ส่วนนี้โหลดหลังหน้าแสดงแล้ว และถ้าโหลดไม่ได้ให้ซ่อนโดยไม่กระทบหน้า
- [ ] **Step 3: เมนู** เกษตรกร 4 ปุ่ม: หน้าแรก แปลง งาน บัญชี · ASP เพิ่ม "งานเข้า" เป็นปุ่มที่ 5 · เมนูเจ้าหน้าที่อยู่ในหน้าบัญชีบนมือถือ และอยู่ในแถบซ้ายบนคอมพิวเตอร์
- [ ] **Step 4: หน้าบัญชี** ชื่อ ทางเข้าที่ผูก (LINE) สวิตช์ตัวใหญ่ ลิงก์ ASP หรือสมัคร ASP ลิงก์เจ้าหน้าที่ ปุ่มออกจากระบบ และออกจากระบบทุกเครื่องแบบกดยืนยันสองครั้ง
- [ ] **Step 5: เพิ่มไฟล์ใหม่ใน `index.html` และ `SHELL` ของ `sw.js`** ขึ้นรุ่นเป็น `asp-shell-v20` แล้ว commit `หน้าตาใหม่ทุ่งเช้า`

### Task 6: ตรวจรวมและส่งขึ้นระบบ

- [ ] **Step 1: รันเทสต์** `node gas/test/gas.test.js` และ `node web/test/auth.test.js` ผ่านทั้งคู่
- [ ] **Step 2: ถ่ายภาพทุกหน้าด้วยข้อมูลจำลอง** ที่กว้าง 360, 390 และ 1280 px และโหมดตัวใหญ่ที่ 360 px ต้องไม่มีการเลื่อนแนวนอน ตัวหนังสือล้น หรือปุ่มเล็กกว่า 48 px
- [ ] **Step 3: `clasp push`** โดยยังไม่เปลี่ยนรุ่นที่ผู้ใช้เรียก แล้วให้เจ้าของรัน `setupSystem` และ `migrateAccounts` และส่งผลใน "บันทึกการดำเนินการ" กลับมา
- [ ] **Step 4: เมื่อจำนวนก่อนและหลังตรงกัน** จึง `clasp redeploy` (API 3.0) ตามด้วยเผยแพร่หน้าเว็บ แล้วตรวจ `ping` และไฟล์ JS ที่ใช้งานจริง
- [ ] **Step 5: ให้เจ้าของทดสอบบนมือถือ** ใน `PLAN.md` เป็น 🟡 และเปลี่ยนเป็น ✅ เมื่อผ่านครบ

**ถอยกลับ:** redeploy หลังบ้านรุ่น 20 และเผยแพร่หน้าเว็บ commit ก่อน Task 3 ข้อมูลเดิมไม่เสียเพราะ `line_user_id` ยังอยู่ และมีไฟล์สำรอง
