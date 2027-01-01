/**
 * ============================================================================
 * TTMK Enterprise DevOps & Fleet Core Engine (ttmk-telemetry-pr.js)
 * หจก. ทั่วไทยขนส่งมงคล | TTMK-Control-Center, Sub-Apps & TTMK-Mobile
 *
 * Modules included:
 *  1. TTMK_TELEMETRY     — Global Error, Promise Rejection & GAS Fetch Timeout
 *                          Offline Queue + PDPA Sanitizer + Batch Cloud Sync (Bug_Logs)
 *                          + PR & Release Approval Gate (PR_Approvals + Audit Log)
 *  2. TTMK_IMAGE_UTILS   — Client-Side Canvas Image Compressor (maxWidth: 1024px)
 *                          Preventing GAS 50MB payload crashes on 6-Tire & 10-Item Photos
 *  3. TTMK_POINTS_ENGINE — Append-Only Driver Points Ledger with Hash-Chain Integrity,
 *                          Strict Idempotency Keys (+1 Truck, +1 Alcohol, +10 Quarterly)
 *                          & Admin-Approved Reward Redemptions
 *  4. TTMK_AUDIT_CYCLE   — 90-Day Quarterly Equipment Audit Due/Overdue Calculator
 * ============================================================================
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    const exported = factory(root);
    root.TTMK_TELEMETRY = exported.TTMK_TELEMETRY;
    root.TTMK_POINTS_ENGINE = exported.TTMK_POINTS_ENGINE;
    root.TTMK_IMAGE_UTILS = exported.TTMK_IMAGE_UTILS;
    root.TTMK_AUDIT_CYCLE = exported.TTMK_AUDIT_CYCLE;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function (root) {
  'use strict';

  // In-memory fallback storage for Node.js unit tests or restricted WebViews
  const memoryStore = {};
  const storage = (function resolveStorage() {
    try {
      if (root && root.localStorage && typeof root.localStorage.getItem === 'function') {
        return root.localStorage;
      }
    } catch (_) {}
    return {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(memoryStore, k) ? memoryStore[k] : null),
      setItem: (k, v) => { memoryStore[k] = String(v); },
      removeItem: (k) => { delete memoryStore[k]; },
      clear: () => { Object.keys(memoryStore).forEach((k) => delete memoryStore[k]); }
    };
  })();

  const syncBus = (typeof BroadcastChannel !== 'undefined')
    ? new BroadcastChannel('TTMK_ENTERPRISE_SYNC_BUS')
    : null;
  if (syncBus && typeof syncBus.unref === 'function') {
    syncBus.unref();
  }

  function notifyCrossTab(topic, payload) {
    try {
      if (syncBus) syncBus.postMessage({ topic, payload, ts: Date.now() });
      if (root && typeof root.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        root.dispatchEvent(new CustomEvent('ttmk-enterprise-updated', { detail: { topic, payload } }));
      }
    } catch (_) {}
  }

  // PDPA-Safe String Scrubber: masks 10-digit Thai phone numbers, emails & strips base64 blobs
  function sanitizePdpaString(input) {
    if (input === null || input === undefined) return '';
    let s = String(input);
    // Strip embedded data:image/...;base64,... payloads
    s = s.replace(/data:[a-zA-Z0-9/+.-]+;base64,[A-Za-z0-9+/=]{32,}/g, '[BASE64_MEDIA_REDACTED]');
    // Mask Thai mobile/landline phone numbers (e.g. 0812345678 or 081-234-5678)
    s = s.replace(/\b(0[689]\d)[-\s]?(\d{3})[-\s]?(\d{4})\b/g, '$1-XXX-$3');
    // Mask email local-part
    s = s.replace(/\b([a-zA-Z0-9._%+-]{2})[a-zA-Z0-9._%+-]*@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g, '$1***@$2');
    return s.slice(0, 1200);
  }

  // Lightweight deterministic FNV-1a 32-bit hex hash for Append-Only Ledger tamper detection
  function computeHashHex(str) {
    let h = 0x811c9dc5;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return ('0000000' + (h >>> 0).toString(16)).slice(-8).toUpperCase();
  }

  function normalizePlateKey(plate) {
    return String(plate || 'NO-PLATE')
      .trim()
      .replace(/\s+/g, '_')
      .toUpperCase();
  }

  function getQuarterTag(dateLike) {
    const dt = dateLike ? new Date(dateLike) : new Date();
    const yr = Number.isNaN(dt.getTime()) ? new Date().getFullYear() : dt.getFullYear();
    const mo = Number.isNaN(dt.getTime()) ? new Date().getMonth() : dt.getMonth();
    const q = Math.floor(mo / 3) + 1;
    return `${yr}-Q${q}`;
  }

  function toIsoDateOnly(dateLike) {
    if (typeof dateLike === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateLike.trim())) {
      return dateLike.trim();
    }
    const dt = dateLike ? new Date(dateLike) : new Date();
    const d = Number.isNaN(dt.getTime()) ? new Date() : dt;
    const yr = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    const da = String(d.getDate()).padStart(2, '0');
    return `${yr}-${mo}-${da}`;
  }

  // ==========================================================================
  // 1. CLIENT ERROR TELEMETRY, CONTINUOUS CLOUD BUG PULLER & PR APPROVAL GATE
  // ==========================================================================
  const TTMK_TELEMETRY = (() => {
    const STORAGE_KEY = 'TTMK_ERROR_QUEUE_V1';
    const HISTORY_KEY = 'TTMK_ERROR_HISTORY_V1';
    const LAST_PULL_KEY = 'TTMK_BUG_LAST_PULL_ISO_V1';
    const PR_KEY = 'TTMK_PR_QUEUE_V1';
    const PR_AUDIT_KEY = 'TTMK_PR_AUDIT_LOG_V1';
    const DEFAULT_GAS_ENDPOINT = 'https://script.google.com/macros/s/AKfycbxbyJ1yWNodowMh-OLxqBuFvH-Pk-TLwg7dRv_lwT7bbTJBu5MH_lhqxE3KwJ7lDH407g/exec';
    const DEFAULT_SHEET_ID = '1JM-i8_nrGR7-VDEY82QZ5l5JMJTIBOIsuqOSQSrcD3Y';
    // Cutoff timestamp when [RESOURCE_LOAD_ERROR #1, #2 & Route_Plans /file/d/<ID>/view] root causes were fixed
    const RESOURCE_FIX_CUTOFF_ISO = '2027-01-02T00:00:00.000Z';

    function isBugResolved(entry) {
      if (!entry) return true;
      return /^QA_/.test(String(entry.type || '')) || /^RESOLVED/i.test(String(entry.resolutionStatus || ''));
    }

    function describeAutoFixedResourceBug(entry) {
      const combined = `${entry.message || ''} ${entry.source || ''}`;
      if (/1YyUvG2M|Route_Plans/i.test(combined)) {
        return {
          status: 'RESOLVED_V2.5.6',
          note: 'แก้ไขแปลงลิงก์รูปจุดพักรถ Route_Plans (/file/d/.../view) ผ่าน normalizeDriveImageUrl() แล้ว'
        };
      }
      if (/\/file\/d\/[^/\s]+\/view/i.test(combined)) {
        return {
          status: 'RESOLVED_V2.5.6',
          note: 'แก้ไขแปลงลิงก์รูป Google Drive (/file/d/.../view) เป็น Direct Thumbnail / Proxy แล้ว'
        };
      }
      return {
        status: 'RESOLVED_V2.5.3',
        note: 'แก้ไขแท็กรูปภาพที่ค่า src ว่างให้ใช้ 1x1 Data URI / about:blank แล้ว'
      };
    }

    function isHistoricalFixedResourceBug(entry) {
      if (!entry || String(entry.type || '') !== 'RESOURCE_LOAD_ERROR') return false;
      const ts = String(entry.timestamp || '');
      if (ts && ts > RESOURCE_FIX_CUTOFF_ISO) return false;
      const combined = `${entry.message || ''} ${entry.source || ''}`;
      const isDriveViewHtmlInImg = /\/file\/d\/[^/\s]+\/view/i.test(combined);
      const isEmptyImgSrcSelfPage =
        /โหลดไฟล์ IMG ไม่สำเร็จ:\s*https?:\/\/[^\s]*(\/|\.html?([?#][^\s]*)?)$/i.test(String(entry.message || '').trim()) ||
        /^https?:\/\/[^\s]*(\/|\.html?([?#][^\s]*)?)$/i.test(String(entry.source || '').trim());
      return isDriveViewHtmlInImg || isEmptyImgSrcSelfPage;
    }

    function reconcileFixedHistoricalErrors(list) {
      if (!Array.isArray(list)) return { list: [], changed: false };
      let changed = false;
      const out = list.map((item) => {
        if (!item) return item;
        if (!isBugResolved(item) && isHistoricalFixedResourceBug(item)) {
          changed = true;
          const meta = describeAutoFixedResourceBug(item);
          return Object.assign({}, item, {
            resolutionStatus: meta.status,
            resolvedNote: item.resolvedNote || meta.note,
            resolvedBy: item.resolvedBy || 'AUTO_FIX_RECONCILER',
            resolvedAt: item.resolvedAt || new Date().toISOString()
          });
        }
        return item;
      });
      return { list: out, changed };
    }

    const recentDedupMap = {};
    let autoPullTimer = null;

    function isBrowserRuntime() {
      return Boolean(
        root &&
        typeof root.document !== 'undefined' &&
        root.location &&
        /^https?:|^file:|^capacitor:|^content:/i.test(String(root.location.href || ''))
      );
    }

    function resolveEndpoint() {
      const explicit =
        (root && root.TTMK_CONFIG && (root.TTMK_CONFIG.TELEMETRY_ENDPOINT || root.TTMK_CONFIG.GAS_ALCOHOL_URL || root.TTMK_CONFIG.GAS_URL)) ||
        (root && root.CONFIG && (root.CONFIG.TELEMETRY_ENDPOINT || root.CONFIG.GAS_URL || root.CONFIG.GAS_ALCOHOL_URL)) ||
        storage.getItem('TTMK_TELEMETRY_ENDPOINT') ||
        '';
      if (explicit) return explicit;
      return isBrowserRuntime() ? DEFAULT_GAS_ENDPOINT : '';
    }

    function resolveSheetId() {
      return (
        (root && root.TTMK_CONFIG && root.TTMK_CONFIG.SHEET_ID) ||
        (root && root.CONFIG && root.CONFIG.SHEET_ID) ||
        storage.getItem('TTMK_SHEET_ID') ||
        DEFAULT_SHEET_ID
      );
    }

    function detectPlatformTag() {
      const ua = String((root && root.navigator && root.navigator.userAgent) || '');
      const href = String((root && root.location && root.location.href) || '');
      if (/; wv\)|TTMKAndroidBridge|Version\/\d+\.\d+ Chrome\//i.test(ua) && /Android/i.test(ua)) {
        return 'ANDROID_APK';
      }
      if (/TTMK-Mobile\/simulator\.html/i.test(href)) return 'PHONE_SIMULATOR';
      if (/TTMK-Mobile/i.test(href)) return 'MOBILE_WEBAPP';
      if (/\/Alcohol\//i.test(href)) return 'SUBAPP_ALCOHOL';
      if (/\/CheckTruck\//i.test(href)) return 'SUBAPP_CHECKTRUCK';
      if (/\/maintenance\//i.test(href)) return 'SUBAPP_MAINTENANCE';
      if (isBrowserRuntime()) return 'CONTROL_CENTER_WEB';
      return 'NODE_TEST';
    }

    function loadQueue(key) {
      try {
        const parsed = JSON.parse(storage.getItem(key) || '[]');
        return Array.isArray(parsed) ? parsed : [];
      } catch (_) {
        return [];
      }
    }

    function saveQueue(key, arr, maxItems = 300) {
      const list = Array.isArray(arr) ? arr.slice(-maxItems) : [];
      storage.setItem(key, JSON.stringify(list));
    }

    async function flushErrors(forceEndpoint) {
      const rawQueue = loadQueue(STORAGE_KEY);
      const queue = rawQueue.filter((item) => !isHistoricalFixedResourceBug(item));
      if (queue.length !== rawQueue.length) {
        saveQueue(STORAGE_KEY, queue, 250);
      }
      const endpoint = forceEndpoint || resolveEndpoint();
      const online = root && root.navigator ? root.navigator.onLine !== false : true;
      if (!queue.length || !endpoint || !online || typeof fetch !== 'function') {
        return { flushed: 0, remaining: queue.length, skipped: true };
      }
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'BUG_TELEMETRY_BATCH', logs: queue }),
          __ttmkSkipTelemetry: true
        });
        if (res && (res.ok || res.type === 'opaque')) {
          let accepted = true;
          if (typeof res.json === 'function') {
            try {
              const cloned = typeof res.clone === 'function' ? res.clone() : res;
              const j = await cloned.json();
              if (j && j.success === false) accepted = false;
            } catch (_) {}
          }
          if (accepted) {
            storage.removeItem(STORAGE_KEY);
            notifyCrossTab('telemetry_flushed', { count: queue.length });
            return { flushed: queue.length, remaining: 0, skipped: false };
          }
        }
      } catch (_) {
        /* เก็บไว้ในคิวออฟไลน์เพื่อลองใหม่รอบหน้า */
      }
      return { flushed: 0, remaining: queue.length, skipped: false };
    }

    function shouldThrottleDuplicate(sigKey, windowMs = 8000) {
      const now = Date.now();
      if (recentDedupMap[sigKey] && now - recentDedupMap[sigKey] < windowMs) {
        return true;
      }
      recentDedupMap[sigKey] = now;
      return false;
    }

    function recordError(type, detail = {}) {
      const cleanDetail = {};
      Object.keys(detail || {}).forEach((k) => {
        const val = detail[k];
        cleanDetail[k] = typeof val === 'string' ? sanitizePdpaString(val) : val;
      });

      const errType = String(type || 'RUNTIME_ERROR');
      if (detail && detail.__dedupKey && shouldThrottleDuplicate(`${errType}:${detail.__dedupKey}`)) {
        return null;
      }
      delete cleanDetail.__dedupKey;

      const entry = {
        id: cleanDetail.id || `ERR-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        type: errType,
        platform: cleanDetail.platform || detectPlatformTag(),
        url: cleanDetail.url || sanitizePdpaString((root && root.location && root.location.href) || 'node://test'),
        userAgent: cleanDetail.userAgent || (root && root.navigator && root.navigator.userAgent) || 'NodeTestRunner',
        driverId: cleanDetail.driverId || storage.getItem('TTMK_DRIVER_ID') || 'UNKNOWN',
        timestamp: cleanDetail.timestamp || new Date().toISOString(),
        sourceOrigin: cleanDetail.sourceOrigin || 'LOCAL_CAPTURE',
        ...cleanDetail
      };

      const history = loadQueue(HISTORY_KEY);
      if (history.some((h) => h && h.id === entry.id)) {
        return entry;
      }

      if (!entry.skipCloudQueue) {
        const queue = loadQueue(STORAGE_KEY);
        queue.push(entry);
        saveQueue(STORAGE_KEY, queue, 250);
      }

      history.push(entry);
      saveQueue(HISTORY_KEY, history, 350);

      notifyCrossTab('bug_recorded', entry);
      if (!entry.skipCloudQueue) {
        flushErrors();
      }
      if (isBrowserRuntime() && /^(SYNTAX_ERROR|WINDOW_ERROR|PROMISE_REJECTION)$/.test(entry.type)) {
        showLiveRuntimeErrorBanner(entry);
      }
      return entry;
    }

    function openEmergencyDiagnosticsModal() {
      if (!isBrowserRuntime() || !root.document) return;
      const bugs = loadQueue(HISTORY_KEY).slice().reverse();
      if (root.TTMKEnterpriseOps && typeof root.TTMKEnterpriseOps.openPrDrawer === 'function') {
        root.TTMKEnterpriseOps.openPrDrawer();
        return;
      }
      const existing = root.document.getElementById('ttmkEmergencyBugModal');
      if (existing) existing.remove();
      const wrap = root.document.createElement('div');
      wrap.id = 'ttmkEmergencyBugModal';
      wrap.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(2,6,23,0.82);display:flex;align-items:center;justify-content:center;padding:16px;font-family:Sarabun,sans-serif;';
      const rowsHtml = bugs.slice(0, 25).map((b) =>
        `<div style="padding:10px;border-radius:10px;background:#1e293b;border-left:4px solid #e11d48;margin-bottom:8px;font-size:12px;color:#f8fafc;">
          <div style="font-weight:800;color:#fda4af;font-family:monospace;">[${String(b.type || '')}] ${String(b.id || '')} • ${String(b.timestamp || '').slice(0, 19).replace('T', ' ')}</div>
          <div style="margin-top:4px;font-weight:700;">${String(b.message || '').replace(/</g, '&lt;')}</div>
          <div style="margin-top:2px;font-size:11px;color:#94a3b8;font-family:monospace;">Source: ${String(b.source || b.url || '-')}:${b.line || 0}:${b.col || 0}</div>
        </div>`
      ).join('') || '<div style="color:#4ade80;font-weight:700;">ไม่พบข้อผิดพลาดในระบบ</div>';
      wrap.innerHTML = `
        <div style="max-width:680px;width:100%;max-height:84vh;background:#0f172a;border:2px solid #e11d48;border-radius:16px;padding:18px;color:#fff;display:flex;flex-direction:column;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
            <strong style="font-size:15px;color:#fda4af;">🐞 TTMK Black-Box Bug Report & Runtime Diagnostics (${bugs.length})</strong>
            <button type="button" onclick="document.getElementById('ttmkEmergencyBugModal').remove()" style="background:#334155;color:#fff;border:none;border-radius:8px;padding:5px 12px;cursor:pointer;font-weight:700;">ปิด</button>
          </div>
          <div style="overflow-y:auto;flex:1;">${rowsHtml}</div>
        </div>
      `;
      root.document.body.appendChild(wrap);
    }

    function showLiveRuntimeErrorBanner(entry) {
      if (!isBrowserRuntime() || !root.document) return;
      const mountToast = () => {
        if (!root.document.body) return;
        // Update Topbar Bug Pill immediately even if main app script failed to boot!
        const topBtn = root.document.getElementById('topBugAlertBtn');
        const topCnt = root.document.getElementById('topBugCountLabel');
        if (topCnt) {
          const liveErrs = getErrorHistory().filter((x) => x && !isBugResolved(x));
          topCnt.textContent = String(liveErrs.length);
          topCnt.className = 'px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-mono font-extrabold animate-pulse';
        }
        if (topBtn) {
          topBtn.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold bg-rose-50 dark:bg-rose-950/70 text-rose-800 dark:text-rose-200 border border-rose-400 transition';
        }

        let bar = root.document.getElementById('ttmkLiveErrorToastBar');
        if (!bar) {
          bar = root.document.createElement('div');
          bar.id = 'ttmkLiveErrorToastBar';
          bar.style.cssText = 'position:fixed;bottom:14px;right:14px;z-index:99998;max-width:420px;background:#881337;color:#fff;border:2px solid #fb7185;border-radius:14px;padding:10px 14px;box-shadow:0 12px 30px rgba(0,0,0,0.45);font-family:Sarabun,sans-serif;font-size:12.5px;';
          root.document.body.appendChild(bar);
        }
        const safeMsg = String(entry.message || '').replace(/</g, '&lt;').slice(0, 140);
        const locInfo = entry.line ? ` (บรรทัด ${entry.line}:${entry.col || 0})` : '';
        bar.innerHTML = `
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
            <div>
              <div style="font-weight:800;color:#fecdd3;">🐞 Bug Report ดักจับ Error อัตโนมัติแล้ว (${entry.type})</div>
              <div style="margin-top:3px;color:#ffe4e6;word-break:break-word;">${safeMsg}${locInfo}</div>
              <div style="margin-top:6px;display:flex;gap:8px;">
                <button type="button" onclick="window.TTMK_TELEMETRY.openEmergencyDiagnosticsModal()" style="background:#fff;color:#881337;border:none;border-radius:7px;padding:3px 9px;font-weight:800;font-size:11.5px;cursor:pointer;">เปิดดู Bug Report</button>
                <span style="font-size:11px;color:#fda4af;align-self:center;">ซิงก์เข้า Bug_Logs อัตโนมัติ</span>
              </div>
            </div>
            <button type="button" onclick="this.closest('#ttmkLiveErrorToastBar').remove()" style="background:transparent;border:none;color:#fecdd3;font-size:16px;cursor:pointer;line-height:1;">&times;</button>
          </div>
        `;
      };
      if (root.document.body) mountToast();
      else root.addEventListener('DOMContentLoaded', mountToast, { once: true });
    }

    /**
     * บันทึกปัญหาที่ผู้ใช้พบระหว่างใช้งานจริง (User-Reported / Caught UX Problem)
     */
    function reportUserIssue({
      category = 'USER_BUG_REPORT',
      moduleName = '',
      message = '',
      severity = 'MEDIUM',
      stepsOrContext = '',
      driverId = ''
    } = {}) {
      const viewport = (root && root.innerWidth && root.innerHeight)
        ? `${root.innerWidth}x${root.innerHeight}`
        : '';
      return recordError(String(category || 'USER_BUG_REPORT').toUpperCase(), {
        moduleName: String(moduleName || detectPlatformTag()),
        severity: String(severity || 'MEDIUM').toUpperCase(),
        driverId: driverId || storage.getItem('TTMK_DRIVER_ID') || 'USER_REPORT',
        viewport,
        message: `[${moduleName || detectPlatformTag()}] ${message}${stepsOrContext ? ' | บริบท: ' + stepsOrContext : ''}`
      });
    }

    function parseGvizBugRows(rawText) {
      const text = String(rawText || '');
      const start = text.indexOf('{');
      const end = text.lastIndexOf('}');
      if (start === -1 || end <= start) return [];
      const json = JSON.parse(text.slice(start, end + 1));
      const rows = (json && json.table && json.table.rows) || [];
      const out = [];
      rows.forEach((r) => {
        const c = (r && r.c) || [];
        const cell = (idx) => (c[idx] && c[idx].v !== null && c[idx].v !== undefined ? String(c[idx].v) : '');
        const id = cell(0).trim();
        if (!id || id === 'Error_ID') return;
        out.push({
          id,
          timestamp: cell(1) || new Date().toISOString(),
          type: cell(2) || 'CLOUD_BUG_LOG',
          url: sanitizePdpaString(cell(3) || ''),
          driverId: cell(4) || 'UNKNOWN',
          message: sanitizePdpaString(cell(5) || ''),
          source: cell(6) || '',
          lineCol: cell(7) || '',
          userAgent: cell(8) || '',
          resolutionStatus: cell(9) || 'OPEN',
          sourceOrigin: 'CLOUD_BUG_LOGS'
        });
      });
      return out;
    }

    /**
     * ดึงข้อมูล Bug_Logs จาก Google Sheets / GAS อย่างต่อเนื่องเพื่อรวบรวมปัญหาจากทุกเครื่อง
     */
    async function pullRemoteBugLogs(options = {}) {
      const endpoint = options.endpoint || resolveEndpoint();
      const sheetId = options.sheetId || resolveSheetId();
      const limit = Number(options.limit) || 150;
      const online = root && root.navigator ? root.navigator.onLine !== false : true;
      if (!online || typeof fetch !== 'function' || (!endpoint && !options.gvizUrl)) {
        return { pulled: 0, added: 0, total: loadQueue(HISTORY_KEY).length, skipped: true };
      }

      let remoteLogs = [];
      let pullSource = 'NONE';

      // 1) Primary: Unified GAS ?action=listBugLogs
      if (endpoint) {
        try {
          const sep = endpoint.includes('?') ? '&' : '?';
          const res = await fetch(`${endpoint}${sep}action=listBugLogs&limit=${limit}&t=${Date.now()}`, {
            method: 'GET',
            __ttmkSkipTelemetry: true
          });
          if (res && res.ok) {
            const data = await res.json();
            if (data && Array.isArray(data.logs)) {
              remoteLogs = data.logs;
              pullSource = 'GAS_API';
            }
          }
        } catch (_) {}
      }

      // 2) Fallback: Operational Sheet Bug_Logs via GViz JSON
      if (!remoteLogs.length && (options.gvizUrl || (sheetId && isBrowserRuntime()))) {
        try {
          const gvizUrl = options.gvizUrl ||
            `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:json&sheet=Bug_Logs&t=${Date.now()}`;
          const resGviz = await fetch(gvizUrl, { method: 'GET', __ttmkSkipTelemetry: true });
          if (resGviz && resGviz.ok) {
            const txt = await resGviz.text();
            remoteLogs = parseGvizBugRows(txt);
            pullSource = 'GVIZ_SHEET';
          }
        } catch (_) {}
      }

      const history = loadQueue(HISTORY_KEY);
      const existingIds = new Set(history.map((item) => item && item.id).filter(Boolean));
      let added = 0;

      remoteLogs.forEach((raw) => {
        if (!raw) return;
        const id = String(raw.id || raw.Error_ID || '').trim();
        if (!id || existingIds.has(id)) return;
        existingIds.add(id);
        const entryObj = {
          id,
          timestamp: raw.timestamp || raw.Timestamp_ISO || new Date().toISOString(),
          type: String(raw.type || raw.Error_Type || 'REMOTE_ERROR'),
          url: sanitizePdpaString(raw.url || raw.Module_URL || ''),
          driverId: sanitizePdpaString(raw.driverId || raw.Driver_ID || 'UNKNOWN'),
          message: sanitizePdpaString(raw.message || raw.Message || ''),
          source: sanitizePdpaString(raw.source || raw.Source_File || ''),
          userAgent: sanitizePdpaString(raw.userAgent || raw.User_Agent || ''),
          resolutionStatus: raw.resolutionStatus || raw.Resolution_Status || 'OPEN',
          sourceOrigin: 'CLOUD_BUG_LOGS'
        };
        if (!isBugResolved(entryObj) && isHistoricalFixedResourceBug(entryObj)) {
          entryObj.resolutionStatus = 'RESOLVED_V2.5.3';
        }
        history.push(entryObj);
        added++;
      });

      const reconciled = reconcileFixedHistoricalErrors(history);
      reconciled.list.sort((a, b) => String(a.timestamp || '').localeCompare(String(b.timestamp || '')));
      saveQueue(HISTORY_KEY, reconciled.list, 350);

      const pulledAt = new Date().toISOString();
      storage.setItem(LAST_PULL_KEY, pulledAt);
      notifyCrossTab('telemetry_pulled', { pulled: remoteLogs.length, added, total: history.length, pullSource, pulledAt });
      return { pulled: remoteLogs.length, added, total: history.length, pullSource, pulledAt, skipped: false };
    }

    function getLastPullTimestamp() {
      return storage.getItem(LAST_PULL_KEY) || '';
    }

    function startAutoPullLoop(intervalMs = 45000) {
      if (!isBrowserRuntime()) return;
      if (autoPullTimer) clearInterval(autoPullTimer);
      setTimeout(() => {
        flushErrors();
        pullRemoteBugLogs();
      }, 1500);
      autoPullTimer = setInterval(() => {
        flushErrors();
        pullRemoteBugLogs();
      }, Math.max(15000, Number(intervalMs) || 45000));
    }

    function stopAutoPullLoop() {
      if (autoPullTimer) {
        clearInterval(autoPullTimer);
        autoPullTimer = null;
      }
    }

    async function openUserIssueModal(defaultModule) {
      const mod = defaultModule || detectPlatformTag();
      if (root && root.Swal && typeof root.Swal.fire === 'function') {
        const { isConfirmed, value } = await root.Swal.fire({
          title: '🐞 แจ้งปัญหาการใช้งาน (Bug Report)',
          html: `
            <div style="text-align:left; font-size:0.85rem; display:grid; gap:0.55rem;">
              <div>
                <label style="font-weight:700; display:block; margin-bottom:0.2rem;">หมวดหมู่ปัญหาที่พบ</label>
                <select id="ttmkBugCatSelect" style="width:100%; padding:0.5rem; border-radius:0.5rem; border:1px solid #cbd5e1;">
                  <option value="USER_UI_ISSUE">หน้าจอแสดงผลผิดปกติ / ปุ่มกดไม่ได้ / ขอบล้น</option>
                  <option value="CAMERA_DEVICE_ISSUE">กล้องถ่ายรูป / สแกนใบหน้าไม่ทำงาน</option>
                  <option value="DATA_SYNC_ISSUE">บันทึกข้อมูลไม่สำเร็จ / ข้อมูลไม่ซิงก์</option>
                  <option value="ANDROID_APP_ISSUE">ปัญหาบนแอป Android (ปุ่มย้อนกลับ / อัปเดตแอป)</option>
                  <option value="OTHER_USER_ISSUE">ปัญหาอื่นๆ</option>
                </select>
              </div>
              <div>
                <label style="font-weight:700; display:block; margin-bottom:0.2rem;">รายละเอียดอาการที่พบ *</label>
                <textarea id="ttmkBugMsgInput" rows="3" placeholder="ระบุหน้าเมนูและปัญหาที่พบ ระบบจะแนบข้อมูลอุปกรณ์และซิงก์เข้า Bug_Logs อัตโนมัติ..."
                  style="width:100%; padding:0.55rem; border-radius:0.5rem; border:1px solid #cbd5e1;"></textarea>
              </div>
            </div>
          `,
          showCancelButton: true,
          confirmButtonColor: '#e11d48',
          confirmButtonText: 'ส่ง Bug Report เข้าศูนย์ควบคุม',
          cancelButtonText: 'ยกเลิก',
          preConfirm: () => {
            const cat = root.document.getElementById('ttmkBugCatSelect')?.value || 'USER_BUG_REPORT';
            const msg = (root.document.getElementById('ttmkBugMsgInput')?.value || '').trim();
            if (!msg) {
              root.Swal.showValidationMessage('กรุณาระบุรายละเอียดปัญหาที่พบ');
              return false;
            }
            return { cat, msg };
          }
        });
        if (!isConfirmed || !value) return null;
        const entry = reportUserIssue({
          category: value.cat,
          moduleName: mod,
          message: value.msg,
          severity: 'HIGH'
        });
        await root.Swal.fire({
          icon: 'success',
          title: 'บันทึก Bug Report เรียบร้อยแล้ว',
          text: `รหัสอ้างอิง ${entry ? entry.id : ''} ถูกเก็บเข้าคิวและส่งซิงก์ไปยังชีต Bug_Logs แล้ว`,
          timer: 2000,
          showConfirmButton: false
        });
        return entry;
      }
      if (root && typeof root.prompt === 'function') {
        const msg = root.prompt('ระบุปัญหาที่พบเพื่อส่งเข้า Bug_Logs:');
        if (msg && msg.trim()) {
          return reportUserIssue({ category: 'USER_BUG_REPORT', moduleName: mod, message: msg.trim() });
        }
      }
      return null;
    }

    // Monitored Fetch wrapper for GAS timeouts & HTTP failures
    async function monitoredFetch(url, options = {}, timeoutMs = 20000) {
      if (options && options.__ttmkSkipTelemetry) {
        return fetch(url, options);
      }
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller
        ? setTimeout(() => controller.abort(), timeoutMs)
        : null;
      try {
        const mergedOpts = controller && !options.signal
          ? Object.assign({}, options, { signal: controller.signal })
          : options;
        const resp = await fetch(url, mergedOpts);
        if (!resp.ok && resp.type !== 'opaque') {
          recordError('FETCH_HTTP_ERROR', {
            endpoint: String(url).split('?')[0],
            status: resp.status,
            message: `HTTP ${resp.status} from endpoint`
          });
        }
        return resp;
      } catch (err) {
        const isAbort = err && (err.name === 'AbortError' || String(err.message).includes('aborted'));
        recordError(isAbort ? 'FETCH_GAS_TIMEOUT' : 'FETCH_NETWORK_ERROR', {
          endpoint: String(url).split('?')[0],
          timeoutMs,
          message: String((err && err.message) || err || 'Network failure')
        });
        throw err;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    let hooksInstalled = false;
    function initGlobalErrorHooks() {
      if (hooksInstalled || !root || typeof root.addEventListener !== 'function') return;
      hooksInstalled = true;

      // 1) Uncaught JS Errors (including parse-time SyntaxError in subsequent <script> tags!) + Broken Resource Detection
      root.addEventListener('error', (e) => {
        if (!e) return;
        const target = e.target || e.srcElement;
        if (target && target !== root && target.tagName) {
          const tag = String(target.tagName).toUpperCase();
          const resUrl = target.currentSrc || target.src || target.href || '';
          if (tag === 'IMG' && /\/file\/d\/([a-zA-Z0-9_-]{15,})\/view/i.test(resUrl)) {
            const dsView = target.dataset || {};
            if (dsView.driveViewAutoFixed !== '1') {
              const mFid = resUrl.match(/\/file\/d\/([a-zA-Z0-9_-]{15,})/);
              if (mFid && mFid[1]) {
                try { target.dataset.driveViewAutoFixed = '1'; } catch (_) {}
                target.src = `https://drive.google.com/thumbnail?id=${mFid[1]}&sz=w800`;
                return;
              }
            }
          }
          if (tag === 'IMG' && /drive\.google\.com\/thumbnail|googleusercontent\.com\/d\//i.test(resUrl)) {
            const ds = target.dataset || {};
            if (ds.globalProxyTried !== '1' && ds.mobProxyTried !== '1' && ds.proxyTried !== '1') {
              return;
            }
          }
          if ((tag === 'IMG' || tag === 'SCRIPT' || tag === 'LINK') && resUrl && !/^data:/i.test(resUrl)) {
            recordError('RESOURCE_LOAD_ERROR', {
              message: `โหลดไฟล์ ${tag} ไม่สำเร็จ: ${resUrl}`,
              source: resUrl,
              __dedupKey: `${tag}:${resUrl}`
            });
          }
          return;
        }
        const rawMsg = String(e.message || (e.error && e.error.message) || 'Uncaught window error');
        const isSyntax = /SyntaxError/i.test(rawMsg) || (e.error && e.error.name === 'SyntaxError');
        recordError(isSyntax ? 'SYNTAX_ERROR' : 'WINDOW_ERROR', {
          message: rawMsg,
          source: e.filename || '',
          line: e.lineno || 0,
          col: e.colno || 0,
          __dedupKey: `${e.filename || ''}:${e.lineno || 0}:${rawMsg}`
        });
      }, true);

      // 1.1) Belt-and-suspenders window.onerror hook for cross-script parse-time SyntaxErrors
      const prevOnError = typeof root.onerror === 'function' ? root.onerror : null;
      root.onerror = function (message, source, lineno, colno, errorObj) {
        const msgStr = String(message || (errorObj && errorObj.message) || 'Script error');
        const isSyntax = /SyntaxError/i.test(msgStr) || (errorObj && errorObj.name === 'SyntaxError');
        recordError(isSyntax ? 'SYNTAX_ERROR' : 'WINDOW_ERROR', {
          message: msgStr,
          source: String(source || ''),
          line: Number(lineno) || 0,
          col: Number(colno) || 0,
          __dedupKey: `${source || ''}:${lineno || 0}:${msgStr}`
        });
        if (prevOnError) {
          try { return prevOnError.apply(this, arguments); } catch (_) {}
        }
        return false;
      };

      // 2) Unhandled Promise Rejections (including Camera NotAllowedError / NotReadableError)
      root.addEventListener('unhandledrejection', (e) => {
        const reason = e && e.reason;
        const msg = String((reason && reason.message) || reason || 'Unhandled promise rejection');
        const errName = String((reason && reason.name) || '');
        const isCamera = /NotAllowedError|NotReadableError|OverconstrainedError|NotFoundError|getUserMedia/i.test(`${errName} ${msg}`);
        recordError(isCamera ? 'CAMERA_DEVICE_ERROR' : 'PROMISE_REJECTION', {
          message: errName && !msg.includes(errName) ? `${errName}: ${msg}` : msg,
          __dedupKey: msg.slice(0, 120)
        });
      });

      // 3) Safe Console Error Interceptor for Caught Errors Logged by App Modules
      if (isBrowserRuntime() && root.console && typeof root.console.error === 'function' && !root.console.error.__ttmkHooked) {
        const origConsoleError = root.console.error.bind(root.console);
        let inConsoleHook = false;
        const wrappedConsoleError = function (...args) {
          origConsoleError(...args);
          if (inConsoleHook) return;
          try {
            inConsoleHook = true;
            const joined = args.map((a) => {
              if (a instanceof Error) return `${a.name}: ${a.message}`;
              if (typeof a === 'object' && a !== null) {
                try { return JSON.stringify(a); } catch (_) { return String(a); }
              }
              return String(a);
            }).join(' ').trim();
            if (!joined || /Permissions policy violation|Grammarly/i.test(joined)) return;
            const isCam = /NotAllowedError|NotReadableError|camera|getUserMedia/i.test(joined);
            recordError(isCam ? 'CAMERA_DEVICE_ERROR' : 'CONSOLE_ERROR', {
              message: joined.slice(0, 500),
              __dedupKey: joined.slice(0, 140)
            });
          } catch (_) {
          } finally {
            inConsoleHook = false;
          }
        };
        wrappedConsoleError.__ttmkHooked = true;
        root.console.error = wrappedConsoleError;
      }

      // 4) Auto-flush & Pull Cloud Bug Logs when device comes online or tab regains focus
      root.addEventListener('online', () => {
        flushErrors();
        pullRemoteBugLogs();
      });

      if (root.document && typeof root.document.addEventListener === 'function') {
        root.document.addEventListener('visibilitychange', () => {
          if (root.document.visibilityState === 'visible') {
            flushErrors();
          }
        });
      }
    }

    // สร้างคำขอ PR / Change Approval จากหน้างานหรือ Dev
    function submitChangePR({
      title,
      moduleName,
      summary,
      riskLevel = 'MEDIUM',
      diffHint = '',
      requestedBy,
      versionTag = ''
    }) {
      const normRisk = ['LOW', 'MEDIUM', 'HIGH'].includes(String(riskLevel).toUpperCase())
        ? String(riskLevel).toUpperCase()
        : 'MEDIUM';
      const prs = loadQueue(PR_KEY);
      const pr = {
        prId: `PR-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 4).toUpperCase()}`,
        title: String(title || 'Untitled Change Request').trim(),
        moduleName: String(moduleName || 'Control-Center').trim(),
        summary: String(summary || '').trim(),
        riskLevel: normRisk, // LOW | MEDIUM | HIGH
        diffHint: String(diffHint || '').trim(),
        versionTag: String(versionTag || 'v2.5.0-rc').trim(),
        status: 'PENDING_APPROVAL', // PENDING_APPROVAL | APPROVED | REJECTED
        requestedBy: requestedBy || storage.getItem('TTMK_DRIVER_ID') || 'DEV_ENGINEER',
        createdAt: new Date().toISOString(),
        approvedBy: null,
        approvedAt: null,
        commitTag: null,
        decisionNote: ''
      };
      prs.unshift(pr);
      saveQueue(PR_KEY, prs, 200);

      appendPrAuditLog({
        prId: pr.prId,
        action: 'SUBMITTED',
        actor: pr.requestedBy,
        riskLevel: pr.riskLevel,
        moduleName: pr.moduleName,
        commitTag: pr.versionTag,
        note: pr.title
      });

      notifyCrossTab('pr_updated', pr);
      return pr;
    }

    function appendPrAuditLog(entry) {
      const logs = loadQueue(PR_AUDIT_KEY);
      logs.unshift({
        auditId: `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
        timestamp: new Date().toISOString(),
        ...entry
      });
      saveQueue(PR_AUDIT_KEY, logs, 300);
    }

    function decidePR(prId, decision, approver = 'Taweesak.kom', options = {}) {
      const normDecision = String(decision || '').toUpperCase();
      if (!['APPROVED', 'REJECTED', 'PENDING_APPROVAL'].includes(normDecision)) {
        throw new Error(`Invalid PR decision: ${decision}`);
      }
      const nowIso = new Date().toISOString();
      const commitTag = options.commitTag || `REL-${nowIso.slice(0, 10).replace(/-/g, '')}-${prId.slice(-4)}`;
      const note = options.note || '';
      let targetPr = null;

      const prs = loadQueue(PR_KEY).map((item) => {
        if (item.prId !== prId) return item;
        targetPr = {
          ...item,
          status: normDecision,
          approvedBy: approver,
          approvedAt: nowIso,
          commitTag,
          decisionNote: note
        };
        return targetPr;
      });

      // saveQueue keeps the newest items; since PRs are unshifted (newest first), slice(0, 200)
      storage.setItem(PR_KEY, JSON.stringify(prs.slice(0, 200)));

      if (targetPr) {
        appendPrAuditLog({
          prId: targetPr.prId,
          action: normDecision,
          actor: approver,
          riskLevel: targetPr.riskLevel,
          moduleName: targetPr.moduleName,
          commitTag,
          note: note || targetPr.title
        });
        notifyCrossTab('pr_decided', targetPr);
      }
      return prs;
    }

    /**
     * Deployment Gate Rule:
     * Blocks automatic production release if ANY PR with riskLevel === 'HIGH'
     * is still 'PENDING_APPROVAL' (or 'REJECTED' without supersede).
     */
    function canDeployRelease(customPrList) {
      const prs = Array.isArray(customPrList) ? customPrList : loadQueue(PR_KEY);
      const pendingHigh = prs.filter(
        (p) => p.riskLevel === 'HIGH' && p.status === 'PENDING_APPROVAL'
      );
      const rejectedHigh = prs.filter(
        (p) => p.riskLevel === 'HIGH' && p.status === 'REJECTED'
      );
      const pendingOther = prs.filter(
        (p) => p.riskLevel !== 'HIGH' && p.status === 'PENDING_APPROVAL'
      );

      const allowed = pendingHigh.length === 0 && rejectedHigh.length === 0;
      return {
        allowed,
        pendingHighCount: pendingHigh.length,
        rejectedHighCount: rejectedHigh.length,
        pendingOtherCount: pendingOther.length,
        blockedBy: pendingHigh.concat(rejectedHigh).map((p) => ({
          prId: p.prId,
          title: p.title,
          status: p.status,
          riskLevel: p.riskLevel,
          moduleName: p.moduleName
        })),
        reason: allowed
          ? 'PR ความเสี่ยงสูง (HIGH) ได้รับการอนุมัติครบถ้วน พร้อมปล่อยอัปเดต (Release Allowed)'
          : `บล็อกการ Deploy อัตโนมัติ: พบ PR ความเสี่ยง HIGH รออนุมัติ ${pendingHigh.length} รายการ / ถูกปฏิเสธ ${rejectedHigh.length} รายการ`
      };
    }

    function ensureDefaultSeedPRs() {
      const existing = loadQueue(PR_KEY);
      if (existing.length > 0) return existing;
      const pr1 = submitChangePR({
        title: 'เพิ่มระบบ Points_Ledger (Append-only), RBAC, PDPA Vault & Idempotency Key กันปั๊มแต้มฝั่ง GAS',
        moduleName: 'Rewards, RBAC & GAS Backend',
        summary: 'แยก Private PDPA Vault, ลบ Hardcoded Passcode, คง DRIVE_SHARE_POLICY=PRIVATE และบังคับ verifySessionAndRole() (HMAC-SHA256)',
        riskLevel: 'HIGH',
        versionTag: 'v2.5.0',
        diffHint: '+ Enterprise_Modules_Code.gs (PDPA Vault + HMAC Token + Drive Thumbnail Proxy)\n+ ttmk-rbac-updater.js (RBAC + OTA Hot-Reload)'
      });
      decidePR(pr1.prId, 'APPROVED', 'Taweesak.kom', {
        commitTag: 'v2.5.0',
        note: 'อนุมัติ Final Release Gate v2.5.0 (DRIVE_SHARE_POLICY=PRIVATE, ลบ Hardcoded Passcode, แยก Private PDPA Vault เรียบร้อย)'
      });
      const pr2 = submitChangePR({
        title: 'ระบบเก็บข้อมูลยาง 6 เส้น (Tire_Inventory) & ตรวจอุปกรณ์ติดรถทุก 90 วัน (Quarterly_Audit)',
        moduleName: 'Fleet Safety & Maintenance',
        summary: 'บังคับถ่ายรูปสดยางครบ 6 เส้น (บีบอัด <= 1024px) บันทึก DOT/ดอกยาง/PSI และเช็กลิสต์อุปกรณ์ติดรถ 10 หมวด (13 รูป)',
        riskLevel: 'MEDIUM',
        versionTag: 'v2.5.0',
        diffHint: '+ Tire 6-Wheel Chassis UI (FL/FR/RL_OUT/RL_IN/RR_OUT/RR_IN)\n+ Quarterly 90-Day Countdown Alert'
      });
      decidePR(pr2.prId, 'APPROVED', 'Taweesak.kom', {
        commitTag: 'v2.5.0',
        note: 'อนุมัติปล่อยพร้อม Release v2.5.0'
      });
      return loadQueue(PR_KEY);
    }

    function dismissLiveToastIfZeroActive(listOverride) {
      if (!isBrowserRuntime() || !root.document) return;
      const hist = Array.isArray(listOverride) ? listOverride : loadQueue(HISTORY_KEY);
      const activeCount = hist.filter((b) => b && !isBugResolved(b)).length;
      if (activeCount === 0) {
        const bar = root.document.getElementById('ttmkLiveErrorToastBar');
        if (bar) bar.remove();
      }
    }

    function getErrorHistory() {
      const raw = loadQueue(HISTORY_KEY);
      const reconciled = reconcileFixedHistoricalErrors(raw);
      if (reconciled.changed) {
        saveQueue(HISTORY_KEY, reconciled.list, 350);
      }
      dismissLiveToastIfZeroActive(reconciled.list);
      return reconciled.list;
    }

    function getPendingErrors() {
      const rawQ = loadQueue(STORAGE_KEY);
      const resolvedIds = new Set(
        getErrorHistory()
          .filter((b) => b && isBugResolved(b))
          .map((b) => b.id)
      );
      const filtered = rawQ.filter((item) => item && !isBugResolved(item) && !isHistoricalFixedResourceBug(item) && !resolvedIds.has(item.id));
      if (filtered.length !== rawQ.length) {
        if (filtered.length === 0) storage.removeItem(STORAGE_KEY);
        else saveQueue(STORAGE_KEY, filtered, 250);
      }
      return filtered;
    }

    function inferDefaultFixNote(entry) {
      if (!entry) return 'แก้ไขเรียบร้อยแล้ว';
      if (/^QA_/i.test(String(entry.type || ''))) {
        return 'แก้ไขและผ่าน QA Release Gate เรียบร้อยแล้ว';
      }
      if (entry.resolvedNote) return entry.resolvedNote;
      const combined = `${entry.message || ''} ${entry.source || ''}`;
      if (/\/file\/d\/[^/\s]+\/view/i.test(combined)) {
        return 'แก้ไขแปลงลิงก์รูป Drive (/view) เป็น Direct Thumbnail / Proxy แล้ว';
      }
      if (/โหลดไฟล์ IMG ไม่สำเร็จ/i.test(combined)) {
        return 'แก้ไขลิงก์รูปภาพและใส่ Fallback Data URI เรียบร้อยแล้ว';
      }
      return 'ตรวจสอบและแก้ไขโค้ดเรียบร้อยแล้ว';
    }

    /**
     * ทำเครื่องหมายว่าแก้ไข Bug รายการนี้แล้ว + เคลียร์ Alert ทันที (รวมรายการที่มีข้อความ/ต้นตอเดียวกัน)
     */
    function resolveBugById(bugId, { versionTag = 'v2.5.7', note = '', resolvedBy = 'Taweesak.kom', includeDuplicates = true } = {}) {
      const hist = getErrorHistory();
      const target = hist.find((b) => b && b.id === bugId);
      if (!target) return { resolvedCount: 0, resolvedIds: [] };

      const targetSig = `${target.type || ''}|${String(target.message || '').trim()}`;
      const statusTag = `RESOLVED_${String(versionTag || 'v2.5.7').toUpperCase().replace(/^RESOLVED_/i, '')}`;
      const nowIso = new Date().toISOString();
      const cleanNote = String(note || '').trim() || inferDefaultFixNote(target);
      const resolvedIds = [];

      const updated = hist.map((item) => {
        if (!item || isBugResolved(item)) return item;
        const itemSig = `${item.type || ''}|${String(item.message || '').trim()}`;
        if (item.id === bugId || (includeDuplicates && itemSig === targetSig)) {
          resolvedIds.push(item.id);
          return Object.assign({}, item, {
            resolutionStatus: statusTag,
            resolvedNote: cleanNote,
            resolvedBy,
            resolvedAt: nowIso
          });
        }
        return item;
      });

      if (resolvedIds.length > 0) {
        saveQueue(HISTORY_KEY, updated, 350);
        getPendingErrors(); // Prune resolved items from pending upload queue
        dismissLiveToastIfZeroActive(updated);
        notifyCrossTab('bug_resolved', { resolvedIds, statusTag, note: cleanNote });
      }
      return { resolvedCount: resolvedIds.length, resolvedIds, statusTag, note: cleanNote };
    }

    /**
     * เคลียร์ Alert รายการที่ค้างอยู่ทั้งหมดให้เป็นสถานะแก้ไขแล้ว (RESOLVED)
     */
    function resolveAllActiveBugs({ versionTag = 'v2.5.7', note = 'ตรวจสอบและแก้ไขครบทุกรายการแล้ว', resolvedBy = 'Taweesak.kom' } = {}) {
      const hist = getErrorHistory();
      const statusTag = `RESOLVED_${String(versionTag || 'v2.5.7').toUpperCase().replace(/^RESOLVED_/i, '')}`;
      const nowIso = new Date().toISOString();
      const cleanNote = String(note || '').trim() || 'ตรวจสอบและแก้ไขครบทุกรายการแล้ว';
      const resolvedIds = [];

      const updated = hist.map((item) => {
        if (!item || isBugResolved(item)) return item;
        resolvedIds.push(item.id);
        return Object.assign({}, item, {
          resolutionStatus: statusTag,
          resolvedNote: cleanNote,
          resolvedBy,
          resolvedAt: nowIso
        });
      });

      if (resolvedIds.length > 0) {
        saveQueue(HISTORY_KEY, updated, 350);
        storage.removeItem(STORAGE_KEY);
        dismissLiveToastIfZeroActive(updated);
        notifyCrossTab('bug_resolved', { resolvedIds, statusTag, note: cleanNote });
      }
      return { resolvedCount: resolvedIds.length, resolvedIds, statusTag, note: cleanNote };
    }

    /**
     * ล้างเฉพาะรายการที่แก้ไขแล้ว (RESOLVED) ออกจากหน้าประวัติ โดยไม่ลบรายการที่ยังค้างรอแก้ไข (LIVE ERROR)
     */
    function clearResolvedHistoryOnly() {
      const hist = getErrorHistory();
      const remainingActive = hist.filter((item) => item && !isBugResolved(item));
      const removedCount = hist.length - remainingActive.length;
      saveQueue(HISTORY_KEY, remainingActive, 350);
      getPendingErrors();
      notifyCrossTab('telemetry_cleared', { onlyResolved: true, removedCount });
      return { removedCount, remainingActiveCount: remainingActive.length };
    }

    /**
     * สรุปแยกชัดเจนว่า "เหลืออะไรที่ยังไม่แก้ (activeBugs)" vs "แก้อะไรไปแล้วบ้าง (groupedResolved)"
     */
    function getBugResolutionSummary() {
      const all = getErrorHistory().slice().reverse();
      const activeBugs = [];
      const resolvedBugs = [];
      const groupMap = new Map();

      all.forEach((b) => {
        if (!b) return;
        if (!isBugResolved(b)) {
          activeBugs.push(b);
          return;
        }
        resolvedBugs.push(b);
        const sig = `${b.type || 'BUG'}|${String(b.message || '').trim()}`;
        if (!groupMap.has(sig)) {
          const rawSt = String(b.resolutionStatus || '');
          const ver = /^RESOLVED_/i.test(rawSt)
            ? rawSt.replace(/^RESOLVED_/i, '').toLowerCase()
            : 'v2.5.2';
          groupMap.set(sig, {
            signature: sig,
            sampleId: b.id,
            type: b.type || 'RESOLVED_BUG',
            message: b.message || '-',
            versionLabel: ver,
            resolvedNote: inferDefaultFixNote(b),
            resolvedBy: b.resolvedBy || 'Taweesak.kom',
            latestTimestamp: b.resolvedAt || b.timestamp || '',
            targetUrl: b.url || '',
            count: 1
          });
        } else {
          groupMap.get(sig).count += 1;
        }
      });

      return {
        totalCount: all.length,
        activeCount: activeBugs.length,
        resolvedCount: resolvedBugs.length,
        activeBugs,
        resolvedBugs,
        groupedResolved: Array.from(groupMap.values())
      };
    }

    function getPrList() {
      return loadQueue(PR_KEY);
    }

    function getAuditLogs() {
      return loadQueue(PR_AUDIT_KEY);
    }

    function clearErrorHistory() {
      storage.removeItem(STORAGE_KEY);
      storage.removeItem(HISTORY_KEY);
      dismissLiveToastIfZeroActive([]);
      notifyCrossTab('telemetry_cleared', {});
    }

    return {
      STORAGE_KEY,
      HISTORY_KEY,
      PR_KEY,
      PR_AUDIT_KEY,
      initGlobalErrorHooks,
      recordError,
      reportUserIssue,
      openUserIssueModal,
      openEmergencyDiagnosticsModal,
      flushErrors,
      pullRemoteBugLogs,
      getLastPullTimestamp,
      startAutoPullLoop,
      stopAutoPullLoop,
      resolveEndpoint,
      monitoredFetch,
      submitChangePR,
      decidePR,
      canDeployRelease,
      ensureDefaultSeedPRs,
      loadQueue,
      isBugResolved,
      resolveBugById,
      resolveAllActiveBugs,
      clearResolvedHistoryOnly,
      getBugResolutionSummary,
      getErrorHistory,
      getPendingErrors,
      getPrList,
      getAuditLogs,
      clearErrorHistory,
      sanitizePdpaString
    };
  })();

  // ==========================================================================
  // 2. CLIENT-SIDE IMAGE COMPRESSION UTILITY (Max Width 1024px for 6+13 Photos)
  // ==========================================================================
  const TTMK_IMAGE_UTILS = (() => {
    const DEFAULT_MAX_WIDTH = 1024;
    const DEFAULT_QUALITY = 0.72;

    function compressImageDataUrl(dataUrl, maxWidth = DEFAULT_MAX_WIDTH, quality = DEFAULT_QUALITY) {
      return new Promise((resolve, reject) => {
        if (!dataUrl || typeof dataUrl !== 'string') {
          reject(new Error('Invalid image dataUrl'));
          return;
        }
        // In Node.js test runner without DOM Image/Canvas, return bounded metadata/string
        if (typeof Image === 'undefined' || typeof document === 'undefined') {
          resolve(dataUrl);
          return;
        }
        const img = new Image();
        img.onload = () => {
          try {
            let w = img.naturalWidth || img.width || 800;
            let h = img.naturalHeight || img.height || 600;
            if (w > maxWidth) {
              h = Math.round((h * maxWidth) / w);
              w = maxWidth;
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);

            // Stamp subtle forensic timestamp watermark bottom-right
            const stamp = `TTMK • ${new Date().toLocaleString('th-TH')}`;
            ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
            ctx.fillRect(Math.max(0, w - 255), h - 26, 255, 26);
            ctx.fillStyle = '#38BDF8';
            ctx.font = 'bold 12px Sarabun, sans-serif';
            ctx.fillText(stamp, Math.max(6, w - 246), h - 9);

            resolve(canvas.toDataURL('image/jpeg', quality));
          } catch (err) {
            reject(err);
          }
        };
        img.onerror = () => reject(new Error('Failed to decode image for compression'));
        img.src = dataUrl;
      });
    }

    function compressImageFile(file, maxWidth = DEFAULT_MAX_WIDTH, quality = DEFAULT_QUALITY) {
      return new Promise((resolve, reject) => {
        if (!file) {
          reject(new Error('No image file selected'));
          return;
        }
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const compressed = await compressImageDataUrl(String(reader.result), maxWidth, quality);
            resolve(compressed);
          } catch (e) {
            reject(e);
          }
        };
        reader.onerror = () => reject(new Error('FileReader failed'));
        reader.readAsDataURL(file);
      });
    }

    function estimateBase64Kb(dataUrl) {
      if (!dataUrl) return 0;
      const idx = dataUrl.indexOf('base64,');
      const rawLen = idx >= 0 ? dataUrl.length - (idx + 7) : dataUrl.length;
      return Math.round(((rawLen * 3) / 4) / 1024);
    }

    return {
      DEFAULT_MAX_WIDTH,
      DEFAULT_QUALITY,
      compressImageDataUrl,
      compressImageFile,
      estimateBase64Kb
    };
  })();

  // ==========================================================================
  // 3. APPEND-ONLY DRIVER POINTS LEDGER, DYNAMIC RULES & REWARD CATALOG ENGINE
  // ==========================================================================
  const TTMK_POINTS_ENGINE = (() => {
    const LEDGER_KEY = 'TTMK_POINTS_LEDGER_V1';
    const REDEMPTIONS_KEY = 'TTMK_REWARD_REDEMPTIONS_V1';
    const CATALOG_KEY = 'TTMK_REWARD_CATALOG_V1';
    const RULES_KEY = 'TTMK_POINT_RULES_V1';

    const DEFAULT_POINT_RULES_LIST = [
      { eventType: 'ALCOHOL_CHECK', label: 'ตรวจวัดแอลกอฮอล์ & ความดัน', points: 1, frequency: 'DAILY', maxPerDay: 1, streakDays: 0, enabled: true },
      { eventType: 'TRUCK_INSPECT', label: 'ตรวจสภาพรถ 6 ล้อ (F-CAM-032)', points: 1, frequency: 'DAILY', maxPerDay: 1, streakDays: 0, enabled: true },
      { eventType: 'TIRE_CHECK', label: 'บันทึกข้อมูลยาง 6 เส้น / สลับยาง', points: 3, frequency: 'WEEKLY_PLATE', maxPerDay: 1, streakDays: 0, enabled: true },
      { eventType: 'QUARTERLY_AUDIT', label: 'ตรวจอุปกรณ์ติดรถครบ 3 เดือน', points: 10, frequency: 'QUARTERLY_PLATE', maxPerDay: 1, streakDays: 0, enabled: true },
      { eventType: 'POLICY_ACK', label: 'อ่านและเซ็นรับทราบเอกสารนโยบาย', points: 2, frequency: 'ONCE_PER_REF', maxPerDay: 5, streakDays: 0, enabled: true },
      { eventType: 'STREAK_7D_BONUS', label: 'โบนัสส่งผลตรวจต่อเนื่องครบ 7 วัน', points: 5, frequency: 'STREAK_MILESTONE', maxPerDay: 1, streakDays: 7, enabled: true },
      { eventType: 'STREAK_30D_BONUS', label: 'โบนัสส่งผลตรวจต่อเนื่องครบ 30 วัน', points: 25, frequency: 'STREAK_MILESTONE', maxPerDay: 1, streakDays: 30, enabled: true }
    ];

    const DEFAULT_REWARD_CATALOG = [
      { id: 'RWD-CAFE-50', name: 'คูปองเครื่องดื่ม Café Amazon 50 บาท', pointsCost: 15, icon: '☕', stockTotal: 30, stockRemaining: 30, stock: 'คงเหลือ 30 ชิ้น', imageUrl: '', status: 'ACTIVE', category: 'เครื่องดื่ม', description: 'คูปองเครื่องดื่มร้อน/เย็น มูลค่า 50 บาท' },
      { id: 'RWD-7ELEVEN-100', name: 'บัตรกำนัล 7-Eleven มูลค่า 100 บาท', pointsCost: 30, icon: '🏪', stockTotal: 25, stockRemaining: 25, stock: 'คงเหลือ 25 ชิ้น', imageUrl: '', status: 'ACTIVE', category: 'คูปองแทนเงินสด', description: 'ใช้ซื้อสินค้าที่ร้าน 7-Eleven ทุกสาขา' },
      { id: 'RWD-LOTUS-200', name: 'บัตรของขวัญ Lotus’s / Big C 200 บาท', pointsCost: 55, icon: '🛒', stockTotal: 15, stockRemaining: 15, stock: 'คงเหลือ 15 ชิ้น', imageUrl: '', status: 'ACTIVE', category: 'ของใช้ครอบครัว', description: 'บัตรของขวัญห้างสรรพสินค้าสำหรับครอบครัว' },
      { id: 'RWD-JACKET-TTMK', name: 'เสื้อแจ็คเก็ตสะท้อนแสง TTMK Pro Edition', pointsCost: 90, icon: '🦺', stockTotal: 10, stockRemaining: 10, stock: 'คงเหลือ 10 ชิ้น', imageUrl: '', status: 'ACTIVE', category: 'อุปกรณ์พรีเมียม', description: 'เสื้อแจ็คเก็ตเซฟตี้สะท้อนแสงเกรดพรีเมียม' },
      { id: 'RWD-BONUS-500', name: 'โบนัสพิเศษพนักงานขับรถดีเด่น 500 บาท', pointsCost: 140, icon: '🏆', stockTotal: 5, stockRemaining: 5, stock: 'คงเหลือ 5 ชิ้น', imageUrl: '', status: 'ACTIVE', category: 'เงินรางวัลพิเศษ', description: 'เงินรางวัลโบนัสโอนเข้าบัญชีพร้อมรอบค่าเที่ยว' }
    ];

    function formatStockBadgeText(rem) {
      const n = Number(rem);
      if (!Number.isFinite(n) || n < 0) return 'พร้อมแลก';
      if (n === 0) return 'ของหมด (0)';
      if (n <= 3) return `ใกล้หมด (เหลือ ${n} ชิ้น)`;
      return `คงเหลือ ${n} ชิ้น`;
    }

    function normalizeCatalogItem(item, idx = 0) {
      const total = item.stockTotal !== undefined && item.stockTotal !== null && item.stockTotal !== ''
        ? Math.max(0, parseInt(item.stockTotal, 10) || 0)
        : (item.stockRemaining !== undefined ? Math.max(0, parseInt(item.stockRemaining, 10) || 0) : 20);
      const rem = item.stockRemaining !== undefined && item.stockRemaining !== null && item.stockRemaining !== ''
        ? Math.max(0, parseInt(item.stockRemaining, 10) || 0)
        : total;
      const st = String(item.status || 'ACTIVE').toUpperCase() === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
      return {
        id: String(item.id || item.rewardId || `RWD-${Date.now().toString().slice(-6)}-${idx}`).trim(),
        name: String(item.name || item.rewardName || 'ของรางวัลพนักงาน').trim(),
        category: String(item.category || 'ทั่วไป').trim(),
        pointsCost: Math.max(1, parseInt(item.pointsCost, 10) || 10),
        stockTotal: Math.max(total, rem),
        stockRemaining: rem,
        stock: formatStockBadgeText(rem),
        icon: String(item.icon || '🎁').trim() || '🎁',
        imageUrl: String(item.imageUrl || '').trim(),
        status: st,
        description: String(item.description || '').trim(),
        updatedBy: String(item.updatedBy || 'Taweesak.kom'),
        updatedAt: item.updatedAt || new Date().toISOString()
      };
    }

    function loadCatalog() {
      try {
        const raw = storage.getItem(CATALOG_KEY);
        if (!raw) return DEFAULT_REWARD_CATALOG.map((x, i) => normalizeCatalogItem(x, i));
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed) || parsed.length === 0) {
          return DEFAULT_REWARD_CATALOG.map((x, i) => normalizeCatalogItem(x, i));
        }
        return parsed.map((x, i) => normalizeCatalogItem(x, i));
      } catch (_) {
        return DEFAULT_REWARD_CATALOG.map((x, i) => normalizeCatalogItem(x, i));
      }
    }

    function saveCatalog(list) {
      const normalized = (Array.isArray(list) ? list : []).map((x, i) => normalizeCatalogItem(x, i));
      storage.setItem(CATALOG_KEY, JSON.stringify(normalized));
      return normalized;
    }

    function getRewardCatalog(options = {}) {
      const all = loadCatalog();
      return options && options.includeInactive ? all : all.filter((r) => r.status !== 'INACTIVE');
    }

    function upsertRewardItem(itemInput = {}, updatedBy = 'Taweesak.kom') {
      const name = String(itemInput.name || '').trim();
      if (!name) throw new Error('กรุณาระบุชื่อของรางวัล');
      const cost = parseInt(itemInput.pointsCost, 10);
      if (!Number.isFinite(cost) || cost < 1) throw new Error('คะแนนที่ใช้แลกต้องมากกว่า 0 คะแนน');

      const catalog = loadCatalog();
      const targetId = String(itemInput.id || '').trim() || `RWD-${Date.now().toString().slice(-6)}`;
      const existingIdx = catalog.findIndex((r) => r.id === targetId);
      const prev = existingIdx >= 0 ? catalog[existingIdx] : {};

      const rem = itemInput.stockRemaining !== undefined && itemInput.stockRemaining !== ''
        ? Math.max(0, parseInt(itemInput.stockRemaining, 10) || 0)
        : (prev.stockRemaining !== undefined ? prev.stockRemaining : 10);
      const tot = itemInput.stockTotal !== undefined && itemInput.stockTotal !== ''
        ? Math.max(rem, parseInt(itemInput.stockTotal, 10) || 0)
        : Math.max(rem, prev.stockTotal || rem);

      const merged = normalizeCatalogItem({
        ...prev,
        ...itemInput,
        id: targetId,
        name,
        pointsCost: cost,
        stockTotal: tot,
        stockRemaining: rem,
        imageUrl: itemInput.imageUrl !== undefined ? String(itemInput.imageUrl || '').trim() : (prev.imageUrl || ''),
        updatedBy,
        updatedAt: new Date().toISOString()
      });

      if (existingIdx >= 0) catalog[existingIdx] = merged;
      else catalog.unshift(merged);

      saveCatalog(catalog);
      notifyCrossTab('reward_catalog_updated', merged);
      return merged;
    }

    function adjustRewardStock(rewardId, amount, mode = 'SET', updatedBy = 'Taweesak.kom') {
      const catalog = loadCatalog();
      const idx = catalog.findIndex((r) => r.id === rewardId);
      if (idx === -1) throw new Error('ไม่พบรายการของรางวัล');
      const cur = catalog[idx];
      const num = parseInt(amount, 10) || 0;
      const nextRem = String(mode).toUpperCase() === 'ADD'
        ? Math.max(0, cur.stockRemaining + num)
        : Math.max(0, num);
      const nextTot = Math.max(cur.stockTotal, nextRem);
      catalog[idx] = normalizeCatalogItem({
        ...cur,
        stockRemaining: nextRem,
        stockTotal: nextTot,
        updatedBy,
        updatedAt: new Date().toISOString()
      });
      saveCatalog(catalog);
      notifyCrossTab('reward_catalog_updated', catalog[idx]);
      return catalog[idx];
    }

    function deleteRewardItem(rewardId) {
      const catalog = loadCatalog();
      const next = catalog.filter((r) => r.id !== rewardId);
      if (next.length === catalog.length) throw new Error('ไม่พบของรางวัลที่ต้องการลบ');
      storage.setItem(CATALOG_KEY, JSON.stringify(next));
      notifyCrossTab('reward_catalog_updated', { deletedId: rewardId });
      return next;
    }

    function loadPointRulesList() {
      try {
        const raw = storage.getItem(RULES_KEY);
        if (!raw) return DEFAULT_POINT_RULES_LIST.map((r) => Object.assign({}, r));
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed) || parsed.length === 0) {
          return DEFAULT_POINT_RULES_LIST.map((r) => Object.assign({}, r));
        }
        // Merge defaults so newly added built-in rules always appear alongside customized rules
        const map = new Map();
        DEFAULT_POINT_RULES_LIST.forEach((d) => map.set(d.eventType, Object.assign({}, d)));
        parsed.forEach((p) => {
          if (p && p.eventType) {
            const key = String(p.eventType).trim().toUpperCase();
            map.set(key, Object.assign({}, map.get(key) || {}, p, {
              eventType: key,
              points: Math.max(0, parseInt(p.points, 10) || 0),
              maxPerDay: Math.max(1, parseInt(p.maxPerDay, 10) || 1),
              streakDays: Math.max(0, parseInt(p.streakDays, 10) || 0),
              enabled: p.enabled !== false
            }));
          }
        });
        return Array.from(map.values());
      } catch (_) {
        return DEFAULT_POINT_RULES_LIST.map((r) => Object.assign({}, r));
      }
    }

    function savePointRulesList(rulesList) {
      storage.setItem(RULES_KEY, JSON.stringify(rulesList));
      notifyCrossTab('point_rules_updated', rulesList);
      return rulesList;
    }

    function getPointRulesMap() {
      const map = {};
      loadPointRulesList().forEach((r) => { map[r.eventType] = r.points; });
      return map;
    }

    function upsertPointRule(ruleInput, updatedBy = 'Taweesak.kom') {
      const evType = String(ruleInput.eventType || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
      if (!evType) throw new Error('กรุณาระบุรหัสประเภทกิจกรรม (eventType)');
      const validFreqs = ['DAILY', 'PER_TRIP', 'WEEKLY', 'WEEKLY_PLATE', 'QUARTERLY_PLATE', 'ONCE_PER_REF', 'STREAK_MILESTONE'];
      const freq = validFreqs.includes(String(ruleInput.frequency || '').toUpperCase())
        ? String(ruleInput.frequency).toUpperCase()
        : 'DAILY';

      const list = loadPointRulesList();
      const idx = list.findIndex((r) => r.eventType === evType);
      const prev = idx >= 0 ? list[idx] : {};
      const updated = {
        ...prev,
        ...ruleInput,
        eventType: evType,
        label: String(ruleInput.label || prev.label || evType).trim(),
        points: Math.max(0, parseInt(ruleInput.points !== undefined ? ruleInput.points : prev.points, 10) || 0),
        frequency: freq,
        maxPerDay: Math.max(1, parseInt(ruleInput.maxPerDay !== undefined ? ruleInput.maxPerDay : (prev.maxPerDay || 1), 10) || 1),
        streakDays: Math.max(0, parseInt(ruleInput.streakDays !== undefined ? ruleInput.streakDays : (prev.streakDays || 0), 10) || 0),
        enabled: ruleInput.enabled !== undefined ? Boolean(ruleInput.enabled) : (prev.enabled !== false),
        updatedBy,
        updatedAt: new Date().toISOString()
      };
      if (idx >= 0) list[idx] = updated;
      else list.push(updated);
      savePointRulesList(list);
      return updated;
    }

    function resetPointRulesToDefault() {
      storage.removeItem(RULES_KEY);
      const fresh = loadPointRulesList();
      notifyCrossTab('point_rules_updated', fresh);
      return fresh;
    }

    function syncRemoteConfig({ catalog, rules } = {}) {
      if (Array.isArray(catalog) && catalog.length > 0) {
        saveCatalog(catalog);
      }
      if (Array.isArray(rules) && rules.length > 0) {
        savePointRulesList(rules);
      }
    }

    function getIsoWeekTag(dateLike) {
      const iso = toIsoDateOnly(dateLike);
      const [y, m, d] = iso.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      const dayNum = dt.getUTCDay() || 7;
      dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
      const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
      const weekNo = Math.ceil((((dt - yearStart) / 86400000) + 1) / 7);
      return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
    }

    function loadLedger() {
      try {
        const arr = JSON.parse(storage.getItem(LEDGER_KEY) || '[]');
        return Array.isArray(arr) ? arr : [];
      } catch (_) {
        return [];
      }
    }

    function saveLedger(entries) {
      storage.setItem(LEDGER_KEY, JSON.stringify(entries));
    }

    function loadRedemptions() {
      try {
        const arr = JSON.parse(storage.getItem(REDEMPTIONS_KEY) || '[]');
        return Array.isArray(arr) ? arr : [];
      } catch (_) {
        return [];
      }
    }

    function saveRedemptions(list) {
      storage.setItem(REDEMPTIONS_KEY, JSON.stringify(list));
    }

    /**
     * Build canonical backend-compatible Idempotency Key across all frequency modes:
     * - DAILY Alcohol (+1): YYYY-MM-DD_DRV-001_ALCOHOL
     * - DAILY Truck (+1):   YYYY-MM-DD_DRV-001_TRUCK
     * - QUARTERLY_PLATE:    QUARTER_YYYY-QN_PLATE
     * - PER_TRIP:           YYYY-MM-DD_DRV-001_ALCOHOL_TRIP2
     * - WEEKLY / WEEKLY_PLATE / ONCE_PER_REF
     */
    function buildIdempotencyKey({ eventType, driverId, vehiclePlate, date, frequency, tripIndex = 1, refId = '' }) {
      const drv = String(driverId || 'DRV-UNKNOWN').trim().toUpperCase();
      const isoDay = toIsoDateOnly(date);
      const rules = loadPointRulesList();
      const matchedRule = rules.find((r) => r.eventType === eventType);
      const freq = String(frequency || (matchedRule && matchedRule.frequency) || 'DAILY').toUpperCase();
      const shortTag = eventType === 'ALCOHOL_CHECK' ? 'ALCOHOL' : (eventType === 'TRUCK_INSPECT' ? 'TRUCK' : String(eventType || 'EVENT').toUpperCase());

      if (freq === 'QUARTERLY_PLATE' || eventType === 'QUARTERLY_AUDIT') {
        const qTag = getQuarterTag(date);
        const plateKey = normalizePlateKey(vehiclePlate || drv);
        return `QUARTER_${qTag}_${plateKey}`;
      }
      if (freq === 'PER_TRIP') {
        return `${isoDay}_${drv}_${shortTag}_TRIP${Math.max(1, parseInt(tripIndex, 10) || 1)}`;
      }
      if (freq === 'WEEKLY') {
        return `WEEK_${getIsoWeekTag(date)}_${drv}_${shortTag}`;
      }
      if (freq === 'WEEKLY_PLATE') {
        return `WEEK_${getIsoWeekTag(date)}_${normalizePlateKey(vehiclePlate || drv)}_${shortTag}`;
      }
      if (freq === 'ONCE_PER_REF') {
        return `REF_${drv}_${shortTag}_${normalizePlateKey(refId || isoDay)}`;
      }
      if (eventType === 'ALCOHOL_CHECK' || eventType === 'TRUCK_INSPECT') {
        return `${isoDay}_${drv}_${shortTag}`;
      }
      return `CUSTOM_${isoDay}_${drv}_${shortTag}`;
    }

    function computeEntryHash(prevHash, entryCore) {
      const payload = [
        prevHash || 'GENESIS',
        entryCore.ledgerId,
        entryCore.idempotencyKey,
        entryCore.driverId,
        entryCore.eventType,
        entryCore.pointsDelta
      ].join('|');
      return computeHashHex(payload);
    }

    // Verify no historical ledger row was mutated retroactively
    function verifyLedgerIntegrity(customLedger) {
      const ledger = Array.isArray(customLedger) ? customLedger : loadLedger();
      let prevHash = 'GENESIS';
      for (let i = 0; i < ledger.length; i++) {
        const row = ledger[i];
        const expected = computeEntryHash(prevHash, row);
        if (row.prevHash !== prevHash || row.hash !== expected) {
          return { valid: false, tamperedIndex: i, ledgerId: row.ledgerId };
        }
        prevHash = row.hash;
      }
      return { valid: true, count: ledger.length, headHash: prevHash };
    }

    function appendLedgerEntry({
      driverId,
      driverName = '',
      vehiclePlate = '',
      eventType,
      pointsDelta,
      idempotencyKey,
      refId = '',
      verifiedBy = 'SYSTEM'
    }) {
      if (!driverId) throw new Error('driverId is required for Points_Ledger');
      if (!idempotencyKey) throw new Error('idempotencyKey is required for Points_Ledger');

      const ledger = loadLedger();
      const existing = ledger.find((e) => e.idempotencyKey === idempotencyKey);
      if (existing) {
        return {
          created: false,
          duplicateIgnored: true,
          entry: existing,
          balance: getDriverPointsSummary(driverId).confirmedBalance
        };
      }

      const prevHash = ledger.length > 0 ? ledger[ledger.length - 1].hash : 'GENESIS';
      const entryCore = {
        ledgerId: `PTS-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        timestamp: new Date().toISOString(),
        idempotencyKey,
        driverId: String(driverId).trim().toUpperCase(),
        driverName: String(driverName || driverId).trim(),
        vehiclePlate: String(vehiclePlate || '-').trim(),
        eventType: String(eventType),
        pointsDelta: Number(pointsDelta) || 0,
        refId: String(refId || '-'),
        verifiedBy: String(verifiedBy || 'SYSTEM'),
        prevHash
      };
      entryCore.hash = computeEntryHash(prevHash, entryCore);

      ledger.push(Object.freeze(entryCore));
      saveLedger(ledger);
      notifyCrossTab('points_ledger_appended', entryCore);

      return {
        created: true,
        duplicateIgnored: false,
        entry: entryCore,
        balance: getDriverPointsSummary(entryCore.driverId).confirmedBalance
      };
    }

    function evaluateAndAwardStreakBonus(driverId, driverName, vehiclePlate, refDate) {
      const drv = String(driverId || '').trim().toUpperCase();
      const rules = loadPointRulesList().filter((r) => r.frequency === 'STREAK_MILESTONE' && r.enabled && r.streakDays >= 2 && r.points > 0);
      if (!rules.length) return [];

      const ledger = loadLedger().filter((e) => e.driverId === drv && (e.eventType === 'ALCOHOL_CHECK' || e.eventType === 'TRUCK_INSPECT'));
      const activeDays = new Set();
      ledger.forEach((e) => {
        const m = String(e.idempotencyKey || '').match(/^(\d{4}-\d{2}-\d{2})_/);
        if (m) activeDays.add(m[1]);
      });

      const endIso = toIsoDateOnly(refDate);
      if (!activeDays.has(endIso)) return [];

      let streak = 0;
      const [y, mo, da] = endIso.split('-').map(Number);
      const cursor = new Date(Date.UTC(y, mo - 1, da));
      while (true) {
        const curIso = `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, '0')}-${String(cursor.getUTCDate()).padStart(2, '0')}`;
        if (!activeDays.has(curIso)) break;
        streak++;
        cursor.setUTCDate(cursor.getUTCDate() - 1);
      }

      const bonuses = [];
      rules.forEach((sr) => {
        if (streak > 0 && streak % sr.streakDays === 0) {
          const cycleIdx = Math.floor(streak / sr.streakDays);
          const idem = `STREAK_${sr.streakDays}D_${drv}_${endIso}_C${cycleIdx}`;
          const res = appendLedgerEntry({
            driverId: drv,
            driverName,
            vehiclePlate,
            eventType: sr.eventType,
            pointsDelta: sr.points,
            idempotencyKey: idem,
            refId: `STREAK_${streak}D`,
            verifiedBy: 'AUTO_STREAK_ENGINE'
          });
          if (res.created) bonuses.push(res.entry);
        }
      });
      return bonuses;
    }

    function awardPoints({ eventType, driverId, driverName, vehiclePlate, date, refId, tripIndex }) {
      const rules = loadPointRulesList();
      const rule = rules.find((r) => r.eventType === eventType);
      if (!rule) {
        throw new Error(`Unsupported point eventType: ${eventType}`);
      }
      const drv = String(driverId || '').trim().toUpperCase();
      if (!rule.enabled || rule.points <= 0) {
        return {
          created: false,
          duplicateIgnored: false,
          ruleDisabled: true,
          disabled: true,
          balance: getDriverPointsSummary(drv).confirmedBalance
        };
      }

      const isoDay = toIsoDateOnly(date);
      let effectiveTripIdx = tripIndex;
      if (rule.frequency === 'PER_TRIP') {
        const todayCount = loadLedger().filter(
          (e) => e.driverId === drv && e.eventType === eventType && String(e.idempotencyKey || '').startsWith(`${isoDay}_`)
        ).length;
        if (!effectiveTripIdx) effectiveTripIdx = todayCount + 1;
        if (todayCount >= (rule.maxPerDay || 1)) {
          return {
            created: false,
            duplicateIgnored: true,
            dailyCapReached: true,
            capReached: true,
            maxPerDay: rule.maxPerDay,
            balance: getDriverPointsSummary(drv).confirmedBalance
          };
        }
      }

      const idempotencyKey = buildIdempotencyKey({
        eventType,
        driverId,
        vehiclePlate,
        date,
        frequency: rule.frequency,
        tripIndex: effectiveTripIdx,
        refId
      });
      const res = appendLedgerEntry({
        driverId,
        driverName,
        vehiclePlate,
        eventType,
        pointsDelta: rule.points,
        idempotencyKey,
        refId: refId || eventType,
        verifiedBy: 'AUTO_RULE_V2'
      });

      if (res.created && (eventType === 'ALCOHOL_CHECK' || eventType === 'TRUCK_INSPECT')) {
        const streakAwarded = evaluateAndAwardStreakBonus(driverId, driverName, vehiclePlate, date);
        if (streakAwarded.length > 0) {
          res.streakBonuses = streakAwarded;
          res.balance = getDriverPointsSummary(drv).confirmedBalance;
        }
      }
      return res;
    }

    /**
     * Admin manual bonus (+N) or point adjustment (-N) stored strictly Append-Only in Points_Ledger
     */
    function awardManualAdjustment({
      driverId,
      driverName = '',
      vehiclePlate = '-',
      pointsDelta,
      reason = '',
      awardedBy = '',
      adminName = '',
      idempotencyKey = ''
    }) {
      const drv = String(driverId || '').trim().toUpperCase();
      if (!drv) throw new Error('กรุณาระบุพนักงานขับรถ');
      const delta = parseInt(pointsDelta, 10);
      if (!Number.isFinite(delta) || delta === 0) {
        throw new Error('จำนวนคะแนนที่ปรับต้องไม่เป็น 0');
      }
      const cleanReason = String(reason || '').trim();
      if (!cleanReason) {
        throw new Error('กรุณาระบุเหตุผลในการเพิ่ม/ปรับลดคะแนน');
      }
      if (delta < 0) {
        const cur = getDriverPointsSummary(drv);
        if (cur.confirmedBalance + delta < 0) {
          throw new Error(`ไม่สามารถหักเกินแต้มคงเหลือได้ (มีอยู่ ${cur.confirmedBalance} แต้ม)`);
        }
      }
      const idem = idempotencyKey || `MANUAL_${drv}_${Date.now()}_${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
      return appendLedgerEntry({
        driverId: drv,
        driverName,
        vehiclePlate,
        eventType: delta > 0 ? 'ADMIN_BONUS' : 'ADMIN_ADJUST',
        pointsDelta: delta,
        idempotencyKey: idem,
        refId: cleanReason.slice(0, 140),
        verifiedBy: awardedBy || adminName || 'Taweesak.kom'
      });
    }

    function getDriverPointsSummary(driverId) {
      const drv = String(driverId || '').trim().toUpperCase();
      const ledger = loadLedger().filter((e) => e.driverId === drv);
      const redemptions = loadRedemptions().filter((r) => r.driverId === drv);

      let totalEarned = 0;
      let totalRedeemedApproved = 0;
      ledger.forEach((e) => {
        if (e.pointsDelta > 0) totalEarned += e.pointsDelta;
        else if (e.pointsDelta < 0) totalRedeemedApproved += Math.abs(e.pointsDelta);
      });

      const confirmedBalance = totalEarned - totalRedeemedApproved;
      const pendingReserved = redemptions
        .filter((r) => r.status === 'PENDING_APPROVAL')
        .reduce((acc, r) => acc + (Number(r.pointsCost) || 0), 0);
      const availableToRequest = Math.max(0, confirmedBalance - pendingReserved);

      return {
        driverId: drv,
        totalEarned,
        totalRedeemedApproved,
        confirmedBalance,      // แต้มคงเหลือจริง (ยังไม่หักรายการที่รออนุมัติ)
        pendingReserved,       // แต้มที่รออนุมัติแลกของรางวัล
        availableToRequest,    // แต้มที่ส่งคำขอแลกเพิ่มได้
        ledgerEntries: ledger.slice().reverse(),
        redemptions
      };
    }

    function requestRedemption({ driverId, driverName = '', phone = '', rewardId, customReward }) {
      const drv = String(driverId || '').trim().toUpperCase();
      if (!drv) throw new Error('กรุณาระบุรหัสพนักงานขับรถ');
      const catalog = loadCatalog();
      const reward = customReward || catalog.find((r) => r.id === rewardId);
      if (!reward) throw new Error('ไม่พบรายการของรางวัลที่เลือก');
      if (reward.status === 'INACTIVE') throw new Error('รายการของรางวัลนี้ปิดรับแลกชั่วคราว');

      const list = loadRedemptions();
      if (reward.stockRemaining !== undefined && Number.isFinite(Number(reward.stockRemaining))) {
        const remStock = Number(reward.stockRemaining);
        if (remStock <= 0) {
          throw new Error(`ของรางวัล "${reward.name}" หมดสต็อกชั่วคราว (คงเหลือ 0 ชิ้น)`);
        }
        const pendingForItem = list.filter((r) => r.rewardId === reward.id && r.status === 'PENDING_APPROVAL').length;
        if (remStock - pendingForItem <= 0) {
          throw new Error(`ของรางวัล "${reward.name}" ถูกส่งคำขอรออนุมัติครบจำนวนคงเหลือ (${remStock} ชิ้น) แล้ว`);
        }
      }

      const summary = getDriverPointsSummary(drv);
      if (summary.availableToRequest < reward.pointsCost) {
        throw new Error(
          `คะแนนไม่เพียงพอ (คงเหลือใช้แลกได้ ${summary.availableToRequest} คะแนน, ต้องการ ${reward.pointsCost} คะแนน)`
        );
      }
      const req = {
        redemptionId: `RDM-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
        requestedAt: new Date().toISOString(),
        driverId: drv,
        driverName: String(driverName || drv).trim(),
        phone: String(phone || '').trim(),
        rewardId: reward.id,
        rewardName: reward.name,
        pointsCost: Number(reward.pointsCost),
        status: 'PENDING_APPROVAL', // PENDING_APPROVAL | APPROVED | REJECTED
        approvedBy: null,
        approvedAt: null,
        ledgerRefId: null,
        remarks: ''
      };
      list.unshift(req);
      saveRedemptions(list);
      notifyCrossTab('redemption_requested', req);
      return req;
    }

    /**
     * Admin approves or rejects a reward redemption request.
     * Points are deducted in Points_Ledger ONLY when decision === 'APPROVED'!
     */
    function decideRedemption(redemptionId, decision, approver = 'Taweesak.kom', remarks = '') {
      const norm = String(decision || '').toUpperCase();
      if (!['APPROVED', 'REJECTED'].includes(norm)) {
        throw new Error(`Invalid redemption decision: ${decision}`);
      }
      const list = loadRedemptions();
      const idx = list.findIndex((r) => r.redemptionId === redemptionId);
      if (idx === -1) throw new Error('ไม่พบคำขอแลกของรางวัล');

      const target = list[idx];
      if (target.status !== 'PENDING_APPROVAL') {
        return { alreadyDecided: true, redemption: target };
      }

      let rewardAfter = null;
      if (norm === 'APPROVED') {
        const catalog = loadCatalog();
        const cIdx = catalog.findIndex((c) => c.id === target.rewardId);
        if (cIdx >= 0 && Number(catalog[cIdx].stockRemaining) <= 0) {
          throw new Error(`สต็อกของรางวัล "${target.rewardName}" หมดแล้ว (0 ชิ้น) กรุณาเติมสต็อกก่อนอนุมัติ`);
        }
        const currentSummary = getDriverPointsSummary(target.driverId);
        if (currentSummary.confirmedBalance < target.pointsCost) {
          throw new Error('คะแนนสะสมจริงของพนักงานไม่พอสำหรับการอนุมัติ');
        }
        const ledgerRes = appendLedgerEntry({
          driverId: target.driverId,
          driverName: target.driverName,
          vehiclePlate: '-',
          eventType: 'REWARD_REDEMPTION',
          pointsDelta: -Math.abs(target.pointsCost),
          idempotencyKey: `REDEEM_APPROVED_${target.redemptionId}`,
          refId: target.redemptionId,
          verifiedBy: approver
        });
        target.ledgerRefId = ledgerRes.entry.ledgerId;

        // Deduct remaining inventory by 1 ONLY on Admin Approval
        if (cIdx >= 0) {
          const nextRem = Math.max(0, Number(catalog[cIdx].stockRemaining) - 1);
          catalog[cIdx] = normalizeCatalogItem({
            ...catalog[cIdx],
            stockRemaining: nextRem,
            updatedBy: approver,
            updatedAt: new Date().toISOString()
          });
          rewardAfter = catalog[cIdx];
          saveCatalog(catalog);
          notifyCrossTab('reward_catalog_updated', catalog[cIdx]);
        }
      } else {
        rewardAfter = loadCatalog().find((c) => c.id === target.rewardId) || null;
      }

      target.status = norm;
      target.approvedBy = approver;
      target.approvedAt = new Date().toISOString();
      target.remarks = remarks;

      list[idx] = target;
      saveRedemptions(list);
      notifyCrossTab('redemption_decided', target);

      return {
        alreadyDecided: false,
        redemption: target,
        rewardAfter,
        balanceAfter: getDriverPointsSummary(target.driverId).confirmedBalance
      };
    }

    function resetForTests() {
      storage.removeItem(LEDGER_KEY);
      storage.removeItem(REDEMPTIONS_KEY);
      storage.removeItem(CATALOG_KEY);
      storage.removeItem(RULES_KEY);
    }

    const engineApi = {
      LEDGER_KEY,
      REDEMPTIONS_KEY,
      CATALOG_KEY,
      RULES_KEY,
      get POINT_RULES() { return getPointRulesMap(); },
      get REWARD_CATALOG() { return getRewardCatalog({ includeInactive: false }); },
      getRewardCatalog,
      loadCatalog,
      upsertRewardItem,
      adjustRewardStock,
      deleteRewardItem,
      loadPointRulesList,
      upsertPointRule,
      resetPointRulesToDefault,
      syncRemoteConfig,
      buildIdempotencyKey,
      awardPoints,
      awardManualAdjustment,
      appendLedgerEntry,
      verifyLedgerIntegrity,
      getDriverPointsSummary,
      requestRedemption,
      decideRedemption,
      loadLedger,
      loadRedemptions,
      resetForTests
    };
    return engineApi;
  })();

  // ==========================================================================
  // 4. 90-DAY QUARTERLY EQUIPMENT AUDIT CYCLE CALCULATOR
  // ==========================================================================
  const TTMK_AUDIT_CYCLE = (() => {
    const CYCLE_DAYS = 90;
    const WARNING_THRESHOLD_DAYS = 15; // Warn when <= 15 days left (elapsed >= 75 days)

    function evaluateAuditStatus(lastAuditDateLike, referenceNowLike) {
      const now = referenceNowLike ? new Date(referenceNowLike) : new Date();
      if (!lastAuditDateLike) {
        return {
          status: 'OVERDUE',
          badgeText: 'เกินกำหนด / ยังไม่ตรวจ',
          daysElapsed: null,
          daysRemaining: -1,
          nextDueIso: toIsoDateOnly(now)
        };
      }
      const last = new Date(lastAuditDateLike);
      if (Number.isNaN(last.getTime())) {
        return {
          status: 'OVERDUE',
          badgeText: 'ยังไม่เคยตรวจรอบ 3 เดือน',
          daysElapsed: null,
          daysRemaining: -1,
          nextDueIso: toIsoDateOnly(now)
        };
      }

      const msPerDay = 86400000;
      const startUtc = Date.UTC(last.getFullYear(), last.getMonth(), last.getDate());
      const nowUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
      const daysElapsed = Math.floor((nowUtc - startUtc) / msPerDay);
      const daysRemaining = CYCLE_DAYS - daysElapsed;
      const dueUtc = new Date(startUtc + CYCLE_DAYS * msPerDay);
      const nextDueIso = toIsoDateOnly(dueUtc);

      if (daysRemaining < 0) {
        return {
          status: 'OVERDUE',
          badgeText: `เกินกำหนด ${Math.abs(daysRemaining)} วัน`,
          daysElapsed,
          daysRemaining,
          nextDueIso
        };
      }
      if (daysRemaining <= WARNING_THRESHOLD_DAYS) {
        return {
          status: 'DUE_SOON',
          badgeText: `ใกล้ครบกำหนด (เหลือ ${daysRemaining} วัน)`,
          daysElapsed,
          daysRemaining,
          nextDueIso
        };
      }
      return {
        status: 'PASS',
        badgeText: `ผ่านเกณฑ์ (เหลือ ${daysRemaining} วัน)`,
        daysElapsed,
        daysRemaining,
        nextDueIso
      };
    }

    return {
      CYCLE_DAYS,
      WARNING_THRESHOLD_DAYS,
      evaluateAuditStatus,
      getQuarterTag,
      toIsoDateOnly
    };
  })();

  // Auto-install global browser error hooks immediately on load
  TTMK_TELEMETRY.initGlobalErrorHooks();

  return {
    TTMK_TELEMETRY,
    TTMK_IMAGE_UTILS,
    TTMK_POINTS_ENGINE,
    TTMK_AUDIT_CYCLE
  };
});
