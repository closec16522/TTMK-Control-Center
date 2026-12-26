/**
 * =========================================================================
 * TTMK Enterprise ERP — Driver Master & Mobile App Login Access Controller
 * เชื่อมต่อ Tab 4 (ข้อมูลกองรถ 6 ล้อ ดีเซล/EV & ทะเบียนคนขับรถจริง)
 * เข้ากับฐานข้อมูล Google Sheet (Registered_Drivers) และแอป TTMK Mobile 100%
 * =========================================================================
 */
(function () {
  const ERP_DRV_STORAGE_KEY = 'TTMK_ERP_DRIVERS_OVERRIDES';
  const ERP_DRV_DELETED_KEY = 'TTMK_ERP_DELETED_DRIVERS';

  const DEFAULT_APP_PERMS = {
    alcohol: true,
    truck: true,
    maintenance: true,
    chatVoip: true,
    reportsPdf: true,
    requireFaceMatch: true
  };

  let erpMasterFaceTempBase64 = '';
  let erpLiveFaceStream = null;
  let currentInspectorDriverId = '';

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

  function cleanPlateKey(p) {
    return String(p || '').replace(/[^a-zA-Z0-9ก-๙]/g, '').replace(/(กทม|สระบุรี|อยุธยา|นครปฐม|ฉะเชิงเทรา|สบ|มค)/g, '').trim().toLowerCase();
  }

  function loadErpDriverOverrides() {
    try {
      const raw = localStorage.getItem(ERP_DRV_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function saveErpDriverOverrides(mapObj) {
    localStorage.setItem(ERP_DRV_STORAGE_KEY, JSON.stringify(mapObj));
  }

  function loadDeletedDriverIds() {
    try {
      const raw = localStorage.getItem(ERP_DRV_DELETED_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function saveDeletedDriverIds(arr) {
    localStorage.setItem(ERP_DRV_DELETED_KEY, JSON.stringify(arr));
  }

  function normalizeDriverRecord(d, fallbackIdx = 1) {
    const id = String(d.driverId || `DRV-${String(fallbackIdx).padStart(3, '0')}`).trim();
    const phoneNorm = normalizePhone10(d.phone || '');
    let perms = Object.assign({}, DEFAULT_APP_PERMS);
    if (d.appPermissions && typeof d.appPermissions === 'object') {
      perms = Object.assign(perms, d.appPermissions);
    } else if (typeof d.appPermissionsJson === 'string' && d.appPermissionsJson.trim().startsWith('{')) {
      try { perms = Object.assign(perms, JSON.parse(d.appPermissionsJson)); } catch (e) {}
    }

    const statusUpper = String(d.status || 'ACTIVE').trim().toUpperCase();
    const validStatus = ['ACTIVE', 'LOCKED', 'INACTIVE'].includes(statusUpper) ? statusUpper : 'ACTIVE';
    const masterUrl = d.masterFaceUrl || d.cdnFaceUrl || d.localFaceUrl || '';
    const hasFace = Boolean(d.hasMasterFace || (masterUrl && masterUrl.length > 5));

    return Object.assign({}, d, {
      driverId: id,
      driverName: String(d.driverName || d.name || 'ไม่ระบุชื่อ').trim(),
      phone: phoneNorm || String(d.phone || '').trim(),
      email: String(d.email || '').trim(),
      vehiclePlate: String(d.vehiclePlate || d.plate || '-').trim(),
      department: String(d.department || 'แผนกขนส่งสินค้าทั่วไป').trim(),
      status: validStatus,
      appPin: String(d.appPin || d.pin || deriveDefaultPin(phoneNorm, id)).trim(),
      appPermissions: perms,
      masterFaceUrl: masterUrl,
      hasMasterFace: hasFace
    });
  }

  // Ensure every truck's assigned driver in Fleet_Vehicles is linked to a real editable Driver record
  function reconcileDriversAndFleet() {
    if (!window.appState) return;
    if (!Array.isArray(appState.drivers)) appState.drivers = [];
    if (!Array.isArray(appState.vehicles)) appState.vehicles = [];

    const overrides = loadErpDriverOverrides();
    const deletedIds = new Set(loadDeletedDriverIds().map((x) => String(x).toUpperCase()));

    // Build lookup map of Phones from Alcohol_Logs to auto-recover blank phones in Registered_Drivers
    const alcPhoneLookup = {};
    (appState.alcoholLogs || []).forEach((log) => {
      const ph = normalizePhone10(log.phone || '');
      if (ph.length >= 9) {
        if (log.driverId) alcPhoneLookup['ID:' + String(log.driverId).trim().toUpperCase()] = ph;
        if (log.email) alcPhoneLookup['EM:' + String(log.email).trim().toLowerCase()] = ph;
        if (log.driverName) alcPhoneLookup['NM:' + String(log.driverName).trim()] = ph;
      }
    });

    // 1. Normalize existing drivers, auto-disambiguate duplicate IDs (e.g. DRV-021), & apply saved overrides
    const byId = new Map();
    appState.drivers.forEach((raw, idx) => {
      const norm = normalizeDriverRecord(raw, idx + 1);
      let keyUpper = norm.driverId.toUpperCase();
      if (deletedIds.has(keyUpper)) return;

      // Auto-recover missing phone from Alcohol_Logs
      if (!norm.phone || norm.phone.length < 9) {
        const recPh = alcPhoneLookup['ID:' + keyUpper] ||
                      (norm.email ? alcPhoneLookup['EM:' + norm.email.toLowerCase()] : '') ||
                      alcPhoneLookup['NM:' + norm.driverName];
        if (recPh) {
          norm.phone = recPh;
          if (!raw.appPin && !raw.pin) norm.appPin = deriveDefaultPin(recPh, norm.driverId);
        }
      }

      // Prevent duplicate Driver_ID rows (e.g. two different people both assigned DRV-021) from overwriting each other
      if (byId.has(keyUpper) && byId.get(keyUpper).driverName !== norm.driverName) {
        let suffixNum = 30;
        while (byId.has(`DRV-${String(suffixNum).padStart(3, '0')}`)) suffixNum++;
        norm.driverId = `DRV-${String(suffixNum).padStart(3, '0')}`;
        keyUpper = norm.driverId.toUpperCase();
      }

      const ov = overrides[keyUpper];
      const merged = ov ? normalizeDriverRecord(Object.assign({}, norm, ov), idx + 1) : norm;
      byId.set(keyUpper, merged);
    });

    // 2. Add any newly created drivers from overrides not yet in appState.drivers
    Object.keys(overrides).forEach((keyUpper) => {
      if (deletedIds.has(keyUpper)) return;
      if (!byId.has(keyUpper)) {
        byId.set(keyUpper, normalizeDriverRecord(overrides[keyUpper], byId.size + 1));
      }
    });

    // 3. Ensure every assigned driver on the 6-wheel Fleet table has a linked Driver record
    let autoSeq = byId.size + 1;
    appState.vehicles.forEach((veh) => {
      const drvName = String(veh.driver || '').trim();
      if (!drvName || drvName === '-') return;
      const vPlateKey = cleanPlateKey(veh.plate);

      let found = null;
      for (const drv of byId.values()) {
        const sameName = drv.driverName.replace(/^นาย\s*/, '').trim() === drvName.replace(/^นาย\s*/, '').trim() ||
                         drv.driverName.includes(drvName) || drvName.includes(drv.driverName);
        const dPlateKey = cleanPlateKey(drv.vehiclePlate);
        if (sameName || (vPlateKey && dPlateKey && vPlateKey === dPlateKey)) {
          found = drv;
          break;
        }
      }

      if (!found) {
        let newId = `DRV-${String(autoSeq).padStart(3, '0')}`;
        while (byId.has(newId.toUpperCase()) || deletedIds.has(newId.toUpperCase())) {
          autoSeq++;
          newId = `DRV-${String(autoSeq).padStart(3, '0')}`;
        }
        const fullPlate = veh.province ? `${veh.plate} ${veh.province}` : veh.plate;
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
        }, autoSeq);
        byId.set(newId.toUpperCase(), synth);
        autoSeq++;
      } else {
        // Keep Fleet row driver name synced if admin edited driver's name/plate in ERP
        const ov = overrides[found.driverId.toUpperCase()];
        if (ov && cleanPlateKey(ov.vehiclePlate) === vPlateKey && ov.driverName) {
          veh.driver = ov.driverName;
        }
      }
    });

    appState.drivers = Array.from(byId.values());
  }

  // Unified GAS Gateway fetch for Registered_Drivers (Isolated from public GViz per PDPA Vault Policy)
  async function syncDriversFromGvizDirect() {
    const gasUrl = (window.CONFIG && (CONFIG.GAS_URL || CONFIG.GAS_ALCOHOL_URL)) ||
      'https://script.google.com/macros/s/AKfycbxbyJ1yWNodowMh-OLxqBuFvH-Pk-TLwg7dRv_lwT7bbTJBu5MH_lhqxE3KwJ7lDH407g/exec';
    try {
      const sessionToken = (window.TTMK_GUARD && window.TTMK_GUARD.getActiveSession().token) || '';
      let driversArr = null;

      // 1. Primary: POST to Unified GAS Gateway VAULT_LIST_DRIVERS with Signed Session Token
      try {
        const postResp = await fetch(gasUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'VAULT_LIST_DRIVERS', sessionToken })
        });
        if (postResp.ok) {
          const postJson = await postResp.json();
          if (postJson && Array.isArray(postJson.drivers)) {
            driversArr = postJson.drivers;
          }
        }
      } catch (_) {}

      // 2. Secondary: GET ?action=listDrivers from GAS Gateway (still routed through GAS, NOT public GViz!)
      if (!driversArr) {
        const resp = await fetch(`${gasUrl}?action=listDrivers`);
        if (!resp.ok) return;
        const json = await resp.json();
        if (json && Array.isArray(json.drivers)) {
          driversArr = json.drivers;
        }
      }
      if (!Array.isArray(driversArr) || driversArr.length === 0) return;

      const parsed = [];
      driversArr.forEach((d, idx) => {
        const driverId = String(d.driverId || d.id || '').trim();
        const driverName = String(d.driverName || d.name || '').trim();
        if (!driverId && !driverName) return;
        if (driverId.toLowerCase() === 'driver_id') return;

        const masterRaw = String(d.masterFaceUrl || '');
        let directFace = masterRaw;
        const m = masterRaw.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) || masterRaw.match(/[?&]id=([a-zA-Z0-9_-]+)/);
        if (m && m[1]) directFace = `https://lh3.googleusercontent.com/d/${m[1]}`;

        parsed.push({
          driverId: driverId || `DRV-${String(idx + 1).padStart(3, '0')}`,
          driverName: driverName || 'ไม่ระบุชื่อ',
          email: d.email || '',
          phone: d.phone || '',
          vehiclePlate: d.vehiclePlate || d.plate || '',
          department: d.department || 'แผนกขนส่งสินค้าทั่วไป',
          status: d.status || 'ACTIVE',
          masterFaceUrl: directFace,
          hasMasterFace: Boolean((directFace && directFace.startsWith('http')) || d.hasBiometricTemplate),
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
      console.warn('GViz Registered_Drivers sync notice:', err);
    }
  }

  function findDriverForVehicle(veh) {
    if (!veh || !appState.drivers) return null;
    const vPlateKey = cleanPlateKey(veh.plate);
    const vName = String(veh.driver || '').replace(/^นาย\s*/, '').trim();

    let byPlate = appState.drivers.find((d) => vPlateKey && cleanPlateKey(d.vehiclePlate) === vPlateKey);
    if (byPlate) return byPlate;

    if (vName && vName !== '-') {
      return appState.drivers.find((d) => {
        const dn = String(d.driverName || '').replace(/^นาย\s*/, '').trim();
        return dn === vName || dn.includes(vName) || vName.includes(dn);
      }) || null;
    }
    return null;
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
      ${item(p.chatVoip, 'fa-headset', 'แชท 1:1 & โทรฟรี VoIP')}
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
  // 1. ENHANCED FLEET TABLE (Sub-Panel 1: แก้ไข พขร. & คุม Login ได้จากตารางกองรถทันที)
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

    const vehicles = appState.vehicles || [];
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
        ? '<span class="w-2 h-2 rounded-full bg-slate-400 inline-block"></span>'
        : linkedDrv.status === 'ACTIVE'
          ? '<span class="w-2 h-2 rounded-full bg-emerald-500 inline-block" title="อนุญาต Login แอปปกติ"></span>'
          : '<span class="w-2 h-2 rounded-full bg-rose-500 inline-block" title="ระงับการ Login แอป"></span>';

      const driverCellHtml = `
        <div class="flex flex-col gap-1">
          <div class="flex items-center gap-1.5 flex-wrap">
            ${drvStatusDot}
            <span class="font-bold text-slate-900 dark:text-white">${esc(linkedDrv ? linkedDrv.driverName : (v.driver || '-'))}</span>
            ${linkedDrv ? `<span class="px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-mono text-[10px] font-bold border border-indigo-200 dark:border-indigo-800">${esc(linkedDrv.driverId)}</span>` : ''}
          </div>
          ${linkedDrv ? `
            <div class="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
              โทร: ${esc(formatPhoneReadable(linkedDrv.phone))} • PIN: <strong class="text-blue-600 dark:text-blue-400">${esc(linkedDrv.appPin)}</strong>
            </div>
          ` : ''}
          <div class="flex items-center gap-1 mt-0.5">
            <button type="button" onclick="openErpDriverByFleet('${esc(v.fleetId)}')"
                    class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/70 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 transition inline-flex items-center gap-1">
              <i class="fa-solid fa-user-pen text-[9px]"></i> แก้ไข พขร.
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
                      title="แก้ไขข้อมูลรถ"
                      class="px-2 py-1 text-[11px] rounded-lg bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 hover:bg-amber-100 font-semibold border border-amber-200 dark:border-amber-800 transition">
                <i class="fa-solid fa-pen-to-square"></i>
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

  window.openErpDriverByFleet = function (fleetId) {
    reconcileDriversAndFleet();
    const veh = (appState.vehicles || []).find((v) => v.fleetId === fleetId);
    if (!veh) return;
    const drv = findDriverForVehicle(veh);
    if (drv) {
      openErpDriverModal(drv.driverId);
    } else {
      openErpDriverModal('');
      const plateIn = document.getElementById('erpDriverPlateInput');
      if (plateIn) plateIn.value = veh.province ? `${veh.plate} ${veh.province}` : veh.plate;
    }
  };

  // =========================================================================
  // 2. ENHANCED DRIVER MASTER TABLE (Sub-Panel 2: ควบคุม Login & สิทธิ์แอปครบวงจร)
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

    const filtered = (appState.drivers || []).filter((d) => {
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

      return `
        <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition border-b border-slate-100 dark:border-slate-800 text-xs ${isLocked ? 'opacity-80 bg-rose-50/30 dark:bg-rose-950/10' : ''}">
          <td class="py-2.5 px-3 font-mono font-bold text-blue-700 dark:text-blue-400">${esc(d.driverId)}</td>
          <td class="py-2.5 px-3">
            <span class="font-bold text-slate-900 dark:text-slate-100 block">${esc(d.driverName)}</span>
            <span class="text-[10px] text-slate-500">${esc(d.department || 'แผนกขนส่ง')}</span>
          </td>
          <td class="py-2.5 px-3 text-slate-600 dark:text-slate-400 text-[11px]">
            <div>${esc(d.email || '-')}</div>
            <div class="mt-0.5 font-mono text-[10px] text-indigo-600 dark:text-indigo-400 font-bold">
              PIN เข้าแอป: <span class="px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-950 border border-indigo-200 dark:border-indigo-800">${esc(d.appPin || '1234')}</span>
            </div>
          </td>
          <td class="py-2.5 px-3 font-mono">
            ${d.phone ? `<a href="tel:${esc(d.phone)}" class="text-blue-600 dark:text-blue-400 font-bold hover:underline">${esc(formatPhoneReadable(d.phone))}</a>` : '<span class="text-amber-600 font-semibold">ยังไม่ระบุเบอร์</span>'}
          </td>
          <td class="py-2.5 px-3 font-bold text-slate-800 dark:text-slate-200">${esc(d.vehiclePlate || '-')}</td>
          <td class="py-2.5 px-3">${renderPermIconsMini(d.appPermissions)}</td>
          <td class="py-2.5 px-3 text-center">${faceBadge}</td>
          <td class="py-2.5 px-3 text-center">${renderStatusBadgeHtml(d.status)}</td>
          <td class="py-2.5 px-3 text-right">
            <div class="inline-flex items-center gap-1 justify-end">
              <button type="button" onclick="if(window.openAdminChatForDriver) openAdminChatForDriver('${esc(d.driverId)}')"
                      title="เปิดห้องแชท 1:1 คุยกับ พขร. คนนี้ทันที"
                      class="px-2 py-1 text-[11px] rounded-lg bg-sky-50 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 hover:bg-sky-100 font-bold border border-sky-300 dark:border-sky-800 transition inline-flex items-center gap-1">
                <i class="fa-solid fa-comments"></i> แชท
              </button>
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
  // 3. UPGRADE #erpDriverModal WITH APP PIN, PERMISSIONS & MASTER FACE UPLOAD
  // =========================================================================
  function injectErpDriverModalEnhancements() {
    const form = document.getElementById('erpDriverForm');
    if (!form || document.getElementById('erpDriverPinInput')) return;

    // Add LOCKED option to status select
    const statusSel = document.getElementById('erpDriverStatusInput');
    if (statusSel && !statusSel.querySelector('option[value="LOCKED"]')) {
      const opt = document.createElement('option');
      opt.value = 'LOCKED';
      opt.textContent = 'LOCKED (ระงับสิทธิ์ Login แอปชั่วคราว)';
      statusSel.insertBefore(opt, statusSel.children[1] || null);
    }

    // Attach datalist of Fleet plates to erpDriverPlateInput
    const plateInput = document.getElementById('erpDriverPlateInput');
    if (plateInput) {
      plateInput.setAttribute('list', 'erpFleetPlatesDatalist');
      const dl = document.createElement('datalist');
      dl.id = 'erpFleetPlatesDatalist';
      form.appendChild(dl);
    }

    // Build App Login & Permissions Control Block before the submit buttons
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
              <img id="erpDriverFacePreview" src="" alt="Face" class="w-10 h-10 rounded-lg object-cover border border-slate-300 dark:border-slate-700 bg-slate-200 hidden">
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
            <input type="checkbox" id="erpPermChat" checked class="rounded text-blue-600">
            <span>💬 แชทศูนย์ควบคุม 1:1 & โทร VoIP</span>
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

    // Also add Status Filter & Simulator Launcher button to ERP Drivers Toolbar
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

    // Update Driver Table column 6 header label to "สิทธิ์ฟังก์ชันแอป"
    const driverThead = document.querySelector('#erpDriversPanel thead tr');
    if (driverThead && driverThead.children[5]) {
      driverThead.children[2].textContent = 'อีเมล & รหัส PIN';
      driverThead.children[5].textContent = 'สิทธิ์โมดูลในแอป';
      driverThead.children[7].textContent = 'สถานะ Login';
    }
  }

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
    if (dl && appState.vehicles) {
      dl.innerHTML = appState.vehicles.map((v) => {
        const fullP = v.province ? `${v.plate} ${v.province}` : v.plate;
        return `<option value="${esc(fullP)}">${esc(v.fleetId)} - ${esc(v.driver || '')}</option>`;
      }).join('');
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
        if (modalTitle) modalTitle.textContent = `แก้ไขข้อมูล พขร. & สิทธิ์แอป (${d.driverId})`;

        document.getElementById('erpDriverIdInput').value = d.driverId || '';
        document.getElementById('erpDriverNameInput').value = d.driverName || '';
        document.getElementById('erpDriverPhoneInput').value = d.phone || '';
        document.getElementById('erpDriverEmailInput').value = d.email || '';
        document.getElementById('erpDriverPlateInput').value = d.vehiclePlate || '';
        document.getElementById('erpDriverDeptInput').value = d.department || 'แผนกขนส่งด่วนพิเศษ';
        document.getElementById('erpDriverStatusInput').value = d.status || 'ACTIVE';
        document.getElementById('erpDriverPinInput').value = d.appPin || deriveDefaultPin(d.phone, d.driverId);

        const p = Object.assign({}, DEFAULT_APP_PERMS, d.appPermissions || {});
        document.getElementById('erpPermAlcohol').checked = p.alcohol !== false;
        document.getElementById('erpPermTruck').checked = p.truck !== false;
        document.getElementById('erpPermMaint').checked = p.maintenance !== false;
        document.getElementById('erpPermChat').checked = p.chatVoip !== false;
        document.getElementById('erpPermReports').checked = p.reportsPdf !== false;
        document.getElementById('erpPermFaceReq').checked = p.requireFaceMatch !== false;

        if (d.masterFaceUrl && facePrev) {
          facePrev.src = d.masterFaceUrl;
          facePrev.classList.remove('hidden');
        }
      }
    } else {
      if (editIdEl) editIdEl.value = '';
      if (modalTitle) modalTitle.textContent = 'เพิ่มพนักงานขับรถใหม่ & กำหนดสิทธิ์แอป';
      const nextId = `DRV-${String((appState.drivers || []).length + 1).padStart(3, '0')}`;
      document.getElementById('erpDriverIdInput').value = nextId;
      document.getElementById('erpDriverStatusInput').value = 'ACTIVE';
      document.getElementById('erpDriverPinInput').value = '1234';
      ['erpPermAlcohol', 'erpPermTruck', 'erpPermMaint', 'erpPermChat', 'erpPermReports', 'erpPermFaceReq'].forEach((cid) => {
        const el = document.getElementById(cid);
        if (el) el.checked = true;
      });
    }

    const modalEl = document.getElementById('erpDriverModal');
    if (modalEl) modalEl.classList.remove('hidden');
  };

  async function persistAndSyncDriverToBackend(driverRecord, newMasterFaceBase64 = '') {
    // 1. Save in localStorage override map (shared instantly with TTMK-Mobile on same origin)
    const overrides = loadErpDriverOverrides();
    overrides[String(driverRecord.driverId).toUpperCase()] = driverRecord;
    saveErpDriverOverrides(overrides);

    // Ensure not in deleted list
    const del = loadDeletedDriverIds().filter((x) => String(x).toUpperCase() !== String(driverRecord.driverId).toUpperCase());
    saveDeletedDriverIds(del);

    // 2. Bidirectional sync with Fleet_Vehicles table (update assigned driver name on matching truck)
    const targetPlateKey = cleanPlateKey(driverRecord.vehiclePlate);
    if (targetPlateKey && Array.isArray(appState.vehicles)) {
      let fleetChanged = false;
      appState.vehicles.forEach((v) => {
        if (cleanPlateKey(v.plate) === targetPlateKey) {
          v.driver = driverRecord.driverName;
          fleetChanged = true;
        }
      });
      if (fleetChanged && typeof saveErpVehicles === 'function') {
        saveErpVehicles();
      }
    }

    // 3. Push live to Google Apps Script -> Google Sheet (Registered_Drivers)
    if (window.CONFIG && CONFIG.GAS_URL) {
      try {
        await fetch(CONFIG.GAS_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'registerDriver',
            driverId: driverRecord.driverId,
            driverName: driverRecord.driverName,
            email: driverRecord.email || `${driverRecord.driverId.toLowerCase()}@ttmk.co.th`,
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
  }

  window.saveErpDriverFromModal = async function () {
    const editId = document.getElementById('erpDriverEditId')?.value.trim();
    const driverId = document.getElementById('erpDriverIdInput')?.value.trim();
    const driverName = document.getElementById('erpDriverNameInput')?.value.trim();
    const phoneRaw = document.getElementById('erpDriverPhoneInput')?.value.trim();
    const pinRaw = document.getElementById('erpDriverPinInput')?.value.trim() || '1234';

    if (!driverId || !driverName) {
      Swal.fire({ icon: 'warning', title: 'ข้อมูลไม่ครบถ้วน', text: 'กรุณาระบุรหัส พขร. และชื่อ-นามสกุล' });
      return;
    }
    if (!/^\d{4}$/.test(pinRaw)) {
      Swal.fire({ icon: 'warning', title: 'รหัส PIN ต้องเป็นตัวเลข 4 หลัก', text: 'เช่น 1234 หรือ 4 ตัวท้ายเบอร์โทรศัพท์' });
      return;
    }

    const phoneNorm = normalizePhone10(phoneRaw);
    const emailVal = document.getElementById('erpDriverEmailInput')?.value.trim() || `${driverId.toLowerCase().replace(/[^a-z0-9]/g, '')}@ttmk.co.th`;
    const plateVal = document.getElementById('erpDriverPlateInput')?.value.trim() || '-';
    const deptVal = document.getElementById('erpDriverDeptInput')?.value || 'แผนกขนส่งด่วนพิเศษ';
    const statusVal = document.getElementById('erpDriverStatusInput')?.value || 'ACTIVE';

    const perms = {
      alcohol: Boolean(document.getElementById('erpPermAlcohol')?.checked),
      truck: Boolean(document.getElementById('erpPermTruck')?.checked),
      maintenance: Boolean(document.getElementById('erpPermMaint')?.checked),
      chatVoip: Boolean(document.getElementById('erpPermChat')?.checked),
      reportsPdf: Boolean(document.getElementById('erpPermReports')?.checked),
      requireFaceMatch: Boolean(document.getElementById('erpPermFaceReq')?.checked)
    };

    const existingIdx = (appState.drivers || []).findIndex(
      (x) => String(x.driverId).toUpperCase() === String(editId || driverId).toUpperCase()
    );
    const prevObj = existingIdx >= 0 ? appState.drivers[existingIdx] : {};

    const updated = normalizeDriverRecord(Object.assign({}, prevObj, {
      driverId,
      driverName,
      phone: phoneNorm || phoneRaw,
      email: emailVal,
      vehiclePlate: plateVal,
      department: deptVal,
      status: statusVal,
      appPin: pinRaw,
      appPermissions: perms,
      masterFaceUrl: erpMasterFaceTempBase64 || prevObj.masterFaceUrl || '',
      hasMasterFace: Boolean(erpMasterFaceTempBase64 || prevObj.hasMasterFace || prevObj.masterFaceUrl)
    }));

    if (existingIdx >= 0) {
      appState.drivers[existingIdx] = updated;
    } else {
      appState.drivers.push(updated);
    }

    closeErpDriverModal();
    Swal.fire({ title: 'กำลังบันทึกข้อมูล พขร. & ซิงก์สิทธิ์เข้าแอป...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    await persistAndSyncDriverToBackend(updated, erpMasterFaceTempBase64);

    enhancedRenderErpVehiclesTable();
    enhancedRenderDriversTable();
    if (typeof updateBadges === 'function') updateBadges();
    if (typeof updateErpKpis === 'function') updateErpKpis();
    if (typeof populatePlateSelect === 'function') populatePlateSelect();

    Swal.fire({
      icon: 'success',
      title: 'อัปเดตข้อมูล พขร. & สิทธิ์แอปสำเร็จ!',
      html: `<div class="text-xs text-slate-600 space-y-1">
        <div><b>${esc(updated.driverName)}</b> (${esc(updated.driverId)}) • รถประจำ: <b>${esc(updated.vehiclePlate)}</b></div>
        <div>สถานะ Login แอป: <b>${esc(updated.status)}</b> • รหัส PIN: <b>${esc(updated.appPin)}</b></div>
      </div>`,
      timer: 2100,
      showConfirmButton: false
    });
  };

  window.toggleDriverAppLock = async function (driverId) {
    reconcileDriversAndFleet();
    const drv = (appState.drivers || []).find((x) => String(x.driverId).toUpperCase() === String(driverId).toUpperCase());
    if (!drv) return;
    drv.status = drv.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE';
    await persistAndSyncDriverToBackend(drv);
    enhancedRenderErpVehiclesTable();
    enhancedRenderDriversTable();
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
      text: `ต้องการลบข้อมูลคุณ ${drv.driverName} (${drv.driverId}) และตัดสิทธิ์เข้าใช้งานแอปหรือไม่?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'ใช่, ลบและตัดสิทธิ์',
      cancelButtonText: 'ยกเลิก'
    }).then((res) => {
      if (!res.isConfirmed) return;
      appState.drivers.splice(idx, 1);
      const del = loadDeletedDriverIds();
      del.push(drv.driverId);
      saveDeletedDriverIds(del);

      const ov = loadErpDriverOverrides();
      delete ov[String(drv.driverId).toUpperCase()];
      saveErpDriverOverrides(ov);

      enhancedRenderErpVehiclesTable();
      enhancedRenderDriversTable();
      if (typeof updateBadges === 'function') updateBadges();
      if (typeof updateErpKpis === 'function') updateErpKpis();
      Swal.fire({ icon: 'success', title: 'ลบข้อมูลเรียบร้อย', timer: 1300, showConfirmButton: false });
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
        <!-- Header -->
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

        <!-- Body Grid -->
        <div class="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1">
          <!-- Left 7 Cols: Readiness Checklist + Live Permission Switches -->
          <div class="lg:col-span-7 space-y-4 text-xs">
            <!-- Credentials Card -->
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

            <!-- 8-Point Readiness Audit -->
            <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
              <div class="font-extrabold text-slate-800 dark:text-white flex items-center justify-between">
                <span><i class="fa-solid fa-clipboard-check text-emerald-600 mr-1"></i> ตรวจสอบความพร้อมก่อนใช้งานแอปครบ 8 รายการ</span>
                <span id="inspReadinessScoreBadge" class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">-</span>
              </div>
              <div id="inspChecklistGrid" class="grid grid-cols-1 sm:grid-cols-2 gap-2"></div>
            </div>

            <!-- Real-time Switch Controls -->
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
                  <span class="font-bold">💬 4. แชทศูนย์ควบคุม & โทร VoIP</span>
                  <input type="checkbox" id="inspChkChat" onchange="inspUpdateLivePermission()" class="w-4 h-4">
                </label>
                <label class="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <span class="font-bold">📄 5. รายงานส่วนตัว & เซ็น PDF</span>
                  <input type="checkbox" id="inspChkRep" onchange="inspUpdateLivePermission()" class="w-4 h-4">
                </label>
                <label class="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <span class="font-bold">👤 6. บังคับสแกนหน้า 1:1 ก่อนเป่า</span>
                  <input type="checkbox" id="inspChkFace" onchange="inspUpdateLivePermission()" class="w-4 h-4">
                </label>
              </div>
            </div>
          </div>

          <!-- Right 5 Cols: Embedded Live Mobile App Tester for This Exact Driver -->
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
              <button type="button" onclick="inspTriggerSimAction('mod_mnt')" class="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold border border-slate-300 dark:border-slate-700">🔧 แจ้งซ่อม</button>
              <button type="button" onclick="inspTriggerSimAction('tab_chat')" class="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold border border-slate-300 dark:border-slate-700">💬 แชท/VoIP</button>
              <button type="button" onclick="inspTriggerSimAction('tab_rep')" class="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold border border-slate-300 dark:border-slate-700">📄 เซ็น PDF</button>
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
    document.getElementById('inspChkChat').checked = p.chatVoip !== false;
    document.getElementById('inspChkRep').checked = p.reportsPdf !== false;
    document.getElementById('inspChkFace').checked = p.requireFaceMatch !== false;

    // Count historical logs for this driver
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
        // Inject virtual camera fallback inside preview iframe so admin can test camera steps effortlessly
        const w = iframe.contentWindow;
        if (w && w.navigator) {
          if (!w.navigator.mediaDevices) w.navigator.mediaDevices = {};
          if (!w.navigator.mediaDevices.__erpHooked) {
            const origGUM = w.navigator.mediaDevices.getUserMedia ? w.navigator.mediaDevices.getUserMedia.bind(w.navigator.mediaDevices) : null;
            w.navigator.mediaDevices.getUserMedia = async (constraints) => {
              if (origGUM) {
                try { return await origGUM(constraints); } catch (e) {}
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
      chatVoip: document.getElementById('inspChkChat').checked,
      reportsPdf: document.getElementById('inspChkRep').checked,
      requireFaceMatch: document.getElementById('inspChkFace').checked
    };

    await persistAndSyncDriverToBackend(drv);
    enhancedRenderErpVehiclesTable();
    enhancedRenderDriversTable();
    populateInspectorModal(drv.driverId, false);

    // Notify embedded mobile app iframe immediately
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
      // Reload drivers list inside iframe from latest ERP overrides first
      if (typeof w.applyLocalErpDriverOverrides === 'function') {
        w.applyLocalErpDriverOverrides();
      }
      w.document.getElementById('authenticated-app')?.classList.add('hidden');
      w.document.getElementById('auth-screen')?.classList.remove('hidden');

      const loginKey = act === 'login_phone' && drv.phone ? normalizePhone10(drv.phone) : drv.driverId;
      w.fillDemoLogin(loginKey, drv.appPin || '1234');
      await w.handleDriverLoginSubmit();
      return;
    }

    // Ensure logged in before testing module buttons
    if (!w.MobileState || !w.MobileState.driver || String(w.MobileState.driver.driverId).toUpperCase() !== String(drv.driverId).toUpperCase()) {
      if (typeof w.applyLocalErpDriverOverrides === 'function') w.applyLocalErpDriverOverrides();
      w.fillDemoLogin(drv.driverId, drv.appPin || '1234');
      await w.handleDriverLoginSubmit();
    }

    if (!w.MobileState || !w.MobileState.driver) return; // Blocked due to LOCKED/INACTIVE

    w.document.querySelectorAll('.fullscreen-modal.active').forEach((m) => m.classList.remove('active'));
    if (act === 'mod_alc' && typeof w.tryOpenPermittedModule === 'function') w.tryOpenPermittedModule('alcohol');
    else if (act === 'mod_trk' && typeof w.tryOpenPermittedModule === 'function') w.tryOpenPermittedModule('truck');
    else if (act === 'mod_mnt' && typeof w.tryOpenPermittedModule === 'function') w.tryOpenPermittedModule('maintenance');
    else if (act === 'tab_chat' && typeof w.trySwitchPermittedTab === 'function') w.trySwitchPermittedTab('chat');
    else if (act === 'tab_rep' && typeof w.trySwitchPermittedTab === 'function') w.trySwitchPermittedTab('reports');
  };

  window.normalizeAllErpAndSheetPhones = async function () {
    reconcileDriversAndFleet();
    let fixedCount = 0;
    const overrides = loadErpDriverOverrides();

    (appState.drivers || []).forEach((d) => {
      const norm = normalizePhone10(d.phone);
      if (norm && norm !== d.phone) fixedCount++;
      if (norm) {
        d.phone = norm;
        if (!d.appPin || d.appPin === '1234') {
          d.appPin = norm.slice(-4);
        }
      }
      overrides[String(d.driverId).toUpperCase()] = d;
    });
    saveErpDriverOverrides(overrides);
    enhancedRenderErpVehiclesTable();
    enhancedRenderDriversTable();

    let sheetMsg = 'ปรับเบอร์โทรในระบบ ERP และซิงก์แอปมือถือเป็นเลขมาตรฐาน 10 หลัก (0XX-XXX-XXXX) เรียบร้อยแล้ว';
    if (window.CONFIG && CONFIG.GAS_URL) {
      try {
        const resp = await fetch(`${CONFIG.GAS_URL}?action=normalizeAllSheetPhones`);
        if (resp.ok) {
          const j = await resp.json();
          if (j && j.message) sheetMsg = j.message;
        }
      } catch (e) {}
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
      Swal.fire({ icon: 'success', title: 'คัดลอกบัตรข้อมูล Login แล้ว!', text: 'นำไปวางส่งในห้องแชทหรือ LINE ให้คนขับได้ทันที', timer: 1800, showConfirmButton: false });
    });
  };

  // =========================================================================
  // 5. BOOTSTRAP & HOOK INTO CONTROL CENTER LIFECYCLE
  // =========================================================================
  function installErpHooks() {
    injectErpDriverModalEnhancements();

    // Override table renderers with our ERP-linked versions
    window.renderErpVehiclesTable = enhancedRenderErpVehiclesTable;
    window.renderDriversTable = enhancedRenderDriversTable;

    // Hook Vehicle Save so changing driver name on a truck syncs back to Driver Master
    const origSaveVeh = window.saveErpVehicleFromModal;
    if (typeof origSaveVeh === 'function' && !origSaveVeh.__erpWrapped) {
      const wrapped = function () {
        origSaveVeh();
        reconcileDriversAndFleet();
        enhancedRenderErpVehiclesTable();
        enhancedRenderDriversTable();
      };
      wrapped.__erpWrapped = true;
      window.saveErpVehicleFromModal = wrapped;
    }

    reconcileDriversAndFleet();
    enhancedRenderErpVehiclesTable();
    enhancedRenderDriversTable();

    // Also pull fresh Registered_Drivers via GViz
    syncDriversFromGvizDirect().then(() => {
      enhancedRenderErpVehiclesTable();
      enhancedRenderDriversTable();
      if (typeof updateBadges === 'function') updateBadges();
      if (typeof updateErpKpis === 'function') updateErpKpis();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(installErpHooks, 300));
  } else {
    setTimeout(installErpHooks, 200);
  }
})();
