# TTMK Status (v2.5.5 • Daily Alcohol & Truck Compliance Dashboard Cards)
## 1. งานที่ทำเสร็จ
- **Card ติดตามผู้ตรวจแอลกอฮอล์ & ตรวจสภาพรถรายวันบนหน้า Dashboard (`1. ภาพรวม Overview`):** แสดงยอดรวมทั้งหมด / ทำแล้ว / ยังไม่ทำ + เปอร์เซ็นต์ความคืบหน้าทั้งฝั่ง พขร. (แอลกอฮอล์) และฝั่งกองรถ 6 ล้อ (F-CAM-032_r3)
- **รายชื่อผู้ที่ยังไม่ทำ / ทำแล้วแบบ Real-time:** กรองดูเฉพาะคน/รถที่ยังไม่ตรวจ หรือตรวจแล้ว ค้นหาชื่อ/ทะเบียน กดเบอร์โทรติดตามได้ทันที และเลือกดูย้อนหลังรายวัน (`วันนี้` / `วันก่อนหน้า-ถัดไป` / `วันที่มีข้อมูลล่าสุด`)
- **รวมงานแก้ไขก่อนหน้าครบถ้วน:** แก้ Reward Catalog & สต็อกบนการ์ด, ซิงก์ คนขับ ↔ รถ 2 ทาง, กล้องสแกนเต็มจอสไตล์แอปธนาคาร (ไม่สลับซ้ายขวา & หน้าตรงกรอบ), ปุ่มยืนยันความดัน และเลขไมล์เริ่มต้น `0`
## 2. บั๊กที่ค้าง
- ไม่มีบั๊กค้าง (`LIVE ERROR = 0`, ชุดทดสอบอัตโนมัติผ่านครบ 19/19 ข้อ)
## 3. ไฟล์/ฟังก์ชันที่แก้
- `index.html`: เพิ่ม `<div id="entDailyComplianceMount">` ใน `#tab-overview` และผูกอัปเดตอัตโนมัติใน `renderAllTables()`
- `enterprise_fleet_ops.js`: `computeDailyComplianceSummary()`, `renderDailyComplianceDashboard()`, `setDailyComplianceDate()`, `setDailyAlcFilter()`, `setDailyTruckFilter()`
- `tests/ttmk_enterprise_spec.test.js`: เพิ่ม `Test 7.4` ตรวจความถูกต้องของ Card ติดตามรายวัน
## 4. ขั้นตอนถัดไป
1. Redeploy โค้ด `google_apps_script.gs` บน Apps Script Web App เมื่อต้องการเปิดใช้ชีต `Bug_Logs`, `Reward_Catalog` และ `Point_Rules` บน Cloud เต็มรูปแบบ
