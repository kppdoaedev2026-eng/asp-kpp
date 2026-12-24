# ตั้งค่าเบอร์โทร + PIN และภาพดาวเทียม (ขั้น 4.2)

ผู้ใช้จริงยังอยู่เวอร์ชันเดิมจนกว่าจะทำส่วน ก เสร็จและเปิดเวอร์ชันใหม่ ส่วน ข ทำทีหลังได้ ระหว่างนั้นแผนที่เป็นแผนที่ถนนตามเดิม

## ก. เบอร์ทดสอบ (ประมาณ 5 นาที)

1. เปิดโปรเจกต์ใน Apps Script → **การตั้งค่าโปรเจกต์** (รูปเฟือง) → **พร็อพเพอร์ตี้ของสคริปต์** → แก้ไข → **เพิ่มพร็อพเพอร์ตี้ของสคริปต์**
2. ชื่อ `PHONE_TESTERS` ค่าเป็นเบอร์ทดสอบ 2 เบอร์ คั่นด้วยจุลภาค ไม่ต้องมีขีด แล้วกดบันทึก
3. กลับไปที่ตัวแก้ไข เปิด `Setup.gs` เลือกฟังก์ชัน **setupSystem** → **เรียกใช้** (รันซ้ำได้ ไม่ลบข้อมูล)
4. คัดลอกบันทึกการดำเนินการส่งให้ผู้พัฒนา ต้องมีคำว่า "สร้างกุญแจเข้ารหัส PIN แล้ว" และ "2 เบอร์" (บันทึกไม่แสดงเบอร์หรือกุญแจ)

ห้ามแก้หรือลบ `PIN_KEY` ที่ระบบสร้างให้ ถ้าหาย PIN ของทุกคนจะใช้ไม่ได้

## ข. กุญแจภาพดาวเทียม ArcGIS

ชื่อปุ่มตามคู่มือของ Esri: https://developers.arcgis.com/documentation/security-and-authentication/api-key-authentication/tutorials/create-an-api-key/location-platform/

1. สมัครบัญชี ArcGIS Location Platform ที่ https://location.arcgis.com/sign-up/ (ถ้าหน้าสมัครขอบัตรเครดิต ให้หยุดและแจ้งผู้พัฒนาก่อน)
2. เข้าสู่ระบบที่ https://location.arcgis.com → **My portal** → **Content** → **My content** → **New item**
3. **Developer credentials** → **API key credentials** → **Next**
4. ช่อง "Where will you use these credentials?" เลือก **Public application** → **Next**
5. เลือก **No item access** → **Next**
6. หน้า Privileges เลือกเฉพาะสิทธิ์ของแผนที่ฐาน (**Basemaps**) ไม่เลือกอย่างอื่น → **Next**
7. **Expiration date** เลือกไกลสุดที่ให้เลือก (ไม่เกิน 1 ปี) · **Referrers** ใส่ `https://kppdoaedev2026-eng.github.io` ไม่ต้องมี `/asp-kpp/` ต่อท้าย → **Next**
8. **Title** ใส่ `ASP Kamphaeng Phet map` → **Next** จนถึงหน้า Generate API key → เลือก **Generate the API key and go to item details page** → **Next**
9. คัดลอกกุญแจทันที หน้านี้แสดงครั้งเดียว เปิดไฟล์ `web/js/config.js` วางระหว่างเครื่องหมายคำพูดของ `ARCGIS_KEY: ""` แล้วบันทึก

กุญแจนี้อยู่ในหน้าเว็บที่ทุกคนเปิดดูได้ จึงต้องจำกัดตามข้อ 6 และ 7 ทุกครั้ง และต้องสร้างใหม่ก่อนครบกำหนด ไม่เช่นนั้นแผนที่จะกลับเป็นแผนที่ถนน
