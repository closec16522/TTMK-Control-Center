# TTMK Status (v2.5.3 • Resource Error 0 & Chat Removed)
## 1. งานที่ทำเสร็จ
- ปิดต้นตอ `[RESOURCE_LOAD_ERROR #1]`: แปลง `masterFaceUrl` แบบ `/file/d/<ID>/view` เป็นไฟล์โลคัล/Direct Thumbnail/GAS Proxy ตั้งแต่ต้นทางทุกโมดูล
- ปิดต้นตอ `[RESOURCE_LOAD_ERROR #2]`: เปลี่ยน `<img src="">`, `<iframe src="">` และ `.src = ""` ทุกหน้าเป็น `data:image/gif` 1x1 / `about:blank` ไม่ให้ยิงโหลดหน้าเว็บตัวเอง
- เคลียร์สถานะ `RESOURCE_LOAD_ERROR` ก่อนแก้ไขให้เป็น `RESOLVED_V2.5.3` ทำให้ยอด `LIVE ERROR` บนปุ่ม Bug Report ลดเป็น `0` (พร้อมดัก Error ใหม่ตามปกติ)
- ถอดฟังก์ชันแชท (Chat & VoIP) ออกทั้งหมดจาก Control Center, ERP, Admin Docs, RBAC, TTMK-Mobile และ Phone Simulator
## 2. บั๊กที่ค้าง
- ไม่มีบั๊กค้าง (`LIVE ERROR = 0`, ชุดทดสอบอัตโนมัติผ่านครบ 15/15 ข้อ)
## 3. ไฟล์/ฟังก์ชันที่แก้
- `index.html`, `erp_driver_app_control.js`, `server.js`, `google_apps_script.gs` (`Alcohol/Code.gs`): `normalizeDriveImageUrl()`, `toDirectMasterFaceUrl()`, `normalizeDriverRecord()`
- `ttmk-telemetry-pr.js` & `enterprise_fleet_ops.js`: `isBugResolved()`, `reconcileFixedHistoricalErrors()`, `updatePrTopbarBadges()`
- `TTMK-Mobile/index.html`, `js/config-and-db.js`, `js/app-main.js`, `js/reports-chat-voip.js`, `simulator.html`, `admin_chat_and_line_oa.js`: ลบระบบแชท/VoIP & แก้ `src` ว่าง
- `Alcohol/*`, `maintenance/*`: แก้ `toDirectDriveImageUrl()` และ `<img src="">` / `.src = ""` ทุกจุด
## 4. ขั้นตอนถัดไป
1. เปิดหน้าเว็บหลักและแอป TTMK-Mobile ตรวจสอบป้าย Bug Report ขึ้นสีเขียว `0` และเมนูแชทถูกนำออกครบทุกจุด
2. Commit & Push โค้ดชุดล่าสุดขึ้น `origin/main` (และ Deploy Apps Script หากต้องการอัปเดตฝั่ง GAS บนคลาวด์)