# TTMK Status (v2.5.6 • Manual Bonus Driver/Vehicle Picker & Zero Bug_Logs Error)
## 1. งานที่ทำเสร็จ
- **เลือกคนขับหรือรถจากระบบในหน้าโบนัสพิเศษ (`8.4`):** เพิ่มช่องค้นหาด่วน, Dropdown เลือกพนักงานขับรถ (`#manualPtsDriverSelect`) และ Dropdown เลือกรถ 6 ล้อจากระบบ (`#manualPtsVehicleSelect`) เชื่อมโยงผู้ขับประจำอัตโนมัติและบันทึกทะเบียนรถลง `Points_Ledger`
- **ปิดต้นตอ `Bug_Logs` 180 รายการ (`[RESOURCE_LOAD_ERROR]`):** แปลงลิงก์รูปจุดพักรถใน `Route_Plans` (`/file/d/1YyUvG2M.../view`) ผ่าน `normalizeDriveImageUrl()` ทุกจุด + เพิ่มตัวดักแก้ `<img src=".../view">` อัตโนมัติใน `ttmk-telemetry-pr.js` และเคลียร์รายการเก่าเป็น `RESOLVED` (`LIVE ERROR = 0`)
- **แก้ความสอดคล้องข้อมูลและ UI เพิ่มเติมจากการสแกนจริง:** แปลงทะเบียนพิมพ์ผิด `73÷1635` เป็น `73-1635`, ปรับ `DRV-001` และป้าย `v2.5.6` ใน `TTMK-Mobile` ให้ตรงศูนย์ควบคุม 100%, แก้ป๊อปอัป SweetAlert2 โปร่งแสง และแก้การ์ด PR Gate ข้อความล้นขอบ
## 2. บั๊กที่ค้าง
- ไม่มีบั๊กค้าง (`LIVE ERROR = 0`, ชุดทดสอบอัตโนมัติผ่านครบ 20/20 ข้อ)
## 3. ไฟล์/ฟังก์ชันที่แก้
- `enterprise_fleet_ops.js`: `onManualBonusDriverPick()`, `onManualBonusVehiclePick()`, `filterManualBonusTargets()`, `submitManualPointsUI()`
- `index.html`, `ttmk-telemetry-pr.js`, `erp_driver_app_control.js`: `renderRoutePlan()`, `openRoutePhotoModal()`, `initGlobalErrorHooks()`, `normalizeDriverRecord()`
- `TTMK-Mobile/index.html`, `css/app.css`, `js/config-and-db.js`, `TTMK-Mobile-Driver.apk`: `SEED_DRIVERS`, `.swal2-popup`, `APP_VERSION: 2.5.6`
## 4. ขั้นตอนถัดไป
1. Redeploy โค้ด `google_apps_script.gs` บน Apps Script Web App เมื่อต้องการเปิดใช้ชีต `Bug_Logs`, `Reward_Catalog` และ `Point_Rules` บน Cloud เต็มรูปแบบ
