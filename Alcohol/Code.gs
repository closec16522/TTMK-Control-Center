/**
 * =========================================================================
 * Google Apps Script - ระบบตรวจวัดแอลกอฮอล์และสุขภาพ พนักงานขับรถขนส่ง
 * หจก. ทั่วไทยขนส่งมงคล (Mr.Taweesak.kom - 062-3285963)
 * 
 * Google Sheet ID: 1JM-i8_nrGR7-VDEY82QZ5l5JMJTIBOIsuqOSQSrcD3Y
 * Google Drive Folder ID: 1tfKH6EOBFdG0c4Wm2MPO-R61NP5mAc0c
 * =========================================================================
 */

var SPREADSHEET_ID = ""; // ปลอดภัย: ไม่ใส่ ID บน GitHub (ระบบดึงอัตโนมัติจาก getActiveSpreadsheet)
var DRIVE_FOLDER_ID = ""; // ปลอดภัย: ดึงจากแผ่น System_Config ใน Google Sheet

/**
 * ดึง Google Spreadsheet ปัจจุบันโดยอัตโนมัติ
 */
function getAppSpreadsheet() {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (ss) return ss;
  } catch (e) {}
  var id = getSystemConfig("SPREADSHEET_ID", "1JM-i8_nrGR7-VDEY82QZ5l5JMJTIBOIsuqOSQSrcD3Y");
  return SpreadsheetApp.openById(id);
}

/**
 * ดึง Google Drive Folder สำหรับบันทึกรูปภาพ
 */
function getAppDriveFolder() {
  var id = getSystemConfig("DRIVE_FOLDER_ID", "1tfKH6EOBFdG0c4Wm2MPO-R61NP5mAc0c");
  return DriveApp.getFolderById(id);
}

var SHEET_LOGS = "Alcohol_Logs";
var SHEET_DRIVERS = "Registered_Drivers";
var SHEET_CONFIG = "System_Config"; // แผ่นเก็บคีย์ลับและค่าคอนฟิกทั้งหมด (Gemini Key, LINE, Telegram) ไม่เปิดเผยบน GitHub

// ค่า Default เบื้องต้น (จะถูก Override อัตโนมัติด้วยค่าจากแผ่น System_Config ใน Google Sheet)
var NOTIFICATION_CONFIG = {
  TELEGRAM_BOT_TOKEN: "",
  TELEGRAM_CHAT_ID: "",
  LINE_CHANNEL_ACCESS_TOKEN: "",
  LINE_TARGET_ID: "",
  LINE_NOTIFY_TOKEN: "",
  ALERT_ON_FAIL_ONLY: false
};

/**
 * ฟังก์ชันเริ่มต้นสร้างตารางและหัวคอลัมน์อัตโนมัติ (รองรับการอัปเกรดตารางเดิม)
 */
function initialSetup() {
  var ss = getAppSpreadsheet();
  
  // 1. ชีต Alcohol_Logs
  var logSheet = ss.getSheetByName(SHEET_LOGS);
  if (!logSheet) {
    logSheet = ss.insertSheet(SHEET_LOGS);
  }
  
  var logHeaders = [
    "Timestamp",
    "Date",
    "Time",
    "Driver_ID",
    "Driver_Name",
    "Email",
    "Phone",
    "Vehicle_Plate",
    "Alcohol_Value",
    "Status",
    "BP_SYS",
    "BP_DIA",
    "BP_Pulse",
    "BP_Status",
    "Overall_Status",
    "Face_Match_Percent",
    "Report_Card_URL",
    "Face_Photo_URL",
    "Meter_Photo_URL",
    "BP_Photo_URL",
    "GPS_Coordinates",
    "Google_Maps_Link",
    "Verification_Method",
    "Remarks"
  ];
  
  ensureColumnsMatch(logSheet, logHeaders, "#1E3A8A");

  // 2. ชีต Registered_Drivers (ทะเบียนพนักงาน พร้อมรูปต้นแบบ 1:1)
  var driverSheet = ss.getSheetByName(SHEET_DRIVERS);
  if (!driverSheet) {
    driverSheet = ss.insertSheet(SHEET_DRIVERS);
  }
  
  var driverHeaders = [
    "Driver_ID",
    "Driver_Name",
    "Email",
    "Phone",
    "Vehicle_Plate",
    "Department",
    "Status",
    "Master_Face_URL",
    "Face_Descriptor_JSON",
    "Registered_Date",
    "App_PIN",
    "App_Permissions_JSON"
  ];
  
  ensureColumnsMatch(driverSheet, driverHeaders, "#065F46");

  // 3. ชีต System_Config (เก็บ Key ลับ ทั้งหมด เช่น Gemini, Line, Telegram ไม่ให้อยู่บน GitHub)
  var configSheet = ss.getSheetByName(SHEET_CONFIG);
  if (!configSheet) {
    configSheet = ss.insertSheet(SHEET_CONFIG);
  }
  var configHeaders = ["Config_Key", "Config_Value", "Description", "Last_Updated"];
  ensureColumnsMatch(configSheet, configHeaders, "#4C1D95");
  initDefaultSystemConfigs(configSheet);
  
  return "Setup & Column Migration Completed Successfully";
}

/**
 * แปลงเบอร์โทรศัพท์ทุกรูปแบบให้เป็นรหัสข้อความ 10 หลักมาตรฐาน (เช่น 0614632533)
 * รองรับ: 614632533 (9 หลักที่ถูกตัด 0), 091-2755269, +66819903659, 0066819903659
 */
function formatStandardThaiPhoneText(rawPhone) {
  if (rawPhone === null || rawPhone === undefined) return "";
  var s = String(rawPhone).trim();
  if (!s || s === "-") return s;
  var digits = s.replace(/\D/g, "");
  if (!digits) return s;
  if (digits.indexOf("0066") === 0 && digits.length >= 12) {
    digits = "0" + digits.substring(4);
  } else if (digits.indexOf("66") === 0 && (digits.length === 11 || digits.length === 10)) {
    digits = "0" + digits.substring(2);
  } else if (digits.length === 9 && /^[689]/.test(digits)) {
    digits = "0" + digits;
  } else if (digits.length === 8 && /^[23457]/.test(digits)) {
    digits = "0" + digits;
  }
  return digits;
}

/**
 * จัดระเบียบเบอร์โทรศัพท์ทั้งในชีต Registered_Drivers และ Alcohol_Logs
 * - ตั้งค่าคอลัมน์ Phone และ App_PIN เป็น Plain Text (@) ป้องกัน Google Sheet ตัดเลข 0 นำหน้า
 * - เติม 0 นำหน้าเบอร์ 9 หลัก และตัดขีด (-) ออกให้เป็น 10 หลักเหมือนกันทั้งหมด
 * - กู้คืนเบอร์โทรที่ว่างใน Registered_Drivers จากประวัติ Alcohol_Logs อัตโนมัติ
 */
function normalizeAllPhonesInSheets() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var updatedDrivers = 0;
  var backfilledDrivers = 0;
  var updatedLogs = 0;
  var phoneLookupById = {};
  var phoneLookupByName = {};

  // 1. จัดรูปแบบชีต Alcohol_Logs และเก็บประวัติเบอร์โทรของ พขร. แต่ละคน
  var logSheet = ss.getSheetByName(SHEET_LOGS);
  if (logSheet && logSheet.getLastRow() > 1) {
    var logColMap = getColumnIndexMap(logSheet);
    var lPhoneCol = logColMap["Phone"] || 7;
    var lIdCol = logColMap["Driver_ID"] || 4;
    var lNameCol = logColMap["Driver_Name"] || 5;
    var numLogRows = logSheet.getLastRow() - 1;

    logSheet.getRange(2, lPhoneCol, numLogRows, 1).setNumberFormat("@");
    var logData = logSheet.getRange(2, 1, numLogRows, logSheet.getLastColumn()).getValues();
    var phoneColValues = [];

    for (var i = 0; i < logData.length; i++) {
      var origPhone = logData[i][lPhoneCol - 1];
      var cleanPhone = formatStandardThaiPhoneText(origPhone);
      var origStr = (origPhone === null || origPhone === undefined) ? "" : String(origPhone).trim();
      if (cleanPhone && cleanPhone !== "-" && cleanPhone !== origStr) {
        updatedLogs++;
      }
      phoneColValues.push([cleanPhone || origStr]);

      if (cleanPhone && cleanPhone.length >= 9 && cleanPhone !== "-") {
        var dId = String(logData[i][lIdCol - 1] || "").trim().toUpperCase();
        var dName = String(logData[i][lNameCol - 1] || "").trim();
        if (dId && dId !== "-") phoneLookupById[dId] = cleanPhone;
        if (dName && dName !== "-") phoneLookupByName[dName] = cleanPhone;
      }
    }
    logSheet.getRange(2, lPhoneCol, numLogRows, 1).setValues(phoneColValues);
  }

  // 2. จัดรูปแบบชีต Registered_Drivers และเติมเบอร์ที่ว่างจาก Alcohol_Logs
  var driverSheet = ss.getSheetByName(SHEET_DRIVERS);
  if (driverSheet && driverSheet.getLastRow() > 1) {
    var dColMap = getColumnIndexMap(driverSheet);
    var dPhoneCol = dColMap["Phone"] || 4;
    var dPinCol = dColMap["App_PIN"] || 11;
    var dIdCol = dColMap["Driver_ID"] || 1;
    var dNameCol = dColMap["Driver_Name"] || 2;
    var numDriverRows = driverSheet.getLastRow() - 1;

    driverSheet.getRange(2, dPhoneCol, numDriverRows, 1).setNumberFormat("@");
    if (dPinCol <= driverSheet.getLastColumn()) {
      driverSheet.getRange(2, dPinCol, numDriverRows, 1).setNumberFormat("@");
    }

    var dData = driverSheet.getRange(2, 1, numDriverRows, driverSheet.getLastColumn()).getValues();
    var dPhoneOut = [];

    for (var j = 0; j < dData.length; j++) {
      var rawP = dData[j][dPhoneCol - 1];
      var rawPStr = (rawP === null || rawP === undefined) ? "" : String(rawP).trim();
      var normP = formatStandardThaiPhoneText(rawP);

      if (!normP || normP === "-") {
        var rowDId = String(dData[j][dIdCol - 1] || "").trim().toUpperCase();
        var rowDName = String(dData[j][dNameCol - 1] || "").trim();
        var recovered = phoneLookupById[rowDId] || phoneLookupByName[rowDName] || "";
        if (recovered) {
          normP = recovered;
          backfilledDrivers++;
        }
      }

      if (normP && normP !== rawPStr) {
        updatedDrivers++;
      }
      dPhoneOut.push([normP || rawPStr]);
    }
    driverSheet.getRange(2, dPhoneCol, numDriverRows, 1).setValues(dPhoneOut);
  }

  return "จัดรูปแบบเบอร์โทรเป็นข้อความ 10 หลักสำเร็จ (Registered_Drivers อัปเดต " + updatedDrivers + " แถว / กู้คืนเบอร์ว่าง " + backfilledDrivers + " แถว, Alcohol_Logs อัปเดต " + updatedLogs + " แถว)";
}

/**
 * สร้างค่าเริ่มต้นในตาราง System_Config หากยังไม่มี
 */
function initDefaultSystemConfigs(configSheet) {
  var data = configSheet.getDataRange().getValues();
  var existingKeys = {};
  for (var i = 1; i < data.length; i++) {
    var k = (data[i][0] || "").toString().trim();
    if (k) existingKeys[k] = true;
  }
  
  var defaults = [
    ["GEMINI_API_KEY", "", "Google Gemini Vision API Key (ระบุคีย์ลับของคุณในช่องนี้ เพื่อเปิดใช้งาน AI)"],
    ["GEMINI_MODEL", "gemini-2.5-flash", "โมเดล Gemini สำหรับประมวลผลรูปภาพ"],
    ["ADMIN_PASSCODE", "", "ตั้งรหัสผ่านแอดมินในชีต System_Config หรือ ScriptProperties เท่านั้น"],
    ["TELEGRAM_BOT_TOKEN", "", "Telegram Bot Token สำหรับส่งการ์ดรายงาน"],
    ["TELEGRAM_CHAT_ID", "", "Telegram Chat ID ของกลุ่ม"],
    ["LINE_CHANNEL_ACCESS_TOKEN", "", "LINE Messaging API Channel Access Token"],
    ["LINE_TARGET_ID", "", "LINE User ID หรือ Group ID สำหรับรับรายงาน"],
    ["LINE_NOTIFY_TOKEN", "", "LINE Notify Token (เดิม)"],
    ["ALERT_ON_FAIL_ONLY", "false", "แจ้งเตือนเฉพาะเคสไม่ผ่านเท่านั้น (true/false)"]
  ];
  
  var nowStr = Utilities.formatDate(new Date(), "Asia/Bangkok", "yyyy-MM-dd HH:mm:ss");
  defaults.forEach(function(row) {
    if (!existingKeys[row[0]]) {
      configSheet.appendRow([row[0], row[1], row[2], nowStr]);
    }
  });
}

/**
 * ดึงค่า Config จากชีต System_Config (พร้อมระบบ Cache 5 นาทีเพื่อความรวดเร็ว)
 */
function getSystemConfig(key, defaultValue) {
  try {
    var cache = CacheService.getScriptCache();
    var cached = cache.get("CFG_" + key);
    if (cached !== null && cached !== "") return cached;
    
    var ss = null;
    try {
      ss = SpreadsheetApp.getActiveSpreadsheet();
    } catch (e) {}
    var fallbackSsId = SPREADSHEET_ID || PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID") || "";
    if (!ss && fallbackSsId) {
      ss = SpreadsheetApp.openById(fallbackSsId);
    }
    if (!ss) return defaultValue || "";
    var sheet = ss.getSheetByName(SHEET_CONFIG);
    if (!sheet) {
      initialSetup();
      sheet = ss.getSheetByName(SHEET_CONFIG);
    }
    var data = sheet.getDataRange().getValues();
    for (var i = 1; i < data.length; i++) {
      if ((data[i][0] || "").toString().trim() === key) {
        var val = (data[i][1] !== undefined && data[i][1] !== null) ? data[i][1].toString().trim() : "";
        var cacheTtl = (key === "ADMIN_PASSCODE") ? 5 : 300;
        if (val !== "") {
          cache.put("CFG_" + key, val, cacheTtl); // รหัสผ่านแคช 5 วินาทีเพื่อให้แก้ในชีตแล้วมีผลทันที คีย์อื่นแคช 5 นาที
        }
        return val || (defaultValue || "");
      }
    }
  } catch (e) {
    Logger.log("getSystemConfig error: " + e.message);
  }
  return defaultValue || "";
}

/**
 * Google Gemini 2.5 Flash Vision AI Proxy (Secure Gateway)
 * ทำงานฝั่ง Google Apps Script โดยใช้ API Key ที่ซ่อนอยู่ใน Google Sheet อย่างปลอดภัย 100%
 */
function callGeminiFromGas(params) {
  var apiKey = getSystemConfig("GEMINI_API_KEY", "");
  if (!apiKey || apiKey.length < 10) {
    throw new Error("ไม่พบ GEMINI_API_KEY ในชีต System_Config กรุณาระบุ API Key");
  }

  var preferredModel = getSystemConfig("GEMINI_MODEL", "gemini-2.0-flash");
  var candidateModels = [
    preferredModel,
    "gemini-2.0-flash",
    "gemini-2.5-flash",
    "gemini-1.5-flash-latest",
    "gemini-1.5-flash"
  ];

  var modelsToTry = [];
  candidateModels.forEach(function(m) {
    if (m && modelsToTry.indexOf(m) === -1) modelsToTry.push(m);
  });
  
  var parts = [];
  if (params.prompt) {
    parts.push({ text: params.prompt });
  }
  
  if (params.imageBase64) {
    var clean1 = params.imageBase64.indexOf(",") > -1 ? params.imageBase64.split(",")[1] : params.imageBase64;
    parts.push({
      inline_data: {
        mime_type: "image/jpeg",
        data: clean1
      }
    });
  }
  
  if (params.image2Base64) {
    var clean2 = params.image2Base64.indexOf(",") > -1 ? params.image2Base64.split(",")[1] : params.image2Base64;
    parts.push({
      inline_data: {
        mime_type: "image/jpeg",
        data: clean2
      }
    });
  }
  
  var payload = {
    contents: [{ parts: parts }],
    generationConfig: {
      response_mime_type: "application/json",
      temperature: 0.1
    }
  };
  
  if (params.systemInstruction) {
    payload.systemInstruction = {
      parts: [{ text: params.systemInstruction }]
    };
  }
  
  var options = {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  var lastError = "";
  for (var i = 0; i < modelsToTry.length; i++) {
    var modelName = modelsToTry[i];
    var endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" + modelName + ":generateContent?key=" + apiKey;
    try {
      var response = UrlFetchApp.fetch(endpoint, options);
      var code = response.getResponseCode();
      var text = response.getContentText();
      
      if (code === 200) {
        var json = JSON.parse(text);
        var candidateText = json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts && json.candidates[0].content.parts[0].text;
        if (candidateText) {
          return JSON.parse(candidateText);
        }
      } else {
        lastError = "Model " + modelName + " Error (" + code + "): " + text.slice(0, 180);
        Logger.log(lastError);
      }
    } catch (e) {
      lastError = e.message;
      Logger.log("Model " + modelName + " exception: " + e.message);
    }
  }

  throw new Error("Gemini AI Error: " + lastError);
}

/**
 * ฟังก์ชันตรวจสอบและเพิ่มคอลัมน์ที่ขาดหายไปในชีตเดิม โดยไม่ลบข้อมูลเดิม
 */
function ensureColumnsMatch(sheet, requiredHeaders, headerBgColor) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(requiredHeaders);
    var range = sheet.getRange(1, 1, 1, requiredHeaders.length);
    range.setBackground(headerBgColor)
         .setFontColor("#FFFFFF")
         .setFontWeight("bold")
         .setHorizontalAlignment("center");
    sheet.setFrozenRows(1);
    for (var i = 1; i <= requiredHeaders.length; i++) {
      sheet.setColumnWidth(i, 150);
    }
    return;
  }

  // กรณีมีหัวตารางอยู่แล้ว ให้ตรวจสอบคอลัมน์ที่ยังไม่มีแล้วเพิ่มต่อท้าย
  var lastCol = Math.max(1, sheet.getLastColumn());
  var currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var currentHeaderMap = {};
  for (var c = 0; c < currentHeaders.length; c++) {
    currentHeaderMap[currentHeaders[c].toString().trim()] = c + 1;
  }

  for (var r = 0; r < requiredHeaders.length; r++) {
    var reqName = requiredHeaders[r];
    if (!currentHeaderMap[reqName]) {
      var newColIdx = sheet.getLastColumn() + 1;
      sheet.insertColumnAfter(sheet.getLastColumn());
      var cell = sheet.getRange(1, newColIdx);
      cell.setValue(reqName)
          .setBackground(headerBgColor)
          .setFontColor("#FFFFFF")
          .setFontWeight("bold")
          .setHorizontalAlignment("center");
      sheet.setColumnWidth(newColIdx, 160);
      currentHeaderMap[reqName] = newColIdx;
    }
  }
}

/**
 * คืนค่า Map ตำแหน่งคอลัมน์ตามชื่อ Header (รองรับทั้งชื่อภาษาอังกฤษและภาษาไทย)
 */
function getColumnIndexMap(sheet) {
  var lastCol = Math.max(1, sheet.getLastColumn());
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var map = {};
  for (var i = 0; i < headers.length; i++) {
    var rawKey = headers[i].toString().trim();
    if (!rawKey) continue;
    var colIdx = i + 1;
    map[rawKey] = colIdx;
    
    // แมปชื่อเรียกอื่นๆ ให้ตรงกันเสมอ
    var lower = rawKey.toLowerCase();
    if (lower.indexOf("driver_id") > -1 || lower.indexOf("driverid") > -1 || rawKey.indexOf("รหัส") > -1) {
      map["Driver_ID"] = colIdx;
    }
    if (lower.indexOf("driver_name") > -1 || lower.indexOf("drivername") > -1 || rawKey.indexOf("ชื่อ") > -1) {
      map["Driver_Name"] = colIdx;
    }
    if (lower.indexOf("email") > -1 || rawKey.indexOf("อีเมล") > -1) {
      map["Email"] = colIdx;
    }
    if (lower.indexOf("phone") > -1 || lower.indexOf("tel") > -1 || rawKey.indexOf("โทร") > -1) {
      map["Phone"] = colIdx;
    }
    if (lower.indexOf("vehicle") > -1 || lower.indexOf("plate") > -1 || rawKey.indexOf("ทะเบียน") > -1) {
      map["Vehicle_Plate"] = colIdx;
    }
    if (lower.indexOf("dept") > -1 || lower.indexOf("department") > -1 || rawKey.indexOf("แผนก") > -1) {
      map["Department"] = colIdx;
    }
    if (lower.indexOf("status") > -1 || rawKey.indexOf("สถานะ") > -1) {
      map["Status"] = colIdx;
    }
    if (lower.indexOf("master_face") > -1 || lower.indexOf("face_url") > -1 || rawKey.indexOf("รูป") > -1) {
      map["Master_Face_URL"] = colIdx;
    }
    if (lower.indexOf("descriptor") > -1 || lower.indexOf("vector") > -1 || rawKey.indexOf("เวกเตอร์") > -1) {
      map["Face_Descriptor_JSON"] = colIdx;
    }
    if (lower.indexOf("registered_date") > -1 || lower.indexOf("reg_date") > -1 || rawKey.indexOf("วันที่") > -1) {
      map["Registered_Date"] = colIdx;
    }
  }
  return map;
}

/**
 * จัดการคำขอแบบ GET
 */
function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : "ping";
  
  if (action === "setup") {
    var setupResult = initialSetup();
    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      message: setupResult
    })).setMimeType(ContentService.MimeType.JSON);
  }
  
  if (action === "checkEmail") {
    var email = (e.parameter.email || "").trim().toLowerCase();
    var driver = findDriverByEmail(email);
    
    return ContentService.createTextOutput(JSON.stringify({
      success: driver !== null,
      driver: driver,
      message: driver ? "พบข้อมูลพนักงานในระบบ" : "ไม่พบอีเมลนี้ในระบบทะเบียนพนักงาน"
    })).setMimeType(ContentService.MimeType.JSON);
  }

  if (action === "listDrivers") {
    var drivers = getAllDrivers();
    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      drivers: drivers
    })).setMimeType(ContentService.MimeType.JSON);
  }

  // ตรวจสอบรหัสผ่านแอดมินจาก Google Sheet System_Config
  if (action === "verifyPasscode") {
    var inputPass = (e.parameter.passcode || "").toString().trim();
    var actualPass = (PropertiesService.getScriptProperties().getProperty("ADMIN_PASSCODE") || getSystemConfig("ADMIN_PASSCODE", "")).toString().trim();
    var isValid = (inputPass !== "" && actualPass !== "" && inputPass === actualPass);
    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      valid: isValid
    })).setMimeType(ContentService.MimeType.JSON);
  }

  // สร้างรหัสพนักงานอัตโนมัติ (Auto-increment Driver ID เช่น DRV-003, DRV-004)
  if (action === "getNextDriverId") {
    var nextId = getNextDriverIdFromSheet();
    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      nextDriverId: nextId
    })).setMimeType(ContentService.MimeType.JSON);
  }

  // ดึงประวัติการตรวจวัดแอลกอฮอล์และความดันทั้งหมดจากชีต Alcohol_Logs
  if (action === "listAlcoholLogs" || action === "getAlcoholLogs") {
    var logs = getAllAlcoholLogs();
    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      logs: logs
    })).setMimeType(ContentService.MimeType.JSON);
  }

  // จัดระเบียบเบอร์โทรศัพท์ทั้งหมดในชีต Registered_Drivers และ Alcohol_Logs ให้เป็นข้อความ 10 หลัก (ไม่ตัด 0 นำหน้า)
  if (action === "normalizeAllSheetPhones") {
    var normRes = normalizeAllPhonesInSheets();
    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      message: normRes
    })).setMimeType(ContentService.MimeType.JSON);
  }

  // ดึงข้อความห้องแชทระหว่าง พขร. <-> Admin ศูนย์ควบคุม (รองรับ driverId=ALL สำหรับหน้าจอ Admin)
  if (action === "listChat") {
    var targetDrvId = (e.parameter.driverId || "ALL").toString().trim();
    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      status: "success",
      messages: getMobileChatMessagesFromSheet(targetDrvId)
    })).setMimeType(ContentService.MimeType.JSON);
  }

  // ดึงประวัติข้อความขาเข้า-ขาออก LINE OA สำหรับหน้าจอ Admin Control Center
  if (action === "listLineOaLogs") {
    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      logs: getLineOaLogsFromSheet()
    })).setMimeType(ContentService.MimeType.JSON);
  }

  // ล้างแถวซ้ำที่เกิดจาก Heartbeat (ไม่มีรูปถ่าย 4 คอลัมน์, ไม่มี GPS, ไม่มี Remarks) ออกจากชีต Alcohol_Logs
  if (action === "cleanupPhantomRows") {
    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      result: cleanupPhantomHeartbeatRows()
    })).setMimeType(ContentService.MimeType.JSON);
  }

  return ContentService.createTextOutput(JSON.stringify({
    success: true,
    extV2Supported: true,
    system: "ระบบตรวจวัดแอลกอฮอล์และความพร้อมพนักงาน หจก. ทั่วไทยขนส่งมงคล",
    owner: "Mr.Taweesak.kom (062-3285963)",
    status: "Service is online"
  })).setMimeType(ContentService.MimeType.JSON);
}

/**
 * ค้นหาข้อมูลพนักงานจาก Email (ค้นหาตามชื่อ Header คอลัมน์)
 */
/**
 * คำนวณรหัสพนักงานถัดไปอัตโนมัติ (Auto-increment Driver ID เช่น DRV-003, DRV-004)
 */
function getNextDriverIdFromSheet() {
  try {
    var ss = getAppSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_DRIVERS);
    if (!sheet) return "DRV-012";
    
    var colMap = getColumnIndexMap(sheet);
    var idColIdx = (colMap["Driver_ID"] || 1) - 1;
    var data = sheet.getDataRange().getValues();
    if (data.length <= 1) return "DRV-001";
    
    var existingIds = {};
    var maxNum = 0;
    for (var i = 1; i < data.length; i++) {
      var val = (data[i][idColIdx] || "").toString().trim().toUpperCase();
      if (!val) continue;
      existingIds[val] = true;
      
      var match = val.match(/^DRV-?0*(\d+)$/i);
      if (match) {
        var num = parseInt(match[1], 10);
        if (!isNaN(num) && num < 900 && num > maxNum) {
          maxNum = num;
        }
      }
    }
    
    var candidateNum = Math.max(maxNum + 1, 1);
    while (true) {
      var nextStr = candidateNum.toString();
      while (nextStr.length < 3) {
        nextStr = "0" + nextStr;
      }
      var candidateId = "DRV-" + nextStr;
      if (!existingIds[candidateId]) {
        return candidateId;
      }
      candidateNum++;
    }
  } catch (e) {
    return "DRV-012";
  }
}

function findDriverByEmail(email) {
  if (!email) return null;
  try {
    var ss = getAppSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_DRIVERS);
    if (!sheet) {
      initialSetup();
      sheet = ss.getSheetByName(SHEET_DRIVERS);
    }
    
    initialSetup(); // อัปเกรดคอลัมน์เสมอ
    var colMap = getColumnIndexMap(sheet);
    var data = sheet.getDataRange().getValues();
    if (data.length <= 1) return null;
    
    var idCol = (colMap["Driver_ID"] || 1) - 1;
    var nameCol = (colMap["Driver_Name"] || 2) - 1;
    var emailColIdx = (colMap["Email"] || 3) - 1;
    var phoneCol = (colMap["Phone"] || 4) - 1;
    var plateCol = (colMap["Vehicle_Plate"] || 5) - 1;
    var deptCol = (colMap["Department"] || 6) - 1;
    var statusCol = (colMap["Status"] || 7) - 1;
    var masterCol = (colMap["Master_Face_URL"] || 8) - 1;
    var descCol = (colMap["Face_Descriptor_JSON"] || 9) - 1;
    var dateCol = (colMap["Registered_Date"] || 10) - 1;
    
    for (var i = 1; i < data.length; i++) {
      var rowEmail = (data[i][emailColIdx] || "").toString().trim().toLowerCase();
      if (rowEmail === email) {
        return {
          driverId: data[i][idCol] || "",
          driverName: data[i][nameCol] || "",
          email: data[i][emailColIdx] || "",
          phone: data[i][phoneCol] || "",
          vehiclePlate: data[i][plateCol] || "",
          department: data[i][deptCol] || "",
          status: data[i][statusCol] || "ACTIVE",
          masterFaceUrl: data[i][masterCol] || "",
          faceDescriptor: data[i][descCol] || "",
          registeredDate: data[i][dateCol] || ""
        };
      }
    }
    return null;
  } catch (err) {
    Logger.log("Error finding driver: " + err.message);
    return null;
  }
}

/**
 * ดึงรายชื่อพนักงานทั้งหมด
 */
function getAllDrivers() {
  try {
    var ss = getAppSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_DRIVERS);
    if (!sheet) return [];
    
    var colMap = getColumnIndexMap(sheet);
    var data = sheet.getDataRange().getValues();
    var list = [];
    for (var i = 1; i < data.length; i++) {
      list.push({
        driverId: data[i][(colMap["Driver_ID"] || 1) - 1],
        driverName: data[i][(colMap["Driver_Name"] || 2) - 1],
        email: data[i][(colMap["Email"] || 3) - 1],
        phone: data[i][(colMap["Phone"] || 4) - 1],
        vehiclePlate: data[i][(colMap["Vehicle_Plate"] || 5) - 1],
        department: data[i][(colMap["Department"] || 6) - 1],
        hasMasterFace: colMap["Master_Face_URL"] ? !!data[i][colMap["Master_Face_URL"] - 1] : false,
        masterFaceUrl: colMap["Master_Face_URL"] ? data[i][colMap["Master_Face_URL"] - 1] : "",
        status: data[i][(colMap["Status"] || 7) - 1] || "ACTIVE",
        appPin: colMap["App_PIN"] ? data[i][colMap["App_PIN"] - 1] : "",
        appPermissionsJson: colMap["App_Permissions_JSON"] ? data[i][colMap["App_Permissions_JSON"] - 1] : ""
      });
    }
    return list;
  } catch (e) {
    return [];
  }
}

/**
 * ดึงประวัติการตรวจวัดแอลกอฮอล์และความดันทั้งหมดจากชีต Alcohol_Logs
 */
function getAllAlcoholLogs() {
  try {
    var ss = getAppSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_LOGS);
    if (!sheet) return [];
    
    var colMap = getColumnIndexMap(sheet);
    var data = sheet.getDataRange().getValues();
    var list = [];
    for (var i = 1; i < data.length; i++) {
      var row = data[i];
      if (!row[0] && !row[1] && !row[3]) continue;
      list.push({
        timestamp: row[(colMap["Timestamp"] || 1) - 1],
        date: row[(colMap["Date"] || 2) - 1],
        time: row[(colMap["Time"] || 3) - 1],
        driverId: row[(colMap["Driver_ID"] || 4) - 1],
        driverName: row[(colMap["Driver_Name"] || 5) - 1],
        email: row[(colMap["Email"] || 6) - 1],
        phone: row[(colMap["Phone"] || 7) - 1],
        vehiclePlate: row[(colMap["Vehicle_Plate"] || 8) - 1],
        alcoholValue: row[(colMap["Alcohol_Value"] || 9) - 1],
        status: row[(colMap["Status"] || 10) - 1],
        facePhotoUrl: colMap["Face_Photo_URL"] ? row[colMap["Face_Photo_URL"] - 1] : "",
        meterPhotoUrl: colMap["Meter_Photo_URL"] ? row[colMap["Meter_Photo_URL"] - 1] : "",
        gpsCoordinates: colMap["GPS_Coordinates"] ? row[colMap["GPS_Coordinates"] - 1] : "",
        googleMapsLink: colMap["Google_Maps_Link"] ? row[colMap["Google_Maps_Link"] - 1] : "",
        verificationMethod: colMap["Verification_Method"] ? row[colMap["Verification_Method"] - 1] : "",
        remarks: colMap["Remarks"] ? row[colMap["Remarks"] - 1] : "",
        bpSys: colMap["BP_SYS"] ? row[colMap["BP_SYS"] - 1] : 0,
        bpDia: colMap["BP_DIA"] ? row[colMap["BP_DIA"] - 1] : 0,
        bpPulse: colMap["BP_Pulse"] ? row[colMap["BP_Pulse"] - 1] : 0,
        bpStatus: colMap["BP_Status"] ? row[colMap["BP_Status"] - 1] : "",
        overallStatus: colMap["Overall_Status"] ? row[colMap["Overall_Status"] - 1] : "",
        faceMatchPercent: colMap["Face_Match_Percent"] ? row[colMap["Face_Match_Percent"] - 1] : "",
        reportCardUrl: colMap["Report_Card_URL"] ? row[colMap["Report_Card_URL"] - 1] : "",
        bpPhotoUrl: colMap["BP_Photo_URL"] ? row[colMap["BP_Photo_URL"] - 1] : ""
      });
    }
    return list;
  } catch (e) {
    return [];
  }
}

/**
 * จัดการคำขอแบบ POST (ลงทะเบียนพนักงาน & บันทึกผลตรวจวัดแอลกอฮอล์ + ความดัน)
 */
function doPost(e) {
  // -------------------------------------------------------------
  // 1. FAST RESPONSE: LINE Webhook Verify ทันที (ป้องกัน Timeout ภายใน 0.05 วินาที)
  // -------------------------------------------------------------
  if (e && e.postData && e.postData.contents) {
    try {
      var rawCheck = e.postData.contents;
      if (rawCheck.indexOf('"events"') > -1) {
        var linePayload = JSON.parse(rawCheck);
        if (linePayload.events && Array.isArray(linePayload.events)) {
          // หากเป็นการกดปุ่ม Verify จาก LINE Developers (events ว่างเปล่า []) ตอบกลับทันที 100%!
          if (linePayload.events.length === 0) {
            return ContentService.createTextOutput(JSON.stringify({ status: "ok" }))
              .setMimeType(ContentService.MimeType.JSON);
          }
          // หากมีอีเวนต์จริง (เช่น แอดมินดึงบอทเข้ากลุ่ม หรือพิมพ์ขอ ID)
          handleLineWebhookEvents(linePayload.events);
          return ContentService.createTextOutput(JSON.stringify({ status: "ok" }))
            .setMimeType(ContentService.MimeType.JSON);
        }
      }
    } catch (lineFastErr) {
      Logger.log("Fast Line Webhook error: " + lineFastErr.toString());
    }
  }

  // -------------------------------------------------------------
  // 2. ปฏิบัติการปกติ: บันทึกข้อมูลและประมวลผล AI
  // -------------------------------------------------------------
  var lock = LockService.getScriptLock();
  lock.tryLock(30000);
  
  try {
    var rawData = e.postData.contents;
    var payload = JSON.parse(rawData);
    var action = payload.action || "submitAlcoholTest";
    
    var folder = getAppDriveFolder();
    var ss = getAppSpreadsheet();
    var now = new Date();
    
    // -------------------------------------------------------------
    // ACTION 0: Gemini AI Vision Proxy (API Gateway ซ่อนคีย์ลับจาก GitHub)
    // -------------------------------------------------------------
    if (action === "geminiProxy") {
      var geminiResult = callGeminiFromGas(payload);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        data: geminiResult
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // -------------------------------------------------------------
    // ACTION 0.5: ตรวจสอบรหัสผ่านแอดมินจาก Google Sheet System_Config
    // -------------------------------------------------------------
    if (action === "verifyPasscode") {
      var postPass = (payload.passcode || "").toString().trim();
      var actualPassPost = (PropertiesService.getScriptProperties().getProperty("ADMIN_PASSCODE") || getSystemConfig("ADMIN_PASSCODE", "")).toString().trim();
      var isPassValid = (postPass !== "" && actualPassPost !== "" && postPass === actualPassPost);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        valid: isPassValid
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // -------------------------------------------------------------
    // ACTION 0.6: บันทึกข้อความแชท 1:1 พขร. <-> Admin ลงชีต Mobile_Chat_Logs
    // -------------------------------------------------------------
    if (action === "saveChatMessage") {
      var chatSheet = ss.getSheetByName("Mobile_Chat_Logs");
      if (!chatSheet) {
        chatSheet = ss.insertSheet("Mobile_Chat_Logs");
        chatSheet.appendRow([
          "Timestamp_Epoch", "DateTime_TH", "Msg_ID", "Driver_ID", "Driver_Name",
          "Vehicle_Plate", "Sender_Role", "Message_Text", "Drive_Photo_URL"
        ]);
        chatSheet.setFrozenRows(1);
      }
      var chatPhotoUrl = payload.photoUrl || "";
      if (chatPhotoUrl && chatPhotoUrl.indexOf("base64,") > -1) {
        var chatPhotoFile = saveBase64ToDrive(chatPhotoUrl, "CHAT_" + (payload.driverId || "DRV") + "_" + Date.now() + ".jpg", folder);
        chatPhotoUrl = chatPhotoFile.getUrl();
      }
      chatSheet.appendRow([
        payload.createdAt || Date.now(),
        payload.timeLabel || Utilities.formatDate(now, "Asia/Bangkok", "dd/MM/yyyy HH:mm:ss"),
        payload.msgId || ("MSG-" + Date.now()),
        payload.driverId || "-",
        payload.senderName || "-",
        payload.vehiclePlate || "-",
        payload.sender || "driver",
        payload.text || "",
        chatPhotoUrl
      ]);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        status: "success",
        photoDriveUrl: chatPhotoUrl
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // -------------------------------------------------------------
    // ACTION 0.7: ส่งข้อความ Push / Broadcast ผ่าน LINE OA จากหน้าจอ Admin PC
    // -------------------------------------------------------------
    if (action === "sendLineOaPush") {
      var pushRes = sendLineOaMessageFromAdmin(payload);
      return ContentService.createTextOutput(JSON.stringify(pushRes)).setMimeType(ContentService.MimeType.JSON);
    }

    // -------------------------------------------------------------
    // ACTION 0.8: อัปโหลดเอกสารนโยบาย / คู่มือ E-Book จากศูนย์ควบคุม (Company_Documents)
    // -------------------------------------------------------------
    if (action === "saveCompanyDoc" || action === "deleteCompanyDoc") {
      var docSheet = ss.getSheetByName("Company_Documents");
      if (!docSheet) {
        docSheet = ss.insertSheet("Company_Documents");
        docSheet.appendRow(["Doc_ID", "Doc_Type", "Title", "Category", "Published_At", "Body_JSON", "Attachment_URL", "Status"]);
        docSheet.setFrozenRows(1);
      }
      var docId = (payload.docId || ("DOC-" + Date.now())).toString().trim();
      var attachUrl = payload.attachmentUrl || "";
      if (payload.attachmentBase64 && payload.attachmentBase64.indexOf("base64,") > -1) {
        var extName = payload.attachmentFileName || (docId + ".pdf");
        var partsAtt = payload.attachmentBase64.split("base64,");
        var mimeMatch = partsAtt[0].match(/:(.*?);/);
        var mimeT = mimeMatch ? mimeMatch[1] : "application/pdf";
        var attBlob = Utilities.newBlob(Utilities.base64Decode(partsAtt[1]), mimeT, "DOC_" + extName);
        var attFile = folder.createFile(attBlob);
        try { attFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
        attachUrl = attFile.getUrl();
      }
      var dRows = docSheet.getDataRange().getValues();
      var foundDocRow = -1;
      for (var dr = 1; dr < dRows.length; dr++) {
        if (String(dRows[dr][0]).trim() === docId) { foundDocRow = dr + 1; break; }
      }
      var statusVal = action === "deleteCompanyDoc" ? "DELETED" : "ACTIVE";
      var bodyJson = JSON.stringify(payload.docType === "ebook" ? (payload.pages || []) : (payload.content || []));
      var rowArr = [docId, payload.docType || "policy", payload.title || "-", payload.category || "ประกาศ", payload.publishedAt || Utilities.formatDate(now, "Asia/Bangkok", "dd/MM/yyyy"), bodyJson, attachUrl, statusVal];
      if (foundDocRow > 0) {
        docSheet.getRange(foundDocRow, 1, 1, rowArr.length).setValues([rowArr]);
      } else {
        docSheet.appendRow(rowArr);
      }
      return ContentService.createTextOutput(JSON.stringify({ success: true, docId: docId, attachmentUrl: attachUrl })).setMimeType(ContentService.MimeType.JSON);
    }

    // -------------------------------------------------------------
    // ACTION 0.9: บันทึกการลงชื่อรับทราบเอกสารของ พขร. และ ผขถ. (Document_Acknowledgments)
    // -------------------------------------------------------------
    if (action === "saveDocAck") {
      var ackSheet = ss.getSheetByName("Document_Acknowledgments");
      if (!ackSheet) {
        ackSheet = ss.insertSheet("Document_Acknowledgments");
        ackSheet.appendRow([
          "Ack_ID", "Doc_ID", "Driver_ID", "Driver_Name", "Vehicle_Plate",
          "Acknowledged_At", "Driver_Signature_URL", "Has_Assistant", "Assistant_Name", "Assistant_Signature_URL"
        ]);
        ackSheet.setFrozenRows(1);
      }
      var drvSigUrl = payload.driverSignatureDataUrl || "";
      var astSigUrl = payload.assistantSignatureDataUrl || "";
      ackSheet.appendRow([
        payload.ackId || ("ACK-" + Date.now()),
        payload.docId || "-",
        payload.driverId || "-",
        payload.driverName || "-",
        payload.vehiclePlate || "-",
        payload.acknowledgedAt || Utilities.formatDate(now, "Asia/Bangkok", "dd/MM/yyyy HH:mm:ss"),
        drvSigUrl,
        payload.hasAssistant ? "YES" : "NO",
        payload.assistantName || "-",
        astSigUrl
      ]);
      return ContentService.createTextOutput(JSON.stringify({ success: true })).setMimeType(ContentService.MimeType.JSON);
    }

    // -------------------------------------------------------------
    // ACTION 0.10: ศูนย์ควบคุมประกาศเวอร์ชันแอปล่าสุด (App_Version_Control)
    // -------------------------------------------------------------
    if (action === "publishAppRelease") {
      var verSheet = ss.getSheetByName("App_Version_Control");
      if (!verSheet) {
        verSheet = ss.insertSheet("App_Version_Control");
        verSheet.appendRow(["Latest_Version", "Release_Notes", "APK_Download_URL", "Published_At", "Published_Epoch"]);
        verSheet.setFrozenRows(1);
      }
      var pubStr = Utilities.formatDate(now, "Asia/Bangkok", "dd/MM/yyyy HH:mm:ss");
      var verRow = [
        (payload.version || "2.4.0").toString().trim(),
        (payload.notes || "ปรับปรุงประสิทธิภาพและแก้ไขข้อผิดพลาด").toString().trim(),
        (payload.apkUrl || "").toString().trim(),
        pubStr,
        Date.now()
      ];
      if (verSheet.getLastRow() >= 2) {
        verSheet.getRange(2, 1, 1, 5).setValues([verRow]);
      } else {
        verSheet.appendRow(verRow);
      }
      return ContentService.createTextOutput(JSON.stringify({ success: true, version: verRow[0], publishedAt: pubStr })).setMimeType(ContentService.MimeType.JSON);
    }

    // -------------------------------------------------------------
    // ACTION 0.11: มือถือคนขับรายงานสถานะออนไลน์และเวอร์ชันแอป (Mobile_Device_Heartbeats)
    // -------------------------------------------------------------
    if (action === "saveAppHeartbeat") {
      var hbSheet = ss.getSheetByName("Mobile_Device_Heartbeats");
      if (!hbSheet) {
        hbSheet = ss.insertSheet("Mobile_Device_Heartbeats");
        hbSheet.appendRow(["Device_Key", "Driver_ID", "Driver_Name", "Vehicle_Plate", "App_Version", "Platform_Label", "Last_Seen_Epoch", "Last_Seen_TH"]);
        hbSheet.setFrozenRows(1);
      }
      var devKey = (payload.deviceKey || payload.driverId || "UNKNOWN").toString().trim();
      var hbRows = hbSheet.getDataRange().getValues();
      var targetHbRow = -1;
      for (var hr = 1; hr < hbRows.length; hr++) {
        if (String(hbRows[hr][0]).trim() === devKey) { targetHbRow = hr + 1; break; }
      }
      var seenStr = Utilities.formatDate(now, "Asia/Bangkok", "dd/MM/yyyy HH:mm:ss");
      var hbArr = [
        devKey,
        payload.driverId || "-",
        payload.driverName || "ยังไม่ล็อกอิน",
        payload.vehiclePlate || "-",
        payload.appVersion || "2.4.0",
        payload.platformLabel || "Mobile App",
        Date.now(),
        seenStr
      ];
      if (targetHbRow > 0) {
        hbSheet.getRange(targetHbRow, 1, 1, hbArr.length).setValues([hbArr]);
      } else {
        hbSheet.appendRow(hbArr);
      }
      return ContentService.createTextOutput(JSON.stringify({ success: true })).setMimeType(ContentService.MimeType.JSON);
    }

    // -------------------------------------------------------------
    // ACTION 1: ลงทะเบียนพนักงานใหม่ / อัปเดตรูปหน้าต้นแบบ (Register Master Face)
    // -------------------------------------------------------------
    if (action === "registerDriver") {
      var driverSheet = ss.getSheetByName(SHEET_DRIVERS);
      if (!driverSheet) {
        initialSetup();
        driverSheet = ss.getSheetByName(SHEET_DRIVERS);
      }
      
      initialSetup(); // รับประกันว่ามีคอลัมน์ครบ
      var colMap = getColumnIndexMap(driverSheet);
      
      var regDriverId = (payload.driverId || "").toString().trim();
      if (!regDriverId || regDriverId.toUpperCase() === "AUTO" || regDriverId === "-") {
        regDriverId = getNextDriverIdFromSheet();
      }
      var regName = payload.driverName || "ไม่ระบุชื่อ";
      var regEmail = (payload.email || "").trim().toLowerCase();
      var regPhone = formatStandardThaiPhoneText(payload.phone || "-");
      var regPlate = payload.vehiclePlate || "-";
      var regDept = payload.department || "แผนกขนส่ง";
      var descriptorJson = payload.faceDescriptorJson || "";
      var dateStr = Utilities.formatDate(now, "Asia/Bangkok", "yyyy-MM-dd HH:mm:ss");
      
      // บันทึกรูปหน้าต้นแบบ (Master Face) ลง Google Drive
      var masterFaceUrl = "";
      if (payload.masterFaceImageBase64) {
        var masterFileName = "MASTER_FACE_" + regDriverId + "_" + Utilities.formatDate(now, "Asia/Bangkok", "yyyyMMdd_HHmmss") + ".jpg";
        var masterFile = saveBase64ToDrive(payload.masterFaceImageBase64, masterFileName, folder);
        masterFaceUrl = masterFile.getUrl();
      }
      
      // ดึงหมายเลขคอลัมน์มาตรฐาน (หากไม่พบคอลัมน์ใน Sheet ให้ใช้ลำดับ 1 ถึง 10 ตามค่าเริ่มต้น)
      var idCol = colMap["Driver_ID"] || 1;
      var nameCol = colMap["Driver_Name"] || 2;
      var emailCol = colMap["Email"] || 3;
      var phoneCol = colMap["Phone"] || 4;
      var plateCol = colMap["Vehicle_Plate"] || 5;
      var deptCol = colMap["Department"] || 6;
      var statusCol = colMap["Status"] || 7;
      var masterCol = colMap["Master_Face_URL"] || 8;
      var descCol = colMap["Face_Descriptor_JSON"] || 9;
      var regDateCol = colMap["Registered_Date"] || 10;
      
      // ตรวจสอบว่ามีรหัส พขร. หรืออีเมลนี้อยู่แล้วหรือไม่ (รองรับการแก้ไขจากหน้า ERP Control Center)
      var emailColIdx = emailCol - 1;
      var idColIdxMatch = (colMap["Driver_ID"] || 1) - 1;
      var pinCol = colMap["App_PIN"] || 11;
      var permCol = colMap["App_Permissions_JSON"] || 12;
      var regStatus = (payload.status || "ACTIVE").toString().trim().toUpperCase();
      var regAppPin = (payload.appPin || payload.pin || "").toString().trim();
      var regPermsJson = (payload.appPermissionsJson || "").toString().trim();

      var driverData = driverSheet.getDataRange().getValues();
      var nameColIdxMatch = nameCol - 1;
      var phoneColIdxMatch = phoneCol - 1;
      var targetRow = -1;
      var fallbackIdRow = -1;
      for (var k = 1; k < driverData.length; k++) {
        var rowIdUpper = (driverData[k][idColIdxMatch] || "").toString().trim().toUpperCase();
        var rowEmLower = (driverData[k][emailColIdx] || "").toString().trim().toLowerCase();
        var rowNameTrim = (driverData[k][nameColIdxMatch] || "").toString().trim();
        var rowPhoneNorm = formatStandardThaiPhoneText(driverData[k][phoneColIdxMatch] || "");
        // กรณีมี Driver_ID ซ้ำกัน (เช่น DRV-021 2 คน) ให้จับคู่จาก Email หรือ ชื่อ หรือ เบอร์โทร ตรงกันก่อน
        if (regEmail && rowEmLower === regEmail) {
          targetRow = k + 1;
          break;
        }
        if (regDriverId && rowIdUpper === regDriverId.toUpperCase()) {
          if ((regName && rowNameTrim === regName.trim()) || (regPhone && regPhone !== "-" && rowPhoneNorm === regPhone)) {
            targetRow = k + 1;
            break;
          }
          if (fallbackIdRow === -1) fallbackIdRow = k + 1;
        }
      }
      if (targetRow === -1 && fallbackIdRow > 0) {
        targetRow = fallbackIdRow;
      }
      
      if (targetRow > 0) {
        // อัปเดตแถวเดิม (บังคับ Plain Text @ ที่ช่องเบอร์โทรและ PIN ป้องกัน Google Sheet ตัดเลข 0 นำหน้า)
        driverSheet.getRange(targetRow, phoneCol).setNumberFormat("@");
        driverSheet.getRange(targetRow, pinCol).setNumberFormat("@");
        driverSheet.getRange(targetRow, idCol).setValue(regDriverId);
        driverSheet.getRange(targetRow, nameCol).setValue(regName);
        if (regEmail) driverSheet.getRange(targetRow, emailCol).setValue(regEmail);
        driverSheet.getRange(targetRow, phoneCol).setValue(regPhone);
        driverSheet.getRange(targetRow, plateCol).setValue(regPlate);
        driverSheet.getRange(targetRow, deptCol).setValue(regDept);
        driverSheet.getRange(targetRow, statusCol).setValue(regStatus);
        if (masterFaceUrl) driverSheet.getRange(targetRow, masterCol).setValue(masterFaceUrl);
        if (descriptorJson) driverSheet.getRange(targetRow, descCol).setValue(descriptorJson);
        driverSheet.getRange(targetRow, regDateCol).setValue(dateStr);
        if (regAppPin) driverSheet.getRange(targetRow, pinCol).setValue(regAppPin);
        if (regPermsJson) driverSheet.getRange(targetRow, permCol).setValue(regPermsJson);
      } else {
        // เพิ่มแถวใหม่
        var maxCol = Math.max(driverSheet.getLastColumn(), 12);
        var newRow = [];
        for (var c = 0; c < maxCol; c++) newRow.push("");
        
        newRow[idCol - 1] = regDriverId;
        newRow[nameCol - 1] = regName;
        newRow[emailCol - 1] = regEmail;
        newRow[phoneCol - 1] = regPhone;
        newRow[plateCol - 1] = regPlate;
        newRow[deptCol - 1] = regDept;
        newRow[statusCol - 1] = regStatus;
        newRow[masterCol - 1] = masterFaceUrl;
        newRow[descCol - 1] = descriptorJson;
        newRow[regDateCol - 1] = dateStr;
        if (regAppPin) newRow[pinCol - 1] = regAppPin;
        if (regPermsJson) newRow[permCol - 1] = regPermsJson;
        
        driverSheet.appendRow(newRow);
        var addedRowIdx = driverSheet.getLastRow();
        driverSheet.getRange(addedRowIdx, phoneCol).setNumberFormat("@").setValue(regPhone);
        if (regAppPin) driverSheet.getRange(addedRowIdx, pinCol).setNumberFormat("@").setValue(regAppPin);
      }
      
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        message: "ลงทะเบียนพนักงานและบันทึกใบหน้าต้นแบบลง Google Drive สำเร็จ",
        driverId: regDriverId,
        masterFaceUrl: masterFaceUrl
      })).setMimeType(ContentService.MimeType.JSON);
    }
    
    // -------------------------------------------------------------
    // ACTION 2: บันทึกผลตรวจวัดแอลกอฮอล์ + ความดันโลหิต (Submit Alcohol & BP Test)
    // บังคับต้องระบุ action === "submitAlcoholTest" เท่านั้น ป้องกัน Action อื่นไหลตกลงมาบันทึกซ้ำ!
    // -------------------------------------------------------------
    if (action !== "submitAlcoholTest") {
      return ContentService.createTextOutput(JSON.stringify({
        success: false,
        ignored: true,
        error: "Unsupported action: " + action
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ป้องกันการกดปุ่มบันทึกซ้ำ (Idempotency Check ด้วย submissionUid — อนุญาตให้คนขับคนเดิมตรวจรอบใหม่ในวันเดียวกันได้ไม่จำกัดรอบ!)
    if (payload.submissionUid) {
      try {
        var scriptCache = CacheService.getScriptCache();
        var uidKey = "ALC_SUB_UID_" + String(payload.submissionUid).trim();
        if (scriptCache.get(uidKey)) {
          return ContentService.createTextOutput(JSON.stringify({
            success: true,
            duplicateSkipped: true,
            message: "รายการนี้ถูกบันทึกไปแล้ว (ป้องกันการส่งซ้ำอัตโนมัติ)"
          })).setMimeType(ContentService.MimeType.JSON);
        }
        scriptCache.put(uidKey, "1", 600);
      } catch (cacheErr) {}
    }

    var logSheet = ss.getSheetByName(SHEET_LOGS);
    if (!logSheet) {
      initialSetup();
      logSheet = ss.getSheetByName(SHEET_LOGS);
    }
    
    initialSetup(); // อัปเกรดคอลัมน์อัตโนมัติ
    var logColMap = getColumnIndexMap(logSheet);
    
    var logDate = Utilities.formatDate(now, "Asia/Bangkok", "yyyy-MM-dd");
    var logTime = Utilities.formatDate(now, "Asia/Bangkok", "HH:mm:ss");
    var fullTimestamp = Utilities.formatDate(now, "Asia/Bangkok", "yyyy-MM-dd HH:mm:ss");
    
    var driverId = payload.driverId || "UNKNOWN";
    var driverName = payload.driverName || "ไม่ระบุชื่อ";
    var email = (payload.email || "").trim();
    var phone = formatStandardThaiPhoneText(payload.phone || "-");
    var vehiclePlate = payload.vehiclePlate || "-";
    var alcoholVal = parseFloat(payload.alcoholValue || 0).toFixed(2);
    var alcoholStatus = payload.status || (parseFloat(alcoholVal) < 0.01 ? "ผ่าน" : "ไม่ผ่าน");
    
    // ข้อมูลความดันโลหิตและชีพจร (Blood Pressure & Pulse)
    var bpSys = payload.bpSys ? parseInt(payload.bpSys) : 120;
    var bpDia = payload.bpDia ? parseInt(payload.bpDia) : 80;
    var bpPulse = payload.bpPulse ? parseInt(payload.bpPulse) : 75;
    var bpStatus = payload.bpStatus || (bpSys < 140 && bpDia < 90 ? "ความดันปกติ" : "ความดันสูง");
    var overallStatus = (alcoholStatus === "ผ่าน" && bpStatus === "ความดันปกติ") ? "ผ่านพร้อมปฏิบัติงาน" : "ไม่ผ่านเกณฑ์";
    
    var matchPercent = payload.faceMatchPercent || "-";
    var lat = payload.latitude || "";
    var lng = payload.longitude || "";
    var gps = (lat && lng) ? (lat + ", " + lng) : "-";
    var mapsUrl = (lat && lng) ? ("https://maps.google.com/?q=" + lat + "," + lng) : "-";
    var method = payload.verificationMethod || "Face 1:1 Matching & AI OCR";
    var remarks = payload.remarks || "-";

    // 1. จัดเก็บภาพรายงานสรุปรวม (Composite Report Card Image)
    var reportPhotoUrl = "-";
    if (payload.reportImageBase64) {
      var reportFileName = "REPORT_" + driverId + "_" + Utilities.formatDate(now, "Asia/Bangkok", "yyyyMMdd_HHmmss") + ".jpg";
      var reportFile = saveBase64ToDrive(payload.reportImageBase64, reportFileName, folder);
      try {
        reportFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (shareErr) {}
      reportPhotoUrl = reportFile.getUrl();
    }

    // ⚡ ส่ง Alert ทันทีตรงนี้ เพื่อให้ LINE แจ้งเตือนเข้าไวที่สุด (ภายใน 1-2 วินาที)
    var alertText = "📋 [รายงานตรวจวัดพนักงานขับรถขนส่ง]\n" +
                    "🏢 หจก. ทั่วไทยขนส่งมงคล\n" +
                    "👤 พนักงาน: " + driverName + " (" + driverId + ")\n" +
                    "🚚 ทะเบียน: " + vehiclePlate + "\n" +
                    "🍺 แอลกอฮอล์: " + alcoholVal + " mg% (" + alcoholStatus + ")\n" +
                    "💓 ความดัน: " + bpSys + "/" + bpDia + " mmHg (ชีพจร " + bpPulse + " bpm) • " + bpStatus + "\n" +
                    "🎯 สรุปผล: " + overallStatus + "\n" +
                    "📍 พิกัด GPS: " + gps + "\n" +
                    "⏰ เวลา: " + fullTimestamp + "\n" +
                    (reportPhotoUrl !== "-" ? "🖼️ รูปรายงาน: " + reportPhotoUrl : "");

    var alertOnFailOnly = (getSystemConfig("ALERT_ON_FAIL_ONLY", "false") === "true");
    var isUrgentAlert = (overallStatus !== "ผ่านพร้อมปฏิบัติงาน");
    if (!alertOnFailOnly || isUrgentAlert) {
      var lineAlertData = {
        alertText: alertText,
        driverName: driverName,
        driverId: driverId,
        vehiclePlate: vehiclePlate,
        alcoholVal: alcoholVal,
        alcoholStatus: alcoholStatus,
        bpSys: bpSys,
        bpDia: bpDia,
        bpPulse: bpPulse,
        bpStatus: bpStatus,
        overallStatus: overallStatus,
        fullTimestamp: fullTimestamp,
        reportPhotoUrl: reportPhotoUrl
      };
      try {
        sendLineAlert(lineAlertData);
      } catch (lineErr) {
        Logger.log("LINE alert error: " + lineErr.message);
      }
      try {
        sendTelegramAlert(alertText, reportPhotoUrl !== "-" ? reportPhotoUrl : null);
      } catch (tgErr) {
        Logger.log("Telegram alert error: " + tgErr.message);
      }
    }

    // 2. จัดเก็บภาพถ่ายใบหน้า Check-in
    var facePhotoUrl = "-";
    if (payload.faceImageBase64) {
      var faceFileName = "FACE_" + driverId + "_" + Utilities.formatDate(now, "Asia/Bangkok", "yyyyMMdd_HHmmss") + ".jpg";
      var faceFile = saveBase64ToDrive(payload.faceImageBase64, faceFileName, folder);
      facePhotoUrl = faceFile.getUrl();
    }
    
    // 3. จัดเก็บภาพหน้าปัดเครื่องเป่า
    var meterPhotoUrl = "-";
    if (payload.meterImageBase64) {
      var meterFileName = "METER_" + driverId + "_" + Utilities.formatDate(now, "Asia/Bangkok", "yyyyMMdd_HHmmss") + ".jpg";
      var meterFile = saveBase64ToDrive(payload.meterImageBase64, meterFileName, folder);
      meterPhotoUrl = meterFile.getUrl();
    }

    // 4. จัดเก็บภาพหน้าปัดเครื่องวัดความดัน
    var bpPhotoUrl = "-";
    if (payload.bpPhotoBase64) {
      var bpFileName = "BP_" + driverId + "_" + Utilities.formatDate(now, "Asia/Bangkok", "yyyyMMdd_HHmmss") + ".jpg";
      var bpFile = saveBase64ToDrive(payload.bpPhotoBase64, bpFileName, folder);
      bpPhotoUrl = bpFile.getUrl();
    }

    // สร้างแถวข้อมูลตามตำแหน่งคอลัมน์จริงใน Google Sheet
    var logMaxCol = logSheet.getLastColumn();
    var logRow = [];
    for (var m = 1; m <= logMaxCol; m++) logRow.push("");

    if (logColMap["Timestamp"]) logRow[logColMap["Timestamp"] - 1] = fullTimestamp;
    if (logColMap["Date"]) logRow[logColMap["Date"] - 1] = logDate;
    if (logColMap["Time"]) logRow[logColMap["Time"] - 1] = logTime;
    if (logColMap["Driver_ID"]) logRow[logColMap["Driver_ID"] - 1] = driverId;
    if (logColMap["Driver_Name"]) logRow[logColMap["Driver_Name"] - 1] = driverName;
    if (logColMap["Email"]) logRow[logColMap["Email"] - 1] = email;
    if (logColMap["Phone"]) logRow[logColMap["Phone"] - 1] = phone;
    if (logColMap["Vehicle_Plate"]) logRow[logColMap["Vehicle_Plate"] - 1] = vehiclePlate;
    if (logColMap["Alcohol_Value"]) logRow[logColMap["Alcohol_Value"] - 1] = alcoholVal;
    if (logColMap["Status"]) logRow[logColMap["Status"] - 1] = alcoholStatus;
    if (logColMap["BP_SYS"]) logRow[logColMap["BP_SYS"] - 1] = bpSys;
    if (logColMap["BP_DIA"]) logRow[logColMap["BP_DIA"] - 1] = bpDia;
    if (logColMap["BP_Pulse"]) logRow[logColMap["BP_Pulse"] - 1] = bpPulse;
    if (logColMap["BP_Status"]) logRow[logColMap["BP_Status"] - 1] = bpStatus;
    if (logColMap["Overall_Status"]) logRow[logColMap["Overall_Status"] - 1] = overallStatus;
    if (logColMap["Face_Match_Percent"]) logRow[logColMap["Face_Match_Percent"] - 1] = matchPercent;
    if (logColMap["Report_Card_URL"]) logRow[logColMap["Report_Card_URL"] - 1] = reportPhotoUrl;
    if (logColMap["Face_Photo_URL"]) logRow[logColMap["Face_Photo_URL"] - 1] = facePhotoUrl;
    if (logColMap["Meter_Photo_URL"]) logRow[logColMap["Meter_Photo_URL"] - 1] = meterPhotoUrl;
    if (logColMap["BP_Photo_URL"]) logRow[logColMap["BP_Photo_URL"] - 1] = bpPhotoUrl;
    if (logColMap["GPS_Coordinates"]) logRow[logColMap["GPS_Coordinates"] - 1] = gps;
    if (logColMap["Google_Maps_Link"]) logRow[logColMap["Google_Maps_Link"] - 1] = mapsUrl;
    if (logColMap["Verification_Method"]) logRow[logColMap["Verification_Method"] - 1] = method;
    if (logColMap["Remarks"]) logRow[logColMap["Remarks"] - 1] = remarks;

    logSheet.appendRow(logRow);
    
    var lastRow = logSheet.getLastRow();
    if (logColMap["Phone"]) {
      logSheet.getRange(lastRow, logColMap["Phone"]).setNumberFormat("@").setValue(phone);
    }
    if (overallStatus !== "ผ่านพร้อมปฏิบัติงาน") {
      logSheet.getRange(lastRow, 1, 1, logMaxCol).setBackground("#FEE2E2"); // สีแดงอ่อน
    } else {
      logSheet.getRange(lastRow, 1, 1, logMaxCol).setBackground("#ECFDF5"); // สีเขียวอ่อน
    }

    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      message: "บันทึกผลตรวจและจัดเก็บรูปภาพรายงานลง Google Drive สำเร็จ",
      timestamp: fullTimestamp,
      status: alcoholStatus,
      alcoholValue: alcoholVal,
      bpStatus: bpStatus,
      overallStatus: overallStatus,
      faceMatchPercent: matchPercent,
      reportPhotoUrl: reportPhotoUrl,
      facePhotoUrl: facePhotoUrl,
      meterPhotoUrl: meterPhotoUrl,
      bpPhotoUrl: bpPhotoUrl
    })).setMimeType(ContentService.MimeType.JSON);
    
  } catch (err) {
    Logger.log("Error doPost: " + err.toString());
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      error: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
    
  } finally {
    lock.releaseLock();
  }
}

/**
 * ส่งข้อความแจ้งเตือนผ่าน Telegram Bot
 */
function sendTelegramAlert(message, photoUrl) {
  var botToken = getSystemConfig("TELEGRAM_BOT_TOKEN", NOTIFICATION_CONFIG.TELEGRAM_BOT_TOKEN);
  var chatId = getSystemConfig("TELEGRAM_CHAT_ID", NOTIFICATION_CONFIG.TELEGRAM_CHAT_ID);
  if (!botToken || !chatId) return;

  var url = "https://api.telegram.org/bot" + botToken + "/sendMessage";
  var payload = {
    chat_id: chatId,
    text: message,
    parse_mode: "HTML"
  };

  UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
}

/**
 * ส่งข้อความแจ้งเตือนผ่าน LINE Messaging API หรือ LINE Notify
 */
function sendLineAlert(data) {
  var lineChannelToken = getSystemConfig("LINE_CHANNEL_ACCESS_TOKEN", NOTIFICATION_CONFIG.LINE_CHANNEL_ACCESS_TOKEN);
  var lineTargetId = getSystemConfig("LINE_TARGET_ID", NOTIFICATION_CONFIG.LINE_TARGET_ID);
  var lineNotifyToken = getSystemConfig("LINE_NOTIFY_TOKEN", NOTIFICATION_CONFIG.LINE_NOTIFY_TOKEN);

  var alertObj = (typeof data === "object") ? data : { alertText: data.toString() };
  var isFail = alertObj.overallStatus !== "ผ่านพร้อมปฏิบัติงาน";
  var headerColor = isFail ? "#DC2626" : "#059669";
  var headerTitle = isFail ? "⚠️ แจ้งเตือน: ผลตรวจไม่ผ่านเกณฑ์!" : "✅ ผลตรวจสุขภาพพร้อมปฏิบัติงาน";

  // 1. LINE Messaging API (ส่งการ์ด Flex Message สวยงามพร้อมปุ่มเปิดดูรูปรายงาน)
  if (lineChannelToken && lineTargetId) {
    var flexBubble = {
      type: "bubble",
      size: "mega",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: headerColor,
        paddingAll: "16px",
        contents: [
          {
            type: "text",
            text: headerTitle,
            color: "#FFFFFF",
            weight: "bold",
            size: "md"
          },
          {
            type: "text",
            text: "หจก. ทั่วไทยขนส่งมงคล (Smart Inspection)",
            color: "#F1F5F9",
            size: "xxs",
            margin: "xs"
          }
        ]
      },
      body: {
        type: "box",
        layout: "vertical",
        spacing: "sm",
        contents: [
          {
            type: "box",
            layout: "horizontal",
            contents: [
              { type: "text", text: "พนักงาน:", color: "#64748B", size: "xs", flex: 3 },
              { type: "text", text: (alertObj.driverName || "-") + " (" + (alertObj.driverId || "-") + ")", weight: "bold", color: "#1E293B", size: "xs", flex: 6 }
            ]
          },
          {
            type: "box",
            layout: "horizontal",
            contents: [
              { type: "text", text: "ทะเบียนรถ:", color: "#64748B", size: "xs", flex: 3 },
              { type: "text", text: alertObj.vehiclePlate || "-", weight: "bold", color: "#1E293B", size: "xs", flex: 6 }
            ]
          },
          {
            type: "separator",
            margin: "sm"
          },
          {
            type: "box",
            layout: "horizontal",
            contents: [
              { type: "text", text: "แอลกอฮอล์:", color: "#64748B", size: "xs", flex: 3 },
              {
                type: "text",
                text: (alertObj.alcoholVal || "0.00") + " mg% (" + (alertObj.alcoholStatus || "-") + ")",
                weight: "bold",
                color: (parseFloat(alertObj.alcoholVal) > 0 || alertObj.alcoholStatus !== "ผ่าน") ? "#DC2626" : "#059669",
                size: "xs",
                flex: 6
              }
            ]
          },
          {
            type: "box",
            layout: "horizontal",
            contents: [
              { type: "text", text: "ความดัน/ชีพจร:", color: "#64748B", size: "xs", flex: 3 },
              {
                type: "text",
                text: alertObj.bpSys + "/" + alertObj.bpDia + " mmHg (" + alertObj.bpPulse + " bpm)",
                weight: "bold",
                color: "#1E293B",
                size: "xs",
                flex: 6
              }
            ]
          },
          {
            type: "box",
            layout: "horizontal",
            contents: [
              { type: "text", text: "ผลประเมิน:", color: "#64748B", size: "xs", flex: 3 },
              {
                type: "text",
                text: alertObj.overallStatus || "-",
                weight: "bold",
                color: isFail ? "#DC2626" : "#059669",
                size: "xs",
                flex: 6
              }
            ]
          },
          {
            type: "box",
            layout: "horizontal",
            contents: [
              { type: "text", text: "เวลาตรวจ:", color: "#64748B", size: "xxs", flex: 3 },
              { type: "text", text: alertObj.fullTimestamp || "-", color: "#94A3B8", size: "xxs", flex: 6 }
            ]
          }
        ]
      }
    };

    if (alertObj.reportPhotoUrl && alertObj.reportPhotoUrl !== "-") {
      flexBubble.footer = {
        type: "box",
        layout: "vertical",
        spacing: "sm",
        contents: [
          {
            type: "button",
            style: "primary",
            color: isFail ? "#DC2626" : "#2563EB",
            height: "sm",
            action: {
              type: "uri",
              label: "📄 ดูรูปรายงานสรุปตรวจวัด",
              uri: alertObj.reportPhotoUrl
            }
          }
        ]
      };
    }

    var pushUrl = "https://api.line.me/v2/bot/message/push";
    var pushPayload = {
      to: lineTargetId,
      messages: [
        {
          type: "flex",
          altText: (isFail ? "⚠️ [ด่วน] ผลตรวจไม่ผ่าน: " : "✅ ผลตรวจพร้อมปฏิบัติงาน: ") + alertObj.driverName + " (" + alertObj.vehiclePlate + ")",
          contents: flexBubble
        }
      ]
    };

    try {
      var pushRes = UrlFetchApp.fetch(pushUrl, {
        method: "post",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + lineChannelToken
        },
        payload: JSON.stringify(pushPayload),
        muteHttpExceptions: true
      });
      Logger.log("LINE Flex Card Push response (" + pushRes.getResponseCode() + "): " + pushRes.getContentText());
      if (pushRes.getResponseCode() === 200) return;

      // หาก LINE ปฏิเสธ Flex Card ให้ส่งแบบ Text Message ทันทีเพื่อไม่ให้พลาดการแจ้งเตือน
      var fallbackPayload = {
        to: lineTargetId,
        messages: [
          {
            type: "text",
            text: alertObj.alertText || "รายงานตรวจวัดพนักงานขับรถ"
          }
        ]
      };
      UrlFetchApp.fetch(pushUrl, {
        method: "post",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + lineChannelToken
        },
        payload: JSON.stringify(fallbackPayload),
        muteHttpExceptions: true
      });
      return;
    } catch (pushErr) {
      Logger.log("LINE Push error: " + pushErr.message);
    }
  }

  // 2. Fallback: LINE Notify
  if (lineNotifyToken) {
    var notifyUrl = "https://notify-api.line.me/api/notify";
    var notifyPayload = { message: alertObj.alertText || "รายงานตรวจวัดพนักงานขับรถ" };
    if (alertObj.reportPhotoUrl && alertObj.reportPhotoUrl !== "-") {
      notifyPayload.imageThumbnail = alertObj.reportPhotoUrl;
      notifyPayload.imageFullsize = alertObj.reportPhotoUrl;
    }
    UrlFetchApp.fetch(notifyUrl, {
      method: "post",
      headers: {
        "Authorization": "Bearer " + lineNotifyToken
      },
      payload: notifyPayload,
      muteHttpExceptions: true
    });
  }
}

/**
 * ฟังก์ชันบันทึก Base64 Image ลงใน Google Drive
 */
function saveBase64ToDrive(base64Data, filename, folder) {
  var cleanBase64 = base64Data;
  var mimeType = "image/jpeg";
  
  if (base64Data.indexOf("data:") === 0) {
    var parts = base64Data.split(",");
    var mimeMatch = parts[0].match(/:(.*?);/);
    if (mimeMatch && mimeMatch[1]) {
      mimeType = mimeMatch[1];
    }
    cleanBase64 = parts[1];
  }
  
  var decoded = Utilities.base64Decode(cleanBase64);
  var blob = Utilities.newBlob(decoded, mimeType, filename);
  var file = folder.createFile(blob);
  
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch(e) {
    Logger.log("Sharing error: " + e.message);
  }
  
  return file;
}

/**
 * จัดการอีเวนต์ขาเข้าจาก LINE Webhook (ตอบกลับอัตโนมัติ & ช่วยหา Group ID / User ID)
 */
function handleLineWebhookEvents(events) {
  var lineChannelToken = getSystemConfig("LINE_CHANNEL_ACCESS_TOKEN", NOTIFICATION_CONFIG.LINE_CHANNEL_ACCESS_TOKEN);
  if (!lineChannelToken) return;

  for (var i = 0; i < events.length; i++) {
    var event = events[i];
    var replyToken = event.replyToken;
    var source = event.source || {};
    var targetId = source.groupId || source.roomId || source.userId || "";

    // เมื่อแอดมินดึงบอตเข้ากลุ่ม (Join Group)
    if (event.type === "join") {
      replyLineMessage(replyToken, lineChannelToken, 
        "🚚 สวัสดีครับ! บอทตรวจวัดแอลกอฮอล์ หจก. ทั่วไทยขนส่งมงคล เข้าร่วมกลุ่มเรียบร้อยแล้ว\n\n" +
        "📌 รหัสกลุ่มของคุณ (LINE_TARGET_ID):\n" + targetId + "\n\n" +
        "👉 นำรหัสนี้ไปใส่ใน Google Sheet แผ่น System_Config ช่อง LINE_TARGET_ID เพื่อรับการแจ้งเตือนรายงานเข้ากลุ่มนี้ได้ทันทีครับ"
      );
    }

    // เมื่อมีคนพิมพ์ข้อความหาบอต (Message)
    else if (event.type === "message" && event.message && event.message.type === "text") {
      var rawIncomingText = (event.message.text || "").trim();
      appendLineOaLogRow(source.groupId ? "GROUP" : "USER", targetId, "INCOMING", rawIncomingText, "RECEIVED");
      var userText = rawIncomingText.toLowerCase();
      if (userText === "id" || userText.indexOf("group") > -1 || userText.indexOf("ไอดี") > -1 || userText.indexOf("รหัส") > -1) {
        replyLineMessage(replyToken, lineChannelToken,
          "📌 รหัสสำหรับรับแจ้งเตือนของคุณ:\n" + targetId + "\n\n" +
          "ประเภท: " + (source.groupId ? "รหัสกลุ่ม (Group ID)" : "รหัสส่วนตัว (User ID)") + "\n\n" +
          "👉 นำรหัสนี้ไปใส่ใน Google Sheet แผ่น System_Config ช่อง LINE_TARGET_ID ได้เลยครับ"
        );
      }
    }
  }
}

function getMobileChatMessagesFromSheet(targetDrvId) {
  try {
    var ss = getAppSpreadsheet();
    var sheet = ss.getSheetByName("Mobile_Chat_Logs");
    if (!sheet || sheet.getLastRow() <= 1) return [];
    var rows = sheet.getDataRange().getValues();
    var cutoff = Date.now() - (180 * 86400 * 1000);
    var isAll = !targetDrvId || targetDrvId.toUpperCase() === "ALL";
    var out = [];
    for (var i = 1; i < rows.length; i++) {
      var epoch = Number(rows[i][0]) || 0;
      var dId = String(rows[i][3] || "").trim();
      if (epoch >= cutoff && (isAll || dId.toUpperCase() === targetDrvId.toUpperCase())) {
        out.push({
          createdAt: epoch,
          timeLabel: String(rows[i][1] || ""),
          msgId: String(rows[i][2] || ""),
          driverId: dId,
          senderName: String(rows[i][4] || ""),
          vehiclePlate: String(rows[i][5] || ""),
          sender: String(rows[i][6] || "driver"),
          text: String(rows[i][7] || ""),
          photoUrl: String(rows[i][8] || "")
        });
      }
    }
    return out;
  } catch (e) {
    return [];
  }
}

function appendLineOaLogRow(sourceType, targetId, direction, messageText, statusText) {
  try {
    var ss = getAppSpreadsheet();
    var sheet = ss.getSheetByName("LINE_OA_Logs");
    if (!sheet) {
      sheet = ss.insertSheet("LINE_OA_Logs");
      sheet.appendRow(["Timestamp", "Source_Type", "Target_ID", "Direction", "Message_Text", "Status"]);
      sheet.setFrozenRows(1);
    }
    var ts = Utilities.formatDate(new Date(), "Asia/Bangkok", "dd/MM/yyyy HH:mm:ss");
    sheet.appendRow([ts, sourceType || "-", targetId || "-", direction || "OUTGOING", messageText || "", statusText || "OK"]);
  } catch (e) {}
}

function getLineOaLogsFromSheet() {
  try {
    var ss = getAppSpreadsheet();
    var sheet = ss.getSheetByName("LINE_OA_Logs");
    if (!sheet || sheet.getLastRow() <= 1) return [];
    var rows = sheet.getDataRange().getValues();
    var out = [];
    var startIdx = Math.max(1, rows.length - 100);
    for (var i = startIdx; i < rows.length; i++) {
      out.push({
        timestamp: String(rows[i][0] || ""),
        sourceType: String(rows[i][1] || ""),
        targetId: String(rows[i][2] || ""),
        direction: String(rows[i][3] || ""),
        text: String(rows[i][4] || ""),
        status: String(rows[i][5] || "")
      });
    }
    return out;
  } catch (e) {
    return [];
  }
}

function sendLineOaMessageFromAdmin(payload) {
  var token = (payload.channelToken || getSystemConfig("LINE_CHANNEL_ACCESS_TOKEN", NOTIFICATION_CONFIG.LINE_CHANNEL_ACCESS_TOKEN) || "").trim();
  var defaultTarget = (getSystemConfig("LINE_TARGET_ID", NOTIFICATION_CONFIG.LINE_TARGET_ID) || "").trim();
  var mode = payload.mode || "push"; // "push" | "broadcast"
  var toId = (payload.targetId || defaultTarget || "").trim();
  var text = (payload.text || "").toString().trim();

  if (!text) {
    return { success: false, message: "กรุณาระบุข้อความที่จะส่งเข้า LINE OA" };
  }
  if (!token) {
    appendLineOaLogRow(mode.toUpperCase(), toId || "ALL", "OUTGOING", text, "QUEUED_NO_TOKEN");
    return {
      success: false,
      needsToken: true,
      message: "ยังไม่ได้ตั้งค่า LINE_CHANNEL_ACCESS_TOKEN ในเมนู 9. ตั้งค่า & ผู้ใช้งาน (System_Config)"
    };
  }

  var apiUrl = mode === "broadcast"
    ? "https://api.line.me/v2/bot/message/broadcast"
    : "https://api.line.me/v2/bot/message/push";

  if (mode !== "broadcast" && !toId) {
    return {
      success: false,
      needsTarget: true,
      message: "ยังไม่ได้ระบุ LINE_TARGET_ID (User ID หรือ Group ID) หรือเลือกโหมด Broadcast หาผู้ติดตามทั้งหมด"
    };
  }

  var bodyObj = mode === "broadcast"
    ? { messages: [{ type: "text", text: text }] }
    : { to: toId, messages: [{ type: "text", text: text }] };

  try {
    var resp = UrlFetchApp.fetch(apiUrl, {
      method: "post",
      contentType: "application/json",
      headers: { Authorization: "Bearer " + token },
      payload: JSON.stringify(bodyObj),
      muteHttpExceptions: true
    });
    var code = resp.getResponseCode();
    var ok = code >= 200 && code < 300;
    appendLineOaLogRow(mode.toUpperCase(), mode === "broadcast" ? "BROADCAST_ALL" : toId, "OUTGOING", text, ok ? "SENT" : ("HTTP_" + code));
    return {
      success: ok,
      httpCode: code,
      message: ok ? "ส่งข้อความผ่าน LINE Official Account สำเร็จแล้ว" : ("LINE API Error (" + code + "): " + resp.getContentText())
    };
  } catch (err) {
    appendLineOaLogRow(mode.toUpperCase(), toId, "OUTGOING", text, "ERROR");
    return { success: false, message: err.toString() };
  }
}

/**
 * ฟังก์ชันตอบกลับข้อความ LINE Messaging API (Reply Message)
 */
function replyLineMessage(replyToken, channelAccessToken, textMessage) {
  if (!replyToken || !channelAccessToken) return;
  var url = "https://api.line.me/v2/bot/message/reply";
  var payload = {
    replyToken: replyToken,
    messages: [{ type: "text", text: textMessage }]
  };
  try {
    UrlFetchApp.fetch(url, {
      method: "post",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + channelAccessToken
      },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
  } catch (err) {
    Logger.log("replyLineMessage error: " + err.message);
  }
}

/**
 * ลบแถวซ้ำที่เกิดจากสัญญาณ Heartbeat (ไม่มีรูปถ่ายทั้ง 4 คอลัมน์, ไม่มีพิกัด GPS, ไม่มีหมายเหตุ, ค่าเริ่มต้น 120/80/75)
 * สามารถกดรันฟังก์ชันนี้ใน Apps Script Editor ได้ทันที (เก็บแถวผลตรวจจริงที่มีรูปหลักฐานไว้ครบ 100%)
 */
function cleanupPhantomHeartbeatRows() {
  var ss = getAppSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_LOGS);
  if (!sheet || sheet.getLastRow() <= 1) return { deleted: 0, remaining: 0 };

  var colMap = getColumnIndexMap(sheet);
  var data = sheet.getDataRange().getValues();
  var alcIdx = (colMap["Alcohol_Value"] || 9) - 1;
  var faceIdx = (colMap["Face_Photo_URL"] || 11) - 1;
  var meterIdx = (colMap["Meter_Photo_URL"] || 12) - 1;
  var gpsIdx = (colMap["GPS_Coordinates"] || 13) - 1;
  var methodIdx = (colMap["Verification_Method"] || 15) - 1;
  var remIdx = (colMap["Remarks"] || 16) - 1;
  var sysIdx = (colMap["BP_SYS"] || 17) - 1;
  var diaIdx = (colMap["BP_DIA"] || 18) - 1;
  var pulIdx = (colMap["BP_Pulse"] || 19) - 1;
  var repIdx = (colMap["Report_Card_URL"] || 23) - 1;
  var bpPhIdx = (colMap["BP_Photo_URL"] || 24) - 1;

  var deleted = 0;
  var isEmpty = function (v) {
    var s = (v === null || v === undefined) ? "" : String(v).trim();
    return s === "" || s === "-";
  };

  // ลบจากแถวล่างสุดขึ้นบนเพื่อไม่ให้ลำดับแถวเลื่อน
  for (var r = data.length - 1; r >= 1; r--) {
    var row = data[r];
    var noPhotos = isEmpty(row[faceIdx]) && isEmpty(row[meterIdx]) && isEmpty(row[repIdx]) && isEmpty(row[bpPhIdx]);
    if (noPhotos &&
        isEmpty(row[gpsIdx]) &&
        isEmpty(row[remIdx]) &&
        String(row[methodIdx] || "").trim() === "Face 1:1 Matching & AI OCR" &&
        Number(row[sysIdx]) === 120 &&
        Number(row[diaIdx]) === 80 &&
        Number(row[pulIdx]) === 75 &&
        Number(row[alcIdx] || 0) === 0) {
      sheet.deleteRow(r + 1);
      deleted++;
    }
  }
  return { deleted: deleted, remaining: Math.max(0, sheet.getLastRow() - 1) };
}
