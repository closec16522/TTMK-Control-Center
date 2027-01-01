# TTMK Status (v2.5.7 • Auto-Clear Fixed Bug Alerts & Active vs Resolved View)
## 1. งานที่ทำเสร็จ
- **เคลียร์ Alert รายการที่แก้ไปแล้วอัตโนมัติ (`#topBugAlertBtn`, `#ttmkLiveErrorToastBar`):** เมื่อแก้ Bug แล้ว ระบบล้างป้ายแจ้งเตือนสีแดง/Toast ทันที เปลี่ยนปุ่มด้านบนเป็นสถานะสีเขียว `0` และตัดออกจากคิวค้างส่ง
- **แยกแท็บชัดเจน "เหลืออะไร" vs "แก้อะไรไปแล้ว" (`9.1 PR Gate & Bug Logs`):** แท็บเริ่มต้นแสดงเฉพาะ **`🔴 เหลือที่ต้องแก้`** (พร้อมปุ่ม `✓ แก้แล้ว / เคลียร์ Alert` รายข้อ และปุ่ม `เคลียร์ Alert ทั้งหมด`) ส่วนแท็บ **`🛠️ แก้อะไรไปแล้ว`** ยุบรวมรายการซ้ำเป็นรายหัวข้อ แสดงเวอร์ชันที่แก้ จำนวนครั้งที่เคลียร์ และคำอธิบายสิ่งที่แก้ไขไป
- **ล้างเฉพาะประวัติที่แก้แล้วได้ปลอดภัย:** ปุ่ม `🧹 ล้างที่แก้แล้ว` ลบเฉพาะรายการที่แก้ไขเสร็จแล้วโดยไม่กระทบรายการที่ยังค้างรอแก้ พร้อมเพิ่ม `action: "BUG_RESOLVE"` ใน Google Apps Script (`google_apps_script.gs` = `Alcohol/Code.gs` 100%)
## 2. บั๊กที่ค้าง
- ไม่มีบั๊กค้าง (`LIVE ERROR = 0`, ชุดทดสอบอัตโนมัติผ่านครบ 21/21 ข้อ)
## 3. ไฟล์/ฟังก์ชันที่แก้
- `ttmk-telemetry-pr.js` (& `TTMK-Mobile/js/ttmk-telemetry-pr.js`): `resolveBugById()`, `resolveAllActiveBugs()`, `clearResolvedHistoryOnly()`, `getBugResolutionSummary()`
- `enterprise_fleet_ops.js`: `setBugViewTab()`, `resolveSingleBugUI()`, `resolveAllActiveBugsUI()`, `purgeResolvedBugsUI()`
- `google_apps_script.gs` & `Alcohol/Code.gs`: เพิ่ม `BUG_RESOLVE` อัปเดตคอลัมน์ `Resolution_Status` ในชีต `Bug_Logs`
## 4. ขั้นตอนถัดไป
1. Redeploy โค้ด `google_apps_script.gs` บน Apps Script Web App เมื่อต้องการซิงก์สถานะ `BUG_RESOLVE`, `Reward_Catalog` และ `Point_Rules` บน Cloud เต็มรูปแบบ
