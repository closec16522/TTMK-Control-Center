# TTMK Status (v2.5.8 • Multi-User Admin & Tracking Staff Login in 9.2 User_Roles)
## 1. งานที่ทำเสร็จ
- **เพิ่มฟังก์ชันจัดการข้อมูล User Login ใน `9.2 บัญชีผู้ใช้งานและบทบาท` (`User_Roles`):** สร้าง/แก้ไข/ระงับสิทธิ์/ลบบัญชีสำหรับ Admin และทีมช่วยติดตามงาน (`ADMIN`, `SUPERVISOR`, `DRIVER`) กำหนด Username, เบอร์โทร 10 หลัก, ตำแหน่ง และรหัสผ่าน (สุ่มรหัสปลอดภัยได้) โดยแปลงเก็บเป็นแฮช `SHA-256` เท่านั้น (ไม่เก็บ Plaintext) พร้อมปุ่มคัดลอกบัตรข้อมูล Login ส่งต่อให้ทีมงาน
- **เพิ่มปุ่มและหน้าต่าง `🔐 Login ผู้ดูแล` บนแถบด้านบน & หน้า 9.2:** ล็อกอินได้ด้วย Username, รหัสผู้ใช้ (`ADM-002` ฯลฯ), เบอร์โทร หรืออีเมล รองรับทั้ง GAS Signed HMAC Token (12 ชม.) และ Local SHA-256 Vault เมื่อเข้าสู่ระบบสำเร็จจะพาไปหน้า Dashboard เพื่อติดตามผลตรวจแอลกอฮอล์และตรวจรถประจำวันทันที
- **อัปเกรด Unified GAS Backend (`google_apps_script.gs` = `Alcohol/Code.gs` 100%):** รองรับ `AUTH_LOGIN_SESSION` หลายบัญชีทุกบทบาท, Upsert แถวเดิมใน `RBAC_UPSERT_USER_ROLE`, `RBAC_DELETE_USER_ROLE` และ `doGet(?action=listUserRoles)` แบบไม่เปิดเผยค่าแฮชรหัสผ่าน
## 2. บั๊กที่ค้าง
- ไม่มีบั๊กค้าง (`LIVE ERROR = 0`, ชุดทดสอบอัตโนมัติผ่านครบ 22/22 ข้อ)
## 3. ไฟล์/ฟังก์ชันที่แก้
- `ttmk-rbac-updater.js` (& `TTMK-Mobile/js/ttmk-rbac-updater.js`): `sha256Hex()`, `upsertUserRole()`, `authenticateLocalUser()`, `deleteUserRole()`, `setUserRoleStatus()`, `syncRemoteUserRoles()`
- `enterprise_fleet_ops.js` & `index.html`: `openUserAccountEditorModal()`, `openStaffUserLoginModal()`, `copyUserLoginCard()`, `#topStaffLoginBtnLabel`
- `google_apps_script.gs` & `Alcohol/Code.gs`: `authenticateAndIssueToken()`, `listSanitizedUserRolesFromVault()`, `RBAC_UPSERT_USER_ROLE`, `RBAC_DELETE_USER_ROLE`
## 4. ขั้นตอนถัดไป
1. Redeploy โค้ด `google_apps_script.gs` บน Apps Script Web App เมื่อต้องการซิงก์บัญชี `User_Roles` ข้ามเครื่องผ่าน Cloud แบบเต็มรูปแบบ
