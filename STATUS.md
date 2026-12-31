# TTMK Status (v2.5.4 • Reward Catalog CRUD, Stock & Dynamic Point Rules)
## 1. งานที่ทำเสร็จ
- ระบบจัดการของรางวัล (`Reward_Catalog`): เพิ่ม/แก้ไข/ซ่อน/ลบของรางวัล, อัปโหลดหรือถ่ายรูปสดบีบอัด <= 800px (Drive `PRIVATE`), ตั้งคะแนนแลก และจัดการสต็อกคงเหลือ
- ระบบตัดสต็อกอัตโนมัติ: บล็อกการแลกเมื่อ `stockRemaining <= 0` หรือจองเต็ม และหักแต้มพร้อมตัดสต็อก `-1` เฉพาะเมื่อ Admin กด `Approve` เท่านั้น (`Reject` ไม่หักแต้ม/สต็อก)
- ระบบตั้งค่ากติกาคะแนน (`Point_Rules`) & โบนัสพิเศษ: ปรับแต้มและความถี่ได้อิสระ (`DAILY`, `PER_TRIP` พร้อม `maxPerDay`, `WEEKLY_PLATE`, `QUARTERLY_PLATE`, `ONCE_PER_REF`, โบนัสต่อเนื่อง `7/30 วัน`) + เพิ่ม/ปรับแต้มรายบุคคลแบบ Append-Only Hash-Chain
- ซิงก์ครบทุกช่องทาง: ศูนย์ควบคุม (`8.4`), TTMK-Mobile (`Menu 8` & APK), และ Unified GAS (`google_apps_script.gs` = `Alcohol/Code.gs` 100%)
## 2. บั๊กที่ค้าง
- ไม่มีบั๊กค้าง (`LIVE ERROR = 0`, ชุดทดสอบอัตโนมัติผ่านครบ 17/17 ข้อ)
## 3. ไฟล์/ฟังก์ชันที่แก้
- `ttmk-telemetry-pr.js` (และ `TTMK-Mobile/js/ttmk-telemetry-pr.js`): `upsertRewardItem()`, `adjustRewardStock()`, `deleteRewardItem()`, `upsertPointRule()`, `awardManualAdjustment()`
- `enterprise_fleet_ops.js`: `renderDriverRewardsTab()`, `ensureRewardEditorModal()`, `saveAllPointRulesUI()`, `submitManualPointsUI()`
- `TTMK-Mobile/js/mobile-enterprise-addons.js`, `modules-wizard.js`, `driver-history-docs-ebook.js`: `renderRewardsModalBody()`, `syncMobileRewardsConfigFromGas()`
- `google_apps_script.gs` & `Alcohol/Code.gs`: ชีต `Reward_Catalog`, `Point_Rules`, `getRewardsConfigFromSheet()`, `REWARD_CATALOG_UPSERT/DELETE`, `POINT_RULES_SAVE`, `POINTS_MANUAL_ADJUST`
## 4. ขั้นตอนถัดไป
1. อัปเดตโค้ด `google_apps_script.gs` ขึ้น Apps Script Web App เมื่อต้องการเปิดใช้ชีต `Reward_Catalog` & `Point_Rules` บนคลาวด์จริง
