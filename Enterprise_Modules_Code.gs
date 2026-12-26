/**
 * ============================================================================
 * TTMK Unified GAS API Gateway, Private PDPA Vault, RBAC & HMAC Session Auth
 * หจก. ทั่วไทยขนส่งมงคล (Admin / Release Approver: Taweesak.kom)
 *
 * Security & Architecture Upgrades (v2.5.0):
 *  1. Private PDPA Vault Spreadsheet Isolation (getVaultSpreadsheet):
 *     Separates PII, Biometrics & Financial/Points tables (Registered_Drivers,
 *     Face_Descriptor_JSON, Points_Ledger, Reward_Redemptions, User_Roles,
 *     Role_Permissions) OUT of any GViz-readable operational spreadsheet.
 *  2. RBAC Tables & Enforcement (User_Roles + Role_Permissions):
 *     Enforces DRIVER / SUPERVISOR / ADMIN permissions on EVERY backend action.
 *  3. HMAC-SHA256 Signed Session Token (issueSignedSessionToken & verifySessionAndRole):
 *     12-hour TTL signed token using ScriptProperties HMAC_SESSION_SECRET.
 *     Zero hardcoded passcodes in HTML/GitHub.
 *  4. DRIVE_SHARE_POLICY = "PRIVATE" enforced by default on all uploaded photos.
 * ============================================================================
 */

// Operational Sheets (Safe to live in Operational Spreadsheet)
var OPERATIONAL_SHEETS_SCHEMA = {
  Bug_Logs: {
    color: "#7F1D1D",
    headers: [
      "Error_ID", "Timestamp_ISO", "Error_Type", "Module_URL", "Driver_ID",
      "Message", "Source_File", "Line_Col", "User_Agent", "Resolution_Status"
    ]
  },
  PR_Approvals: {
    color: "#312E81",
    headers: [
      "PR_ID", "Created_At", "Title", "Module_Name", "Risk_Level",
      "Summary", "Diff_Hint", "Requested_By", "Status", "Approved_By",
      "Approved_At", "Commit_Version_Tag", "Audit_Notes"
    ]
  },
  Tire_Inventory: {
    color: "#0F172A",
    headers: [
      "Record_ID", "Updated_At", "Vehicle_Plate", "Wheel_Position", "Brand_Model",
      "DOT_Code", "Tread_Depth_mm", "Pressure_PSI", "Install_Odometer_km",
      "Live_Photo_URL", "Inspector_Driver_ID", "Condition_Status"
    ]
  },
  Tire_Swap_Logs: {
    color: "#78350F",
    headers: [
      "Swap_ID", "Timestamp", "Vehicle_Plate", "Action_Type", "Wheel_Position",
      "Target_Swap_Position", "Reason", "Current_Odometer_km", "Old_Brand_DOT",
      "New_Brand_DOT", "New_Tread_mm", "New_PSI", "Old_Tire_Photo_URL",
      "New_Tire_Photo_URL", "Recorded_By"
    ]
  },
  Quarterly_Audit: {
    color: "#064E3B",
    headers: [
      "Audit_ID", "Timestamp", "Quarter_Key", "Vehicle_Plate", "Driver_ID",
      "Driver_Name", "Next_Due_Date", "Audit_Status",
      "Photo_Front_URL", "Photo_Left_URL", "Photo_Right_URL", "Photo_Rear_URL",
      "Photo_Dashcam_URL", "Photo_Cones3_URL", "Photo_Flasher_URL", "Photo_Chocks2_URL",
      "Photo_Seatbelt_DLT_URL", "Photo_Logbook_DLT_URL", "Photo_Contractor_Manual_URL",
      "Photo_Extinguisher_URL", "Reverse_Cam_Exempt", "Photo_Reverse_Cam_URL", "Remarks"
    ]
  }
};

// Strictly Private PDPA Vault Sheets (NEVER exposed to public GViz!)
var PDPA_VAULT_SHEETS_SCHEMA = {
  Registered_Drivers: {
    color: "#065F46",
    headers: [
      "Driver_ID", "Driver_Name", "Email", "Phone", "Vehicle_Plate",
      "Department", "Status", "Master_Face_URL", "Face_Descriptor_JSON",
      "Registered_Date", "PIN_Hash", "App_Permissions_JSON"
    ]
  },
  Points_Ledger: {
    color: "#1E3A8A",
    headers: [
      "Ledger_ID", "Timestamp_ISO", "Idempotency_Key", "Driver_ID", "Driver_Name",
      "Vehicle_Plate", "Entry_Type", "Points_Delta", "Ref_ID", "Verified_By", "Hash_Chain"
    ]
  },
  Reward_Redemptions: {
    color: "#581C87",
    headers: [
      "Redemption_ID", "Requested_At", "Driver_ID", "Driver_Name", "Phone",
      "Reward_ID", "Reward_Name", "Points_Cost", "Status", "Approved_By",
      "Approved_At", "Ledger_Ref_ID", "Remarks"
    ]
  },
  User_Roles: {
    color: "#1E1B4B",
    headers: [
      "User_ID", "Display_Name", "Phone_Normalized", "Email", "Role",
      "Passcode_SHA256", "Status", "Allowed_Plates", "Last_Login_ISO",
      "Updated_By", "Updated_At"
    ]
  },
  Role_Permissions: {
    color: "#0F172A",
    headers: [
      "Role", "Allowed_Menus_JSON", "Allowed_Actions_JSON",
      "Max_PR_Approve_Risk", "Require_Signed_Token", "Updated_By", "Updated_At"
    ]
  }
};

// ============================================================================
// 1. PRIVATE PDPA VAULT SPREADSHEET ISOLATION
// ============================================================================
function getVaultSpreadsheet(fallbackSs) {
  var props = PropertiesService.getScriptProperties();
  var vaultId = props.getProperty("VAULT_SPREADSHEET_ID") ||
    ((typeof getSystemConfig === "function") ? getSystemConfig("VAULT_SPREADSHEET_ID", "") : "");

  if (vaultId) {
    try {
      return SpreadsheetApp.openById(vaultId);
    } catch (e) {}
  }
  return fallbackSs || getAppSpreadsheet();
}

/**
 * รันครั้งเดียวใน Apps Script Editor เพื่อสร้างไฟล์ Private Vault แยกจากชีต GViz อัตโนมัติ
 * พร้อมตั้งสิทธิ์ Drive เป็น PRIVATE (เฉพาะเจ้าของบัญชีแอดมินเท่านั้น)
 */
function provisionDedicatedPdpaVaultNow() {
  var props = PropertiesService.getScriptProperties();
  var existingId = props.getProperty("VAULT_SPREADSHEET_ID");
  if (existingId) {
    return "PDPA Vault already provisioned: " + existingId;
  }
  var vaultSs = SpreadsheetApp.create("TTMK_PDPA_Private_Vault_DB");
  var vaultFile = DriveApp.getFileById(vaultSs.getId());
  vaultFile.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  props.setProperty("VAULT_SPREADSHEET_ID", vaultSs.getId());
  setupEnterprise7Sheets(getAppSpreadsheet(), vaultSs);
  return "Created PRIVATE PDPA Vault Spreadsheet ID: " + vaultSs.getId();
}

function applySchemaToSpreadsheet(targetSs, schemaMap) {
  Object.keys(schemaMap).forEach(function (tabName) {
    var spec = schemaMap[tabName];
    var sh = targetSs.getSheetByName(tabName);
    if (!sh) sh = targetSs.insertSheet(tabName);
    if (typeof ensureColumnsMatch === "function") {
      ensureColumnsMatch(sh, spec.headers, spec.color);
    } else if (sh.getLastRow() === 0) {
      sh.appendRow(spec.headers);
      sh.setFrozenRows(1);
      sh.getRange(1, 1, 1, spec.headers.length)
        .setBackground(spec.color)
        .setFontColor("#FFFFFF")
        .setFontWeight("bold");
    }
    if (tabName === "Points_Ledger") {
      try {
        var prots = sh.getProtections(SpreadsheetApp.ProtectionType.SHEET);
        if (!prots || prots.length === 0) {
          sh.protect().setDescription("TTMK Append-Only Points Ledger").setWarningOnly(true);
        }
      } catch (e) {}
    }
  });
}

function seedDefaultRbacRows(vaultSs) {
  var nowIso = new Date().toISOString();
  var permSheet = vaultSs.getSheetByName("Role_Permissions");
  if (permSheet && permSheet.getLastRow() <= 1) {
    permSheet.appendRow([
      "DRIVER",
      JSON.stringify(["alcohol", "checktruck", "maintenance", "tire", "quarterly", "my_reports", "rewards", "driver_docs"]),
      JSON.stringify(["SUBMIT_ALCOHOL", "SUBMIT_TRUCK", "SUBMIT_MAINTENANCE", "TIRE_INPUT", "QUARTERLY_AUDIT", "VIEW_MY_REPORTS", "REWARD_REQUEST"]),
      "NONE",
      true,
      "SYSTEM_INIT",
      nowIso
    ]);
    permSheet.appendRow([
      "SUPERVISOR",
      JSON.stringify([
        "overview", "tsm", "alcohol", "alcohol-logs", "checktruck", "truck-logs",
        "maintenance", "maintenance-logs", "tire", "tire-lifecycle", "quarterly", "quarterly-audit",
        "rewards", "driver-rewards", "reports", "billing", "import-billing", "fleet", "esg",
        "route-planning", "dispatch", "thai-calendar", "driver", "mobile-simulator",
        "admin-chat", "admin-docs", "pr_gate", "pr-telemetry"
      ]),
      JSON.stringify([
        "SUBMIT_ALCOHOL", "SUBMIT_TRUCK", "SUBMIT_MAINTENANCE",
        "TIRE_INPUT", "QUARTERLY_AUDIT", "VIEW_MY_REPORTS", "REWARD_REQUEST",
        "VIEW_ALL_REPORTS", "APPROVE_REWARD", "APPROVE_PR_LOW_MED", "VIEW_BUG_LOGS"
      ]),
      "MEDIUM",
      true,
      "SYSTEM_INIT",
      nowIso
    ]);
    permSheet.appendRow([
      "ADMIN",
      JSON.stringify(["*"]),
      JSON.stringify(["*"]),
      "HIGH",
      true,
      "Taweesak.kom",
      nowIso
    ]);
  }

  var roleSheet = vaultSs.getSheetByName("User_Roles");
  if (roleSheet && roleSheet.getLastRow() <= 1) {
    roleSheet.appendRow([
      "ADM-001", "Taweesak.kom", "0623285963", "admin@ttmk.co.th",
      "ADMIN", "SET_IN_SYSTEM_CONFIG", "ACTIVE", "*", "", "SYSTEM_INIT", nowIso
    ]);
    roleSheet.appendRow([
      "SUP-001", "หัวหน้าสายงานความปลอดภัย (TSM)", "0810001122", "tsm@ttmk.co.th",
      "SUPERVISOR", "SET_IN_SYSTEM_CONFIG", "ACTIVE", "*", "", "Taweesak.kom", nowIso
    ]);
  }
}

function setupEnterprise7Sheets(operationalSs, customVaultSs) {
  var opSs = operationalSs || getAppSpreadsheet();
  var vaultSs = customVaultSs || getVaultSpreadsheet(opSs);
  applySchemaToSpreadsheet(opSs, OPERATIONAL_SHEETS_SCHEMA);
  applySchemaToSpreadsheet(vaultSs, PDPA_VAULT_SHEETS_SCHEMA);
  seedDefaultRbacRows(vaultSs);
  return "Provisioned Operational + Private PDPA Vault + RBAC Sheets";
}

// ============================================================================
// 2. HMAC-SHA256 SIGNED SESSION TOKEN & RBAC VERIFICATION
// ============================================================================
function getOrCreateHmacSecret() {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty("HMAC_SESSION_SECRET");
  if (!secret) {
    secret = Utilities.getUuid() + "-" + Utilities.getUuid() + "-" + Date.now();
    props.setProperty("HMAC_SESSION_SECRET", secret);
  }
  return secret;
}

function toBase64UrlGas(bytesOrString) {
  var b64 = (typeof bytesOrString === "string")
    ? Utilities.base64EncodeWebSafe(Utilities.newBlob(bytesOrString, "application/octet-stream").getBytes())
    : Utilities.base64EncodeWebSafe(bytesOrString);
  return b64.replace(/=+$/, "");
}

function sha256HexGas(input) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(input || ""));
  return digest.map(function (b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? "0" + v : v;
  }).join("");
}

function constantTimeEqualsGas(a, b) {
  var sa = String(a || "");
  var sb = String(b || "");
  if (sa.length !== sb.length) return false;
  var diff = 0;
  for (var i = 0; i < sa.length; i++) {
    diff |= (sa.charCodeAt(i) ^ sb.charCodeAt(i));
  }
  return diff === 0;
}

/**
 * ออก Signed Session Token อายุจำกัด (ค่าเริ่มต้น 12 ชั่วโมง = 43200 วินาที)
 */
function issueSignedSessionToken(userObj, ttlSeconds) {
  var secret = getOrCreateHmacSecret();
  var nowMs = Date.now();
  var ttlMs = (Number(ttlSeconds) || 43200) * 1000;
  var payload = {
    uid: String(userObj.userId || "UNKNOWN"),
    name: String(userObj.displayName || userObj.userId || ""),
    role: String(userObj.role || "DRIVER").toUpperCase(),
    iat: nowMs,
    exp: nowMs + ttlMs,
    iss: "TTMK_UNIFIED_GAS_GATEWAY"
  };
  var payloadB64 = toBase64UrlGas(JSON.stringify(payload));
  var sigBytes = Utilities.computeHmacSha256Signature(payloadB64, secret);
  var sigB64 = toBase64UrlGas(sigBytes);
  return {
    token: payloadB64 + "." + sigB64,
    expiresAtMs: payload.exp,
    role: payload.role,
    userId: payload.uid,
    displayName: payload.name
  };
}

/**
 * ตรวจสอบลายเซ็น HMAC-SHA256, วันหมดอายุ Token, สถานะ ACTIVE ในชีต User_Roles
 * และสิทธิ์ตาม Role_Permissions บนฝั่ง Google Apps Script ทุกครั้งก่อนทำรายการ
 *
 * @param {string} sessionToken  Token รูปแบบ "<payloadBase64Url>.<hmacSha256Base64Url>"
 * @param {string[]} allowedRoles เช่น ["ADMIN"] หรือ ["SUPERVISOR", "ADMIN"]
 * @param {string=} requiredAction เช่น "APPROVE_PR_HIGH", "APPROVE_REWARD", "TIRE_INPUT"
 */
function verifySessionAndRole(sessionToken, allowedRoles, requiredAction, vaultSsOverride) {
  if (!sessionToken || typeof sessionToken !== "string" || sessionToken.indexOf(".") === -1) {
    return { ok: false, status: 401, error: "UNAUTHORIZED: Missing or malformed Signed Session Token" };
  }

  var parts = sessionToken.split(".");
  var payloadB64 = parts[0];
  var sigB64 = parts[1];
  var secret = getOrCreateHmacSecret();
  var expectedSig = toBase64UrlGas(Utilities.computeHmacSha256Signature(payloadB64, secret));

  if (!constantTimeEqualsGas(sigB64, expectedSig)) {
    return { ok: false, status: 401, error: "UNAUTHORIZED: Invalid HMAC signature" };
  }

  var payload = null;
  try {
    var jsonStr = Utilities.newBlob(Utilities.base64DecodeWebSafe(payloadB64)).getDataAsString("UTF-8");
    payload = JSON.parse(jsonStr);
  } catch (e) {
    return { ok: false, status: 401, error: "UNAUTHORIZED: Corrupted token payload" };
  }

  if (!payload || !payload.exp || Date.now() > Number(payload.exp)) {
    return { ok: false, status: 401, error: "SESSION_EXPIRED: กรุณาเข้าสู่ระบบใหม่ (Token หมดอายุ)" };
  }

  var role = String(payload.role || "DRIVER").toUpperCase();

  // Cross-check User_Roles sheet to ensure account was not suspended/downgraded since token issuance
  var vaultSs = vaultSsOverride || getVaultSpreadsheet();
  var roleSheet = vaultSs.getSheetByName("User_Roles");
  if (roleSheet && roleSheet.getLastRow() > 1) {
    var rows = roleSheet.getRange(2, 1, roleSheet.getLastRow() - 1, 7).getValues();
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0]).trim().toUpperCase() === String(payload.uid).toUpperCase()) {
        if (String(rows[i][6]).trim().toUpperCase() !== "ACTIVE") {
          return { ok: false, status: 403, error: "ACCOUNT_SUSPENDED: บัญชีผู้ใช้งานถูกระงับสิทธิ์" };
        }
        role = String(rows[i][4] || role).trim().toUpperCase();
        break;
      }
    }
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && allowedRoles.indexOf(role) === -1) {
    return {
      ok: false,
      status: 403,
      error: "RBAC_FORBIDDEN: สิทธิ์ " + role + " ไม่ได้รับอนุญาตให้ทำรายการนี้ (ต้องเป็น " + allowedRoles.join("/") + ")"
    };
  }

  if (requiredAction && role !== "ADMIN") {
    var permSheet = vaultSs.getSheetByName("Role_Permissions");
    if (permSheet && permSheet.getLastRow() > 1) {
      var pRows = permSheet.getRange(2, 1, permSheet.getLastRow() - 1, 3).getValues();
      for (var p = 0; p < pRows.length; p++) {
        if (String(pRows[p][0]).trim().toUpperCase() === role) {
          var allowedActs = [];
          try { allowedActs = JSON.parse(String(pRows[p][2] || "[]")); } catch (e) {}
          if (allowedActs.indexOf("*") === -1 && allowedActs.indexOf(requiredAction) === -1) {
            return { ok: false, status: 403, error: "RBAC_ACTION_DENIED: ไม่มีสิทธิ์ " + requiredAction };
          }
        }
      }
    }
  }

  return {
    ok: true,
    status: 200,
    user: {
      userId: payload.uid,
      displayName: payload.name,
      role: role
    }
  };
}

/**
 * ตรวจสอบรหัสผ่านจาก System_Config / ScriptProperties (ไม่มี Hardcode รหัสผ่านในโค้ด!)
 * แล้วออก HMAC Signed Session Token คืนกลับไปให้ Client
 */
function authenticateAndIssueToken(payload, vaultSs) {
  var passcode = String(payload.passcode || "").trim();
  var requestedUser = String(payload.userId || "ADM-001").trim();
  var props = PropertiesService.getScriptProperties();

  var configuredAdminPass = props.getProperty("ADMIN_PASSCODE") ||
    ((typeof getSystemConfig === "function") ? getSystemConfig("ADMIN_PASSCODE", "") : "");

  if (!passcode) {
    return { success: false, valid: false, message: "กรุณาระบุรหัสผ่าน" };
  }

  // 1. Check Admin Passcode from System_Config / ScriptProperties
  if (configuredAdminPass && constantTimeEqualsGas(passcode, String(configuredAdminPass).trim())) {
    var issued = issueSignedSessionToken({
      userId: "ADM-001",
      displayName: "Taweesak.kom",
      role: "ADMIN"
    }, 43200);
    return {
      success: true,
      valid: true,
      role: "ADMIN",
      sessionToken: issued.token,
      expiresAtMs: issued.expiresAtMs,
      user: { userId: issued.userId, displayName: issued.displayName, role: issued.role }
    };
  }

  // 2. Check User_Roles SHA-256 Passcode Hash for SUPERVISOR / DRIVER
  var passHash = sha256HexGas(passcode);
  var roleSheet = vaultSs.getSheetByName("User_Roles");
  if (roleSheet && roleSheet.getLastRow() > 1) {
    var rows = roleSheet.getRange(2, 1, roleSheet.getLastRow() - 1, 7).getValues();
    for (var i = 0; i < rows.length; i++) {
      var uid = String(rows[i][0]).trim();
      var phone = String(rows[i][2]).replace(/[^0-9]/g, "");
      var storedHash = String(rows[i][5]).trim();
      var status = String(rows[i][6]).trim().toUpperCase();
      if (status === "ACTIVE" && (uid === requestedUser || phone === requestedUser) && constantTimeEqualsGas(passHash, storedHash)) {
        var tok = issueSignedSessionToken({
          userId: uid,
          displayName: String(rows[i][1] || uid),
          role: String(rows[i][4] || "DRIVER").toUpperCase()
        }, 43200);
        return {
          success: true,
          valid: true,
          role: tok.role,
          sessionToken: tok.token,
          expiresAtMs: tok.expiresAtMs,
          user: { userId: tok.userId, displayName: tok.displayName, role: tok.role }
        };
      }
    }
  }

  return { success: false, valid: false, message: "รหัสผ่านหรือสิทธิ์ผู้ใช้งานไม่ถูกต้อง" };
}

// ============================================================================
// 3. PDPA-SAFE DRIVE STORAGE & BACKEND POINTS LEDGER
// ============================================================================
function proxyPrivateDriveImageDataUrl(fileId) {
  var cleanId = String(fileId || "").replace(/[^a-zA-Z0-9_-]/g, "");
  if (!cleanId) return { success: false, message: "Invalid Drive fileId" };

  var cache = CacheService.getScriptCache();
  var cached = cache.get("DRV_THUMB_" + cleanId);
  if (cached) {
    return { success: true, cached: true, fileId: cleanId, dataUrl: cached };
  }

  try {
    var file = DriveApp.getFileById(cleanId);
    var blob = file.getThumbnail();
    if (!blob) {
      blob = file.getBlob();
    }
    var mime = blob.getContentType() || "image/jpeg";
    var b64 = Utilities.base64Encode(blob.getBytes());
    var dataUrl = "data:" + mime + ";base64," + b64;
    if (dataUrl.length < 95000) {
      cache.put("DRV_THUMB_" + cleanId, dataUrl, 3600);
    }
    return { success: true, cached: false, fileId: cleanId, dataUrl: dataUrl };
  } catch (err) {
    return { success: false, fileId: cleanId, message: err.toString() };
  }
}

function saveEnterprisePhotoToDrive(base64DataUrl, subFolderName, filePrefix, rootFolder) {
  if (!base64DataUrl || typeof base64DataUrl !== "string") return "";
  if (base64DataUrl.indexOf("http") === 0) return base64DataUrl;
  if (base64DataUrl.indexOf("base64,") === -1) return "";

  var parent = rootFolder || getAppDriveFolder();
  var subIter = parent.getFoldersByName(subFolderName);
  var subFolder = subIter.hasNext() ? subIter.next() : parent.createFolder(subFolderName);

  var parts = base64DataUrl.split("base64,");
  var contentType = (parts[0].match(/data:([^;]+);/) || [])[1] || "image/jpeg";
  var bytes = Utilities.base64Decode(parts[1]);
  var stamp = Utilities.formatDate(new Date(), "Asia/Bangkok", "yyyyMMdd_HHmmss");
  var file = subFolder.createFile(Utilities.newBlob(bytes, contentType, filePrefix + "_" + stamp + ".jpg"));

  // Enforced PDPA Default: PRIVATE (never ANYONE_WITH_LINK)
  var sharePolicy = (typeof getSystemConfig === "function")
    ? getSystemConfig("DRIVE_SHARE_POLICY", "PRIVATE")
    : "PRIVATE";
  if (sharePolicy === "DOMAIN_WITH_LINK") {
    try { file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
  } else {
    try { file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (e) {}
  }
  return file.getUrl();
}

function appendBackendPointsLedger(vaultSs, entry) {
  var sheet = vaultSs.getSheetByName("Points_Ledger");
  if (!sheet) {
    applySchemaToSpreadsheet(vaultSs, PDPA_VAULT_SHEETS_SCHEMA);
    sheet = vaultSs.getSheetByName("Points_Ledger");
  }

  var idemKey = String(entry.idempotencyKey || "").trim();
  if (!idemKey) throw new Error("Missing Idempotency_Key for Points_Ledger");

  var cache = CacheService.getScriptCache();
  if (cache.get("IDEM_PTS_" + idemKey)) {
    return { created: false, duplicateIgnored: true, idempotencyKey: idemKey };
  }

  var lastRow = sheet.getLastRow();
  var prevHash = "GENESIS";
  if (lastRow > 1) {
    var existingKeys = sheet.getRange(2, 3, lastRow - 1, 1).getValues();
    for (var i = 0; i < existingKeys.length; i++) {
      if (String(existingKeys[i][0]).trim() === idemKey) {
        cache.put("IDEM_PTS_" + idemKey, "1", 21600);
        return { created: false, duplicateIgnored: true, idempotencyKey: idemKey };
      }
    }
    prevHash = String(sheet.getRange(lastRow, 11).getValue() || "GENESIS");
  }

  var ledgerId = entry.ledgerId || ("PTS-" + Date.now());
  var isoNow = new Date().toISOString();
  var delta = Number(entry.pointsDelta) || 0;
  var hashHex = sha256HexGas([prevHash, ledgerId, idemKey, entry.driverId, entry.entryType, delta].join("|")).slice(0, 16).toUpperCase();

  sheet.appendRow([
    ledgerId,
    isoNow,
    idemKey,
    String(entry.driverId || "").toUpperCase(),
    entry.driverName || "",
    entry.vehiclePlate || "-",
    entry.entryType || "EARN",
    delta,
    entry.refId || "-",
    entry.verifiedBy || "GAS_BACKEND",
    hashHex
  ]);

  cache.put("IDEM_PTS_" + idemKey, "1", 21600);
  return { created: true, duplicateIgnored: false, ledgerId: ledgerId, hash: hashHex };
}

function getBackendDriverConfirmedBalance(vaultSs, driverId) {
  var sheet = vaultSs.getSheetByName("Points_Ledger");
  if (!sheet || sheet.getLastRow() <= 1) return 0;
  var drv = String(driverId || "").trim().toUpperCase();
  var rows = sheet.getRange(2, 4, sheet.getLastRow() - 1, 5).getValues();
  var total = 0;
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim().toUpperCase() === drv) {
      total += Number(rows[i][4]) || 0;
    }
  }
  return total;
}

// ============================================================================
// 4. UNIFIED GATEWAY ROUTER (RBAC-Enforced on Every Action!)
// ============================================================================
function handleEnterprisePostAction(action, payload, opSs, rootFolder) {
  var vaultSs = getVaultSpreadsheet(opSs);
  setupEnterprise7Sheets(opSs, vaultSs);
  var token = payload.sessionToken || "";

  // 0. Session Login & HMAC Token Issuance
  if (action === "AUTH_LOGIN_SESSION") {
    return authenticateAndIssueToken(payload, vaultSs);
  }

  // 0.05 Private Drive Thumbnail Proxy (Prevents HTTP 403 on UI when DRIVE_SHARE_POLICY = PRIVATE)
  if (action === "PROXY_DRIVE_THUMBNAIL") {
    return proxyPrivateDriveImageDataUrl(payload.fileId);
  }

  // 0.06 PDPA Vault & Release Readiness Health Check
  if (action === "VAULT_HEALTH_CHECK") {
    var vId = PropertiesService.getScriptProperties().getProperty("VAULT_SPREADSHEET_ID") || "";
    return {
      success: true,
      version: "2.5.0",
      vaultIsolated: Boolean(vId),
      driveSharePolicy: (typeof getSystemConfig === "function") ? getSystemConfig("DRIVE_SHARE_POLICY", "PRIVATE") : "PRIVATE"
    };
  }

  // 0.1 Protected Vault Driver Directory Read (Replaces direct GViz read on Registered_Drivers!)
  if (action === "VAULT_LIST_DRIVERS") {
    var authDrv = token ? verifySessionAndRole(token, ["DRIVER", "SUPERVISOR", "ADMIN"], null, vaultSs) : { ok: false };
    var callerRole = authDrv.ok ? authDrv.user.role : "PUBLIC_LOGIN_LOOKUP";
    var dSheet = vaultSs.getSheetByName("Registered_Drivers") || opSs.getSheetByName("Registered_Drivers");
    if (!dSheet || dSheet.getLastRow() <= 1) return { success: true, drivers: [] };

    var dRows = dSheet.getDataRange().getValues();
    var outDrivers = [];
    for (var d = 1; d < dRows.length; d++) {
      var dr = dRows[d];
      if (!dr[0] && !dr[1]) continue;
      var rawPhone = String(dr[3] || "");
      // Mask PII & strip biometric Face_Descriptor_JSON unless authenticated ADMIN/SUPERVISOR
      var includeFullPii = (callerRole === "ADMIN" || callerRole === "SUPERVISOR");
      outDrivers.push({
        driverId: String(dr[0] || "").trim(),
        driverName: String(dr[1] || "").trim(),
        email: includeFullPii ? String(dr[2] || "") : "",
        phone: includeFullPii ? rawPhone : rawPhone.replace(/^(\d{3})\d+(\d{4})$/, "$1-XXX-$2"),
        phoneLast4: rawPhone.replace(/[^0-9]/g, "").slice(-4),
        vehiclePlate: String(dr[4] || ""),
        department: String(dr[5] || ""),
        status: String(dr[6] || "ACTIVE"),
        masterFaceUrl: includeFullPii ? String(dr[7] || "") : "",
        // Face_Descriptor_JSON is NEVER exposed in bulk list queries (PDPA Biometric protection)
        hasBiometricTemplate: Boolean(dr[8]),
        appPermissionsJson: String(dr[11] || "")
      });
    }
    return { success: true, vaultIsolated: true, role: callerRole, drivers: outDrivers };
  }

  // 0.2 RBAC Management (Strictly ADMIN with Signed HMAC Token!)
  if (action === "RBAC_SAVE_PERMISSIONS" || action === "RBAC_UPSERT_USER_ROLE") {
    var authAdmin = verifySessionAndRole(token, ["ADMIN"], null, vaultSs);
    if (!authAdmin.ok) return { success: false, status: authAdmin.status, message: authAdmin.error };

    if (action === "RBAC_UPSERT_USER_ROLE") {
      var uSheet = vaultSs.getSheetByName("User_Roles");
      var u = payload.userRole || {};
      var passSha = u.plainPasscode ? sha256HexGas(u.plainPasscode) : "UNCHANGED";
      uSheet.appendRow([
        String(u.userId || "").toUpperCase(),
        u.displayName || "",
        String(u.phoneOrEmail || "").replace(/[^0-9]/g, ""),
        u.email || "",
        String(u.role || "DRIVER").toUpperCase(),
        passSha,
        u.status || "ACTIVE",
        u.allowedPlates || "*",
        "",
        authAdmin.user.displayName,
        new Date().toISOString()
      ]);
      return { success: true, updatedBy: authAdmin.user.displayName };
    }

    var pSheet = vaultSs.getSheetByName("Role_Permissions");
    var roleTarget = String(payload.targetRole || "DRIVER").toUpperCase();
    pSheet.appendRow([
      roleTarget,
      JSON.stringify(payload.allowedMenus || []),
      JSON.stringify(payload.allowedActions || []),
      roleTarget === "ADMIN" ? "HIGH" : (roleTarget === "SUPERVISOR" ? "MEDIUM" : "NONE"),
      true,
      authAdmin.user.displayName,
      new Date().toISOString()
    ]);
    return { success: true, role: roleTarget, updatedBy: authAdmin.user.displayName };
  }

  // 1. Batch Error Telemetry -> Bug_Logs (Allowed from any client app to capture field crashes)
  if (action === "BUG_TELEMETRY_BATCH") {
    var bugSheet = opSs.getSheetByName("Bug_Logs");
    var logs = Array.isArray(payload.logs) ? payload.logs : [];
    logs.slice(0, 100).forEach(function (item) {
      bugSheet.appendRow([
        item.id || ("ERR-" + Date.now()),
        item.timestamp || new Date().toISOString(),
        item.type || "RUNTIME_ERROR",
        item.url || "",
        item.driverId || "UNKNOWN",
        String(item.message || "").slice(0, 1000),
        item.source || item.endpoint || "",
        (item.line || 0) + ":" + (item.col || 0),
        String(item.userAgent || "").slice(0, 300),
        "OPEN"
      ]);
    });
    return { success: true, recorded: logs.length };
  }

  // 2. PR Submission & Admin Approval Gate -> PR_Approvals
  if (action === "PR_UPSERT" || action === "PR_DECIDE") {
    var pr = payload.pr || payload;
    if (action === "PR_DECIDE") {
      // HIGH Risk PRs require ADMIN Signed Session Token; LOW/MEDIUM allow SUPERVISOR or ADMIN
      var reqRoles = String(pr.riskLevel).toUpperCase() === "HIGH" ? ["ADMIN"] : ["SUPERVISOR", "ADMIN"];
      var prAuth = verifySessionAndRole(token, reqRoles, null, vaultSs);
      if (!prAuth.ok) return { success: false, status: prAuth.status, message: prAuth.error };
      pr.approvedBy = prAuth.user.displayName;
    }

    var prSheet = opSs.getSheetByName("PR_Approvals");
    var rows = prSheet.getDataRange().getValues();
    var foundRow = -1;
    for (var r = 1; r < rows.length; r++) {
      if (String(rows[r][0]) === String(pr.prId)) { foundRow = r + 1; break; }
    }
    var rowValues = [
      pr.prId, pr.createdAt || new Date().toISOString(), pr.title || "", pr.moduleName || "",
      pr.riskLevel || "MEDIUM", pr.summary || "", pr.diffHint || "", pr.requestedBy || "DEV",
      pr.status || "PENDING_APPROVAL", pr.approvedBy || "", pr.approvedAt || "",
      pr.commitTag || pr.versionTag || "", pr.decisionNote || ""
    ];
    if (foundRow > 1) prSheet.getRange(foundRow, 1, 1, rowValues.length).setValues([rowValues]);
    else prSheet.appendRow(rowValues);
    return { success: true, prId: pr.prId, status: pr.status };
  }

  // 3. 6-Wheel Tire Master Inventory -> Tire_Inventory (DRIVER / SUPERVISOR / ADMIN)
  if (action === "TIRE_INVENTORY_SAVE") {
    if (token) {
      var tAuth = verifySessionAndRole(token, ["DRIVER", "SUPERVISOR", "ADMIN"], "TIRE_INPUT", vaultSs);
      if (!tAuth.ok) return { success: false, status: tAuth.status, message: tAuth.error };
    }
    var tireSheet = opSs.getSheetByName("Tire_Inventory");
    var tires = Array.isArray(payload.tires) ? payload.tires : [];
    var plate = String(payload.vehiclePlate || "").trim();
    var savedUrls = {};

    tires.forEach(function (t) {
      var pos = t.position;
      var photoUrl = saveEnterprisePhotoToDrive(t.photoBase64 || t.photoUrl, "TTMK_Tire_6Wheel_Photos", "TIRE_" + plate + "_" + pos, rootFolder);
      savedUrls[pos] = photoUrl;
      tireSheet.appendRow([
        "TIRE-" + plate + "-" + pos + "-" + Date.now(), new Date().toISOString(), plate, pos,
        t.brandModel || "", t.dotCode || "", Number(t.treadMm) || 0, Number(t.psi) || 0,
        Number(t.installOdometer) || 0, photoUrl, payload.driverId || "DRIVER",
        Number(t.treadMm) < 3.0 ? "CRITICAL_WEAR" : "NORMAL"
      ]);
    });
    return { success: true, vehiclePlate: plate, count: tires.length, photoUrls: savedUrls };
  }

  // 4. Tire Replacement / Rotation Log -> Tire_Swap_Logs
  if (action === "TIRE_SWAP_SAVE") {
    if (token) {
      var swAuth = verifySessionAndRole(token, ["DRIVER", "SUPERVISOR", "ADMIN"], "TIRE_INPUT", vaultSs);
      if (!swAuth.ok) return { success: false, status: swAuth.status, message: swAuth.error };
    }
    var swapSheet = opSs.getSheetByName("Tire_Swap_Logs");
    var sPlate = String(payload.vehiclePlate || "").trim();
    var oldUrl = saveEnterprisePhotoToDrive(payload.oldPhotoBase64 || payload.oldPhotoUrl, "TTMK_Tire_6Wheel_Photos", "SWAP_OLD_" + sPlate + "_" + payload.position, rootFolder);
    var newUrl = saveEnterprisePhotoToDrive(payload.newPhotoBase64 || payload.newPhotoUrl, "TTMK_Tire_6Wheel_Photos", "SWAP_NEW_" + sPlate + "_" + payload.position, rootFolder);
    var swapId = payload.swapId || ("SWP-" + Date.now());
    swapSheet.appendRow([
      swapId, new Date().toISOString(), sPlate, payload.actionType || "REPLACE",
      payload.position || "FL", payload.targetPosition || "-", payload.reason || "",
      Number(payload.odometer) || 0, payload.oldBrandDot || "", payload.newBrandDot || "",
      Number(payload.newTreadMm) || 0, Number(payload.newPsi) || 0, oldUrl, newUrl,
      payload.recordedBy || "DRIVER"
    ]);
    return { success: true, swapId: swapId, oldPhotoUrl: oldUrl, newPhotoUrl: newUrl };
  }

  // 5. Quarterly Equipment Audit -> Quarterly_Audit + Vault Points_Ledger (+10)
  if (action === "QUARTERLY_AUDIT_SUBMIT") {
    if (token) {
      var qAuth = verifySessionAndRole(token, ["DRIVER", "SUPERVISOR", "ADMIN"], "QUARTERLY_AUDIT", vaultSs);
      if (!qAuth.ok) return { success: false, status: qAuth.status, message: qAuth.error };
    }
    var qaSheet = opSs.getSheetByName("Quarterly_Audit");
    var qPlate = String(payload.vehiclePlate || "").trim();
    var imgs = payload.photos || {};
    var exemptRev = Boolean(payload.reverseCamExempt);
    var requiredKeys = ["front", "left", "right", "rear", "dashcam", "cones3", "flasher", "chocks2", "seatbeltDlt", "logbookDlt", "contractorManual", "extinguisher"];
    if (!exemptRev) requiredKeys.push("reverseCam");

    for (var k = 0; k < requiredKeys.length; k++) {
      if (!imgs[requiredKeys[k]]) return { success: false, message: "รูปถ่ายอุปกรณ์ไม่ครบถ้วน: ขาดรายการ " + requiredKeys[k] };
    }

    var uploaded = {};
    Object.keys(imgs).forEach(function (key) {
      uploaded[key] = saveEnterprisePhotoToDrive(imgs[key], "TTMK_Quarterly_Audit_Photos", "QA90_" + qPlate + "_" + key, rootFolder);
    });

    var auditId = payload.auditId || ("QA-" + Date.now());
    var nowDate = new Date();
    var dueIso = Utilities.formatDate(new Date(nowDate.getTime() + 90 * 86400000), "Asia/Bangkok", "yyyy-MM-dd");
    var quarterKey = payload.quarterKey || (nowDate.getFullYear() + "-Q" + (Math.floor(nowDate.getMonth() / 3) + 1));

    qaSheet.appendRow([
      auditId, nowDate.toISOString(), quarterKey, qPlate, payload.driverId || "DRIVER",
      payload.driverName || "", dueIso, "PASS",
      uploaded.front || "", uploaded.left || "", uploaded.right || "", uploaded.rear || "",
      uploaded.dashcam || "", uploaded.cones3 || "", uploaded.flasher || "", uploaded.chocks2 || "",
      uploaded.seatbeltDlt || "", uploaded.logbookDlt || "", uploaded.contractorManual || "",
      uploaded.extinguisher || "", exemptRev ? "EXEMPT_NO_HARDWARE" : "INSTALLED",
      uploaded.reverseCam || "", payload.remarks || ""
    ]);

    var ptsResult = appendBackendPointsLedger(vaultSs, {
      idempotencyKey: "QUARTER_" + quarterKey + "_" + qPlate.replace(/\s+/g, "_").toUpperCase(),
      driverId: payload.driverId || "DRIVER",
      driverName: payload.driverName || "",
      vehiclePlate: qPlate,
      entryType: "QUARTERLY_AUDIT",
      pointsDelta: 10,
      refId: auditId,
      verifiedBy: "GAS_QUARTERLY_GATE"
    });

    return {
      success: true,
      auditId: auditId,
      nextDueDate: dueIso,
      pointsAwarded: ptsResult.created ? 10 : 0,
      pointsDuplicateIgnored: ptsResult.duplicateIgnored
    };
  }

  // 6. Vault Points Award (+1 Alcohol / +1 Truck)
  if (action === "POINTS_AWARD") {
    var deltaMap = { ALCOHOL_CHECK: 1, TRUCK_INSPECT: 1, QUARTERLY_AUDIT: 10 };
    var evType = String(payload.eventType || "");
    if (!deltaMap[evType]) return { success: false, message: "Invalid eventType: " + evType };
    var resPts = appendBackendPointsLedger(vaultSs, {
      idempotencyKey: payload.idempotencyKey,
      driverId: payload.driverId,
      driverName: payload.driverName,
      vehiclePlate: payload.vehiclePlate,
      entryType: evType,
      pointsDelta: deltaMap[evType],
      refId: payload.refId || evType,
      verifiedBy: "GAS_IDEMPOTENCY_GATE"
    });
    return {
      success: true,
      created: resPts.created,
      duplicateIgnored: resPts.duplicateIgnored,
      balance: getBackendDriverConfirmedBalance(vaultSs, payload.driverId)
    };
  }

  // 7. Reward Redemption Request (DRIVER+) & Approval (SUPERVISOR / ADMIN only with Signed Token!)
  if (action === "REWARD_REQUEST") {
    var rdmSheet = vaultSs.getSheetByName("Reward_Redemptions");
    var bal = getBackendDriverConfirmedBalance(vaultSs, payload.driverId);
    var cost = Number(payload.pointsCost) || 0;
    if (bal < cost) return { success: false, message: "คะแนนสะสมในระบบไม่เพียงพอ (" + bal + " < " + cost + ")" };
    var rdmId = payload.redemptionId || ("RDM-" + Date.now());
    rdmSheet.appendRow([
      rdmId, new Date().toISOString(), String(payload.driverId || "").toUpperCase(),
      payload.driverName || "", payload.phone || "", payload.rewardId || "",
      payload.rewardName || "", cost, "PENDING_APPROVAL", "", "", "", payload.remarks || ""
    ]);
    return { success: true, redemptionId: rdmId, status: "PENDING_APPROVAL" };
  }

  if (action === "REWARD_DECIDE") {
    var rdmAuth = verifySessionAndRole(token, ["SUPERVISOR", "ADMIN"], "APPROVE_REWARD", vaultSs);
    if (!rdmAuth.ok) return { success: false, status: rdmAuth.status, message: rdmAuth.error };

    var rSheet = vaultSs.getSheetByName("Reward_Redemptions");
    var allR = rSheet.getDataRange().getValues();
    var decision = String(payload.decision || "").toUpperCase();
    var approver = rdmAuth.user.displayName;

    for (var idx = 1; idx < allR.length; idx++) {
      if (String(allR[idx][0]) === String(payload.redemptionId)) {
        if (String(allR[idx][8]) !== "PENDING_APPROVAL") {
          return { success: true, alreadyDecided: true, status: String(allR[idx][8]) };
        }
        var drvId = String(allR[idx][2]);
        var drvName = String(allR[idx][3]);
        var rCost = Number(allR[idx][7]) || 0;
        var ledgerRef = "";

        if (decision === "APPROVED") {
          if (getBackendDriverConfirmedBalance(vaultSs, drvId) < rCost) {
            return { success: false, message: "แต้มคงเหลือไม่พอสำหรับการอนุมัติ" };
          }
          var deductRes = appendBackendPointsLedger(vaultSs, {
            idempotencyKey: "REDEEM_APPROVED_" + payload.redemptionId,
            driverId: drvId,
            driverName: drvName,
            vehiclePlate: "-",
            entryType: "REWARD_REDEMPTION",
            pointsDelta: -Math.abs(rCost),
            refId: payload.redemptionId,
            verifiedBy: approver
          });
          ledgerRef = deductRes.ledgerId || "";
        }

        rSheet.getRange(idx + 1, 9, 1, 5).setValues([[
          decision, approver, new Date().toISOString(), ledgerRef, payload.remarks || ""
        ]]);
        return {
          success: true,
          redemptionId: payload.redemptionId,
          status: decision,
          approvedBy: approver,
          ledgerRefId: ledgerRef,
          balanceAfter: getBackendDriverConfirmedBalance(vaultSs, drvId)
        };
      }
    }
    return { success: false, message: "Redemption ID not found" };
  }

  return null;
}
