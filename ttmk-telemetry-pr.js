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
  // 1. CLIENT ERROR TELEMETRY & PR APPROVAL GATE
  // ==========================================================================
  const TTMK_TELEMETRY = (() => {
    const STORAGE_KEY = 'TTMK_ERROR_QUEUE_V1';
    const HISTORY_KEY = 'TTMK_ERROR_HISTORY_V1';
    const PR_KEY = 'TTMK_PR_QUEUE_V1';
    const PR_AUDIT_KEY = 'TTMK_PR_AUDIT_LOG_V1';

    function resolveEndpoint() {
      return (
        (root && root.TTMK_CONFIG && root.TTMK_CONFIG.TELEMETRY_ENDPOINT) ||
        storage.getItem('TTMK_TELEMETRY_ENDPOINT') ||
        ''
      );
    }

    function loadQueue(key) {
      try {
        const parsed = JSON.parse(storage.getItem(key) || '[]');
        return Array.isArray(parsed) ? parsed : [];
      } catch (_) {
        return [];
      }
    }

    function saveQueue(key, arr, maxItems = 200) {
      const list = Array.isArray(arr) ? arr.slice(-maxItems) : [];
      storage.setItem(key, JSON.stringify(list));
    }

    async function flushErrors(forceEndpoint) {
      const queue = loadQueue(STORAGE_KEY);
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
          storage.removeItem(STORAGE_KEY);
          notifyCrossTab('telemetry_flushed', { count: queue.length });
          return { flushed: queue.length, remaining: 0, skipped: false };
        }
      } catch (_) {
        /* เก็บไว้ในคิวออฟไลน์เพื่อลองใหม่รอบหน้า */
      }
      return { flushed: 0, remaining: queue.length, skipped: false };
    }

    function recordError(type, detail = {}) {
      const cleanDetail = {};
      Object.keys(detail || {}).forEach((k) => {
        const val = detail[k];
        cleanDetail[k] = typeof val === 'string' ? sanitizePdpaString(val) : val;
      });

      const entry = {
        id: `ERR-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        type: String(type || 'RUNTIME_ERROR'),
        url: sanitizePdpaString((root && root.location && root.location.href) || 'node://test'),
        userAgent: (root && root.navigator && root.navigator.userAgent) || 'NodeTestRunner',
        driverId: storage.getItem('TTMK_DRIVER_ID') || 'UNKNOWN',
        timestamp: new Date().toISOString(),
        ...cleanDetail
      };

      const queue = loadQueue(STORAGE_KEY);
      queue.push(entry);
      saveQueue(STORAGE_KEY, queue, 200);

      // Keep local browsable archive for Admin Bug Inspector UI even after cloud flush
      const history = loadQueue(HISTORY_KEY);
      history.push(entry);
      saveQueue(HISTORY_KEY, history, 250);

      notifyCrossTab('bug_recorded', entry);
      flushErrors();
      return entry;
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

      root.addEventListener('error', (e) => {
        if (!e) return;
        recordError('WINDOW_ERROR', {
          message: e.message || 'Uncaught window error',
          source: e.filename || '',
          line: e.lineno || 0,
          col: e.colno || 0
        });
      });

      root.addEventListener('unhandledrejection', (e) => {
        const reason = e && e.reason;
        recordError('PROMISE_REJECTION', {
          message: String((reason && reason.message) || reason || 'Unhandled promise rejection')
        });
      });

      root.addEventListener('online', () => {
        flushErrors();
      });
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

    function getErrorHistory() {
      return loadQueue(HISTORY_KEY);
    }

    function getPendingErrors() {
      return loadQueue(STORAGE_KEY);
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
      notifyCrossTab('telemetry_cleared', {});
    }

    return {
      STORAGE_KEY,
      PR_KEY,
      PR_AUDIT_KEY,
      initGlobalErrorHooks,
      recordError,
      flushErrors,
      monitoredFetch,
      submitChangePR,
      decidePR,
      canDeployRelease,
      ensureDefaultSeedPRs,
      loadQueue,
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
  // 3. APPEND-ONLY DRIVER POINTS LEDGER & REWARD REDEMPTION ENGINE
  // ==========================================================================
  const TTMK_POINTS_ENGINE = (() => {
    const LEDGER_KEY = 'TTMK_POINTS_LEDGER_V1';
    const REDEMPTIONS_KEY = 'TTMK_REWARD_REDEMPTIONS_V1';

    const POINT_RULES = {
      TRUCK_INSPECT: 1,
      ALCOHOL_CHECK: 1,
      QUARTERLY_AUDIT: 10
    };

    const REWARD_CATALOG = [
      { id: 'RWD-CAFE-50', name: 'คูปองเครื่องดื่ม Café Amazon 50 บาท', pointsCost: 15, icon: '☕', stock: 'พร้อมแลก', category: 'เครื่องดื่ม' },
      { id: 'RWD-7ELEVEN-100', name: 'บัตรกำนัล 7-Eleven มูลค่า 100 บาท', pointsCost: 30, icon: '🏪', stock: 'พร้อมแลก', category: 'คูปองแทนเงินสด' },
      { id: 'RWD-LOTUS-200', name: 'บัตรของขวัญ Lotus’s / Big C 200 บาท', pointsCost: 55, icon: '🛒', stock: 'พร้อมแลก', category: 'ของใช้ครอบครัว' },
      { id: 'RWD-JACKET-TTMK', name: 'เสื้อแจ็คเก็ตสะท้อนแสง TTMK Pro Edition', pointsCost: 90, icon: '🦺', stock: 'จำนวนจำกัด', category: 'อุปกรณ์พรีเมียม' },
      { id: 'RWD-BONUS-500', name: 'โบนัสพิเศษพนักงานขับรถดีเด่น 500 บาท', pointsCost: 140, icon: '🏆', stock: 'รางวัลใหญ่', category: 'เงินรางวัลพิเศษ' }
    ];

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
     * Build canonical backend-compatible Idempotency Key:
     * - Alcohol Check (+1): YYYY-MM-DD_DRV-001_ALCOHOL
     * - Truck Inspect (+1): YYYY-MM-DD_DRV-001_TRUCK
     * - Quarterly Audit (+10): QUARTER_YYYY-QN_PLATE
     */
    function buildIdempotencyKey({ eventType, driverId, vehiclePlate, date }) {
      const drv = String(driverId || 'DRV-UNKNOWN').trim().toUpperCase();
      const isoDay = toIsoDateOnly(date);
      if (eventType === 'ALCOHOL_CHECK') {
        return `${isoDay}_${drv}_ALCOHOL`;
      }
      if (eventType === 'TRUCK_INSPECT') {
        return `${isoDay}_${drv}_TRUCK`;
      }
      if (eventType === 'QUARTERLY_AUDIT') {
        const qTag = getQuarterTag(date);
        const plateKey = normalizePlateKey(vehiclePlate || drv);
        return `QUARTER_${qTag}_${plateKey}`;
      }
      return `CUSTOM_${isoDay}_${drv}_${String(eventType || 'EVENT').toUpperCase()}`;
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

    function awardPoints({ eventType, driverId, driverName, vehiclePlate, date, refId }) {
      if (!Object.prototype.hasOwnProperty.call(POINT_RULES, eventType)) {
        throw new Error(`Unsupported point eventType: ${eventType}`);
      }
      const idempotencyKey = buildIdempotencyKey({ eventType, driverId, vehiclePlate, date });
      const pointsDelta = POINT_RULES[eventType];
      return appendLedgerEntry({
        driverId,
        driverName,
        vehiclePlate,
        eventType,
        pointsDelta,
        idempotencyKey,
        refId: refId || eventType,
        verifiedBy: 'AUTO_RULE_V1'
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
      const reward = customReward || REWARD_CATALOG.find((r) => r.id === rewardId);
      if (!reward) throw new Error('ไม่พบรายการของรางวัลที่เลือก');

      const summary = getDriverPointsSummary(drv);
      if (summary.availableToRequest < reward.pointsCost) {
        throw new Error(
          `คะแนนไม่เพียงพอ (คงเหลือใช้แลกได้ ${summary.availableToRequest} คะแนน, ต้องการ ${reward.pointsCost} คะแนน)`
        );
      }

      const list = loadRedemptions();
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

      if (norm === 'APPROVED') {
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
        balanceAfter: getDriverPointsSummary(target.driverId).confirmedBalance
      };
    }

    function resetForTests() {
      storage.removeItem(LEDGER_KEY);
      storage.removeItem(REDEMPTIONS_KEY);
    }

    return {
      LEDGER_KEY,
      REDEMPTIONS_KEY,
      POINT_RULES,
      REWARD_CATALOG,
      buildIdempotencyKey,
      awardPoints,
      appendLedgerEntry,
      verifyLedgerIntegrity,
      getDriverPointsSummary,
      requestRedemption,
      decideRedemption,
      loadLedger,
      loadRedemptions,
      resetForTests
    };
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
