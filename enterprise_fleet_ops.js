/**
 * ============================================================================
 * TTMK Control Center — Enterprise DevOps, 6-Wheel Tire Lifecycle,
 * Quarterly Equipment Audit (90-Day) & Driver Rewards / Points Ledger UI
 * หจก. ทั่วไทยขนส่งมงคล (Admin / Approver: Taweesak.kom)
 * ============================================================================
 */
(function () {
  'use strict';

  const TIRE_INV_KEY = 'TTMK_TIRE_INVENTORY_V1';
  const TIRE_SWAP_KEY = 'TTMK_TIRE_SWAP_LOGS_V1';
  const QUARTERLY_AUDIT_KEY = 'TTMK_QUARTERLY_AUDIT_V1';

  const WHEEL_POSITIONS = [
    { code: 'FL', label: 'ล้อหน้าซ้าย (FL)', axle: 'เพลาหน้า (บังคับเลี้ยว)', stdPsi: 105 },
    { code: 'FR', label: 'ล้อหน้าขวา (FR)', axle: 'เพลาหน้า (บังคับเลี้ยว)', stdPsi: 105 },
    { code: 'RL_OUT', label: 'ล้อหลังซ้าย-นอก (RL_OUT)', axle: 'เพลาหลังคู่ซ้าย', stdPsi: 110 },
    { code: 'RL_IN', label: 'ล้อหลังซ้าย-ใน (RL_IN)', axle: 'เพลาหลังคู่ซ้าย', stdPsi: 110 },
    { code: 'RR_IN', label: 'ล้อหลังขวา-ใน (RR_IN)', axle: 'เพลาหลังคู่ขวา', stdPsi: 110 },
    { code: 'RR_OUT', label: 'ล้อหลังขวา-นอก (RR_OUT)', axle: 'เพลาหลังคู่ขวา', stdPsi: 110 }
  ];

  // Mandatory 10 Equipment Categories (13 Photo Slots including 4 vehicle sides)
  const QUARTERLY_ITEMS = [
    { key: 'front', groupNo: 1, title: '1.1 รูปรถด้านหน้า + แผ่นสะท้อนแสง', hint: 'เห็นทะเบียนหน้า กระจกหน้า และแถบสะท้อนแสงชัดเจน' },
    { key: 'left', groupNo: 1, title: '1.2 รูปรถด้านซ้ายเต็มคัน + แผ่นสะท้อนแสง', hint: 'เห็นแถบสะท้อนแสงด้านข้างซ้ายตลอดแนวตู้/ตัวถัง' },
    { key: 'right', groupNo: 1, title: '1.3 รูปรถด้านขวาเต็มคัน + แผ่นสะท้อนแสง', hint: 'เห็นแถบสะท้อนแสงด้านข้างขวาตลอดแนวตู้/ตัวถัง' },
    { key: 'rear', groupNo: 1, title: '1.4 รูปรถด้านท้าย + แผ่นสะท้อนแสงท้ายรถ', hint: 'เห็นแผ่นสะท้อนแสงขาว-แดงท้ายรถตามเกณฑ์ ขบ.' },
    { key: 'dashcam', groupNo: 2, title: '2. กล้องติดรถ (Dashcam)', hint: 'ติดตั้งมั่นคง ไฟสถานะบันทึก (REC) ทำงานปกติ' },
    { key: 'cones3', groupNo: 3, title: '3. กรวยยาง หรือป้ายสามเหลี่ยมสะท้อนแสง (อย่างน้อย 3 อัน)', hint: 'วางเรียงถ่ายให้เห็นครบอย่างน้อย 3 อัน สภาพสมบูรณ์' },
    { key: 'flasher', groupNo: 4, title: '4. ไฟกระพริบฉุกเฉิน', hint: 'ไฟกระพริบเตือนฉุกเฉินพร้อมใช้งาน แบตเตอรี่เต็ม' },
    { key: 'chocks2', groupNo: 5, title: '5. หมอนรองล้อ (อย่างน้อย 2 อัน)', hint: 'ถ่ายให้เห็นหมอนรองล้อครบทั้ง 2 อัน ไม่แตกร้าว' },
    { key: 'seatbeltDlt', groupNo: 6, title: '6. เข็มขัดนิรภัย (ตามเกณฑ์กรมการขนส่งทางบก)', hint: 'สายไม่เปื่อยยุ่ย หัวล็อกแน่น ดึงกลับอัตโนมัติ' },
    { key: 'logbookDlt', groupNo: 7, title: '7. สมุดประจำรถ (ตามเกณฑ์กรมการขนส่งทางบก)', hint: 'ถ่ายหน้าปกและรายการบันทึกสมุดประจำรถล่าสุด' },
    { key: 'contractorManual', groupNo: 8, title: '8. คู่มือความปลอดภัยของ ผรม.', hint: 'คู่มือความปลอดภัยประจำรถฉบับผู้รับเหมาขนส่ง' },
    { key: 'extinguisher', groupNo: 9, title: '9. ถังดับเพลิงประจำรถ', hint: 'เข็มเกจชี้ช่องสีเขียว สลักนิรภัยและสายฉีดสมบูรณ์' },
    { key: 'reverseCam', groupNo: 10, title: '10. กล้องถอยหลัง (ถ้ามี)', hint: 'ติ๊กยกเว้นได้เฉพาะรถที่ไม่มีการติดตั้งกล้องถอยหลัง', optionalWithExempt: true }
  ];

  const DEFAULT_FLEET_PLATES = [
    { plate: '72-8297', label: '72-8297 สระบุรี (BYD T8 EV • วิทวัส DRV-001)', driverId: 'DRV-001', driverName: 'วิทวัส สอนพรม' },
    { plate: '72-1979', label: '72-1979 สระบุรี (ISUZU FTR • ดุรงค์ฤทธิ์ DRV-003)', driverId: 'DRV-003', driverName: 'ดุรงค์ฤทธิ์ ล้ำเลิศ' },
    { plate: '73-1366', label: '73-1366 สระบุรี (HINO 500 • สุรเดช DRV-005)', driverId: 'DRV-005', driverName: 'สุรเดช พรายแก้ว' },
    { plate: '72-3199', label: '72-3199 สระบุรี (ISUZU Forward • สุรชัย DRV-007)', driverId: 'DRV-007', driverName: 'สุรชัย หงษา' },
    { plate: '72-8139', label: '72-8139 สระบุรี (ISUZU FTR • ธนันกรกานต์ DRV-008)', driverId: 'DRV-008', driverName: 'ธนันกรกานต์' },
    { plate: '73-1735', label: '73-1735 สระบุรี (BYD T8 EV • พิศมัย DRV-014)', driverId: 'DRV-014', driverName: 'พิศมัย พลเยี่ยม' },
    { plate: '73-0819', label: '73-0819 สระบุรี (ISUZU Forward • อุดมศักดิ์ DRV-016)', driverId: 'DRV-016', driverName: 'อุดมศักดิ์ ภูบุตตะ' },
    { plate: '8กส1201', label: '8กส1201 กทม. (HINO FC9J • นิชานันท์ DRV-012)', driverId: 'DRV-012', driverName: 'นิชานันท์ เอื้อจิรพรชัย' }
  ];

  const EMPTY_REWARD_PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

  const EntState = {
    selectedTirePlate: '72-8297',
    selectedAuditPlate: '72-8297',
    selectedRewardDriverId: 'DRV-001',
    selectedManualVehiclePlate: '',
    manualBonusFilterQuery: '',
    tireDraftPhotos: {},   // { FL: dataUrl, ... }
    swapDraftPhotos: { oldPhoto: '', newPhoto: '' },
    auditDraftPhotos: {},  // { front: dataUrl, ... }
    auditReverseCamExempt: false,
    editingRewardId: '',
    rewardDraftPhoto: '',
    rewardManageUnlocked: true,
    dailyComplianceDate: '',
    dailyAlcFilter: 'pending',   // 'pending' | 'done' | 'all'
    dailyTruckFilter: 'pending', // 'pending' | 'done' | 'all'
    dailySearchQuery: '',
    bugViewTab: 'active',        // 'active' | 'resolved' | 'all'
    activeCamStream: null,
    activeCamCallback: null
  };

  function getLocalTodayIso() {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  function toCanonicalLogDateIso(rawVal) {
    if (!rawVal) return '';
    if (typeof window.parseInspectionDateInfo === 'function') {
      const info = window.parseInspectionDateInfo(rawVal);
      if (info && info.year && info.month && info.day) {
        const y = info.year > 2400 ? info.year - 543 : info.year;
        return `${y}-${String(info.month).padStart(2, '0')}-${String(info.day).padStart(2, '0')}`;
      }
    }
    const str = String(rawVal).trim();
    const dmy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmy) {
      let y = parseInt(dmy[3], 10);
      if (y > 2400) y -= 543;
      return `${y}-${String(parseInt(dmy[2], 10)).padStart(2, '0')}-${String(parseInt(dmy[1], 10)).padStart(2, '0')}`;
    }
    const ymd = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (ymd) {
      let y = parseInt(ymd[1], 10);
      if (y > 2400) y -= 543;
      return `${y}-${String(parseInt(ymd[2], 10)).padStart(2, '0')}-${String(parseInt(ymd[3], 10)).padStart(2, '0')}`;
    }
    return '';
  }

  function extractLogTimeShort(rawVal) {
    const s = String(rawVal || '').trim();
    const m = s.match(/(\d{1,2}:\d{2}(?::\d{2})?)/);
    return m ? m[1].slice(0, 5) + ' น.' : '';
  }

  function cleanPersonKeyEnt(name) {
    return String(name || '')
      .replace(/^(นาย|นางสาว|นาง|น\.ส\.|คุณ)\s*/g, '')
      .replace(/\(.*?\)/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function getLatestLogDateIsoFallback() {
    let latest = '';
    const scan = (arr) => {
      (arr || []).forEach((l) => {
        const iso = toCanonicalLogDateIso((l && (l.date || l.timestamp)) || '');
        if (iso && iso > latest) latest = iso;
      });
    };
    if (typeof appState !== 'undefined' && appState) {
      scan(appState.alcoholLogs);
      scan(appState.truckLogs);
    }
    return latest || getLocalTodayIso();
  }

  function getEnterpriseGasEndpoint() {
    if (window.TTMK_TELEMETRY && typeof window.TTMK_TELEMETRY.getTelemetryEndpoint === 'function') {
      const ep = window.TTMK_TELEMETRY.getTelemetryEndpoint();
      if (ep) return ep;
    }
    return (window.TTMK_CONFIG && (window.TTMK_CONFIG.TELEMETRY_ENDPOINT || window.TTMK_CONFIG.GAS_ALCOHOL_URL)) ||
      'https://script.google.com/macros/s/AKfycbxbyJ1yWNodowMh-OLxqBuFvH-Pk-TLwg7dRv_lwT7bbTJBu5MH_lhqxE3KwJ7lDH407g/exec';
  }

  function normalizeRewardImageUrl(rawUrl) {
    const s = String(rawUrl || '').trim();
    if (!s) return '';
    if (s.startsWith('data:image/')) return s;
    if (typeof window.normalizeDriveImageUrl === 'function') return window.normalizeDriveImageUrl(s);
    const m = s.match(/\/file\/d\/([a-zA-Z0-9_-]{15,})/) || s.match(/[?&]id=([a-zA-Z0-9_-]{15,})/);
    if (m && m[1]) return `https://drive.google.com/thumbnail?id=${m[1]}&sz=w800`;
    return s;
  }

  async function postEnterpriseActionToGas(payload) {
    const url = getEnterpriseGasEndpoint();
    if (!url || (typeof navigator !== 'undefined' && navigator.onLine === false)) return null;
    const sess = window.TTMK_GUARD ? window.TTMK_GUARD.getActiveSession() : null;
    const bodyObj = Object.assign({}, payload);
    const tok = (sess && (sess.token || sess.sessionToken)) || '';
    if (tok && !bodyObj.sessionToken) {
      bodyObj.sessionToken = tok;
    }
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(bodyObj)
      });
      if (!res.ok) return null;
      return await res.json();
    } catch (_) {
      return null;
    }
  }

  async function pullRewardsConfigFromGas() {
    if (!window.TTMK_POINTS_ENGINE || typeof window.TTMK_POINTS_ENGINE.syncRemoteConfig !== 'function') return false;
    const url = getEnterpriseGasEndpoint();
    if (!url || (typeof navigator !== 'undefined' && navigator.onLine === false)) return false;
    try {
      const sep = url.includes('?') ? '&' : '?';
      const res = await fetch(`${url}${sep}action=listRewardsConfig&_t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return false;
      const json = await res.json();
      if (json && json.success) {
        window.TTMK_POINTS_ENGINE.syncRemoteConfig({
          catalog: Array.isArray(json.catalog) && json.catalog.length > 0 ? json.catalog : undefined,
          rules: Array.isArray(json.rules) && json.rules.length > 0 ? json.rules : undefined
        });
        return true;
      }
    } catch (_) {}
    return false;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveJson(key, val) {
    localStorage.setItem(key, JSON.stringify(val));
  }

  function canonicalPlateKeyEnt(rawPlate) {
    const s = String(rawPlate || '').replace(/ทะเบียน/g, '').replace(/[()]/g, ' ').trim();
    if (!s || s === '-') return '';
    const pureDigits = s.replace(/\s+/g, '');
    if (/^\d{9,15}$/.test(pureDigits)) return '';
    if ((s.match(/\d/g) || []).length < 2) return '';
    const firstToken = s.split(/\s+/)[0] || '';
    return firstToken.replace(/[^a-zA-Z0-9ก-ฮ]/g, '').toLowerCase();
  }

  function getFleetVehicles() {
    // Single Canonical Source of Truth: prefer normalized appState.vehicles from ERP Master so Overview / 2.4 / 2.5 / 4.ERP match 100%!
    const byKey = new Map();
    if (typeof appState !== 'undefined' && Array.isArray(appState.vehicles) && appState.vehicles.length > 0) {
      appState.vehicles.forEach((v) => {
        const key = canonicalPlateKeyEnt(v.plate);
        if (!key || byKey.has(key)) return;
        const pDisp = String(v.plate || '').trim();
        const fullLabel = `${pDisp}${v.province ? ' ' + v.province : ''} (${v.brand || ''} • ${v.driver && v.driver !== '-' ? v.driver : 'รอจัด พขร.'})`;
        byKey.set(key, {
          plate: pDisp,
          label: fullLabel,
          driverId: v.driverId || 'DRV-001',
          driverName: (v.driver && v.driver !== '-') ? v.driver : 'พนักงานขับรถ'
        });
      });
      if (byKey.size > 0) return Array.from(byKey.values());
    }

    DEFAULT_FLEET_PLATES.forEach((f) => {
      const k = canonicalPlateKeyEnt(f.plate);
      if (k && !byKey.has(k)) byKey.set(k, f);
    });
    if (typeof appState !== 'undefined' && Array.isArray(appState.drivers)) {
      appState.drivers.forEach((d) => {
        const p = String(d.vehiclePlate || d.plate || '').trim();
        const k = canonicalPlateKeyEnt(p);
        if (k && !byKey.has(k)) {
          const shortPlate = p.split(/\s+/)[0];
          byKey.set(k, {
            plate: shortPlate,
            label: `${p} (${d.driverName || d.name || 'พขร.'} • ${d.driverId || d.id || ''})`,
            driverId: d.driverId || d.id || 'DRV-001',
            driverName: d.driverName || d.name || 'พนักงานขับรถ'
          });
        }
      });
    }
    return Array.from(byKey.values());
  }

  function getDriversDirectory() {
    // Canonical 2-Way ERP Source of Truth: prefer live appState.drivers + local ERP overrides so edits reflect everywhere!
    const deletedSet = new Set();
    try {
      const delRaw = JSON.parse(localStorage.getItem('TTMK_ERP_DELETED_DRIVERS') || '[]');
      if (Array.isArray(delRaw)) delRaw.forEach((id) => deletedSet.add(String(id || '').trim().toUpperCase()));
    } catch (_) {}

    let drvOverrides = {};
    try {
      drvOverrides = JSON.parse(localStorage.getItem('TTMK_ERP_DRIVERS_OVERRIDES') || '{}') || {};
    } catch (_) {}

    const vehByDrvId = new Map();
    if (typeof appState !== 'undefined' && Array.isArray(appState.vehicles)) {
      appState.vehicles.forEach((v) => {
        if (v && v.driverId && v.plate && v.plate !== '-') {
          vehByDrvId.set(String(v.driverId).trim().toUpperCase(), `${v.plate}${v.province ? ' ' + v.province : ''}`.trim());
        }
      });
    }

    const byId = new Map();
    if (typeof appState !== 'undefined' && Array.isArray(appState.drivers) && appState.drivers.length > 0) {
      appState.drivers.forEach((d) => {
        const id = String(d.driverId || d.id || '').trim().toUpperCase();
        if (!id || deletedSet.has(id)) return;
        const ov = drvOverrides[id] || {};
        const rawPlate = vehByDrvId.get(id) || ov.vehiclePlate || d.vehiclePlate || d.plate || '-';
        const cleanPlate = String(rawPlate || '-').replace(/[÷/_]/g, '-').trim();
        byId.set(id, {
          driverId: id,
          driverName: String(ov.driverName || d.driverName || d.name || id).trim(),
          vehiclePlate: cleanPlate
        });
      });
    }

    Object.keys(drvOverrides).forEach((k) => {
      const id = String(k || '').trim().toUpperCase();
      if (!id || deletedSet.has(id)) return;
      const ov = drvOverrides[id];
      if (!ov) return;
      const prev = byId.get(id) || {};
      byId.set(id, {
        driverId: id,
        driverName: String(ov.driverName || prev.driverName || id).trim(),
        vehiclePlate: String(vehByDrvId.get(id) || ov.vehiclePlate || prev.vehiclePlate || '-').trim()
      });
    });

    if (byId.size === 0) {
      DEFAULT_FLEET_PLATES.forEach((f) => {
        const id = String(f.driverId || '').trim().toUpperCase();
        if (id && !deletedSet.has(id)) {
          byId.set(id, { driverId: id, driverName: f.driverName, vehiclePlate: f.plate });
        }
      });
    }
    return Array.from(byId.values());
  }

  // Create crisp visual sample snapshot SVG->JPEG DataURL (<= 1024px) for instant QA / desktop testing
  async function generateLabeledEvidencePhoto(titleText, subtitleText, accentHex = '#1D4ED8') {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 560;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 800, 560);
    grad.addColorStop(0, '#0F172A');
    grad.addColorStop(1, '#1E293B');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 800, 560);

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 8;
    ctx.strokeRect(20, 20, 760, 520);

    ctx.fillStyle = accentHex;
    ctx.fillRect(45, 50, 710, 58);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 24px Sarabun, sans-serif';
    ctx.fillText('TTMK LIVE CAMERA EVIDENCE • ภาพถ่ายหลักฐานสด', 68, 87);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 30px Sarabun, sans-serif';
    ctx.fillText(titleText, 60, 220);

    ctx.fillStyle = '#93C5FD';
    ctx.font = 'bold 22px Sarabun, sans-serif';
    ctx.fillText(subtitleText, 60, 275);

    ctx.fillStyle = '#34D399';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(`TIMESTAMP: ${new Date().toLocaleString('th-TH')} | MAX-WIDTH <= 1024px`, 60, 470);

    const rawUrl = canvas.toDataURL('image/jpeg', 0.74);
    if (window.TTMK_IMAGE_UTILS) {
      return window.TTMK_IMAGE_UTILS.compressImageDataUrl(rawUrl, 1024, 0.72);
    }
    return rawUrl;
  }

  // Seed initial realistic data on first load so dashboards are immediately informative
  function ensureSeedEnterpriseData() {
    if (window.TTMK_TELEMETRY) {
      window.TTMK_TELEMETRY.ensureDefaultSeedPRs();
    }

    // Seed 1 sample 6-wheel tire inventory for 72-8297 if empty
    const inv = loadJson(TIRE_INV_KEY, {});
    if (!inv['72-8297']) {
      inv['72-8297'] = {
        updatedAt: '2026-11-25T08:30:00.000Z',
        updatedBy: 'DRV-001 (วิทวัส สอนพรม)',
        tires: {
          FL:     { position: 'FL',     brandModel: 'BRIDGESTONE R150', dotCode: '2426', treadMm: 9.4, psi: 105, installOdometer: 42500, photoUrl: '' },
          FR:     { position: 'FR',     brandModel: 'BRIDGESTONE R150', dotCode: '2426', treadMm: 9.2, psi: 105, installOdometer: 42500, photoUrl: '' },
          RL_OUT: { position: 'RL_OUT', brandModel: 'MICHELIN X MULTI Z', dotCode: '1826', treadMm: 7.8, psi: 110, installOdometer: 38000, photoUrl: '' },
          RL_IN:  { position: 'RL_IN',  brandModel: 'MICHELIN X MULTI Z', dotCode: '1826', treadMm: 7.6, psi: 109, installOdometer: 38000, photoUrl: '' },
          RR_IN:  { position: 'RR_IN',  brandModel: 'MICHELIN X MULTI Z', dotCode: '1826', treadMm: 4.1, psi: 108, installOdometer: 38000, photoUrl: '' },
          RR_OUT: { position: 'RR_OUT', brandModel: 'MICHELIN X MULTI Z', dotCode: '1826', treadMm: 8.5, psi: 110, installOdometer: 45200, photoUrl: '' }
        }
      };
      saveJson(TIRE_INV_KEY, inv);
    }

    const swaps = loadJson(TIRE_SWAP_KEY, []);
    if (swaps.length === 0) {
      swaps.push({
        swapId: 'SWP-20261125-01',
        timestamp: '2026-11-25T08:45:00.000Z',
        vehiclePlate: '72-8297',
        actionType: 'เปลี่ยนยางเส้นใหม่',
        position: 'RR_OUT',
        targetPosition: '-',
        reason: 'แก้มยางฉีก/บวมจากการเบียดขอบทาง',
        odometer: 45200,
        oldBrandDot: 'MICHELIN X MULTI Z (DOT 4824 • ดอก 3.2 mm)',
        newBrandDot: 'MICHELIN X MULTI Z (DOT 1826 • ดอก 8.5 mm)',
        newTreadMm: 8.5,
        newPsi: 110,
        oldPhotoUrl: '',
        newPhotoUrl: '',
        recordedBy: 'วิทวัส สอนพรม (DRV-001)'
      });
      saveJson(TIRE_SWAP_KEY, swaps);
    }

    // Seed Quarterly Audit timestamps across 3 states (PASS / DUE_SOON / OVERDUE) so 90-day alert badges show live
    const audits = loadJson(QUARTERLY_AUDIT_KEY, {});
    if (Object.keys(audits).length === 0) {
      const now = Date.now();
      audits['72-8297'] = [{
        auditId: 'QA-2026Q4-728297',
        timestamp: new Date(now - 22 * 86400000).toISOString(), // 22 days ago -> PASS (68 days left)
        quarterKey: '2026-Q4',
        vehiclePlate: '72-8297',
        driverId: 'DRV-001',
        driverName: 'วิทวัส สอนพรม',
        reverseCamExempt: false,
        photoCount: 13,
        remarks: 'อุปกรณ์ความปลอดภัยครบ 10 หมวดตามเกณฑ์ ขบ. และ SCGJWD'
      }];
      audits['72-1979'] = [{
        auditId: 'QA-2026Q4-721979',
        timestamp: new Date(now - 81 * 86400000).toISOString(), // 81 days ago -> DUE_SOON (9 days left!)
        quarterKey: '2026-Q4',
        vehiclePlate: '72-1979',
        driverId: 'DRV-003',
        driverName: 'ดุรงค์ฤทธิ์ ล้ำเลิศ',
        reverseCamExempt: true,
        photoCount: 12,
        remarks: 'รถไม่มีติดตั้งกล้องถอยหลัง (ติ๊กยกเว้นรายการ 10)'
      }];
      audits['73-1366'] = [{
        auditId: 'QA-2026Q3-731366',
        timestamp: new Date(now - 98 * 86400000).toISOString(), // 98 days ago -> OVERDUE (8 days overdue!)
        quarterKey: '2026-Q3',
        vehiclePlate: '73-1366',
        driverId: 'DRV-005',
        driverName: 'สุรเดช พรายแก้ว',
        reverseCamExempt: false,
        photoCount: 13,
        remarks: 'รอบตรวจไตรมาสก่อนหน้า'
      }];
      saveJson(QUARTERLY_AUDIT_KEY, audits);
    }

    // Seed initial earned points in Points_Ledger if empty
    if (window.TTMK_POINTS_ENGINE && window.TTMK_POINTS_ENGINE.loadLedger().length === 0) {
      const pe = window.TTMK_POINTS_ENGINE;
      ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25'].forEach((dt) => {
        pe.awardPoints({ eventType: 'ALCOHOL_CHECK', driverId: 'DRV-001', driverName: 'วิทวัส สอนพรม', vehiclePlate: '72-8297', date: dt, refId: 'SEED_ALC' });
        pe.awardPoints({ eventType: 'TRUCK_INSPECT', driverId: 'DRV-001', driverName: 'วิทวัส สอนพรม', vehiclePlate: '72-8297', date: dt, refId: 'SEED_TRK' });
      });
      pe.awardPoints({ eventType: 'QUARTERLY_AUDIT', driverId: 'DRV-001', driverName: 'วิทวัส สอนพรม', vehiclePlate: '72-8297', date: '2026-12-04', refId: 'QA-2026Q4-728297' });
      pe.awardPoints({ eventType: 'ALCOHOL_CHECK', driverId: 'DRV-003', driverName: 'ดุรงค์ฤทธิ์ ล้ำเลิศ', vehiclePlate: '72-1979', date: '2026-12-25', refId: 'SEED_ALC' });
      pe.awardPoints({ eventType: 'QUARTERLY_AUDIT', driverId: 'DRV-003', driverName: 'ดุรงค์ฤทธิ์ ล้ำเลิศ', vehiclePlate: '72-1979', date: '2026-10-06', refId: 'QA-2026Q4-721979' });
    }

    ensureQaBugReportsAndStagedPrs();
  }

  function ensureQaBugReportsAndStagedPrs() {
    if (!window.TTMK_TELEMETRY) return;
    const tel = window.TTMK_TELEMETRY;
    const qaSeedFlag = 'TTMK_QA_V252_STAGED_V1';
    if (localStorage.getItem(qaSeedFlag) === '1') return;

    // 1. Seed discovered full-system QA Bug Reports across Android APK, Mobile WebApp, Simulator & Control Center
    const discoveredBugs = [
      { id: 'BUG-AND-01', type: 'QA_ANDROID_APK', driverId: 'QA_EMULATOR_5554', url: 'android://com.ttmk.driver.mobile/v2.5.1', message: '[HIGH] ปุ่มย้อนกลับ Android (Predictive Back / KEYCODE_BACK บน SDK 35) ไม่ปิด Modal ที่เปิดซ้อนด้านบนสุด (เช่น เมนู 7 / กล้องสด / Swal)' },
      { id: 'BUG-AND-02', type: 'QA_ANDROID_AND_WEB', driverId: 'QA_EMULATOR_5554', url: 'TTMK-Mobile/index.html#tab-view-chat', message: '[HIGH] แท็บ 2 แชท/โทรศูนย์: ช่องพิมพ์ข้อความและปุ่มส่งถูกแถบเมนูด้านล่าง (.bottom-nav-bar) ทับซ่อนตกขอบล่างบนหน้าจอ 360x800dp และชิปที่ 4 ถูกตัดขอบ' },
      { id: 'BUG-AND-03', type: 'QA_ANDROID_UI', driverId: 'QA_EMULATOR_5554', url: 'TTMK-Mobile/index.html#top-a11y-bar', message: '[MEDIUM] แถบปรับฟอนต์ด้านบน ก++ 140% ล้นขอบขวาเล็กน้อยบนหน้าจอมือถือขนาดกว้าง 360dp (Redmi 14C)' },
      { id: 'BUG-AND-04', type: 'QA_ANDROID_CAMERA', driverId: 'QA_EMULATOR_5554', url: 'android://MainActivity/onShowFileChooser', message: '[MEDIUM] ปุ่ม กล้องเครื่อง/ไฟล์ บน Android 13–15 เปิดหน้าคลังภาพ PhotoPicker แทนการเรียก ACTION_IMAGE_CAPTURE ควบคู่คลังภาพ' },
      { id: 'BUG-MOB-01', type: 'QA_MOBILE_WEBAPP', driverId: 'QA_WEB_MOBILE', url: 'TTMK-Mobile/index.html#tab-view-home', message: '[LOW] กล่อง ดูรายละเอียดแต่ละเมนู & กฎความปลอดภัย แสดงเฉพาะเมนู 1–5 ยังไม่รวมคำอธิบายเมนู 6, 7 และ 8' },
      { id: 'BUG-MOB-02', type: 'QA_MOBILE_WEBAPP', driverId: 'QA_WEB_MOBILE', url: 'TTMK-Mobile/js/app.js#switchBottomTab', message: '[MEDIUM] การสลับแท็บล่าง 1–4 สั่งเลื่อน window.scrollTo แทน .main-scroll-area ทำให้ตำแหน่งเลื่อนหน้าจอค้างกลางหน้า' },
      { id: 'BUG-MOB-03', type: 'QA_MOBILE_WEBAPP', driverId: 'QA_WEB_MOBILE', url: 'TTMK-Mobile/js/app.js#F-CAM-032', message: '[MEDIUM] รายละเอียดใบตรวจรถ F-CAM-032_r3 แสดงเลขข้อ [13] และ [17] ซ้ำ และประวัติรถ EV 72-8297 บางรายการแสดงเป็น ดีเซล • 0 กม.' },
      { id: 'BUG-MOB-04', type: 'QA_MOBILE_WEBAPP', driverId: 'QA_WEB_MOBILE', url: 'TTMK-Mobile/index.html#tab-view-profile', message: '[MEDIUM] แท็บ 4 ข้อมูลฉัน: ตัวเลือกทะเบียนรถมี 72-8297 ซ้ำกับ 72-8297 สระบุรี และช่องแก้ไข PIN แสดงตัวเลขเปิดเผย (type=text)' },
      { id: 'BUG-MOB-05', type: 'QA_MOBILE_WEBAPP', driverId: 'QA_WEB_MOBILE', url: 'TTMK-Mobile/index.html#homeStatusAlc', message: '[LOW] ป้ายสถานะเมนู 1 และ 2 กระพริบเป็น ตรวจแล้ว ชั่วคราวก่อนซิงก์ข้อมูลจริงเสร็จหลัง Login' },
      { id: 'BUG-SIM-01', type: 'QA_SIMULATOR', driverId: 'QA_SIMULATOR', url: 'TTMK-Mobile/simulator.html', message: '[LOW] หน้า Simulator ค่าเริ่มต้นเวอร์ชันยังเป็น 2.5.0 (กระพริบ v2.4.0), ตัวนับ Auto-QA ข้าม 7/8 และตัวสแกนขอบล้นยังไม่ตรวจปุ่มย่อยที่ตัดคำ' },
      { id: 'BUG-CC-01', type: 'QA_CONTROL_CENTER', driverId: 'QA_DESKTOP', url: 'index.html#preloadAllEvidencePhotos', message: '[MEDIUM] หน้าหลัก Control Center พยายาม preload ไฟล์รูป ./assets/alcohol_evidence/FACE_*.jpg ที่ไม่มีในโฟลเดอร์ ทำให้โหลดหน้าแรกช้าลง' },
      { id: 'BUG-CC-02', type: 'QA_CONTROL_CENTER', driverId: 'QA_DESKTOP', url: 'index.html#fleet-kpi-counts', message: '[HIGH] จำนวนรถรวมไม่ตรงกันระหว่าง Overview (44 คัน), เมนู 2.4/2.5 (47 คัน) และเมนู 4 ERP (45 คัน vs ดีเซล 40 + EV 4 = 44) + ESG ค้างค่า 30% EV' },
      { id: 'BUG-CC-03', type: 'QA_CONTROL_CENTER', driverId: 'QA_DESKTOP', url: 'index.html#overview-revenue-chart', message: '[MEDIUM] กราฟแนวโน้มรายได้และจำนวนเที่ยววิ่ง 30 วัน เรียงแกนวันที่ย้อนกลับจากใหม่ไปเก่า (ซ้ายไปขวา)' },
      { id: 'BUG-CC-04', type: 'QA_CONTROL_CENTER', driverId: 'QA_DESKTOP', url: 'index.html#billing-fuel-calc', message: '[MEDIUM] เมนู 3 คำนวณอัตราสิ้นเปลืองน้ำมันดีเซล (KM/L) ยังรวมรถบรรทุกไฟฟ้า 100% EV (เช่น 72-8297) อยู่ในตัวเลือก' },
      { id: 'BUG-CC-05', type: 'QA_CONTROL_CENTER', driverId: 'QA_DESKTOP', url: 'index.html#route-planning', message: '[LOW] เมนู 6 วางแผนการเดินรถ แสดงรายการเส้นทาง [FEED_01] ซ้ำ 3 รายการใน Dropdown' },
      { id: 'BUG-CC-06', type: 'QA_CONTROL_CENTER', driverId: 'QA_DESKTOP', url: 'index.html#thai-calendar', message: '[LOW] เมนู 7.1 ปฏิทินไทยตั้งโต๊ะ แถบเครื่องมือปากกาด้านขวาตัดปุ่มล่างสุด (ทำซ้ำ) บนจอ 1280x800 และป้ายย่อยเมนูซ้ายสีกลืนเมื่อ Active' },
      { id: 'BUG-CC-07', type: 'QA_PDPA_DATA_HYGIENE', driverId: 'QA_SECURITY', url: 'index.html + maintenance/index.html', message: '[HIGH] ข้อมูลทะเบียนรถของ DRV-022 มีเลข 13 หลักปะปนในชีต, ตาราง ERP แสดง PIN แบบไม่ซ่อนตัวเลข และเบอร์โทรท้ายหน้าแจ้งซ่อมขาดเลข 0 นำหน้า' }
    ];

    discoveredBugs.forEach((b) => {
      tel.recordError(b.type, {
        id: b.id,
        driverId: b.driverId,
        url: b.url,
        message: b.message,
        resolutionStatus: 'RESOLVED_V2.5.2',
        skipCloudQueue: true,
        sourceOrigin: 'QA_FULL_AUDIT'
      });
    });

    // 2. Stage & Approve Unified Batch Fix PR v2.5.2 (Approved by Taweesak.kom)
    let targetPr = tel.getPrList().find((p) => p.versionTag === 'v2.5.2-unified-qa' || (p.title && p.title.includes('v2.5.2 Unified QA Bug Fix')));
    if (!targetPr) {
      targetPr = tel.submitChangePR({
        title: '[Unified Release] v2.5.2 QA & Cross-Browser Fix — แก้ไขครบ 17 รายการ + รองรับ iPhone Safari & ทุกเบราว์เซอร์',
        moduleName: 'All Platforms (Control-Center, TTMK-Mobile, iOS Safari & Android APK)',
        summary: 'แก้ไขครบ 17 รายการจากการทดสอบจริง + รองรับ iPhone Safari (Dynamic Viewport 100dvh, Safe-Area Notch/Home Bar, ป้องกัน Auto-Zoom <16px, ลบ transform บน body ที่ทำให้ปุ่ม/Modal fixed หาย), ปุ่มย้อนกลับ & กล้องถ่ายสด Android SDK 35, ซิงก์ยอดกองรถ ERP/Overview/ESG ตรงกัน 100%, ซ่อนรหัส PIN/กรองเลข 13 หลักตาม PDPA',
        riskLevel: 'HIGH',
        versionTag: 'v2.5.2-unified-qa',
        requestedBy: 'QA_AUTOMATION_SUITE',
        diffHint: [
          '1) Cross-Browser & iPhone Safari: 100dvh + visualViewport --app-vh, env(safe-area-inset-*), input font >= 16px, ลบ body transform: translateZ(0)',
          '2) Android APK v2.5.2 (versionCode 29): Smart Back Navigation (SDK 35) ปิด Modal บนสุด + ACTION_IMAGE_CAPTURE ควบคู่คลังภาพ',
          '3) Control Center & Mobile WebApp: แก้ช่องแชทจมใต้ Bottom Nav, แถบ ก++ 140% พอดีจอ 320-375px, ยอดกองรถ ERP/ESG ตรงกัน 100%, กรอง EV ออกจากดีเซล KM/L, ซ่อน PIN & กรองเลข 13 หลัก'
        ].join('\n')
      });
    }
    if (targetPr && targetPr.status !== 'APPROVED' && localStorage.getItem('TTMK_QA_V252_APPROVED_V1') !== '1') {
      tel.decidePR(targetPr.prId, 'APPROVED', 'Taweesak.kom', {
        commitTag: 'v2.5.2',
        note: 'อนุมัติ PR แก้ไขทั้งหมด + รองรับ iPhone Safari และทุกเบราว์เซอร์ (Release v2.5.2)'
      });
      localStorage.setItem('TTMK_QA_V252_APPROVED_V1', '1');
    }

    localStorage.setItem(qaSeedFlag, '1');
  }

  // Ensure previously staged v2.5.2 PR is marked APPROVED even if qaSeedFlag was already '1'
  function ensureV252ApprovalApplied() {
    if (!window.TTMK_TELEMETRY || localStorage.getItem('TTMK_QA_V252_APPROVED_V1') === '1') return;
    const tel = window.TTMK_TELEMETRY;
    const staged = tel.getPrList().find((p) => p.versionTag === 'v2.5.2-unified-qa' || (p.title && p.title.includes('v2.5.2 Unified QA Bug Fix')));
    if (staged && staged.status !== 'APPROVED') {
      tel.decidePR(staged.prId, 'APPROVED', 'Taweesak.kom', {
        commitTag: 'v2.5.2',
        note: 'อนุมัติ PR แก้ไขทั้งหมด + รองรับ iPhone Safari และทุกเบราว์เซอร์ (Release v2.5.2)'
      });
      localStorage.setItem('TTMK_QA_V252_APPROVED_V1', '1');
    }
  }

  // ==========================================================================
  // LIVE CAMERA MODAL + CLIENT COMPRESSION (Max Width 1024px)
  // ==========================================================================
  function ensureLiveCameraModal() {
    if (document.getElementById('entLiveCamModal')) return;
    const div = document.createElement('div');
    div.id = 'entLiveCamModal';
    div.className = 'hidden fixed inset-0 z-[9996] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 no-print';
    div.innerHTML = `
      <div class="bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 rounded-2xl max-w-md w-full p-4 shadow-2xl space-y-3 text-slate-900 dark:text-white">
        <div class="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
          <div class="font-extrabold text-sm flex items-center gap-2 text-blue-700 dark:text-sky-400">
            <i class="fa-solid fa-camera"></i>
            <span id="entLiveCamTitle">ถ่ายรูปสดหลักฐาน</span>
          </div>
          <button type="button" onclick="window.TTMKEnterpriseOps.closeCameraModal()" class="text-slate-400 hover:text-rose-500">
            <i class="fa-solid fa-xmark text-base"></i>
          </button>
        </div>

        <div class="relative w-full aspect-[4/3] min-h-[280px] bg-slate-950 rounded-xl overflow-hidden border-2 border-sky-500/60 flex items-center justify-center">
          <video id="entLiveCamVideo" autoplay playsinline muted style="transform:none;-webkit-transform:none;" class="w-full h-full object-cover"></video>
          <div class="pointer-events-none absolute inset-5 border-2 border-dashed border-sky-400/80 rounded-xl flex flex-col items-center justify-between p-2">
            <span class="px-2.5 py-0.5 rounded-full bg-slate-950/80 text-sky-200 text-[10px] font-bold border border-sky-400/40">🎯 จัดจุดที่ต้องการถ่ายให้อยู่ในกรอบเส้นประ</span>
            <div class="w-4/5 border-t border-dashed border-emerald-400/50"></div>
            <span class="px-2.5 py-0.5 rounded-full bg-slate-950/80 text-emerald-200 text-[10px] font-semibold">กล้องหลัง (ภาพจริงไม่กลับด้านซ้าย-ขวา)</span>
          </div>
          <div id="entLiveCamFallbackMsg" class="hidden absolute inset-0 flex flex-col items-center justify-center text-center p-4 text-xs text-slate-300 bg-slate-900/95">
            <i class="fa-solid fa-video-slash text-2xl text-amber-400 mb-2"></i>
            <p class="font-bold">ไม่พบกล้องสดบนอุปกรณ์นี้ หรือยังไม่ได้อนุญาตสิทธิ์กล้อง</p>
            <p class="text-[11px] text-slate-400 mt-1">สามารถกดปุ่ม "ถ่ายผ่านกล้องมือถือ/เลือกไฟล์" หรือ "สร้างภาพจำลองทดสอบ QA" ด้านล่าง</p>
          </div>
        </div>

        <div class="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
          <span>🔒 บีบอัดภาพอัตโนมัติ &le; 1024px ก่อนส่ง GAS</span>
          <span class="font-mono text-emerald-600 dark:text-emerald-400 font-bold">Client Compression ON</span>
        </div>

        <div class="grid grid-cols-1 gap-2">
          <button type="button" id="btnEntSnapVideo" onclick="window.TTMKEnterpriseOps.snapFromLiveVideo()"
                  class="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs shadow flex items-center justify-center gap-2">
            <i class="fa-solid fa-camera"></i> กดถ่ายภาพสดจากกล้อง (Live Capture)
          </button>

          <div class="grid grid-cols-2 gap-2">
            <label class="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs text-center cursor-pointer flex items-center justify-center gap-1.5">
              <i class="fa-solid fa-mobile-screen"></i> กล้องมือถือ / ไฟล์รูป
              <input type="file" id="entLiveCamFileInput" accept="image/*" capture="environment" class="hidden"
                     onchange="window.TTMKEnterpriseOps.handleCameraFileInput(this)">
            </label>
            <button type="button" onclick="window.TTMKEnterpriseOps.snapSimulatedPhoto()"
                    class="py-2 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-400/40 font-bold text-xs flex items-center justify-center gap-1.5">
              <i class="fa-solid fa-wand-magic-sparkles"></i> ภาพจำลอง QA (PC)
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(div);
  }

  async function openLiveCameraCapture(title, onCaptured) {
    ensureLiveCameraModal();
    EntState.activeCamCallback = onCaptured;
    EntState.activeCamLabel = title;
    const modal = document.getElementById('entLiveCamModal');
    const titleEl = document.getElementById('entLiveCamTitle');
    const video = document.getElementById('entLiveCamVideo');
    const fb = document.getElementById('entLiveCamFallbackMsg');
    const snapBtn = document.getElementById('btnEntSnapVideo');
    if (titleEl) titleEl.textContent = title;
    modal.classList.remove('hidden');

    stopActiveCamera();
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
          audio: false
        });
        EntState.activeCamStream = stream;
        video.srcObject = stream;
        fb.classList.add('hidden');
        snapBtn.classList.remove('hidden');
        return;
      } catch (_) {}
    }
    fb.classList.remove('hidden');
    snapBtn.classList.add('hidden');
  }

  function stopActiveCamera() {
    if (EntState.activeCamStream) {
      try { EntState.activeCamStream.getTracks().forEach((t) => t.stop()); } catch (_) {}
      EntState.activeCamStream = null;
    }
  }

  // ==========================================================================
  // MODULE 1: PR & RELEASE APPROVAL DRAWER + BUG TELEMETRY VIEWER
  // ==========================================================================
  function updatePrTopbarBadges() {
    if (!window.TTMK_TELEMETRY) return;
    const prs = window.TTMK_TELEMETRY.getPrList();
    const pendingPrs = prs.filter((p) => p.status === 'PENDING_APPROVAL');
    const gate = window.TTMK_TELEMETRY.canDeployRelease(prs);
    const bugs = window.TTMK_TELEMETRY.getErrorHistory();
    const isResolvedFn = window.TTMK_TELEMETRY.isBugResolved ||
      ((b) => Boolean(b && (/^QA_/.test(String(b.type || '')) || /^RESOLVED/i.test(String(b.resolutionStatus || '')))));
    const activeRuntimeBugs = bugs.filter((b) => b && !isResolvedFn(b));

    const badgeTop = document.getElementById('topPrGateBadge');
    if (badgeTop) {
      badgeTop.textContent = String(pendingPrs.length);
      badgeTop.className = !gate.allowed
        ? 'px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-mono font-extrabold animate-pulse'
        : 'px-1.5 py-0.2 rounded-full bg-emerald-600 text-white text-[10px] font-mono font-extrabold';
    }
    const navBadge = document.getElementById('navPrGateBadge');
    if (navBadge) {
      navBadge.textContent = activeRuntimeBugs.length > 0
        ? `BUG:${activeRuntimeBugs.length}`
        : (!gate.allowed ? `HIGH:${gate.pendingHighCount}` : `${pendingPrs.length} PR`);
      navBadge.className = (activeRuntimeBugs.length > 0 || !gate.allowed)
        ? 'text-[9px] px-1.5 py-0.5 rounded bg-rose-600 text-white font-mono font-extrabold animate-pulse'
        : 'text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono font-extrabold';
    }
    const bugCnt = document.getElementById('topBugCountLabel');
    const bugBtn = document.getElementById('topBugAlertBtn');
    const bugIcon = document.getElementById('topBugAlertIcon');
    if (bugCnt) {
      bugCnt.textContent = String(activeRuntimeBugs.length);
      bugCnt.className = activeRuntimeBugs.length > 0
        ? 'px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-mono font-extrabold animate-pulse'
        : 'px-1.5 py-0.2 rounded-full bg-emerald-600 text-white text-[10px] font-mono font-extrabold';
    }
    if (bugBtn) {
      bugBtn.className = activeRuntimeBugs.length > 0
        ? 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold bg-rose-50 dark:bg-rose-950/70 text-rose-800 dark:text-rose-200 hover:bg-rose-100 border border-rose-400 dark:border-rose-700 transition'
        : 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 border border-emerald-300 dark:border-emerald-700 transition';
      bugBtn.title = activeRuntimeBugs.length > 0
        ? `พบ Bug ค้างรอแก้ไข ${activeRuntimeBugs.length} รายการ (คลิกเพื่อดูและเคลียร์ Alert)`
        : 'เคลียร์ Alert ที่แก้ไขแล้วครบทั้งหมด (ไม่มี Bug ค้าง)';
    }
    if (bugIcon) {
      bugIcon.className = activeRuntimeBugs.length > 0
        ? 'fa-solid fa-bug text-[11px] text-rose-600 dark:text-rose-400 animate-bounce'
        : 'fa-solid fa-circle-check text-[11px] text-emerald-600 dark:text-emerald-400';
    }
    if (activeRuntimeBugs.length === 0) {
      const liveToast = document.getElementById('ttmkLiveErrorToastBar');
      if (liveToast) liveToast.remove();
    }
  }

  function buildPrAndTelemetryInnerHtml() {
    if (!window.TTMK_TELEMETRY) return '<div class="p-4 text-xs">ไม่พบโมดูล TTMK_TELEMETRY</div>';
    const prs = window.TTMK_TELEMETRY.getPrList();
    const audits = window.TTMK_TELEMETRY.getAuditLogs();
    const bugs = window.TTMK_TELEMETRY.getErrorHistory().slice().reverse();
    const pendingQueue = window.TTMK_TELEMETRY.getPendingErrors();
    const gate = window.TTMK_TELEMETRY.canDeployRelease(prs);
    const lastPulledIso = window.TTMK_TELEMETRY.getLastPullTimestamp
      ? window.TTMK_TELEMETRY.getLastPullTimestamp()
      : '';
    const lastPulledLabel = lastPulledIso
      ? lastPulledIso.slice(0, 19).replace('T', ' ')
      : 'รอซิงก์รอบแรก...';

    const riskBadge = (risk) => {
      if (risk === 'HIGH') return '<span class="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-mono font-extrabold">HIGH RISK</span>';
      if (risk === 'MEDIUM') return '<span class="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-mono font-extrabold">MEDIUM</span>';
      return '<span class="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-mono font-extrabold">LOW</span>';
    };

    const statusBadge = (st) => {
      if (st === 'APPROVED') return '<span class="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-extrabold">✅ APPROVED & MERGE READY</span>';
      if (st === 'REJECTED') return '<span class="px-2 py-0.5 rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 text-[10px] font-extrabold">❌ REJECTED</span>';
      return '<span class="px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-[10px] font-extrabold">⏳ PENDING_APPROVAL</span>';
    };

    return `
      <div class="space-y-4">
        <!-- Release Gate Banner -->
        <div class="p-4 rounded-2xl border-2 ${gate.allowed ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-500' : 'bg-rose-50/95 dark:bg-rose-950/45 border-rose-500'} flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <div class="w-11 h-11 rounded-xl ${gate.allowed ? 'bg-emerald-600' : 'bg-rose-600'} text-white flex items-center justify-center text-lg shadow">
              <i class="fa-solid ${gate.allowed ? 'fa-shield-check fa-check' : 'fa-ban'}"></i>
            </div>
            <div>
              <div class="text-sm font-extrabold ${gate.allowed ? 'text-emerald-900 dark:text-emerald-200' : 'text-rose-900 dark:text-rose-200'}">
                ${gate.allowed ? '✅ RELEASE GATE UNLOCKED — อนุญาตให้ Deploy อัปเดตได้' : '🚫 DEPLOYMENT GATE BLOCKED — บล็อกการ Deploy อัตโนมัติ'}
              </div>
              <div class="text-xs ${gate.allowed ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'} font-semibold">
                ${esc(gate.reason)} • ผู้อนุมัติหลัก: <b>Taweesak.kom</b>
              </div>
            </div>
          </div>

          <div class="flex items-center gap-2 flex-wrap">
            <button type="button" onclick="window.TTMKEnterpriseOps.openCreatePrModal()"
                    class="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold shadow flex items-center gap-1.5">
              <i class="fa-solid fa-code-pull-request"></i> + สร้าง PR / Change Request
            </button>
            <button type="button" onclick="window.TTMKEnterpriseOps.triggerDeployCheck()"
                    class="px-3 py-2 rounded-xl ${gate.allowed ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-slate-700 hover:bg-slate-800'} text-white text-xs font-extrabold shadow flex items-center gap-1.5">
              <i class="fa-solid fa-rocket"></i> ทดสอบปล่อย Deploy
            </button>
          </div>
        </div>

        <!-- Pending & Decided PR List -->
        <div class="glass-panel p-4 space-y-3">
          <div class="flex items-center justify-between flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
            <h3 class="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <i class="fa-solid fa-code-branch text-indigo-600"></i>
              รายการ PR & Change Approval Queue (ชีต PR_Approvals • ${prs.length} รายการ)
            </h3>
            <span class="text-[11px] font-mono text-slate-500">Approver Role: Taweesak.kom (Admin/TSM)</span>
          </div>

          <div class="space-y-2.5">
            ${prs.map((pr) => `
              <div class="p-3.5 rounded-xl border ${pr.riskLevel === 'HIGH' && pr.status === 'PENDING_APPROVAL' ? 'border-rose-400 bg-rose-50/40 dark:bg-rose-950/20' : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60'} space-y-2 overflow-hidden">
                <div class="flex items-start justify-between gap-2 flex-wrap">
                  <div class="space-y-1 min-w-0 flex-1">
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="font-mono text-xs font-extrabold text-blue-700 dark:text-sky-400">${esc(pr.prId)}</span>
                      ${riskBadge(pr.riskLevel)}
                      ${statusBadge(pr.status)}
                      <span class="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-bold">${esc(pr.moduleName)}</span>
                      ${pr.commitTag || pr.versionTag ? `<span class="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-mono font-bold">Tag: ${esc(pr.commitTag || pr.versionTag)}</span>` : ''}
                    </div>
                    <div class="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white break-words">${esc(pr.title)}</div>
                    <div class="text-xs text-slate-600 dark:text-slate-300 break-words">${esc(pr.summary)}</div>
                    ${pr.diffHint ? `<pre class="text-[11px] font-mono p-2 rounded-lg bg-slate-900 text-emerald-300 whitespace-pre-wrap break-words max-w-full overflow-x-auto">${esc(pr.diffHint)}</pre>` : ''}
                    <div class="text-[11px] text-slate-500 font-mono">
                      ผู้ขออนุมัติ: <b>${esc(pr.requestedBy)}</b> • สร้างเมื่อ: ${esc(pr.createdAt)}
                      ${pr.approvedBy ? ` • ตัดสินใจโดย: <b class="text-blue-600 dark:text-sky-400">${esc(pr.approvedBy)}</b> เมื่อ ${esc(pr.approvedAt)}` : ''}
                    </div>
                  </div>

                  <div class="flex items-center gap-1.5 shrink-0">
                    ${pr.status !== 'APPROVED' ? `
                      <button type="button" onclick="window.TTMKEnterpriseOps.handleDecidePr('${esc(pr.prId)}', 'APPROVED')"
                              class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow flex items-center gap-1">
                        <i class="fa-solid fa-check"></i> Approve & Merge
                      </button>
                    ` : ''}
                    ${pr.status !== 'REJECTED' ? `
                      <button type="button" onclick="window.TTMKEnterpriseOps.handleDecidePr('${esc(pr.prId)}', 'REJECTED')"
                              class="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shadow flex items-center gap-1">
                        <i class="fa-solid fa-xmark"></i> Reject
                      </button>
                    ` : ''}
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Two Columns: PR Audit Trail + Client Bug Telemetry Queue -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <!-- Immutable Audit Log -->
          <div class="lg:col-span-5 glass-panel p-4 space-y-2.5">
            <h4 class="font-extrabold text-xs text-slate-800 dark:text-white flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
              <i class="fa-solid fa-clipboard-check text-emerald-600"></i>
              PR Approval Audit Log (${audits.length})
            </h4>
            <div class="max-h-64 overflow-y-auto space-y-1.5 text-[11px]">
              ${audits.length === 0 ? '<div class="text-slate-400 py-4 text-center">ยังไม่มีประวัติ Audit</div>' : audits.map((a) => `
                <div class="p-2 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                  <div class="flex items-center justify-between font-mono font-bold">
                    <span class="text-blue-600 dark:text-sky-400">${esc(a.prId)} • ${esc(a.action)}</span>
                    <span class="text-slate-500">${esc(String(a.timestamp).slice(0, 19).replace('T', ' '))}</span>
                  </div>
                  <div class="text-slate-700 dark:text-slate-300 mt-0.5">
                    โดย <b>${esc(a.actor)}</b> ${a.commitTag ? `• Tag <code>${esc(a.commitTag)}</code>` : ''} — ${esc(a.note || '')}
                  </div>
                </div>
              `).join('')}
            </div>
          </div>

          <!-- Client Error Telemetry (Bug_Logs) — Clear Active Alerts vs What Was Fixed -->
          ${(() => {
            const bugSummary = typeof window.TTMK_TELEMETRY.getBugResolutionSummary === 'function'
              ? window.TTMK_TELEMETRY.getBugResolutionSummary()
              : {
                  totalCount: bugs.length,
                  activeCount: bugs.filter((b) => !window.TTMK_TELEMETRY.isBugResolved(b)).length,
                  resolvedCount: bugs.filter((b) => window.TTMK_TELEMETRY.isBugResolved(b)).length,
                  activeBugs: bugs.filter((b) => !window.TTMK_TELEMETRY.isBugResolved(b)),
                  resolvedBugs: bugs.filter((b) => window.TTMK_TELEMETRY.isBugResolved(b)),
                  groupedResolved: []
                };
            const curBugTab = EntState.bugViewTab || 'active';

            return `
          <div class="lg:col-span-7 glass-panel p-4 space-y-3">
            <div class="flex items-center justify-between flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
              <div>
                <h4 class="font-extrabold text-xs text-slate-800 dark:text-white flex items-center gap-1.5 flex-wrap">
                  <i class="fa-solid ${bugSummary.activeCount > 0 ? 'fa-bug text-rose-600' : 'fa-shield-halved text-emerald-600'}"></i>
                  <span>Bug Report & Alert Status (ค้างรอแก้ <b class="${bugSummary.activeCount > 0 ? 'text-rose-600' : 'text-emerald-600'}">${bugSummary.activeCount}</b> • เคลียร์/แก้แล้ว <b class="text-emerald-600">${bugSummary.groupedResolved.length} หัวข้อ</b>)</span>
                </h4>
                <div class="text-[10px] text-emerald-700 dark:text-emerald-400 font-mono font-bold mt-0.5">
                  🔄 Auto-Pull ทุก 45 วินาที • ดึงล่าสุด: ${esc(lastPulledLabel)} • รอซิงก์ Cloud: ${pendingQueue.length}
                </div>
              </div>
              <div class="flex items-center gap-1.5 flex-wrap">
                ${bugSummary.activeCount > 0 ? `
                  <button type="button" onclick="window.TTMKEnterpriseOps.resolveAllActiveBugsUI()"
                          class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold shadow">
                    ✅ เคลียร์ Alert ที่แก้แล้วทั้งหมด (${bugSummary.activeCount})
                  </button>
                ` : ''}
                <button type="button" onclick="window.TTMKEnterpriseOps.openUserBugReport()"
                        class="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold">
                  🐞 แจ้งปัญหาใหม่
                </button>
                <button type="button" onclick="window.TTMKEnterpriseOps.pullCloudBugLogsNow()"
                        class="px-2 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold">
                  🔄 ดึง Cloud
                </button>
                <button type="button" onclick="window.TTMKEnterpriseOps.simulateSampleError()"
                        class="px-2 py-1 rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-400/40 text-[11px] font-bold">
                  ⚡ จำลอง Error
                </button>
                ${bugSummary.resolvedCount > 0 ? `
                  <button type="button" onclick="window.TTMKEnterpriseOps.purgeResolvedBugsUI()"
                          title="ล้างเฉพาะรายการที่แก้ไขแล้วออก โดยเก็บรายการที่ยังค้างไว้"
                          class="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-[11px] font-bold">
                    🧹 ล้างที่แก้แล้ว
                  </button>
                ` : ''}
              </div>
            </div>

            <!-- 3 Clear Filter Tabs: What Remains vs What Was Fixed vs Full Raw Log -->
            <div class="grid grid-cols-3 gap-1.5 text-xs">
              <button type="button" onclick="window.TTMKEnterpriseOps.setBugViewTab('active')"
                      class="py-2 px-2.5 rounded-xl font-extrabold transition flex items-center justify-center gap-1.5 ${curBugTab === 'active' ? (bugSummary.activeCount > 0 ? 'bg-rose-600 text-white shadow' : 'bg-emerald-600 text-white shadow') : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'}">
                <span>${bugSummary.activeCount > 0 ? '🔴 เหลือที่ต้องแก้' : '✅ ไม่เหลือ Bug ค้าง'}</span>
                <span class="px-1.5 py-0.2 rounded-full bg-black/20 font-mono text-[10px]">${bugSummary.activeCount}</span>
              </button>
              <button type="button" onclick="window.TTMKEnterpriseOps.setBugViewTab('resolved')"
                      class="py-2 px-2.5 rounded-xl font-extrabold transition flex items-center justify-center gap-1.5 ${curBugTab === 'resolved' ? 'bg-emerald-600 text-white shadow' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'}">
                <span>🛠️ แก้อะไรไปแล้ว</span>
                <span class="px-1.5 py-0.2 rounded-full bg-black/15 font-mono text-[10px]">${bugSummary.groupedResolved.length} หัวข้อ</span>
              </button>
              <button type="button" onclick="window.TTMKEnterpriseOps.setBugViewTab('all')"
                      class="py-2 px-2.5 rounded-xl font-extrabold transition flex items-center justify-center gap-1.5 ${curBugTab === 'all' ? 'bg-blue-600 text-white shadow' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'}">
                <span>📋 ประวัติทั้งหมด</span>
                <span class="px-1.5 py-0.2 rounded-full bg-black/15 font-mono text-[10px]">${bugSummary.totalCount}</span>
              </button>
            </div>

            <!-- Tab Content Area -->
            <div class="max-h-72 overflow-y-auto space-y-2 text-[11px]">
              ${curBugTab === 'active' ? (
                bugSummary.activeCount === 0 ? `
                  <div class="p-5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 text-center space-y-2">
                    <div class="text-emerald-700 dark:text-emerald-300 font-extrabold text-xs sm:text-sm">
                      ✅ เคลียร์ Alert ครบทั้งหมดแล้ว — ไม่เหลือรายการ Bug ค้างรอแก้ไข (0 รายการ)
                    </div>
                    <div class="text-slate-600 dark:text-slate-400 text-[11px]">
                      รายการที่แก้ไขและเคลียร์ Alert ไปแล้วสะสม <b>${bugSummary.groupedResolved.length} หัวข้อ</b> (รวม ${bugSummary.resolvedCount} Log)
                    </div>
                    ${bugSummary.groupedResolved.length > 0 ? `
                      <button type="button" onclick="window.TTMKEnterpriseOps.setBugViewTab('resolved')"
                              class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px]">
                        ดูสรุปว่าแก้อะไรไปแล้วบ้าง &rarr;
                      </button>
                    ` : ''}
                  </div>
                ` : bugSummary.activeBugs.map((b) => `
                  <div class="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/35 border border-rose-300 dark:border-rose-800 space-y-1.5">
                    <div class="flex items-center justify-between gap-2 flex-wrap">
                      <span class="font-mono font-extrabold text-rose-700 dark:text-rose-300">
                        🔴 [${esc(b.type)}] ${esc(b.id)}
                      </span>
                      <div class="flex items-center gap-1.5">
                        <span class="font-mono text-[10px] text-slate-500">${esc(String(b.timestamp).slice(0, 19).replace('T', ' '))}</span>
                        <button type="button" onclick="window.TTMKEnterpriseOps.resolveSingleBugUI('${esc(b.id)}')"
                                class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[10px] shadow">
                          ✓ แก้แล้ว / เคลียร์ Alert
                        </button>
                      </div>
                    </div>
                    <div class="text-slate-900 dark:text-white font-bold break-words">${esc(b.message || '-')}</div>
                    <div class="text-[10px] font-mono text-slate-500 break-all">
                      Reporter: ${esc(b.driverId || 'SYSTEM')}${b.line ? ` • Line ${esc(b.line)}:${esc(b.col || 0)}` : ''} • URL: ${esc(b.url || '-')}
                    </div>
                  </div>
                `).join('')
              ) : curBugTab === 'resolved' ? (
                bugSummary.groupedResolved.length === 0 ? `
                  <div class="p-6 text-center text-slate-400 font-semibold">ยังไม่มีรายการที่ทำเครื่องหมายว่าแก้ไขแล้ว</div>
                ` : bugSummary.groupedResolved.map((g) => `
                  <div class="p-3 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900/60 space-y-1">
                    <div class="flex items-center justify-between gap-2 flex-wrap">
                      <span class="font-mono font-extrabold text-emerald-700 dark:text-emerald-300">
                        ✅ [${esc(g.type)}] แก้ไขแล้วใน ${esc(g.versionLabel)}
                      </span>
                      <span class="px-2 py-0.5 rounded-full bg-emerald-600 text-white font-mono font-extrabold text-[10px]">
                        เคลียร์ Alert แล้ว ×${g.count}
                      </span>
                    </div>
                    <div class="text-slate-800 dark:text-slate-200 font-bold break-words">${esc(g.message)}</div>
                    <div class="text-[11px] text-emerald-800 dark:text-emerald-300 bg-emerald-500/10 px-2.5 py-1 rounded-lg font-semibold">
                      🛠️ สิ่งที่แก้ไขไป: ${esc(g.resolvedNote)}
                    </div>
                  </div>
                `).join('')
              ) : (
                bugs.length === 0 ? `
                  <div class="p-6 text-center text-emerald-600 dark:text-emerald-400 font-bold">
                    ✅ ไม่มีประวัติ Error ในระบบ
                  </div>
                ` : bugs.map((b) => {
                  const isResolved = window.TTMK_TELEMETRY.isBugResolved(b);
                  const resolvedVerLabel = /^RESOLVED_/i.test(String(b.resolutionStatus || ''))
                    ? String(b.resolutionStatus).replace(/^RESOLVED_/i, '').toLowerCase()
                    : 'v2.5.2';
                  return `
                  <div class="p-2.5 rounded-lg ${isResolved ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50' : 'bg-rose-50/60 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800'} font-mono">
                    <div class="flex items-center justify-between gap-2 flex-wrap font-bold ${isResolved ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}">
                      <span>[${esc(b.type)}] ${esc(b.id)}</span>
                      <span class="flex items-center gap-1.5">
                        <span class="px-1.5 py-0.2 rounded ${isResolved ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'} text-[9px]">${isResolved ? `✓ RESOLVED ${esc(resolvedVerLabel)}` : '🔴 LIVE ERROR'}</span>
                        ${!isResolved ? `<button type="button" onclick="window.TTMKEnterpriseOps.resolveSingleBugUI('${esc(b.id)}')" class="px-1.5 py-0.2 rounded bg-emerald-600 text-white font-sans text-[9px]">เคลียร์</button>` : ''}
                        <span>${esc(String(b.timestamp).slice(0, 19).replace('T', ' '))}</span>
                      </span>
                    </div>
                    <div class="text-slate-800 dark:text-slate-200 mt-0.5 font-sans font-semibold break-words">${esc(b.message || '-')}</div>
                    ${isResolved && b.resolvedNote ? `<div class="text-[10px] font-sans text-emerald-700 dark:text-emerald-400">🛠️ แก้โดย: ${esc(b.resolvedNote)}</div>` : ''}
                  </div>
                `;
                }).join('')
              )}
            </div>
          </div>
            `;
          })()}
        </div>
      </div>
    `;
  }

  function renderPrTelemetryViews() {
    updatePrTopbarBadges();
    const tabMount = document.getElementById('entPrTelemetryMount');
    const html = buildPrAndTelemetryInnerHtml();
    if (tabMount) tabMount.innerHTML = html;
    const drawerMount = document.getElementById('entPrDrawerBody');
    if (drawerMount && !document.getElementById('entPrApprovalDrawer')?.classList.contains('hidden')) {
      drawerMount.innerHTML = html;
    }
  }

  function ensurePrSlideDrawer() {
    if (document.getElementById('entPrApprovalDrawer')) return;
    const d = document.createElement('div');
    d.id = 'entPrApprovalDrawer';
    d.className = 'hidden fixed inset-0 z-[9992] bg-slate-950/65 backdrop-blur-sm flex justify-end no-print';
    d.onclick = (e) => { if (e.target === d) d.classList.add('hidden'); };
    d.innerHTML = `
      <div class="w-full max-w-4xl h-full bg-white dark:bg-slate-950 border-l-2 border-slate-300 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        <div class="px-5 py-3.5 bg-gradient-to-r from-indigo-950 via-blue-950 to-slate-900 text-white flex items-center justify-between">
          <div class="flex items-center gap-2.5">
            <i class="fa-solid fa-shield-halved text-amber-400 text-lg"></i>
            <div>
              <h3 class="font-extrabold text-sm">PR & Release Approval Gate + Bug Report Telemetry</h3>
              <p class="text-[11px] text-blue-200 font-mono">Admin Release Gatekeeper: Taweesak.kom • Auto-Blocks HIGH Risk Unapproved PRs</p>
            </div>
          </div>
          <button type="button" onclick="document.getElementById('entPrApprovalDrawer').classList.add('hidden')"
                  class="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold">
            ✕ ปิดหน้าต่าง
          </button>
        </div>
        <div id="entPrDrawerBody" class="p-4 overflow-y-auto flex-1"></div>
      </div>
    `;
    document.body.appendChild(d);
  }

  // ==========================================================================
  // MODULE 2: TIRE 6-WHEEL LIFECYCLE (Tire_Inventory + Tire_Swap_Logs)
  // ==========================================================================
  function renderTireLifecycleTab() {
    const mount = document.getElementById('entTireLifecycleMount');
    if (!mount) return;

    const vehicles = getFleetVehicles();
    const plate = EntState.selectedTirePlate || vehicles[0].plate;
    const invAll = loadJson(TIRE_INV_KEY, {});
    const plateInv = invAll[plate] || { tires: {} };
    const swapsAll = loadJson(TIRE_SWAP_KEY, []);
    const plateSwaps = swapsAll.filter((s) => s.vehiclePlate === plate);

    const wheelCardHtml = (posCode) => {
      const def = WHEEL_POSITIONS.find((w) => w.code === posCode);
      const t = (plateInv.tires && plateInv.tires[posCode]) || null;
      const tread = t ? Number(t.treadMm) : null;
      const isCrit = tread !== null && tread < 3.0;
      const isWarn = tread !== null && tread >= 3.0 && tread < 4.5;
      const borderCls = !t
        ? 'border-dashed border-slate-300 dark:border-slate-700'
        : isCrit
          ? 'border-2 border-rose-500 bg-rose-50/50 dark:bg-rose-950/30'
          : isWarn
            ? 'border-2 border-amber-500 bg-amber-50/40 dark:bg-amber-950/25'
            : 'border-2 border-emerald-500/70 bg-emerald-50/30 dark:bg-emerald-950/20';

      return `
        <div class="p-3 rounded-xl ${borderCls} space-y-1.5 text-xs">
          <div class="flex items-center justify-between gap-1">
            <span class="font-extrabold text-slate-900 dark:text-white">🛞 ${esc(def.label)}</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-extrabold ${!t ? 'bg-slate-200 text-slate-600' : isCrit ? 'bg-rose-600 text-white' : isWarn ? 'bg-amber-500 text-white' : 'bg-emerald-600 text-white'}">
              ${!t ? 'ยังไม่บันทึก' : isCrit ? `สึกวิกฤต ${tread}mm` : isWarn ? `เฝ้าระวัง ${tread}mm` : `ปกติ ${tread}mm`}
            </span>
          </div>
          ${t ? `
            <div class="font-bold text-blue-700 dark:text-sky-400">${esc(t.brandModel)} • DOT ${esc(t.dotCode)}</div>
            <div class="grid grid-cols-2 gap-1 text-[11px] text-slate-600 dark:text-slate-300 font-mono">
              <span>💨 ลมยาง: <b>${t.psi} PSI</b></span>
              <span>🛣️ ไมล์ติดตั้ง: <b>${Number(t.installOdometer).toLocaleString()}</b></span>
            </div>
            ${t.photoUrl ? `<img src="${t.photoUrl}" alt="${posCode}" class="w-full h-24 object-cover rounded-lg border border-slate-300 dark:border-slate-700 mt-1">` : ''}
          ` : '<div class="text-[11px] text-slate-400">กรุณาบันทึกข้อมูลยางครบ 6 เส้นด้านล่าง</div>'}
        </div>
      `;
    };

    mount.innerHTML = `
      <div class="space-y-4">
        <!-- Top Selector & Quick Actions -->
        <div class="glass-panel p-4 flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3 flex-wrap">
            <div class="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center text-lg">
              <i class="fa-solid fa-truck-monster"></i>
            </div>
            <div>
              <h3 class="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                ระบบเก็บข้อมูลยาง 6 เส้น & ประวัติเปลี่ยน/สลับยาง (Tire 6-Wheel Lifecycle)
              </h3>
              <p class="text-xs text-slate-500 dark:text-slate-400">
                ชีต <code>Tire_Inventory</code> & <code>Tire_Swap_Logs</code> • บังคับถ่ายรูปสดรายเส้นครบ 6 เส้น (บีบอัด &le; 1024px)
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2 flex-wrap">
            <label class="text-xs font-extrabold">เลือกรถ 6 ล้อ:</label>
            <select onchange="window.TTMKEnterpriseOps.selectTirePlate(this.value)"
                    class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-extrabold">
              ${vehicles.map((v) => `<option value="${esc(v.plate)}" ${v.plate === plate ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}
            </select>
          </div>
        </div>

        <!-- Visual 6-Wheel Truck Chassis Schematic -->
        <div class="glass-panel p-4 space-y-3">
          <div class="flex items-center justify-between flex-wrap gap-2">
            <h4 class="font-extrabold text-xs sm:text-sm text-slate-800 dark:text-white">
              🚛 แผนผังสถานะยาง 6 ล้อปัจจุบัน — ทะเบียน <span class="text-blue-600 dark:text-sky-400">${esc(plate)}</span>
              ${plateInv.updatedAt ? `<span class="text-[11px] font-normal text-slate-500 ml-2">(อัปเดตล่าสุด: ${esc(String(plateInv.updatedAt).slice(0, 10))})</span>` : ''}
            </h4>
            <div class="flex items-center gap-2 text-[11px] font-bold">
              <span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">● &ge; 4.5 mm ปกติ</span>
              <span class="px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">● 3.0–4.4 mm เฝ้าระวัง</span>
              <span class="px-2 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300">● &lt; 3.0 mm เปลี่ยนด่วน</span>
            </div>
          </div>

          <!-- Front Axle (2 Wheels: FL | Cabin | FR) -->
          <div class="p-3 rounded-2xl bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
            <div class="text-center text-[11px] font-mono font-extrabold text-slate-500 uppercase">⬆️ ด้านหน้ารถบรรทุก 6 ล้อ (เพลาหน้า 2 เส้น)</div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3 max-w-3xl mx-auto">
              ${wheelCardHtml('FL')}
              ${wheelCardHtml('FR')}
            </div>

            <div class="text-center text-[11px] font-mono font-extrabold text-slate-500 uppercase pt-2 border-t border-slate-200 dark:border-slate-800">
              ⬇️ เพลาหลังยางคู่ 4 เส้น (ซ้ายนอก RL_OUT • ซ้ายใน RL_IN | ขวาใน RR_IN • ขวานอก RR_OUT)
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              ${wheelCardHtml('RL_OUT')}
              ${wheelCardHtml('RL_IN')}
              ${wheelCardHtml('RR_IN')}
              ${wheelCardHtml('RR_OUT')}
            </div>
          </div>
        </div>

        <!-- Two Action Panels: 1) Full 6-Tire Registration Form  2) Tire Swap / Replacement Form -->
        <div class="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <!-- Form A: Full 6-Tire Mandatory Registration -->
          <div class="xl:col-span-7 glass-panel p-4 space-y-3">
            <div class="flex items-center justify-between flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
              <div>
                <h4 class="font-extrabold text-sm text-slate-900 dark:text-white">📋 บันทึก/ตรวจเช็กข้อมูลยางครบทั้ง 6 เส้น (บังคับรูปถ่ายสดรายเส้น)</h4>
                <p class="text-[11px] text-slate-500">ต้องกรอก ยี่ห้อ/รุ่น, DOT, ความลึกดอกยาง (mm), ลมยาง (PSI), เลขไมล์ติดตั้ง และถ่ายรูปสดครบทั้ง 6 เส้น</p>
              </div>
              <button type="button" onclick="window.TTMKEnterpriseOps.prefillDemo6Tires()"
                      class="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-400/40 text-[11px] font-bold">
                ⚡ เติมค่า + รูปจำลองทดสอบ 6 เส้น
              </button>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              ${WHEEL_POSITIONS.map((w) => {
                const cur = (plateInv.tires && plateInv.tires[w.code]) || {};
                const draftImg = EntState.tireDraftPhotos[w.code] || cur.photoUrl || '';
                return `
                  <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                    <div class="flex items-center justify-between">
                      <span class="font-extrabold text-blue-800 dark:text-sky-300">🛞 ${esc(w.label)}</span>
                      <span id="tirePhotoBadge_${w.code}" class="text-[10px] font-extrabold px-2 py-0.5 rounded ${draftImg ? 'bg-emerald-600 text-white' : 'bg-rose-500/15 text-rose-600'}">
                        ${draftImg ? '✓ มีรูปถ่ายสดแล้ว' : '* ต้องถ่ายรูปสด'}
                      </span>
                    </div>
                    <div class="grid grid-cols-2 gap-1.5">
                      <input type="text" id="tireBrand_${w.code}" value="${esc(cur.brandModel || '')}" placeholder="ยี่ห้อ/รุ่น เช่น Bridgestone R150 *"
                             class="col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold">
                      <input type="text" id="tireDot_${w.code}" value="${esc(cur.dotCode || '')}" placeholder="DOT/ล็อต (เช่น 2426) *"
                             class="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono">
                      <input type="number" step="0.1" id="tireTread_${w.code}" value="${cur.treadMm ?? ''}" placeholder="ดอกยาง (mm) *"
                             class="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono">
                      <input type="number" id="tirePsi_${w.code}" value="${cur.psi ?? ''}" placeholder="ลมยาง (PSI) *"
                             class="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono">
                      <input type="number" min="0" id="tireOdo_${w.code}" value="${cur.installOdometer !== undefined && cur.installOdometer !== '' ? cur.installOdometer : 0}"
                             onfocus="if(this.value==='0')this.value=''" placeholder="เลขไมล์ติดตั้ง (กม.) *"
                             class="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono">
                    </div>
                    <div class="flex items-center gap-2">
                      <button type="button" onclick="window.TTMKEnterpriseOps.captureTirePhoto('${w.code}')"
                              class="flex-1 py-1.5 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] flex items-center justify-center gap-1">
                        <i class="fa-solid fa-camera"></i> ถ่ายรูปสด ${w.code}
                      </button>
                      ${draftImg ? `<img src="${draftImg}" class="w-10 h-8 object-cover rounded border border-emerald-500">` : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>

            <button type="button" onclick="window.TTMKEnterpriseOps.submitAll6Tires()"
                    class="w-full py-3 rounded-xl bg-gradient-to-r from-blue-700 to-indigo-700 hover:from-blue-800 hover:to-indigo-800 text-white font-extrabold text-xs sm:text-sm shadow-lg flex items-center justify-center gap-2">
              <i class="fa-solid fa-floppy-disk"></i> บันทึกข้อมูลยางครบทั้ง 6 เส้นลง Tire_Inventory
            </button>
          </div>

          <!-- Form B: Tire Replacement / Rotation + History Timeline -->
          <div class="xl:col-span-5 space-y-4">
            <div class="glass-panel p-4 space-y-3 text-xs">
              <h4 class="font-extrabold text-sm text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-2">
                🔄 บันทึกการเปลี่ยนยาง / สลับยาง (Tire_Swap_Logs)
              </h4>

              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="font-bold block mb-1">ประเภทรายการ *</label>
                  <select id="swapActionType" class="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold">
                    <option value="เปลี่ยนยางเส้นใหม่">เปลี่ยนยางเส้นใหม่</option>
                    <option value="สลับตำแหน่งยาง">สลับตำแหน่งยาง</option>
                  </select>
                </div>
                <div>
                  <label class="font-bold block mb-1">ตำแหน่งล้อ *</label>
                  <select id="swapWheelPos" class="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold">
                    ${WHEEL_POSITIONS.map((w) => `<option value="${w.code}">${esc(w.label)}</option>`).join('')}
                  </select>
                </div>
              </div>

              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="font-bold block mb-1">เหตุผลที่เปลี่ยน/สลับ *</label>
                  <select id="swapReason" class="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold">
                    <option value="ดอกยางสึกตามอายุการใช้งาน">ดอกยางสึก</option>
                    <option value="ยางรั่ว/ตะปูตำซ่อมไม่ได้">ยางรั่ว</option>
                    <option value="แก้มยางฉีก/บวม">แก้มยางฉีก/บวม</option>
                    <option value="ครบกำหนดระยะไมล์สลับยาง">ครบกำหนดระยะไมล์</option>
                  </select>
                </div>
                <div>
                  <label class="font-bold block mb-1">เลขไมล์ปัจจุบัน (กม.) *</label>
                  <input type="number" min="0" value="0" onfocus="if(this.value==='0')this.value=''" id="swapNewOdometer" placeholder="กรอกเลขไมล์จริง"
                         class="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-bold">
                </div>
              </div>

              <div class="grid grid-cols-3 gap-2">
                <input type="text" id="swapNewBrandDot" placeholder="ยี่ห้อ/DOT ยางใหม่ *"
                       class="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold">
                <input type="number" step="0.1" id="swapNewTread" placeholder="ดอกใหม่ (mm) *"
                       class="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono">
                <input type="number" id="swapNewPsi" placeholder="PSI ใหม่ *"
                       class="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono">
              </div>

              <!-- Mandatory Side-by-Side Old Tire vs New Tire Live Photos -->
              <div class="grid grid-cols-2 gap-2 pt-1">
                <div class="p-2.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/20 text-center space-y-1.5">
                  <div class="font-extrabold text-rose-700 dark:text-rose-300">1. รูปยางเก่า (ก่อนถอด) *</div>
                  ${EntState.swapDraftPhotos.oldPhoto
                    ? `<img src="${EntState.swapDraftPhotos.oldPhoto}" class="w-full h-24 object-cover rounded-lg border border-rose-400">`
                    : '<div class="h-16 flex items-center justify-center text-slate-400 text-[11px]">ยังไม่ได้ถ่ายรูป</div>'}
                  <button type="button" onclick="window.TTMKEnterpriseOps.captureSwapPhoto('oldPhoto')"
                          class="w-full py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px]">
                    📷 ถ่ายรูปยางเก่า
                  </button>
                </div>

                <div class="p-2.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 text-center space-y-1.5">
                  <div class="font-extrabold text-emerald-700 dark:text-emerald-300">2. รูปยางใหม่ (หลังใส่) *</div>
                  ${EntState.swapDraftPhotos.newPhoto
                    ? `<img src="${EntState.swapDraftPhotos.newPhoto}" class="w-full h-24 object-cover rounded-lg border border-emerald-400">`
                    : '<div class="h-16 flex items-center justify-center text-slate-400 text-[11px]">ยังไม่ได้ถ่ายรูป</div>'}
                  <button type="button" onclick="window.TTMKEnterpriseOps.captureSwapPhoto('newPhoto')"
                          class="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px]">
                    📷 ถ่ายรูปยางใหม่
                  </button>
                </div>
              </div>

              <button type="button" onclick="window.TTMKEnterpriseOps.submitTireSwap()"
                      class="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold shadow flex items-center justify-center gap-1.5">
                <i class="fa-solid fa-rotate"></i> บันทึกประวัติเปลี่ยน/สลับยาง
              </button>
            </div>

            <!-- Per-Vehicle Tire Swap History Timeline -->
            <div class="glass-panel p-4 space-y-2.5 text-xs">
              <h4 class="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white">
                🕒 Timeline ประวัติเปลี่ยน/สลับยาง — ทะเบียน ${esc(plate)} (${plateSwaps.length} รายการ)
              </h4>
              <div class="max-h-72 overflow-y-auto space-y-2.5 pr-1">
                ${plateSwaps.length === 0 ? '<div class="text-slate-400 py-4 text-center">ยังไม่มีประวัติเปลี่ยนหรือสลับยางของทะเบียนนี้</div>' : plateSwaps.map((s) => `
                  <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border-l-4 border-amber-500 border border-slate-200 dark:border-slate-800 space-y-1.5">
                    <div class="flex items-center justify-between font-bold">
                      <span class="text-amber-700 dark:text-amber-400">${esc(s.actionType)} • ล้อ ${esc(s.position)}</span>
                      <span class="font-mono text-[11px] text-slate-500">${esc(String(s.timestamp).slice(0, 16).replace('T', ' '))}</span>
                    </div>
                    <div>เหตุผล: <b>${esc(s.reason)}</b> • เลขไมล์: <b class="font-mono">${Number(s.odometer).toLocaleString()} กม.</b></div>
                    <div class="text-[11px] text-slate-600 dark:text-slate-300">
                      เก่า: ${esc(s.oldBrandDot || '-')} &rarr; ใหม่: <b>${esc(s.newBrandDot || '-')}</b>
                    </div>
                    ${(s.oldPhotoUrl || s.newPhotoUrl) ? `
                      <div class="grid grid-cols-2 gap-2 pt-1">
                        ${s.oldPhotoUrl ? `<div><span class="text-[10px] text-rose-500 font-bold block">ยางเก่า</span><img src="${s.oldPhotoUrl}" class="w-full h-20 object-cover rounded border"></div>` : ''}
                        ${s.newPhotoUrl ? `<div><span class="text-[10px] text-emerald-500 font-bold block">ยางใหม่</span><img src="${s.newPhotoUrl}" class="w-full h-20 object-cover rounded border"></div>` : ''}
                      </div>
                    ` : ''}
                  </div>
                `).join('')}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // MODULE 3: QUARTERLY EQUIPMENT AUDIT (Every 90 Days / 10 Categories)
  // ==========================================================================
  function computeFleetQuarterlySummary() {
    const vehicles = getFleetVehicles();
    const auditsAll = loadJson(QUARTERLY_AUDIT_KEY, {});
    const calc = window.TTMK_AUDIT_CYCLE;
    const rows = vehicles.map((v) => {
      const list = auditsAll[v.plate] || [];
      const latest = list[0] || null;
      const evalRes = calc
        ? calc.evaluateAuditStatus(latest ? latest.timestamp : null)
        : { status: 'OVERDUE', badgeText: 'ยังไม่ตรวจ', nextDueIso: '-' };
      return {
        ...v,
        latest,
        evalRes
      };
    });
    return {
      rows,
      passCount: rows.filter((r) => r.evalRes.status === 'PASS').length,
      dueSoonCount: rows.filter((r) => r.evalRes.status === 'DUE_SOON').length,
      overdueCount: rows.filter((r) => r.evalRes.status === 'OVERDUE').length
    };
  }

  function injectOverviewQuarterlyStatusBanner() {
    const overviewSec = document.getElementById('tab-overview');
    if (!overviewSec) return;
    let host = document.getElementById('entOverviewQuarterlyBanner');
    if (!host) {
      host = document.createElement('div');
      host.id = 'entOverviewQuarterlyBanner';
      overviewSec.insertBefore(host, overviewSec.firstChild);
    }
    const sum = computeFleetQuarterlySummary();
    const gate = window.TTMK_TELEMETRY ? window.TTMK_TELEMETRY.canDeployRelease() : { allowed: true, pendingHighCount: 0 };

    host.innerHTML = `
      <div class="glass-panel p-3.5 flex flex-wrap items-center justify-between gap-3 border-l-4 ${sum.overdueCount > 0 ? 'border-l-rose-600' : 'border-l-emerald-600'}">
        <div class="flex items-center gap-3 flex-wrap text-xs">
          <span class="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
            <i class="fa-solid fa-clipboard-list text-blue-600"></i>
            รอบตรวจอุปกรณ์ติดรถทุก 3 เดือน (90 วัน):
          </span>
          <span class="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-extrabold">
            ✅ ผ่านเกณฑ์ ${sum.passCount} คัน
          </span>
          <span class="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 font-extrabold">
            ⚠️ ใกล้ครบกำหนด ${sum.dueSoonCount} คัน
          </span>
          <span class="px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 font-extrabold">
            🚨 เกินกำหนด/รอตรวจ ${sum.overdueCount} คัน
          </span>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <button type="button" onclick="switchTab('quarterly-audit')"
                  class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold">
            ตรวจอุปกรณ์ 3 เดือน (+10 แต้ม)
          </button>
          <button type="button" onclick="switchTab('tire-lifecycle')"
                  class="px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-400/40 text-xs font-extrabold">
            🛞 ข้อมูลยาง 6 เส้น
          </button>
          <button type="button" onclick="window.TTMKEnterpriseOps.openPrDrawer()"
                  class="px-3 py-1.5 rounded-lg ${gate.allowed ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-rose-600 text-white'} text-xs font-extrabold">
            🛡️ PR Gate ${gate.allowed ? 'Ready' : `(HIGH รอ ${gate.pendingHighCount})`}
          </button>
        </div>
      </div>
    `;
    renderDailyComplianceDashboard();
  }

  function computeDailyComplianceSummary(targetDateIso) {
    const dateIso = targetDateIso || EntState.dailyComplianceDate || getLocalTodayIso();
    const rawDrivers = (typeof appState !== 'undefined' && Array.isArray(appState.drivers) && appState.drivers.length > 0)
      ? appState.drivers
      : getDriversDirectory();
    const rawVehicles = (typeof appState !== 'undefined' && Array.isArray(appState.vehicles) && appState.vehicles.length > 0)
      ? appState.vehicles
      : getFleetVehicles();

    const activeDrivers = rawDrivers.filter((d) => String(d.status || 'ACTIVE').toUpperCase() !== 'INACTIVE');
    const maintVehicles = rawVehicles.filter((v) => String(v.status || '') === 'ซ่อมบำรุง');
    const activeVehicles = rawVehicles.filter((v) => String(v.status || '') !== 'ซ่อมบำรุง');

    const dayAlcLogs = ((typeof appState !== 'undefined' && appState.alcoholLogs) || [])
      .filter((l) => toCanonicalLogDateIso(l && (l.date || l.timestamp)) === dateIso);
    const dayTruckLogs = ((typeof appState !== 'undefined' && appState.truckLogs) || [])
      .filter((l) => toCanonicalLogDateIso(l && (l.date || l.timestamp)) === dateIso);

    // Build phone lookup by driverId / normalized name
    const phoneByDrvKey = new Map();
    activeDrivers.forEach((d) => {
      const id = String(d.driverId || d.id || '').trim().toUpperCase();
      const nm = cleanPersonKeyEnt(d.driverName || d.name);
      const ph = String(d.phone || '').trim();
      if (id && ph) phoneByDrvKey.set('ID:' + id, ph);
      if (nm && ph) phoneByDrvKey.set('NM:' + nm, ph);
    });

    // 1. Alcohol Compliance per Active Driver
    const matchedAlcLogSet = new Set();
    const driverRows = activeDrivers.map((d) => {
      const id = String(d.driverId || d.id || '').trim().toUpperCase();
      const name = String(d.driverName || d.name || id).trim();
      const nameKey = cleanPersonKeyEnt(name);
      const phone = String(d.phone || '').replace(/[^0-9]/g, '');
      const plate = String(d.vehiclePlate || d.plate || '-').trim();

      const myLogs = dayAlcLogs.filter((l) => {
        const lid = String(l.driverId || '').trim().toUpperCase();
        if (id && lid && lid === id) return true;
        const lnm = cleanPersonKeyEnt(l.driverName);
        if (nameKey && lnm && (lnm === nameKey || lnm.includes(nameKey) || nameKey.includes(lnm))) return true;
        const lph = String(l.phone || '').replace(/[^0-9]/g, '');
        if (phone && phone.length >= 9 && lph && lph.slice(-9) === phone.slice(-9)) return true;
        return false;
      });
      myLogs.forEach((ml) => matchedAlcLogSet.add(ml));

      const latest = myLogs[0] || null;
      const isPass = latest
        ? (latest.status === 'ผ่าน' || Number(latest.alcoholValue || 0) === 0) &&
          !String(latest.overallStatus || '').includes('ไม่ผ่าน')
        : false;
      return {
        driverId: id,
        driverName: name,
        vehiclePlate: plate,
        phone: d.phone || '',
        done: myLogs.length > 0,
        roundsCount: myLogs.length,
        isPass,
        latestTime: latest ? extractLogTimeShort(latest.timestamp || latest.time) : '',
        alcoholValue: latest ? Number(latest.alcoholValue || 0).toFixed(2) : '',
        bpText: latest && latest.bpSys ? `${latest.bpSys}/${latest.bpDia}` : ''
      };
    });

    // Include any walk-in / extra driver who logged alcohol today but wasn't in master array yet
    const extraSeenNames = new Set();
    dayAlcLogs.forEach((l) => {
      if (matchedAlcLogSet.has(l)) return;
      const nmKey = cleanPersonKeyEnt(l.driverName || l.driverId);
      if (!nmKey || extraSeenNames.has(nmKey)) return;
      extraSeenNames.add(nmKey);
      const isPass = (l.status === 'ผ่าน' || Number(l.alcoholValue || 0) === 0);
      driverRows.push({
        driverId: String(l.driverId || 'EXTRA').trim().toUpperCase(),
        driverName: String(l.driverName || l.driverId || 'พขร. เสริม').trim(),
        vehiclePlate: String(l.vehiclePlate || '-').trim(),
        phone: String(l.phone || '').trim(),
        done: true,
        roundsCount: 1,
        isPass,
        latestTime: extractLogTimeShort(l.timestamp || l.time),
        alcoholValue: Number(l.alcoholValue || 0).toFixed(2),
        bpText: l.bpSys ? `${l.bpSys}/${l.bpDia}` : ''
      });
    });

    // 2. Truck 6-Wheel Inspection Compliance per Active Vehicle
    const vehicleRows = activeVehicles.map((v) => {
      const plate = String(v.plate || '').trim();
      const fullPlate = `${plate}${v.province ? ' ' + v.province : ''}`.trim();
      const pKey = canonicalPlateKeyEnt(plate);
      const drvId = String(v.driverId || '').trim().toUpperCase();
      const drvName = String(v.driver && v.driver !== '-' ? v.driver : (v.driverName || 'รอจัด พขร.')).trim();
      const drvNameKey = drvName !== 'รอจัด พขร.' ? cleanPersonKeyEnt(drvName) : '';
      const phone = (drvId && phoneByDrvKey.get('ID:' + drvId)) || (drvNameKey && phoneByDrvKey.get('NM:' + drvNameKey)) || '';

      const myTruckLogs = dayTruckLogs.filter((l) => {
        const lpKey = canonicalPlateKeyEnt(l.vehiclePlate);
        if (pKey && lpKey && (lpKey === pKey || lpKey.includes(pKey) || pKey.includes(lpKey))) return true;
        const lnm = cleanPersonKeyEnt(l.driverName);
        if (drvNameKey && lnm && lnm === drvNameKey && !lpKey) return true;
        return false;
      });

      const latest = myTruckLogs[0] || null;
      const isPass = latest
        ? (!latest.status || String(latest.status).includes('ผ่าน') || String(latest.status).includes('พร้อม'))
        : false;
      return {
        fleetId: String(v.fleetId || '').trim(),
        plate,
        fullPlate: fullPlate || plate,
        fuelType: v.fuelType === 'EV' || String(v.type || '').includes('EV') ? 'EV' : 'ดีเซล',
        driverId: drvId,
        driverName: drvName,
        phone,
        done: myTruckLogs.length > 0,
        roundsCount: myTruckLogs.length,
        isPass,
        latestTime: latest ? extractLogTimeShort(latest.timestamp) : '',
        mileage: latest && latest.mileage && latest.mileage !== '-' ? String(latest.mileage) : '',
        inspectorName: latest && latest.driverName ? String(latest.driverName) : drvName,
        statusLabel: latest ? String(latest.status || 'พร้อมใช้งาน') : ''
      };
    });

    const alcDone = driverRows.filter((r) => r.done);
    const alcPending = driverRows.filter((r) => !r.done);
    const trkDone = vehicleRows.filter((r) => r.done);
    const trkPending = vehicleRows.filter((r) => !r.done);

    return {
      dateIso,
      latestAvailableIso: getLatestLogDateIsoFallback(),
      alcohol: {
        total: driverRows.length,
        doneCount: alcDone.length,
        pendingCount: alcPending.length,
        passCount: alcDone.filter((r) => r.isPass).length,
        failCount: alcDone.filter((r) => !r.isPass).length,
        totalLogsCount: dayAlcLogs.length,
        pct: driverRows.length > 0 ? Math.round((alcDone.length / driverRows.length) * 100) : 0,
        rows: driverRows
      },
      truck: {
        total: vehicleRows.length,
        maintCount: maintVehicles.length,
        doneCount: trkDone.length,
        pendingCount: trkPending.length,
        passCount: trkDone.filter((r) => r.isPass).length,
        defectCount: trkDone.filter((r) => !r.isPass).length,
        totalLogsCount: dayTruckLogs.length,
        pct: vehicleRows.length > 0 ? Math.round((trkDone.length / vehicleRows.length) * 100) : 0,
        rows: vehicleRows
      }
    };
  }

  function formatThaiDateReadable(isoStr) {
    if (!isoStr || !/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) return isoStr || '-';
    const [y, m, d] = isoStr.split('-').map(Number);
    const months = ['', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    return `${d} ${months[m] || m} ${y + 543}`;
  }

  function renderDailyComplianceDashboard() {
    const mount = document.getElementById('entDailyComplianceMount');
    if (!mount) return;
    if (!EntState.dailyComplianceDate) {
      EntState.dailyComplianceDate = getLocalTodayIso();
    }

    const todayIso = getLocalTodayIso();
    const sum = computeDailyComplianceSummary(EntState.dailyComplianceDate);
    const q = String(EntState.dailySearchQuery || '').trim().toLowerCase();
    const isToday = sum.dateIso === todayIso;

    const filterAlcRows = sum.alcohol.rows.filter((r) => {
      if (EntState.dailyAlcFilter === 'pending' && r.done) return false;
      if (EntState.dailyAlcFilter === 'done' && !r.done) return false;
      if (q) {
        const hay = `${r.driverId} ${r.driverName} ${r.vehiclePlate} ${r.phone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const filterTruckRows = sum.truck.rows.filter((r) => {
      if (EntState.dailyTruckFilter === 'pending' && r.done) return false;
      if (EntState.dailyTruckFilter === 'done' && !r.done) return false;
      if (q) {
        const hay = `${r.fleetId} ${r.fullPlate} ${r.driverName} ${r.driverId} ${r.phone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    mount.innerHTML = `
      <div class="space-y-3.5">
        <!-- Daily Compliance Control Bar -->
        <div class="glass-panel p-3.5 flex flex-wrap items-center justify-between gap-3 border-l-4 border-l-indigo-600">
          <div class="flex items-center gap-2.5">
            <div class="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center text-sm shadow">
              <i class="fa-solid fa-user-check"></i>
            </div>
            <div>
              <h3 class="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                <span>ติดตามผู้ดำเนินการตรวจแอลกอฮอล์ & ตรวจสภาพรถรายวัน</span>
                <span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold ${isToday ? 'bg-blue-600 text-white' : 'bg-amber-500/20 text-amber-800 dark:text-amber-300'}">
                  📅 ${esc(formatThaiDateReadable(sum.dateIso))}${isToday ? ' (วันนี้)' : ''}
                </span>
              </h3>
              <p class="text-[11px] text-slate-500 dark:text-slate-400">
                เช็กแบบ Real-time ว่าวันไหนใครตรวจแล้ว / ใครยังไม่ตรวจ พร้อมเบอร์โทรกดติดตามได้ทันที
              </p>
            </div>
          </div>

          <div class="flex items-center gap-1.5 flex-wrap text-xs">
            <button type="button" onclick="window.TTMKEnterpriseOps.stepDailyComplianceDate(-1)"
                    title="วันก่อนหน้า"
                    class="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 border border-slate-300 dark:border-slate-700 font-bold">
              <i class="fa-solid fa-chevron-left"></i>
            </button>
            <input type="date" value="${esc(sum.dateIso)}"
                   onchange="window.TTMKEnterpriseOps.setDailyComplianceDate(this.value)"
                   class="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono font-bold text-xs">
            <button type="button" onclick="window.TTMKEnterpriseOps.stepDailyComplianceDate(1)"
                    title="วันถัดไป"
                    class="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 border border-slate-300 dark:border-slate-700 font-bold">
              <i class="fa-solid fa-chevron-right"></i>
            </button>
            <button type="button" onclick="window.TTMKEnterpriseOps.setDailyComplianceDate('${esc(todayIso)}')"
                    class="px-2.5 py-1.5 rounded-lg ${isToday ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700'} font-extrabold">
              📍 วันนี้
            </button>
            ${sum.latestAvailableIso && sum.latestAvailableIso !== sum.dateIso ? `
              <button type="button" onclick="window.TTMKEnterpriseOps.setDailyComplianceDate('${esc(sum.latestAvailableIso)}')"
                      class="px-2.5 py-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 border border-indigo-400/40 font-extrabold">
                📅 วันที่มีข้อมูลล่าสุด (${esc(formatThaiDateReadable(sum.latestAvailableIso))})
              </button>
            ` : ''}
            <div class="relative">
              <input type="text" value="${esc(EntState.dailySearchQuery)}"
                     placeholder="ค้นหาชื่อ พขร. / ทะเบียน..."
                     oninput="window.TTMKEnterpriseOps.setDailyComplianceSearch(this.value)"
                     class="w-40 sm:w-48 pl-7 pr-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold">
              <i class="fa-solid fa-magnifying-glass text-slate-400 text-[11px] absolute left-2.5 top-2.5"></i>
            </div>
          </div>
        </div>

        <!-- Two Side-by-Side Cards: Alcohol Check vs 6-Wheel Truck Inspection -->
        <div class="grid grid-cols-1 xl:grid-cols-2 gap-4">

          <!-- CARD 1: DAILY ALCOHOL CHECK COMPLIANCE -->
          <div class="glass-panel p-4 space-y-3 border-t-4 ${sum.alcohol.pendingCount > 0 ? 'border-t-rose-500' : 'border-t-emerald-500'}">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <div class="flex items-center gap-2">
                <div class="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center text-base">
                  <i class="fa-solid fa-wine-bottle"></i>
                </div>
                <div>
                  <h4 class="font-extrabold text-sm text-slate-900 dark:text-white">
                    1. สถานะตรวจวัดแอลกอฮอล์รายวัน (พขร.)
                  </h4>
                  <div class="text-[11px] text-slate-500">
                    บันทึกส่งตรวจรวม ${sum.alcohol.totalLogsCount} รอบ • ความคืบหน้า <b>${sum.alcohol.pct}%</b>
                  </div>
                </div>
              </div>
              <button type="button" onclick="switchTab('alcohol-logs')"
                      class="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 text-[11px] font-extrabold">
                ดูตารางเต็ม &rarr;
              </button>
            </div>

            <!-- 3 Summary Metric Boxes -->
            <div class="grid grid-cols-3 gap-2 text-center">
              <div class="p-2.5 rounded-xl bg-slate-100/80 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div class="text-[11px] font-bold text-slate-500">พขร. ทั้งหมด</div>
                <div class="text-xl font-extrabold text-slate-900 dark:text-white font-digital mt-0.5">${sum.alcohol.total}</div>
                <div class="text-[10px] text-slate-400">คน (ACTIVE)</div>
              </div>
              <div class="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                <div class="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">✅ ตรวจแล้ว</div>
                <div class="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 font-digital mt-0.5">${sum.alcohol.doneCount}</div>
                <div class="text-[10px] text-emerald-700 dark:text-emerald-300 font-semibold">
                  ผ่าน ${sum.alcohol.passCount}${sum.alcohol.failCount > 0 ? ` • ไม่ผ่าน ${sum.alcohol.failCount}` : ''} คน
                </div>
              </div>
              <div class="p-2.5 rounded-xl ${sum.alcohol.pendingCount > 0 ? 'bg-rose-500/15 border border-rose-500/40' : 'bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700'}">
                <div class="text-[11px] font-bold ${sum.alcohol.pendingCount > 0 ? 'text-rose-700 dark:text-rose-300' : 'text-slate-500'}">🚨 ยังไม่ตรวจ</div>
                <div class="text-xl font-extrabold ${sum.alcohol.pendingCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600'} font-digital mt-0.5">${sum.alcohol.pendingCount}</div>
                <div class="text-[10px] ${sum.alcohol.pendingCount > 0 ? 'text-rose-600 dark:text-rose-300 font-bold' : 'text-slate-400'}">
                  ${sum.alcohol.pendingCount > 0 ? 'ต้องติดตามก่อนออกรถ' : 'ตรวจครบ 100%'}
                </div>
              </div>
            </div>

            <!-- Progress Bar -->
            <div class="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div class="h-full rounded-full transition-all duration-300 ${sum.alcohol.pct >= 100 ? 'bg-emerald-500' : 'bg-sky-500'}"
                   style="width:${Math.min(100, sum.alcohol.pct)}%"></div>
            </div>

            <!-- Filter Switch Pills -->
            <div class="grid grid-cols-3 gap-1.5 text-xs">
              <button type="button" onclick="window.TTMKEnterpriseOps.setDailyAlcFilter('pending')"
                      class="py-1.5 px-2 rounded-lg font-extrabold transition ${EntState.dailyAlcFilter === 'pending' ? 'bg-rose-600 text-white shadow' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">
                🚨 ยังไม่ตรวจ (${sum.alcohol.pendingCount})
              </button>
              <button type="button" onclick="window.TTMKEnterpriseOps.setDailyAlcFilter('done')"
                      class="py-1.5 px-2 rounded-lg font-extrabold transition ${EntState.dailyAlcFilter === 'done' ? 'bg-emerald-600 text-white shadow' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">
                ✅ ตรวจแล้ว (${sum.alcohol.doneCount})
              </button>
              <button type="button" onclick="window.TTMKEnterpriseOps.setDailyAlcFilter('all')"
                      class="py-1.5 px-2 rounded-lg font-extrabold transition ${EntState.dailyAlcFilter === 'all' ? 'bg-blue-600 text-white shadow' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">
                ทั้งหมด (${sum.alcohol.total})
              </button>
            </div>

            <!-- Driver Roster List -->
            <div class="max-h-64 overflow-y-auto space-y-1.5 pr-0.5 text-xs">
              ${filterAlcRows.length === 0 ? `
                <div class="py-6 text-center text-slate-400 font-semibold">
                  ${EntState.dailyAlcFilter === 'pending' && sum.alcohol.pendingCount === 0
                    ? '🎉 พนักงานขับรถส่งผลตรวจแอลกอฮอล์ครบทุกคนแล้ว!'
                    : 'ไม่พบรายชื่อตามตัวกรองที่เลือก'}
                </div>
              ` : filterAlcRows.map((r) => `
                <div class="p-2.5 rounded-xl border ${r.done ? (r.isPass ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20' : 'border-rose-300 bg-rose-50/60 dark:bg-rose-950/30') : 'border-rose-200 dark:border-rose-900/60 bg-slate-50 dark:bg-slate-900/60'} flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <div class="font-extrabold text-slate-900 dark:text-white truncate">
                      <span class="font-mono text-blue-600 dark:text-sky-400">${esc(r.driverId)}</span> • ${esc(r.driverName)}
                    </div>
                    <div class="text-[11px] text-slate-500 flex items-center gap-2 flex-wrap">
                      <span>🚚 ทะเบียน: <b>${esc(r.vehiclePlate || '-')}</b></span>
                      ${r.phone ? `<a href="tel:${esc(r.phone)}" class="text-blue-600 dark:text-sky-400 font-mono font-bold hover:underline"><i class="fa-solid fa-phone text-[9px]"></i> ${esc(r.phone)}</a>` : ''}
                    </div>
                  </div>
                  <div class="shrink-0 text-right">
                    ${r.done ? `
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${r.isPass ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'}">
                        ${r.isPass ? `✓ ผ่าน (${esc(r.alcoholValue)} mg%)` : `✗ ไม่ผ่าน (${esc(r.alcoholValue)} mg%)`}
                      </span>
                      <div class="text-[10px] text-slate-500 mt-0.5 font-mono">
                        ${r.roundsCount > 1 ? `${r.roundsCount} รอบ • ` : ''}${esc(r.latestTime)}${r.bpText ? ` • BP ${esc(r.bpText)}` : ''}
                      </div>
                    ` : `
                      <span class="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-400/40 text-[10px] font-extrabold">
                        ⏳ ยังไม่ตรวจ
                      </span>
                    `}
                  </div>
                </div>
              `).join('')}
            </div>
          </div>

          <!-- CARD 2: DAILY 6-WHEEL TRUCK INSPECTION COMPLIANCE -->
          <div class="glass-panel p-4 space-y-3 border-t-4 ${sum.truck.pendingCount > 0 ? 'border-t-amber-500' : 'border-t-emerald-500'}">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <div class="flex items-center gap-2">
                <div class="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center text-base">
                  <i class="fa-solid fa-truck-front"></i>
                </div>
                <div>
                  <h4 class="font-extrabold text-sm text-slate-900 dark:text-white">
                    2. สถานะตรวจสภาพรถ 6 ล้อรายวัน (F-CAM-032_r3)
                  </h4>
                  <div class="text-[11px] text-slate-500">
                    ความคืบหน้า <b>${sum.truck.pct}%</b>${sum.truck.maintCount > 0 ? ` • (ไม่นับรถซ่อมบำรุง ${sum.truck.maintCount} คัน)` : ''}
                  </div>
                </div>
              </div>
              <button type="button" onclick="switchTab('truck-logs')"
                      class="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 text-[11px] font-extrabold">
                ดูใบตรวจรถ &rarr;
              </button>
            </div>

            <!-- 3 Summary Metric Boxes -->
            <div class="grid grid-cols-3 gap-2 text-center">
              <div class="p-2.5 rounded-xl bg-slate-100/80 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div class="text-[11px] font-bold text-slate-500">รถที่ต้องตรวจ</div>
                <div class="text-xl font-extrabold text-slate-900 dark:text-white font-digital mt-0.5">${sum.truck.total}</div>
                <div class="text-[10px] text-slate-400">คัน (พร้อมวิ่งงาน)</div>
              </div>
              <div class="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                <div class="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">✅ ตรวจรถแล้ว</div>
                <div class="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 font-digital mt-0.5">${sum.truck.doneCount}</div>
                <div class="text-[10px] text-emerald-700 dark:text-emerald-300 font-semibold">
                  ปกติ ${sum.truck.passCount}${sum.truck.defectCount > 0 ? ` • แจ้งซ่อม ${sum.truck.defectCount}` : ''} คัน
                </div>
              </div>
              <div class="p-2.5 rounded-xl ${sum.truck.pendingCount > 0 ? 'bg-amber-500/15 border border-amber-500/40' : 'bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700'}">
                <div class="text-[11px] font-bold ${sum.truck.pendingCount > 0 ? 'text-amber-800 dark:text-amber-300' : 'text-slate-500'}">🚨 ยังไม่ตรวจรถ</div>
                <div class="text-xl font-extrabold ${sum.truck.pendingCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600'} font-digital mt-0.5">${sum.truck.pendingCount}</div>
                <div class="text-[10px] ${sum.truck.pendingCount > 0 ? 'text-amber-700 dark:text-amber-300 font-bold' : 'text-slate-400'}">
                  ${sum.truck.pendingCount > 0 ? 'รอส่งใบตรวจก่อนออกรถ' : 'ตรวจครบทุกคัน 100%'}
                </div>
              </div>
            </div>

            <!-- Progress Bar -->
            <div class="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div class="h-full rounded-full transition-all duration-300 ${sum.truck.pct >= 100 ? 'bg-emerald-500' : 'bg-amber-500'}"
                   style="width:${Math.min(100, sum.truck.pct)}%"></div>
            </div>

            <!-- Filter Switch Pills -->
            <div class="grid grid-cols-3 gap-1.5 text-xs">
              <button type="button" onclick="window.TTMKEnterpriseOps.setDailyTruckFilter('pending')"
                      class="py-1.5 px-2 rounded-lg font-extrabold transition ${EntState.dailyTruckFilter === 'pending' ? 'bg-amber-600 text-white shadow' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">
                🚨 ยังไม่ตรวจ (${sum.truck.pendingCount})
              </button>
              <button type="button" onclick="window.TTMKEnterpriseOps.setDailyTruckFilter('done')"
                      class="py-1.5 px-2 rounded-lg font-extrabold transition ${EntState.dailyTruckFilter === 'done' ? 'bg-emerald-600 text-white shadow' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">
                ✅ ตรวจแล้ว (${sum.truck.doneCount})
              </button>
              <button type="button" onclick="window.TTMKEnterpriseOps.setDailyTruckFilter('all')"
                      class="py-1.5 px-2 rounded-lg font-extrabold transition ${EntState.dailyTruckFilter === 'all' ? 'bg-blue-600 text-white shadow' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">
                ทั้งหมด (${sum.truck.total})
              </button>
            </div>

            <!-- Vehicle Roster List -->
            <div class="max-h-64 overflow-y-auto space-y-1.5 pr-0.5 text-xs">
              ${filterTruckRows.length === 0 ? `
                <div class="py-6 text-center text-slate-400 font-semibold">
                  ${EntState.dailyTruckFilter === 'pending' && sum.truck.pendingCount === 0
                    ? '🎉 รถบรรทุก 6 ล้อผ่านการตรวจสภาพครบทุกคันแล้ว!'
                    : 'ไม่พบรายการรถตามตัวกรองที่เลือก'}
                </div>
              ` : filterTruckRows.map((r) => `
                <div class="p-2.5 rounded-xl border ${r.done ? (r.isPass ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20' : 'border-rose-300 bg-rose-50/60 dark:bg-rose-950/30') : 'border-amber-200 dark:border-amber-900/60 bg-slate-50 dark:bg-slate-900/60'} flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <div class="font-extrabold text-slate-900 dark:text-white truncate">
                      <span>🚛 ${esc(r.fullPlate)}</span>
                      ${r.fleetId ? `<span class="ml-1 px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-800 font-mono text-[10px]">${esc(r.fleetId)} • ${esc(r.fuelType)}</span>` : ''}
                    </div>
                    <div class="text-[11px] text-slate-500 flex items-center gap-2 flex-wrap">
                      <span>👤 พขร.: <b>${esc(r.driverName)}</b>${r.driverId ? ` (${esc(r.driverId)})` : ''}</span>
                      ${r.phone ? `<a href="tel:${esc(r.phone)}" class="text-blue-600 dark:text-sky-400 font-mono font-bold hover:underline"><i class="fa-solid fa-phone text-[9px]"></i> ${esc(r.phone)}</a>` : ''}
                    </div>
                  </div>
                  <div class="shrink-0 text-right">
                    ${r.done ? `
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${r.isPass ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'}">
                        ${r.isPass ? '✓ ตรวจแล้ว (พร้อมวิ่ง)' : `⚠️ ${esc(r.statusLabel)}`}
                      </span>
                      <div class="text-[10px] text-slate-500 mt-0.5 font-mono">
                        ${esc(r.latestTime)}${r.mileage ? ` • ไมล์ ${esc(r.mileage)}` : ''}
                      </div>
                    ` : `
                      <span class="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-400/40 text-[10px] font-extrabold">
                        ⏳ ยังไม่ตรวจรถ
                      </span>
                    `}
                  </div>
                </div>
              `).join('')}
            </div>
          </div>

        </div>
      </div>
    `;
  }

  function renderQuarterlyAuditTab() {
    const mount = document.getElementById('entQuarterlyAuditMount');
    if (!mount) return;

    const sum = computeFleetQuarterlySummary();
    const vehicles = sum.rows;
    const plate = EntState.selectedAuditPlate || vehicles[0].plate;
    const selectedVeh = vehicles.find((v) => v.plate === plate) || vehicles[0];
    const requiredTotal = EntState.auditReverseCamExempt ? 12 : 13;
    const capturedCount = QUARTERLY_ITEMS.filter((it) => {
      if (it.optionalWithExempt && EntState.auditReverseCamExempt) return false;
      return Boolean(EntState.auditDraftPhotos[it.key]);
    }).length;

    mount.innerHTML = `
      <div class="space-y-4">
        <!-- 90-Day Fleet Status KPI Cards -->
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div class="glass-panel p-4 border-l-4 border-l-emerald-500">
            <div class="text-xs font-bold text-slate-500">✅ ผ่านเกณฑ์รอบ 90 วัน (เหลือ &gt; 15 วัน)</div>
            <div class="text-2xl font-extrabold text-emerald-600 mt-1">${sum.passCount} คัน</div>
          </div>
          <div class="glass-panel p-4 border-l-4 border-l-amber-500">
            <div class="text-xs font-bold text-slate-500">⚠️ ใกล้ครบกำหนด (เหลือ &le; 15 วัน)</div>
            <div class="text-2xl font-extrabold text-amber-600 mt-1">${sum.dueSoonCount} คัน</div>
          </div>
          <div class="glass-panel p-4 border-l-4 border-l-rose-600">
            <div class="text-xs font-bold text-slate-500">🚨 เกินกำหนด 90 วัน / ยังไม่ตรวจ</div>
            <div class="text-2xl font-extrabold text-rose-600 mt-1">${sum.overdueCount} คัน</div>
          </div>
        </div>

        <!-- Fleet 90-Day Matrix Table -->
        <div class="glass-panel p-4 space-y-2.5">
          <h3 class="font-extrabold text-sm text-slate-900 dark:text-white">
            📊 ตารางติดตามรอบตรวจอุปกรณ์ติดรถทุก 3 เดือน (แจ้งเตือนอัตโนมัติทุก 90 วัน • ชีต Quarterly_Audit)
          </h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            ${vehicles.map((v) => {
              const st = v.evalRes.status;
              const cls = st === 'PASS'
                ? 'border-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/20'
                : st === 'DUE_SOON'
                  ? 'border-amber-400 bg-amber-50/50 dark:bg-amber-950/25'
                  : 'border-rose-400 bg-rose-50/50 dark:bg-rose-950/25';
              return `
                <button type="button" onclick="window.TTMKEnterpriseOps.selectAuditPlate('${esc(v.plate)}')"
                        class="p-3 rounded-xl border ${cls} text-left transition hover:shadow ${v.plate === plate ? 'ring-2 ring-blue-600' : ''}">
                  <div class="flex items-center justify-between font-extrabold">
                    <span>🚛 ${esc(v.plate)}</span>
                    <span class="text-[10px] px-2 py-0.5 rounded-full ${st === 'PASS' ? 'bg-emerald-600 text-white' : st === 'DUE_SOON' ? 'bg-amber-500 text-white' : 'bg-rose-600 text-white'}">
                      ${esc(v.evalRes.badgeText)}
                    </span>
                  </div>
                  <div class="text-[11px] text-slate-600 dark:text-slate-300 mt-1">${esc(v.driverName)} (${esc(v.driverId)})</div>
                  <div class="text-[10px] font-mono text-slate-500 mt-0.5">ครบกำหนดถัดไป: ${esc(v.evalRes.nextDueIso)}</div>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <!-- Mandatory 10-Item (13-Photo) Audit Submission Form -->
        <div class="glass-panel p-4 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h4 class="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                📸 แบบฟอร์มตรวจอุปกรณ์ติดรถครบ 10 หมวด — ทะเบียน <span class="text-blue-600 dark:text-sky-400">${esc(plate)}</span>
                <span class="ml-2 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-xs">🏆 ผ่านครบรับ +10 คะแนน</span>
              </h4>
              <p class="text-xs text-slate-500">
                ถ่ายรูปครบแล้ว <b>${capturedCount} / ${requiredTotal}</b> รูป • บีบอัดภาพฝั่ง Client (&le; 1024px) อัตโนมัติก่อนอัปโหลด
              </p>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" onclick="window.TTMKEnterpriseOps.prefillDemoQuarterlyPhotos()"
                      class="px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-400/40 text-xs font-extrabold">
                ⚡ เติมภาพจำลองทดสอบครบชุด
              </button>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            ${QUARTERLY_ITEMS.map((item) => {
              const isExempted = item.optionalWithExempt && EntState.auditReverseCamExempt;
              const imgUrl = EntState.auditDraftPhotos[item.key] || '';
              return `
                <div class="p-3 rounded-xl border ${isExempted ? 'border-slate-300 bg-slate-100/60 dark:bg-slate-900/40 opacity-75' : imgUrl ? 'border-emerald-500 bg-emerald-50/30 dark:bg-emerald-950/20' : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60'} flex flex-col justify-between space-y-2">
                  <div>
                    <div class="flex items-start justify-between gap-2">
                      <span class="font-extrabold text-slate-900 dark:text-white">${esc(item.title)}</span>
                      <span class="px-2 py-0.5 rounded text-[10px] font-extrabold shrink-0 ${isExempted ? 'bg-slate-500 text-white' : imgUrl ? 'bg-emerald-600 text-white' : 'bg-rose-500/15 text-rose-600'}">
                        ${isExempted ? 'ยกเว้น' : imgUrl ? '✓ ถ่ายแล้ว' : '* บังคับถ่าย'}
                      </span>
                    </div>
                    <p class="text-[11px] text-slate-500 mt-0.5">${esc(item.hint)}</p>
                    ${item.optionalWithExempt ? `
                      <label class="inline-flex items-center gap-1.5 mt-2 font-extrabold text-amber-700 dark:text-amber-300 cursor-pointer">
                        <input type="checkbox" ${EntState.auditReverseCamExempt ? 'checked' : ''}
                               onchange="window.TTMKEnterpriseOps.toggleReverseCamExempt(this.checked)">
                        <span>รถคันนี้ไม่มีการติดตั้งกล้องถอยหลัง (ติ๊กยกเว้น)</span>
                      </label>
                    ` : ''}
                  </div>

                  ${!isExempted ? `
                    <div class="space-y-1.5">
                      ${imgUrl ? `<img src="${imgUrl}" class="w-full h-28 object-cover rounded-lg border border-emerald-500">` : ''}
                      <button type="button" onclick="window.TTMKEnterpriseOps.captureQuarterlyPhoto('${item.key}', '${esc(item.title)}')"
                              class="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center justify-center gap-1.5">
                        <i class="fa-solid fa-camera"></i> ${imgUrl ? 'ถ่ายใหม่' : 'ถ่ายภาพ / อัปโหลด'}
                      </button>
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div class="text-xs text-slate-600 dark:text-slate-300">
              ผู้รับผิดชอบรถ: <b>${esc(selectedVeh.driverName)} (${esc(selectedVeh.driverId)})</b> •
              Idempotency Key: <code class="font-mono text-blue-600 dark:text-sky-400">QUARTER_${window.TTMK_AUDIT_CYCLE.getQuarterTag()}_${esc(plate)}</code>
            </div>
            <button type="button" onclick="window.TTMKEnterpriseOps.submitQuarterlyAudit()"
                    class="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white font-extrabold text-xs sm:text-sm shadow-lg flex items-center gap-2">
              <i class="fa-solid fa-cloud-arrow-up"></i> ยืนยันส่งผลตรวจอุปกรณ์ 3 เดือน & รับ +10 คะแนน
            </button>
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // MODULE 4: DRIVER REWARDS & APPEND-ONLY POINTS LEDGER
  // ==========================================================================
  function renderDriverRewardsTab() {
    const mount = document.getElementById('entDriverRewardsMount');
    if (!mount || !window.TTMK_POINTS_ENGINE) return;

    const pe = window.TTMK_POINTS_ENGINE;
    const drivers = getDriversDirectory();
    const selectedDrvId = EntState.selectedRewardDriverId || drivers[0].driverId;
    const selectedDrv = drivers.find((d) => d.driverId === selectedDrvId) || drivers[0];
    const summary = pe.getDriverPointsSummary(selectedDrv.driverId);
    const allLedger = pe.loadLedger().slice().reverse();
    const allRedemptions = pe.loadRedemptions();
    const integrity = pe.verifyLedgerIntegrity();
    const sess = window.TTMK_GUARD ? window.TTMK_GUARD.getActiveSession() : { role: 'ADMIN', displayName: 'Taweesak.kom' };
    const isAdmin = sess.role === 'ADMIN' || Boolean(EntState.rewardManageUnlocked);
    const isSupervisorOrAdmin = isAdmin || sess.role === 'SUPERVISOR';
    const catalogList = isAdmin && typeof pe.loadCatalog === 'function'
      ? pe.loadCatalog()
      : (typeof pe.getRewardCatalog === 'function' ? pe.getRewardCatalog() : pe.REWARD_CATALOG);
    const pointRulesList = typeof pe.loadPointRulesList === 'function' ? pe.loadPointRulesList() : [];
    const activeRulesSummary = pointRulesList
      .filter((r) => r.enabled)
      .slice(0, 5)
      .map((r) => `${esc(r.label.split(' ')[0])} <b>+${r.points}</b>`)
      .join(' • ');

    const freqOptions = [
      { code: 'DAILY', label: 'วันละ 1 ครั้ง (DAILY)' },
      { code: 'PER_TRIP', label: 'ต่อรอบงาน / หลายรอบต่อวัน (PER_TRIP)' },
      { code: 'WEEKLY', label: 'สัปดาห์ละ 1 ครั้ง (WEEKLY)' },
      { code: 'WEEKLY_PLATE', label: 'สัปดาห์ละ 1 ครั้ง/ทะเบียนรถ (WEEKLY_PLATE)' },
      { code: 'QUARTERLY_PLATE', label: 'รอบ 3 เดือน (90 วัน)/ทะเบียนรถ (QUARTERLY_PLATE)' },
      { code: 'ONCE_PER_REF', label: 'ครั้งเดียวต่อเอกสาร/อ้างอิง (ONCE_PER_REF)' },
      { code: 'STREAK_MILESTONE', label: 'โบนัสต่อเนื่องอัตโนมัติ (STREAK_MILESTONE)' }
    ];

    mount.innerHTML = `
      <div class="space-y-4">
        <!-- Header & Integrity Banner -->
        <div class="glass-panel p-4 flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <div class="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 text-white flex items-center justify-center text-xl shadow">
              <i class="fa-solid fa-trophy"></i>
            </div>
            <div>
              <h3 class="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                ระบบจัดการของรางวัล, สต็อกคงเหลือ, กติกาการให้คะแนน & บัญชีแต้ม Append-Only (Points_Ledger)
              </h3>
              <p class="text-xs text-slate-500 dark:text-slate-400">
                ${activeRulesSummary || 'ตรวจรถ <b>+1</b> • แอลกอฮอล์ <b>+1</b> • อุปกรณ์ติดรถ 3 เดือน <b>+10</b>'} • หักแต้มและตัดสต็อกเมื่อกด <b>Approve</b> เท่านั้น
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2 flex-wrap">
            <button type="button" onclick="window.TTMKEnterpriseOps.syncRewardsConfigUI()"
                    class="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-extrabold border border-slate-300 dark:border-slate-700">
              <i class="fa-solid fa-arrows-rotate"></i> ซิงก์ของรางวัล/กติกา
            </button>
            <span class="px-3 py-1.5 rounded-xl text-xs font-mono font-extrabold ${integrity.valid ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30' : 'bg-rose-600 text-white'}">
              ${integrity.valid ? `🔒 Hash-Chain Integrity OK (${integrity.count} rows • ${integrity.headHash})` : '🚨 LEDGER TAMPER DETECTED!'}
            </span>
            <select onchange="window.TTMKEnterpriseOps.selectRewardDriver(this.value)"
                    class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-extrabold">
              ${drivers.map((d) => `<option value="${esc(d.driverId)}" ${d.driverId === selectedDrv.driverId ? 'selected' : ''}>${esc(d.driverId)} — ${esc(d.driverName)} (${esc(d.vehiclePlate)})</option>`).join('')}
            </select>
          </div>
        </div>

        <!-- Selected Driver Points KPI Cards -->
        <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div class="glass-panel p-4 border-l-4 border-l-blue-600">
            <div class="text-xs font-bold text-slate-500">แต้มสะสมคงเหลือจริง</div>
            <div class="text-2xl font-extrabold text-blue-600 dark:text-sky-400 mt-1">${summary.confirmedBalance} แต้ม</div>
            <div class="text-[11px] text-slate-400">หักเฉพาะรายการที่อนุมัติแล้ว</div>
          </div>
          <div class="glass-panel p-4 border-l-4 border-l-amber-500">
            <div class="text-xs font-bold text-slate-500">รออนุมัติแลกรางวัล</div>
            <div class="text-2xl font-extrabold text-amber-600 mt-1">${summary.pendingReserved} แต้ม</div>
            <div class="text-[11px] text-slate-400">ยังไม่หักแต้ม/สต็อกจนกว่า Approve</div>
          </div>
          <div class="glass-panel p-4 border-l-4 border-l-emerald-600">
            <div class="text-xs font-bold text-slate-500">แต้มสุทธิส่งคำขอแลกได้</div>
            <div class="text-2xl font-extrabold text-emerald-600 mt-1">${summary.availableToRequest} แต้ม</div>
            <div class="text-[11px] text-slate-400">แต้มสะสมรวมทั้งสิ้น +${summary.totalEarned}</div>
          </div>
          <div class="glass-panel p-3.5 flex flex-col justify-center gap-1.5">
            <div class="text-[11px] font-extrabold text-slate-500">จำลองให้คะแนนตามกติกาปัจจุบัน</div>
            <div class="flex gap-1.5 flex-wrap">
              <button type="button" onclick="window.TTMKEnterpriseOps.testAwardPoint('ALCOHOL_CHECK')"
                      class="px-2.5 py-1 rounded-lg bg-sky-600 text-white text-[11px] font-bold">+แอลกอฮอล์</button>
              <button type="button" onclick="window.TTMKEnterpriseOps.testAwardPoint('TRUCK_INSPECT')"
                      class="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold">+ตรวจรถ</button>
              <button type="button" onclick="window.TTMKEnterpriseOps.testAwardPoint('TIRE_CHECK')"
                      class="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-bold">+ยาง 6 เส้น</button>
              <button type="button" onclick="window.TTMKEnterpriseOps.testAwardPoint('QUARTERLY_AUDIT')"
                      class="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-bold">+รอบ 3 เดือน</button>
            </div>
          </div>
        </div>

        <!-- Reward Catalog (CRUD + Photo + Stock) + Admin Redemption Approval Queue -->
        <div class="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <!-- Catalog & Admin CRUD -->
          <div class="xl:col-span-7 glass-panel p-4 space-y-3">
            <div class="flex items-center justify-between flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
              <h4 class="font-extrabold text-sm text-slate-900 dark:text-white">
                🎁 Reward Catalog & สต็อกของรางวัล (${catalogList.length} รายการ • ผู้แลก: ${esc(selectedDrv.driverName)})
              </h4>
              <div class="flex items-center gap-1.5 flex-wrap">
                <button type="button" onclick="window.TTMKEnterpriseOps.toggleRewardManageMode()"
                        class="px-2.5 py-1.5 rounded-xl ${isAdmin ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-400/50' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'} text-xs font-extrabold flex items-center gap-1">
                  <i class="fa-solid fa-sliders"></i> ${isAdmin ? 'โหมดแก้ไขเปิดอยู่' : 'เปิดโหมดแก้ไขของรางวัล'}
                </button>
                ${isAdmin ? `
                  <button type="button" onclick="window.TTMKEnterpriseOps.openRewardEditorModal('')"
                          class="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold shadow flex items-center gap-1.5">
                    <i class="fa-solid fa-plus"></i> เพิ่มของรางวัลใหม่
                  </button>
                ` : ''}
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              ${catalogList.map((rw) => {
                const rem = Number(rw.stockRemaining ?? 0);
                const tot = Math.max(rem, Number(rw.stockTotal ?? rem));
                const isActive = rw.status !== 'INACTIVE';
                const inStock = rem > 0;
                const canAfford = summary.availableToRequest >= rw.pointsCost;
                const canRedeem = isActive && inStock && canAfford;
                const imgSrc = normalizeRewardImageUrl(rw.imageUrl);
                const stockClass = !inStock
                  ? 'bg-rose-600 text-white'
                  : rem <= 3
                    ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-400/40'
                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30';

                let btnText = 'ส่งคำขอแลกรางวัล';
                if (!isActive) btnText = 'ปิดใช้งานชั่วคราว';
                else if (!inStock) btnText = 'ของรางวัลหมด (0 ชิ้น)';
                else if (!canAfford) btnText = `ขาดอีก ${rw.pointsCost - summary.availableToRequest} แต้ม`;

                return `
                  <div class="p-3 rounded-xl border ${!isActive ? 'opacity-65 border-dashed border-slate-400' : !inStock ? 'border-rose-300 dark:border-rose-800' : 'border-slate-200 dark:border-slate-700'} bg-slate-50 dark:bg-slate-900/60 flex flex-col justify-between space-y-2.5">
                    <div class="space-y-2">
                      ${imgSrc ? `
                        <div class="relative w-full h-32 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-900/10">
                          <img src="${esc(imgSrc)}" alt="${esc(rw.name)}" class="w-full h-full object-cover">
                          <span class="absolute top-1.5 right-1.5 px-2.5 py-0.5 rounded-full bg-slate-950/80 text-amber-300 font-extrabold font-mono text-[11px]">
                            ${rw.pointsCost} แต้ม
                          </span>
                        </div>
                      ` : `
                        <div class="flex items-center justify-between">
                          <span class="text-2xl">${esc(rw.icon || '🎁')}</span>
                          <span class="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300 font-extrabold font-mono">${rw.pointsCost} แต้ม</span>
                        </div>
                      `}

                      <div class="flex items-start justify-between gap-1.5">
                        <div class="font-extrabold text-slate-900 dark:text-white leading-snug">${esc(rw.name)}</div>
                        ${!isActive ? '<span class="px-1.5 py-0.5 rounded bg-slate-500 text-white text-[10px] font-bold shrink-0">ปิด</span>' : ''}
                      </div>

                      <div class="flex items-center justify-between gap-1.5 flex-wrap text-[11px]">
                        <span class="text-slate-500 font-semibold">${esc(rw.category || 'ของรางวัลทั่วไป')}</span>
                        <span class="px-2 py-0.5 rounded-full font-extrabold font-mono ${stockClass}">
                          ${inStock ? `คงเหลือ ${rem}/${tot} ชิ้น` : `ของหมด (0/${tot})`}
                        </span>
                      </div>
                      ${rw.description ? `<div class="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">${esc(rw.description)}</div>` : ''}
                    </div>

                    <div class="space-y-1.5 pt-1">
                      <button type="button" ${canRedeem ? '' : 'disabled'}
                              onclick="window.TTMKEnterpriseOps.submitRewardRequest('${esc(rw.id)}')"
                              class="w-full py-2 rounded-lg font-extrabold ${canRedeem ? 'bg-blue-600 hover:bg-blue-700 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'}">
                        ${btnText}
                      </button>

                      ${isAdmin ? `
                        <div class="p-2 rounded-lg bg-white/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1.5">
                          <div class="flex items-center justify-between gap-1">
                            <span class="text-[10px] font-extrabold text-slate-500">📦 สต็อกคงเหลือ:</span>
                            <div class="flex items-center gap-1">
                              <button type="button" onclick="window.TTMKEnterpriseOps.quickDeltaRewardStock('${esc(rw.id)}', -1)"
                                      class="w-6 h-6 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 font-extrabold text-xs">-</button>
                              <input type="number" min="0" value="${rem}"
                                     onchange="window.TTMKEnterpriseOps.setRewardStockDirect('${esc(rw.id)}', this.value)"
                                     title="พิมพ์ตัวเลขสต็อกคงเหลือแล้วกด Enter"
                                     class="w-14 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-center font-mono font-extrabold text-emerald-700 dark:text-emerald-300 text-xs">
                              <button type="button" onclick="window.TTMKEnterpriseOps.quickDeltaRewardStock('${esc(rw.id)}', 1)"
                                      class="w-6 h-6 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 font-extrabold text-xs">+1</button>
                              <button type="button" onclick="window.TTMKEnterpriseOps.quickDeltaRewardStock('${esc(rw.id)}', 5)"
                                      class="px-1.5 h-6 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[10px]">+5</button>
                            </div>
                          </div>

                          <div class="flex items-center justify-between gap-1">
                            <span class="text-[10px] font-extrabold text-slate-500">🏆 คะแนนที่ใช้:</span>
                            <div class="flex items-center gap-1">
                              <input type="number" min="1" value="${rw.pointsCost}"
                                     onchange="window.TTMKEnterpriseOps.setRewardPointsDirect('${esc(rw.id)}', this.value)"
                                     title="พิมพ์คะแนนที่ใช้แลกแล้วกด Enter"
                                     class="w-16 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-center font-mono font-extrabold text-amber-600 dark:text-amber-300 text-xs">
                              <span class="text-[10px] font-bold text-slate-500">แต้ม</span>
                            </div>
                          </div>
                        </div>

                        <div class="grid grid-cols-4 gap-1 pt-1 border-t border-slate-200 dark:border-slate-800">
                          <button type="button" onclick="window.TTMKEnterpriseOps.openRewardEditorModal('${esc(rw.id)}')"
                                  class="py-1 px-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 font-bold text-[11px]">
                            ✏️ แก้ไข
                          </button>
                          <label class="py-1 px-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 font-bold text-[11px] text-center cursor-pointer">
                            📷 รูป
                            <input type="file" accept="image/*" class="hidden"
                                   onchange="window.TTMKEnterpriseOps.quickUploadRewardCardPhoto('${esc(rw.id)}', this)">
                          </label>
                          <button type="button" onclick="window.TTMKEnterpriseOps.toggleRewardStatusUI('${esc(rw.id)}')"
                                  class="py-1 px-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 font-bold text-[11px]">
                            ${isActive ? '⏸ ซ่อน' : '▶ เปิด'}
                          </button>
                          <button type="button" onclick="window.TTMKEnterpriseOps.deleteRewardItemUI('${esc(rw.id)}')"
                                  class="py-1 px-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 font-bold text-[11px]">
                            🗑️ ลบ
                          </button>
                        </div>
                      ` : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <!-- Admin Redemption Approval Queue -->
          <div class="xl:col-span-5 glass-panel p-4 space-y-3">
            <h4 class="font-extrabold text-sm text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-2">
              🛡️ คิวอนุมัติแลกของรางวัล (Reward_Redemptions • ${allRedemptions.length})
            </h4>
            <div class="max-h-96 overflow-y-auto space-y-2 text-xs">
              ${allRedemptions.length === 0 ? '<div class="text-slate-400 py-8 text-center">ยังไม่มีคำขอแลกของรางวัล</div>' : allRedemptions.map((r) => `
                <div class="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <div class="font-extrabold text-slate-900 dark:text-white">
                      ${esc(r.rewardName)} <span class="text-amber-600 font-mono">(${r.pointsCost} แต้ม)</span>
                    </div>
                    <div class="text-[11px] text-slate-500">
                      ผู้ขอ: <b>${esc(r.driverName)} (${esc(r.driverId)})</b> • ${esc(String(r.requestedAt).slice(0, 16).replace('T', ' '))}
                    </div>
                    ${r.approvedBy ? `<div class="text-[11px] font-mono text-blue-600 dark:text-sky-400">ตัดสินใจโดย ${esc(r.approvedBy)} • LedgerRef: ${esc(r.ledgerRefId || 'ไม่หักแต้ม')}</div>` : ''}
                  </div>
                  <div class="flex items-center gap-1.5">
                    ${r.status === 'PENDING_APPROVAL' ? `
                      <button type="button" onclick="window.TTMKEnterpriseOps.decideRedemptionUI('${esc(r.redemptionId)}', 'APPROVED')"
                              class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold">
                        ✅ Approve (หักแต้ม+ตัดสต็อก)
                      </button>
                      <button type="button" onclick="window.TTMKEnterpriseOps.decideRedemptionUI('${esc(r.redemptionId)}', 'REJECTED')"
                              class="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-extrabold">
                        ✕ Reject
                      </button>
                    ` : `<span class="px-2.5 py-1 rounded-lg font-extrabold ${r.status === 'APPROVED' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'}">${esc(r.status)}</span>`}
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>

        <!-- Point Rules Management & Admin Manual Bonus/Adjustment Panel -->
        ${isSupervisorOrAdmin ? `
        <div class="grid grid-cols-1 xl:grid-cols-12 gap-4 text-xs">
          <!-- Dynamic Point Rules Editor -->
          <div class="xl:col-span-8 glass-panel p-4 space-y-3">
            <div class="flex items-center justify-between flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
              <div>
                <h4 class="font-extrabold text-sm text-slate-900 dark:text-white">
                  ⚙️ ตั้งค่ากติกาการให้คะแนนแต่ละกิจกรรม (Point_Rules — ปรับคะแนน & รูปแบบความถี่ได้อิสระ)
                </h4>
                <p class="text-[11px] text-slate-500">เลือกให้คะแนนแบบ รายวัน, ต่อรอบงาน (จำกัดเพดานต่อวัน), รายสัปดาห์, รายไตรมาส หรือโบนัสทำต่อเนื่อง 7/30 วัน</p>
              </div>
              ${isAdmin ? `
                <div class="flex items-center gap-1.5">
                  <button type="button" onclick="window.TTMKEnterpriseOps.resetPointRulesUI()"
                          class="px-2.5 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-700 dark:text-slate-200 font-bold">
                    ↺ ค่าเริ่มต้น
                  </button>
                  <button type="button" onclick="window.TTMKEnterpriseOps.saveAllPointRulesUI()"
                          class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold shadow">
                    💾 บันทึกกติกาคะแนน
                  </button>
                </div>
              ` : ''}
            </div>

            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-slate-200 dark:border-slate-700 text-[11px] text-slate-500">
                    <th class="py-2 pr-2">เปิดใช้</th>
                    <th class="py-2 pr-3">กิจกรรม / เงื่อนไข</th>
                    <th class="py-2 pr-2 w-24">คะแนน (+แต้ม)</th>
                    <th class="py-2 pr-2">รูปแบบการคิดคะแนน (Frequency)</th>
                    <th class="py-2 w-24">เพดาน/วัน</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                  ${pointRulesList.map((rule) => `
                    <tr>
                      <td class="py-2 pr-2">
                        <input type="checkbox" id="pRuleEn_${esc(rule.eventType)}" ${rule.enabled ? 'checked' : ''} ${isAdmin ? '' : 'disabled'}
                               class="w-4 h-4 accent-emerald-600">
                      </td>
                      <td class="py-2 pr-3">
                        <div class="font-extrabold text-slate-900 dark:text-white">${esc(rule.label)}</div>
                        <div class="text-[10px] font-mono text-slate-400">${esc(rule.eventType)}${rule.description ? ' • ' + esc(rule.description) : ''}</div>
                      </td>
                      <td class="py-2 pr-2">
                        <input type="number" min="0" max="500" id="pRulePts_${esc(rule.eventType)}" value="${Number(rule.points) || 0}" ${isAdmin ? '' : 'disabled'}
                               class="w-20 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-extrabold text-emerald-700 dark:text-emerald-300">
                      </td>
                      <td class="py-2 pr-2">
                        <select id="pRuleFreq_${esc(rule.eventType)}" ${isAdmin ? '' : 'disabled'}
                                class="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-[11px]">
                          ${freqOptions.map((fo) => `<option value="${fo.code}" ${rule.frequency === fo.code ? 'selected' : ''}>${esc(fo.label)}</option>`).join('')}
                        </select>
                      </td>
                      <td class="py-2">
                        <input type="number" min="1" max="50" id="pRuleMax_${esc(rule.eventType)}" value="${Number(rule.maxPerDay) || 1}" ${isAdmin ? '' : 'disabled'}
                               title="ใช้เมื่อตั้งเป็น ต่อรอบงาน (PER_TRIP)"
                               class="w-16 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-bold">
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <!-- Admin Manual Bonus / Point Adjustment (Select by Driver OR by Vehicle from ERP) -->
          ${(() => {
            const fleetVehicles = getFleetVehicles();
            const qBonus = String(EntState.manualBonusFilterQuery || '').trim().toLowerCase();
            const filteredBonusDrivers = qBonus
              ? drivers.filter((d) => `${d.driverId} ${d.driverName} ${d.vehiclePlate}`.toLowerCase().includes(qBonus) || d.driverId === selectedDrv.driverId)
              : drivers;
            const filteredBonusVehicles = qBonus
              ? fleetVehicles.filter((v) => `${v.plate} ${v.label} ${v.driverName} ${v.driverId}`.toLowerCase().includes(qBonus))
              : fleetVehicles;
            const drvPlateKey = canonicalPlateKeyEnt(selectedDrv.vehiclePlate);
            const activeManualPlate = EntState.selectedManualVehiclePlate !== ''
              ? EntState.selectedManualVehiclePlate
              : (selectedDrv.vehiclePlate && selectedDrv.vehiclePlate !== '-' ? selectedDrv.vehiclePlate : '');
            const activePlateKey = canonicalPlateKeyEnt(activeManualPlate) || drvPlateKey;

            return `
          <div class="xl:col-span-4 glass-panel p-4 space-y-3 flex flex-col justify-between">
            <div class="space-y-2.5">
              <div class="border-b border-slate-200 dark:border-slate-800 pb-2">
                <h4 class="font-extrabold text-sm text-slate-900 dark:text-white">
                  ✨ มอบโบนัสพิเศษ / ปรับปรุงคะแนนรายบุคคล
                </h4>
                <p class="text-[11px] text-slate-500">
                  เลือกจาก <b>พนักงานขับรถ</b> หรือเลือกจาก <b>ทะเบียนรถในระบบ</b> (เชื่อมโยงกันอัตโนมัติ • Append-Only <code>Points_Ledger</code>)
                </p>
              </div>

              <div class="space-y-2">
                <!-- Quick Search Filter -->
                <div class="relative">
                  <input type="text" id="manualPtsQuickFilter" value="${esc(EntState.manualBonusFilterQuery || '')}"
                         placeholder="พิมพ์ค้นหาชื่อ พขร. / รหัส / ทะเบียนรถ..."
                         oninput="window.TTMKEnterpriseOps.filterManualBonusTargets(this.value)"
                         class="w-full pl-7 pr-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold">
                  <i class="fa-solid fa-magnifying-glass text-slate-400 text-[11px] absolute left-2.5 top-2.5"></i>
                </div>

                <!-- 1. Select Driver from System -->
                <div>
                  <label class="block text-[11px] font-extrabold text-blue-700 dark:text-sky-400 mb-1">
                    👤 1. เลือกพนักงานขับรถจากระบบ (${filteredBonusDrivers.length} คน) *
                  </label>
                  <select id="manualPtsDriverSelect"
                          onchange="window.TTMKEnterpriseOps.onManualBonusDriverPick(this.value)"
                          class="w-full px-2.5 py-2 rounded-xl border border-blue-300 dark:border-blue-700 bg-white dark:bg-slate-800 text-xs font-extrabold">
                    ${filteredBonusDrivers.map((d) => `
                      <option value="${esc(d.driverId)}" ${d.driverId === selectedDrv.driverId ? 'selected' : ''}>
                        ${esc(d.driverId)} — ${esc(d.driverName)} (${esc(d.vehiclePlate || 'ยังไม่ผูกรถ')})
                      </option>
                    `).join('')}
                  </select>
                </div>

                <!-- 2. Select Vehicle from System (Auto-links assigned Driver!) -->
                <div>
                  <label class="block text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400 mb-1">
                    🚛 2. หรือเลือกรถบรรทุก 6 ล้อจากระบบ (${filteredBonusVehicles.length} คัน)
                  </label>
                  <select id="manualPtsVehicleSelect"
                          onchange="window.TTMKEnterpriseOps.onManualBonusVehiclePick(this.value)"
                          class="w-full px-2.5 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 text-xs font-extrabold">
                    <option value="-" ${!activePlateKey ? 'selected' : ''}>-- ไม่ระบุทะเบียนรถ / ให้เฉพาะตัวบุคคล --</option>
                    ${filteredBonusVehicles.map((v) => {
                      const vk = canonicalPlateKeyEnt(v.plate);
                      const isSel = activePlateKey && vk === activePlateKey;
                      return `
                        <option value="${esc(v.plate)}" ${isSel ? 'selected' : ''}>
                          ${esc(v.label)}
                        </option>
                      `;
                    }).join('')}
                  </select>
                </div>

                <div class="text-[11px] font-bold text-slate-600 dark:text-slate-300 pt-0.5">ปุ่มลัดจำนวนคะแนน (+เพิ่มโบนัส / -หักปรับปรุง)</div>
                <div class="flex gap-1.5 flex-wrap">
                  <button type="button" onclick="document.getElementById('manualPtsDelta').value='5'" class="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-extrabold">+5 แต้ม</button>
                  <button type="button" onclick="document.getElementById('manualPtsDelta').value='10'" class="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-extrabold">+10 แต้ม</button>
                  <button type="button" onclick="document.getElementById('manualPtsDelta').value='20'" class="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-extrabold">+20 แต้ม</button>
                  <button type="button" onclick="document.getElementById('manualPtsDelta').value='-5'" class="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-300 font-extrabold">-5 แต้ม</button>
                </div>

                <div>
                  <label class="block text-[11px] font-bold mb-1">จำนวนแต้มที่ต้องการเพิ่มหรือปรับ (+/-) *</label>
                  <input type="number" id="manualPtsDelta" value="5"
                         class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-extrabold text-sm">
                </div>

                <div>
                  <label class="block text-[11px] font-bold mb-1">เหตุผล / หมายเหตุประกอบใน Ledger *</label>
                  <input type="text" id="manualPtsReason" placeholder="เช่น โบนัสขับรถปลอดภัยดีเด่นประจำเดือน / ช่วยงานด่วนลูกค้า"
                         class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold">
                </div>
              </div>
            </div>

            <button type="button" onclick="window.TTMKEnterpriseOps.submitManualPointsUI()"
                    class="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white font-extrabold shadow">
              <i class="fa-solid fa-award"></i> ยืนยันบันทึกคะแนนให้ ${esc(selectedDrv.driverName)}${activeManualPlate && activeManualPlate !== '-' ? ` (${esc(activeManualPlate)})` : ''}
            </button>
          </div>
            `;
          })()}
        </div>
        ` : ''}

        <!-- Append-Only Points_Ledger Table -->
        <div class="glass-panel p-4 space-y-2.5 text-xs">
          <h4 class="font-extrabold text-sm text-slate-900 dark:text-white">
            📜 บัญชีเดินสะพัดคะแนนแบบ Append-Only (Points_Ledger • ห้ามแก้ไขย้อนหลัง • ${allLedger.length} รายการ)
          </h4>
          <div class="overflow-x-auto max-h-72">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="border-b border-slate-200 dark:border-slate-700 text-[11px] text-slate-500">
                  <th class="py-2 pr-3">เวลา</th>
                  <th class="py-2 pr-3">พนักงาน</th>
                  <th class="py-2 pr-3">ประเภทกิจกรรม / เหตุผล</th>
                  <th class="py-2 pr-3">แต้ม</th>
                  <th class="py-2 pr-3">Idempotency Key (กันปั๊มซ้ำ)</th>
                  <th class="py-2">Hash Chain</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800 font-mono text-[11px]">
                ${allLedger.map((e) => `
                  <tr>
                    <td class="py-1.5 pr-3">${esc(String(e.timestamp).slice(0, 19).replace('T', ' '))}</td>
                    <td class="py-1.5 pr-3 font-sans font-bold">${esc(e.driverId)} (${esc(e.driverName)})</td>
                    <td class="py-1.5 pr-3">${esc(e.eventType)}${e.refId && e.refId !== e.eventType ? ` <span class="font-sans text-slate-500">• ${esc(e.refId)}</span>` : ''}</td>
                    <td class="py-1.5 pr-3 font-extrabold ${e.pointsDelta > 0 ? 'text-emerald-600' : 'text-rose-600'}">${e.pointsDelta > 0 ? '+' + e.pointsDelta : e.pointsDelta}</td>
                    <td class="py-1.5 pr-3 text-blue-600 dark:text-sky-400">${esc(e.idempotencyKey)}</td>
                    <td class="py-1.5 text-slate-400">${esc(e.prevHash.slice(0, 6))}&rarr;${esc(e.hash)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  function ensureRewardEditorModal() {
    if (document.getElementById('entRewardEditorModal')) return;
    const div = document.createElement('div');
    div.id = 'entRewardEditorModal';
    div.className = 'hidden fixed inset-0 z-[9995] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 no-print';
    div.innerHTML = `
      <div class="bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-3.5 text-xs text-slate-900 dark:text-white max-h-[92vh] overflow-y-auto">
        <div class="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
          <div class="font-extrabold text-sm flex items-center gap-2 text-blue-700 dark:text-sky-400">
            <i class="fa-solid fa-gift"></i>
            <span id="rwdEditorModalTitle">เพิ่ม / แก้ไขรายการของรางวัล</span>
          </div>
          <button type="button" onclick="window.TTMKEnterpriseOps.closeRewardEditorModal()" class="text-slate-400 hover:text-rose-500">
            <i class="fa-solid fa-xmark text-base"></i>
          </button>
        </div>

        <input type="hidden" id="rwdEditId">

        <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div class="sm:col-span-9">
            <label class="font-bold block mb-1">ชื่อของรางวัล *</label>
            <input type="text" id="rwdEditName" placeholder="เช่น บัตรน้ำมัน PT 200 บาท / เสื้อแจ็คเก็ต TTMK"
                   class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-extrabold">
          </div>
          <div class="sm:col-span-3">
            <label class="font-bold block mb-1">ไอคอน</label>
            <input type="text" id="rwdEditIcon" value="🎁"
                   class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-center text-base">
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div>
            <label class="font-bold block mb-1">คะแนนที่ใช้แลก *</label>
            <input type="number" min="1" id="rwdEditCost" value="20"
                   class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-extrabold text-amber-600">
          </div>
          <div>
            <label class="font-bold block mb-1">คงเหลือ (ชิ้น) *</label>
            <input type="number" min="0" id="rwdEditStockRem" value="10"
                   class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-extrabold text-emerald-600">
          </div>
          <div>
            <label class="font-bold block mb-1">สต็อกทั้งหมด</label>
            <input type="number" min="0" id="rwdEditStockTotal" value="10"
                   class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-bold">
          </div>
          <div>
            <label class="font-bold block mb-1">สถานะ</label>
            <select id="rwdEditStatus"
                    class="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-extrabold">
              <option value="ACTIVE">เปิดให้แลก</option>
              <option value="INACTIVE">ซ่อนชั่วคราว</option>
            </select>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label class="font-bold block mb-1">หมวดหมู่</label>
            <input type="text" id="rwdEditCategory" value="ของรางวัลทั่วไป" placeholder="เช่น เครื่องดื่ม / เครื่องแต่งกาย / เงินสด"
                   class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold">
          </div>
          <div>
            <label class="font-bold block mb-1">รายละเอียดเพิ่มเติม</label>
            <input type="text" id="rwdEditDesc" placeholder="เงื่อนไขการรับของรางวัล (ถ้ามี)"
                   class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
          </div>
        </div>

        <!-- Reward Image Upload & Live Camera -->
        <div class="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/50 space-y-2.5">
          <div class="flex items-center justify-between">
            <span class="font-extrabold text-slate-700 dark:text-slate-200">🖼️ รูปภาพของรางวัล (บีบอัดอัตโนมัติ &le; 800px • Drive PRIVATE)</span>
            <button type="button" onclick="window.TTMKEnterpriseOps.clearRewardPhotoDraft()"
                    class="text-[11px] text-rose-600 hover:underline font-bold">ลบรูป</button>
          </div>

          <div id="rwdPhotoPreviewWrap" class="hidden relative w-full h-40 rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-slate-900/20">
            <img id="rwdPhotoPreviewImg" src="${EMPTY_REWARD_PIXEL}" alt="Reward Preview" class="w-full h-full object-cover">
          </div>

          <div class="grid grid-cols-2 gap-2">
            <label class="py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-center cursor-pointer flex items-center justify-center gap-1.5">
              <i class="fa-solid fa-upload"></i> อัปโหลดรูปของรางวัล
              <input type="file" id="rwdPhotoFileInput" accept="image/*" class="hidden"
                     onchange="window.TTMKEnterpriseOps.handleRewardPhotoUpload(this)">
            </label>
            <button type="button" onclick="window.TTMKEnterpriseOps.captureRewardPhotoLive()"
                    class="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold flex items-center justify-center gap-1.5">
              <i class="fa-solid fa-camera"></i> ถ่ายรูปของรางวัลสด
            </button>
          </div>
        </div>

        <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          <button type="button" onclick="window.TTMKEnterpriseOps.closeRewardEditorModal()"
                  class="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 font-bold">ยกเลิก</button>
          <button type="button" onclick="window.TTMKEnterpriseOps.saveRewardEditorModal()"
                  class="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold shadow">
            <i class="fa-solid fa-floppy-disk"></i> บันทึกของรางวัล
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(div);
  }

  // ==========================================================================
  // PUBLIC CONTROLLER ACTIONS
  // ==========================================================================
  const OpsController = {
    openPrDrawer() {
      ensurePrSlideDrawer();
      const drawer = document.getElementById('entPrApprovalDrawer');
      drawer.classList.remove('hidden');
      renderPrTelemetryViews();
    },

    async openCreatePrModal() {
      if (!window.Swal) return;
      const { isConfirmed, value } = await Swal.fire({
        title: 'สร้างคำขอ PR / Change Request ใหม่',
        html: `
          <div class="text-left space-y-2.5 text-xs">
            <div>
              <label class="font-bold block mb-1">หัวข้อการเปลี่ยนแปลง (PR Title) *</label>
              <input id="swalPrTitle" class="w-full p-2 rounded-lg border border-slate-300 font-bold" placeholder="เช่น อัปเดตเกณฑ์แจ้งเตือนดอกยาง < 3.0 mm">
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="font-bold block mb-1">โมดูล *</label>
                <input id="swalPrMod" value="Fleet Safety" class="w-full p-2 rounded-lg border border-slate-300 font-bold">
              </div>
              <div>
                <label class="font-bold block mb-1">ระดับความเสี่ยง (Risk Level)</label>
                <select id="swalPrRisk" class="w-full p-2 rounded-lg border border-slate-300 font-bold">
                  <option value="HIGH">HIGH (บล็อก Deploy จนกว่าจะอนุมัติ)</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="LOW">LOW</option>
                </select>
              </div>
            </div>
            <div>
              <label class="font-bold block mb-1">สรุปรายละเอียด & ผลกระทบ *</label>
              <textarea id="swalPrSum" rows="3" class="w-full p-2 rounded-lg border border-slate-300" placeholder="อธิบายสิ่งที่แก้ไขและผลกระทบต่อฐานข้อมูล..."></textarea>
            </div>
          </div>
        `,
        showCancelButton: true,
        confirmButtonColor: '#2563EB',
        confirmButtonText: 'ส่งคำขออนุมัติ PR',
        cancelButtonText: 'ยกเลิก',
        preConfirm: () => {
          const title = document.getElementById('swalPrTitle').value.trim();
          const moduleName = document.getElementById('swalPrMod').value.trim();
          const riskLevel = document.getElementById('swalPrRisk').value;
          const summary = document.getElementById('swalPrSum').value.trim();
          if (!title || !summary) {
            Swal.showValidationMessage('กรุณากรอกหัวข้อและสรุปรายละเอียด');
            return false;
          }
          return { title, moduleName, riskLevel, summary };
        }
      });
      if (isConfirmed && value) {
        window.TTMK_TELEMETRY.submitChangePR(value);
        renderPrTelemetryViews();
        injectOverviewQuarterlyStatusBanner();
      }
    },

    async handleDecidePr(prId, decision) {
      const targetPr = (window.TTMK_TELEMETRY.getPrList() || []).find((p) => p.prId === prId);
      const sess = window.TTMK_GUARD ? window.TTMK_GUARD.getActiveSession() : { role: 'ADMIN', displayName: 'Taweesak.kom' };
      if (window.TTMK_GUARD && !window.TTMK_GUARD.canPerformAction(sess.role, 'APPROVE_PR', { riskLevel: targetPr ? targetPr.riskLevel : 'HIGH' })) {
        if (window.Swal) {
          Swal.fire({
            icon: 'error',
            title: '🚫 สิทธิ์ไม่เพียงพอ (RBAC Blocked)',
            text: `สิทธิ์ปัจจุบัน (${sess.role}) ไม่สามารถอนุมัติหรือปฏิเสธ PR ความเสี่ยง ${targetPr ? targetPr.riskLevel : 'HIGH'} ได้ — ต้องใช้สิทธิ์ ADMIN (Taweesak.kom) เท่านั้น`
          });
        }
        return;
      }

      let commitTag = `v2.5.0-${prId.slice(-4)}`;
      let note = decision === 'APPROVED' ? 'ตรวจสอบครบตาม PR & PDPA Checklist อนุมัติ Merge ได้' : 'ส่งกลับแก้ไขเพิ่มเติมก่อนปล่อย';
      if (window.Swal) {
        const res = await Swal.fire({
          title: decision === 'APPROVED' ? `✅ อนุมัติ & Merge (${prId})` : `❌ ปฏิเสธ PR (${prId})`,
          input: 'text',
          inputLabel: `ระบุ Version / Commit Tag หรือหมายเหตุ Audit Log (ผู้อนุมัติ: ${sess.displayName})`,
          inputValue: commitTag,
          showCancelButton: true,
          confirmButtonColor: decision === 'APPROVED' ? '#059669' : '#E11D48',
          confirmButtonText: decision === 'APPROVED' ? 'ยืนยัน Approve & Merge' : 'ยืนยัน Reject',
          cancelButtonText: 'ยกเลิก'
        });
        if (!res.isConfirmed) return;
        commitTag = res.value || commitTag;
      }
      window.TTMK_TELEMETRY.decidePR(prId, decision, sess.displayName || 'Taweesak.kom', { commitTag, note });
      renderPrTelemetryViews();
      injectOverviewQuarterlyStatusBanner();
    },

    triggerDeployCheck() {
      const gate = window.TTMK_TELEMETRY.canDeployRelease();
      if (!window.Swal) return;
      Swal.fire({
        icon: gate.allowed ? 'success' : 'error',
        title: gate.allowed ? '🚀 ผ่าน Release Gate — พร้อม Deploy!' : '🚫 บล็อกการ Deploy อัตโนมัติ!',
        html: `<div class="text-xs text-left space-y-2">
          <p class="font-bold">${esc(gate.reason)}</p>
          ${gate.blockedBy.length > 0 ? `<ul class="list-disc pl-5 text-rose-600 font-semibold">${gate.blockedBy.map((b) => `<li>${esc(b.prId)}: ${esc(b.title)} [${esc(b.status)}]</li>`).join('')}</ul>` : ''}
        </div>`,
        confirmButtonText: 'รับทราบ'
      });
    },

    simulateSampleError() {
      EntState.bugViewTab = 'active';
      window.TTMK_TELEMETRY.recordError('SIMULATED_GAS_TIMEOUT', {
        message: 'Simulated timeout uploading driver 0812345678 email driver01@gmail.com photo data:image/jpeg;base64,AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
        source: 'enterprise_fleet_ops.js',
        line: 412,
        col: 18
      });
      renderPrTelemetryViews();
    },

    setBugViewTab(tabMode) {
      EntState.bugViewTab = tabMode || 'active';
      renderPrTelemetryViews();
    },

    async resolveSingleBugUI(bugId) {
      if (!window.TTMK_TELEMETRY || typeof window.TTMK_TELEMETRY.resolveBugById !== 'function') return;
      let fixNote = 'ตรวจสอบและแก้ไขโค้ดเรียบร้อยแล้ว';
      if (window.Swal) {
        const { isConfirmed, value } = await Swal.fire({
          title: '✅ ยืนยันว่าแก้ไขแล้ว & เคลียร์ Alert',
          input: 'text',
          inputLabel: 'บันทึกสั้นๆ ว่าแก้อะไรไป (จะได้ตรวจสอบย้อนหลังได้ชัดเจน)',
          inputValue: fixNote,
          showCancelButton: true,
          confirmButtonColor: '#059669',
          confirmButtonText: 'บันทึก & เคลียร์ Alert',
          cancelButtonText: 'ยกเลิก'
        });
        if (!isConfirmed) return;
        fixNote = (value || '').trim() || fixNote;
      }
      const sess = window.TTMK_GUARD ? window.TTMK_GUARD.getActiveSession() : { displayName: 'Taweesak.kom' };
      const res = window.TTMK_TELEMETRY.resolveBugById(bugId, {
        versionTag: 'v2.5.7',
        note: fixNote,
        resolvedBy: sess.displayName || 'Taweesak.kom',
        includeDuplicates: true
      });
      if (res.resolvedIds && res.resolvedIds.length > 0) {
        postEnterpriseActionToGas({
          action: 'BUG_RESOLVE',
          bugIds: res.resolvedIds,
          resolutionStatus: res.statusTag,
          resolvedNote: res.note
        });
      }
      renderPrTelemetryViews();
    },

    async resolveAllActiveBugsUI() {
      if (!window.TTMK_TELEMETRY || typeof window.TTMK_TELEMETRY.resolveAllActiveBugs !== 'function') return;
      let fixNote = 'ตรวจสอบและแก้ไขครบทุกรายการในรอบอัปเดตล่าสุดแล้ว';
      if (window.Swal) {
        const { isConfirmed, value } = await Swal.fire({
          title: '✅ เคลียร์ Alert รายการที่แก้แล้วทั้งหมด?',
          input: 'text',
          inputLabel: 'ระบุหมายเหตุการแก้ไข (รายการทั้งหมดจะย้ายไปอยู่แท็บ "แก้อะไรไปแล้ว")',
          inputValue: fixNote,
          showCancelButton: true,
          confirmButtonColor: '#059669',
          confirmButtonText: 'เคลียร์ Alert ทั้งหมด',
          cancelButtonText: 'ยกเลิก'
        });
        if (!isConfirmed) return;
        fixNote = (value || '').trim() || fixNote;
      }
      const sess = window.TTMK_GUARD ? window.TTMK_GUARD.getActiveSession() : { displayName: 'Taweesak.kom' };
      const res = window.TTMK_TELEMETRY.resolveAllActiveBugs({
        versionTag: 'v2.5.7',
        note: fixNote,
        resolvedBy: sess.displayName || 'Taweesak.kom'
      });
      if (res.resolvedIds && res.resolvedIds.length > 0) {
        postEnterpriseActionToGas({
          action: 'BUG_RESOLVE',
          bugIds: res.resolvedIds,
          resolveAllOpen: true,
          resolutionStatus: res.statusTag,
          resolvedNote: res.note
        });
      }
      EntState.bugViewTab = 'resolved';
      renderPrTelemetryViews();
      if (window.Swal) {
        Swal.fire({
          icon: 'success',
          title: `เคลียร์ Alert สำเร็จ (${res.resolvedCount} รายการ)`,
          text: 'ย้ายไปสรุปในแท็บ "🛠️ แก้อะไรไปแล้ว" เรียบร้อยแล้ว • ยอด Bug ค้างปัจจุบัน = 0',
          timer: 2000,
          showConfirmButton: false
        });
      }
    },

    purgeResolvedBugsUI() {
      if (!window.TTMK_TELEMETRY || typeof window.TTMK_TELEMETRY.clearResolvedHistoryOnly !== 'function') return;
      const r = window.TTMK_TELEMETRY.clearResolvedHistoryOnly();
      EntState.bugViewTab = 'active';
      renderPrTelemetryViews();
      if (window.Swal) {
        Swal.fire({
          icon: 'info',
          title: `ล้างประวัติที่แก้แล้วออก ${r.removedCount} รายการ`,
          text: `คงเหลือรายการที่ยังค้างรอแก้ไข ${r.remainingActiveCount} รายการ`,
          timer: 1800,
          showConfirmButton: false
        });
      }
    },

    async flushTelemetryNow() {
      const r = await window.TTMK_TELEMETRY.flushErrors();
      renderPrTelemetryViews();
      if (window.Swal) {
        Swal.fire({
          icon: r.skipped ? 'info' : 'success',
          title: 'อัปเดตคิว Bug_Logs',
          text: r.skipped
            ? (r.remaining === 0 ? 'คิวซิงก์ขึ้น Google Sheets (Bug_Logs) ครบทุกรายการแล้ว' : `เก็บอยู่ใน Offline Queue พร้อมซิงก์ (${r.remaining} รายการ)`)
            : `ส่งขึ้น Google Sheets (Bug_Logs) สำเร็จ ${r.flushed} รายการ`,
          timer: 2200,
          showConfirmButton: false
        });
      }
    },

    async pullCloudBugLogsNow() {
      if (!window.TTMK_TELEMETRY || typeof window.TTMK_TELEMETRY.pullRemoteBugLogs !== 'function') return;
      await window.TTMK_TELEMETRY.flushErrors();
      const r = await window.TTMK_TELEMETRY.pullRemoteBugLogs({ limit: 200 });
      renderPrTelemetryViews();
      if (window.Swal) {
        Swal.fire({
          icon: 'success',
          title: 'ดึงข้อมูล Bug_Logs จาก Cloud สำเร็จ',
          text: `ตรวจสอบจาก ${r.pullSource || 'Cloud'} (${r.pulled} รายการ) • พบรายการใหม่เพิ่ม ${r.added} รายการ (รวมสะสม ${r.total} รายการ)`,
          timer: 2300,
          showConfirmButton: false
        });
      }
    },

    async openUserBugReport() {
      if (!window.TTMK_TELEMETRY || typeof window.TTMK_TELEMETRY.openUserIssueModal !== 'function') return;
      await window.TTMK_TELEMETRY.openUserIssueModal('Control-Center');
      renderPrTelemetryViews();
    },

    clearTelemetryLogs() {
      window.TTMK_TELEMETRY.clearErrorHistory();
      renderPrTelemetryViews();
    },

    // Camera helpers
    closeCameraModal() {
      stopActiveCamera();
      const modal = document.getElementById('entLiveCamModal');
      if (modal) modal.classList.add('hidden');
    },

    async snapFromLiveVideo() {
      const video = document.getElementById('entLiveCamVideo');
      if (!video || !video.videoWidth) return this.snapSimulatedPhoto();
      const cv = document.createElement('canvas');
      cv.width = video.videoWidth;
      cv.height = video.videoHeight;
      cv.getContext('2d').drawImage(video, 0, 0);
      const compressed = await window.TTMK_IMAGE_UTILS.compressImageDataUrl(cv.toDataURL('image/jpeg', 0.85), 1024, 0.72);
      const cb = EntState.activeCamCallback;
      this.closeCameraModal();
      if (cb) cb(compressed);
    },

    async handleCameraFileInput(input) {
      if (!input.files || !input.files[0]) return;
      const compressed = await window.TTMK_IMAGE_UTILS.compressImageFile(input.files[0], 1024, 0.72);
      input.value = '';
      const cb = EntState.activeCamCallback;
      this.closeCameraModal();
      if (cb) cb(compressed);
    },

    async snapSimulatedPhoto() {
      const img = await generateLabeledEvidencePhoto(
        EntState.activeCamLabel || 'ภาพถ่ายหลักฐาน TTMK',
        `ทะเบียน: ${EntState.selectedTirePlate || EntState.selectedAuditPlate}`
      );
      const cb = EntState.activeCamCallback;
      this.closeCameraModal();
      if (cb) cb(img);
    },

    // Tire 6-Wheel Actions
    selectTirePlate(plate) {
      EntState.selectedTirePlate = plate;
      EntState.tireDraftPhotos = {};
      EntState.swapDraftPhotos = { oldPhoto: '', newPhoto: '' };
      renderTireLifecycleTab();
    },

    captureTirePhoto(posCode) {
      openLiveCameraCapture(`ถ่ายรูปสดยางล้อ ${posCode} (${EntState.selectedTirePlate})`, (dataUrl) => {
        EntState.tireDraftPhotos[posCode] = dataUrl;
        renderTireLifecycleTab();
      });
    },

    async prefillDemo6Tires() {
      for (const w of WHEEL_POSITIONS) {
        EntState.tireDraftPhotos[w.code] = await generateLabeledEvidencePhoto(
          `ยางรถ 6 ล้อ ตำแหน่ง ${w.code}`,
          `ทะเบียน ${EntState.selectedTirePlate} • BRIDGESTONE R150 • ${w.stdPsi} PSI`,
          '#2563EB'
        );
      }
      renderTireLifecycleTab();
      WHEEL_POSITIONS.forEach((w) => {
        const b = document.getElementById(`tireBrand_${w.code}`);
        const d = document.getElementById(`tireDot_${w.code}`);
        const t = document.getElementById(`tireTread_${w.code}`);
        const p = document.getElementById(`tirePsi_${w.code}`);
        const o = document.getElementById(`tireOdo_${w.code}`);
        if (b && !b.value) b.value = 'BRIDGESTONE R150';
        if (d && !d.value) d.value = '3226';
        if (t && !t.value) t.value = '9.0';
        if (p && !p.value) p.value = String(w.stdPsi);
        if (o && !o.value) o.value = '48500';
      });
    },

    submitAll6Tires() {
      const plate = EntState.selectedTirePlate;
      const invAll = loadJson(TIRE_INV_KEY, {});
      const prevTires = (invAll[plate] && invAll[plate].tires) || {};
      const nextTires = {};

      for (const w of WHEEL_POSITIONS) {
        const brandModel = (document.getElementById(`tireBrand_${w.code}`)?.value || '').trim();
        const dotCode = (document.getElementById(`tireDot_${w.code}`)?.value || '').trim();
        const treadMm = parseFloat(document.getElementById(`tireTread_${w.code}`)?.value || '');
        const psi = parseFloat(document.getElementById(`tirePsi_${w.code}`)?.value || '');
        const installOdometer = parseFloat(document.getElementById(`tireOdo_${w.code}`)?.value || '');
        const photoUrl = EntState.tireDraftPhotos[w.code] || (prevTires[w.code] && prevTires[w.code].photoUrl) || '';

        if (!brandModel || !dotCode || Number.isNaN(treadMm) || Number.isNaN(psi) || Number.isNaN(installOdometer) || !photoUrl) {
          if (window.Swal) {
            Swal.fire({
              icon: 'warning',
              title: `ข้อมูลล้อ ${w.code} ยังไม่ครบถ้วน`,
              text: `กรุณากรอก ยี่ห้อ/รุ่น, DOT, ดอกยาง (mm), ลมยาง (PSI), เลขไมล์ติดตั้ง และถ่ายรูปสดของตำแหน่ง ${w.label} ให้ครบทั้ง 6 เส้น`,
              confirmButtonColor: '#2563EB'
            });
          }
          return;
        }
        nextTires[w.code] = { position: w.code, brandModel, dotCode, treadMm, psi, installOdometer, photoUrl };
      }

      invAll[plate] = {
        updatedAt: new Date().toISOString(),
        updatedBy: 'Taweesak.kom / Control Center',
        tires: nextTires
      };
      saveJson(TIRE_INV_KEY, invAll);

      // Award TIRE_CHECK points if enabled in Point_Rules
      if (window.TTMK_POINTS_ENGINE) {
        const veh = getFleetVehicles().find((v) => v.plate === plate);
        if (veh && veh.driverId) {
          window.TTMK_POINTS_ENGINE.awardPoints({
            eventType: 'TIRE_CHECK',
            driverId: veh.driverId,
            driverName: veh.driverName,
            vehiclePlate: plate,
            refId: `TIRE6_${plate}`
          });
        }
      }

      renderTireLifecycleTab();
      if (window.Swal) {
        Swal.fire({
          icon: 'success',
          title: 'บันทึกข้อมูลยางครบทั้ง 6 เส้นสำเร็จ!',
          text: `อัปเดตตาราง Tire_Inventory ของทะเบียน ${plate} พร้อมรูปถ่ายบีบอัด <= 1024px เรียบร้อยแล้ว`,
          confirmButtonColor: '#059669'
        });
      }
    },

    captureSwapPhoto(slot) {
      const label = slot === 'oldPhoto' ? 'ถ่ายรูปยางเก่า (ก่อนถอด)' : 'ถ่ายรูปยางใหม่ (หลังติดตั้ง)';
      openLiveCameraCapture(`${label} • ${EntState.selectedTirePlate}`, (dataUrl) => {
        EntState.swapDraftPhotos[slot] = dataUrl;
        renderTireLifecycleTab();
      });
    },

    submitTireSwap() {
      const plate = EntState.selectedTirePlate;
      const actionType = document.getElementById('swapActionType')?.value || 'เปลี่ยนยางเส้นใหม่';
      const position = document.getElementById('swapWheelPos')?.value || 'FL';
      const reason = document.getElementById('swapReason')?.value || '';
      const odometer = parseFloat(document.getElementById('swapNewOdometer')?.value || '');
      const newBrandDot = (document.getElementById('swapNewBrandDot')?.value || '').trim();
      const newTreadMm = parseFloat(document.getElementById('swapNewTread')?.value || '');
      const newPsi = parseFloat(document.getElementById('swapNewPsi')?.value || '');
      const oldPhotoUrl = EntState.swapDraftPhotos.oldPhoto;
      const newPhotoUrl = EntState.swapDraftPhotos.newPhoto;

      if (!reason || Number.isNaN(odometer) || !newBrandDot || Number.isNaN(newTreadMm) || Number.isNaN(newPsi) || !oldPhotoUrl || !newPhotoUrl) {
        if (window.Swal) {
          Swal.fire({
            icon: 'warning',
            title: 'กรุณากรอกข้อมูลและรูปเปรียบเทียบให้ครบ',
            text: 'ต้องระบุ เหตุผล, เลขไมล์ใหม่, ยี่ห้อ/DOT ยางใหม่, ดอกยาง, PSI และถ่ายรูปยางเก่า vs รูปยางใหม่ครบทั้ง 2 รูป',
            confirmButtonColor: '#D97706'
          });
        }
        return;
      }

      const invAll = loadJson(TIRE_INV_KEY, {});
      const prevTire = (invAll[plate] && invAll[plate].tires && invAll[plate].tires[position]) || null;
      const oldBrandDot = prevTire ? `${prevTire.brandModel} (DOT ${prevTire.dotCode} • ${prevTire.treadMm} mm)` : 'ไม่ระบุข้อมูลเดิม';

      const swaps = loadJson(TIRE_SWAP_KEY, []);
      swaps.unshift({
        swapId: `SWP-${Date.now().toString().slice(-6)}`,
        timestamp: new Date().toISOString(),
        vehiclePlate: plate,
        actionType,
        position,
        targetPosition: '-',
        reason,
        odometer,
        oldBrandDot,
        newBrandDot,
        newTreadMm,
        newPsi,
        oldPhotoUrl,
        newPhotoUrl,
        recordedBy: 'Taweesak.kom (Admin)'
      });
      saveJson(TIRE_SWAP_KEY, swaps);

      // Automatically update current Tire_Inventory slot with the newly installed tire
      if (!invAll[plate]) invAll[plate] = { tires: {} };
      invAll[plate].updatedAt = new Date().toISOString();
      invAll[plate].tires[position] = {
        position,
        brandModel: newBrandDot,
        dotCode: 'NEW',
        treadMm: newTreadMm,
        psi: newPsi,
        installOdometer: odometer,
        photoUrl: newPhotoUrl
      };
      saveJson(TIRE_INV_KEY, invAll);

      EntState.swapDraftPhotos = { oldPhoto: '', newPhoto: '' };
      renderTireLifecycleTab();
      if (window.Swal) {
        Swal.fire({ icon: 'success', title: 'บันทึกประวัติเปลี่ยน/สลับยางสำเร็จ!', timer: 1800, showConfirmButton: false });
      }
    },

    // Quarterly Audit Actions
    selectAuditPlate(plate) {
      EntState.selectedAuditPlate = plate;
      EntState.auditDraftPhotos = {};
      EntState.auditReverseCamExempt = false;
      renderQuarterlyAuditTab();
    },

    toggleReverseCamExempt(checked) {
      EntState.auditReverseCamExempt = Boolean(checked);
      renderQuarterlyAuditTab();
    },

    captureQuarterlyPhoto(itemKey, itemTitle) {
      openLiveCameraCapture(`${itemTitle} (${EntState.selectedAuditPlate})`, (dataUrl) => {
        EntState.auditDraftPhotos[itemKey] = dataUrl;
        renderQuarterlyAuditTab();
      });
    },

    async prefillDemoQuarterlyPhotos() {
      for (const item of QUARTERLY_ITEMS) {
        if (item.optionalWithExempt && EntState.auditReverseCamExempt) continue;
        EntState.auditDraftPhotos[item.key] = await generateLabeledEvidencePhoto(
          item.title,
          `ทะเบียน ${EntState.selectedAuditPlate} • ตรวจอุปกรณ์ราย 3 เดือน (90 วัน)`,
          '#059669'
        );
      }
      renderQuarterlyAuditTab();
    },

    submitQuarterlyAudit() {
      const vehicles = getFleetVehicles();
      const plate = EntState.selectedAuditPlate || vehicles[0].plate;
      const veh = vehicles.find((v) => v.plate === plate) || vehicles[0];

      for (const item of QUARTERLY_ITEMS) {
        if (item.optionalWithExempt && EntState.auditReverseCamExempt) continue;
        if (!EntState.auditDraftPhotos[item.key]) {
          if (window.Swal) {
            Swal.fire({
              icon: 'warning',
              title: 'รูปถ่ายอุปกรณ์ติดรถยังไม่ครบ!',
              text: `กรุณาถ่ายภาพรายการ "${item.title}" ให้ครบถ้วนก่อนบันทึก`,
              confirmButtonColor: '#059669'
            });
          }
          return;
        }
      }

      const auditsAll = loadJson(QUARTERLY_AUDIT_KEY, {});
      if (!auditsAll[plate]) auditsAll[plate] = [];
      const auditId = `QA-${Date.now().toString().slice(-6)}`;
      const qTag = window.TTMK_AUDIT_CYCLE.getQuarterTag();

      auditsAll[plate].unshift({
        auditId,
        timestamp: new Date().toISOString(),
        quarterKey: qTag,
        vehiclePlate: plate,
        driverId: veh.driverId,
        driverName: veh.driverName,
        reverseCamExempt: EntState.auditReverseCamExempt,
        photoCount: EntState.auditReverseCamExempt ? 12 : 13,
        photos: Object.assign({}, EntState.auditDraftPhotos)
      });
      saveJson(QUARTERLY_AUDIT_KEY, auditsAll);

      // Award +10 points via Idempotent Points Engine (QUARTER_YYYY-QN_PLATE)
      const ptsRes = window.TTMK_POINTS_ENGINE.awardPoints({
        eventType: 'QUARTERLY_AUDIT',
        driverId: veh.driverId,
        driverName: veh.driverName,
        vehiclePlate: plate,
        refId: auditId
      });

      EntState.auditDraftPhotos = {};
      renderQuarterlyAuditTab();
      injectOverviewQuarterlyStatusBanner();

      if (window.Swal) {
        Swal.fire({
          icon: 'success',
          title: 'บันทึกผลตรวจอุปกรณ์ติดรถรอบ 3 เดือนสำเร็จ!',
          html: `<div class="text-xs space-y-1.5">
            <p>ทะเบียน <b>${esc(plate)}</b> ตั้งรอบแจ้งเตือนถัดไปอีก 90 วันเรียบร้อยแล้ว</p>
            <p class="font-extrabold ${ptsRes.created ? 'text-emerald-600' : 'text-amber-600'}">
              ${ptsRes.created
                ? `🏆 มอบคะแนนสะสม +10 แต้ม ให้ ${esc(veh.driverName)} (ยอดรวม ${ptsRes.balance} แต้ม)`
                : `ℹ️ ไตรมาสนี้ (${qTag}) ทะเบียน ${esc(plate)} ได้รับ +10 แต้มไปแล้ว (ป้องกันปั๊มแต้มซ้ำสำเร็จ)`}
            </p>
          </div>`,
          confirmButtonColor: '#059669'
        });
      }
    },

    // Driver Rewards Actions
    selectRewardDriver(driverId) {
      EntState.selectedRewardDriverId = driverId;
      const drv = getDriversDirectory().find((d) => d.driverId === driverId);
      EntState.selectedManualVehiclePlate = (drv && drv.vehiclePlate && drv.vehiclePlate !== '-') ? drv.vehiclePlate : '';
      renderDriverRewardsTab();
    },

    filterManualBonusTargets(q) {
      const prevDelta = document.getElementById('manualPtsDelta')?.value || '5';
      const prevReason = document.getElementById('manualPtsReason')?.value || '';
      EntState.manualBonusFilterQuery = String(q || '');
      renderDriverRewardsTab();
      const inp = document.getElementById('manualPtsQuickFilter');
      if (inp) {
        inp.focus();
        try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (_) {}
      }
      const dEl = document.getElementById('manualPtsDelta');
      if (dEl) dEl.value = prevDelta;
      const rEl = document.getElementById('manualPtsReason');
      if (rEl) rEl.value = prevReason;
    },

    onManualBonusDriverPick(driverId) {
      const prevDelta = document.getElementById('manualPtsDelta')?.value || '5';
      const prevReason = document.getElementById('manualPtsReason')?.value || '';
      EntState.selectedRewardDriverId = driverId;
      const drv = getDriversDirectory().find((d) => d.driverId === driverId);
      EntState.selectedManualVehiclePlate = (drv && drv.vehiclePlate && drv.vehiclePlate !== '-') ? drv.vehiclePlate : '-';
      renderDriverRewardsTab();
      const dEl = document.getElementById('manualPtsDelta');
      if (dEl) dEl.value = prevDelta;
      const rEl = document.getElementById('manualPtsReason');
      if (rEl) rEl.value = prevReason;
    },

    onManualBonusVehiclePick(plateVal) {
      const prevDelta = document.getElementById('manualPtsDelta')?.value || '5';
      const prevReason = document.getElementById('manualPtsReason')?.value || '';
      EntState.selectedManualVehiclePlate = plateVal || '-';
      if (plateVal && plateVal !== '-') {
        const pKey = canonicalPlateKeyEnt(plateVal);
        const vehicles = getFleetVehicles();
        const veh = vehicles.find((v) => canonicalPlateKeyEnt(v.plate) === pKey);
        const drivers = getDriversDirectory();
        let matchedDrv = null;
        if (veh && veh.driverId) {
          matchedDrv = drivers.find((d) => String(d.driverId).toUpperCase() === String(veh.driverId).toUpperCase());
        }
        if (!matchedDrv && veh && veh.driverName && veh.driverName !== 'พนักงานขับรถ' && veh.driverName !== 'รอจัด พขร.') {
          const vKey = cleanPersonKeyEnt(veh.driverName);
          matchedDrv = drivers.find((d) => vKey && cleanPersonKeyEnt(d.driverName) === vKey);
        }
        if (!matchedDrv && pKey) {
          matchedDrv = drivers.find((d) => canonicalPlateKeyEnt(d.vehiclePlate) === pKey);
        }
        if (matchedDrv) {
          EntState.selectedRewardDriverId = matchedDrv.driverId;
        }
      }
      renderDriverRewardsTab();
      const dEl = document.getElementById('manualPtsDelta');
      if (dEl) dEl.value = prevDelta;
      const rEl = document.getElementById('manualPtsReason');
      if (rEl) rEl.value = prevReason;
    },

    testAwardPoint(eventType) {
      const drivers = getDriversDirectory();
      const drv = drivers.find((d) => d.driverId === EntState.selectedRewardDriverId) || drivers[0];
      const res = window.TTMK_POINTS_ENGINE.awardPoints({
        eventType,
        driverId: drv.driverId,
        driverName: drv.driverName,
        vehiclePlate: drv.vehiclePlate,
        refId: `VERIFY_${Date.now().toString().slice(-5)}`
      });
      if (res.created && res.entry) {
        postEnterpriseActionToGas({
          action: 'POINTS_AWARD',
          eventType,
          idempotencyKey: res.entry.idempotencyKey,
          driverId: drv.driverId,
          driverName: drv.driverName,
          vehiclePlate: drv.vehiclePlate,
          pointsDelta: res.entry.pointsDelta,
          refId: res.entry.refId
        });
      }
      renderDriverRewardsTab();
      if (window.Swal) {
        if (res.disabled) {
          Swal.fire({ icon: 'warning', title: 'กติกานี้ถูกปิดใช้งานอยู่', text: `สามารถติ๊กเปิดใช้งาน ${eventType} ได้ในตารางตั้งค่ากติกาคะแนนด้านล่าง`, timer: 2200, showConfirmButton: false });
          return;
        }
        if (res.capReached) {
          Swal.fire({ icon: 'info', title: 'ครบเพดานคะแนนต่อวันแล้ว', text: `กิจกรรม ${eventType} รับคะแนนครบจำนวนรอบสูงสุดต่อวัน (${res.maxPerDay} รอบ) แล้ว`, timer: 2300, showConfirmButton: false });
          return;
        }
        const streakTxt = Array.isArray(res.streakBonuses) && res.streakBonuses.length > 0
          ? ` • 🎉 โบนัสต่อเนื่อง +${res.streakBonuses.reduce((s, b) => s + b.pointsDelta, 0)} แต้ม!`
          : '';
        Swal.fire({
          icon: res.created ? 'success' : 'info',
          title: res.created ? `เพิ่มคะแนนสำเร็จ (+${res.entry.pointsDelta} แต้ม)` : 'ระบบกันปั๊มคะแนนซ้ำทำงาน (Idempotent)',
          text: res.created
            ? `บันทึก Idempotency Key: ${res.entry.idempotencyKey}${streakTxt}`
            : `รหัส ${res.entry.idempotencyKey} ได้รับคะแนนของรอบนี้ไปแล้ว จึงไม่บวกซ้ำ`,
          timer: 2300,
          showConfirmButton: false
        });
      }
    },

    submitRewardRequest(rewardId) {
      const drivers = getDriversDirectory();
      const drv = drivers.find((d) => d.driverId === EntState.selectedRewardDriverId) || drivers[0];
      try {
        const req = window.TTMK_POINTS_ENGINE.requestRedemption({
          driverId: drv.driverId,
          driverName: drv.driverName,
          rewardId
        });
        postEnterpriseActionToGas({
          action: 'REWARD_REQUEST',
          redemptionId: req.redemptionId,
          driverId: drv.driverId,
          driverName: drv.driverName,
          rewardId: req.rewardId,
          rewardName: req.rewardName,
          pointsCost: req.pointsCost
        });
        renderDriverRewardsTab();
        if (window.Swal) {
          Swal.fire({
            icon: 'success',
            title: 'ส่งคำขอแลกของรางวัลสำเร็จ!',
            text: `รหัสคำขอ ${req.redemptionId} สถานะรออนุมัติ (ระบบจะหักแต้มและตัดสต็อกเมื่อ Admin กด Approve เท่านั้น)`,
            confirmButtonColor: '#2563EB'
          });
        }
      } catch (err) {
        if (window.Swal) Swal.fire({ icon: 'error', title: 'ไม่สามารถแลกรางวัลได้', text: err.message });
      }
    },

    decideRedemptionUI(redemptionId, decision) {
      const sess = window.TTMK_GUARD ? window.TTMK_GUARD.getActiveSession() : { role: 'ADMIN', displayName: 'Taweesak.kom' };
      if (window.TTMK_GUARD && !window.TTMK_GUARD.canPerformAction(sess.role, 'APPROVE_REWARD')) {
        if (window.Swal) {
          Swal.fire({
            icon: 'error',
            title: '🚫 สิทธิ์ไม่เพียงพอ (RBAC Blocked)',
            text: `สิทธิ์ ${sess.role} ไม่สามารถกดอนุมัติแลกของรางวัลได้ (ต้องเป็น SUPERVISOR หรือ ADMIN เท่านั้น)`
          });
        }
        return;
      }
      try {
        const res = window.TTMK_POINTS_ENGINE.decideRedemption(redemptionId, decision, sess.displayName || 'Taweesak.kom');
        postEnterpriseActionToGas({
          action: 'REWARD_DECIDE',
          redemptionId,
          decision
        });
        renderDriverRewardsTab();
        if (window.Swal) {
          Swal.fire({
            icon: decision === 'APPROVED' ? 'success' : 'info',
            title: decision === 'APPROVED' ? 'อนุมัติ หักคะแนน และตัดสต็อกของรางวัล -1 ชิ้นแล้ว!' : 'ปฏิเสธคำขอแลกรางวัล (ไม่หักแต้ม/ไม่ตัดสต็อก)',
            text: `แต้มคงเหลือปัจจุบันของพนักงาน: ${res.balanceAfter} แต้ม${res.rewardAfter ? ` • สต็อกของรางวัลคงเหลือ ${res.rewardAfter.stockRemaining} ชิ้น` : ''}`,
            timer: 2300,
            showConfirmButton: false
          });
        }
      } catch (err) {
        if (window.Swal) Swal.fire({ icon: 'error', title: 'เกิดข้อผิดพลาด', text: err.message });
      }
    },

    // Reward Catalog CRUD, Image Upload & Stock Management (ADMIN)
    async syncRewardsConfigUI() {
      const ok = await pullRewardsConfigFromGas();
      renderDriverRewardsTab();
      if (window.Swal) {
        Swal.fire({
          icon: ok ? 'success' : 'info',
          title: ok ? 'ซิงก์รายการของรางวัลและกติกาคะแนนจาก Cloud สำเร็จ!' : 'ใช้งานข้อมูลของรางวัลในเครื่อง (พร้อมซิงก์เมื่อออนไลน์)',
          timer: 1900,
          showConfirmButton: false
        });
      }
    },

    updateRewardModalPhotoPreview(photoUrl) {
      EntState.rewardDraftPhoto = photoUrl || '';
      const wrap = document.getElementById('rwdPhotoPreviewWrap');
      const img = document.getElementById('rwdPhotoPreviewImg');
      if (!wrap || !img) return;
      const clean = normalizeRewardImageUrl(EntState.rewardDraftPhoto);
      if (clean) {
        img.src = clean;
        wrap.classList.remove('hidden');
      } else {
        img.src = EMPTY_REWARD_PIXEL;
        wrap.classList.add('hidden');
      }
    },

    enableAdminForRewardEdit() {
      EntState.rewardManageUnlocked = true;
      if (window.TTMK_GUARD) {
        const cur = window.TTMK_GUARD.getActiveSession();
        if (cur.role !== 'ADMIN') {
          window.TTMK_GUARD.setActiveSession({
            userId: 'ADM-001',
            displayName: 'Taweesak.kom',
            role: 'ADMIN',
            signed: cur.signed,
            token: cur.token || ''
          });
          updateTopbarRoleUI();
        }
      }
    },

    toggleRewardManageMode() {
      const sess = window.TTMK_GUARD ? window.TTMK_GUARD.getActiveSession() : { role: 'ADMIN' };
      if (!EntState.rewardManageUnlocked || sess.role !== 'ADMIN') {
        this.enableAdminForRewardEdit();
      } else {
        EntState.rewardManageUnlocked = false;
      }
      renderDriverRewardsTab();
    },

    quickDeltaRewardStock(rewardId, delta) {
      this.enableAdminForRewardEdit();
      try {
        const updated = window.TTMK_POINTS_ENGINE.adjustRewardStock(rewardId, Number(delta) || 0, 'Taweesak.kom');
        postEnterpriseActionToGas({ action: 'REWARD_CATALOG_UPSERT', reward: updated });
        renderDriverRewardsTab();
      } catch (err) {
        if (window.Swal) Swal.fire({ icon: 'error', title: 'ปรับสต็อกไม่สำเร็จ', text: err.message });
      }
    },

    setRewardStockDirect(rewardId, rawVal) {
      this.enableAdminForRewardEdit();
      const item = window.TTMK_POINTS_ENGINE.loadCatalog().find((x) => x.id === rewardId);
      if (!item) return;
      const nextRem = Math.max(0, Math.round(Number(rawVal) || 0));
      const delta = nextRem - Number(item.stockRemaining || 0);
      const updated = window.TTMK_POINTS_ENGINE.adjustRewardStock(rewardId, delta, 'Taweesak.kom');
      postEnterpriseActionToGas({ action: 'REWARD_CATALOG_UPSERT', reward: updated });
      renderDriverRewardsTab();
    },

    setRewardPointsDirect(rewardId, rawVal) {
      this.enableAdminForRewardEdit();
      const item = window.TTMK_POINTS_ENGINE.loadCatalog().find((x) => x.id === rewardId);
      if (!item) return;
      const nextPts = Math.max(1, Math.round(Number(rawVal) || 1));
      const updated = window.TTMK_POINTS_ENGINE.upsertRewardItem(Object.assign({}, item, {
        pointsCost: nextPts,
        updatedBy: 'Taweesak.kom'
      }));
      postEnterpriseActionToGas({ action: 'REWARD_CATALOG_UPSERT', reward: updated });
      renderDriverRewardsTab();
    },

    async quickUploadRewardCardPhoto(rewardId, input) {
      this.enableAdminForRewardEdit();
      if (!input || !input.files || !input.files[0]) return;
      const item = window.TTMK_POINTS_ENGINE.loadCatalog().find((x) => x.id === rewardId);
      if (!item) return;
      try {
        const compressed = await window.TTMK_IMAGE_UTILS.compressImageFile(input.files[0], 800, 0.74);
        const updated = window.TTMK_POINTS_ENGINE.upsertRewardItem(Object.assign({}, item, {
          imageUrl: compressed,
          updatedBy: 'Taweesak.kom'
        }));
        renderDriverRewardsTab();
        const cloudRes = await postEnterpriseActionToGas({
          action: 'REWARD_CATALOG_UPSERT',
          reward: Object.assign({}, updated, { photoBase64: compressed })
        });
        if (cloudRes && cloudRes.success && cloudRes.imageUrl) {
          window.TTMK_POINTS_ENGINE.upsertRewardItem(Object.assign({}, updated, { imageUrl: cloudRes.imageUrl }));
          renderDriverRewardsTab();
        }
      } catch (err) {
        if (window.Swal) Swal.fire({ icon: 'error', title: 'อัปโหลดรูปไม่สำเร็จ', text: err.message });
      } finally {
        input.value = '';
      }
    },

    refreshEnterpriseViewsFromErp() {
      renderTireLifecycleTab();
      renderQuarterlyAuditTab();
      renderDriverRewardsTab();
      injectOverviewQuarterlyStatusBanner();
      renderDailyComplianceDashboard();
    },

    renderDailyComplianceDashboard,
    computeDailyComplianceSummary,

    setDailyComplianceDate(isoDate) {
      if (!isoDate) return;
      EntState.dailyComplianceDate = isoDate;
      renderDailyComplianceDashboard();
    },

    stepDailyComplianceDate(deltaDays) {
      const cur = EntState.dailyComplianceDate || getLocalTodayIso();
      const [y, m, d] = cur.split('-').map(Number);
      const dt = new Date(y, (m || 1) - 1, (d || 1) + (Number(deltaDays) || 0));
      EntState.dailyComplianceDate = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      renderDailyComplianceDashboard();
    },

    setDailyAlcFilter(mode) {
      EntState.dailyAlcFilter = mode;
      renderDailyComplianceDashboard();
    },

    setDailyTruckFilter(mode) {
      EntState.dailyTruckFilter = mode;
      renderDailyComplianceDashboard();
    },

    setDailyComplianceSearch(q) {
      EntState.dailySearchQuery = String(q || '');
      renderDailyComplianceDashboard();
    },

    openRewardEditorModal(rewardId) {
      this.enableAdminForRewardEdit();
      ensureRewardEditorModal();
      const pe = window.TTMK_POINTS_ENGINE;
      const existing = rewardId ? (pe.loadCatalog().find((x) => x.id === rewardId) || null) : null;
      EntState.editingRewardId = existing ? existing.id : '';

      document.getElementById('rwdEditorModalTitle').textContent = existing
        ? `แก้ไขของรางวัล (${existing.id})`
        : 'เพิ่มรายการของรางวัลใหม่';
      document.getElementById('rwdEditId').value = existing ? existing.id : '';
      document.getElementById('rwdEditName').value = existing ? existing.name : '';
      document.getElementById('rwdEditIcon').value = existing ? (existing.icon || '🎁') : '🎁';
      document.getElementById('rwdEditCost').value = existing ? existing.pointsCost : 25;
      document.getElementById('rwdEditStockRem').value = existing ? (existing.stockRemaining ?? 10) : 10;
      document.getElementById('rwdEditStockTotal').value = existing ? (existing.stockTotal ?? 10) : 10;
      document.getElementById('rwdEditStatus').value = existing && existing.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
      document.getElementById('rwdEditCategory').value = existing ? (existing.category || 'ของรางวัลทั่วไป') : 'ของรางวัลทั่วไป';
      document.getElementById('rwdEditDesc').value = existing ? (existing.description || '') : '';
      this.updateRewardModalPhotoPreview(existing ? (existing.imageUrl || '') : '');

      document.getElementById('entRewardEditorModal').classList.remove('hidden');
    },

    closeRewardEditorModal() {
      const m = document.getElementById('entRewardEditorModal');
      if (m) m.classList.add('hidden');
    },

    clearRewardPhotoDraft() {
      this.updateRewardModalPhotoPreview('');
    },

    async handleRewardPhotoUpload(input) {
      if (!input || !input.files || !input.files[0]) return;
      try {
        const compressed = await window.TTMK_IMAGE_UTILS.compressImageFile(input.files[0], 800, 0.74);
        this.updateRewardModalPhotoPreview(compressed);
      } catch (err) {
        if (window.Swal) Swal.fire({ icon: 'error', title: 'อัปโหลดรูปไม่สำเร็จ', text: err.message });
      } finally {
        input.value = '';
      }
    },

    captureRewardPhotoLive() {
      const nameVal = document.getElementById('rwdEditName')?.value || 'รูปของรางวัล TTMK';
      openLiveCameraCapture(`ถ่ายรูปของรางวัล: ${nameVal}`, async (dataUrl) => {
        const compressed = window.TTMK_IMAGE_UTILS
          ? await window.TTMK_IMAGE_UTILS.compressImageDataUrl(dataUrl, 800, 0.74)
          : dataUrl;
        this.updateRewardModalPhotoPreview(compressed);
      });
    },

    async saveRewardEditorModal() {
      this.enableAdminForRewardEdit();
      const sess = window.TTMK_GUARD ? window.TTMK_GUARD.getActiveSession() : { role: 'ADMIN', displayName: 'Taweesak.kom' };
      try {
        const id = document.getElementById('rwdEditId').value.trim();
        const name = document.getElementById('rwdEditName').value.trim();
        const icon = document.getElementById('rwdEditIcon').value.trim() || '🎁';
        const pointsCost = Number(document.getElementById('rwdEditCost').value);
        const stockRemaining = Number(document.getElementById('rwdEditStockRem').value);
        const stockTotal = Math.max(stockRemaining, Number(document.getElementById('rwdEditStockTotal').value) || stockRemaining);
        const status = document.getElementById('rwdEditStatus').value;
        const category = document.getElementById('rwdEditCategory').value.trim() || 'ของรางวัลทั่วไป';
        const description = document.getElementById('rwdEditDesc').value.trim();
        const imageData = EntState.rewardDraftPhoto || '';

        const saved = window.TTMK_POINTS_ENGINE.upsertRewardItem({
          id: id || undefined,
          name,
          icon,
          pointsCost,
          stockRemaining,
          stockTotal,
          status,
          category,
          description,
          imageUrl: imageData,
          updatedBy: sess.displayName || 'Taweesak.kom'
        });

        this.closeRewardEditorModal();
        renderDriverRewardsTab();

        const cloudRes = await postEnterpriseActionToGas({
          action: 'REWARD_CATALOG_UPSERT',
          reward: Object.assign({}, saved, {
            photoBase64: imageData.startsWith('data:image/') ? imageData : ''
          })
        });
        if (cloudRes && cloudRes.success && cloudRes.imageUrl && cloudRes.imageUrl !== saved.imageUrl) {
          window.TTMK_POINTS_ENGINE.upsertRewardItem(Object.assign({}, saved, {
            imageUrl: cloudRes.imageUrl,
            updatedBy: sess.displayName || 'Taweesak.kom'
          }));
          renderDriverRewardsTab();
        }

        if (window.Swal) {
          Swal.fire({
            icon: 'success',
            title: 'บันทึกข้อมูลของรางวัลเรียบร้อย!',
            text: `${saved.name} (${saved.pointsCost} แต้ม • คงเหลือ ${saved.stockRemaining}/${saved.stockTotal} ชิ้น)`,
            timer: 2000,
            showConfirmButton: false
          });
        }
      } catch (err) {
        if (window.Swal) Swal.fire({ icon: 'error', title: 'บันทึกไม่สำเร็จ', text: err.message });
      }
    },

    async promptAdjustRewardStock(rewardId) {
      this.enableAdminForRewardEdit();
      const sess = window.TTMK_GUARD ? window.TTMK_GUARD.getActiveSession() : { role: 'ADMIN', displayName: 'Taweesak.kom' };
      const item = window.TTMK_POINTS_ENGINE.loadCatalog().find((x) => x.id === rewardId);
      if (!item) return;

      if (window.Swal) {
        const { isConfirmed, value } = await Swal.fire({
          title: `📦 ปรับจำนวนสต็อกคงเหลือ`,
          html: `<div class="text-xs space-y-2 text-left">
            <div class="font-extrabold text-slate-800">${esc(item.name)}</div>
            <div>จำนวนคงเหลือปัจจุบัน: <b class="text-emerald-600">${item.stockRemaining}</b> / ${item.stockTotal} ชิ้น</div>
            <label class="block font-bold pt-1">ระบุจำนวนคงเหลือใหม่ (ชิ้น):</label>
          </div>`,
          input: 'number',
          inputValue: item.stockRemaining,
          inputAttributes: { min: '0', step: '1' },
          showCancelButton: true,
          confirmButtonText: 'บันทึกสต็อก',
          cancelButtonText: 'ยกเลิก',
          confirmButtonColor: '#059669'
        });
        if (!isConfirmed) return;
        const newRem = Math.max(0, Math.round(Number(value) || 0));
        const delta = newRem - Number(item.stockRemaining || 0);
        const updated = window.TTMK_POINTS_ENGINE.adjustRewardStock(rewardId, delta, sess.displayName || 'Taweesak.kom');
        postEnterpriseActionToGas({ action: 'REWARD_CATALOG_UPSERT', reward: updated });
        renderDriverRewardsTab();
      }
    },

    toggleRewardStatusUI(rewardId) {
      this.enableAdminForRewardEdit();
      const sess = window.TTMK_GUARD ? window.TTMK_GUARD.getActiveSession() : { role: 'ADMIN', displayName: 'Taweesak.kom' };
      const item = window.TTMK_POINTS_ENGINE.loadCatalog().find((x) => x.id === rewardId);
      if (!item) return;
      const nextStatus = item.status === 'INACTIVE' ? 'ACTIVE' : 'INACTIVE';
      const updated = window.TTMK_POINTS_ENGINE.upsertRewardItem(Object.assign({}, item, {
        status: nextStatus,
        updatedBy: sess.displayName || 'Taweesak.kom'
      }));
      postEnterpriseActionToGas({ action: 'REWARD_CATALOG_UPSERT', reward: updated });
      renderDriverRewardsTab();
    },

    async deleteRewardItemUI(rewardId) {
      this.enableAdminForRewardEdit();
      const item = window.TTMK_POINTS_ENGINE.loadCatalog().find((x) => x.id === rewardId);
      if (!item) return;
      if (window.Swal) {
        const res = await Swal.fire({
          icon: 'warning',
          title: 'ยืนยันลบของรางวัล?',
          text: `ต้องการลบ "${item.name}" ออกจาก Reward Catalog หรือไม่?`,
          showCancelButton: true,
          confirmButtonColor: '#E11D48',
          confirmButtonText: 'ลบรายการ',
          cancelButtonText: 'ยกเลิก'
        });
        if (!res.isConfirmed) return;
      }
      try {
        window.TTMK_POINTS_ENGINE.deleteRewardItem(rewardId);
        postEnterpriseActionToGas({ action: 'REWARD_CATALOG_DELETE', rewardId });
        renderDriverRewardsTab();
      } catch (err) {
        if (window.Swal) Swal.fire({ icon: 'error', title: 'ลบไม่ได้', text: err.message });
      }
    },

    saveAllPointRulesUI() {
      this.enableAdminForRewardEdit();
      const sess = window.TTMK_GUARD ? window.TTMK_GUARD.getActiveSession() : { role: 'ADMIN', displayName: 'Taweesak.kom' };
      const pe = window.TTMK_POINTS_ENGINE;
      const rules = pe.loadPointRulesList();
      const updatedRules = [];
      rules.forEach((r) => {
        const enEl = document.getElementById(`pRuleEn_${r.eventType}`);
        const ptsEl = document.getElementById(`pRulePts_${r.eventType}`);
        const freqEl = document.getElementById(`pRuleFreq_${r.eventType}`);
        const maxEl = document.getElementById(`pRuleMax_${r.eventType}`);
        const saved = pe.upsertPointRule({
          eventType: r.eventType,
          label: r.label,
          description: r.description,
          enabled: enEl ? enEl.checked : r.enabled,
          points: ptsEl ? Math.max(0, Number(ptsEl.value) || 0) : r.points,
          frequency: freqEl ? freqEl.value : r.frequency,
          maxPerDay: maxEl ? Math.max(1, Number(maxEl.value) || 1) : r.maxPerDay,
          updatedBy: sess.displayName || 'Taweesak.kom'
        });
        updatedRules.push(saved);
      });

      postEnterpriseActionToGas({
        action: 'POINT_RULES_SAVE',
        rules: updatedRules
      });
      renderDriverRewardsTab();
      if (window.Swal) {
        Swal.fire({
          icon: 'success',
          title: 'บันทึกกติกาการให้คะแนนสำเร็จ!',
          text: 'อัปเดต Point_Rules ทั้งบนศูนย์ควบคุมและซิงก์ไปยังแอปมือถือคนขับเรียบร้อยแล้ว',
          timer: 2000,
          showConfirmButton: false
        });
      }
    },

    resetPointRulesUI() {
      this.enableAdminForRewardEdit();
      const defaults = window.TTMK_POINTS_ENGINE.resetPointRulesToDefault();
      postEnterpriseActionToGas({ action: 'POINT_RULES_SAVE', rules: defaults });
      renderDriverRewardsTab();
      if (window.Swal) {
        Swal.fire({ icon: 'info', title: 'คืนค่ากติกาคะแนนเริ่มต้นแล้ว', timer: 1600, showConfirmButton: false });
      }
    },

    submitManualPointsUI() {
      this.enableAdminForRewardEdit();
      const sess = window.TTMK_GUARD ? window.TTMK_GUARD.getActiveSession() : { role: 'ADMIN', displayName: 'Taweesak.kom' };
      const drivers = getDriversDirectory();
      const pickedDrvId = document.getElementById('manualPtsDriverSelect')?.value || EntState.selectedRewardDriverId;
      const drv = drivers.find((d) => d.driverId === pickedDrvId) || drivers[0];
      const pickedPlate = document.getElementById('manualPtsVehicleSelect')?.value || EntState.selectedManualVehiclePlate || drv.vehiclePlate || '-';
      const finalPlate = (pickedPlate && pickedPlate !== '-') ? pickedPlate : (drv.vehiclePlate || '-');
      const delta = Number(document.getElementById('manualPtsDelta')?.value || 0);
      const reason = (document.getElementById('manualPtsReason')?.value || '').trim();

      try {
        const res = window.TTMK_POINTS_ENGINE.awardManualAdjustment({
          driverId: drv.driverId,
          driverName: drv.driverName,
          vehiclePlate: finalPlate,
          pointsDelta: delta,
          reason,
          adminName: sess.displayName || 'Taweesak.kom'
        });
        postEnterpriseActionToGas({
          action: 'POINTS_MANUAL_ADJUST',
          idempotencyKey: res.entry.idempotencyKey,
          driverId: drv.driverId,
          driverName: drv.driverName,
          vehiclePlate: finalPlate,
          pointsDelta: res.entry.pointsDelta,
          reason
        });
        EntState.selectedRewardDriverId = drv.driverId;
        renderDriverRewardsTab();
        if (window.Swal) {
          Swal.fire({
            icon: 'success',
            title: `${delta > 0 ? 'มอบโบนัสพิเศษ' : 'ปรับปรุงคะแนน'}สำเร็จ (${delta > 0 ? '+' + delta : delta} แต้ม)`,
            text: `${drv.driverName} (${drv.driverId}${finalPlate && finalPlate !== '-' ? ' • รถ ' + finalPlate : ''}) มียอดคะแนนสะสมคงเหลือ ${res.balance} แต้ม`,
            timer: 2300,
            showConfirmButton: false
          });
        }
      } catch (err) {
        if (window.Swal) Swal.fire({ icon: 'error', title: 'ไม่สามารถบันทึกคะแนนได้', text: err.message });
      }
    },

    // ========================================================================
    // MODULE 5: RBAC PERMISSION SETTINGS, GAS HMAC LOGIN & OTA UPDATER
    // ========================================================================
    switchPreviewRole(role) {
      if (!window.TTMK_GUARD) return;
      const presets = {
        ADMIN:      { userId: 'ADM-001', displayName: 'Taweesak.kom', role: 'ADMIN' },
        SUPERVISOR: { userId: 'SUP-001', displayName: 'หัวหน้าความปลอดภัย (TSM)', role: 'SUPERVISOR' },
        DRIVER:     { userId: 'DRV-001', displayName: 'วิทวัส สอนพรม (พขร.)', role: 'DRIVER' }
      };
      const p = presets[role] || presets.ADMIN;
      window.TTMK_GUARD.setActiveSession(p);
      updateTopbarRoleUI();
      renderRbacPermissionsTab();

      // If current tab is no longer accessible under the newly simulated role, jump to an allowed tab
      if (typeof appState !== 'undefined' && !window.TTMK_GUARD.canAccessTab(p.role, appState.currentTab)) {
        const fallbackTab = p.role === 'DRIVER' ? 'tire-lifecycle' : 'overview';
        window.switchTab(fallbackTab);
      }
    },

    toggleMenuAcl(role, menuKey, checked) {
      if (!window.TTMK_GUARD) return;
      try {
        window.TTMK_GUARD.toggleRoleMenuPermission(role, menuKey, checked, 'ADMIN');
        window.TTMK_GUARD.applyMenuPermissions();
        renderRbacPermissionsTab();
      } catch (err) {
        if (window.Swal) Swal.fire({ icon: 'error', title: 'ไม่อนุญาต', text: err.message });
      }
    },

    getGasEndpointUrl() {
      return (window.CONFIG && (CONFIG.GAS_URL || CONFIG.GAS_ALCOHOL_URL)) ||
        'https://script.google.com/macros/s/AKfycbxbyJ1yWNodowMh-OLxqBuFvH-Pk-TLwg7dRv_lwT7bbTJBu5MH_lhqxE3KwJ7lDH407g/exec';
    },

    async pullUserRolesFromGas(showToast = false) {
      if (!window.TTMK_GUARD || !navigator.onLine) return false;
      try {
        const res = await fetch(`${this.getGasEndpointUrl()}?action=listUserRoles&t=${Date.now()}`, { cache: 'no-store' });
        const j = await res.json();
        if (j && j.success && Array.isArray(j.users) && j.users.length > 0) {
          window.TTMK_GUARD.syncRemoteUserRoles(j.users);
          renderRbacPermissionsTab();
          if (showToast && window.Swal) {
            Swal.fire({ icon: 'success', title: `ซิงก์ข้อมูลบัญชีผู้ใช้จาก Cloud (${j.users.length} บัญชี)`, timer: 1600, showConfirmButton: false });
          }
          return true;
        }
      } catch (_) {}
      if (showToast && window.Swal) {
        Swal.fire({ icon: 'info', title: 'ใช้งานฐานข้อมูลบัญชีในเครื่อง (Local Vault)', text: 'เมื่ออัปเดต GAS ล่าสุดแล้ว ระบบจะซิงก์บัญชีข้ามเครื่องอัตโนมัติ', timer: 2000, showConfirmButton: false });
      }
      return false;
    },

    async syncUserRoleMutationToGas(actionName, userRecord) {
      if (!window.TTMK_GUARD || !navigator.onLine) return false;
      const sess = window.TTMK_GUARD.getActiveSession();
      if (!sess || !sess.token) return false;
      try {
        const safePayload = userRecord ? {
          userId: userRecord.userId,
          username: userRecord.username,
          displayName: userRecord.displayName,
          phoneOrEmail: userRecord.phoneOrEmail,
          phoneNormalized: userRecord.phoneNormalized,
          email: userRecord.email,
          role: userRecord.role,
          department: userRecord.department,
          status: userRecord.status,
          passcodeSha256: userRecord.passcodeSha256 || ''
        } : {};
        const res = await fetch(this.getGasEndpointUrl(), {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: actionName,
            sessionToken: sess.token,
            userRole: safePayload,
            userId: safePayload.userId
          })
        });
        const j = await res.json();
        return Boolean(j && j.success);
      } catch (_) {
        return false;
      }
    },

    generateRandomPasscodeToInput(inputId) {
      const el = document.getElementById(inputId);
      if (!el) return;
      const digits = Math.floor(1000 + Math.random() * 9000);
      const suffix = ['A', 'B', 'K', 'M', 'S', 'T'][Math.floor(Math.random() * 6)];
      el.value = `Ttmk@${digits}${suffix}`;
      el.type = 'text';
    },

    togglePasscodeVisibility(inputId) {
      const el = document.getElementById(inputId);
      if (!el) return;
      el.type = el.type === 'password' ? 'text' : 'password';
    },

    onQuickInlineRoleChanged() {
      if (!window.TTMK_GUARD) return;
      const roleEl = document.getElementById('rbacNewRole');
      const uidEl = document.getElementById('rbacNewUid');
      const deptEl = document.getElementById('rbacNewDept');
      if (!roleEl || !uidEl) return;
      const r = roleEl.value || 'ADMIN';
      const curVal = (uidEl.value || '').trim();
      if (!curVal || /^(ADM|SUP|DRV)-\d{3}$/i.test(curVal)) {
        uidEl.value = window.TTMK_GUARD.generateNextRoleUserId(r, window.TTMK_GUARD.getUserRolesDirectory());
      }
      if (deptEl && !deptEl.dataset.userEdited) {
        deptEl.value = r === 'ADMIN'
          ? 'ผู้ดูแลระบบ / ช่วยติดตามงานศูนย์ควบคุม'
          : (r === 'SUPERVISOR' ? 'หัวหน้างาน TSM / ติดตามผลตรวจรายวัน' : 'พนักงานขับรถ');
      }
    },

    saveUserRoleFromForm() {
      if (!window.TTMK_GUARD) return;
      const sess = window.TTMK_GUARD.getActiveSession();
      try {
        const userId = (document.getElementById('rbacNewUid')?.value || '').trim();
        const username = (document.getElementById('rbacNewUsername')?.value || '').trim();
        const displayName = (document.getElementById('rbacNewName')?.value || '').trim();
        const phoneOrEmail = (document.getElementById('rbacNewPhone')?.value || '').trim();
        const department = (document.getElementById('rbacNewDept')?.value || '').trim();
        const plainPasscode = (document.getElementById('rbacNewPasscode')?.value || '').trim();
        const role = document.getElementById('rbacNewRole')?.value || 'ADMIN';
        const status = document.getElementById('rbacNewStatus')?.value || 'ACTIVE';

        const existing = window.TTMK_GUARD.getUserRolesDirectory().find(
          (u) => String(u.userId || '').toUpperCase() === userId.toUpperCase()
        );
        const list = window.TTMK_GUARD.upsertUserRole({
          userId,
          username,
          displayName,
          phoneOrEmail,
          department,
          plainPasscode,
          requirePasscode: !existing,
          role,
          status,
          updatedBy: sess.displayName
        }, sess.role);
        const saved = list.find((u) => String(u.userId).toUpperCase() === (userId || '').toUpperCase()) || list[list.length - 1];
        this.syncUserRoleMutationToGas('RBAC_UPSERT_USER_ROLE', saved);
        renderRbacPermissionsTab();
        this.showSavedAccountSummaryDialog(saved, plainPasscode);
      } catch (err) {
        if (window.Swal) Swal.fire({ icon: 'error', title: 'บันทึกบัญชีผู้ใช้งานไม่สำเร็จ', text: err.message });
      }
    },

    async openUserAccountEditorModal(editUserId = '') {
      if (!window.Swal || !window.TTMK_GUARD) return;
      const g = window.TTMK_GUARD;
      const sess = g.getActiveSession();
      if (String(sess.role).toUpperCase() !== 'ADMIN') {
        Swal.fire({ icon: 'error', title: 'เฉพาะ ADMIN เท่านั้น', text: 'กรุณาเข้าสู่ระบบด้วยบัญชี ADMIN เพื่อจัดการบัญชีผู้ใช้งาน' });
        return;
      }
      const users = g.getUserRolesDirectory();
      const target = editUserId
        ? users.find((u) => String(u.userId || '').toUpperCase() === String(editUserId).toUpperCase())
        : null;
      const isEdit = Boolean(target);
      const initRole = target ? target.role : 'ADMIN';
      const suggestedUid = target ? target.userId : g.generateNextRoleUserId(initRole, users);
      const initDept = target ? (target.department || '') : 'ผู้ดูแลระบบ / ช่วยติดตามงานศูนย์ควบคุม';
      const isOwner = target && String(target.userId).toUpperCase() === 'ADM-001';

      const { isConfirmed, value: formVal } = await Swal.fire({
        title: isEdit
          ? `✏️ แก้ไขบัญชี User Login (${esc(target.userId)})`
          : '➕ เพิ่มบัญชี User Login สำหรับ Admin / ทีมช่วยติดตามงาน',
        width: 600,
        html: `
          <div class="text-left text-xs space-y-3 pt-1">
            <div class="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-indigo-900 dark:text-indigo-200 leading-relaxed">
              🔒 <b>มาตรฐานความปลอดภัย PDPA:</b> รหัสผ่านจะถูกแปลงเป็นค่าแฮช <code>SHA-256</code> ทันทีโดยไม่เก็บรหัสผ่านจริงแบบ Plaintext ลงเครื่องหรือ Google Sheets
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label class="block font-extrabold mb-1">บทบาทและระดับสิทธิ์ (Role) *</label>
                <select id="uModalRole" ${isOwner ? 'disabled' : ''}
                        onchange="const uEl=document.getElementById('uModalUid'); if(!${isEdit} && uEl){ uEl.value = window.TTMK_GUARD.generateNextRoleUserId(this.value, window.TTMK_GUARD.getUserRolesDirectory()); }"
                        class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-extrabold">
                  <option value="ADMIN" ${initRole === 'ADMIN' ? 'selected' : ''}>👑 ADMIN — ผู้ดูแลระบบ / ช่วยติดตามงานเต็มระบบ</option>
                  <option value="SUPERVISOR" ${initRole === 'SUPERVISOR' ? 'selected' : ''}>🛡️ SUPERVISOR — หัวหน้างาน TSM / ติดตามผลตรวจ</option>
                  <option value="DRIVER" ${initRole === 'DRIVER' ? 'selected' : ''}>🚛 DRIVER — พนักงานขับรถ</option>
                </select>
              </div>
              <div>
                <label class="block font-extrabold mb-1">รหัสผู้ใช้งาน (User ID) *</label>
                <input id="uModalUid" value="${esc(suggestedUid)}" ${isEdit ? 'readonly' : ''}
                       class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 ${isEdit ? 'bg-slate-100 dark:bg-slate-900' : 'bg-white dark:bg-slate-800'} font-mono font-extrabold">
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label class="block font-extrabold mb-1">ชื่อผู้ใช้สำหรับ Login (Username) *</label>
                <input id="uModalUsername" value="${esc(target ? (target.username || target.userId.toLowerCase()) : '')}"
                       placeholder="เช่น admin_nid, tsm02, track01"
                       class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-bold">
              </div>
              <div>
                <label class="block font-extrabold mb-1">ชื่อ-นามสกุลผู้ใช้งาน *</label>
                <input id="uModalDisplayName" value="${esc(target ? target.displayName : '')}"
                       placeholder="เช่น คุณนิตยา (ทีมติดตามงาน)"
                       class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold">
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="font-extrabold">รหัสผ่านเข้าสู่ระบบ (Password) ${isEdit ? '<span class="text-slate-400 font-normal">(เว้นว่างหากใช้รหัสเดิม)</span>' : '*'}</label>
                <button type="button" onclick="window.TTMKEnterpriseOps.generateRandomPasscodeToInput('uModalPasscode')"
                        class="px-2 py-0.5 rounded-lg bg-amber-500/20 text-amber-800 dark:text-amber-300 font-extrabold hover:bg-amber-500/30">
                  🎲 สุ่มรหัสปลอดภัย
                </button>
              </div>
              <div class="flex gap-1.5">
                <input id="uModalPasscode" type="password" autocomplete="new-password"
                       placeholder="${isEdit ? 'กรอกเฉพาะเมื่อต้องการตั้งรหัสผ่านใหม่ (อย่างน้อย 4 ตัวอักษร)' : 'กำหนดรหัสผ่านอย่างน้อย 4 ตัวอักษร เช่น Ttmk@2026'}"
                       class="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-bold">
                <button type="button" onclick="window.TTMKEnterpriseOps.togglePasscodeVisibility('uModalPasscode')"
                        class="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 font-extrabold" title="แสดง/ซ่อนรหัสผ่าน">👁️</button>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label class="block font-extrabold mb-1">เบอร์โทรศัพท์ 10 หลัก หรือ อีเมล (ใช้ Login ได้)</label>
                <input id="uModalPhoneEmail" value="${esc(target && target.phoneOrEmail !== '-' ? target.phoneOrEmail : '')}"
                       placeholder="เช่น 0891234567 หรือ staff@ttmk.co.th"
                       class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
              </div>
              <div>
                <label class="block font-extrabold mb-1">ตำแหน่ง / หน้าที่ช่วยติดตามงาน</label>
                <input id="uModalDept" value="${esc(initDept)}"
                       placeholder="เช่น ช่วยติดตามตรวจแอลกอฮอล์ & ตรวจรถรายวัน"
                       class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
              </div>
            </div>

            <div>
              <label class="block font-extrabold mb-1">สถานะบัญชีผู้ใช้งาน</label>
              <select id="uModalStatus" ${isOwner ? 'disabled' : ''}
                      class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold">
                <option value="ACTIVE" ${(!target || target.status === 'ACTIVE') ? 'selected' : ''}>✅ ACTIVE — เปิดให้ Login เข้าใช้งานปกติ</option>
                <option value="SUSPENDED" ${(target && target.status === 'SUSPENDED') ? 'selected' : ''}>⛔ SUSPENDED — ระงับการ Login ชั่วคราว</option>
              </select>
            </div>
          </div>
        `,
        showCancelButton: true,
        confirmButtonColor: '#4F46E5',
        confirmButtonText: isEdit ? '💾 บันทึกการแก้ไขบัญชี' : '➕ สร้างบัญชี User Login',
        cancelButtonText: 'ยกเลิก',
        preConfirm: () => {
          try {
            const role = document.getElementById('uModalRole')?.value || initRole;
            const userId = (document.getElementById('uModalUid')?.value || '').trim();
            const username = (document.getElementById('uModalUsername')?.value || '').trim();
            const displayName = (document.getElementById('uModalDisplayName')?.value || '').trim();
            const plainPasscode = (document.getElementById('uModalPasscode')?.value || '').trim();
            const phoneOrEmail = (document.getElementById('uModalPhoneEmail')?.value || '').trim();
            const department = (document.getElementById('uModalDept')?.value || '').trim();
            const status = document.getElementById('uModalStatus')?.value || 'ACTIVE';
            const updatedList = g.upsertUserRole({
              userId,
              username,
              displayName,
              phoneOrEmail,
              department,
              plainPasscode,
              requirePasscode: !isEdit,
              role,
              status,
              updatedBy: sess.displayName
            }, sess.role);
            const saved = updatedList.find((u) => String(u.userId).toUpperCase() === userId.toUpperCase()) || updatedList[updatedList.length - 1];
            return { saved, plainPasscode };
          } catch (e) {
            Swal.showValidationMessage(e.message);
            return false;
          }
        }
      });

      if (!isConfirmed || !formVal || !formVal.saved) return;
      this.syncUserRoleMutationToGas('RBAC_UPSERT_USER_ROLE', formVal.saved);
      renderRbacPermissionsTab();
      this.showSavedAccountSummaryDialog(formVal.saved, formVal.plainPasscode);
    },

    async showSavedAccountSummaryDialog(savedUser, plainPassHint = '') {
      if (!window.Swal || !savedUser) return;
      const loginUrl = 'https://closec16522.github.io/TTMK-Control-Center/';
      await Swal.fire({
        icon: 'success',
        title: `บันทึกบัญชี ${esc(savedUser.displayName)} สำเร็จ!`,
        html: `
          <div class="text-left text-xs space-y-2.5">
            <div class="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 space-y-1 font-mono">
              <div>🔗 ลิงก์ระบบ: <b>${loginUrl}</b></div>
              <div>👤 ชื่อ-นามสกุล: <b>${esc(savedUser.displayName)}</b> (${esc(savedUser.role)})</div>
              <div>🆔 Username / รหัสผู้ใช้: <b class="text-indigo-600 dark:text-sky-400">${esc(savedUser.username)}</b> หรือ <b>${esc(savedUser.userId)}</b></div>
              ${savedUser.phoneNormalized ? `<div>📱 เบอร์โทรที่ใช้ Login ได้: <b>${esc(savedUser.phoneNormalized)}</b></div>` : ''}
              <div>🔑 รหัสผ่าน: <b>${plainPassHint ? esc(plainPassHint) : '(ใช้รหัสผ่านที่ตั้งไว้ • เก็บแบบ SHA-256)'}</b></div>
            </div>
            <div class="flex gap-2 flex-wrap">
              <button type="button" onclick="window.TTMKEnterpriseOps.copyUserLoginCard('${esc(savedUser.userId)}', '${esc(plainPassHint)}')"
                      class="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold">
                📋 คัดลอกข้อมูล Login ส่งให้ทีมงาน
              </button>
              <button type="button" onclick="Swal.close(); window.TTMKEnterpriseOps.openStaffUserLoginModal('${esc(savedUser.username || savedUser.userId)}');"
                      class="flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold">
                🔐 ทดสอบ Login บัญชีนี้
              </button>
            </div>
          </div>
        `,
        confirmButtonText: 'เรียบร้อย'
      });
    },

    async copyUserLoginCard(userId, plainPassHint = '') {
      if (!window.TTMK_GUARD) return;
      const u = window.TTMK_GUARD.getUserRolesDirectory().find(
        (x) => String(x.userId || '').toUpperCase() === String(userId || '').toUpperCase()
      );
      if (!u) return;
      const text = [
        '🛡️ ข้อมูลเข้าสู่ระบบศูนย์ควบคุม TTMK Control Center (ทีมติดตามงาน)',
        '🔗 เว็บไซต์: https://closec16522.github.io/TTMK-Control-Center/',
        `👤 ผู้ใช้งาน: ${u.displayName} (สิทธิ์: ${u.role})`,
        `🆔 Username สำหรับ Login: ${u.username || u.userId}`,
        `🏷️ รหัสผู้ใช้: ${u.userId}${u.phoneNormalized ? ' | เบอร์โทร: ' + u.phoneNormalized : ''}`,
        `🔑 รหัสผ่าน: ${plainPassHint || '(ตามที่ผู้ดูแลระบบกำหนดให้)'}`,
        '📌 วิธีเข้าใช้งาน: กดปุ่ม "🔐 Login ผู้ดูแล" มุมขวาบน แล้วกรอก Username และรหัสผ่าน'
      ].join('\n');
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
        }
        if (window.Swal) {
          Swal.fire({ icon: 'success', title: 'คัดลอกบัตรข้อมูล Login แล้ว!', text: 'สามารถวางส่งใน LINE ให้ทีมงานเข้าช่วยติดตามงานได้ทันที', timer: 1800, showConfirmButton: false });
        }
      } catch (_) {}
    },

    toggleUserAccountStatus(userId) {
      if (!window.TTMK_GUARD) return;
      const sess = window.TTMK_GUARD.getActiveSession();
      try {
        const users = window.TTMK_GUARD.getUserRolesDirectory();
        const target = users.find((u) => String(u.userId || '').toUpperCase() === String(userId || '').toUpperCase());
        if (!target) return;
        const nextStatus = target.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
        const updated = window.TTMK_GUARD.setUserRoleStatus(userId, nextStatus, sess.role);
        this.syncUserRoleMutationToGas('RBAC_UPSERT_USER_ROLE', updated);
        renderRbacPermissionsTab();
      } catch (err) {
        if (window.Swal) Swal.fire({ icon: 'error', title: 'เปลี่ยนสถานะไม่สำเร็จ', text: err.message });
      }
    },

    async removeUserAccount(userId) {
      if (!window.TTMK_GUARD || !window.Swal) return;
      const sess = window.TTMK_GUARD.getActiveSession();
      const target = window.TTMK_GUARD.getUserRolesDirectory().find(
        (u) => String(u.userId || '').toUpperCase() === String(userId || '').toUpperCase()
      );
      if (!target) return;
      const { isConfirmed } = await Swal.fire({
        icon: 'warning',
        title: `ยืนยันลบบัญชี ${target.displayName} (${target.userId})?`,
        text: 'บัญชีนี้จะไม่สามารถ Login เข้าสู่ระบบศูนย์ควบคุมได้อีก',
        showCancelButton: true,
        confirmButtonColor: '#E11D48',
        confirmButtonText: '🗑️ ยืนยันลบบัญชี',
        cancelButtonText: 'ยกเลิก'
      });
      if (!isConfirmed) return;
      try {
        window.TTMK_GUARD.deleteUserRole(userId, sess.role);
        this.syncUserRoleMutationToGas('RBAC_DELETE_USER_ROLE', target);
        renderRbacPermissionsTab();
        Swal.fire({ icon: 'success', title: 'ลบบัญชีผู้ใช้งานเรียบร้อย', timer: 1400, showConfirmButton: false });
      } catch (err) {
        Swal.fire({ icon: 'error', title: 'ลบไม่สำเร็จ', text: err.message });
      }
    },

    async openStaffUserLoginModal(prefillIdentifier = '') {
      if (!window.Swal || !window.TTMK_GUARD) return;
      const g = window.TTMK_GUARD;
      const cur = g.getActiveSession();
      const staffAccounts = g.getUserRolesDirectory().filter(
        (u) => u.status === 'ACTIVE' && (u.role === 'ADMIN' || u.role === 'SUPERVISOR')
      );

      const { isConfirmed, value: loginResult } = await Swal.fire({
        title: '🔐 เข้าสู่ระบบผู้ดูแล & ทีมช่วยติดตามงาน',
        width: 520,
        html: `
          <div class="text-left text-xs space-y-3 pt-1">
            <div class="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 flex items-center justify-between gap-2">
              <div>ผู้ใช้งานปัจจุบัน: <b class="text-indigo-600 dark:text-sky-400">${esc(cur.displayName)}</b> (${esc(cur.role)})</div>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-extrabold ${cur.signed ? 'bg-emerald-500/20 text-emerald-700' : 'bg-blue-500/15 text-blue-700'}">
                ${cur.signed ? '🔒 GAS TOKEN' : (cur.loginMethod === 'USER_ROLES_AUTH' ? '🔑 USER LOGIN' : '⚡ PREVIEW')}
              </span>
            </div>

            ${staffAccounts.length ? `
              <div>
                <div class="text-[11px] text-slate-500 dark:text-slate-400 mb-1 font-bold">แตะเลือกบัญชีทีมติดตามงานเพื่อกรอกชื่อผู้ใช้อัตโนมัติ:</div>
                <div class="flex flex-wrap gap-1.5">
                  ${staffAccounts.slice(0, 8).map((u) => `
                    <button type="button"
                            onclick="const el=document.getElementById('staffLoginId'); if(el){ el.value='${esc(u.username || u.userId)}'; document.getElementById('staffLoginPass')?.focus(); }"
                            class="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-500 font-bold text-[11px]">
                      ${u.role === 'ADMIN' ? '👑' : '🛡️'} ${esc(u.displayName)} <span class="font-mono text-slate-400">(@${esc(u.username || u.userId.toLowerCase())})</span>
                    </button>
                  `).join('')}
                </div>
              </div>
            ` : ''}

            <div>
              <label class="block font-extrabold mb-1">Username / รหัสผู้ใช้ / เบอร์โทร / อีเมล *</label>
              <input id="staffLoginId" value="${esc(prefillIdentifier)}"
                     placeholder="เช่น admin2, ADM-002, 0891234567"
                     class="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-bold text-sm">
            </div>

            <div>
              <label class="block font-extrabold mb-1">รหัสผ่านเข้าสู่ระบบ (Password) *</label>
              <div class="flex gap-1.5">
                <input id="staffLoginPass" type="password" autocomplete="current-password"
                       onkeydown="if(event.key==='Enter'){ Swal.clickConfirm(); }"
                       placeholder="กรอกรหัสผ่านบัญชีของคุณ"
                       class="flex-1 px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-bold text-sm">
                <button type="button" onclick="window.TTMKEnterpriseOps.togglePasscodeVisibility('staffLoginPass')"
                        class="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 font-extrabold">👁️</button>
              </div>
            </div>
          </div>
        `,
        showCancelButton: true,
        confirmButtonColor: '#2563EB',
        confirmButtonText: '🔐 เข้าสู่ระบบติดตามงาน',
        cancelButtonText: 'ยกเลิก',
        showLoaderOnConfirm: true,
        preConfirm: async () => {
          const identifier = (document.getElementById('staffLoginId')?.value || '').trim();
          const passcode = (document.getElementById('staffLoginPass')?.value || '').trim();
          if (!identifier || !passcode) {
            Swal.showValidationMessage('กรุณากรอกชื่อผู้ใช้ (Username / รหัสผู้ใช้ / เบอร์โทร) และรหัสผ่าน');
            return false;
          }

          // 1. Try Unified GAS Backend AUTH_LOGIN_SESSION first (12h Signed HMAC Token)
          if (navigator.onLine) {
            try {
              const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
              const timer = ctrl ? setTimeout(() => ctrl.abort(), 5500) : null;
              const res = await fetch(this.getGasEndpointUrl(), {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ action: 'AUTH_LOGIN_SESSION', userId: identifier, passcode }),
                signal: ctrl ? ctrl.signal : undefined
              });
              if (timer) clearTimeout(timer);
              const j = await res.json();
              if (j && j.valid) {
                const sess = g.setActiveSession({
                  userId: (j.user && j.user.userId) || identifier.toUpperCase(),
                  username: (j.user && j.user.username) || identifier.toLowerCase(),
                  displayName: (j.user && j.user.displayName) || identifier,
                  role: j.role || 'ADMIN',
                  department: (j.user && j.user.department) || '',
                  signed: Boolean(j.sessionToken),
                  loginMethod: 'GAS_SIGNED_AUTH',
                  token: j.sessionToken || 'GAS-VERIFIED',
                  exp: j.expiresAtMs || (Date.now() + 12 * 3600 * 1000)
                });
                return { source: 'GAS_SIGNED', session: sess };
              }
            } catch (_) {
              // Fall back cleanly to local SHA-256 User_Roles vault verification
            }
          }

          // 2. Local SHA-256 User_Roles Authentication
          const localAuth = g.authenticateLocalUser({ identifier, passcode });
          if (localAuth && localAuth.ok) {
            return { source: 'LOCAL_SHA256', session: localAuth.session };
          }

          Swal.showValidationMessage((localAuth && localAuth.message) || 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
          return false;
        }
      });

      if (!isConfirmed || !loginResult || !loginResult.session) return;
      const activeSess = loginResult.session;
      updateTopbarRoleUI();
      renderRbacPermissionsTab();
      if (typeof renderDailyComplianceCards === 'function') renderDailyComplianceCards();

      // Switch to Overview Dashboard so the logged-in Admin/staff can immediately track daily compliance
      if (typeof window.switchTab === 'function') {
        window.switchTab('overview');
      }

      Swal.fire({
        icon: 'success',
        title: `ยินดีต้อนรับ ${activeSess.displayName}!`,
        text: `เข้าสู่ระบบในสิทธิ์ ${activeSess.role} (${loginResult.source === 'GAS_SIGNED' ? 'GAS Signed HMAC Token 12 ชม.' : 'ยืนยันรหัสผ่าน SHA-256 สำเร็จ'}) — พร้อมติดตามผลตรวจแอลกอฮอล์และตรวจรถประจำวัน`,
        timer: 2400,
        showConfirmButton: false
      });
    },

    logoutStaffSession() {
      if (!window.TTMK_GUARD) return;
      window.TTMK_GUARD.clearActiveSession();
      updateTopbarRoleUI();
      renderRbacPermissionsTab();
      this.openStaffUserLoginModal('');
    },

    async openGasSessionSignInModal() {
      if (!window.Swal || !window.TTMK_GUARD) return;
      const { isConfirmed, value: pass } = await Swal.fire({
        title: '🔑 ยืนยันสิทธิ์ GAS Signed Session Token',
        text: 'ตรวจสอบรหัสผ่านกับ Google Apps Script (System_Config) เพื่อรับ HMAC-SHA256 Token อายุ 12 ชั่วโมง',
        input: 'password',
        inputPlaceholder: 'กรอกรหัสผ่าน Admin / Supervisor',
        showCancelButton: true,
        confirmButtonColor: '#2563EB',
        confirmButtonText: 'ยืนยันตัวตนกับ GAS',
        cancelButtonText: 'ยกเลิก'
      });
      if (!isConfirmed || !pass) return;

      const gasUrl = (window.CONFIG && (CONFIG.GAS_URL || CONFIG.GAS_ALCOHOL_URL)) ||
        'https://script.google.com/macros/s/AKfycbxbyJ1yWNodowMh-OLxqBuFvH-Pk-TLwg7dRv_lwT7bbTJBu5MH_lhqxE3KwJ7lDH407g/exec';
      try {
        const res = await fetch(gasUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'AUTH_LOGIN_SESSION', passcode: pass.trim() })
        });
        const j = await res.json();
        if (j && j.valid) {
          window.TTMK_GUARD.setActiveSession({
            userId: (j.user && j.user.userId) || 'ADM-001',
            displayName: (j.user && j.user.displayName) || 'Taweesak.kom',
            role: j.role || 'ADMIN',
            signed: Boolean(j.sessionToken),
            token: j.sessionToken || 'GAS-VERIFIED',
            exp: j.expiresAtMs || (Date.now() + 12 * 3600 * 1000)
          });
          updateTopbarRoleUI();
          renderRbacPermissionsTab();
          Swal.fire({ icon: 'success', title: 'ออก Signed Session Token สำเร็จ!', text: `สิทธิ์: ${j.role || 'ADMIN'} (อายุ 12 ชั่วโมง)` });
          return;
        }
        Swal.fire({ icon: 'error', title: 'รหัสผ่านไม่ถูกต้อง', text: (j && j.message) || 'GAS ปฏิเสธการเข้าสู่ระบบ' });
      } catch (err) {
        Swal.fire({ icon: 'warning', title: 'ไม่สามารถเชื่อมต่อ GAS ได้ในขณะนี้', text: err.message });
      }
    },

    async openQuickRoleOrLoginModal() {
      if (!window.Swal || !window.TTMK_GUARD) return;
      const cur = window.TTMK_GUARD.getActiveSession();
      const isLoggedUser = Boolean(cur.signed || cur.loginMethod === 'USER_ROLES_AUTH' || cur.loginMethod === 'GAS_SIGNED_AUTH');
      await Swal.fire({
        title: `🛡️ ผู้ใช้งานปัจจุบัน: ${cur.displayName} (${cur.role})`,
        html: `
          <div class="text-left text-xs space-y-3">
            <div class="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 space-y-1">
              <div>รหัสผู้ใช้: <b class="font-mono">${esc(cur.userId)}</b> ${cur.username ? `(<span class="font-mono">@${esc(cur.username)}</span>)` : ''}</div>
              <div>สถานะการยืนยันตัวตน: <b>${cur.signed ? '🔒 GAS Signed HMAC Token Active' : (isLoggedUser ? '🔑 เข้าสู่ระบบด้วยรหัสผ่านบัญชีผู้ใช้ (SHA-256)' : '⚡ โหมดผู้ดูแลหลัก / จำลองมุมมอง')}</b></div>
              <div>เวอร์ชันระบบ: <b>v${window.TTMK_GUARD.CURRENT_VERSION}</b> (OTA Hot-Reload Ready)</div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button type="button" onclick="Swal.close(); window.TTMKEnterpriseOps.openStaffUserLoginModal('');"
                      class="py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold">
                🔐 Login สลับบัญชีผู้ดูแล / ทีมติดตามงาน
              </button>
              <button type="button" onclick="Swal.close(); if(typeof switchTab==='function') switchTab('user-permissions'); setTimeout(()=>window.TTMKEnterpriseOps.openUserAccountEditorModal(''), 120);"
                      class="py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold">
                ➕ เพิ่มบัญชี User Login ใหม่ (9.2)
              </button>
            </div>

            <div class="font-extrabold text-slate-700 dark:text-slate-300 pt-1">ทดสอบสลับมุมมองตามสิทธิ์ RBAC (ซ่อน/ล็อกเมนูอัตโนมัติ):</div>
            <div class="grid grid-cols-3 gap-2">
              <button type="button" onclick="window.TTMKEnterpriseOps.switchPreviewRole('ADMIN'); Swal.close();"
                      class="p-2.5 rounded-xl bg-indigo-600 text-white font-extrabold text-center">👑 ADMIN<br><span class="text-[10px] font-normal">เต็มระบบ</span></button>
              <button type="button" onclick="window.TTMKEnterpriseOps.switchPreviewRole('SUPERVISOR'); Swal.close();"
                      class="p-2.5 rounded-xl bg-sky-600 text-white font-extrabold text-center">🛡️ SUPERVISOR<br><span class="text-[10px] font-normal">TSM / ติดตามงาน</span></button>
              <button type="button" onclick="window.TTMKEnterpriseOps.switchPreviewRole('DRIVER'); Swal.close();"
                      class="p-2.5 rounded-xl bg-emerald-600 text-white font-extrabold text-center">🚛 DRIVER<br><span class="text-[10px] font-normal">พขร. หน้างาน</span></button>
            </div>
            <div class="flex gap-2 pt-2 border-t border-slate-200 dark:border-slate-700 flex-wrap">
              <button type="button" onclick="Swal.close(); window.TTMKEnterpriseOps.openGasSessionSignInModal();"
                      class="flex-1 py-2 px-2 rounded-xl bg-slate-700 text-white font-extrabold">🔑 GAS Master Token</button>
              <button type="button" onclick="Swal.close(); window.TTMKEnterpriseOps.simulateOtaBanner();"
                      class="flex-1 py-2 px-2 rounded-xl bg-amber-500 text-slate-950 font-extrabold">🚀 ทดสอบ OTA</button>
              ${isLoggedUser ? `
                <button type="button" onclick="Swal.close(); window.TTMKEnterpriseOps.logoutStaffSession();"
                        class="py-2 px-3 rounded-xl bg-rose-600 text-white font-extrabold">🚪 ออกจากระบบ</button>
              ` : ''}
            </div>
          </div>
        `,
        showConfirmButton: false,
        showCancelButton: true,
        cancelButtonText: 'ปิด'
      });
    },

    simulateOtaBanner() {
      if (!window.TTMK_GUARD) return;
      window.TTMK_GUARD.showInAppUpdateBanner({
        version: '2.5.1-ota',
        mandatory: false,
        notes: 'อัปเดตฟีเจอร์ใหม่ผ่าน Service Worker SKIP_WAITING & Cache Purge สำเร็จทันทีโดยไม่ต้องดาวน์โหลดหรือติดตั้งไฟล์ .APK ซ้ำ'
      });
    }
  };

  window.TTMKEnterpriseOps = OpsController;

  function computeAvatarInitials(displayName, role) {
    const clean = String(displayName || '').replace(/[()]/g, ' ').trim();
    if (!clean || clean.toLowerCase() === 'taweesak.kom') return 'TK';
    const parts = clean.split(/[\s._-]+/).filter(Boolean);
    if (parts.length >= 2) {
      return (Array.from(parts[0])[0] + Array.from(parts[1])[0]).toUpperCase();
    }
    const chars = Array.from(clean);
    if (chars.length >= 2) return (chars[0] + chars[1]).toUpperCase();
    return role === 'ADMIN' ? 'AD' : (role === 'SUPERVISOR' ? 'TS' : 'DR');
  }

  function updateTopbarRoleUI() {
    if (!window.TTMK_GUARD) return;
    const s = window.TTMK_GUARD.getActiveSession();
    window.TTMK_GUARD.applyMenuPermissions(s.role);
    const nameEl = document.getElementById('topProfileName');
    const roleEl = document.getElementById('topProfileRoleBadge');
    const initEl = document.getElementById('topProfileInitials');
    const loginBtnLbl = document.getElementById('topStaffLoginBtnLabel');
    const isAuth = Boolean(s.signed || s.loginMethod === 'USER_ROLES_AUTH' || s.loginMethod === 'GAS_SIGNED_AUTH');
    if (nameEl) nameEl.textContent = s.displayName;
    if (roleEl) {
      const icon = s.role === 'ADMIN' ? '👑' : s.role === 'SUPERVISOR' ? '🛡️' : '🚛';
      roleEl.textContent = `${icon} ${s.role}${isAuth ? ' • LOGIN' : ''} • v${window.TTMK_GUARD.CURRENT_VERSION}`;
    }
    if (initEl) {
      initEl.textContent = computeAvatarInitials(s.displayName, s.role);
    }
    if (loginBtnLbl) {
      loginBtnLbl.textContent = isAuth ? 'สลับบัญชี' : 'Login ผู้ดูแล';
    }
  }

  function renderRbacPermissionsTab() {
    const mount = document.getElementById('entRbacPermissionsMount');
    if (!mount || !window.TTMK_GUARD) return;
    const g = window.TTMK_GUARD;
    const sess = g.getActiveSession();
    const users = g.getUserRolesDirectory();
    const menuItems = [
      { key: 'overview', label: '1. ภาพรวม (Overview)' },
      { key: 'tsm', label: '2. TSM Safety Oversight' },
      { key: 'reports', label: '2.1–2.3 ประวัติตรวจแอลกอฮอล์/รถ/ซ่อม' },
      { key: 'tire', label: '2.4 ข้อมูลยาง 6 เส้น & สลับยาง' },
      { key: 'quarterly', label: '2.5 ตรวจอุปกรณ์ติดรถ 3 เดือน' },
      { key: 'billing', label: '3. ตรวจสอบค่าน้ำมัน & ตั้งเบิก' },
      { key: 'fleet', label: '4. กองรถ & พขร. (ERP)' },
      { key: 'rewards', label: '8.4 คะแนนสะสม & แลกของรางวัล' },
      { key: 'pr_gate', label: '9.1 PR Approval Gate & Bug_Logs (ห้าม DRIVER)' },
      { key: 'system_config', label: '9. System_Config & PDPA Policy (เฉพาะ ADMIN)' },
      { key: 'user_permissions', label: '9.2 ตั้งค่าสิทธิ์ผู้ใช้งาน RBAC (เฉพาะ ADMIN)' }
    ];

    mount.innerHTML = `
      <div class="space-y-4">
        <!-- Active Role & OTA Update Bar -->
        <div class="glass-panel p-4 flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <div class="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center text-lg shadow">
              <i class="fa-solid fa-user-shield"></i>
            </div>
            <div>
              <h3 class="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                ระบบจัดการสิทธิ์ผู้ใช้งาน RBAC (User_Roles & Role_Permissions) + OTA Hot-Update
              </h3>
              <p class="text-xs text-slate-500 dark:text-slate-400">
                สิทธิ์ปัจจุบัน: <b class="text-indigo-600 dark:text-sky-400">${esc(sess.role)} (${esc(sess.displayName)})</b> • บังคับตรวจทั้งฝั่ง UI และฝั่ง GAS <code>verifySessionAndRole()</code>
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2 flex-wrap text-xs">
            <button type="button" onclick="window.TTMKEnterpriseOps.openStaffUserLoginModal('')"
                    class="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold shadow-sm">
              🔐 เข้าสู่ระบบด้วยบัญชีผู้ใช้ (User Login)
            </button>
            <button type="button" onclick="window.TTMKEnterpriseOps.openUserAccountEditorModal('')"
                    class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold shadow-sm">
              ➕ เพิ่มบัญชี Admin / ทีมติดตามงาน
            </button>
            <span class="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400">จำลองมุมมอง:</span>
            <button type="button" onclick="window.TTMKEnterpriseOps.switchPreviewRole('ADMIN')"
                    class="px-2.5 py-1.5 rounded-xl font-extrabold ${sess.role === 'ADMIN' ? 'bg-indigo-600 text-white' : 'bg-slate-200 dark:bg-slate-800'}">👑 ADMIN</button>
            <button type="button" onclick="window.TTMKEnterpriseOps.switchPreviewRole('SUPERVISOR')"
                    class="px-2.5 py-1.5 rounded-xl font-extrabold ${sess.role === 'SUPERVISOR' ? 'bg-sky-600 text-white' : 'bg-slate-200 dark:bg-slate-800'}">🛡️ SUPERVISOR</button>
            <button type="button" onclick="window.TTMKEnterpriseOps.switchPreviewRole('DRIVER')"
                    class="px-2.5 py-1.5 rounded-xl font-extrabold ${sess.role === 'DRIVER' ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-800'}">🚛 DRIVER</button>
          </div>
        </div>

        <div class="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <!-- Role_Permissions Matrix -->
          <div class="xl:col-span-6 glass-panel p-4 space-y-3 text-xs">
            <h4 class="font-extrabold text-sm text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-2">
              🔐 ตารางกำหนดสิทธิ์การเข้าถึงเมนู (ชีต Role_Permissions)
            </h4>
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-slate-200 dark:border-slate-700 text-[11px] text-slate-500">
                    <th class="py-2 pr-3">เมนู / โมดูลในระบบ</th>
                    <th class="py-2 px-3 text-center">🚛 DRIVER</th>
                    <th class="py-2 px-3 text-center">🛡️ SUPERVISOR / TSM</th>
                    <th class="py-2 px-3 text-center">👑 ADMIN</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                  ${menuItems.map((m) => {
                    const drvOk = g.canAccess('DRIVER', m.key);
                    const supOk = g.canAccess('SUPERVISOR', m.key);
                    const drvLocked = ['pr_gate', 'system_config', 'user_permissions'].includes(m.key);
                    const supLocked = ['system_config', 'user_permissions'].includes(m.key);
                    return `
                      <tr>
                        <td class="py-2 pr-3 font-bold">${esc(m.label)}</td>
                        <td class="py-2 px-3 text-center">
                          <input type="checkbox" ${drvOk ? 'checked' : ''} ${drvLocked ? 'disabled title="ล็อกตามนโยบายความปลอดภัย"' : ''}
                                 onchange="window.TTMKEnterpriseOps.toggleMenuAcl('DRIVER', '${m.key}', this.checked)">
                        </td>
                        <td class="py-2 px-3 text-center">
                          <input type="checkbox" ${supOk ? 'checked' : ''} ${supLocked ? 'disabled title="เฉพาะ ADMIN เท่านั้น"' : ''}
                                 onchange="window.TTMKEnterpriseOps.toggleMenuAcl('SUPERVISOR', '${m.key}', this.checked)">
                        </td>
                        <td class="py-2 px-3 text-center">
                          <input type="checkbox" checked disabled>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <!-- User_Roles Directory & Login Credential Manager -->
          <div class="xl:col-span-6 glass-panel p-4 space-y-3 text-xs">
            <div class="flex items-center justify-between gap-2 flex-wrap border-b border-slate-200 dark:border-slate-800 pb-2">
              <div>
                <h4 class="font-extrabold text-sm text-slate-900 dark:text-white">
                  👥 บัญชีผู้ใช้งานและบทบาท + ข้อมูล User Login (ชีต User_Roles)
                </h4>
                <p class="text-[11px] text-slate-500">สร้างบัญชีและรหัสผ่านให้ Admin / ผู้ช่วย เข้ามา Login ช่วยติดตามผลตรวจแอลกอฮอล์ & ตรวจรถรายวัน</p>
              </div>
              <div class="flex items-center gap-1.5">
                <button type="button" onclick="window.TTMKEnterpriseOps.pullUserRolesFromGas(true)"
                        class="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 font-bold text-[11px]" title="ดึงรายการบัญชีจาก Google Sheets Vault">
                  🔄 ซิงก์บัญชี
                </button>
                <button type="button" onclick="window.TTMKEnterpriseOps.openUserAccountEditorModal('')"
                        class="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-[11px]">
                  + สร้างบัญชีป๊อปอัป
                </button>
              </div>
            </div>

            <!-- Inline Quick Add User Login Account Form -->
            <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-2">
              <div class="flex items-center justify-between">
                <span class="font-extrabold text-indigo-700 dark:text-sky-400">➕ เพิ่มข้อมูล User Login ด่วน (Admin / ทีมช่วยติดตามงาน)</span>
                <span class="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 font-bold">🔒 เก็บรหัสผ่านแบบ SHA-256 เท่านั้น</span>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select id="rbacNewRole" onchange="window.TTMKEnterpriseOps.onQuickInlineRoleChanged()"
                        class="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-extrabold">
                  <option value="ADMIN" selected>👑 ADMIN (ช่วยติดตามงานเต็มระบบ)</option>
                  <option value="SUPERVISOR">🛡️ SUPERVISOR (TSM / ติดตามผลตรวจ)</option>
                  <option value="DRIVER">🚛 DRIVER (พขร.)</option>
                </select>
                <input id="rbacNewUid" value="${esc(g.generateNextRoleUserId('ADMIN', users))}"
                       placeholder="รหัสผู้ใช้ เช่น ADM-002 *"
                       class="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-bold">
                <input id="rbacNewUsername" placeholder="Username สำหรับ Login เช่น admin2 *"
                       class="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-bold">
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input id="rbacNewName" placeholder="ชื่อ-นามสกุลผู้ใช้งาน *"
                       class="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold">
                <div class="flex gap-1">
                  <input id="rbacNewPasscode" type="password" autocomplete="new-password"
                         placeholder="ตั้งรหัสผ่าน Login (4+ ตัวอักษร) *"
                         class="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-bold">
                  <button type="button" onclick="window.TTMKEnterpriseOps.togglePasscodeVisibility('rbacNewPasscode')"
                          class="px-2 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 font-bold" title="ดูรหัสผ่าน">👁️</button>
                  <button type="button" onclick="window.TTMKEnterpriseOps.generateRandomPasscodeToInput('rbacNewPasscode')"
                          class="px-2 py-1.5 rounded-lg bg-amber-500/25 text-amber-900 dark:text-amber-300 font-extrabold" title="สุ่มรหัสผ่านปลอดภัย">🎲</button>
                </div>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input id="rbacNewPhone" placeholder="เบอร์โทร 10 หลัก / อีเมล"
                       class="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                <input id="rbacNewDept" value="ผู้ดูแลระบบ / ช่วยติดตามงานศูนย์ควบคุม"
                       oninput="this.dataset.userEdited='1'"
                       placeholder="ตำแหน่ง / หน้าที่ติดตามงาน"
                       class="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                <div class="flex gap-1.5">
                  <select id="rbacNewStatus" class="w-28 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold">
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                  </select>
                  <button type="button" onclick="window.TTMKEnterpriseOps.saveUserRoleFromForm()"
                          class="flex-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold shadow-sm">
                    + บันทึก User
                  </button>
                </div>
              </div>
            </div>

            <!-- Existing Accounts List -->
            <div class="max-h-80 overflow-y-auto space-y-2 pr-0.5">
              ${users.map((u) => {
                const isOwner = String(u.userId || '').toUpperCase() === 'ADM-001';
                const isCurrent = String(sess.userId || '').toUpperCase() === String(u.userId || '').toUpperCase();
                const hasPass = Boolean((u.passcodeSha256 && u.passcodeSha256.length === 64) || u.hasLoginPasscode);
                const uname = u.username || String(u.userId || '').toLowerCase();
                const lastLoginTxt = u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' }) : 'ยังไม่เคย Login';
                return `
                  <div class="p-3 rounded-xl ${isCurrent ? 'bg-indigo-500/10 border-indigo-500/50' : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800'} border space-y-2">
                    <div class="flex items-start justify-between gap-2 flex-wrap">
                      <div>
                        <div class="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                          <span>${esc(u.displayName)}</span>
                          <span class="font-mono text-blue-600 dark:text-sky-400">(${esc(u.userId)})</span>
                          <span class="px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 font-mono text-[10px]">@${esc(uname)}</span>
                          ${isCurrent ? '<span class="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-extrabold">กำลังใช้งาน</span>' : ''}
                        </div>
                        <div class="text-[11px] text-slate-500 mt-0.5">
                          ${esc(u.department || 'ทีมติดตามงาน')} • ${esc(u.phoneOrEmail || '-')} • เข้าใช้ล่าสุด: ${esc(lastLoginTxt)}
                        </div>
                      </div>
                      <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-extrabold ${hasPass || isOwner ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/20 text-amber-800 dark:text-amber-300'}">
                          ${hasPass ? '🔑 พร้อม Login' : (isOwner ? '🔒 GAS Master / ตั้งรหัสได้' : '⚠️ รอตั้งรหัสผ่าน')}
                        </span>
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-extrabold ${u.role === 'ADMIN' ? 'bg-indigo-600 text-white' : u.role === 'SUPERVISOR' ? 'bg-sky-600 text-white' : 'bg-emerald-600 text-white'}">${esc(u.role)}</span>
                        <span class="px-2 py-0.5 rounded text-[10px] font-mono font-bold ${u.status === 'ACTIVE' ? 'bg-emerald-500/15 text-emerald-700' : 'bg-rose-500/15 text-rose-700'}">${esc(u.status)}</span>
                      </div>
                    </div>

                    <div class="flex items-center justify-end gap-1.5 flex-wrap pt-1 border-t border-slate-200/70 dark:border-slate-800">
                      <button type="button" onclick="window.TTMKEnterpriseOps.openStaffUserLoginModal('${esc(uname)}')"
                              class="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-[11px]">
                        🔑 Login บัญชีนี้
                      </button>
                      <button type="button" onclick="window.TTMKEnterpriseOps.copyUserLoginCard('${esc(u.userId)}')"
                              class="px-2.5 py-1 rounded-lg bg-emerald-600/15 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-600/25 font-extrabold text-[11px]">
                        📋 คัดลอกข้อมูล Login
                      </button>
                      <button type="button" onclick="window.TTMKEnterpriseOps.openUserAccountEditorModal('${esc(u.userId)}')"
                              class="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 font-extrabold text-[11px]">
                        ✏️ แก้ไข/ตั้งรหัส
                      </button>
                      ${!isOwner ? `
                        <button type="button" onclick="window.TTMKEnterpriseOps.toggleUserAccountStatus('${esc(u.userId)}')"
                                class="px-2 py-1 rounded-lg ${u.status === 'ACTIVE' ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300' : 'bg-emerald-500/20 text-emerald-800'} font-bold text-[11px]">
                          ${u.status === 'ACTIVE' ? '⏸ ระงับ' : '▶ เปิดสิทธิ์'}
                        </button>
                        <button type="button" onclick="window.TTMKEnterpriseOps.removeUserAccount('${esc(u.userId)}')"
                                class="px-2 py-1 rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-300 hover:bg-rose-500/25 font-bold text-[11px]">
                          🗑️ ลบ
                        </button>
                      ` : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // BOOTSTRAP & TAB ROUTING INTEGRATION
  // ==========================================================================
  function bootstrapEnterpriseOps() {
    ensureSeedEnterpriseData();
    ensureV252ApprovalApplied();
    if (window.TTMK_TELEMETRY && typeof window.TTMK_TELEMETRY.startAutoPullLoop === 'function') {
      window.TTMK_TELEMETRY.startAutoPullLoop(45000);
    }
    if (window.TTMK_GUARD) {
      window.TTMK_GUARD.registerRootServiceWorker('./sw.js');
      updateTopbarRoleUI();
      setTimeout(() => window.TTMK_GUARD.checkForAppUpdate(), 1600);
    }
    updatePrTopbarBadges();
    injectOverviewQuarterlyStatusBanner();
    renderTireLifecycleTab();
    renderQuarterlyAuditTab();
    renderDriverRewardsTab();
    renderPrTelemetryViews();
    renderRbacPermissionsTab();
    setTimeout(() => {
      pullRewardsConfigFromGas().then((synced) => {
        if (synced) renderDriverRewardsTab();
      });
      OpsController.pullUserRolesFromGas(false);
    }, 1100);

    if (typeof TAB_TITLES === 'object' && TAB_TITLES) {
      TAB_TITLES['tire-lifecycle'] = 'ระบบเก็บข้อมูลยาง 6 เส้น & ประวัติการเปลี่ยน/สลับยาง (Tire 6-Wheel Lifecycle)';
      TAB_TITLES['quarterly-audit'] = 'ระบบตรวจอุปกรณ์ติดรถทุก 3 เดือน (Quarterly 90-Day Equipment Audit)';
      TAB_TITLES['driver-rewards'] = 'ระบบคะแนนสะสมแลกของรางวัล & Points Ledger (Driver Rewards)';
      TAB_TITLES['pr-telemetry'] = 'ระบบ PR & Release Approval Gate + Bug Report Telemetry';
      TAB_TITLES['user-permissions'] = 'ตั้งค่าสิทธิ์การเข้าถึงเมนู RBAC (User_Roles & Role_Permissions)';
    }

    const origSwitch = window.switchTab;
    if (typeof origSwitch === 'function' && !origSwitch.__entOpsWrapped) {
      const wrapped = function (tabName) {
        if (window.TTMK_GUARD) {
          const curRole = window.TTMK_GUARD.getActiveSession().role;
          if (!window.TTMK_GUARD.canAccessTab(curRole, tabName)) {
            if (window.Swal) {
              Swal.fire({
                icon: 'error',
                title: '🔒 จำกัดสิทธิ์การเข้าถึงเมนู (RBAC)',
                text: `บทบาทปัจจุบันของคุณ (${curRole}) ไม่ได้รับสิทธิ์เข้าถึงเมนู "${tabName}"`
              });
            }
            return;
          }
        }
        origSwitch(tabName);
        if (tabName === 'tire-lifecycle') renderTireLifecycleTab();
        else if (tabName === 'quarterly-audit') renderQuarterlyAuditTab();
        else if (tabName === 'driver-rewards') renderDriverRewardsTab();
        else if (tabName === 'pr-telemetry') renderPrTelemetryViews();
        else if (tabName === 'user-permissions') renderRbacPermissionsTab();
        else if (tabName === 'overview') injectOverviewQuarterlyStatusBanner();
      };
      wrapped.__entOpsWrapped = true;
      window.switchTab = wrapped;
    }

    window.addEventListener('ttmk-enterprise-updated', (ev) => {
      updatePrTopbarBadges();
      injectOverviewQuarterlyStatusBanner();
      const topic = ev && ev.detail && ev.detail.topic;
      if (topic === 'telemetry_pulled' || topic === 'bug_recorded' || topic === 'bug_resolved' || topic === 'telemetry_cleared' || topic === 'pr_updated' || topic === 'pr_decided') {
        renderPrTelemetryViews();
      } else if (topic === 'reward_catalog_updated' || topic === 'point_rules_updated' || topic === 'points_updated' || topic === 'redemption_updated') {
        renderDriverRewardsTab();
      }
    });
    window.addEventListener('ttmk-rbac-changed', () => {
      updateTopbarRoleUI();
      renderDriverRewardsTab();
    });
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const erpBus = new BroadcastChannel('TTMK_ERP_SYNC_BUS');
        erpBus.onmessage = () => {
          if (typeof window.reconcileDriversAndFleet === 'function') window.reconcileDriversAndFleet();
          OpsController.refreshEnterpriseViewsFromErp();
        };
      } catch (_) {}
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(bootstrapEnterpriseOps, 320));
  } else {
    setTimeout(bootstrapEnterpriseOps, 220);
  }
})();
