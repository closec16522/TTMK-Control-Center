/**
 * =========================================================================
 * TTMK Mobile - Driver Edition | Google Apps Script Extension (Code.gs)
 * หจก. ทั่วไทยขนส่งมงคล
 *
 * หน้าที่:
 * 1. จัดเก็บข้อความและรูปภาพห้องแชท 1:1 (Mobile_Chat_Logs) โดยไม่กระทบชีตระบบเดิม
 * 2. บันทึกประวัติการโทรฟรีผ่านเน็ต VoIP (VoIP_Call_Logs)
 * 3. ตั้งเวลา Trigger อัตโนมัติทุกวันที่ 1 ของเดือน (monthlyChatBackupAndArchiveJob)
 *    เพื่อสำรองประวัติแชทและรูปภาพทั้งหมดลง Google Drive และล้างข้อมูลที่เกิน 180 วัน (6 เดือน)
 * =========================================================================
 */

const MOBILE_SPREADSHEET_ID = "1JM-i8_nrGR7-VDEY82QZ5l5JMJTIBOIsuqOSQSrcD3Y";
const MOBILE_CHAT_BACKUP_DRIVE_FOLDER_ID = "1lM3KyJTSNvQlHWzbCVLS8QLlfQTfgpi0";
const RETENTION_DAYS = 180; // เก็บย้อนหลังในระบบไม่เกิน 6 เดือน

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : "status";

  if (action === "listChat" && e.parameter.driverId) {
    return jsonOut({ status: "success", messages: getDriverChatMessages(e.parameter.driverId) });
  }

  if (action === "installMonthlyTrigger") {
    const msg = installMonthlyDay1BackupTrigger();
    return jsonOut({ status: "success", message: msg });
  }

  return jsonOut({
    status: "online",
    app: "TTMK Mobile - Driver Edition Backend",
    retentionDays: RETENTION_DAYS
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.tryLock(20000);

  try {
    const payload = JSON.parse(e.postData.contents || "{}");
    const action = payload.action || "";
    const ss = SpreadsheetApp.openById(MOBILE_SPREADSHEET_ID);

    if (action === "saveChatMessage") {
      const sheet = getOrCreateSheet(ss, "Mobile_Chat_Logs", [
        "Timestamp_Epoch", "DateTime_TH", "Msg_ID", "Driver_ID", "Driver_Name",
        "Vehicle_Plate", "Sender_Role", "Message_Text", "Drive_Photo_URL"
      ]);

      let photoDriveUrl = "";
      if (payload.photoUrl && payload.photoUrl.indexOf("base64,") > -1) {
        photoDriveUrl = saveChatPhotoToDrive(payload.photoUrl, payload.driverId, payload.msgId);
      }

      sheet.appendRow([
        payload.createdAt || Date.now(),
        payload.timeLabel || Utilities.formatDate(new Date(), "Asia/Bangkok", "dd/MM/yyyy HH:mm:ss"),
        payload.msgId || ("MSG-" + Date.now()),
        payload.driverId || "-",
        payload.senderName || "-",
        payload.vehiclePlate || "-",
        payload.sender || "driver",
        payload.text || "",
        photoDriveUrl
      ]);

      return jsonOut({ status: "success", photoDriveUrl: photoDriveUrl });
    }

    if (action === "monthlyBackupChatToDrive") {
      const url = exportChatBackupFileToDrive(payload.monthKey || "Manual", payload.driverId || "ALL", payload.messages || []);
      return jsonOut({ status: "success", backupUrl: url });
    }

    return jsonOut({ status: "error", message: "Unknown action: " + action });
  } catch (err) {
    return jsonOut({ status: "error", message: err.toString() });
  } finally {
    lock.releaseLock();
  }
}

/**
 * ติดตั้ง Time-Driven Trigger ให้ทำงานอัตโนมัติทุกวันที่ 1 ของเดือน เวลา 02:00 น.
 */
function installMonthlyDay1BackupTrigger() {
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(function(t) {
    if (t.getHandlerFunction() === "monthlyChatBackupAndArchiveJob") {
      ScriptApp.deleteTrigger(t);
    }
  });

  ScriptApp.newTrigger("monthlyChatBackupAndArchiveJob")
    .timeBased()
    .onMonthDay(1)
    .atHour(2)
    .create();

  return "ติดตั้ง Trigger สำรองข้อมูลแชทขึ้น Google Drive ทุกวันที่ 1 ของเดือนสำเร็จ";
}

/**
 * งานอัตโนมัติทุกวันที่ 1 ของเดือน:
 * 1. สำรองข้อมูลแชททั้งหมดเป็นไฟล์ JSON/CSV เก็บเข้า Google Drive
 * 2. ลบแถวประวัติแชทที่เก่าเกิน 6 เดือน (180 วัน) ออกจากชีตเพื่อให้ระบบรวดเร็วเสมอ
 */
function monthlyChatBackupAndArchiveJob() {
  const ss = SpreadsheetApp.openById(MOBILE_SPREADSHEET_ID);
  const sheet = ss.getSheetByName("Mobile_Chat_Logs");
  if (!sheet || sheet.getLastRow() <= 1) return;

  const allRows = sheet.getDataRange().getValues();
  const monthTag = Utilities.formatDate(new Date(), "Asia/Bangkok", "yyyy-MM");
  exportChatBackupFileToDrive(monthTag, "ALL_DRIVERS", allRows);

  const cutoffMs = Date.now() - (RETENTION_DAYS * 24 * 60 * 60 * 1000);
  for (let r = allRows.length - 1; r >= 1; r--) {
    const epoch = Number(allRows[r][0]) || 0;
    if (epoch > 0 && epoch < cutoffMs) {
      sheet.deleteRow(r + 1);
    }
  }
}

function exportChatBackupFileToDrive(monthKey, driverId, dataObj) {
  const root = DriveApp.getFolderById(MOBILE_CHAT_BACKUP_DRIVE_FOLDER_ID);
  let backupFolder;
  const iter = root.getFoldersByName("TTMK_Monthly_Chat_Backups");
  backupFolder = iter.hasNext() ? iter.next() : root.createFolder("TTMK_Monthly_Chat_Backups");

  const fileName = "TTMK_ChatBackup_" + monthKey + "_" + driverId + "_" + Date.now() + ".json";
  const blob = Utilities.newBlob(JSON.stringify(dataObj, null, 2), "application/json", fileName);
  const file = backupFolder.createFile(blob);
  return file.getUrl();
}

function saveChatPhotoToDrive(base64Str, driverId, msgId) {
  try {
    const root = DriveApp.getFolderById(MOBILE_CHAT_BACKUP_DRIVE_FOLDER_ID);
    const iter = root.getFoldersByName("TTMK_Chat_Photos");
    const folder = iter.hasNext() ? iter.next() : root.createFolder("TTMK_Chat_Photos");
    const raw = base64Str.split("base64,")[1];
    const blob = Utilities.newBlob(Utilities.base64Decode(raw), "image/jpeg", "CHAT_" + driverId + "_" + msgId + ".jpg");
    const f = folder.createFile(blob);
    // PDPA Policy: Restrict chat evidence photos to PRIVATE owner/admin access by default
    f.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    return f.getUrl();
  } catch (e) {
    return "";
  }
}

function getDriverChatMessages(driverId) {
  const ss = SpreadsheetApp.openById(MOBILE_SPREADSHEET_ID);
  const sheet = ss.getSheetByName("Mobile_Chat_Logs");
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const rows = sheet.getDataRange().getValues();
  const cutoff = Date.now() - (RETENTION_DAYS * 86400 * 1000);
  const res = [];
  for (let i = 1; i < rows.length; i++) {
    const epoch = Number(rows[i][0]) || 0;
    if (String(rows[i][3]).toUpperCase() === String(driverId).toUpperCase() && epoch >= cutoff) {
      res.push({
        createdAt: epoch,
        timeLabel: rows[i][1],
        msgId: rows[i][2],
        driverId: rows[i][3],
        senderName: rows[i][4],
        sender: rows[i][6],
        text: rows[i][7],
        photoUrl: rows[i][8]
      });
    }
  }
  return res;
}

function getOrCreateSheet(ss, name, headers) {
  let s = ss.getSheetByName(name);
  if (!s) {
    s = ss.insertSheet(name);
    s.appendRow(headers);
    s.setFrozenRows(1);
    s.getRange(1, 1, 1, headers.length).setBackground("#0f172a").setFontColor("#38bdf8").setFontWeight("bold");
  }
  return s;
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
