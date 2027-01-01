/**
 * ============================================================================
 * TTMK Enterprise RBAC Permission Guard, Signed Session Manager &
 * Zero-Reinstall OTA Web/PWA Bundle Updater (ttmk-rbac-updater.js)
 * หจก. ทั่วไทยขนส่งมงคล | TTMK-Control-Center & TTMK-Mobile
 * ============================================================================
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    const api = factory(root);
    root.TTMK_GUARD = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function (root) {
  'use strict';

  const CURRENT_VERSION = '2.5.8';
  const STORAGE_SESSION_KEY = 'TTMK_SIGNED_SESSION_V1';
  const STORAGE_ROLE_PERMS_KEY = 'TTMK_ROLE_PERMISSIONS_V1';
  const STORAGE_USER_ROLES_KEY = 'TTMK_USER_ROLES_V1';

  // Pure FIPS 180-4 SHA-256 Hex (Node + Browser + WebView synchronous parity with GAS sha256HexGas)
  function sha256Hex(asciiInput) {
    const str = String(asciiInput ?? '');
    if (typeof module === 'object' && module.exports) {
      try {
        return require('crypto').createHash('sha256').update(str, 'utf8').digest('hex');
      } catch (_) {}
    }
    const utf8 = unescape(encodeURIComponent(str));
    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const msgLen = utf8.length;
    const bitLenHi = Math.floor((msgLen * 8) / 0x100000000);
    const bitLenLo = (msgLen * 8) >>> 0;
    const totalWords = (((msgLen + 9 + 63) >> 6) << 4);
    const words = new Array(totalWords).fill(0);
    for (let i = 0; i < msgLen; i++) {
      words[i >> 2] |= (utf8.charCodeAt(i) & 0xff) << (24 - (i % 4) * 8);
    }
    words[msgLen >> 2] |= 0x80 << (24 - (msgLen % 4) * 8);
    words[totalWords - 2] = bitLenHi;
    words[totalWords - 1] = bitLenLo;

    const rotr = (n, x) => (x >>> n) | (x << (32 - n));
    const W = new Array(64);
    for (let offset = 0; offset < totalWords; offset += 16) {
      for (let t = 0; t < 16; t++) W[t] = words[offset + t] | 0;
      for (let t = 16; t < 64; t++) {
        const s0 = rotr(7, W[t - 15]) ^ rotr(18, W[t - 15]) ^ (W[t - 15] >>> 3);
        const s1 = rotr(17, W[t - 2]) ^ rotr(19, W[t - 2]) ^ (W[t - 2] >>> 10);
        W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let t = 0; t < 64; t++) {
        const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[t] + W[t]) | 0;
        const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + temp1) | 0;
        d = c; c = b; b = a; a = (temp1 + temp2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
  }

  function constantTimeHexEq(a, b) {
    const sa = String(a || '');
    const sb = String(b || '');
    if (!sa || sa.length !== sb.length) return false;
    let diff = 0;
    for (let i = 0; i < sa.length; i++) diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
    return diff === 0;
  }

  function normalizeLoginPhone(raw) {
    let d = String(raw || '').replace(/[^0-9]/g, '');
    if (!d) return '';
    if (d.length === 11 && d.startsWith('66')) d = '0' + d.slice(2);
    else if (d.length === 9 && /^[689]/.test(d)) d = '0' + d;
    return d;
  }

  const mem = {};
  const store = (function () {
    try {
      if (root && root.localStorage && typeof root.localStorage.getItem === 'function') {
        return root.localStorage;
      }
    } catch (_) {}
    return {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null),
      setItem: (k, v) => { mem[k] = String(v); },
      removeItem: (k) => { delete mem[k]; }
    };
  })();

  // Default Role -> Menu ACL Matrix (Customizable by ADMIN in Role_Permissions)
  const DEFAULT_MENU_ACL = {
    DRIVER: [
      'alcohol', 'checktruck', 'maintenance', 'tire', 'tire-lifecycle',
      'quarterly', 'quarterly-audit', 'my_reports', 'rewards', 'driver-rewards',
      'dispatch', 'thai-calendar', 'driver', 'driver_docs'
    ],
    SUPERVISOR: [
      'overview', 'tsm', 'alcohol', 'alcohol-logs', 'checktruck', 'truck-logs',
      'maintenance', 'maintenance-logs', 'tire', 'tire-lifecycle', 'quarterly', 'quarterly-audit',
      'rewards', 'driver-rewards', 'reports', 'billing', 'import-billing', 'fleet', 'esg',
      'route-planning', 'dispatch', 'thai-calendar', 'driver', 'mobile-simulator',
      'admin-docs', 'pr-telemetry'
    ],
    ADMIN: ['*']
  };

  // Default Role -> Action ACL Matrix (Enforced both in UI and GAS Backend)
  const DEFAULT_ACTION_ACL = {
    DRIVER: [
      'SUBMIT_ALCOHOL', 'SUBMIT_TRUCK', 'SUBMIT_MAINTENANCE',
      'TIRE_INPUT', 'QUARTERLY_AUDIT', 'VIEW_MY_REPORTS', 'REWARD_REQUEST'
    ],
    SUPERVISOR: [
      'SUBMIT_ALCOHOL', 'SUBMIT_TRUCK', 'SUBMIT_MAINTENANCE',
      'TIRE_INPUT', 'QUARTERLY_AUDIT', 'VIEW_MY_REPORTS', 'REWARD_REQUEST',
      'VIEW_ALL_REPORTS', 'APPROVE_REWARD', 'APPROVE_PR_LOW_MED', 'VIEW_BUG_LOGS'
    ],
    ADMIN: ['*']
  };

  const DEFAULT_USER_ROLES = [
    { userId: 'ADM-001', displayName: 'Taweesak.kom', phoneOrEmail: '062-3285963', role: 'ADMIN', department: 'ผู้บริหาร / TSM Admin', status: 'ACTIVE', updatedBy: 'SYSTEM' },
    { userId: 'SUP-001', displayName: 'หัวหน้าสายงานความปลอดภัย (TSM)', phoneOrEmail: '081-000-1122', role: 'SUPERVISOR', department: 'ควบคุมการเดินรถ & TSM', status: 'ACTIVE', updatedBy: 'Taweesak.kom' },
    { userId: 'DRV-001', displayName: 'วิทวัส สอนพรม', phoneOrEmail: '061-463-2533', role: 'DRIVER', department: 'พขร. รถ 6 ล้อ EV (72-8297)', status: 'ACTIVE', updatedBy: 'Taweesak.kom' },
    { userId: 'DRV-003', displayName: 'ดุรงค์ฤทธิ์ ล้ำเลิศ', phoneOrEmail: '082-609-4148', role: 'DRIVER', department: 'พขร. รถ 6 ล้อดีเซล (72-1979)', status: 'ACTIVE', updatedBy: 'Taweesak.kom' },
    { userId: 'DRV-005', displayName: 'สุรเดช พรายแก้ว', phoneOrEmail: '095-468-8079', role: 'DRIVER', department: 'พขร. รถ 6 ล้อดีเซล (73-1366)', status: 'ACTIVE', updatedBy: 'Taweesak.kom' }
  ];

  // Map Control Center tab IDs to canonical RBAC menu keys
  const TAB_TO_MENU_KEY = {
    'overview': 'overview',
    'tsm': 'tsm',
    'alcohol-logs': 'reports',
    'truck-logs': 'reports',
    'maintenance-logs': 'reports',
    'tire-lifecycle': 'tire',
    'quarterly-audit': 'quarterly',
    'billing': 'billing',
    'import-billing': 'billing',
    'fleet': 'fleet',
    'esg': 'esg',
    'route-planning': 'route-planning',
    'dispatch': 'dispatch',
    'thai-calendar': 'thai-calendar',
    'driver': 'driver',
    'mobile-simulator': 'mobile-simulator',
    'admin-docs': 'admin-docs',
    'driver-rewards': 'rewards',
    'pr-telemetry': 'pr_gate',
    'settings': 'system_config',
    'user-permissions': 'user_permissions'
  };

  function getCustomRolePermissions() {
    try {
      const raw = store.getItem(STORAGE_ROLE_PERMS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.menus && parsed.actions) return parsed;
      }
    } catch (_) {}
    return {
      menus: JSON.parse(JSON.stringify(DEFAULT_MENU_ACL)),
      actions: JSON.parse(JSON.stringify(DEFAULT_ACTION_ACL))
    };
  }

  function saveCustomRolePermissions(permsObj) {
    store.setItem(STORAGE_ROLE_PERMS_KEY, JSON.stringify(permsObj));
  }

  function getUserRolesDirectory() {
    try {
      const raw = store.getItem(STORAGE_USER_ROLES_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr) && arr.length > 0) return arr;
      }
    } catch (_) {}
    store.setItem(STORAGE_USER_ROLES_KEY, JSON.stringify(DEFAULT_USER_ROLES));
    return DEFAULT_USER_ROLES.slice();
  }

  function generateNextRoleUserId(role, existingList) {
    const r = String(role || 'ADMIN').toUpperCase();
    const prefix = r === 'ADMIN' ? 'ADM-' : (r === 'SUPERVISOR' ? 'SUP-' : 'DRV-');
    const used = new Set((existingList || []).map((u) => String(u.userId || '').toUpperCase()));
    let n = 1;
    while (used.has(`${prefix}${String(n).padStart(3, '0')}`)) n++;
    return `${prefix}${String(n).padStart(3, '0')}`;
  }

  function upsertUserRole(entry, actorRole = 'ADMIN') {
    if (String(actorRole).toUpperCase() !== 'ADMIN') {
      throw new Error('RBAC_FORBIDDEN: เฉพาะ ADMIN เท่านั้นที่เพิ่มหรือแก้ไขบัญชีผู้ใช้งานได้');
    }
    const list = getUserRolesDirectory();
    const role = ['DRIVER', 'SUPERVISOR', 'ADMIN'].includes(String(entry.role).toUpperCase())
      ? String(entry.role).toUpperCase()
      : 'SUPERVISOR';
    const uid = String(entry.userId || '').trim().toUpperCase() || generateNextRoleUserId(role, list);
    const displayName = String(entry.displayName || '').trim();
    if (!displayName) throw new Error('กรุณาระบุชื่อ-นามสกุลผู้ใช้งาน');

    const idx = list.findIndex((u) => String(u.userId || '').toUpperCase() === uid);
    const prev = idx >= 0 ? list[idx] : null;

    const rawUsername = String(entry.username !== undefined ? entry.username : (prev && prev.username) || uid.toLowerCase())
      .trim()
      .toLowerCase();
    // Prevent duplicate username across different User_IDs
    if (rawUsername) {
      const conflict = list.find((u) => String(u.userId || '').toUpperCase() !== uid && String(u.username || '').toLowerCase() === rawUsername);
      if (conflict) {
        throw new Error(`ชื่อผู้ใช้ (Username) "${rawUsername}" ถูกใช้โดย ${conflict.displayName} (${conflict.userId}) แล้ว`);
      }
    }

    const phoneOrEmail = String(entry.phoneOrEmail !== undefined ? entry.phoneOrEmail : (prev && prev.phoneOrEmail) || '-').trim() || '-';
    const emailVal = String(entry.email || (phoneOrEmail.includes('@') ? phoneOrEmail : (prev && prev.email) || '')).trim().toLowerCase();
    const phoneNorm = normalizeLoginPhone(entry.phone || (!phoneOrEmail.includes('@') ? phoneOrEmail : (prev && prev.phoneNormalized) || ''));

    const plainPass = String(entry.plainPasscode || '').trim();
    if (!prev && !plainPass && !entry.passcodeSha256 && entry.requirePasscode) {
      throw new Error('กรุณากำหนดรหัสผ่านสำหรับเข้าสู่ระบบ (อย่างน้อย 4 ตัวอักษร)');
    }
    if (plainPass && plainPass.length < 4) {
      throw new Error('รหัสผ่านต้องมีความยาวอย่างน้อย 4 ตัวอักษร');
    }

    const passcodeSha256 = plainPass
      ? sha256Hex(plainPass)
      : (entry.passcodeSha256 || (prev && prev.passcodeSha256) || '');

    // Prevent suspending Primary Owner ADM-001
    let status = String(entry.status || (prev && prev.status) || 'ACTIVE').toUpperCase();
    if (uid === 'ADM-001') status = 'ACTIVE';

    const defaultDept = role === 'ADMIN'
      ? 'ผู้ดูแลระบบ / ช่วยติดตามงานศูนย์ควบคุม'
      : (role === 'SUPERVISOR' ? 'หัวหน้างาน TSM / ติดตามผลตรวจรายวัน' : 'แผนกขนส่ง');

    const record = {
      userId: uid,
      username: rawUsername || uid.toLowerCase(),
      displayName,
      phoneOrEmail,
      phoneNormalized: phoneNorm,
      email: emailVal,
      role: uid === 'ADM-001' ? 'ADMIN' : role,
      department: String(entry.department || (prev && prev.department) || defaultDept).trim(),
      status: status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
      passcodeSha256,
      hasLoginPasscode: Boolean(passcodeSha256 && passcodeSha256.length === 64),
      lastLoginAt: (prev && prev.lastLoginAt) || entry.lastLoginAt || '',
      updatedBy: entry.updatedBy || 'Taweesak.kom',
      updatedAt: new Date().toISOString()
    };
    if (idx >= 0) list[idx] = record;
    else list.push(record);
    store.setItem(STORAGE_USER_ROLES_KEY, JSON.stringify(list));
    return list;
  }

  function deleteUserRole(userId, actorRole = 'ADMIN') {
    if (String(actorRole).toUpperCase() !== 'ADMIN') {
      throw new Error('RBAC_FORBIDDEN: เฉพาะ ADMIN เท่านั้นที่ลบบัญชีผู้ใช้งานได้');
    }
    const uid = String(userId || '').trim().toUpperCase();
    if (uid === 'ADM-001') {
      throw new Error('ไม่สามารถลบบัญชีผู้ดูแลระบบหลัก (ADM-001 • Taweesak.kom) ได้');
    }
    const list = getUserRolesDirectory();
    const next = list.filter((u) => String(u.userId || '').toUpperCase() !== uid);
    if (next.length === list.length) throw new Error('ไม่พบบัญชีผู้ใช้งานที่ต้องการลบ');
    store.setItem(STORAGE_USER_ROLES_KEY, JSON.stringify(next));
    return next;
  }

  function setUserRoleStatus(userId, nextStatus, actorRole = 'ADMIN') {
    if (String(actorRole).toUpperCase() !== 'ADMIN') {
      throw new Error('RBAC_FORBIDDEN: เฉพาะ ADMIN เท่านั้นที่เปลี่ยนสถานะบัญชีได้');
    }
    const uid = String(userId || '').trim().toUpperCase();
    if (uid === 'ADM-001' && String(nextStatus).toUpperCase() !== 'ACTIVE') {
      throw new Error('ไม่สามารถระงับสิทธิ์บัญชีผู้ดูแลระบบหลัก (ADM-001) ได้');
    }
    const list = getUserRolesDirectory();
    const target = list.find((u) => String(u.userId || '').toUpperCase() === uid);
    if (!target) throw new Error('ไม่พบบัญชีผู้ใช้งาน');
    target.status = String(nextStatus).toUpperCase() === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE';
    target.updatedAt = new Date().toISOString();
    store.setItem(STORAGE_USER_ROLES_KEY, JSON.stringify(list));
    return target;
  }

  function authenticateLocalUser({ identifier, passcode }) {
    const idRaw = String(identifier || '').trim();
    const passRaw = String(passcode || '').trim();
    if (!idRaw || !passRaw) {
      return { ok: false, message: 'กรุณากรอกชื่อผู้ใช้ (Username / รหัสผู้ใช้ / เบอร์โทร) และรหัสผ่าน' };
    }
    const idLower = idRaw.toLowerCase();
    const idUpper = idRaw.toUpperCase();
    const phoneQuery = normalizeLoginPhone(idRaw);
    const list = getUserRolesDirectory();

    const matched = list.find((u) => {
      const uid = String(u.userId || '').trim().toUpperCase();
      const uname = String(u.username || '').trim().toLowerCase();
      const em = String(u.email || '').trim().toLowerCase();
      const poe = String(u.phoneOrEmail || '').trim().toLowerCase();
      const ph = normalizeLoginPhone(u.phoneNormalized || u.phoneOrEmail || '');
      if (uid === idUpper) return true;
      if (uname && uname === idLower) return true;
      if (em && em === idLower) return true;
      if (poe && poe !== '-' && poe === idLower) return true;
      if (phoneQuery && phoneQuery.length >= 9 && ph && ph === phoneQuery) return true;
      return false;
    });

    if (!matched) {
      return { ok: false, code: 'USER_NOT_FOUND', message: 'ไม่พบบัญชีผู้ใช้งานนี้ในระบบ' };
    }
    if (String(matched.status || 'ACTIVE').toUpperCase() !== 'ACTIVE') {
      return { ok: false, code: 'ACCOUNT_SUSPENDED', message: `บัญชี ${matched.displayName} (${matched.userId}) ถูกระงับสิทธิ์ชั่วคราว` };
    }
    if (!matched.passcodeSha256 || matched.passcodeSha256.length !== 64) {
      return {
        ok: false,
        code: 'NO_LOCAL_PASSCODE',
        user: matched,
        message: `บัญชี ${matched.displayName} (${matched.userId}) ยังไม่ได้ตั้งรหัสผ่านในเครื่อง กรุณาตั้งรหัสผ่านในหน้า 9.2 หรือตรวจสอบผ่าน GAS`
      };
    }

    const candidateHash = sha256Hex(passRaw);
    if (!constantTimeHexEq(candidateHash, matched.passcodeSha256)) {
      return { ok: false, code: 'INVALID_PASSCODE', message: 'รหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง' };
    }

    const nowIso = new Date().toISOString();
    matched.lastLoginAt = nowIso;
    store.setItem(STORAGE_USER_ROLES_KEY, JSON.stringify(list));

    const sess = setActiveSession({
      userId: matched.userId,
      username: matched.username || matched.userId.toLowerCase(),
      displayName: matched.displayName,
      role: matched.role,
      department: matched.department || '',
      signed: false,
      loginMethod: 'USER_ROLES_AUTH',
      token: ''
    });

    return { ok: true, user: matched, session: sess };
  }

  function syncRemoteUserRoles(remoteUsers) {
    if (!Array.isArray(remoteUsers) || remoteUsers.length === 0) return getUserRolesDirectory();
    const localList = getUserRolesDirectory();
    const byId = new Map(localList.map((u) => [String(u.userId || '').toUpperCase(), u]));

    remoteUsers.forEach((ru) => {
      const uid = String(ru.userId || '').trim().toUpperCase();
      if (!uid) return;
      const prev = byId.get(uid) || {};
      const incomingHash = (ru.passcodeSha256 && String(ru.passcodeSha256).length === 64)
        ? String(ru.passcodeSha256)
        : (prev.passcodeSha256 || '');
      byId.set(uid, {
        userId: uid,
        username: String(ru.username || prev.username || uid.toLowerCase()).trim().toLowerCase(),
        displayName: String(ru.displayName || prev.displayName || uid).trim(),
        phoneOrEmail: String(ru.phoneOrEmail || ru.phone || ru.email || prev.phoneOrEmail || '-').trim(),
        phoneNormalized: normalizeLoginPhone(ru.phoneNormalized || ru.phone || prev.phoneNormalized || ''),
        email: String(ru.email || prev.email || '').trim().toLowerCase(),
        role: ['DRIVER', 'SUPERVISOR', 'ADMIN'].includes(String(ru.role || prev.role).toUpperCase())
          ? String(ru.role || prev.role).toUpperCase()
          : 'SUPERVISOR',
        department: String(ru.department || prev.department || 'ทีมติดตามงานศูนย์ควบคุม').trim(),
        status: String(ru.status || prev.status || 'ACTIVE').toUpperCase() === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
        passcodeSha256: incomingHash,
        hasLoginPasscode: Boolean(incomingHash.length === 64 || ru.hasLoginPasscode),
        lastLoginAt: String(ru.lastLoginAt || prev.lastLoginAt || ''),
        updatedBy: String(ru.updatedBy || prev.updatedBy || 'CLOUD_SYNC'),
        updatedAt: String(ru.updatedAt || prev.updatedAt || '')
      });
    });

    const merged = Array.from(byId.values());
    store.setItem(STORAGE_USER_ROLES_KEY, JSON.stringify(merged));
    return merged;
  }

  function canAccess(role, menuKey) {
    const normRole = String(role || 'DRIVER').toUpperCase();
    const key = String(menuKey || '').toLowerCase();
    const perms = getCustomRolePermissions();
    const allowed = (perms.menus[normRole] || []).map((x) => String(x).toLowerCase());
    if (allowed.includes('*')) return true;

    // Hard safety guardrails matching spec table even if custom matrix is edited
    if (normRole === 'DRIVER' && ['pr_gate', 'pr-telemetry', 'bug_logs', 'system_config', 'settings', 'user_permissions', 'user-permissions'].includes(key)) {
      return false;
    }
    if (normRole === 'SUPERVISOR' && ['system_config', 'settings', 'user_permissions', 'user-permissions'].includes(key)) {
      return false;
    }
    return allowed.includes(key);
  }

  function canPerformAction(role, actionKey, context = {}) {
    const normRole = String(role || 'DRIVER').toUpperCase();
    const act = String(actionKey || '').toUpperCase();
    if (normRole === 'ADMIN') return true;

    // High-Risk PR Approval & System_Config & RBAC Management are strictly ADMIN-only
    if (act === 'APPROVE_PR' && String(context.riskLevel || '').toUpperCase() === 'HIGH') {
      return false;
    }
    if (['APPROVE_PR_HIGH', 'EDIT_SYSTEM_CONFIG', 'MANAGE_RBAC', 'MANAGE_DRIVE_POLICY'].includes(act)) {
      return false;
    }
    if (normRole === 'SUPERVISOR' && act === 'APPROVE_PR') {
      return ['LOW', 'MEDIUM'].includes(String(context.riskLevel || 'LOW').toUpperCase());
    }

    const perms = getCustomRolePermissions();
    const allowed = (perms.actions[normRole] || []).map((x) => String(x).toUpperCase());
    return allowed.includes('*') || allowed.includes(act);
  }

  function toggleRoleMenuPermission(targetRole, menuKey, enabled, actorRole = 'ADMIN') {
    if (String(actorRole).toUpperCase() !== 'ADMIN') {
      throw new Error('RBAC_FORBIDDEN: เฉพาะ ADMIN เท่านั้นที่ตั้งค่า Role_Permissions ได้');
    }
    const r = String(targetRole).toUpperCase();
    if (r === 'ADMIN') return getCustomRolePermissions();
    const perms = getCustomRolePermissions();
    const list = new Set((perms.menus[r] || []).map((x) => String(x).toLowerCase()));
    const k = String(menuKey).toLowerCase();
    if (enabled) list.add(k);
    else list.delete(k);
    perms.menus[r] = Array.from(list);
    saveCustomRolePermissions(perms);
    return perms;
  }

  // ==========================================================================
  // SIGNED SESSION TOKEN MANAGEMENT (Client Store + Node/GAS HMAC Parity)
  // ==========================================================================
  function decodeTokenPayload(token) {
    if (!token || typeof token !== 'string' || !token.includes('.')) return null;
    try {
      const b64 = token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
      const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
      const jsonStr = typeof atob === 'function'
        ? decodeURIComponent(escape(atob(padded)))
        : Buffer.from(padded, 'base64').toString('utf8');
      return JSON.parse(jsonStr);
    } catch (_) {
      return null;
    }
  }

  function getActiveSession() {
    try {
      const raw = store.getItem(STORAGE_SESSION_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        if (s && s.exp && Date.now() > Number(s.exp)) {
          store.removeItem(STORAGE_SESSION_KEY);
          return { userId: 'DRV-GUEST', displayName: 'โหมดจำกัดสิทธิ์ (Session หมดอายุ)', role: 'DRIVER', signed: false, token: '' };
        }
        if (s && s.role) return s;
      }
    } catch (_) {}
    // Default Control Center preview role (until locked or switched); write actions to GAS require real signed token
    return {
      userId: 'ADM-001',
      displayName: 'Taweesak.kom',
      role: 'ADMIN',
      signed: false,
      token: ''
    };
  }

  function setActiveSession(sessionObj) {
    const norm = {
      userId: sessionObj.userId || 'ADM-001',
      username: sessionObj.username || String(sessionObj.userId || 'adm-001').toLowerCase(),
      displayName: sessionObj.displayName || 'Taweesak.kom',
      department: sessionObj.department || '',
      role: ['DRIVER', 'SUPERVISOR', 'ADMIN'].includes(String(sessionObj.role).toUpperCase())
        ? String(sessionObj.role).toUpperCase()
        : 'DRIVER',
      signed: Boolean(sessionObj.signed && sessionObj.token),
      loginMethod: sessionObj.loginMethod || (sessionObj.signed ? 'GAS_SIGNED_TOKEN' : 'PREVIEW'),
      token: sessionObj.token || '',
      loginAt: sessionObj.loginAt || new Date().toISOString(),
      exp: sessionObj.exp || (Date.now() + 12 * 3600 * 1000)
    };
    store.setItem(STORAGE_SESSION_KEY, JSON.stringify(norm));
    applyMenuPermissions(norm.role);
    if (root && typeof root.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      root.dispatchEvent(new CustomEvent('ttmk-rbac-changed', { detail: norm }));
    }
    return norm;
  }

  function clearSession() {
    store.removeItem(STORAGE_SESSION_KEY);
  }

  // Node.js HMAC-SHA256 Token Issuer & Verifier (100% compatible with GAS verifySessionAndRole)
  function issueSignedTokenForNode({ userId, displayName, role, ttlSeconds = 43200 }, hmacSecret) {
    const crypto = require('crypto');
    if (!hmacSecret) throw new Error('HMAC_SECRET is required');
    const nowMs = Date.now();
    const payload = {
      uid: String(userId || 'UNKNOWN'),
      name: String(displayName || userId || ''),
      role: String(role || 'DRIVER').toUpperCase(),
      iat: nowMs,
      exp: nowMs + ttlSeconds * 1000,
      iss: 'TTMK_UNIFIED_GAS_GATEWAY'
    };
    const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sigB64 = crypto.createHmac('sha256', hmacSecret).update(payloadB64).digest('base64url');
    return `${payloadB64}.${sigB64}`;
  }

  function verifySignedTokenForNode(token, hmacSecret, allowedRoles = []) {
    const crypto = require('crypto');
    if (!token || typeof token !== 'string' || !token.includes('.')) {
      return { valid: false, code: 'MISSING_OR_MALFORMED_TOKEN' };
    }
    const [payloadB64, sigB64] = token.split('.');
    const expectedSig = crypto.createHmac('sha256', hmacSecret).update(payloadB64).digest('base64url');
    const a = Buffer.from(sigB64 || '');
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false, code: 'INVALID_SIGNATURE' };
    }
    const payload = decodeTokenPayload(token);
    if (!payload || !payload.exp || Date.now() > Number(payload.exp)) {
      return { valid: false, code: 'TOKEN_EXPIRED' };
    }
    if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !allowedRoles.includes(payload.role)) {
      return { valid: false, code: 'ROLE_FORBIDDEN', role: payload.role };
    }
    return { valid: true, code: 'OK', session: payload };
  }

  // Apply RBAC visibility to all [data-menu-key] elements in DOM
  function applyMenuPermissions(role) {
    if (typeof document === 'undefined') return;
    const activeRole = role || getActiveSession().role;
    document.querySelectorAll('[data-menu-key]').forEach((el) => {
      const key = el.getAttribute('data-menu-key');
      const ok = canAccess(activeRole, key);
      el.classList.toggle('hidden', !ok);
      el.setAttribute('aria-disabled', String(!ok));
    });
  }

  function canAccessTab(role, tabName) {
    const mappedKey = TAB_TO_MENU_KEY[tabName] || tabName;
    return canAccess(role, mappedKey);
  }

  // ==========================================================================
  // ZERO-REINSTALL IN-APP OTA WEB/PWA BUNDLE UPDATER
  // ==========================================================================
  function resolveVersionUrl() {
    if (root && root.TTMK_VERSION_URL) return root.TTMK_VERSION_URL;
    return './version.json';
  }

  async function checkForAppUpdate(onUpdateAvailable, customVersionUrl) {
    if (typeof fetch !== 'function') return null;
    try {
      const url = customVersionUrl || resolveVersionUrl();
      const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return null;
      const remote = await res.json();
      const localApplied = store.getItem('TTMK_APPLIED_OTA_VERSION') || CURRENT_VERSION;
      if (remote && remote.version && remote.version !== CURRENT_VERSION && remote.version !== localApplied) {
        if (typeof onUpdateAvailable === 'function') onUpdateAvailable(remote);
        else showInAppUpdateBanner(remote);
        return remote;
      }
    } catch (_) {}
    return null;
  }

  async function applyApprovedUpdate(targetVersion) {
    if (targetVersion) {
      store.setItem('TTMK_APPLIED_OTA_VERSION', String(targetVersion));
    }
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      try {
        const regs = await navigator.serviceWorker.getRegistrations();
        for (const reg of regs) {
          await reg.update();
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        }
      } catch (_) {}
    }
    if (typeof caches !== 'undefined') {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      } catch (_) {}
    }
    if (root && root.location) {
      const base = root.location.href.split('?')[0];
      root.location.replace(`${base}?ota_v=${encodeURIComponent(targetVersion || Date.now())}`);
    }
  }

  function showInAppUpdateBanner(remote) {
    if (typeof document === 'undefined' || !document.body) return;
    let bar = document.getElementById('ttmkOtaUpdateBanner');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'ttmkOtaUpdateBanner';
      bar.className = 'no-print';
      bar.style.cssText = 'position:fixed;bottom:16px;right:16px;left:16px;max-width:540px;margin-left:auto;z-index:9999;background:linear-gradient(135deg,#0f172a,#1e3a8a);color:#fff;border:2px solid #38bdf8;border-radius:16px;padding:14px 16px;box-shadow:0 20px 45px rgba(0,0,0,0.45);font-family:Sarabun,sans-serif;';
      document.body.appendChild(bar);
    }
    const ver = String(remote.version || '2.5.1');
    const notes = String(remote.notes || 'อัปเดตระบบความปลอดภัย RBAC และโมดูลตรวจรถล่าสุด');
    bar.innerHTML = `
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;">
        <div style="flex:1;min-width:0;">
          <div style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:0.92rem;color:#38bdf8;">
            <span>🚀 พบอัปเดตเวอร์ชันใหม่ v${ver} (ไม่ต้องติดตั้ง APK ซ้ำ)</span>
            ${remote.mandatory ? '<span style="background:#e11d48;color:#fff;font-size:0.68rem;padding:1px 7px;border-radius:99px;">สำคัญ</span>' : ''}
          </div>
          <div style="font-size:0.8rem;color:#e2e8f0;margin-top:4px;line-height:1.35;">${notes}</div>
          <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
            <button type="button" id="btnApproveOtaUpdateNow"
                    style="background:#10b981;color:#fff;border:none;border-radius:10px;padding:7px 14px;font-weight:800;font-size:0.8rem;cursor:pointer;">
              ✅ อนุมัติอัปเดตทันที (Hot Reload)
            </button>
            ${!remote.mandatory ? `
              <button type="button" id="btnDismissOtaUpdate"
                      style="background:rgba(255,255,255,0.12);color:#cbd5e1;border:1px solid rgba(255,255,255,0.2);border-radius:10px;padding:7px 12px;font-weight:700;font-size:0.78rem;cursor:pointer;">
                ภายหลัง
              </button>
            ` : ''}
          </div>
        </div>
      </div>
    `;
    const btnOk = document.getElementById('btnApproveOtaUpdateNow');
    if (btnOk) btnOk.onclick = () => applyApprovedUpdate(ver);
    const btnClose = document.getElementById('btnDismissOtaUpdate');
    if (btnClose) btnClose.onclick = () => bar.remove();
  }

  function registerRootServiceWorker(swPath = './sw.js') {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    if (root && root.location && root.location.protocol === 'file:') return;
    try {
      navigator.serviceWorker.register(swPath).catch(() => {});
    } catch (_) {}
  }

  return {
    CURRENT_VERSION,
    DEFAULT_MENU_ACL,
    DEFAULT_ACTION_ACL,
    TAB_TO_MENU_KEY,
    canAccess,
    canAccessTab,
    canPerformAction,
    applyMenuPermissions,
    getCustomRolePermissions,
    saveCustomRolePermissions,
    toggleRoleMenuPermission,
    getUserRolesDirectory,
    generateNextRoleUserId,
    upsertUserRole,
    deleteUserRole,
    setUserRoleStatus,
    authenticateLocalUser,
    syncRemoteUserRoles,
    sha256Hex,
    getActiveSession,
    setActiveSession,
    clearSession,
    clearActiveSession: clearSession,
    decodeTokenPayload,
    issueSignedTokenForNode,
    verifySignedTokenForNode,
    checkForAppUpdate,
    applyApprovedUpdate,
    showInAppUpdateBanner,
    registerRootServiceWorker
  };
});
