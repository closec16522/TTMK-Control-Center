# TTMK Status (v2.5.4 • Rewards Edit, ERP 2-Way Sync, Bank e-KYC Camera & BP Confirm)
## 1. งานที่ทำเสร็จ
- **Reward Catalog & สต็อกของรางวัล:** แก้ไขสต็อกด่วนบนการ์ด (`-1` / กรอกเลขตรง / `+1` / `+5`), แก้แต้ม, เปลี่ยนรูป, เพิ่ม/ลบได้ทันที พร้อมแก้การส่ง `sess.token` และกันคิว `Bug_Logs` หาย
- **เชื่อมโยง คนขับ ↔ รถ แบบ 2 ทางครบวงจร:** ซิงก์ข้อมูลแก้คนขับ/รถใน ERP ไปยังเมนู 2.4, 2.5, 8.4 และแอปมือถือทันที (รวมกรณีคนขับแก้ทะเบียนรถตัวเองในแอป ซิงก์กลับเข้าทะเบียนกองรถอัตโนมัติ)
- **กล้องสแกนเต็มจอสไตล์แอปธนาคาร & ไม่สลับซ้าย-ขวา:** กล้องหน้า (`user`) พรีวิวกระจกเงาไม่หลอกตา กล้องหลัง (`environment`) ล็อกห้ามกลับด้าน 100%, Center-Crop `3:4` ให้ใบหน้าตรงกรอบเป๊ะไม่ขยับ พร้อมเส้นกรอบโครงศีรษะ+ไหล่ 4 มุม
- **เพิ่มปุ่มยืนยันวัดความดัน & เลขไมล์เริ่มต้น `0`:** เพิ่มปุ่ม `ยืนยันค่าความดันโลหิต & ชีพจร` ก่อนบันทึกผล (ทั้งแอปมือถือและเว็บ) และตั้งค่าเลขไมล์เริ่มต้นเป็น `0` ทุกโมดูลเพื่อให้กรอกเลขจริงเอง
## 2. บั๊กที่ค้าง
- ไม่มีบั๊กค้าง (`LIVE ERROR = 0`, ชุดทดสอบอัตโนมัติผ่านครบ 18/18 ข้อ, แก้ `.bottom-nav-bar` เป็น 3 คอลัมน์พอดีจอ)
## 3. ไฟล์/ฟังก์ชันที่แก้
- `enterprise_fleet_ops.js`, `ttmk-telemetry-pr.js`: `setRewardStockDirect()`, `quickDeltaRewardStock()`, `getDriversDirectory()`, `flushErrors()`
- `erp_driver_app_control.js`, `TTMK-Mobile/js/app-main.js`: `refreshEnterpriseViewsFromErp()`, `getMergedFleetPlatesForMobile()`, `saveDriverSelfEditedProfile()`
- `TTMK-Mobile/index.html`, `css/app.css`, `js/config-and-db.js`, `js/modules-wizard.js`, `Alcohol/*`, `CheckTruck/index.html`, `maintenance/*`: `compressVideoFrameToJpeg()`, `confirmBpValues()`, `confirmBPReading()`, Odometer `0`
## 4. ขั้นตอนถัดไป
1. Redeploy โค้ด `google_apps_script.gs` บน Apps Script Web App เพื่อให้ Cloud รองรับ `Bug_Logs`, `Reward_Catalog` และ `Point_Rules` เต็มรูปแบบ
