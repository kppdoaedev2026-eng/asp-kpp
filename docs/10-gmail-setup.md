# ตั้งค่าเข้าด้วย Gmail (ขั้น 4.3)

ใช้เวลาประมาณ 10 นาที ผู้ใช้จริงยังอยู่เวอร์ชันเดิมจนกว่าจะทำครบและเปิดเวอร์ชันใหม่
ชื่อปุ่มในหน้าของ Google อาจเปลี่ยนเล็กน้อย ถ้าไม่ตรงให้ถ่ายภาพหน้าจอมาถาม

## ก. สร้าง Client ID

ก่อนเริ่ม: Google Cloud บังคับให้บัญชีเปิด **การยืนยันแบบ 2 ขั้นตอน** (พบเมื่อ 25 ธ.ค. 2569) เปิดที่ https://myaccount.google.com/signinoptions/twosv แล้วรอสักครู่ ถ้ามีหลายคนใช้บัญชีนี้ ให้เก็บรหัสสำรองไว้ในที่ปลอดภัย ถ้าขึ้นว่า "เรายืนยันไม่ได้ว่าเป็นคุณ" ให้ล็อกอินบัญชีนี้ในแอป Gmail บนมือถือ รอครบ 7 วัน แล้วเปิดใหม่ (ที่มา: https://support.google.com/accounts/answer/7162782)

1. เปิด https://console.cloud.google.com/auth/clients ด้วยบัญชี Google ของ สนง. (บัญชีเดียวกับไฟล์ Google Sheets)
2. มุมบนซ้าย กดเลือกโปรเจกต์ → **New project** ชื่อ `ASP Kamphaeng Phet` → **Create** แล้วเลือกโปรเจกต์นี้
3. ถ้าขึ้นว่ายังไม่ได้ตั้งค่า กด **Get started** แล้วกรอก
   - App name: `ASP กำแพงเพชร` · User support email: อีเมลของ สนง.
   - Audience: **External**
   - Contact information: อีเมลของ สนง.
   - อ่านนโยบายข้อมูลผู้ใช้ของ Google แล้วติ๊กยอมรับเอง → **Create**
4. เมนู **Clients** → **Create client** → Application type: **Web application** → Name: `ASP web`
5. **Authorized JavaScript origins** → Add URI: `https://kppdoaedev2026-eng.github.io`
6. **Authorized redirect URIs** → Add URI: `https://kppdoaedev2026-eng.github.io/asp-kpp/` ต้องมี `/` ปิดท้าย ตรงทุกตัวอักษร
7. กด **Create** แล้วคัดลอก **Client ID** (ลงท้ายด้วย `.apps.googleusercontent.com`)

Client ID เป็นค่าสาธารณะ ส่งในแชตได้ แต่ **Client secret ไม่ต้องใช้ ห้ามส่งให้ใคร**

## ข. ตั้งค่าหลังบ้าน

1. Apps Script → **การตั้งค่าโปรเจกต์** → **พร็อพเพอร์ตี้ของสคริปต์** เพิ่ม 2 ค่า
   - `GOOGLE_CLIENT_ID` = Client ID จากข้อ ก
   - `GOOGLE_TESTERS` = อีเมลทดสอบ คั่นด้วยจุลภาค (ไม่ต้องส่งในแชต)
2. เปิด `Setup.gs` เลือก **setupSystem** → **เรียกใช้**
3. บันทึกผลต้องมีบรรทัด "เข้าด้วย Gmail: พร้อม · อีเมลทดสอบที่อ่านได้ … อีเมล" (ไม่แสดงอีเมล)

## ค. ส่งให้ผู้พัฒนา

ส่ง Client ID และบันทึกผลของข้อ ข
