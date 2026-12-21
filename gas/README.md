# gas/ – Google Apps Script

จะสร้างในขั้น 0.3 ของ `PLAN.md` ด้วยสกิล `gas-agriculture`

- `setupSystem()` สร้าง 12 แผ่นงาน: Providers, Services, Categories, Farmers, Plots, PlotSeasons, Jobs, ContactLogs, Reviews, Issues, Staff, AuditLog (คอลัมน์ตาม `docs/01-concept.md`)
- `doGet` / `doPost` = API คืน JSON, รับ POST แบบ `text/plain`
- ตรวจ LINE ID token ทุกคำขอ
- ความลับทั้งหมดอยู่ใน Script Properties: `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_CHANNEL_SECRET`, `LIFF_CHANNEL_ID`, `WORKER_SHARED_KEY`
- ส่งขึ้นด้วย `clasp push` (ไฟล์ `.clasprc.json` อยู่ใน .gitignore)
