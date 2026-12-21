# web/ – หน้าเว็บ (GitHub Pages)

จะสร้างในขั้น 0.2 ของ `PLAN.md` โครงที่วางไว้:

- `index.html` – หน้าเดียว สลับหน้าจอด้วย hash (#home, #asp, #plots …)
- `css/tokens.css` – คัดลอกจาก `design/tokens.css` (อย่าแก้ที่นี่ แก้ที่ `design/tokens.json`)
- `css/components.css` – เริ่มจาก `design/components.css`
- `js/config.js` – LIFF ID และ URL ของ GAS Web App (ค่าสาธารณะเท่านั้น ห้ามใส่ secret)
- `js/api.js`, `js/pages/*.js`
- `manifest.webmanifest`, `sw.js`, `assets/icons/`
