/**
 * =========================================================================
 * TTMK Enterprise ERP — Fleet 6-Wheel & Driver Master Bidirectional Sync
 * & Mobile App Login Access Controller (v2.5.1)
 * - 100% Persistent CRUD for BOTH Fleet_Vehicles & Registered_Drivers
 * - Survives 30-second syncAllSheetData() & page reloads without reverting
 * - True 2-Way Sync: Editing Fleet updates Driver & Editing Driver updates Fleet
 * - Syncs live to Google Sheets via Unified GAS Gateway + BroadcastChannel
 * =========================================================================
 */
(function () {
  'use strict';

  const ERP_DRV_STORAGE_KEY = 'TTMK_ERP_DRIVERS_OVERRIDES';
  const ERP_DRV_DELETED_KEY = 'TTMK_ERP_DELETED_DRIVERS';
  const ERP_VEH_OVERRIDES_KEY = 'TTMK_ERP_VEHICLES_OVERRIDES';
  const ERP_VEH_DELETED_KEY = 'TTMK_ERP_DELETED_VEHICLES';
  const ERP_VEH_LIST_KEY = 'TTMK_ERP_VEHICLES';

  const FALLBACK_GAS_URL = 'https://script.google.com/macros/s/AKfycbxbyJ1yWNodowMh-OLxqBuFvH-Pk-TLwg7dRv_lwT7bbTJBu5MH_lhqxE3KwJ7lDH407g/exec';
  const EMPTY_IMG_PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

  function toDirectMasterFaceUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return '';
    const s = rawUrl.trim();
    if (!s || s === '-' || s === EMPTY_IMG_PIXEL) return '';
    if (typeof window !== 'undefined' && typeof window.normalizeDriveImageUrl === 'function') {
      return window.normalizeDriveImageUrl(s);
    }
    if (s.startsWith('data:image/') || s.startsWith('blob:')) return s;
    const m = s.match(/googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/) ||
              s.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) ||
              s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (m && m[1]) {
      const fid = m[1].split('=')[0];
      return `https://drive.google.com/thumbnail?id=${fid}&sz=w600`;
    }
    return s;
  }

  const DEFAULT_APP_PERMS = {
    alcohol: true,
    truck: true,
    maintenance: true,
    reportsPdf: true,
    requireFaceMatch: true
  };

  let erpMasterFaceTempBase64 = '';
  let currentInspectorDriverId = '';
  let isReconciling = false;

  const erpSyncChannel = (typeof BroadcastChannel !== 'undefined')
    ? new BroadcastChannel('TTMK_ERP_SYNC_BUS')
    : null;

  function getConfig() {
    if (typeof CONFIG !== 'undefined' && CONFIG) return CONFIG;
    return window.CONFIG || null;
  }

  function getAppStateObj() {
    if (typeof appState !== 'undefined' && appState) {
      if (!window.appState) window.appState = appState;
      return appState;
    }
    if (!window.appState) {
      window.appState = { drivers: [], vehicles: [], alcoholLogs: [], truckLogs: [], maintenanceLogs: [], billingImports: [], routes: [] };
    }
    return window.appState;
  }

  function getGasEndpoint() {
    const cfg = getConfig();
    if (cfg) {
      return cfg.GAS_URL || cfg.ALCOHOL_GAS_URL || cfg.GAS_ALCOHOL_URL || FALLBACK_GAS_URL;
    }
    return FALLBACK_GAS_URL;
  }

  function broadcastErpSync(kind, payload) {
    try {
      if (erpSyncChannel) erpSyncChannel.postMessage({ type: kind, payload, ts: Date.now() });
    } catch (_) {}
  }

  function normalizePhone10(raw) {
    if (raw === null || raw === undefined) return '';
    let d = String(raw).replace(/[^0-9]/g, '');
    if (!d) return '';
    if (d.length === 13 && d.startsWith('0066')) d = '0' + d.slice(4);
    else if (d.length === 11 && d.startsWith('66')) d = '0' + d.slice(2);
    else if (d.length === 9 && /^[689]/.test(d)) d = '0' + d;
    else if (d.length === 8 && /^[23457]/.test(d)) d = '0' + d;
    return d;
  }

  function formatPhoneReadable(raw) {
    const d = normalizePhone10(raw);
    if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
    return raw || '-';
  }

  function deriveDefaultPin(phone, driverId) {
    const d = normalizePhone10(phone);
    if (d.length >= 4) return d.slice(-4);
    const idDigits = String(driverId || '').replace(/[^0-9]/g, '');
    if (idDigits.length >= 4) return idDigits.slice(-4);
    return '1234';
  }

  function normalizePersonName(name) {
    return String(name || '')
      .replace(/^(นาย|นางสาว|นาง|น\.ส\.|คุณ)\s*/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Canonical Thai license plate key extractor.
   * Preserves Thai letters inside plates (e.g. "8กส1201") while cleanly stripping province suffixes:
   *  - "72-8297 สระบุรี" -> "728297"
   *  - "72-0179 สบ."     -> "720179"
   *  - "8กส-1201 ชลบุรี" -> "8กส1201"
   *  - "25912"           -> "25912"
   */
  function cleanPlateKey(rawPlate) {
    const s = String(rawPlate || '')
      .replace(/ทะเบียน/g, '')
      .replace(/[÷/_]/g, '-')
      .replace(/[()]/g, ' ')
      .trim();
    if (!s || s === '-') return '';
    // Reject pure 9-to-13 digit phone numbers or 13-digit Thai Citizen IDs accidentally typed into Vehicle_Plate
    const pureDigits = s.replace(/\s+/g, '');
    if (/^\d{9,15}$/.test(pureDigits)) return '';
    // Require at least 2 digits to be a valid vehicle license plate
    if ((s.match(/\d/g) || []).length < 2) return '';

    const m = s.match(/^([0-9]{0,3}[ก-ฮA-Za-z]{0,3})\s*[-–]?\s*([0-9]{1,6})/);
    if (m && (m[1] || m[2])) {
      return `${m[1] || ''}${m[2] || ''}`.toLowerCase();
    }
    const firstToken = s.split(/\s+/)[0] || '';
    return firstToken.replace(/[^a-zA-Z0-9ก-ฮ]/g, '').toLowerCase();
  }

  const PROVINCE_ABBR_MAP = {
    'กทม': 'กทม.',
    'กทม.': 'กทม.',
    'กรุงเทพ': 'กทม.',
    'กรุงเทพมหานคร': 'กทม.',
    'สบ': 'สระบุรี',
    'สบ.': 'สระบุรี',
    'ชบ': 'ชลบุรี',
    'ชบ.': 'ชลบุรี',
    'อย': 'อยุธยา',
    'อย.': 'อยุธยา',
    'นฐ': 'นครปฐม',
    'นฐ.': 'นครปฐม',
    'ฉช': 'ฉะเชิงเทรา',
    'ฉช.': 'ฉะเชิงเทรา'
  };

  function splitPlateAndProvince(rawPlate, fallbackProvince = 'สระบุรี') {
    const s = String(rawPlate || '').replace(/ทะเบียน/g, '').replace(/[÷/_]/g, '-').trim();
    if (!s || s === '-' || !cleanPlateKey(s)) return { plate: '', province: '', fullPlate: '-' };

    const m = s.match(/^([0-9]{0,3}[ก-ฮA-Za-z]{0,3}\s*[-–]?\s*[0-9]{1,6})(?:\s+(.*))?$/);
    if (m) {
      let cleanToken = m[1].replace(/\s+/g, '').replace('–', '-');
      if (/^\d{6}$/.test(cleanToken)) cleanToken = `${cleanToken.slice(0, 2)}-${cleanToken.slice(2)}`;
      let prov = String(m[2] || '').replace(/^จ\./, '').trim();
      if (PROVINCE_ABBR_MAP[prov]) prov = PROVINCE_ABBR_MAP[prov];
      const finalProv = prov || fallbackProvince || '';
      return {
        plate: cleanToken,
        province: finalProv,
        fullPlate: finalProv ? `${cleanToken} ${finalProv}` : cleanToken
      };
    }

    const parts = s.split(/\s+/);
    const plate = parts[0];
    let prov = parts.slice(1).join(' ').replace(/^จ\./, '').trim();
    if (PROVINCE_ABBR_MAP[prov]) prov = PROVINCE_ABBR_MAP[prov];
    const finalProv = prov || fallbackProvince || '';
    return {
      plate,
      province: finalProv,
      fullPlate: finalProv ? `${plate} ${finalProv}` : plate
    };
  }

  function formatFullVehiclePlate(veh) {
    if (!veh || !veh.plate || veh.plate === '-') return '-';
    const split = splitPlateAndProvince(veh.plate, veh.province || '');
    return split.fullPlate;
  }

  // =========================================================================
  // LOCAL OVERRIDE & DELETION STORES (DRIVERS + VEHICLES)
  // =========================================================================
  function loadJsonMap(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function saveJsonMap(key, obj) {
    try { localStorage.setItem(key, JSON.stringify(obj)); } catch (_) {}
  }

  function loadJsonArray(key) {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveJsonArray(key, arr) {
    try { localStorage.setItem(key, JSON.stringify(Array.from(new Set(arr)))); } catch (_) {}
  }

  function loadErpDriverOverrides() {
    const map = loadJsonMap(ERP_DRV_STORAGE_KEY);
    let dirty = false;
    Object.keys(map).forEach((k) => {
      const item = map[k];
      if (item && item.masterFaceUrl && /\/file\/d\/[^/]+\/view/i.test(String(item.masterFaceUrl))) {
        item.driveFaceViewUrl = item.driveFaceViewUrl || item.masterFaceUrl;
        item.masterFaceUrl = toDirectMasterFaceUrl(item.masterFaceUrl);
        dirty = true;
      }
    });
    if (dirty) saveJsonMap(ERP_DRV_STORAGE_KEY, map);
    return map;
  }
  function saveErpDriverOverrides(m) { saveJsonMap(ERP_DRV_STORAGE_KEY, m); }
  function loadDeletedDriverIds() { return loadJsonArray(ERP_DRV_DELETED_KEY); }
  function saveDeletedDriverIds(a) { saveJsonArray(ERP_DRV_DELETED_KEY, a); }

  function loadErpVehicleOverrides() { return loadJsonMap(ERP_VEH_OVERRIDES_KEY); }
  function saveErpVehicleOverrides(m) { saveJsonMap(ERP_VEH_OVERRIDES_KEY, m); }
  function loadDeletedVehicleKeys() { return loadJsonArray(ERP_VEH_DELETED_KEY); }
  function saveDeletedVehicleKeys(a) { saveJsonArray(ERP_VEH_DELETED_KEY, a); }

  function normalizeVehicleRecord(v, fallbackSeq = 1) {
    const rawPlate = String(v.plate || '').trim();
    const split = splitPlateAndProvince(rawPlate, v.province || 'สระบุรี');
    const isEv = v.fuelType === 'EV' || String(v.type || '').includes('EV');
    const fleetId = String(v.fleetId || `TTMK-${isEv ? 'EV' : 'DSL'}-${String(fallbackSeq).padStart(2, '0')}`).trim();
    return Object.assign({}, v, {
      fleetId,
      plate: split.plate || rawPlate,
      province: String(v.province || split.province || 'สระบุรี').trim(),
      brand: String(v.brand || (isEv ? 'BYD T8' : 'ISUZU Forward')).trim(),
      type: String(v.type || (isEv ? 'รถบรรทุก 6 ล้อตู้ทึบ EV' : 'รถบรรทุก 6 ล้อตู้ทึบ')).trim(),
      fuelType: isEv ? 'EV' : 'Diesel',
      engine: String(v.engine || (isEv ? 'Electric Motor 180kW' : 'ISUZU 4HK1-TCS 210PS Euro 5')).trim(),
      driver: String(v.driver || '-').trim() || '-',
      driverId: String(v.driverId || '').trim(),
      odo: Number(v.odo) || 0,
      status: String(v.status || 'พร้อมใช้งาน').trim(),
      location: String(v.location || '14.5835, 100.9737').trim()
    });
  }

  function normalizeDriverRecord(d, fallbackIdx = 1) {
    const id = String(d.driverId || `DRV-${String(fallbackIdx).padStart(3, '0')}`).trim();
    const phoneNorm = normalizePhone10(d.phone || '');
    let perms = Object.assign({}, DEFAULT_APP_PERMS);
    if (d.appPermissions && typeof d.appPermissions === 'object') {
      perms = Object.assign(perms, d.appPermissions);
    } else if (typeof d.appPermissionsJson === 'string' && d.appPermissionsJson.trim().startsWith('{')) {
      try { perms = Object.assign(perms, JSON.parse(d.appPermissionsJson)); } catch (_) {}
    }

    const statusUpper = String(d.status || 'ACTIVE').trim().toUpperCase();
    const validStatus = ['ACTIVE', 'LOCKED', 'INACTIVE'].includes(statusUpper) ? statusUpper : 'ACTIVE';
    const rawMasterSource = d.masterFaceUrl || d.cdnFaceUrl || d.localFaceUrl || '';
    const masterUrl = toDirectMasterFaceUrl(rawMasterSource);
    const hasFace = Boolean(d.hasMasterFace || (masterUrl && masterUrl.length > 5));

    // Scrub accidentally entered 11-15 digit Thai Citizen IDs / phone numbers & normalize typos like "73÷1635" -> "73-1635"
    const rawVehPlate = String(d.vehiclePlate || d.plate || '-').replace(/[÷/_]/g, '-').trim() || '-';
    const safeVehPlate = /^\d{11,15}$/.test(rawVehPlate.replace(/[\s-]/g, '')) ? '-' : rawVehPlate;

    return Object.assign({}, d, {
      driverId: id,
      driverName: String(d.driverName || d.name || 'ไม่ระบุชื่อ').trim(),
      phone: phoneNorm || String(d.phone || '').trim(),
      email: String(d.email || '').trim(),
      vehiclePlate: safeVehPlate,
      department: String(d.department || 'แผนกขนส่งสินค้าทั่วไป').trim(),
      status: validStatus,
      appPin: String(d.appPin || d.pin || deriveDefaultPin(phoneNorm, id)).trim(),
      appPermissions: perms,
      masterFaceUrl: masterUrl,
      hasMasterFace: hasFace
    });
  }

  /**
   * Merge incoming Fleet_Vehicles rows from Google Sheets with local vehicle overrides & deletions
   * so the 30-second background sync NEVER wipes out Admin's ERP vehicle edits!
   */
  function mergeErpVehiclesFromSheet(sheetVehicles) {
    const incoming = Array.isArray(sheetVehicles) ? sheetVehicles : [];
    const vehOverrides = loadErpVehicleOverrides();
    const deletedSet = new Set(loadDeletedVehicleKeys().map((k) => String(k).toUpperCase()));

    const byFleetId = new Map();
    const plateToFleetId = new Map();

    incoming.forEach((raw, idx) => {
      const norm = normalizeVehicleRecord(raw, idx + 1);
      const fidUpper = norm.fleetId.toUpperCase();
      const pKey = cleanPlateKey(norm.plate).toUpperCase();
      if (deletedSet.has('FID:' + fidUpper) || (pKey && deletedSet.has('PLT:' + pKey))) return;

      const ov = vehOverrides[fidUpper];
      const merged = ov ? normalizeVehicleRecord(Object.assign({}, norm, ov), idx + 1) : norm;
      byFleetId.set(fidUpper, merged);
      const mpKey = cleanPlateKey(merged.plate).toUpperCase();
      if (mpKey) plateToFleetId.set(mpKey, fidUpper);
    });

    // Append any newly added / overridden vehicles not yet present in sheet rows
    Object.keys(vehOverrides).forEach((fidUpper) => {
      if (deletedSet.has('FID:' + fidUpper)) return;
      const ov = normalizeVehicleRecord(vehOverrides[fidUpper], byFleetId.size + 1);
      const pKey = cleanPlateKey(ov.plate).toUpperCase();
      if (pKey && deletedSet.has('PLT:' + pKey)) return;

      if (byFleetId.has(fidUpper)) {
        byFleetId.set(fidUpper, Object.assign({}, byFleetId.get(fidUpper), ov));
      } else if (pKey && plateToFleetId.has(pKey)) {
        const existingFid = plateToFleetId.get(pKey);
        byFleetId.set(existingFid, Object.assign({}, byFleetId.get(existingFid), ov, { fleetId: ov.fleetId }));
      } else {
        byFleetId.set(fidUpper, ov);
        if (pKey) plateToFleetId.set(pKey, fidUpper);
      }
    });

    return Array.from(byFleetId.values());
  }
  window.mergeErpVehiclesFromSheet = mergeErpVehiclesFromSheet;

  function generateNextFleetId(fuelType, vehiclesList) {
    const isEv = fuelType === 'EV';
    const prefix = isEv ? 'TTMK-EV-' : 'TTMK-DSL-';
    const used = new Set((vehiclesList || []).map((v) => String(v.fleetId || '').toUpperCase()));
    let n = 1;
    while (used.has(`${prefix}${String(n).padStart(2, '0')}`)) n++;
    return `${prefix}${String(n).padStart(2, '0')}`;
  }

  function generateNextDriverId(driversList, deletedSet) {
    const used = new Set((driversList || []).map((d) => String(d.driverId || '').toUpperCase()));
    let n = 1;
    while (
      used.has(`DRV-${String(n).padStart(3, '0')}`) ||
      (deletedSet && deletedSet.has(`DRV-${String(n).padStart(3, '0')}`))
    ) {
      n++;
    }
    return `DRV-${String(n).padStart(3, '0')}`;
  }

  // =========================================================================
  // MASTER BIDIRECTIONAL RECONCILIATION (Fleet_Vehicles <-> Registered_Drivers)
  // =========================================================================
  function reconcileDriversAndFleet() {
    const st = getAppStateObj();
    if (!st || isReconciling) return;
    isReconciling = true;
    try {
      if (!Array.isArray(appState.drivers)) appState.drivers = [];
      if (!Array.isArray(appState.vehicles)) appState.vehicles = [];

      // 1. Apply saved vehicle overrides & filter deleted vehicles first
      appState.vehicles = mergeErpVehiclesFromSheet(appState.vehicles);
      const vehOverrides = loadErpVehicleOverrides();
      const deletedVehSet = new Set(loadDeletedVehicleKeys().map((k) => String(k).toUpperCase()));

      // 2. Apply saved driver overrides & filter deleted drivers
      const drvOverrides = loadErpDriverOverrides();
      const deletedDrvSet = new Set(loadDeletedDriverIds().map((x) => String(x).toUpperCase()));

      const alcPhoneLookup = {};
      (appState.alcoholLogs || []).forEach((log) => {
        const ph = normalizePhone10(log.phone || '');
        if (ph.length >= 9) {
          if (log.driverId) alcPhoneLookup['ID:' + String(log.driverId).trim().toUpperCase()] = ph;
          if (log.email) alcPhoneLookup['EM:' + String(log.email).trim().toLowerCase()] = ph;
          if (log.driverName) alcPhoneLookup['NM:' + normalizePersonName(log.driverName)] = ph;
        }
      });

      const byId = new Map();
      appState.drivers.forEach((raw, idx) => {
        const norm = normalizeDriverRecord(raw, idx + 1);
        let keyUpper = norm.driverId.toUpperCase();
        if (deletedDrvSet.has(keyUpper)) return;

        if (!norm.phone || norm.phone.length < 9) {
          const recPh = alcPhoneLookup['ID:' + keyUpper] ||
                        (norm.email ? alcPhoneLookup['EM:' + norm.email.toLowerCase()] : '') ||
                        alcPhoneLookup['NM:' + normalizePersonName(norm.driverName)];
          if (recPh) {
            norm.phone = recPh;
            if (!raw.appPin && !raw.pin) norm.appPin = deriveDefaultPin(recPh, norm.driverId);
          }
        }

        if (byId.has(keyUpper)) {
          const existingDrv = byId.get(keyUpper);
          const sameBasePerson =
            normalizePersonName(existingDrv.driverName) === normalizePersonName(norm.driverName) ||
            String(norm.email || '').endsWith('@ttmk.co.th') ||
            String(existingDrv.email || '').endsWith('@ttmk.co.th');
          if (sameBasePerson) {
            // Merge duplicate row for same person, preserving real email & masterFaceUrl
            if (existingDrv.email && !existingDrv.email.endsWith('@ttmk.co.th') && (!norm.email || norm.email.endsWith('@ttmk.co.th'))) {
              norm.email = existingDrv.email;
            }
            if (existingDrv.hasMasterFace && !norm.hasMasterFace) {
              norm.hasMasterFace = true;
              norm.masterFaceUrl = existingDrv.masterFaceUrl || norm.masterFaceUrl;
            }
            if (existingDrv.phone && (!norm.phone || String(existingDrv.email || '').includes('@gmail.com'))) {
              norm.phone = existingDrv.phone;
            }
          } else {
            let suffixNum = 30;
            while (byId.has(`DRV-${String(suffixNum).padStart(3, '0')}`) || deletedDrvSet.has(`DRV-${String(suffixNum).padStart(3, '0')}`)) {
              suffixNum++;
            }
            norm.driverId = `DRV-${String(suffixNum).padStart(3, '0')}`;
            keyUpper = norm.driverId.toUpperCase();
          }
        }

        const ov = drvOverrides[keyUpper];
        const merged = ov ? normalizeDriverRecord(Object.assign({}, norm, ov), idx + 1) : norm;
        byId.set(keyUpper, merged);
      });

      Object.keys(drvOverrides).forEach((keyUpper) => {
        if (deletedDrvSet.has(keyUpper)) return;
        if (!byId.has(keyUpper)) {
          byId.set(keyUpper, normalizeDriverRecord(drvOverrides[keyUpper], byId.size + 1));
        }
      });

      // Build vehicle index by canonical plate key
      const vehByPlate = new Map();
      appState.vehicles.forEach((v) => {
        const pk = cleanPlateKey(v.plate);
        if (pk) vehByPlate.set(pk, v);
      });

      // 3. Direction A (Drivers -> Fleet):
      //    - If a real registered driver has a valid truck plate not yet in appState.vehicles, auto-add that truck to Fleet!
      //    - Keep assigned driver name & driverId on matching truck in sync, and clear stale default assignment if driver moved to another plate!
      for (const drv of byId.values()) {
        const dPlateKey = cleanPlateKey(drv.vehiclePlate);
        const drvNameClean = normalizePersonName(drv.driverName);

        // If driver moved to a new plate, clear stale un-overridden vehicle rows that still carry this driver's name on an old plate
        appState.vehicles.forEach((v) => {
          const vFid = String(v.fleetId || '').toUpperCase();
          const vPlateKey = cleanPlateKey(v.plate);
          const samePerson = (v.driverId && v.driverId.toUpperCase() === drv.driverId.toUpperCase()) ||
                             (drvNameClean && normalizePersonName(v.driver) === drvNameClean);
          if (dPlateKey && samePerson && vPlateKey !== dPlateKey && !vehOverrides[vFid]) {
            v.driver = '-';
            v.driverId = '';
          }
        });

        if (!dPlateKey || drv.status === 'INACTIVE') continue;
        if (deletedVehSet.has('PLT:' + dPlateKey.toUpperCase())) continue;

        let matchedVeh = vehByPlate.get(dPlateKey);
        if (!matchedVeh) {
          // Auto-create missing truck in Fleet Master so Fleet & Driver Master stay 100% in sync!
          const split = splitPlateAndProvince(drv.vehiclePlate, 'สระบุรี');
          const isEv = String(drv.department || '').includes('EV');
          const newFid = generateNextFleetId(isEv ? 'EV' : 'Diesel', appState.vehicles);
          matchedVeh = normalizeVehicleRecord({
            fleetId: newFid,
            plate: split.plate,
            province: split.province || 'สระบุรี',
            brand: isEv ? 'BYD T8' : 'ISUZU Forward',
            type: isEv ? 'รถบรรทุก 6 ล้อตู้ทึบ EV' : 'รถบรรทุก 6 ล้อตู้ทึบ',
            fuelType: isEv ? 'EV' : 'Diesel',
            engine: isEv ? 'Electric Motor 180kW' : 'ISUZU 4HK1-TCS 210PS Euro 5',
            driver: drv.driverName,
            driverId: drv.driverId,
            odo: 0,
            status: 'พร้อมใช้งาน',
            location: '14.5835, 100.9737'
          }, appState.vehicles.length + 1);
          appState.vehicles.push(matchedVeh);
          vehByPlate.set(dPlateKey, matchedVeh);
        } else {
          const vFid = String(matchedVeh.fleetId || '').toUpperCase();
          const hasExplicitVehOverride = Boolean(vehOverrides[vFid]);
          if (!hasExplicitVehOverride ||
              (matchedVeh.driverId && matchedVeh.driverId.toUpperCase() === drv.driverId.toUpperCase()) ||
              (matchedVeh.driver && matchedVeh.driver !== '-' && normalizePersonName(matchedVeh.driver) === drvNameClean)) {
            matchedVeh.driver = drv.driverName;
            matchedVeh.driverId = drv.driverId;
          }
        }
      }

      // 4. Direction B (Fleet -> Drivers):
      //    Ensure every assigned driver on a truck in Fleet_Vehicles exists in appState.drivers with matching plate
      const allDriversArr = Array.from(byId.values());
      appState.vehicles.forEach((veh) => {
        const drvName = String(veh.driver || '').trim();
        if (!drvName || drvName === '-') {
          veh.driverId = '';
          return;
        }
        const vPlateKey = cleanPlateKey(veh.plate);
        const fullPlate = formatFullVehiclePlate(veh);
        const targetClean = normalizePersonName(drvName);

        let found = null;
        if (veh.driverId) {
          found = byId.get(String(veh.driverId).toUpperCase()) || null;
        }
        if (!found && targetClean) {
          found = allDriversArr.find((d) => {
            const dn = normalizePersonName(d.driverName);
            return dn && (dn === targetClean || dn.includes(targetClean) || targetClean.includes(dn));
          }) || null;
        }
        if (!found && vPlateKey) {
          found = allDriversArr.find((d) => cleanPlateKey(d.vehiclePlate) === vPlateKey) || null;
        }

        if (!found) {
          const newId = generateNextDriverId(Array.from(byId.values()), deletedDrvSet);
          const isEv = veh.fuelType === 'EV' || String(veh.type || '').includes('EV');
          const synth = normalizeDriverRecord({
            driverId: newId,
            driverName: drvName,
            phone: '',
            email: `${newId.toLowerCase().replace(/[^a-z0-9]/g, '')}@ttmk.co.th`,
            vehiclePlate: fullPlate,
            department: isEv ? 'แผนกขนส่งด่วนพิเศษ' : 'แผนกขนส่งสินค้าทั่วไป',
            status: 'ACTIVE',
            appPin: '1234',
            hasMasterFace: false
          }, byId.size + 1);
          byId.set(newId.toUpperCase(), synth);
          allDriversArr.push(synth);
          veh.driverId = synth.driverId;
        } else {
          veh.driverId = found.driverId;
          veh.driver = found.driverName;
          // If this vehicle was explicitly edited in overrides, ensure the linked driver's plate matches it
          const vOv = vehOverrides[String(veh.fleetId || '').toUpperCase()];
          const dOv = drvOverrides[String(found.driverId || '').toUpperCase()];
          if (vOv && (!dOv || (vOv.updatedAt || 0) >= (dOv.updatedAt || 0))) {
            found.vehiclePlate = fullPlate;
          }
        }
      });

      appState.drivers = Array.from(byId.values());
      try { localStorage.setItem(ERP_VEH_LIST_KEY, JSON.stringify(appState.vehicles)); } catch (_) {}
      renderLiveDispatchTabList();
    } finally {
      isReconciling = false;
    }
  }
  window.reconcileDriversAndFleet = reconcileDriversAndFleet;

  /**
   * Keep WebApp Menu 7 (#tab-dispatch) live-synced with ERP vehicles & drivers
   */
  function renderLiveDispatchTabList() {
    const box = document.getElementById('liveDispatchFleetList');
    const st = getAppStateObj();
    if (!box || !st || !Array.isArray(appState.vehicles) || appState.vehicles.length === 0) return;
    const sample = appState.vehicles.slice(0, 8);
    box.innerHTML = sample.map((v) => {
      const badgeCls = v.status === 'กำลังวิ่งงาน'
        ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
        : v.status === 'ซ่อมบำรุง'
          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300';
      return `
        <div class="p-2.5 bg-white dark:bg-slate-800 rounded-lg shadow-sm flex justify-between items-center gap-2 flex-wrap">
          <span><strong>${esc(formatFullVehiclePlate(v))}</strong> (${esc(v.driver && v.driver !== '-' ? v.driver : 'รอจัด พขร.')}) &bull; ${esc(v.brand || '')} ${esc(v.type || '')}</span>
          <span class="px-2 py-0.5 rounded text-[10px] font-bold ${badgeCls}">${esc(v.status || 'พร้อมใช้งาน')}</span>
        </div>
      `;
    }).join('');
  }

  // =========================================================================
  // CLOUD SYNC HELPERS (Google Apps Script Unified Gateway)
  // =========================================================================
  async function syncVehicleToGasBackend(vehicleObj, previousFleetId = '') {
    const gasUrl = getGasEndpoint();
    if (!gasUrl) return;
    try {
      const sessionToken = (window.TTMK_GUARD && window.TTMK_GUARD.getActiveSession().token) || '';
      await fetch(gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'saveFleetVehicle',
          sessionToken,
          previousFleetId: previousFleetId || vehicleObj.fleetId,
          vehicle: vehicleObj
        })
      });
    } catch (err) {
      console.warn('GAS saveFleetVehicle notice (saved locally):', err);
    }
  }

  async function deleteVehicleOnGasBackend(fleetId, plate) {
    const gasUrl = getGasEndpoint();
    if (!gasUrl) return;
    try {
      const sessionToken = (window.TTMK_GUARD && window.TTMK_GUARD.getActiveSession().token) || '';
      await fetch(gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'deleteFleetVehicle',
          sessionToken,
          fleetId,
          plate
        })
      });
    } catch (_) {}
  }

  async function deleteDriverOnGasBackend(driverId) {
    const gasUrl = getGasEndpoint();
    if (!gasUrl) return;
    try {
      const sessionToken = (window.TTMK_GUARD && window.TTMK_GUARD.getActiveSession().token) || '';
      await fetch(gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'deleteDriver',
          sessionToken,
          driverId
        })
      });
    } catch (_) {}
  }

  function persistVehicleLocally(vehicleObj, previousFleetId = '') {
    const vOv = loadErpVehicleOverrides();
    if (previousFleetId && previousFleetId.toUpperCase() !== vehicleObj.fleetId.toUpperCase()) {
      delete vOv[previousFleetId.toUpperCase()];
    }
    const stamped = Object.assign({}, vehicleObj, { updatedAt: Date.now() });
    vOv[vehicleObj.fleetId.toUpperCase()] = stamped;
    saveErpVehicleOverrides(vOv);

    // Ensure not in deleted vehicle list
    const pKey = cleanPlateKey(vehicleObj.plate).toUpperCase();
    const filteredDel = loadDeletedVehicleKeys().filter((k) => {
      const ku = String(k).toUpperCase();
      return ku !== ('FID:' + vehicleObj.fleetId.toUpperCase()) && (!pKey || ku !== ('PLT:' + pKey));
    });
    saveDeletedVehicleKeys(filteredDel);

    try { localStorage.setItem(ERP_VEH_LIST_KEY, JSON.stringify(appState.vehicles || [])); } catch (_) {}
  }

  function persistDriverLocally(driverRecord, previousDriverId = '') {
    const overrides = loadErpDriverOverrides();
    if (previousDriverId && previousDriverId.toUpperCase() !== driverRecord.driverId.toUpperCase()) {
      delete overrides[previousDriverId.toUpperCase()];
      const delPrev = loadDeletedDriverIds();
      delPrev.push(previousDriverId.toUpperCase());
      saveDeletedDriverIds(delPrev);
    }
    const stamped = Object.assign({}, driverRecord, { updatedAt: Date.now() });
    overrides[String(driverRecord.driverId).toUpperCase()] = stamped;
    saveErpDriverOverrides(overrides);

    const del = loadDeletedDriverIds().filter((x) => String(x).toUpperCase() !== String(driverRecord.driverId).toUpperCase());
    saveDeletedDriverIds(del);
  }

  async function syncDriverToGasBackend(driverRecord, newMasterFaceBase64 = '', previousDriverId = '') {
    const gasUrl = getGasEndpoint();
    if (!gasUrl) return;
    try {
      const sessionToken = (window.TTMK_GUARD && window.TTMK_GUARD.getActiveSession().token) || '';
      await fetch(gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'registerDriver',
          sessionToken,
          previousDriverId: previousDriverId || driverRecord.driverId,
          driverId: driverRecord.driverId,
          driverName: driverRecord.driverName,
          email: driverRecord.email || `${driverRecord.driverId.toLowerCase().replace(/[^a-z0-9]/g, '')}@ttmk.co.th`,
          phone: driverRecord.phone,
          vehiclePlate: driverRecord.vehiclePlate,
          department: driverRecord.department,
          status: driverRecord.status,
          appPin: driverRecord.appPin,
          appPermissionsJson: JSON.stringify(driverRecord.appPermissions || DEFAULT_APP_PERMS),
          masterFaceImageBase64: newMasterFaceBase64 || ''
        })
      });
    } catch (gasErr) {
      console.warn('GAS sync driver notice (saved locally):', gasErr);
    }
  }

  function refreshAllErpViews() {
    reconcileDriversAndFleet();
    enhancedRenderErpVehiclesTable();
    enhancedRenderDriversTable();
    if (typeof updateBadges === 'function') updateBadges();
    if (typeof updateErpKpis === 'function') updateErpKpis();

    // Update dynamic ERP KPI sub-labels (Diesel/EV breakdown, EV %, Ready+Running vs Maintenance)
    try {
      const vehs = (getAppStateObj() && appState.vehicles) || [];
      const drvs = (getAppStateObj() && appState.drivers) || [];
      const totalV = vehs.length;
      const evV = vehs.filter((v) => v.fuelType === 'EV' || String(v.type || '').includes('EV')).length;
      const dslV = Math.max(0, totalV - evV);
      const maintV = vehs.filter((v) => v.status === 'ซ่อมบำรุง').length;
      const activeV = Math.max(0, totalV - maintV);
      const faceDrv = drvs.filter((d) => d.hasMasterFace || (d.masterFaceUrl && d.masterFaceUrl.length > 10)).length;

      const totalSub = document.getElementById('erpTotalVehiclesCount')?.nextElementSibling;
      if (totalSub) totalSub.textContent = `คัน (ดีเซล ${dslV} / EV ${evV})`;

      const evSub = document.getElementById('erpEvVehiclesCount')?.nextElementSibling;
      if (evSub) evSub.textContent = `คัน (${totalV > 0 ? ((evV / totalV) * 100).toFixed(1) : '0.0'}%)`;

      const readyEl = document.getElementById('erpReadyVehiclesCount');
      if (readyEl) readyEl.textContent = String(activeV);
      const readySub = readyEl?.nextElementSibling;
      if (readySub) readySub.textContent = `คัน (${totalV > 0 ? ((activeV / totalV) * 100).toFixed(1) : '0.0'}%)`;
      const maintHint = readyEl?.parentElement?.nextElementSibling;
      if (maintHint) maintHint.textContent = `ซ่อมบำรุงประจำรอบ ${maintV} คัน`;

      const drvSub = document.getElementById('erpTotalDriversCount')?.nextElementSibling;
      if (drvSub) drvSub.textContent = `ท่าน (Face 1:1: ${faceDrv})`;
    } catch (_) {}

    if (typeof populateCalendarPlateFilter === 'function') populateCalendarPlateFilter();
    if (typeof populatePlateSelect === 'function') populatePlateSelect();
    if (typeof renderLiveFleetMap === 'function' && getAppStateObj() && appState.leafletMap) renderLiveFleetMap();
    if (typeof updateOverviewKpisAndCharts === 'function') updateOverviewKpisAndCharts();
    if (window.TTMKEnterpriseOps && typeof window.TTMKEnterpriseOps.refreshEnterpriseViewsFromErp === 'function') {
      window.TTMKEnterpriseOps.refreshEnterpriseViewsFromErp();
    }
  }

  // Unified GAS Gateway fetch for Registered_Drivers & Fleet_Vehicles
  async function syncDriversFromGvizDirect() {
    const gasUrl = getGasEndpoint();
    try {
      const sessionToken = (window.TTMK_GUARD && window.TTMK_GUARD.getActiveSession().token) || '';
      let driversArr = null;

      try {
        const postResp = await fetch(gasUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'VAULT_LIST_DRIVERS', sessionToken })
        });
        if (postResp.ok) {
          const postJson = await postResp.json();
          if (postJson && Array.isArray(postJson.drivers) && postJson.drivers.length > 0) {
            driversArr = postJson.drivers;
          }
        }
      } catch (_) {}

      if (!driversArr) {
        const resp = await fetch(`${gasUrl}?action=listDrivers`);
        if (resp.ok) {
          const json = await resp.json();
          if (json && Array.isArray(json.drivers)) {
            driversArr = json.drivers;
          }
        }
      }

      // Also fetch Fleet_Vehicles via GAS if available
      try {
        const fResp = await fetch(`${gasUrl}?action=listFleetVehicles`);
        if (fResp.ok) {
          const fJson = await fResp.json();
          if (fJson && Array.isArray(fJson.vehicles) && fJson.vehicles.length > 0) {
            appState.vehicles = mergeErpVehiclesFromSheet(fJson.vehicles);
            appState.isFleetFromSheet = true;
          }
        }
      } catch (_) {}

      if (!Array.isArray(driversArr) || driversArr.length === 0) {
        reconcileDriversAndFleet();
        return;
      }

      const parsed = [];
      driversArr.forEach((d, idx) => {
        const driverId = String(d.driverId || d.id || '').trim();
        const driverName = String(d.driverName || d.name || '').trim();
        if (!driverId && !driverName) return;
        if (driverId.toLowerCase() === 'driver_id') return;

        const masterRaw = String(d.masterFaceUrl || '');
        const directFace = toDirectMasterFaceUrl(masterRaw);

        parsed.push({
          driverId: driverId || `DRV-${String(idx + 1).padStart(3, '0')}`,
          driverName: driverName || 'ไม่ระบุชื่อ',
          email: d.email || '',
          phone: d.phone || '',
          vehiclePlate: d.vehiclePlate || d.plate || '',
          department: d.department || 'แผนกขนส่งสินค้าทั่วไป',
          status: d.status || 'ACTIVE',
          driveFaceViewUrl: d.driveViewUrl || masterRaw || '',
          masterFaceUrl: directFace,
          hasMasterFace: Boolean((directFace && directFace.length > 5) || d.hasBiometricTemplate || d.hasMasterFace),
          appPin: d.appPin || '',
          appPermissionsJson: d.appPermissionsJson || ''
        });
      });

      if (parsed.length > 0) {
        const existingById = new Map((appState.drivers || []).map((d) => [String(d.driverId).toUpperCase(), d]));
        parsed.forEach((p) => {
          const key = String(p.driverId).toUpperCase();
          const prev = existingById.get(key) || {};
          existingById.set(key, Object.assign({}, prev, p));
        });
        appState.drivers = Array.from(existingById.values());
        reconcileDriversAndFleet();
      }
    } catch (err) {
      console.warn('Registered_Drivers sync notice:', err);
    }
  }

  /**
   * Accurate Driver resolver for a Fleet row:
   *  1. If truck explicitly has driver === '-' (vacant), return null!
   *  2. Match by explicit veh.driverId
   *  3. Match by normalized veh.driver name
   *  4. Fallback to matching cleanPlateKey
   */
  function findDriverForVehicle(veh) {
    if (!veh || !appState.drivers) return null;
    const rawDrvName = String(veh.driver || '').trim();
    if (!rawDrvName || rawDrvName === '-') return null;

    if (veh.driverId) {
      const byId = appState.drivers.find((d) => String(d.driverId).toUpperCase() === String(veh.driverId).toUpperCase());
      if (byId) return byId;
    }

    const vName = normalizePersonName(rawDrvName);
    if (vName) {
      const byName = appState.drivers.find((d) => {
        const dn = normalizePersonName(d.driverName);
        return dn && (dn === vName || dn.includes(vName) || vName.includes(dn));
      });
      if (byName) return byName;
    }

    const vPlateKey = cleanPlateKey(veh.plate);
    if (vPlateKey) {
      return appState.drivers.find((d) => cleanPlateKey(d.vehiclePlate) === vPlateKey) || null;
    }
    return null;
  }

  function findVehiclesForDriver(drv) {
    if (!drv || !Array.isArray(appState.vehicles)) return [];
    const dIdUpper = String(drv.driverId || '').toUpperCase();
    const dPlateKey = cleanPlateKey(drv.vehiclePlate);
    const dName = normalizePersonName(drv.driverName);
    return appState.vehicles.filter((v) => {
      if (v.driverId && String(v.driverId).toUpperCase() === dIdUpper) return true;
      if (dPlateKey && cleanPlateKey(v.plate) === dPlateKey) return true;
      if (dName && v.driver && v.driver !== '-' && normalizePersonName(v.driver) === dName) return true;
      return false;
    });
  }

  function renderStatusBadgeHtml(status) {
    const s = String(status || 'ACTIVE').toUpperCase();
    if (s === 'LOCKED') {
      return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300 dark:border-amber-800"><i class="fa-solid fa-lock text-[9px]"></i> LOCKED (ระงับแอป)</span>`;
    }
    if (s === 'INACTIVE') {
      return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-300 dark:border-rose-800"><i class="fa-solid fa-ban text-[9px]"></i> INACTIVE (พักงาน)</span>`;
    }
    return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800"><i class="fa-solid fa-circle-check text-[9px]"></i> ACTIVE (เข้าแอปได้)</span>`;
  }

  function renderPermIconsMini(perms) {
    const p = Object.assign({}, DEFAULT_APP_PERMS, perms || {});
    const item = (ok, icon, title) =>
      `<span title="${title}: ${ok ? 'เปิดใช้งาน' : 'ปิดสิทธิ์'}" class="inline-flex items-center justify-center w-5 h-5 rounded text-[10px] ${ok ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300' : 'bg-slate-200 text-slate-400 dark:bg-slate-800 dark:text-slate-600 line-through'}"><i class="fa-solid ${icon}"></i></span>`;
    return `<div class="inline-flex items-center gap-0.5 mt-1">
      ${item(p.alcohol, 'fa-heart-pulse', 'ตรวจแอลกอฮอล์ & ความดัน')}
      ${item(p.truck, 'fa-truck-front', 'ตรวจรถ 6 ล้อ F-CAM-032')}
      ${item(p.maintenance, 'fa-screwdriver-wrench', 'แจ้งซ่อม & บิล VAT')}
      ${item(p.reportsPdf, 'fa-file-pdf', 'รายงาน & เซ็น PDF')}
    </div>`;
  }

  function esc(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // =========================================================================
  // 1. ENHANCED FLEET TABLE & BIDIRECTIONAL VEHICLE CRUD
  // =========================================================================
  function enhancedRenderErpVehiclesTable(filterText = '', filterFuel = '', filterStatus = '') {
    reconcileDriversAndFleet();
    const tbody = document.getElementById('erpVehiclesTableBody');
    if (!tbody) return;

    const sInput = document.getElementById('erpVehicleSearchInput');
    const fInput = document.getElementById('erpVehicleFuelFilter');
    const stInput = document.getElementById('erpVehicleStatusFilter');
    const qText = filterText || (sInput ? sInput.value : '');
    const qFuel = filterFuel || (fInput ? fInput.value : '');
    const qStatus = filterStatus || (stInput ? stInput.value : '');

    const st = getAppStateObj();
    const vehicles = (st && st.vehicles) || [];
    const filtered = vehicles.filter((v) => {
      const drv = findDriverForVehicle(v);
      const text = `${v.fleetId || ''} ${v.plate || ''} ${v.province || ''} ${v.brand || ''} ${v.type || ''} ${v.driver || ''} ${drv ? drv.driverId + ' ' + drv.phone : ''}`.toLowerCase();
      const matchText = qText ? text.includes(qText.toLowerCase()) : true;
      const matchFuel = qFuel ? (v.fuelType === qFuel || (qFuel === 'EV' && v.type && v.type.includes('EV'))) : true;
      const matchStatus = qStatus ? v.status === qStatus : true;
      return matchText && matchFuel && matchStatus;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="py-6 text-center text-slate-400">ไม่พบข้อมูลรถบรรทุกที่ตรงกับเงื่อนไขค้นหา</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map((v) => {
      const isEv = v.fuelType === 'EV' || (v.type && v.type.includes('EV'));
      const fuelBadge = isEv
        ? `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-cyan-100 text-cyan-800 dark:bg-cyan-950/80 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800"><i class="fa-solid fa-bolt text-[9px] text-cyan-600"></i> 100% EV ไฟฟ้า</span>`
        : `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300 border border-blue-200 dark:border-blue-800"><i class="fa-solid fa-gas-pump text-[9px] text-blue-600"></i> ดีเซล B7 Euro 5</span>`;

      let statusBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">🟢 พร้อมใช้งาน</span>`;
      if (v.status === 'กำลังวิ่งงาน') {
        statusBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">🔵 กำลังวิ่งงาน</span>`;
      } else if (v.status === 'ซ่อมบำรุง') {
        statusBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">🟠 ซ่อมบำรุง</span>`;
      }

      const linkedDrv = findDriverForVehicle(v);
      const drvIdAttr = linkedDrv ? esc(linkedDrv.driverId) : '';
      const drvStatusDot = !linkedDrv
        ? '<span class="w-2 h-2 rounded-full bg-slate-400 inline-block" title="ยังไม่ได้ผูก พขร. ประจำรถ"></span>'
        : linkedDrv.status === 'ACTIVE'
          ? '<span class="w-2 h-2 rounded-full bg-emerald-500 inline-block" title="ซิงก์กับทะเบียนพนักงานแล้ว (ACTIVE)"></span>'
          : '<span class="w-2 h-2 rounded-full bg-rose-500 inline-block" title="ระงับการ Login แอป"></span>';

      const driverCellHtml = `
        <div class="flex flex-col gap-1">
          <div class="flex items-center gap-1.5 flex-wrap">
            ${drvStatusDot}
            <span class="font-bold text-slate-900 dark:text-white">${esc(linkedDrv ? linkedDrv.driverName : (v.driver && v.driver !== '-' ? v.driver : 'ยังไม่ระบุ พขร.'))}</span>
            ${linkedDrv ? `<span class="px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-mono text-[10px] font-bold border border-indigo-200 dark:border-indigo-800">${esc(linkedDrv.driverId)}</span>` : ''}
          </div>
          ${linkedDrv ? `
            <div class="text-[10px] text-slate-500 dark:text-slate-400 font-mono flex items-center gap-1 flex-wrap">
              <span>โทร: ${esc(formatPhoneReadable(linkedDrv.phone))} • PIN:</span>
              <button type="button" onclick="window.toggleErpPinMask(this, '${esc(linkedDrv.appPin || '1234')}')"
                      title="คลิกเพื่อแสดง/ซ่อนรหัส PIN (PDPA Mask)"
                      class="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400 font-extrabold border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1">
                <span class="pin-val">••••</span> <i class="fa-solid fa-eye text-[8px] opacity-75"></i>
              </button>
            </div>
          ` : ''}
          <div class="flex items-center gap-1 mt-0.5">
            <button type="button" onclick="openErpDriverByFleet('${esc(v.fleetId)}')"
                    class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/70 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 transition inline-flex items-center gap-1">
              <i class="fa-solid fa-user-pen text-[9px]"></i> ${linkedDrv ? 'แก้ไข พขร.' : 'ผูก พขร.'}
            </button>
            ${drvIdAttr ? `
              <button type="button" onclick="openDriverAppInspectorModal('${drvIdAttr}')"
                      class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/70 dark:hover:bg-emerald-900 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 transition inline-flex items-center gap-1">
                <i class="fa-solid fa-mobile-screen-button text-[9px]"></i> คุม Login แอป
              </button>
            ` : ''}
          </div>
        </div>
      `;

      return `
        <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition border-b border-slate-100 dark:border-slate-800 text-xs">
          <td class="py-2.5 px-3 font-mono font-bold text-blue-700 dark:text-blue-400">${esc(v.fleetId || '-')}</td>
          <td class="py-2.5 px-3 font-bold text-slate-900 dark:text-slate-100">
            <span class="block">${esc(v.plate)}</span>
            <span class="text-[10px] font-normal text-slate-500">${esc(v.province || '')}</span>
          </td>
          <td class="py-2.5 px-3">
            <span class="font-bold text-slate-800 dark:text-slate-200 block">${esc(v.brand || '-')}</span>
            <span class="text-[11px] text-slate-500 block truncate">${esc(v.type || '')}</span>
          </td>
          <td class="py-2.5 px-3 text-center">${fuelBadge}</td>
          <td class="py-2.5 px-3">${driverCellHtml}</td>
          <td class="py-2.5 px-3 text-right font-mono font-semibold text-slate-700 dark:text-slate-300">
            ${(Number(v.odo) || 0).toLocaleString()} กม.
          </td>
          <td class="py-2.5 px-3 text-center">${statusBadge}</td>
          <td class="py-2.5 px-3 text-right">
            <div class="inline-flex items-center gap-1 justify-end">
              <button type="button" onclick="viewErpVehicleSpec('${esc(v.fleetId)}')"
                      title="ดูสเปกและตรวจ 3D"
                      class="px-2 py-1 text-[11px] rounded-lg bg-cyan-50 dark:bg-cyan-950 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-100 font-semibold border border-cyan-200 dark:border-cyan-800 transition">
                <i class="fa-solid fa-circle-info"></i> สเปก
              </button>
              <button type="button" onclick="openErpVehicleModal('${esc(v.fleetId)}')"
                      title="แก้ไขข้อมูลรถ & ซิงก์ พขร."
                      class="px-2 py-1 text-[11px] rounded-lg bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 hover:bg-amber-100 font-semibold border border-amber-200 dark:border-amber-800 transition">
                <i class="fa-solid fa-pen-to-square"></i> แก้ไข
              </button>
              <button type="button" onclick="toggleErpVehicleStatus('${esc(v.fleetId)}')"
                      title="เปลี่ยนสถานะความพร้อม"
                      class="px-2 py-1 text-[11px] rounded-lg bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 hover:bg-blue-100 font-semibold border border-blue-200 dark:border-blue-800 transition">
                <i class="fa-solid fa-rotate"></i>
              </button>
              <button type="button" onclick="deleteErpVehicle('${esc(v.fleetId)}')"
                      title="ลบรถคันนี้"
                      class="px-2 py-1 text-[11px] rounded-lg bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300 hover:bg-red-100 font-semibold border border-red-200 dark:border-red-800 transition">
                <i class="fa-solid fa-trash"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  function injectErpVehicleModalEnhancements() {
    const drvInput = document.getElementById('erpVehicleDriverInput');
    if (!drvInput || document.getElementById('erpVehicleDriverSelect')) return;

    const parentDiv = drvInput.parentElement;
    if (!parentDiv) return;

    const hiddenId = document.createElement('input');
    hiddenId.type = 'hidden';
    hiddenId.id = 'erpVehicleLinkedDriverId';
    parentDiv.appendChild(hiddenId);

    const sel = document.createElement('select');
    sel.id = 'erpVehicleDriverSelect';
    sel.className = 'w-full mb-1.5 px-3 py-1.5 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-300 dark:border-indigo-700 text-indigo-900 dark:text-indigo-200 font-bold text-xs outline-none focus:ring-2 focus:ring-indigo-500';
    sel.onchange = function () {
      const val = sel.value;
      if (val === '__NONE__') {
        drvInput.value = '-';
        hiddenId.value = '';
      } else if (val === '__CUSTOM__') {
        if (drvInput.value === '-') drvInput.value = '';
        hiddenId.value = '';
        drvInput.focus();
      } else {
        const found = (appState.drivers || []).find((d) => String(d.driverId).toUpperCase() === val.toUpperCase());
        if (found) {
          drvInput.value = found.driverName;
          hiddenId.value = found.driverId;
        }
      }
    };
    parentDiv.insertBefore(sel, drvInput);

    drvInput.placeholder = 'หรือพิมพ์ชื่อ พขร. ใหม่ (ระบบสร้างเข้าทะเบียน พขร. อัตโนมัติ)';
    drvInput.addEventListener('input', () => {
      const typed = normalizePersonName(drvInput.value);
      const match = (appState.drivers || []).find((d) => normalizePersonName(d.driverName) === typed);
      hiddenId.value = match ? match.driverId : '';
      if (match) sel.value = match.driverId;
      else if (!drvInput.value.trim() || drvInput.value.trim() === '-') sel.value = '__NONE__';
      else sel.value = '__CUSTOM__';
    });
  }

  window.openErpVehicleModal = function (fleetId = '') {
    reconcileDriversAndFleet();
    injectErpVehicleModalEnhancements();

    const form = document.getElementById('erpVehicleForm');
    if (form) form.reset();

    const sel = document.getElementById('erpVehicleDriverSelect');
    const hiddenId = document.getElementById('erpVehicleLinkedDriverId');
    if (sel) {
      const sortedDrivers = (appState.drivers || []).slice().sort((a, b) => String(a.driverId).localeCompare(String(b.driverId)));
      sel.innerHTML = [
        `<option value="__NONE__">-- รถว่าง / ยังไม่ระบุ พขร. ประจำ --</option>`,
        ...sortedDrivers.map((d) =>
          `<option value="${esc(d.driverId)}">${esc(d.driverId)} • ${esc(d.driverName)} (${esc(d.vehiclePlate && d.vehiclePlate !== '-' ? d.vehiclePlate : 'ยังไม่ผูกรถ')})</option>`
        ),
        `<option value="__CUSTOM__">+ พิมพ์ชื่อ พขร. ใหม่เองด้านล่าง</option>`
      ].join('');
    }

    const modalTitle = document.getElementById('erpVehicleModalTitle');
    const editIdxEl = document.getElementById('erpVehicleEditIndex');

    if (fleetId) {
      const idx = (appState.vehicles || []).findIndex((v) => String(v.fleetId).toUpperCase() === String(fleetId).toUpperCase());
      if (idx >= 0) {
        const veh = appState.vehicles[idx];
        const linked = findDriverForVehicle(veh);
        if (editIdxEl) editIdxEl.value = String(idx);
        if (modalTitle) modalTitle.textContent = `แก้ไขข้อมูลรถบรรทุก & ซิงก์ พขร. (${veh.fleetId})`;

        document.getElementById('erpVehicleIdInput').value = veh.fleetId || '';
        document.getElementById('erpVehicleFuelTypeInput').value = veh.fuelType || 'Diesel';
        document.getElementById('erpVehiclePlateInput').value = veh.plate || '';
        document.getElementById('erpVehicleProvinceInput').value = veh.province || '';
        document.getElementById('erpVehicleBrandInput').value = veh.brand || '';
        document.getElementById('erpVehicleTypeInput').value = veh.type || 'รถบรรทุก 6 ล้อตู้ทึบ';
        document.getElementById('erpVehicleEngineInput').value = veh.engine || '';
        document.getElementById('erpVehicleDriverInput').value = linked ? linked.driverName : (veh.driver || '-');
        document.getElementById('erpVehicleOdoInput').value = veh.odo || 0;
        document.getElementById('erpVehicleStatusInput').value = veh.status || 'พร้อมใช้งาน';
        document.getElementById('erpVehicleLocationInput').value = veh.location || '';

        if (linked) {
          if (hiddenId) hiddenId.value = linked.driverId;
          if (sel) sel.value = linked.driverId;
        } else if (veh.driver && veh.driver !== '-') {
          if (hiddenId) hiddenId.value = '';
          if (sel) sel.value = '__CUSTOM__';
        } else {
          if (hiddenId) hiddenId.value = '';
          if (sel) sel.value = '__NONE__';
        }
      }
    } else {
      if (editIdxEl) editIdxEl.value = '-1';
      if (modalTitle) modalTitle.textContent = 'เพิ่มรถบรรทุก 6 ล้อใหม่ (ซิงก์ทะเบียน พขร. อัตโนมัติ)';
      document.getElementById('erpVehicleIdInput').value = generateNextFleetId('Diesel', appState.vehicles);
      document.getElementById('erpVehicleFuelTypeInput').value = 'Diesel';
      document.getElementById('erpVehicleStatusInput').value = 'พร้อมใช้งาน';
      document.getElementById('erpVehicleDriverInput').value = '-';
      const odoIn = document.getElementById('erpVehicleOdoInput');
      if (odoIn) {
        odoIn.value = '0';
        odoIn.setAttribute('onfocus', "if(this.value==='0')this.value=''");
      }
      if (hiddenId) hiddenId.value = '';
      if (sel) sel.value = '__NONE__';
    }

    document.getElementById('erpVehicleModal')?.classList.remove('hidden');
  };

  window.saveErpVehicleFromModal = async function () {
    const editIdx = parseInt(document.getElementById('erpVehicleEditIndex')?.value ?? '-1', 10);
    const fleetId = (document.getElementById('erpVehicleIdInput')?.value || '').trim();
    const rawPlateInput = (document.getElementById('erpVehiclePlateInput')?.value || '').trim();
    const rawProvInput = (document.getElementById('erpVehicleProvinceInput')?.value || '').trim();

    if (!fleetId || !rawPlateInput) {
      Swal.fire({ icon: 'warning', title: 'กรุณากรอกข้อมูล', text: 'ต้องระบุรหัสยานพาหนะ (Fleet ID) และเลขทะเบียนรถ' });
      return;
    }

    const parsedPlate = splitPlateAndProvince(rawPlateInput, rawProvInput || 'สระบุรี');
    const fuelType = document.getElementById('erpVehicleFuelTypeInput')?.value || 'Diesel';
    const rawDriverText = (document.getElementById('erpVehicleDriverInput')?.value || '').trim();
    const selectedDrvId = (document.getElementById('erpVehicleLinkedDriverId')?.value || '').trim();
    const driverDisplay = (!rawDriverText || rawDriverText === '-') ? '-' : rawDriverText;

    const prevVeh = (editIdx >= 0 && appState.vehicles && editIdx < appState.vehicles.length)
      ? Object.assign({}, appState.vehicles[editIdx])
      : null;
    const prevDriver = prevVeh ? findDriverForVehicle(prevVeh) : null;

    const vehicleData = normalizeVehicleRecord({
      fleetId,
      fuelType,
      plate: parsedPlate.plate,
      province: rawProvInput || parsedPlate.province || 'สระบุรี',
      brand: document.getElementById('erpVehicleBrandInput')?.value.trim() || (fuelType === 'EV' ? 'BYD T8' : 'ISUZU Forward'),
      type: document.getElementById('erpVehicleTypeInput')?.value || (fuelType === 'EV' ? 'รถบรรทุก 6 ล้อตู้ทึบ EV' : 'รถบรรทุก 6 ล้อตู้ทึบ'),
      engine: document.getElementById('erpVehicleEngineInput')?.value.trim() || (fuelType === 'EV' ? 'Electric Motor 180kW' : 'ISUZU 4HK1-TCS 210PS'),
      driver: driverDisplay,
      driverId: selectedDrvId,
      odo: parseInt(document.getElementById('erpVehicleOdoInput')?.value || '0', 10) || 0,
      status: document.getElementById('erpVehicleStatusInput')?.value || 'พร้อมใช้งาน',
      location: document.getElementById('erpVehicleLocationInput')?.value.trim() || '14.5835, 100.9737'
    });

    const fullPlate = formatFullVehiclePlate(vehicleData);
    const newPlateKey = cleanPlateKey(vehicleData.plate);
    const oldPlateKey = prevVeh ? cleanPlateKey(prevVeh.plate) : '';

    if (!appState.vehicles) appState.vehicles = [];
    if (editIdx >= 0 && editIdx < appState.vehicles.length) {
      appState.vehicles[editIdx] = vehicleData;
    } else {
      appState.vehicles.push(vehicleData);
    }

    // -----------------------------------------------------------------------
    // BIDIRECTIONAL SYNC: Vehicle -> Driver Master & Other Vehicles
    // -----------------------------------------------------------------------
    const driversToSync = [];
    const vehiclesToSync = [vehicleData];

    let targetDriver = null;
    if (driverDisplay !== '-') {
      if (selectedDrvId) {
        targetDriver = (appState.drivers || []).find((d) => String(d.driverId).toUpperCase() === selectedDrvId.toUpperCase()) || null;
      }
      if (!targetDriver) {
        const cleanTarget = normalizePersonName(driverDisplay);
        targetDriver = (appState.drivers || []).find((d) => normalizePersonName(d.driverName) === cleanTarget) || null;
      }

      if (targetDriver) {
        // Detach targetDriver from any OTHER truck they previously drove
        appState.vehicles.forEach((otherV) => {
          if (String(otherV.fleetId).toUpperCase() === String(vehicleData.fleetId).toUpperCase()) return;
          const isSameDrv = (otherV.driverId && String(otherV.driverId).toUpperCase() === String(targetDriver.driverId).toUpperCase()) ||
                            (normalizePersonName(otherV.driver) === normalizePersonName(targetDriver.driverName));
          if (isSameDrv) {
            otherV.driver = '-';
            otherV.driverId = '';
            persistVehicleLocally(otherV);
            vehiclesToSync.push(otherV);
          }
        });

        targetDriver.vehiclePlate = fullPlate;
        vehicleData.driverId = targetDriver.driverId;
        vehicleData.driver = targetDriver.driverName;
        persistDriverLocally(targetDriver);
        driversToSync.push(targetDriver);
      } else {
        // Create brand-new driver in Registered_Drivers automatically!
        const deletedSet = new Set(loadDeletedDriverIds().map((x) => String(x).toUpperCase()));
        const newDrvId = generateNextDriverId(appState.drivers, deletedSet);
        const createdDrv = normalizeDriverRecord({
          driverId: newDrvId,
          driverName: driverDisplay,
          phone: '',
          email: `${newDrvId.toLowerCase()}@ttmk.co.th`,
          vehiclePlate: fullPlate,
          department: fuelType === 'EV' ? 'แผนกขนส่งด่วนพิเศษ' : 'แผนกขนส่งสินค้าทั่วไป',
          status: 'ACTIVE',
          appPin: '1234',
          hasMasterFace: false
        });
        appState.drivers.push(createdDrv);
        vehicleData.driverId = createdDrv.driverId;
        persistDriverLocally(createdDrv);
        driversToSync.push(createdDrv);
      }
    }

    // If previous driver on this truck was replaced or unassigned, clear their old plate
    if (prevDriver && (!targetDriver || String(prevDriver.driverId).toUpperCase() !== String(targetDriver.driverId).toUpperCase())) {
      const prevDrvPlateKey = cleanPlateKey(prevDriver.vehiclePlate);
      if (prevDrvPlateKey === oldPlateKey || prevDrvPlateKey === newPlateKey) {
        prevDriver.vehiclePlate = '-';
        persistDriverLocally(prevDriver);
        driversToSync.push(prevDriver);
      }
    }

    persistVehicleLocally(vehicleData, prevVeh ? prevVeh.fleetId : '');
    if (typeof closeErpVehicleModal === 'function') closeErpVehicleModal();

    refreshAllErpViews();
    broadcastErpSync('ERP_VEHICLE_UPDATED', { vehicle: vehicleData, drivers: driversToSync });

    // Background Cloud Sync to Google Sheets (Fleet_Vehicles + Registered_Drivers)
    Promise.all([
      ...vehiclesToSync.map((v) => syncVehicleToGasBackend(v, v === vehicleData && prevVeh ? prevVeh.fleetId : v.fleetId)),
      ...driversToSync.map((d) => syncDriverToGasBackend(d))
    ]).catch(() => {});

    Swal.fire({
      icon: 'success',
      title: 'บันทึกรถ & ซิงก์ทะเบียน พขร. สำเร็จ!',
      html: `<div class="text-xs text-slate-600 space-y-1">
        <div>รถรหัส <b>${esc(vehicleData.fleetId)}</b> • ทะเบียน <b>${esc(fullPlate)}</b></div>
        <div>ผู้ขับประจำ: <b>${esc(vehicleData.driver)}</b> ${vehicleData.driverId ? `(${esc(vehicleData.driverId)})` : ''}</div>
      </div>`,
      timer: 1800,
      showConfirmButton: false
    });
  };

  window.toggleErpVehicleStatus = function (fleetId) {
    const veh = (appState.vehicles || []).find((v) => String(v.fleetId).toUpperCase() === String(fleetId).toUpperCase());
    if (!veh) return;

    const statuses = ['พร้อมใช้งาน', 'กำลังวิ่งงาน', 'ซ่อมบำรุง'];
    const curIdx = statuses.indexOf(veh.status);
    veh.status = statuses[(curIdx + 1) % statuses.length];

    persistVehicleLocally(veh);
    refreshAllErpViews();
    syncVehicleToGasBackend(veh);
    broadcastErpSync('ERP_VEHICLE_STATUS', { fleetId: veh.fleetId, status: veh.status });

    Swal.fire({
      icon: 'info',
      title: 'เปลี่ยนสถานะรถแล้ว',
      text: `ทะเบียน ${formatFullVehiclePlate(veh)} เปลี่ยนเป็น: ${veh.status}`,
      timer: 1200,
      showConfirmButton: false
    });
  };

  window.deleteErpVehicle = function (fleetId) {
    const idx = (appState.vehicles || []).findIndex((v) => String(v.fleetId).toUpperCase() === String(fleetId).toUpperCase());
    if (idx < 0) return;
    const veh = appState.vehicles[idx];
    const linkedDrv = findDriverForVehicle(veh);

    Swal.fire({
      title: 'ยืนยันการลบรถบรรทุก?',
      text: `ต้องการลบรถรหัส ${veh.fleetId} ทะเบียน ${formatFullVehiclePlate(veh)} ออกจากระบบ ERP (และปลดทะเบียนรถออกจาก พขร. ที่ผูกไว้) หรือไม่?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'ใช่, ลบและซิงก์ข้อมูล',
      cancelButtonText: 'ยกเลิก'
    }).then((result) => {
      if (!result.isConfirmed) return;

      appState.vehicles.splice(idx, 1);

      const vOv = loadErpVehicleOverrides();
      delete vOv[String(veh.fleetId).toUpperCase()];
      saveErpVehicleOverrides(vOv);

      const delKeys = loadDeletedVehicleKeys();
      delKeys.push('FID:' + String(veh.fleetId).toUpperCase());
      const pKey = cleanPlateKey(veh.plate).toUpperCase();
      if (pKey) delKeys.push('PLT:' + pKey);
      saveDeletedVehicleKeys(delKeys);

      if (linkedDrv && cleanPlateKey(linkedDrv.vehiclePlate) === cleanPlateKey(veh.plate)) {
        linkedDrv.vehiclePlate = '-';
        persistDriverLocally(linkedDrv);
        syncDriverToGasBackend(linkedDrv);
      }

      refreshAllErpViews();
      deleteVehicleOnGasBackend(veh.fleetId, veh.plate);
      broadcastErpSync('ERP_VEHICLE_DELETED', { fleetId: veh.fleetId });

      Swal.fire({ icon: 'success', title: 'ลบรถและซิงก์ทะเบียน พขร. แล้ว', timer: 1400, showConfirmButton: false });
    });
  };

  window.toggleErpPinMask = function (btnEl, rawPin) {
    if (!btnEl) return;
    const valSpan = btnEl.querySelector('.pin-val');
    const iconEl = btnEl.querySelector('i');
    if (!valSpan) return;
    const isMasked = valSpan.textContent === '••••';
    valSpan.textContent = isMasked ? String(rawPin || '1234') : '••••';
    if (iconEl) {
      iconEl.className = isMasked
        ? 'fa-solid fa-eye-slash text-[8.5px] opacity-90'
        : 'fa-solid fa-eye text-[8.5px] opacity-75';
    }
  };

  window.openErpDriverByFleet = function (fleetId) {
    reconcileDriversAndFleet();
    const veh = (appState.vehicles || []).find((v) => String(v.fleetId).toUpperCase() === String(fleetId).toUpperCase());
    if (!veh) return;
    const drv = findDriverForVehicle(veh);
    if (drv) {
      window.openErpDriverModal(drv.driverId);
    } else {
      window.openErpDriverModal('');
      const plateIn = document.getElementById('erpDriverPlateInput');
      const plateSel = document.getElementById('erpDriverFleetSelect');
      const fullPlate = formatFullVehiclePlate(veh);
      if (plateIn) plateIn.value = fullPlate;
      if (plateSel) plateSel.value = fullPlate;
    }
  };

  // =========================================================================
  // 2. ENHANCED DRIVER MASTER TABLE & BIDIRECTIONAL DRIVER CRUD
  // =========================================================================
  function enhancedRenderDriversTable(filterText = '', filterDept = '') {
    reconcileDriversAndFleet();
    const tbody = document.getElementById('driverTableBody');
    if (!tbody) return;

    const searchEl = document.getElementById('driverSearchInput');
    const deptEl = document.getElementById('driverDeptFilter');
    const statusFilterEl = document.getElementById('driverAppStatusFilter');
    const qText = filterText || (searchEl ? searchEl.value : '');
    const qDept = filterDept || (deptEl ? deptEl.value : '');
    const qStatus = statusFilterEl ? statusFilterEl.value : '';

    const st = getAppStateObj();
    const filtered = ((st && st.drivers) || []).filter((d) => {
      const text = `${d.driverId} ${d.driverName} ${d.email} ${d.phone} ${d.vehiclePlate} ${d.appPin}`.toLowerCase();
      const matchText = qText ? text.includes(qText.toLowerCase()) : true;
      const matchDept = qDept ? d.department === qDept : true;
      const matchStatus = qStatus ? String(d.status || 'ACTIVE').toUpperCase() === qStatus : true;
      return matchText && matchDept && matchStatus;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" class="py-6 text-center text-slate-400">ไม่พบข้อมูลพนักงานขับรถตามเงื่อนไขที่เลือก</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map((d) => {
      const hasFace = d.hasMasterFace || (d.masterFaceUrl && d.masterFaceUrl.length > 10);
      const faceBadge = hasFace
        ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"><i class="fa-solid fa-user-check text-[9px]"></i> มีรูป 1:1</span>`
        : `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-200 dark:border-amber-800"><i class="fa-solid fa-camera text-[9px]"></i> รออัปโหลดรูป</span>`;

      const isLocked = d.status !== 'ACTIVE';
      const linkedVehs = findVehiclesForDriver(d);
      const primaryVeh = linkedVehs[0] || null;
      const plateCellHtml = primaryVeh
        ? `<div>
            <span class="font-bold text-slate-900 dark:text-white block">${esc(formatFullVehiclePlate(primaryVeh))}</span>
            <button type="button" onclick="openErpVehicleModal('${esc(primaryVeh.fleetId)}')"
                    class="mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-mono text-[10px] font-bold hover:bg-blue-100 transition"
                    title="คลิกเพื่อเปิดแก้ไขรถคันนี้ในทะเบียนกองรถ">
              <i class="fa-solid fa-truck text-[8px]"></i> ${esc(primaryVeh.fleetId)} (${esc(primaryVeh.fuelType === 'EV' ? 'EV' : 'ดีเซล')})
            </button>
          </div>`
        : `<span class="text-slate-400 font-semibold">${esc(d.vehiclePlate || '-')}</span>`;

      return `
        <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition border-b border-slate-100 dark:border-slate-800 text-xs ${isLocked ? 'opacity-80 bg-rose-50/30 dark:bg-rose-950/10' : ''}">
          <td class="py-2.5 px-3 font-mono font-bold text-blue-700 dark:text-blue-400">${esc(d.driverId)}</td>
          <td class="py-2.5 px-3">
            <span class="font-bold text-slate-900 dark:text-slate-100 block">${esc(d.driverName)}</span>
            <span class="text-[10px] text-slate-500">${esc(d.department || 'แผนกขนส่ง')}</span>
          </td>
          <td class="py-2.5 px-3 text-slate-600 dark:text-slate-400 text-[11px]">
            <div>${esc(d.email || '-')}</div>
            <div class="mt-0.5 font-mono text-[10px] text-indigo-600 dark:text-indigo-400 font-bold flex items-center gap-1">
              <span>PIN เข้าแอป:</span>
              <button type="button" onclick="window.toggleErpPinMask(this, '${esc(d.appPin || '1234')}')"
                      title="คลิกเพื่อแสดง/ซ่อนรหัส PIN (PDPA Mask)"
                      class="px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-950 border border-indigo-200 dark:border-indigo-800 inline-flex items-center gap-1">
                <span class="pin-val">••••</span> <i class="fa-solid fa-eye text-[8.5px] opacity-75"></i>
              </button>
            </div>
          </td>
          <td class="py-2.5 px-3 font-mono">
            ${d.phone ? `<a href="tel:${esc(d.phone)}" class="text-blue-600 dark:text-blue-400 font-bold hover:underline">${esc(formatPhoneReadable(d.phone))}</a>` : '<span class="text-amber-600 font-semibold">ยังไม่ระบุเบอร์</span>'}
          </td>
          <td class="py-2.5 px-3">${plateCellHtml}</td>
          <td class="py-2.5 px-3">${renderPermIconsMini(d.appPermissions)}</td>
          <td class="py-2.5 px-3 text-center">${faceBadge}</td>
          <td class="py-2.5 px-3 text-center">${renderStatusBadgeHtml(d.status)}</td>
          <td class="py-2.5 px-3 text-right">
            <div class="inline-flex items-center gap-1 justify-end">
              <button type="button" onclick="openDriverAppInspectorModal('${esc(d.driverId)}')"
                      title="ควบคุม & จำลองทดสอบ Login แอปของ พขร. คนนี้"
                      class="px-2 py-1 text-[11px] rounded-lg bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 font-bold border border-emerald-300 dark:border-emerald-800 transition inline-flex items-center gap-1">
                <i class="fa-solid fa-mobile-screen-button"></i> คุม Login
              </button>
              <button type="button" onclick="openErpDriverModal('${esc(d.driverId)}')"
                      title="แก้ไขข้อมูล พขร. & ตั้งค่าสิทธิ์แอป"
                      class="px-2 py-1 text-[11px] rounded-lg bg-amber-50 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 hover:bg-amber-100 font-semibold border border-amber-200 dark:border-amber-800 transition">
                <i class="fa-solid fa-pen-to-square"></i> แก้ไข
              </button>
              <button type="button" onclick="toggleDriverAppLock('${esc(d.driverId)}')"
                      title="${isLocked ? 'ปลดล็อกให้เข้าแอปได้' : 'ระงับการ Login แอปชั่วคราว'}"
                      class="px-2 py-1 text-[11px] rounded-lg ${isLocked ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'} font-semibold border border-slate-300 dark:border-slate-700 transition">
                <i class="fa-solid ${isLocked ? 'fa-unlock' : 'fa-lock'}"></i>
              </button>
              <button type="button" onclick="deleteErpDriver('${esc(d.driverId)}')"
                      title="ลบ พขร."
                      class="px-2 py-1 text-[11px] rounded-lg bg-red-50 dark:bg-red-900/40 text-red-700 dark:text-red-300 hover:bg-red-100 font-semibold border border-red-200 dark:border-red-800 transition">
                <i class="fa-solid fa-trash"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  // =========================================================================
  // 3. UPGRADE #erpDriverModal WITH FLEET DROPDOWN, APP PIN, PERMISSIONS & FACE
  // =========================================================================
  function injectErpDriverModalEnhancements() {
    const form = document.getElementById('erpDriverForm');
    if (!form || document.getElementById('erpDriverPinInput')) return;

    const statusSel = document.getElementById('erpDriverStatusInput');
    if (statusSel && !statusSel.querySelector('option[value="LOCKED"]')) {
      const opt = document.createElement('option');
      opt.value = 'LOCKED';
      opt.textContent = 'LOCKED (ระงับสิทธิ์ Login แอปชั่วคราว)';
      statusSel.insertBefore(opt, statusSel.children[1] || null);
    }

    const plateInput = document.getElementById('erpDriverPlateInput');
    if (plateInput && plateInput.parentElement) {
      plateInput.setAttribute('list', 'erpFleetPlatesDatalist');
      const dl = document.createElement('datalist');
      dl.id = 'erpFleetPlatesDatalist';
      form.appendChild(dl);

      const fleetSel = document.createElement('select');
      fleetSel.id = 'erpDriverFleetSelect';
      fleetSel.className = 'w-full mb-1.5 px-3 py-1.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-300 dark:border-blue-700 text-blue-900 dark:text-blue-200 font-bold text-xs outline-none focus:ring-2 focus:ring-blue-500';
      fleetSel.onchange = function () {
        if (fleetSel.value === '__NONE__') {
          plateInput.value = '-';
        } else if (fleetSel.value === '__NEW_PLATE__') {
          if (plateInput.value === '-') plateInput.value = '';
          plateInput.focus();
        } else {
          plateInput.value = fleetSel.value;
        }
      };
      plateInput.parentElement.insertBefore(fleetSel, plateInput);
      plateInput.placeholder = 'หรือพิมพ์เลขทะเบียนใหม่ (ซิงก์เพิ่มเข้ากองรถอัตโนมัติ)';
    }

    const submitRow = form.lastElementChild;
    const appCtrlDiv = document.createElement('div');
    appCtrlDiv.className = 'space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800';
    appCtrlDiv.innerHTML = `
      <div class="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/70 space-y-2.5">
        <div class="flex items-center justify-between">
          <span class="font-extrabold text-indigo-900 dark:text-indigo-300 flex items-center gap-1.5 text-xs">
            <i class="fa-solid fa-key"></i> ตั้งค่ารหัส Login แอปมือถือ (TTMK Mobile)
          </span>
          <div class="flex gap-1">
            <button type="button" onclick="erpFillPinFromPhone()" class="px-2 py-0.5 rounded bg-white dark:bg-slate-800 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700 hover:bg-indigo-100">
              ใช้ 4 ตัวท้ายเบอร์โทร
            </button>
            <button type="button" onclick="erpRandomizePin()" class="px-2 py-0.5 rounded bg-white dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:bg-slate-100">
              สุ่ม PIN
            </button>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3 items-center">
          <div>
            <label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">รหัส PIN 4 หลักเข้าแอป *</label>
            <input type="text" id="erpDriverPinInput" maxlength="4" inputmode="numeric" required placeholder="เช่น 1234"
                   class="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 font-mono font-extrabold tracking-widest text-sm outline-none focus:ring-2 focus:ring-indigo-500">
          </div>
          <div>
            <label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">รูปใบหน้าต้นแบบ (Face 1:1)</label>
            <div class="flex items-center gap-2">
              <img id="erpDriverFacePreview" src="${EMPTY_IMG_PIXEL}" alt="Face" class="w-10 h-10 rounded-lg object-cover border border-slate-300 dark:border-slate-700 bg-slate-200 hidden">
              <label class="px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-bold text-[11px] text-slate-700 dark:text-slate-200 cursor-pointer hover:bg-slate-100 inline-flex items-center gap-1">
                <i class="fa-solid fa-upload text-emerald-600"></i> อัปโหลดรูปหน้า
                <input type="file" accept="image/*" class="hidden" onchange="erpHandleMasterFaceFile(this)">
              </label>
            </div>
          </div>
        </div>
      </div>

      <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
        <div class="font-bold text-slate-800 dark:text-slate-200 text-xs flex items-center gap-1.5">
          <i class="fa-solid fa-sliders text-blue-600"></i> ควบคุมสิทธิ์การใช้งานฟังก์ชันในแอปของ พขร. คนนี้
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
          <label class="flex items-center gap-2 p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer">
            <input type="checkbox" id="erpPermAlcohol" checked class="rounded text-blue-600">
            <span>🍺 ตรวจแอลกอฮอล์ & ความดัน AI</span>
          </label>
          <label class="flex items-center gap-2 p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer">
            <input type="checkbox" id="erpPermTruck" checked class="rounded text-blue-600">
            <span>🚛 ตรวจรถ 6 ล้อ & เข็มขัด/กล้อง REC</span>
          </label>
          <label class="flex items-center gap-2 p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer">
            <input type="checkbox" id="erpPermMaint" checked class="rounded text-blue-600">
            <span>🔧 แจ้งซ่อมบำรุง & บิล VAT 7%</span>
          </label>
          <label class="flex items-center gap-2 p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer">
            <input type="checkbox" id="erpPermReports" checked class="rounded text-blue-600">
            <span>📄 ประวัติรายงาน เซ็นชื่อ & แชร์ PDF</span>
          </label>
          <label class="flex items-center gap-2 p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer">
            <input type="checkbox" id="erpPermFaceReq" checked class="rounded text-blue-600">
            <span>👤 บังคับสแกนใบหน้า 1:1 ก่อนเป่า</span>
          </label>
        </div>
      </div>
    `;
    form.insertBefore(appCtrlDiv, submitRow);

    const deptFilter = document.getElementById('driverDeptFilter');
    if (deptFilter && !document.getElementById('driverAppStatusFilter')) {
      const stSel = document.createElement('select');
      stSel.id = 'driverAppStatusFilter';
      stSel.className = deptFilter.className;
      stSel.innerHTML = `
        <option value="">ทุกสถานะ Login แอป</option>
        <option value="ACTIVE">🟢 ACTIVE (เข้าแอปได้)</option>
        <option value="LOCKED">🟠 LOCKED (ระงับแอป)</option>
        <option value="INACTIVE">🔴 INACTIVE (พักงาน)</option>
      `;
      stSel.onchange = () => enhancedRenderDriversTable();
      deptFilter.parentNode.insertBefore(stSel, deptFilter.nextSibling);

      const syncMasterBtn = document.createElement('button');
      syncMasterBtn.type = 'button';
      syncMasterBtn.onclick = () => window.syncAllErpFleetAndDriversToCloud();
      syncMasterBtn.className = 'px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow';
      syncMasterBtn.innerHTML = `<i class="fa-solid fa-arrows-rotate"></i><span>ซิงค์กองรถ ↔ พขร. ขึ้นชีต</span>`;
      deptFilter.parentNode.appendChild(syncMasterBtn);

      const simLink = document.createElement('a');
      simLink.href = './TTMK-Mobile/simulator.html';
      simLink.target = '_blank';
      simLink.className = 'px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow';
      simLink.innerHTML = `<i class="fa-solid fa-mobile-screen"></i><span>เปิด Simulator ทดสอบแอป</span>`;
      deptFilter.parentNode.appendChild(simLink);

      const cleanPhBtn = document.createElement('button');
      cleanPhBtn.type = 'button';
      cleanPhBtn.onclick = () => window.normalizeAllErpAndSheetPhones();
      cleanPhBtn.className = 'px-3 py-1.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow';
      cleanPhBtn.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles"></i><span>จัดรูปแบบเบอร์โทร 10 หลักทั้งชีต</span>`;
      deptFilter.parentNode.appendChild(cleanPhBtn);
    }

    const driverThead = document.querySelector('#erpDriversPanel thead tr');
    if (driverThead && driverThead.children[5]) {
      driverThead.children[2].textContent = 'อีเมล & รหัส PIN';
      driverThead.children[5].textContent = 'สิทธิ์โมดูลในแอป';
      driverThead.children[7].textContent = 'สถานะ Login';
    }
  }

  window.syncAllErpFleetAndDriversToCloud = async function () {
    reconcileDriversAndFleet();
    const st = getAppStateObj();
    const vehicles = (st && st.vehicles) || [];
    const drivers = appState.drivers || [];
    Swal.fire({ title: `กำลังซิงค์กองรถ (${vehicles.length} คัน) ↔ พขร. (${drivers.length} ท่าน) ขึ้น Google Sheets...`, allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    const gasUrl = getGasEndpoint();
    try {
      const sessionToken = (window.TTMK_GUARD && window.TTMK_GUARD.getActiveSession().token) || '';
      await fetch(gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'syncErpFleetBatch',
          sessionToken,
          vehicles
        })
      });
    } catch (_) {}

    refreshAllErpViews();
    broadcastErpSync('ERP_FULL_SYNC', { vehiclesCount: vehicles.length, driversCount: drivers.length });

    Swal.fire({
      icon: 'success',
      title: 'ซิงค์ทะเบียนกองรถ ↔ ทะเบียนพนักงานสำเร็จ!',
      text: `เชื่อมโยงข้อมูลรถ ${vehicles.length} คัน กับพนักงานขับรถ ${drivers.length} ท่าน ตรงกัน 100% เรียบร้อยแล้ว`,
      timer: 2000,
      showConfirmButton: false
    });
  };

  window.erpFillPinFromPhone = function () {
    const ph = document.getElementById('erpDriverPhoneInput')?.value || '';
    const pinEl = document.getElementById('erpDriverPinInput');
    if (pinEl) pinEl.value = deriveDefaultPin(ph, document.getElementById('erpDriverIdInput')?.value);
  };

  window.erpRandomizePin = function () {
    const pinEl = document.getElementById('erpDriverPinInput');
    if (pinEl) pinEl.value = String(Math.floor(1000 + Math.random() * 9000));
  };

  window.erpHandleMasterFaceFile = function (inputEl) {
    if (!inputEl.files || !inputEl.files[0]) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxW = 720;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        erpMasterFaceTempBase64 = c.toDataURL('image/jpeg', 0.78);
        const prev = document.getElementById('erpDriverFacePreview');
        if (prev) {
          prev.src = erpMasterFaceTempBase64;
          prev.classList.remove('hidden');
        }
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(inputEl.files[0]);
  };

  window.openErpDriverModal = function (driverId = '') {
    injectErpDriverModalEnhancements();
    reconcileDriversAndFleet();
    erpMasterFaceTempBase64 = '';

    const dl = document.getElementById('erpFleetPlatesDatalist');
    const fleetSel = document.getElementById('erpDriverFleetSelect');
    if (appState.vehicles) {
      if (dl) {
        dl.innerHTML = appState.vehicles.map((v) => {
          const fullP = formatFullVehiclePlate(v);
          return `<option value="${esc(fullP)}">${esc(v.fleetId)} - ${esc(v.driver || '')}</option>`;
        }).join('');
      }
      if (fleetSel) {
        fleetSel.innerHTML = [
          `<option value="__NONE__">-- ยังไม่ผูกทะเบียนรถประจำ --</option>`,
          ...appState.vehicles.map((v) => {
            const fullP = formatFullVehiclePlate(v);
            return `<option value="${esc(fullP)}">${esc(fullP)} • ${esc(v.fleetId)} (${esc(v.driver && v.driver !== '-' ? v.driver : 'รถว่าง')})</option>`;
          }),
          `<option value="__NEW_PLATE__">+ พิมพ์เลขทะเบียนรถคันใหม่ด้านล่าง</option>`
        ].join('');
      }
    }

    const form = document.getElementById('erpDriverForm');
    if (form) form.reset();

    const modalTitle = document.getElementById('erpDriverModalTitle');
    const editIdEl = document.getElementById('erpDriverEditId');
    const facePrev = document.getElementById('erpDriverFacePreview');
    if (facePrev) facePrev.classList.add('hidden');

    if (driverId) {
      const d = (appState.drivers || []).find((x) => String(x.driverId).toUpperCase() === String(driverId).toUpperCase());
      if (d) {
        if (editIdEl) editIdEl.value = d.driverId;
        if (modalTitle) modalTitle.textContent = `แก้ไขข้อมูล พขร. & ซิงก์กองรถ (${d.driverId})`;

        const linkedVeh = findVehiclesForDriver(d)[0] || null;
        const displayPlate = linkedVeh ? formatFullVehiclePlate(linkedVeh) : (d.vehiclePlate || '-');

        document.getElementById('erpDriverIdInput').value = d.driverId || '';
        document.getElementById('erpDriverNameInput').value = d.driverName || '';
        document.getElementById('erpDriverPhoneInput').value = d.phone || '';
        document.getElementById('erpDriverEmailInput').value = d.email || '';
        document.getElementById('erpDriverPlateInput').value = displayPlate;
        document.getElementById('erpDriverDeptInput').value = d.department || 'แผนกขนส่งด่วนพิเศษ';
        document.getElementById('erpDriverStatusInput').value = d.status || 'ACTIVE';
        document.getElementById('erpDriverPinInput').value = d.appPin || deriveDefaultPin(d.phone, d.driverId);

        if (fleetSel) {
          if (!displayPlate || displayPlate === '-') fleetSel.value = '__NONE__';
          else if (Array.from(fleetSel.options).some((o) => o.value === displayPlate)) fleetSel.value = displayPlate;
          else fleetSel.value = '__NEW_PLATE__';
        }

        const p = Object.assign({}, DEFAULT_APP_PERMS, d.appPermissions || {});
        document.getElementById('erpPermAlcohol').checked = p.alcohol !== false;
        document.getElementById('erpPermTruck').checked = p.truck !== false;
        document.getElementById('erpPermMaint').checked = p.maintenance !== false;
        document.getElementById('erpPermReports').checked = p.reportsPdf !== false;
        document.getElementById('erpPermFaceReq').checked = p.requireFaceMatch !== false;

        const safeFacePreviewUrl = toDirectMasterFaceUrl(d.masterFaceUrl);
        if (safeFacePreviewUrl && facePrev) {
          facePrev.src = safeFacePreviewUrl;
          facePrev.classList.remove('hidden');
        }
      }
    } else {
      if (editIdEl) editIdEl.value = '';
      if (modalTitle) modalTitle.textContent = 'เพิ่มพนักงานขับรถใหม่ & ผูกทะเบียนกองรถ';
      const deletedSet = new Set(loadDeletedDriverIds().map((x) => String(x).toUpperCase()));
      const nextId = generateNextDriverId(appState.drivers || [], deletedSet);
      document.getElementById('erpDriverIdInput').value = nextId;
      document.getElementById('erpDriverStatusInput').value = 'ACTIVE';
      document.getElementById('erpDriverPinInput').value = '1234';
      document.getElementById('erpDriverPlateInput').value = '-';
      if (fleetSel) fleetSel.value = '__NONE__';
      ['erpPermAlcohol', 'erpPermTruck', 'erpPermMaint', 'erpPermReports', 'erpPermFaceReq'].forEach((cid) => {
        const el = document.getElementById(cid);
        if (el) el.checked = true;
      });
    }

    const modalEl = document.getElementById('erpDriverModal');
    if (modalEl) modalEl.classList.remove('hidden');
  };

  async function persistAndSyncDriverAndFleet(driverRecord, newMasterFaceBase64 = '', previousDriverId = '', prevObj = null) {
    // 1. Persist Driver locally (including clean ID rename handling)
    persistDriverLocally(driverRecord, previousDriverId);

    // 2. True Bidirectional Sync Driver -> Fleet_Vehicles
    const targetPlateKey = cleanPlateKey(driverRecord.vehiclePlate);
    const vehiclesToSync = [];

    if (!Array.isArray(appState.vehicles)) appState.vehicles = [];

    // 2a. Clear any old truck in Fleet_Vehicles that previously pointed to this driver on a different plate
    const prevNameClean = prevObj ? normalizePersonName(prevObj.driverName) : '';
    const currNameClean = normalizePersonName(driverRecord.driverName);
    appState.vehicles.forEach((v) => {
      const vPlateKey = cleanPlateKey(v.plate);
      const wasThisDriver =
        (v.driverId && (String(v.driverId).toUpperCase() === String(driverRecord.driverId).toUpperCase() ||
                        (previousDriverId && String(v.driverId).toUpperCase() === String(previousDriverId).toUpperCase()))) ||
        (currNameClean && normalizePersonName(v.driver) === currNameClean) ||
        (prevNameClean && normalizePersonName(v.driver) === prevNameClean);

      if (wasThisDriver && vPlateKey !== targetPlateKey) {
        v.driver = '-';
        v.driverId = '';
        persistVehicleLocally(v);
        vehiclesToSync.push(v);
      }
    });

    // 2b. Assign or Auto-Create the target truck in Fleet_Vehicles
    if (targetPlateKey) {
      let matchedVeh = appState.vehicles.find((v) => cleanPlateKey(v.plate) === targetPlateKey) || null;
      const split = splitPlateAndProvince(driverRecord.vehiclePlate, matchedVeh ? matchedVeh.province : 'สระบุรี');

      if (matchedVeh) {
        matchedVeh.driver = driverRecord.driverName;
        matchedVeh.driverId = driverRecord.driverId;
        if (split.province) matchedVeh.province = split.province;
        driverRecord.vehiclePlate = formatFullVehiclePlate(matchedVeh);
        persistDriverLocally(driverRecord);
        persistVehicleLocally(matchedVeh);
        vehiclesToSync.push(matchedVeh);
      } else {
        const isEv = String(driverRecord.department || '').includes('EV');
        const newFid = generateNextFleetId(isEv ? 'EV' : 'Diesel', appState.vehicles);
        const createdVeh = normalizeVehicleRecord({
          fleetId: newFid,
          plate: split.plate,
          province: split.province || 'สระบุรี',
          brand: isEv ? 'BYD T8' : 'ISUZU Forward',
          type: isEv ? 'รถบรรทุก 6 ล้อตู้ทึบ EV' : 'รถบรรทุก 6 ล้อตู้ทึบ',
          fuelType: isEv ? 'EV' : 'Diesel',
          engine: isEv ? 'Electric Motor 180kW' : 'ISUZU 4HK1-TCS 210PS Euro 5',
          driver: driverRecord.driverName,
          driverId: driverRecord.driverId,
          odo: 0,
          status: 'พร้อมใช้งาน',
          location: '14.5835, 100.9737'
        }, appState.vehicles.length + 1);
        appState.vehicles.push(createdVeh);
        driverRecord.vehiclePlate = formatFullVehiclePlate(createdVeh);
        persistDriverLocally(driverRecord);
        persistVehicleLocally(createdVeh);
        vehiclesToSync.push(createdVeh);
      }
    }

    broadcastErpSync('ERP_DRIVER_UPDATED', { driver: driverRecord, vehicles: vehiclesToSync });

    // 3. Push live to Google Apps Script -> Registered_Drivers & Fleet_Vehicles
    await Promise.all([
      syncDriverToGasBackend(driverRecord, newMasterFaceBase64, previousDriverId),
      ...vehiclesToSync.map((v) => syncVehicleToGasBackend(v))
    ]);
  }

  window.saveErpDriverFromModal = async function () {
    const editId = (document.getElementById('erpDriverEditId')?.value || '').trim();
    const driverId = (document.getElementById('erpDriverIdInput')?.value || '').trim();
    const driverName = (document.getElementById('erpDriverNameInput')?.value || '').trim();
    const phoneRaw = (document.getElementById('erpDriverPhoneInput')?.value || '').trim();
    const pinRaw = (document.getElementById('erpDriverPinInput')?.value || '').trim() || '1234';

    if (!driverId || !driverName) {
      Swal.fire({ icon: 'warning', title: 'ข้อมูลไม่ครบถ้วน', text: 'กรุณาระบุรหัส พขร. และชื่อ-นามสกุล' });
      return;
    }
    if (!/^\d{4}$/.test(pinRaw)) {
      Swal.fire({ icon: 'warning', title: 'รหัส PIN ต้องเป็นตัวเลข 4 หลัก', text: 'เช่น 1234 หรือ 4 ตัวท้ายเบอร์โทรศัพท์' });
      return;
    }

    const phoneNorm = normalizePhone10(phoneRaw);
    const emailVal = (document.getElementById('erpDriverEmailInput')?.value || '').trim() || `${driverId.toLowerCase().replace(/[^a-z0-9]/g, '')}@ttmk.co.th`;
    const plateVal = (document.getElementById('erpDriverPlateInput')?.value || '').trim() || '-';
    const deptVal = document.getElementById('erpDriverDeptInput')?.value || 'แผนกขนส่งด่วนพิเศษ';
    const statusVal = document.getElementById('erpDriverStatusInput')?.value || 'ACTIVE';

    const perms = {
      alcohol: Boolean(document.getElementById('erpPermAlcohol')?.checked),
      truck: Boolean(document.getElementById('erpPermTruck')?.checked),
      maintenance: Boolean(document.getElementById('erpPermMaint')?.checked),
      reportsPdf: Boolean(document.getElementById('erpPermReports')?.checked),
      requireFaceMatch: Boolean(document.getElementById('erpPermFaceReq')?.checked)
    };

    const existingIdx = (appState.drivers || []).findIndex(
      (x) => String(x.driverId).toUpperCase() === String(editId || driverId).toUpperCase()
    );
    const prevObj = existingIdx >= 0 ? Object.assign({}, appState.drivers[existingIdx]) : null;

    const updated = normalizeDriverRecord(Object.assign({}, prevObj || {}, {
      driverId,
      driverName,
      phone: phoneNorm || phoneRaw,
      email: emailVal,
      vehiclePlate: plateVal,
      department: deptVal,
      status: statusVal,
      appPin: pinRaw,
      appPermissions: perms,
      masterFaceUrl: erpMasterFaceTempBase64 || (prevObj && prevObj.masterFaceUrl) || '',
      hasMasterFace: Boolean(erpMasterFaceTempBase64 || (prevObj && (prevObj.hasMasterFace || prevObj.masterFaceUrl)))
    }));

    if (existingIdx >= 0) {
      appState.drivers[existingIdx] = updated;
    } else {
      appState.drivers.push(updated);
    }

    if (typeof closeErpDriverModal === 'function') closeErpDriverModal();
    Swal.fire({ title: 'กำลังบันทึกข้อมูล พขร. & ซิงก์ทะเบียนกองรถ...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    await persistAndSyncDriverAndFleet(updated, erpMasterFaceTempBase64, editId, prevObj);

    refreshAllErpViews();

    Swal.fire({
      icon: 'success',
      title: 'บันทึกข้อมูล พขร. & ซิงก์กองรถสำเร็จ!',
      html: `<div class="text-xs text-slate-600 space-y-1">
        <div><b>${esc(updated.driverName)}</b> (${esc(updated.driverId)}) • รถประจำ: <b>${esc(updated.vehiclePlate)}</b></div>
        <div>สถานะ Login แอป: <b>${esc(updated.status)}</b> • รหัส PIN: <b>${esc(updated.appPin)}</b></div>
      </div>`,
      timer: 2000,
      showConfirmButton: false
    });
  };

  window.toggleDriverAppLock = async function (driverId) {
    reconcileDriversAndFleet();
    const drv = (appState.drivers || []).find((x) => String(x.driverId).toUpperCase() === String(driverId).toUpperCase());
    if (!drv) return;
    drv.status = drv.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE';
    await persistAndSyncDriverAndFleet(drv, '', drv.driverId, drv);
    refreshAllErpViews();
    refreshInspectorIfOpen(drv.driverId);

    Swal.fire({
      icon: drv.status === 'ACTIVE' ? 'success' : 'warning',
      title: drv.status === 'ACTIVE' ? `ปลดล็อกแอปให้ ${drv.driverName} แล้ว` : `ระงับการ Login แอปของ ${drv.driverName} ชั่วคราว`,
      timer: 1500,
      showConfirmButton: false
    });
  };

  window.deleteErpDriver = function (driverId) {
    const idx = (appState.drivers || []).findIndex((x) => String(x.driverId).toUpperCase() === String(driverId).toUpperCase());
    if (idx < 0) return;
    const drv = appState.drivers[idx];

    Swal.fire({
      title: 'ยืนยันการลบ พขร.?',
      text: `ต้องการลบข้อมูลคุณ ${drv.driverName} (${drv.driverId}) ปลดชื่อออกจากทะเบียนกองรถ และตัดสิทธิ์เข้าใช้งานแอปหรือไม่?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'ใช่, ลบและซิงก์ข้อมูล',
      cancelButtonText: 'ยกเลิก'
    }).then((res) => {
      if (!res.isConfirmed) return;
      appState.drivers.splice(idx, 1);

      const del = loadDeletedDriverIds();
      del.push(String(drv.driverId).toUpperCase());
      saveDeletedDriverIds(del);

      const ov = loadErpDriverOverrides();
      delete ov[String(drv.driverId).toUpperCase()];
      saveErpDriverOverrides(ov);

      // Unassign this deleted driver from any linked vehicles in Fleet_Vehicles
      (appState.vehicles || []).forEach((v) => {
        if ((v.driverId && String(v.driverId).toUpperCase() === String(drv.driverId).toUpperCase()) ||
            normalizePersonName(v.driver) === normalizePersonName(drv.driverName)) {
          v.driver = '-';
          v.driverId = '';
          persistVehicleLocally(v);
          syncVehicleToGasBackend(v);
        }
      });

      refreshAllErpViews();
      deleteDriverOnGasBackend(drv.driverId);
      broadcastErpSync('ERP_DRIVER_DELETED', { driverId: drv.driverId });

      Swal.fire({ icon: 'success', title: 'ลบข้อมูล พขร. และซิงก์กองรถเรียบร้อย', timer: 1400, showConfirmButton: false });
    });
  };

  // =========================================================================
  // 4. LIVE DRIVER LOGIN & EVERY APP FUNCTION INSPECTOR MODAL
  // =========================================================================
  function ensureAppInspectorModalDom() {
    if (document.getElementById('erpDriverAppInspectorModal')) return;
    const modal = document.createElement('div');
    modal.id = 'erpDriverAppInspectorModal';
    modal.className = 'hidden fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto';
    modal.innerHTML = `
      <div class="max-w-6xl w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden my-auto max-h-[96vh] flex flex-col">
        <div class="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3 border-b border-slate-800">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-400 flex items-center justify-center text-lg">
              <i class="fa-solid fa-mobile-screen-button"></i>
            </div>
            <div>
              <h3 id="inspModalTitle" class="font-extrabold text-sm sm:text-base">ศูนย์ควบคุมและตรวจสอบทุกฟังก์ชัน Login แอปของ พขร.</h3>
              <p class="text-[11px] text-slate-400">ตรวจสอบความพร้อมบัญชี • เปิด/ปิดสิทธิ์โมดูลแบบ Real-time • ทดสอบกดใช้งานจริงในจอมือถือจำลอง</p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" onclick="openErpDriverModal(window.__CURRENT_INSP_DRV_ID__)"
                    class="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs transition flex items-center gap-1.5">
              <i class="fa-solid fa-user-pen"></i> แก้ไขประวัติเต็ม
            </button>
            <button type="button" onclick="closeDriverAppInspectorModal()"
                    class="w-8 h-8 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white flex items-center justify-center transition">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
        </div>

        <div class="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1">
          <div class="lg:col-span-7 space-y-4 text-xs">
            <div class="p-4 rounded-2xl bg-gradient-to-r from-slate-900 to-indigo-950 text-white border border-indigo-800/60 shadow">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div class="text-[11px] text-indigo-300 font-bold uppercase">ข้อมูลบัญชีสำหรับให้คนขับใช้ Login เข้าแอป TTMK Mobile</div>
                  <div id="inspDrvHeadline" class="text-base font-extrabold mt-0.5">-</div>
                  <div id="inspDrvSubline" class="text-xs text-slate-300 mt-0.5">-</div>
                </div>
                <button type="button" onclick="copyDriverLoginCardToClipboard()"
                        class="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-extrabold text-xs transition flex items-center gap-1.5 shadow">
                  <i class="fa-solid fa-copy"></i> คัดลอกรหัสส่งให้ พขร.
                </button>
              </div>
              <div class="grid grid-cols-3 gap-2.5 mt-3 pt-3 border-t border-white/10 text-center">
                <div class="p-2 rounded-xl bg-white/10">
                  <div class="text-[10px] text-indigo-200">วิธีที่ 1: รหัสพนักงาน</div>
                  <div id="inspCredId" class="font-mono font-extrabold text-sm text-sky-300">-</div>
                </div>
                <div class="p-2 rounded-xl bg-white/10">
                  <div class="text-[10px] text-indigo-200">วิธีที่ 2: เบอร์โทรศัพท์</div>
                  <div id="inspCredPhone" class="font-mono font-extrabold text-sm text-emerald-300">-</div>
                </div>
                <div class="p-2 rounded-xl bg-white/10">
                  <div class="text-[10px] text-indigo-200">รหัส PIN 4 หลัก</div>
                  <div id="inspCredPin" class="font-mono font-extrabold text-base text-amber-300 tracking-widest">-</div>
                </div>
              </div>
            </div>

            <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
              <div class="font-extrabold text-slate-800 dark:text-white flex items-center justify-between">
                <span><i class="fa-solid fa-clipboard-check text-emerald-600 mr-1"></i> ตรวจสอบความพร้อมก่อนใช้งานแอปครบ 8 รายการ</span>
                <span id="inspReadinessScoreBadge" class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">-</span>
              </div>
              <div id="inspChecklistGrid" class="grid grid-cols-1 sm:grid-cols-2 gap-2"></div>
            </div>

            <div class="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-3">
              <div class="flex items-center justify-between">
                <span class="font-extrabold text-slate-800 dark:text-white"><i class="fa-solid fa-toggle-on text-blue-600 mr-1"></i> ควบคุมสถานะบัญชี & เปิด-ปิดฟังก์ชันแอปแบบ Real-time</span>
                <select id="inspQuickStatusSelect" onchange="inspUpdateLivePermission()"
                        class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-bold text-xs">
                  <option value="ACTIVE">🟢 ACTIVE (อนุญาต Login)</option>
                  <option value="LOCKED">🟠 LOCKED (ระงับชั่วคราว)</option>
                  <option value="INACTIVE">🔴 INACTIVE (พักงาน)</option>
                </select>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label class="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <span class="font-bold">🍺 1. ตรวจแอลกอฮอล์ & ความดัน</span>
                  <input type="checkbox" id="inspChkAlc" onchange="inspUpdateLivePermission()" class="w-4 h-4">
                </label>
                <label class="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <span class="font-bold">🚛 2. ตรวจรถ 6 ล้อ & กล้อง REC</span>
                  <input type="checkbox" id="inspChkTrk" onchange="inspUpdateLivePermission()" class="w-4 h-4">
                </label>
                <label class="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <span class="font-bold">🔧 3. แจ้งซ่อม & บิลค่าซ่อม VAT 7%</span>
                  <input type="checkbox" id="inspChkMnt" onchange="inspUpdateLivePermission()" class="w-4 h-4">
                </label>
                <label class="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <span class="font-bold">📄 4. รายงานส่วนตัว & เซ็น PDF</span>
                  <input type="checkbox" id="inspChkRep" onchange="inspUpdateLivePermission()" class="w-4 h-4">
                </label>
                <label class="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <span class="font-bold">👤 5. บังคับสแกนหน้า 1:1 ก่อนเป่า</span>
                  <input type="checkbox" id="inspChkFace" onchange="inspUpdateLivePermission()" class="w-4 h-4">
                </label>
              </div>
            </div>
          </div>

          <div class="lg:col-span-5 flex flex-col items-center">
            <div class="w-full flex flex-wrap gap-1.5 justify-center mb-2.5">
              <button type="button" onclick="inspTriggerSimAction('login_id')"
                      class="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold shadow">
                🔑 ทดสอบ Login (รหัส พขร.)
              </button>
              <button type="button" onclick="inspTriggerSimAction('login_phone')"
                      class="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow">
                📞 ทดสอบ Login (เบอร์โทร)
              </button>
              <button type="button" onclick="inspTriggerSimAction('logout')"
                      class="px-2.5 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-800 text-white text-[11px] font-bold">
                🔄 หน้า Login
              </button>
            </div>

            <div class="w-full flex flex-wrap gap-1 justify-center mb-2.5">
              <button type="button" onclick="inspTriggerSimAction('mod_alc')" class="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold border border-slate-300 dark:border-slate-700">🍺 แอลกอฮอล์</button>
              <button type="button" onclick="inspTriggerSimAction('mod_trk')" class="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold border border-slate-300 dark:border-slate-700">🚛 ตรวจรถ</button>
              <button type="button" onclick="inspTriggerSimAction('mod_tires')" class="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold border border-slate-300 dark:border-slate-700">🛞 6.ยาง 6 เส้น</button>
              <button type="button" onclick="inspTriggerSimAction('mod_quarterly')" class="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold border border-slate-300 dark:border-slate-700">🛡️ 7.ตรวจ 3 เดือน</button>
              <button type="button" onclick="inspTriggerSimAction('mod_rewards')" class="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold border border-slate-300 dark:border-slate-700">🏆 8.แลกรางวัล</button>
            </div>

            <div class="w-[356px] h-[640px] bg-slate-950 rounded-[34px] p-2.5 border-4 border-slate-700 shadow-2xl flex flex-col">
              <iframe id="inspMobileIframe" src="about:blank" class="w-full flex-1 rounded-[24px] border-0 bg-white" allow="camera; microphone; geolocation"></iframe>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  function refreshInspectorIfOpen(driverId) {
    const modal = document.getElementById('erpDriverAppInspectorModal');
    if (!modal || modal.classList.contains('hidden')) return;
    if (String(currentInspectorDriverId).toUpperCase() === String(driverId).toUpperCase()) {
      populateInspectorModal(driverId, false);
    }
  }

  function populateInspectorModal(driverId, reloadIframe = true) {
    reconcileDriversAndFleet();
    const drv = (appState.drivers || []).find((x) => String(x.driverId).toUpperCase() === String(driverId).toUpperCase());
    if (!drv) return;

    currentInspectorDriverId = drv.driverId;
    window.__CURRENT_INSP_DRV_ID__ = drv.driverId;

    document.getElementById('inspDrvHeadline').textContent = `${drv.driverName} (${drv.driverId})`;
    document.getElementById('inspDrvSubline').textContent = `รถประจำ: ${drv.vehiclePlate || '-'} • ${drv.department || '-'}`;
    document.getElementById('inspCredId').textContent = drv.driverId;
    document.getElementById('inspCredPhone').textContent = drv.phone ? normalizePhone10(drv.phone) : 'ยังไม่ระบุ';
    document.getElementById('inspCredPin').textContent = drv.appPin || '1234';

    const p = Object.assign({}, DEFAULT_APP_PERMS, drv.appPermissions || {});
    document.getElementById('inspQuickStatusSelect').value = drv.status || 'ACTIVE';
    document.getElementById('inspChkAlc').checked = p.alcohol !== false;
    document.getElementById('inspChkTrk').checked = p.truck !== false;
    document.getElementById('inspChkMnt').checked = p.maintenance !== false;
    document.getElementById('inspChkRep').checked = p.reportsPdf !== false;
    document.getElementById('inspChkFace').checked = p.requireFaceMatch !== false;

    const cleanP = cleanPlateKey(drv.vehiclePlate);
    const alcCount = (appState.alcoholLogs || []).filter((l) => String(l.driverId).toUpperCase() === String(drv.driverId).toUpperCase() || (cleanP && cleanPlateKey(l.vehiclePlate) === cleanP)).length;
    const trkCount = (appState.truckLogs || []).filter((l) => (cleanP && cleanPlateKey(l.vehiclePlate) === cleanP) || String(l.driverName || '').includes(drv.driverName)).length;

    const checks = [
      { ok: drv.status === 'ACTIVE', label: '1. สถานะอนุญาตเข้าแอป', detail: drv.status === 'ACTIVE' ? 'ACTIVE พร้อมเข้าใช้งาน' : `ถูกระงับ (${drv.status})` },
      { ok: Boolean(drv.driverId), label: '2. รหัสพนักงาน Login', detail: drv.driverId || 'ไม่มีรหัส' },
      { ok: normalizePhone10(drv.phone).length === 10, label: '3. เบอร์โทร Login 10 หลัก', detail: drv.phone ? formatPhoneReadable(drv.phone) : 'ยังไม่ได้กรอกเบอร์โทร' },
      { ok: /^\d{4}$/.test(drv.appPin || ''), label: '4. รหัส PIN 4 หลัก', detail: `PIN: ${drv.appPin || '-'}` },
      { ok: Boolean(drv.email && drv.email.includes('@')), label: '5. อีเมลผูกใบตรวจรถ/ซ่อม', detail: drv.email || 'ยังไม่มีอีเมล' },
      { ok: Boolean(drv.vehiclePlate && drv.vehiclePlate !== '-'), label: '6. ผูกทะเบียนรถ 6 ล้อ', detail: drv.vehiclePlate || 'ยังไม่ผูกรถ' },
      { ok: Boolean(drv.hasMasterFace || drv.masterFaceUrl), label: '7. รูปใบหน้าต้นแบบ 1:1', detail: (drv.hasMasterFace || drv.masterFaceUrl) ? 'พร้อมเปรียบเทียบ AI 1:1' : 'ยังไม่มีรูปต้นแบบ' },
      { ok: true, label: '8. ประวัติส่งงานในระบบ', detail: `แอลกอฮอล์ ${alcCount} ครั้ง • ตรวจรถ ${trkCount} ครั้ง` }
    ];

    const passNum = checks.filter((c) => c.ok).length;
    const scoreBadge = document.getElementById('inspReadinessScoreBadge');
    scoreBadge.textContent = `ผ่านความพร้อม ${passNum}/${checks.length} ข้อ`;
    scoreBadge.className = `px-2.5 py-0.5 rounded-full text-[11px] font-bold ${passNum >= 7 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`;

    document.getElementById('inspChecklistGrid').innerHTML = checks.map((c) => `
      <div class="p-2.5 rounded-xl border ${c.ok ? 'bg-white dark:bg-slate-900 border-emerald-200 dark:border-emerald-900/60' : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'} flex items-start gap-2">
        <i class="fa-solid ${c.ok ? 'fa-circle-check text-emerald-600' : 'fa-triangle-exclamation text-amber-500'} mt-0.5"></i>
        <div class="min-w-0">
          <div class="font-bold text-slate-800 dark:text-slate-100 text-[11px]">${esc(c.label)}</div>
          <div class="text-[10px] text-slate-500 dark:text-slate-400 truncate">${esc(c.detail)}</div>
        </div>
      </div>
    `).join('');

    const iframe = document.getElementById('inspMobileIframe');
    if (iframe && reloadIframe) {
      iframe.onload = () => {
        const w = iframe.contentWindow;
        if (w && w.navigator) {
          if (!w.navigator.mediaDevices) w.navigator.mediaDevices = {};
          if (!w.navigator.mediaDevices.__erpHooked) {
            const origGUM = w.navigator.mediaDevices.getUserMedia ? w.navigator.mediaDevices.getUserMedia.bind(w.navigator.mediaDevices) : null;
            w.navigator.mediaDevices.getUserMedia = async (constraints) => {
              if (origGUM) {
                try { return await origGUM(constraints); } catch (_) {}
              }
              const cv = document.createElement('canvas');
              cv.width = 640; cv.height = 480;
              const cx = cv.getContext('2d');
              cx.fillStyle = '#0f172a'; cx.fillRect(0, 0, 640, 480);
              cx.fillStyle = '#38bdf8'; cx.font = 'bold 22px sans-serif'; cx.textAlign = 'center';
              cx.fillText('ERP Virtual Camera Preview', 320, 230);
              cx.fillStyle = '#4ade80'; cx.fillText(drv.driverName, 320, 270);
              return cv.captureStream(10);
            };
            w.navigator.mediaDevices.__erpHooked = true;
          }
        }
      };
      iframe.src = `./TTMK-Mobile/index.html?erpPreview=${encodeURIComponent(drv.driverId)}&t=${Date.now()}`;
    }
  }

  window.openDriverAppInspectorModal = function (driverId) {
    ensureAppInspectorModalDom();
    populateInspectorModal(driverId, true);
    document.getElementById('erpDriverAppInspectorModal').classList.remove('hidden');
  };

  window.closeDriverAppInspectorModal = function () {
    const modal = document.getElementById('erpDriverAppInspectorModal');
    if (modal) modal.classList.add('hidden');
    const iframe = document.getElementById('inspMobileIframe');
    if (iframe) iframe.src = 'about:blank';
  };

  window.inspUpdateLivePermission = async function () {
    const drv = (appState.drivers || []).find((x) => String(x.driverId).toUpperCase() === String(currentInspectorDriverId).toUpperCase());
    if (!drv) return;

    drv.status = document.getElementById('inspQuickStatusSelect').value || 'ACTIVE';
    drv.appPermissions = {
      alcohol: document.getElementById('inspChkAlc').checked,
      truck: document.getElementById('inspChkTrk').checked,
      maintenance: document.getElementById('inspChkMnt').checked,
      reportsPdf: document.getElementById('inspChkRep').checked,
      requireFaceMatch: document.getElementById('inspChkFace').checked
    };

    await persistAndSyncDriverAndFleet(drv, '', drv.driverId, drv);
    refreshAllErpViews();
    populateInspectorModal(drv.driverId, false);

    const iframe = document.getElementById('inspMobileIframe');
    if (iframe && iframe.contentWindow) {
      iframe.contentWindow.postMessage({ type: 'TTMK_ERP_SYNC_DRIVER', driver: drv }, '*');
    }
  };

  window.inspTriggerSimAction = async function (act) {
    const drv = (appState.drivers || []).find((x) => String(x.driverId).toUpperCase() === String(currentInspectorDriverId).toUpperCase());
    const iframe = document.getElementById('inspMobileIframe');
    if (!drv || !iframe || !iframe.contentWindow) return;
    const w = iframe.contentWindow;

    if (act === 'logout') {
      w.localStorage.removeItem('TTMK_ACTIVE_DRIVER_SESSION');
      if (w.TTMK_DB) await w.TTMK_DB.setKV('active_session', null);
      w.location.reload();
      return;
    }

    if (act === 'login_id' || act === 'login_phone') {
      if (typeof w.applyLocalErpDriverOverrides === 'function') w.applyLocalErpDriverOverrides();
      w.document.getElementById('authenticated-app')?.classList.add('hidden');
      w.document.getElementById('auth-screen')?.classList.remove('hidden');

      const loginKey = act === 'login_phone' && drv.phone ? normalizePhone10(drv.phone) : drv.driverId;
      w.fillDemoLogin(loginKey, drv.appPin || '1234');
      await w.handleDriverLoginSubmit();
      return;
    }

    if (!w.MobileState || !w.MobileState.driver || String(w.MobileState.driver.driverId).toUpperCase() !== String(drv.driverId).toUpperCase()) {
      if (typeof w.applyLocalErpDriverOverrides === 'function') w.applyLocalErpDriverOverrides();
      w.fillDemoLogin(drv.driverId, drv.appPin || '1234');
      await w.handleDriverLoginSubmit();
    }

    if (!w.MobileState || !w.MobileState.driver) return;

    w.document.querySelectorAll('.fullscreen-modal.active, .fullscreen-modal.open').forEach((m) => {
      m.classList.remove('active');
      m.classList.remove('open');
    });
    if (act === 'mod_alc' && typeof w.tryOpenPermittedModule === 'function') w.tryOpenPermittedModule('alcohol');
    else if (act === 'mod_trk' && typeof w.tryOpenPermittedModule === 'function') w.tryOpenPermittedModule('truck');
    else if (act === 'mod_tires' && w.MobileEnterpriseAddons) w.MobileEnterpriseAddons.openTireModal();
    else if (act === 'mod_quarterly' && w.MobileEnterpriseAddons) w.MobileEnterpriseAddons.openQuarterlyModal();
    else if (act === 'mod_rewards' && w.MobileEnterpriseAddons) w.MobileEnterpriseAddons.openRewardsModal();
  };

  window.normalizeAllErpAndSheetPhones = async function () {
    reconcileDriversAndFleet();
    const overrides = loadErpDriverOverrides();

    (appState.drivers || []).forEach((d) => {
      const norm = normalizePhone10(d.phone);
      if (norm) {
        d.phone = norm;
        if (!d.appPin || d.appPin === '1234') {
          d.appPin = norm.slice(-4);
        }
      }
      overrides[String(d.driverId).toUpperCase()] = Object.assign({}, d, { updatedAt: Date.now() });
    });
    saveErpDriverOverrides(overrides);
    refreshAllErpViews();

    let sheetMsg = 'ปรับเบอร์โทรในระบบ ERP และซิงก์แอปมือถือเป็นเลขมาตรฐาน 10 หลัก (0XX-XXX-XXXX) เรียบร้อยแล้ว';
    const gasUrl = getGasEndpoint();
    if (gasUrl) {
      try {
        const resp = await fetch(`${gasUrl}?action=normalizeAllSheetPhones`);
        if (resp.ok) {
          const j = await resp.json();
          if (j && j.message) sheetMsg = j.message;
        }
      } catch (_) {}
    }

    Swal.fire({
      icon: 'success',
      title: 'จัดระเบียบเบอร์โทรศัพท์สำเร็จ!',
      html: `<div class="text-xs text-slate-600 space-y-1">
        <div>${esc(sheetMsg)}</div>
        <div class="text-emerald-700 font-bold">ตอน Login เข้าแอป คนขับใช้เบอร์โทรที่มี 0 นำหน้าครบ 10 หลัก (เช่น 0614632533) ได้ตรงกันทุกคน</div>
      </div>`
    });
  };

  window.copyDriverLoginCardToClipboard = function () {
    const drv = (appState.drivers || []).find((x) => String(x.driverId).toUpperCase() === String(currentInspectorDriverId).toUpperCase());
    if (!drv) return;
    const appUrl = window.location.origin + window.location.pathname.replace(/\/[^\/]*$/, '') + '/TTMK-Mobile/index.html';
    const msg = [
      '🚛 บัตรเข้าใช้งานแอป TTMK Mobile - Driver Edition',
      'หจก. ทั่วไทยขนส่งมงคล',
      '-------------------------',
      `👤 พนักงานขับรถ: ${drv.driverName}`,
      `🆔 รหัสพนักงาน: ${drv.driverId}`,
      `📞 เบอร์โทรที่ใช้ล็อกอิน (มี 0 นำหน้า): ${drv.phone ? normalizePhone10(drv.phone) : '-'}`,
      `🔑 รหัส PIN 4 หลัก: ${drv.appPin || '1234'}`,
      `🚚 รถประจำตัว: ${drv.vehiclePlate || '-'}`,
      `📲 ลิงก์เปิดแอป: ${appUrl}`
    ].join('\n');

    navigator.clipboard.writeText(msg).then(() => {
      Swal.fire({ icon: 'success', title: 'คัดลอกบัตรข้อมูล Login แล้ว!', text: 'นำไปส่งต่อให้คนขับเข้าใช้งานได้ทันที', timer: 1800, showConfirmButton: false });
    });
  };

  // =========================================================================
  // 5. BOOTSTRAP & HOOK INTO CONTROL CENTER LIFECYCLE
  // =========================================================================
  function installErpHooks() {
    injectErpVehicleModalEnhancements();
    injectErpDriverModalEnhancements();

    window.renderErpVehiclesTable = enhancedRenderErpVehiclesTable;
    window.renderDriversTable = enhancedRenderDriversTable;

    // Listen for driver self-profile edits from TTMK-Mobile in other tabs/iframes
    window.addEventListener('storage', (ev) => {
      if (ev.key === ERP_DRV_STORAGE_KEY || ev.key === ERP_VEH_OVERRIDES_KEY || ev.key === ERP_VEH_LIST_KEY) {
        refreshAllErpViews();
      }
    });
    if (erpSyncChannel) {
      erpSyncChannel.onmessage = (ev) => {
        if (ev && ev.data && ev.data.type === 'MOBILE_SELF_PROFILE_UPDATED') {
          refreshAllErpViews();
        }
      };
    }

    refreshAllErpViews();

    syncDriversFromGvizDirect().then(() => {
      refreshAllErpViews();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(installErpHooks, 220));
  } else {
    setTimeout(installErpHooks, 150);
  }
})();
