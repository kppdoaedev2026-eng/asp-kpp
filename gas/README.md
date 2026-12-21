# gas/ – Google Apps Script (หลังบ้าน)

ติดตั้งตามคู่มือ `docs/04-gas-setup.md`

| ไฟล์ | หน้าที่ |
| --- | --- |
| `Schema.gs` | นิยาม 12 แผ่นงาน + หมวดบริการตั้งต้น 8 หมวด + 11 อำเภอ |
| `Setup.gs` | `setupSystem()` สร้างไฟล์ Sheets และแผ่นงาน รันซ้ำได้ไม่ลบข้อมูล เพิ่มคอลัมน์ใหม่ต่อท้ายให้ |
| `Audit.gs` | ชั้นเขียนข้อมูล `dbInsert_` / `dbUpdate_` / `dbAll_` ล็อกกันชน + เขียน AuditLog |
| `Api.gs` | `doGet` / `doPost` คืน JSON (POST แบบ `text/plain`), ตัวเช็กสิทธิ์เจ้าหน้าที่ 2 ระดับ |
| `selfTest.gs` | `selfTest()` ตรวจระบบหลัง setup |
| `test/gas.test.js` | ทดสอบในเครื่อง: `node gas/test/gas.test.js` |

ขั้น 0.3 เปิดเฉพาะ action สาธารณะแบบอ่านอย่างเดียว (`ping`, `categories.list`) การตรวจ LINE ID token ทุกคำขอ (`authenticate_`) เปิดในขั้น 1.1 และถ้าส่ง token มาก่อนหน้านั้นจะถูกปฏิเสธ ไม่ปล่อยผ่าน

ความลับทั้งหมดอยู่ใน Script Properties: `FIRST_ADMIN_EMAIL`, `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_CHANNEL_SECRET`, `LIFF_CHANNEL_ID`, `WORKER_SHARED_KEY` ส่วน `SHEET_ID` ระบบตั้งให้เอง ไฟล์ `.clasp.json` / `.clasprc.json` ห้ามขึ้น git
