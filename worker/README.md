# worker/ – Cloudflare Worker (LINE webhook)

จะสร้างในขั้น 2.4 ของ `PLAN.md`

GAS อ่าน header `X-Line-Signature` ไม่ได้ จึงให้ Worker ตรวจลายเซ็น (HMAC-SHA256 ด้วย channel secret) แล้วส่งต่อเหตุการณ์ไป GAS พร้อมกุญแจร่วม
ความลับตั้งด้วย `wrangler secret put LINE_CHANNEL_SECRET` และ `wrangler secret put WORKER_SHARED_KEY`
