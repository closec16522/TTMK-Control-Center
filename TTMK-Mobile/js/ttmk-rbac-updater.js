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

  const CURRENT_VERSION = '2.5.1';
  const STORAGE_SESSION_KEY = 'TTMK_SIGNED_SESSION_V1';
  const STORAGE_ROLE_PERMS_KEY = 'TTMK_ROLE_PERMISSIONS_V1';
  const STORAGE_USER_ROLES_KEY = 'TTMK_USER_ROLES_V1';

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
      'admin-chat', 'admin-docs', 'pr-telemetry'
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
    'admin-chat': 'admin-chat',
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

  function upsertUserRole(entry, actorRole = 'ADMIN') {
    if (String(actorRole).toUpperCase() !== 'ADMIN') {
      throw new Error('RBAC_FORBIDDEN: เฉพาะ ADMIN (Taweesak.kom) เท่านั้นที่แก้ไขสิทธิ์ผู้ใช้งานได้');
    }
    const list = getUserRolesDirectory();
    const uid = String(entry.userId || '').trim().toUpperCase();
    if (!uid) throw new Error('กรุณาระบุ User ID');
    const role = ['DRIVER', 'SUPERVISOR', 'ADMIN'].includes(String(entry.role).toUpperCase())
      ? String(entry.role).toUpperCase()
      : 'DRIVER';
    const record = {
      userId: uid,
      displayName: String(entry.displayName || uid).trim(),
      phoneOrEmail: String(entry.phoneOrEmail || '-').trim(),
      role,
      department: String(entry.department || 'แผนกขนส่ง').trim(),
      status: String(entry.status || 'ACTIVE').toUpperCase(),
      updatedBy: entry.updatedBy || 'Taweesak.kom',
      updatedAt: new Date().toISOString()
    };
    const idx = list.findIndex((u) => u.userId === uid);
    if (idx >= 0) list[idx] = record;
    else list.push(record);
    store.setItem(STORAGE_USER_ROLES_KEY, JSON.stringify(list));
    return list;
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
      displayName: sessionObj.displayName || 'Taweesak.kom',
      role: ['DRIVER', 'SUPERVISOR', 'ADMIN'].includes(String(sessionObj.role).toUpperCase())
        ? String(sessionObj.role).toUpperCase()
        : 'DRIVER',
      signed: Boolean(sessionObj.signed && sessionObj.token),
      token: sessionObj.token || '',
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
    upsertUserRole,
    getActiveSession,
    setActiveSession,
    clearSession,
    decodeTokenPayload,
    issueSignedTokenForNode,
    verifySignedTokenForNode,
    checkForAppUpdate,
    applyApprovedUpdate,
    showInAppUpdateBanner,
    registerRootServiceWorker
  };
});
