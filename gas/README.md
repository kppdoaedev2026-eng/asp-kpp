# gas/ – Google Apps Script (หลังบ้าน)

ติดตั้งตามคู่มือ `docs/04-gas-setup.md`

| ไฟล์ | หน้าที่ |
| --- | --- |
| `Schema.gs` | นิยาม 12 แผ่นงาน + หมวดบริการตั้งต้น 8 หมวด + 11 อำเภอ |
| `Setup.gs` | `setupSystem()` สร้างไฟล์ Sheets และแผ่นงาน รันซ้ำได้ไม่ลบข้อมูล เพิ่มคอลัมน์ใหม่ต่อท้ายให้ |
| `Audit.gs` | ชั้นเขียนข้อมูล `dbInsert_` / `dbUpdate_` / `dbAll_` ล็อกกันชน + เขียน AuditLog |
| `Auth.gs` | ตรวจ LINE ID token กับ LINE ทุกคำขอ (แคช 5 นาที) ต้องตั้ง `LIFF_CHANNEL_ID` |
| `Me.gs` | `me.get` / `me.consent` ข้อมูลของตัวเอง + ความยินยอม PDPA (`CONSENT_VERSION`) |
| `Api.gs` | `doGet` / `doPost` คืน JSON (POST แบบ `text/plain`), ตัวเช็กสิทธิ์เจ้าหน้าที่ 2 ระดับ |
| `selfTest.gs` | `selfTest()` ตรวจระบบหลัง setup |
| `test/gas.test.js` | ทดสอบในเครื่อง: `node gas/test/gas.test.js` |

action แบ่ง 3 กลุ่ม: สาธารณะอ่านอย่างเดียว (`ping`, `categories.list`) · ผู้ใช้ LINE (`me.get`, `me.consent` ต้องส่ง `idToken`) · เจ้าหน้าที่ (`STAFF_ACTIONS` ยังว่าง) ถ้าส่ง token มาแต่ยังไม่ได้ตั้ง `LIFF_CHANNEL_ID` หรือ token ไม่ผ่าน จะถูกปฏิเสธ ไม่ปล่อยผ่าน

ความลับทั้งหมดอยู่ใน Script Properties: `FIRST_ADMIN_EMAIL`, `LIFF_CHANNEL_ID`, `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_CHANNEL_SECRET`, `LIFF_CHANNEL_ID`, `WORKER_SHARED_KEY` ส่วน `SHEET_ID` ระบบตั้งให้เอง ไฟล์ `.clasp.json` / `.clasprc.json` ห้ามขึ้น git
