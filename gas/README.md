# gas/ – Google Apps Script (หลังบ้าน)

ติดตั้งตามคู่มือ `docs/04-gas-setup.md`

| ไฟล์ | หน้าที่ |
| --- | --- |
| `Schema.gs` | นิยาม 15 แผ่นงาน + หมวดบริการตั้งต้น 8 หมวด + 11 อำเภอ |
| `Setup.gs` | `setupSystem()` สร้างไฟล์ Sheets และแผ่นงาน รันซ้ำได้ไม่ลบข้อมูล เพิ่มคอลัมน์ใหม่ต่อท้ายให้ |
| `Notes.gs` | กล่องแจ้งเตือนในเว็บแอป: เพิ่มแบบไม่ซ้ำ นับ อ่าน ล้างรายการเก่า และข้อความของทุกเหตุการณ์ (D44, D49) |
| `Audit.gs` | ชั้นเขียนข้อมูล `dbInsert_` / `dbUpdate_` / `dbAll_` ล็อกกันชน + เขียน AuditLog |
| `Auth.gs` | ตรวจตัวตนทุกคำขอด้วยบัตรผ่าน และตรวจ LINE ID token กับ LINE ตอนเข้าสู่ระบบ ต้องตั้ง `LIFF_CHANNEL_ID` |
| `Accounts.gs` | บัญชีกลาง (`Users`) และบัตรผ่าน 30 วัน (`Sessions` เก็บเฉพาะค่าแฮช) `auth.line` / `auth.logout` / `auth.logoutAll` |
| `Google.gs` | เข้าด้วย Gmail: ตรวจโทเค็น Google เอง ผูกบัญชี (`GOOGLE_CLIENT_ID` ค่าสาธารณะ · `GOOGLE_TESTERS` อีเมลที่เปิดให้ใช้) |
| `Phone.gs` | เข้าด้วยเบอร์ + PIN ผูกหลายทางเข้า ตรวจเบอร์ และรหัสผูก ASP (`PIN_KEY` ระบบสร้างเอง ห้ามแก้หรือลบ · `PHONE_TESTERS` เบอร์ที่เปิดให้ใช้ คั่นด้วยจุลภาค) |
| `Migrate.gs` | `migrateAccounts()` รันครั้งเดียว: สำรองไฟล์ เพิ่มแผ่นงาน แล้วสร้างบัญชีให้ผู้ใช้ LINE เดิม |
| `Me.gs` | `me.get` / `me.consent` ข้อมูลของตัวเอง + ความยินยอม PDPA (`CONSENT_VERSION`) |
| `Api.gs` | `doGet` / `doPost` คืน JSON (POST แบบ `text/plain`), ตัวเช็กสิทธิ์เจ้าหน้าที่ 2 ระดับ |
| `selfTest.gs` | `selfTest()` ตรวจระบบหลัง setup |
| `test/gas.test.js` | ทดสอบในเครื่อง: `node gas/test/gas.test.js && node gas/test/notes.test.js` |

action แบ่ง 3 กลุ่ม: สาธารณะอ่านอย่างเดียว (`ping`, `categories.list`) · ผู้ใช้ (`me.get`, `me.consent` ต้องส่ง `session` ที่ได้จาก `auth.line`) · เจ้าหน้าที่ (`STAFF_ACTIONS` ยังว่าง) ถ้าส่ง token มาแต่ยังไม่ได้ตั้ง `LIFF_CHANNEL_ID` หรือ token ไม่ผ่าน จะถูกปฏิเสธ ไม่ปล่อยผ่าน

ความลับทั้งหมดอยู่ใน Script Properties: `FIRST_ADMIN_EMAIL`, `LIFF_CHANNEL_ID`, `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_CHANNEL_SECRET`, `LIFF_CHANNEL_ID`, `WORKER_SHARED_KEY`, `PIN_KEY`, `PHONE_TESTERS`, `GOOGLE_TESTERS` ส่วน `SHEET_ID` ระบบตั้งให้เอง ไฟล์ `.clasp.json` / `.clasprc.json` ห้ามขึ้น git
