# คู่มือตั้งค่า LINE (ขั้น 1.1)

ทำครั้งเดียว ประมาณ 30–40 นาที ใช้บัญชี LINE ของคุณหรือกลุ่มที่หน่วยงานดูแล **ห้ามส่งค่า Channel secret / token ให้ใครหรือใส่ใน git** (ในคู่มือนี้ที่ต้องใส่ใน Script Properties มีแค่ Channel ID ซึ่งไม่ใช่ความลับ)

## 1. สร้าง LINE Official Account

1. เปิด https://manager.line.biz/ → **สร้างบัญชี** (Create account) แล้วล็อกอินด้วยบัญชี LINE
2. ชื่อบัญชี: **จ้างเกษตรใกล้บ้าน กำแพงเพชร** · ประเภทธุรกิจ/หมวด: บริการภาครัฐ หรือการเกษตร (เลือกที่ใกล้ที่สุด)
3. แพ็กเกจ: **ฟรี** (ส่งข้อความได้ 300 ครั้ง/เดือน)
4. สร้างเสร็จแล้ว ที่เมนู **ตั้งค่า → Messaging API → เปิดใช้ Messaging API** เลือก Provider ใหม่ชื่อ `สนง.เกษตรจังหวัดกำแพงเพชร` (ถ้าถามให้ตั้ง Privacy policy / Terms ใส่ลิงก์ https://kppdoaedev2026-eng.github.io/asp-kpp/ ไปก่อนได้)

## 2. สร้าง LINE Login channel (ตัวที่ใช้กับ LIFF)

1. เปิด https://developers.line.biz/console/ → เลือก Provider `สนง.เกษตรจังหวัดกำแพงเพชร` → **Create a new channel → LINE Login**
2. ข้อมูล: Channel name `จ้างเกษตรใกล้บ้าน` · Region `Thailand` · App types ติ๊ก **Web app**
3. สร้างแล้ว เปิดแท็บ **Basic settings** จดค่า **Channel ID** (ตัวเลข 10 หลัก ไม่ใช่ความลับ)
4. แท็บ **Basic settings → Linked OA** (หรือ Bot link) เลือก OA ในข้อ 1 และตั้ง **Add friend option** เป็น "Normal" หรือ "Aggressive" เพื่อชวนเพิ่มเพื่อนตอนล็อกอิน
5. กดเปลี่ยนสถานะ channel เป็น **Published** (มุมบนของหน้า channel) มิฉะนั้นเฉพาะผู้ดูแลที่ล็อกอินได้

## 3. เพิ่มแอป LIFF

1. ใน LINE Login channel เปิดแท็บ **LIFF → Add**
2. LIFF app name: `ASP กำแพงเพชร`
3. Size: **Full**
4. **Endpoint URL:** `https://kppdoaedev2026-eng.github.io/asp-kpp/`
5. Scopes: ติ๊ก **profile** และ **openid** (ต้องมี openid ไม่งั้นไม่ได้ ID token)
6. Bot link feature: **On (Aggressive)** · Scan QR: ปิดไว้
7. กด **Add** แล้วจด **LIFF ID** (หน้าตาแบบ `1234567890-AbCdEfGh` ไม่ใช่ความลับ)

## 4. ใส่ค่าที่ต้องใช้

**4.0 อัปเดตฐานข้อมูล (ทำก่อน)** — ขั้นนี้เพิ่มคอลัมน์ `consent_version` ในแผ่นงาน Farmers เปิด Apps Script → ไฟล์ `Setup.gs` → เลือก `setupSystem` → **เรียกใช้** อีกครั้ง (ไม่ลบข้อมูลเดิม) ในบันทึกต้องเห็นบรรทัด "Farmers: เพิ่มคอลัมน์ consent_version"

**4.1 หลังบ้าน (Script Properties)** — เปิด `clasp open` (หรือลิงก์ Apps Script ที่ผมให้ไว้) → การตั้งค่าโปรเจกต์ → พร็อพเพอร์ตีของสคริปต์ → เพิ่ม
`LIFF_CHANNEL_ID` = Channel ID ของ LINE Login channel (ข้อ 2.3)

**4.2 หน้าเว็บ** — ส่ง **LIFF ID** (ข้อ 3.7) ให้ผมในแชต ผมใส่ใน `web/js/config.js` ให้ (ค่านี้เป็นสาธารณะ)

> ยังไม่ต้องใส่ Channel secret หรือ Channel access token ของ Messaging API ในขั้นนี้ ใช้ในขั้น 2.4 (ส่งแจ้งเตือน LINE)

## 5. ทดสอบ

1. เปิดบนมือถือในแอป LINE: `https://liff.line.me/<LIFF ID>` (หรือส่งลิงก์นี้ให้ตัวเองในแชต LINE แล้วกดเปิด)
2. ครั้งแรกขึ้นหน้าขออนุญาต → **อนุญาต**
3. เห็นหน้า **"ขอความยินยอม"** → กด **ยอมรับและใช้งานต่อ** → เห็นหน้าแรกพร้อมเมนูล่าง
4. ปิดแล้วเปิดใหม่ → เข้าหน้าแรกเลย ไม่ถามซ้ำ
5. ลองอีกรอบด้วยบัญชีอื่น กด **ไม่ยอมรับ** → ต้องเห็นข้อความว่าใช้ต่อไม่ได้ และไม่มีเมนูให้เข้า
6. เปิดไฟล์ Google Sheets แผ่นงาน **Farmers** ต้องเห็นแถวของคุณ มี `consent_at` และ `consent_version` ส่วนแผ่น **AuditLog** ต้องไม่เห็น LINE userId เต็ม (ขึ้น `***`)
7. ลองเปิดจากเบราว์เซอร์ธรรมดา (Chrome) ที่ https://kppdoaedev2026-eng.github.io/asp-kpp/ → ต้องมีปุ่ม **เข้าสู่ระบบด้วย LINE**

## ถ้าติดปัญหา

| อาการ | น่าจะเป็นเพราะ | วิธีแก้ |
| --- | --- | --- |
| ล็อกอินแล้วขึ้น "เข้าสู่ระบบไม่สำเร็จ" | `LIFF_CHANNEL_ID` ผิด หรือ LIFF ไม่ได้ติ๊ก openid | ตรวจข้อ 3.5 และ 4.1 (ต้องเป็น Channel ID ของ LINE Login ไม่ใช่ของ Messaging API) |
| ขึ้น "ระบบยังไม่เปิดให้เข้าสู่ระบบ" | ยังไม่ได้ตั้ง `LIFF_CHANNEL_ID` | ทำข้อ 4.1 |
| บัญชีอื่นล็อกอินไม่ได้ | channel ยังเป็น Developing | ทำข้อ 2.5 |
| เปิดแล้วหน้าขาว | Endpoint URL ผิด | ตรวจข้อ 3.4 ต้องลงท้ายด้วย `/asp-kpp/` |
