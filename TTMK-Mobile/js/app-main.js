/**
 * ==========================================================================
 * TTMK Mobile - Driver Edition | Main App Controller, Auth & Accessibility
 * - Persistent Top Accessibility Toolbar (Theme Switcher + 100/120/140% Font Scale)
 * - Unified Driver Auth (Driver ID / Phone + 4-Digit PIN + Persistent Session)
 * - 4-Tab Bottom Navigation Bar & Profile Signature Manager
 * ==========================================================================
 */

/* ==========================================================================
   1. ACCESSIBILITY TOOLBAR (Theme Switcher & Dynamic Font Scaling)
   ========================================================================== */
function applySavedAccessibilityPrefs() {
  const savedTheme = localStorage.getItem('TTMK_MOBILE_THEME') || 'daylight';
  const savedScale = localStorage.getItem('TTMK_MOBILE_FONT_SCALE') || '100';
  setAppTheme(savedTheme);
  setFontScale(savedScale);
}

function toggleAppTheme() {
  const current = document.body.getAttribute('data-theme') || 'daylight';
  const next = current === 'daylight' ? 'night' : 'daylight';
  setAppTheme(next);
}

function setAppTheme(themeName) {
  document.body.setAttribute('data-theme', themeName);
  localStorage.setItem('TTMK_MOBILE_THEME', themeName);
  const label = document.getElementById('themeBtnLabel');
  const icon = document.getElementById('themeBtnIcon');
  if (label && icon) {
    if (themeName === 'night') {
      icon.className = 'fa-solid fa-moon';
      icon.style.color = '#38bdf8';
      label.textContent = 'โหมดกลางคืน';
    } else {
      icon.className = 'fa-solid fa-sun';
      icon.style.color = '#d97706';
      label.textContent = 'โหมดกลางวัน';
    }
  }
}

// Dynamic VisualViewport Height Sync for iPhone Safari (Address bar + Virtual Keyboard)
(function syncSafariDynamicViewportHeight() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const applyVh = () => {
    const h = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
    if (h > 200) {
      document.documentElement.style.setProperty('--app-vh', `${Math.round(h)}px`);
    }
  };
  applyVh();
  window.addEventListener('resize', applyVh, { passive: true });
  window.addEventListener('orientationchange', () => setTimeout(applyVh, 150), { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', applyVh, { passive: true });
  }
})();

function setFontScale(scaleStr) {
  document.documentElement.setAttribute('data-font-scale', scaleStr);
  localStorage.setItem('TTMK_MOBILE_FONT_SCALE', scaleStr);
  ['100', '120', '140'].forEach((s) => {
    const btn = document.getElementById(`fontScaleBtn_${s}`);
    if (btn) btn.classList.toggle('active', s === scaleStr);
  });
}

/* ==========================================================================
   2. UNIFIED DRIVER AUTH & PERSISTENT SESSION
   ========================================================================== */
function checkPhoneLeadingZeroRule(rawVal) {
  const trimmed = String(rawVal || '').trim();
  if (!trimmed) return { isPhone: false, missingZero: false, suggestedPhone: '' };
  if (trimmed.includes('@') || /[a-zA-Zก-๙]/.test(trimmed)) {
    return { isPhone: false, missingZero: false, suggestedPhone: '' };
  }
  // Allow exact non-phone numeric Driver_ID (e.g., '1234567' in Registered_Drivers)
  const isExactDriverId = (MobileState.driversList || []).some(
    (d) => String(d.driverId || '').trim() === trimmed && !trimmed.startsWith('0') && trimmed.replace(/\D/g, '').length < 9
  );
  if (isExactDriverId) {
    return { isPhone: false, missingZero: false, suggestedPhone: '' };
  }
  if (/^[\d\s\-+()]+$/.test(trimmed)) {
    const digits = trimmed.replace(/\D/g, '');
    if (!trimmed.startsWith('0')) {
      const norm = normalizeThaiPhone(trimmed);
      const suggested = norm.startsWith('0') ? norm : ('0' + digits);
      return { isPhone: true, missingZero: true, suggestedPhone: suggested };
    }
    return { isPhone: true, missingZero: false, suggestedPhone: normalizeThaiPhone(trimmed) };
  }
  return { isPhone: false, missingZero: false, suggestedPhone: '' };
}

function applySuggestedLeadingZeroPhone(suggestedPhone) {
  const inp = document.getElementById('loginIdOrPhoneInput');
  if (!inp) return;
  inp.value = suggestedPhone;
  previewRecognizedDriverOnInput(suggestedPhone);
  inp.focus();
}

function fillDemoLogin(idOrPhone, pin) {
  let loginVal = String(idOrPhone || '').trim();
  const rule = checkPhoneLeadingZeroRule(loginVal);
  if (rule.isPhone && rule.missingZero && rule.suggestedPhone) {
    loginVal = rule.suggestedPhone;
  }
  document.getElementById('loginIdOrPhoneInput').value = loginVal;
  document.getElementById('loginPinInput').value = pin;
  previewRecognizedDriverOnInput(loginVal);
}

function previewRecognizedDriverOnInput(rawVal) {
  const hintEl = document.getElementById('loginRecognizedHint');
  if (!hintEl) return;
  const trimmed = String(rawVal || '').trim();
  if (trimmed.length < 3) {
    hintEl.classList.add('hidden');
    return;
  }

  if (typeof applyLocalErpDriverOverrides === 'function') applyLocalErpDriverOverrides();

  const zeroRule = checkPhoneLeadingZeroRule(trimmed);
  if (zeroRule.isPhone && zeroRule.missingZero) {
    hintEl.classList.remove('hidden');
    hintEl.className = 'badge-pill badge-warn';
    hintEl.style.display = 'flex';
    hintEl.style.cursor = 'pointer';
    hintEl.onclick = () => applySuggestedLeadingZeroPhone(zeroRule.suggestedPhone);
    hintEl.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> ต้องใส่เลข 0 นำหน้าทุกครั้ง — แตะเพื่อแก้เป็น <strong>${zeroRule.suggestedPhone}</strong>`;
    return;
  }
  hintEl.onclick = null;
  hintEl.style.cursor = 'default';

  const candidates = findCandidateDriversForLogin(trimmed);
  hintEl.classList.remove('hidden');

  if (candidates.length > 0) {
    const d = candidates[0];
    const normPh = normalizeThaiPhone(d.phone);
    const fmtPh = normPh.length === 10 ? `${normPh.slice(0, 3)}-${normPh.slice(3, 6)}-${normPh.slice(6)}` : (d.phone || '-');
    hintEl.className = 'badge-pill badge-pass';
    hintEl.style.display = 'flex';
    hintEl.innerHTML = `<i class="fa-solid fa-user-check"></i> พบข้อมูล: ${d.driverName} (${d.driverId}) • เบอร์ ${fmtPh}`;
  } else {
    const asPhone = normalizeThaiPhone(trimmed);
    if (trimmed.startsWith('0') && asPhone.length === 10) {
      hintEl.className = 'badge-pill badge-warn';
      hintEl.style.display = 'flex';
      hintEl.innerHTML = `<i class="fa-solid fa-phone"></i> เบอร์โทร: ${asPhone.slice(0, 3)}-${asPhone.slice(3, 6)}-${asPhone.slice(6)} (ไม่พบในรายชื่อ)`;
    } else {
      hintEl.classList.add('hidden');
    }
  }
}

function findCandidateDriversForLogin(rawUser) {
  const trimmed = String(rawUser || '').trim();
  if (!trimmed) return [];

  // Enforce leading 0 rule whenever logging in via phone number
  const zeroRule = checkPhoneLeadingZeroRule(trimmed);
  if (zeroRule.isPhone && zeroRule.missingZero) {
    return [];
  }

  const cleanUpper = trimmed.toUpperCase();
  const normId = typeof normalizeDriverIdInput === 'function' ? normalizeDriverIdInput(trimmed) : cleanUpper;
  const cleanPhone = trimmed.startsWith('0') ? normalizeThaiPhone(trimmed) : '';
  const lowerEmail = trimmed.toLowerCase();

  return (MobileState.driversList || []).filter((d) => {
    const dIdUpper = String(d.driverId || '').trim().toUpperCase();
    // 1. Match Driver ID (exact or normalized e.g. drv1 -> DRV-001)
    if (dIdUpper === cleanUpper || dIdUpper === normId) return true;
    // 2. Match 0-prefixed 10-digit Thai Phone against normalized Sheet phone (even if Sheet dropped 0)
    const drvPhoneNorm = normalizeThaiPhone(d.phone || '');
    if (cleanPhone.startsWith('0') && cleanPhone.length >= 9 && drvPhoneNorm && drvPhoneNorm === cleanPhone) return true;
    // 3. Fallback Email match (for drivers whose phone in Google Sheets is blank)
    if (lowerEmail.includes('@') && String(d.email || '').trim().toLowerCase() === lowerEmail) return true;
    return false;
  });
}

async function handleDriverLoginSubmit(e) {
  if (e) e.preventDefault();
  if (typeof applyLocalErpDriverOverrides === 'function') {
    applyLocalErpDriverOverrides();
  }

  const rawUser = document.getElementById('loginIdOrPhoneInput').value.trim();
  const rawPin = document.getElementById('loginPinInput').value.trim();

  // Enforce leading '0' every single time when logging in by phone number
  const zeroRule = checkPhoneLeadingZeroRule(rawUser);
  if (zeroRule.isPhone && zeroRule.missingZero) {
    const fixRes = await Swal.fire({
      icon: 'warning',
      title: 'กรุณาใส่เลข 0 นำหน้าทุกครั้ง',
      text: `การเข้าสู่ระบบด้วยเบอร์โทรศัพท์ ต้องพิมพ์เลข 0 นำหน้าให้ครบ 10 หลักเสมอ (เช่น ${zeroRule.suggestedPhone})`,
      showCancelButton: true,
      confirmButtonText: `เติม 0 นำหน้า (${zeroRule.suggestedPhone})`,
      cancelButtonText: 'แก้ไขเอง'
    });
    if (fixRes.isConfirmed && zeroRule.suggestedPhone) {
      applySuggestedLeadingZeroPhone(zeroRule.suggestedPhone);
    }
    return;
  }

  if (!rawUser || rawPin.length !== 4) {
    Swal.fire({ icon: 'warning', title: 'กรุณากรอกข้อมูลให้ครบ', text: 'ระบุเบอร์โทรศัพท์ (มี 0 นำหน้าครบ 10 หลัก) หรือรหัสพนักงาน คู่กับรหัส PIN 4 หลัก' });
    return;
  }

  const candidates = findCandidateDriversForLogin(rawUser);

  if (candidates.length === 0) {
    Swal.fire({
      icon: 'error',
      title: 'ไม่พบข้อมูลพนักงานขับรถ',
      text: 'ตรวจสอบรหัสพนักงาน เบอร์โทรศัพท์ หรืออีเมลอีกครั้ง หรือให้เจ้าหน้าที่เพิ่มข้อมูลในเมนู ERP กองรถ & พขร.'
    });
    return;
  }

  // Match PIN across candidates (supports duplicate Driver_IDs like DRV-021 disambiguated by their own phone's last 4 digits / PIN!)
  const checkPinForDriver = (d) => {
    const expectedPin = String(d.appPin || d.pin || '1234');
    const phoneTail = normalizeThaiPhone(d.phone || '').slice(-4);
    const hasExplicitErpPin = Boolean(d.appPin);
    return hasExplicitErpPin
      ? rawPin === expectedPin
      : (rawPin === expectedPin || (phoneTail.length === 4 && rawPin === phoneTail) || rawPin === '1234');
  };

  const matched = candidates.find(checkPinForDriver) || candidates[0];

  // Enforce ERP Account Status (ACTIVE vs LOCKED / INACTIVE)
  const acctStatus = String(matched.status || 'ACTIVE').toUpperCase();
  if (acctStatus !== 'ACTIVE') {
    Swal.fire({
      icon: 'error',
      title: acctStatus === 'LOCKED' ? '🔒 บัญชีถูกระงับสิทธิ์ชั่วคราว' : '🚫 บัญชีไม่อนุญาตให้เข้าใช้งาน',
      text: `รหัส ${matched.driverId} (${matched.driverName}) ถูกตั้งสถานะเป็น ${acctStatus} จากระบบ ERP ศูนย์ควบคุม กรุณาติดต่อเจ้าหน้าที่ TSM`
    });
    return;
  }

  if (!checkPinForDriver(matched)) {
    Swal.fire({ icon: 'error', title: 'รหัส PIN 4 หลักไม่ถูกต้อง', text: 'ใช้รหัส 4 ตัวท้ายของเบอร์โทรศัพท์ หรือรหัส PIN ที่ศูนย์ควบคุมกำหนด' });
    return;
  }

  // Restore real saved signature without overwriting it with a sample on revisit
  const realSig = await resolveSavedSignatureForDriver(matched.driverId);
  matched.savedSignature = realSig || matched.savedSignature || createSampleSignatureDataUri(matched.driverName);

  await activateDriverSession(matched);
}

function getLocalPersistentSigMap() {
  try {
    return JSON.parse(localStorage.getItem('TTMK_PERSISTENT_SIGNATURES_V2') || '{}');
  } catch (e) {
    return {};
  }
}

async function resolveSavedSignatureForDriver(driverId) {
  const key = String(driverId || '').toUpperCase();
  const localMap = getLocalPersistentSigMap();
  if (localMap[key]) return localMap[key];
  const idbMap = (await TTMK_DB.getKV('driver_signatures')) || {};
  if (idbMap[driverId] || idbMap[key]) {
    const sig = idbMap[driverId] || idbMap[key];
    localMap[key] = sig;
    localStorage.setItem('TTMK_PERSISTENT_SIGNATURES_V2', JSON.stringify(localMap));
    return sig;
  }
  return '';
}

window.persistMasterSignatureSilently = async function (dataUrl) {
  if (!MobileState.driver || !dataUrl) return;
  const key = String(MobileState.driver.driverId || '').toUpperCase();
  MobileState.driver.savedSignature = dataUrl;
  const localMap = getLocalPersistentSigMap();
  localMap[key] = dataUrl;
  localStorage.setItem('TTMK_PERSISTENT_SIGNATURES_V2', JSON.stringify(localMap));

  const savedSigMap = (await TTMK_DB.getKV('driver_signatures')) || {};
  savedSigMap[MobileState.driver.driverId] = dataUrl;
  savedSigMap[key] = dataUrl;
  await TTMK_DB.setKV('driver_signatures', savedSigMap);

  localStorage.setItem('TTMK_ACTIVE_DRIVER_SESSION', JSON.stringify(MobileState.driver));
  await TTMK_DB.setKV('active_session', MobileState.driver);

  const badge = document.getElementById('profSigSavedStatusBadge');
  if (badge) {
    badge.className = 'badge-pill badge-pass';
    badge.innerHTML = '<i class="fa-solid fa-check"></i> จำลายเซ็นแล้ว';
  }
};

function getDriverModulePermissions() {
  if (!MobileState.driver) return DEFAULT_DRIVER_APP_PERMS;
  return Object.assign({}, DEFAULT_DRIVER_APP_PERMS, MobileState.driver.appPermissions || {});
}

function renderDriverModulePermissionLocks() {
  const perms = getDriverModulePermissions();
  const checks = [
    { id: 'btnLaunchAlc', ok: perms.alcohol },
    { id: 'btnLaunchTrk', ok: perms.truck },
    { id: 'btnLaunchMnt', ok: perms.maintenance }
  ];
  checks.forEach((b) => {
    const el = document.getElementById(b.id);
    if (el) el.style.opacity = b.ok ? '1' : '0.55';
  });
}

function tryOpenPermittedModule(modKey) {
  const perms = getDriverModulePermissions();
  if (modKey === 'alcohol') {
    if (!perms.alcohol) {
      Swal.fire({ icon: 'warning', title: '🔒 โมดูลนี้ถูกจำกัดสิทธิ์', text: 'เจ้าหน้าที่ ERP ได้ปิดสิทธิ์โมดูลตรวจแอลกอฮอล์สำหรับบัญชีนี้' });
      return;
    }
    if (perms.requireFaceMatch && !MobileState.driver.masterFaceUrl) {
      Swal.fire({ icon: 'warning', title: 'ยังไม่มีรูปใบหน้าต้นแบบ 1:1', text: 'บัญชีของคุณถูกตั้งค่าบังคับสแกนใบหน้า 1:1 กรุณาให้แอดมินอัปโหลดรูปต้นแบบในหน้า ERP ก่อน' });
      return;
    }
    AlcWizard.open();
  } else if (modKey === 'truck') {
    if (!perms.truck) {
      Swal.fire({ icon: 'warning', title: '🔒 โมดูลนี้ถูกจำกัดสิทธิ์', text: 'เจ้าหน้าที่ ERP ได้ปิดสิทธิ์โมดูลตรวจสภาพรถ 6 ล้อสำหรับบัญชีนี้' });
      return;
    }
    TruckWizard.open();
  } else if (modKey === 'maintenance') {
    if (!perms.maintenance) {
      Swal.fire({ icon: 'warning', title: '🔒 โมดูลนี้ถูกจำกัดสิทธิ์', text: 'เจ้าหน้าที่ ERP ได้ปิดสิทธิ์โมดูลแจ้งซ่อมและส่งบิลสำหรับบัญชีนี้' });
      return;
    }
    MaintWizard.open();
  }
}

function trySwitchPermittedTab(tabName) {
  const perms = getDriverModulePermissions();
  if (tabName === 'reports' && !perms.reportsPdf) {
    Swal.fire({ icon: 'warning', title: '🔒 ปิดสิทธิ์เมนูรายงาน PDF', text: 'ศูนย์ควบคุม ERP ปิดสิทธิ์การเข้าถึงประวัติรายงานและส่งออก PDF สำหรับบัญชีนี้' });
    return;
  }
  switchBottomTab(tabName);
}

async function activateDriverSession(driverObj) {
  if (driverObj && driverObj.masterFaceUrl && typeof toDirectDriveImage === 'function') {
    driverObj.masterFaceUrl = toDirectDriveImage(driverObj.masterFaceUrl);
  }
  if (driverObj && driverObj.phone) {
    const normPh = normalizeThaiPhone(driverObj.phone);
    if (normPh.startsWith('0')) driverObj.phone = normPh;
  }
  // Always ensure real persistent signature is attached and never reset
  const persistedSig = await resolveSavedSignatureForDriver(driverObj.driverId);
  if (persistedSig) {
    driverObj.savedSignature = persistedSig;
  } else if (!driverObj.savedSignature) {
    driverObj.savedSignature = createSampleSignatureDataUri(driverObj.driverName);
  }

  MobileState.driver = driverObj;
  localStorage.setItem('TTMK_ACTIVE_DRIVER_SESSION', JSON.stringify(driverObj));
  await TTMK_DB.setKV('active_session', driverObj);

  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('authenticated-app').classList.remove('hidden');

  await ensureSeedDataForDriver(driverObj);
  renderDriverHeaderAndProfile();
  renderDriverModulePermissionLocks();
  updateHomeReadinessCards();
  await loadMyReportsUI();
  if (typeof DriverHistoryAnalytics !== 'undefined') {
    DriverHistoryAnalytics.initControlsAndSync();
  }
  if (typeof PolicyAndEbookHub !== 'undefined') {
    PolicyAndEbookHub.initAndRefreshHomeBadges();
  }
  if (typeof AppVersionUpdater !== 'undefined') {
    AppVersionUpdater.sendDeviceHeartbeat();
    AppVersionUpdater.checkAndPromptUpdate(false);
  }
  await flushOfflineQueue(false);
}

async function logoutDriverSession() {
  const res = await Swal.fire({
    icon: 'question',
    title: 'ออกจากระบบ?',
    text: 'ต้องการสลับบัญชีพนักงานขับรถหรือไม่ (ข้อมูลรายงานและลายเซ็นที่บันทึกไว้ไม่สูญหาย)',
    showCancelButton: true,
    confirmButtonText: 'ออกจากระบบ',
    cancelButtonText: 'ยกเลิก'
  });
  if (!res.isConfirmed) return;

  MobileState.driver = null;
  localStorage.removeItem('TTMK_ACTIVE_DRIVER_SESSION');
  await TTMK_DB.setKV('active_session', null);
  document.getElementById('authenticated-app').classList.add('hidden');
  document.getElementById('auth-screen').classList.remove('hidden');
}

/* ==========================================================================
   3. BOTTOM NAVIGATION & PROFILE SELF-EDITOR / PERSISTENT MASTER SIGNATURE
   ========================================================================== */
function normMobilePlateKey(raw) {
  return String(raw || '').replace(/ทะเบียน/g, '').trim().split(/\s+/)[0].replace(/[^a-zA-Z0-9ก-ฮ]/g, '').toLowerCase();
}

function getMergedFleetPlatesForMobile(extraPlate = '') {
  const deletedSet = new Set();
  try {
    const delArr = JSON.parse(localStorage.getItem('TTMK_ERP_DELETED_VEHICLES') || '[]');
    if (Array.isArray(delArr)) delArr.forEach((k) => deletedSet.add(String(k || '').toUpperCase()));
  } catch (_) {}

  const seenKeys = new Map();
  const registerCandidate = (plateStr, fuelHint = '') => {
    const cleanP = String(plateStr || '').trim();
    if (!cleanP || cleanP === '-' || /^\d{11,15}$/.test(cleanP.replace(/\s+/g, ''))) return;
    const k = normMobilePlateKey(cleanP);
    if (!k || deletedSet.has('PLT:' + k.toUpperCase())) return;
    const prev = seenKeys.get(k);
    if (!prev || cleanP.length > prev.plate.length) {
      seenKeys.set(k, {
        plate: cleanP,
        fuel: fuelHint || (prev && prev.fuel) || (cleanP.includes('EV') ? 'EV' : 'ICE')
      });
    }
  };

  if (extraPlate && extraPlate !== '-') registerCandidate(extraPlate);

  try {
    const erpList = JSON.parse(localStorage.getItem('TTMK_ERP_VEHICLES') || '[]');
    if (Array.isArray(erpList)) {
      erpList.forEach((v) => {
        if (!v || !v.plate) return;
        if (v.fleetId && deletedSet.has('FID:' + String(v.fleetId).toUpperCase())) return;
        const full = `${v.plate}${v.province ? ' ' + v.province : ''}`.trim();
        registerCandidate(full, v.fuelType === 'EV' ? 'EV' : 'ICE');
      });
    }
  } catch (_) {}

  try {
    const erpOv = JSON.parse(localStorage.getItem('TTMK_ERP_VEHICLES_OVERRIDES') || '{}');
    Object.values(erpOv || {}).forEach((v) => {
      if (!v || !v.plate) return;
      if (v.fleetId && deletedSet.has('FID:' + String(v.fleetId).toUpperCase())) return;
      const full = `${v.plate}${v.province ? ' ' + v.province : ''}`.trim();
      registerCandidate(full, v.fuelType === 'EV' ? 'EV' : 'ICE');
    });
  } catch (_) {}

  TTMK_FLEET.forEach((f) => registerCandidate(f.plate, f.fuel));
  return Array.from(seenKeys.values());
}

async function syncFleetVehiclesFromGasForMobile() {
  if (!isAppOnline()) return;
  try {
    const resp = await fetch(`${TTMK_CONFIG.GAS_ALCOHOL_URL}?action=listFleetVehicles`);
    if (!resp.ok) return;
    const json = await resp.json();
    if (json && Array.isArray(json.vehicles) && json.vehicles.length > 0) {
      localStorage.setItem('TTMK_ERP_VEHICLES', JSON.stringify(json.vehicles));
      const regPlateSel = document.getElementById('regPlateSelect');
      if (regPlateSel) {
        const merged = getMergedFleetPlatesForMobile();
        regPlateSel.innerHTML = merged.map((f) => `<option value="${f.plate}">${f.plate} (${f.fuel === 'EV' ? 'EV' : 'ดีเซล'})</option>`).join('');
      }
      if (MobileState.driver) renderDriverHeaderAndProfile();
    }
  } catch (_) {}
}
function switchBottomTab(tabName) {
  if (tabName === 'chat') tabName = 'home';
  MobileState.activeTab = tabName;
  ['home', 'reports', 'profile'].forEach((t) => {
    const sec = document.getElementById(`tab-view-${t}`);
    const nav = document.getElementById(`bnav-${t}`);
    if (sec) sec.classList.toggle('hidden', t !== tabName);
    if (nav) nav.classList.toggle('active', t === tabName);
  });

  if (tabName === 'profile' && MobileState.driver) {
    renderDriverHeaderAndProfile();
    setTimeout(async () => {
      const realSig = (await resolveSavedSignatureForDriver(MobileState.driver.driverId)) || MobileState.driver.savedSignature || '';
      MobileState.driver.savedSignature = realSig;
      ESignPad.init('profileMasterSignCanvas', realSig);
    }, 60);
  }
  if (tabName === 'reports' && typeof DriverHistoryAnalytics !== 'undefined') {
    DriverHistoryAnalytics.renderActiveView();
  }
  const scrollContainer = document.querySelector('.main-scroll-area');
  if (scrollContainer) scrollContainer.scrollTop = 0;
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function renderDriverHeaderAndProfile() {
  const drv = MobileState.driver;
  if (!drv) return;

  const rawAvatar = typeof toDirectDriveImage === 'function' ? toDirectDriveImage(drv.masterFaceUrl || '') : (drv.masterFaceUrl || '');
  const avatar = rawAvatar || createAvatarSvgDataUri(drv.driverId);
  const fallbackAvatar = createAvatarSvgDataUri(drv.driverId);
  const homeAv = document.getElementById('homeDriverAvatar');
  if (homeAv) {
    homeAv.onerror = () => { homeAv.onerror = null; homeAv.src = fallbackAvatar; };
    homeAv.src = avatar;
  }
  document.getElementById('homeDriverName').textContent = drv.driverName;
  document.getElementById('homeDriverMeta').textContent = `${drv.driverId} • ทะเบียน ${drv.vehiclePlate}`;
  document.getElementById('homeFuelBadge').textContent = drv.fuelType === 'EV' ? '⚡ EV 100%' : '⛽ ดีเซล';

  // Populate Profile Tab Header & Editable Form
  const profAv = document.getElementById('profAvatarImg');
  if (profAv) {
    profAv.onerror = () => { profAv.onerror = null; profAv.src = fallbackAvatar; };
    profAv.src = avatar;
  }
  document.getElementById('profNameText').textContent = drv.driverName;
  document.getElementById('profIdPhoneText').textContent = `รหัส: ${drv.driverId} • โทร: ${drv.phone || '-'}`;
  document.getElementById('profDeptText').textContent = drv.department || 'แผนกขนส่ง TTMK';

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val ?? '';
  };
  setVal('profEditNameInput', drv.driverName || '');
  setVal('profEditPhoneInput', drv.phone || '');
  setVal('profEditPinInput', drv.appPin || drv.pin || (drv.phone ? String(drv.phone).slice(-4) : '1234'));
  setVal('profEditEmailInput', drv.email || '');
  setVal('profEditAssistantInput', drv.assistantName || localStorage.getItem('TTMK_ASSISTANT_NAME_' + drv.driverId) || '');

  const plateSel = document.getElementById('profVehicleSelect');
  if (plateSel) {
    const mergedFleet = getMergedFleetPlatesForMobile(drv.vehiclePlate);
    const drvPlateKey = normMobilePlateKey(drv.vehiclePlate);
    plateSel.innerHTML = mergedFleet.map((item) => {
      const p = item.plate;
      const isSelected = p === drv.vehiclePlate || (drvPlateKey && normMobilePlateKey(p) === drvPlateKey);
      return `<option value="${p}" ${isSelected ? 'selected' : ''}>${p}</option>`;
    }).join('');
  }
}

async function saveDriverSelfEditedProfile() {
  if (!MobileState.driver) return;
  const newName = document.getElementById('profEditNameInput').value.trim();
  const rawPhone = document.getElementById('profEditPhoneInput').value.trim();
  const newPin = document.getElementById('profEditPinInput').value.trim();
  const newEmail = document.getElementById('profEditEmailInput').value.trim();
  const newPlate = document.getElementById('profVehicleSelect').value;
  const assistantName = document.getElementById('profEditAssistantInput').value.trim();

  if (!newName) {
    Swal.fire({ icon: 'warning', title: 'กรุณาระบุชื่อ-นามสกุล' });
    return;
  }
  if (rawPhone && !rawPhone.startsWith('0')) {
    Swal.fire({ icon: 'warning', title: 'กรุณาใส่เลข 0 นำหน้าเบอร์โทร', text: 'เบอร์โทรศัพท์ต้องขึ้นต้นด้วยเลข 0 ครบ 10 หลัก (เช่น 0812345678)' });
    return;
  }
  const cleanPhone = normalizeThaiPhone(rawPhone);
  if (cleanPhone.length < 9) {
    Swal.fire({ icon: 'warning', title: 'เบอร์โทรศัพท์ไม่ถูกต้อง', text: 'กรุณากรอกเบอร์โทรศัพท์ 10 หลัก' });
    return;
  }
  if (!/^\d{4}$/.test(newPin)) {
    Swal.fire({ icon: 'warning', title: 'รหัส PIN ต้องเป็นตัวเลข 4 หลัก' });
    return;
  }

  const mergedFleet = getMergedFleetPlatesForMobile(newPlate);
  const fleetInfo = mergedFleet.find((f) => normMobilePlateKey(f.plate) === normMobilePlateKey(newPlate)) ||
                    TTMK_FLEET.find((f) => f.plate === newPlate);
  const drv = MobileState.driver;
  const oldPlateKey = normMobilePlateKey(drv.vehiclePlate);
  const newPlateKey = normMobilePlateKey(newPlate);

  drv.driverName = newName;
  drv.phone = cleanPhone;
  drv.pin = newPin;
  drv.appPin = newPin;
  drv.email = newEmail || drv.email || '';
  drv.vehiclePlate = newPlate;
  drv.fuelType = fleetInfo ? fleetInfo.fuel : (newPlate.includes('EV') ? 'EV' : 'ICE');
  drv.assistantName = assistantName;

  localStorage.setItem('TTMK_ASSISTANT_NAME_' + drv.driverId, assistantName);
  localStorage.setItem('TTMK_ACTIVE_DRIVER_SESSION', JSON.stringify(drv));
  await TTMK_DB.setKV('active_session', drv);

  // Update driversList & ERP shared overrides (Drivers + Fleet Vehicles 2-way link!)
  const idx = (MobileState.driversList || []).findIndex((x) => String(x.driverId).toUpperCase() === String(drv.driverId).toUpperCase());
  if (idx >= 0) MobileState.driversList[idx] = Object.assign({}, MobileState.driversList[idx], drv);
  await TTMK_DB.setKV('drivers_cache', MobileState.driversList);

  let matchedVehicleForCloud = null;
  try {
    const ov = JSON.parse(localStorage.getItem('TTMK_ERP_DRIVERS_OVERRIDES') || '{}');
    ov[String(drv.driverId).toUpperCase()] = Object.assign({}, ov[String(drv.driverId).toUpperCase()] || {}, drv, { updatedAt: Date.now() });
    localStorage.setItem('TTMK_ERP_DRIVERS_OVERRIDES', JSON.stringify(ov));

    const vehList = JSON.parse(localStorage.getItem('TTMK_ERP_VEHICLES') || '[]');
    const vehOv = JSON.parse(localStorage.getItem('TTMK_ERP_VEHICLES_OVERRIDES') || '{}');
    if (Array.isArray(vehList)) {
      vehList.forEach((v) => {
        if (!v || !v.plate) return;
        const vk = normMobilePlateKey(v.plate);
        const fid = String(v.fleetId || '').toUpperCase();
        if (oldPlateKey && oldPlateKey !== newPlateKey && vk === oldPlateKey && String(v.driverId || '').toUpperCase() === String(drv.driverId).toUpperCase()) {
          v.driver = '-';
          v.driverId = '';
          if (fid) vehOv[fid] = Object.assign({}, v, { updatedAt: Date.now() });
        } else if (newPlateKey && vk === newPlateKey) {
          v.driver = drv.driverName;
          v.driverId = drv.driverId;
          matchedVehicleForCloud = v;
          if (fid) vehOv[fid] = Object.assign({}, v, { updatedAt: Date.now() });
        }
      });
      localStorage.setItem('TTMK_ERP_VEHICLES', JSON.stringify(vehList));
      localStorage.setItem('TTMK_ERP_VEHICLES_OVERRIDES', JSON.stringify(vehOv));
    }

    if (typeof BroadcastChannel !== 'undefined') {
      const bus = new BroadcastChannel('TTMK_ERP_SYNC_BUS');
      bus.postMessage({ type: 'MOBILE_SELF_PROFILE_UPDATED', payload: drv, ts: Date.now() });
      bus.close();
    }
  } catch (e) {}

  renderDriverHeaderAndProfile();

  // Sync updated profile & linked vehicle back to Registered_Drivers & Fleet_Vehicles on Google Sheets
  if (isAppOnline()) {
    fetch(TTMK_CONFIG.GAS_ALCOHOL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'registerDriver',
        driverId: drv.driverId,
        driverName: drv.driverName,
        email: drv.email,
        phone: drv.phone,
        vehiclePlate: drv.vehiclePlate,
        department: drv.department || 'แผนกขนส่ง',
        status: drv.status || 'ACTIVE',
        appPin: newPin,
        masterFaceImageBase64: (drv.masterFaceUrl && drv.masterFaceUrl.startsWith('data:image/jpeg')) ? drv.masterFaceUrl : ''
      })
    }).catch(() => {});

    if (matchedVehicleForCloud) {
      fetch(TTMK_CONFIG.GAS_ALCOHOL_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'saveFleetVehicle',
          previousFleetId: matchedVehicleForCloud.fleetId,
          vehicle: matchedVehicleForCloud
        })
      }).catch(() => {});
    }
  }

  Swal.fire({
    icon: 'success',
    title: 'บันทึกข้อมูลส่วนตัวเรียบร้อยแล้ว',
    text: 'อัปเดตข้อมูลคนขับ ทะเบียนรถ และซิงก์เข้าระบบศูนย์ควบคุมแล้ว',
    timer: 1800,
    showConfirmButton: false
  });
}

async function updateAssignedVehiclePlate(newPlate) {
  if (!MobileState.driver) return;
  const fleetInfo = TTMK_FLEET.find((f) => f.plate === newPlate);
  MobileState.driver.vehiclePlate = newPlate;
  MobileState.driver.fuelType = fleetInfo ? fleetInfo.fuel : (newPlate.includes('EV') ? 'EV' : 'ICE');
  localStorage.setItem('TTMK_ACTIVE_DRIVER_SESSION', JSON.stringify(MobileState.driver));
  await TTMK_DB.setKV('active_session', MobileState.driver);
  renderDriverHeaderAndProfile();
}

async function clearAndRedrawMasterSignature() {
  const res = await Swal.fire({
    icon: 'question',
    title: 'ล้างลายเซ็นเพื่อเซ็นใหม่?',
    text: 'ต้องการล้างลายเซ็นเดิมแล้วใช้นิ้ววาดลายเซ็นใหม่ใช่หรือไม่',
    showCancelButton: true,
    confirmButtonText: 'ล้างเพื่อเซ็นใหม่',
    cancelButtonText: 'ยกเลิก'
  });
  if (!res.isConfirmed) return;
  ESignPad.clear('profileMasterSignCanvas');
  const badge = document.getElementById('profSigSavedStatusBadge');
  if (badge) {
    badge.className = 'badge-pill badge-warn';
    badge.textContent = 'กรุณาเซ็นใหม่แล้วกดบันทึก';
  }
}

async function saveProfileMasterSignature() {
  if (!MobileState.driver) return;
  const dataUrl = ESignPad.exportDataUrl('profileMasterSignCanvas');
  if (!dataUrl) {
    Swal.fire({ icon: 'warning', title: 'กรุณาใช้นิ้วเซ็นลายเซ็นลงในกรอบก่อนกดบันทึก' });
    return;
  }

  await window.persistMasterSignatureSilently(dataUrl);

  Swal.fire({
    icon: 'success',
    title: 'บันทึกลายเซ็นประจำตัวถาวรแล้ว',
    text: 'ระบบจำลายเซ็นนี้ไว้ตลอด ไม่ต้องเซ็นใหม่เมื่อเข้าหน้านี้ และกดดึงไปประทับในใบงานได้ทุกหน้า',
    timer: 2000,
    showConfirmButton: false
  });
}

async function updateHomeReadinessCards() {
  if (!MobileState.driver) return;
  const all = await TTMK_DB.getAll('reports');
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const todayPrefix = formatThaiDateTime(now).split(' ')[0];
  const myToday = all.filter((r) =>
    !String(r.id || '').includes('-SEED-') &&
    String(r.driverId || '').toUpperCase() === String(MobileState.driver.driverId || '').toUpperCase() &&
    (r.dateIso === todayIso || String(r.timestampText || '').startsWith(todayPrefix))
  );

  const todayAlcList = myToday.filter((r) => r.category === 'alcohol');
  const alcCount = todayAlcList.length;
  const hasTrk = myToday.some((r) => r.category === 'truck');

  const alcTag = document.getElementById('homeStatusAlc');
  const trkTag = document.getElementById('homeStatusTrk');
  if (alcTag) {
    alcTag.className = 'badge-pill ' + (alcCount > 0 ? 'badge-pass' : 'badge-warn');
    alcTag.innerHTML = alcCount > 0
      ? `<i class="fa-solid fa-check"></i> วันนี้ตรวจแล้ว ${alcCount} รอบ (กดตรวจรอบที่ ${alcCount + 1} ได้)`
      : 'รอตรวจรอบที่ 1 วันนี้';
  }
  if (trkTag) {
    trkTag.className = 'badge-pill ' + (hasTrk ? 'badge-pass' : 'badge-warn');
    trkTag.innerHTML = hasTrk ? '<i class="fa-solid fa-check"></i> ตรวจรถครบแล้ว' : 'รอตรวจก่อนออกรถ';
  }
}

/* ==========================================================================
   4. BOOTSTRAP & SERVICE WORKER / OFFLINE EVENT LISTENERS
   ========================================================================== */
document.addEventListener('DOMContentLoaded', async () => {
  applySavedAccessibilityPrefs();

  // Populate Admin Reg Vehicle Dropdown from merged ERP + Fleet list
  const regPlateSel = document.getElementById('regPlateSelect');
  if (regPlateSel) {
    const merged = getMergedFleetPlatesForMobile();
    regPlateSel.innerHTML = merged.map((f) => `<option value="${f.plate}">${f.plate} (${f.fuel === 'EV' ? 'EV' : 'ดีเซล'})</option>`).join('');
  }
  syncFleetVehiclesFromGasForMobile();

  // Register PWA Service Worker
  if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    MobileState.deferredPwaPrompt = e;
    const installBtn = document.getElementById('btnInstallPwa');
    if (installBtn) installBtn.classList.remove('hidden');
  });

  window.addEventListener('online', async () => {
    MobileState.isOnline = true;
    await flushOfflineQueue(true);
  });

  window.addEventListener('offline', async () => {
    MobileState.isOnline = false;
    await refreshOfflineQueueBadge();
  });

  await refreshOfflineQueueBadge();

  // Sync live drivers from shared Google Sheet in background
  syncRegisteredDriversFromGoogleSheet().then(() => {
    const syncInfo = document.getElementById('authSheetSyncBadge');
    if (syncInfo) {
      if (MobileState.lastSheetSyncAt && isAppOnline()) {
        syncInfo.textContent = `✅ เชื่อมฐานข้อมูล พขร. แล้ว (${MobileState.driversList.length} คน)`;
      } else {
        syncInfo.textContent = `📴 โหมดออฟไลน์พร้อมใช้งาน (${MobileState.driversList.length} บัญชีในเครื่อง)`;
      }
    }
  });

  // Real-time ERP Live Control listener (instant sync when Admin locks account or toggles module permissions)
  const handleLiveErpUpdate = async (incomingDrv) => {
    if (typeof applyLocalErpDriverOverrides === 'function') applyLocalErpDriverOverrides();
    if (!MobileState.driver) return;
    const latest = incomingDrv && String(incomingDrv.driverId).toUpperCase() === String(MobileState.driver.driverId).toUpperCase()
      ? incomingDrv
      : MobileState.driversList.find((d) => String(d.driverId).toUpperCase() === String(MobileState.driver.driverId).toUpperCase());
    if (!latest) return;

    if (String(latest.status || 'ACTIVE').toUpperCase() !== 'ACTIVE') {
      MobileState.driver = null;
      localStorage.removeItem('TTMK_ACTIVE_DRIVER_SESSION');
      await TTMK_DB.setKV('active_session', null);
      document.querySelectorAll('.fullscreen-modal.active').forEach((m) => m.classList.remove('active'));
      document.getElementById('authenticated-app').classList.add('hidden');
      document.getElementById('auth-screen').classList.remove('hidden');
      Swal.fire({
        icon: 'error',
        title: '🔒 บัญชีถูกระงับสิทธิ์โดยศูนย์ควบคุม',
        text: 'ผู้ดูแลระบบ ERP ได้สั่งระงับการใช้งานบัญชีของคุณชั่วคราว'
      });
      return;
    }

    MobileState.driver = Object.assign({}, MobileState.driver, latest);
    localStorage.setItem('TTMK_ACTIVE_DRIVER_SESSION', JSON.stringify(MobileState.driver));
    await TTMK_DB.setKV('active_session', MobileState.driver);
    renderDriverHeaderAndProfile();
    renderDriverModulePermissionLocks();
  };

  window.addEventListener('message', (ev) => {
    if (ev.data && ev.data.type === 'TTMK_ERP_SYNC_DRIVER') {
      handleLiveErpUpdate(ev.data.driver);
    }
  });
  window.addEventListener('storage', (ev) => {
    if (ev.key === 'TTMK_ERP_DRIVERS_OVERRIDES') {
      handleLiveErpUpdate(null);
    }
  });

  // Restore Persistent Driver Session immediately without re-typing (unless in ERP Preview mode)
  const urlParams = new URLSearchParams(window.location.search);
  const erpPreviewId = urlParams.get('erpPreview');
  if (erpPreviewId) {
    applyLocalErpDriverOverrides();
    const pDrv = MobileState.driversList.find((d) => String(d.driverId).toUpperCase() === String(erpPreviewId).toUpperCase());
    if (pDrv) fillDemoLogin(pDrv.driverId, pDrv.appPin || pDrv.pin || '1234');
    return;
  }

  let savedSession = null;
  try {
    const raw = localStorage.getItem('TTMK_ACTIVE_DRIVER_SESSION');
    if (raw) savedSession = JSON.parse(raw);
    if (!savedSession) savedSession = await TTMK_DB.getKV('active_session');
  } catch (e) {}

  if (savedSession && savedSession.driverId) {
    applyLocalErpDriverOverrides();
    const fresh = MobileState.driversList.find((d) => String(d.driverId).toUpperCase() === String(savedSession.driverId).toUpperCase());
    const mergedSession = fresh ? Object.assign({}, savedSession, fresh) : savedSession;
    if (String(mergedSession.status || 'ACTIVE').toUpperCase() === 'ACTIVE') {
      await activateDriverSession(mergedSession);
    } else {
      localStorage.removeItem('TTMK_ACTIVE_DRIVER_SESSION');
    }
  }
});

async function triggerPwaInstall() {
  if (!MobileState.deferredPwaPrompt) {
    Swal.fire({
      icon: 'info',
      title: 'วิธีติดตั้งแอปลงหน้าจอมือถือ',
      text: 'บน Android Chrome: กดเมนูมุมขวาบน (⋮) แล้วเลือก "ติดตั้งแอป (Install app)" หรือหุ้มเป็นไฟล์ APK ผ่าน Capacitor ได้ทันที'
    });
    return;
  }
  MobileState.deferredPwaPrompt.prompt();
  await MobileState.deferredPwaPrompt.userChoice;
  MobileState.deferredPwaPrompt = null;
}

// Expose top-level lexical singletons onto window for Phone Simulator & Automated QA Inspector
if (typeof window !== 'undefined') {
  if (typeof TTMK_CONFIG !== 'undefined') window.TTMK_CONFIG = TTMK_CONFIG;
  if (typeof TTMK_FLEET !== 'undefined') window.TTMK_FLEET = TTMK_FLEET;
  if (typeof TTMK_DB !== 'undefined') window.TTMK_DB = TTMK_DB;
  if (typeof MobileState !== 'undefined') window.MobileState = MobileState;
  if (typeof LiveCam !== 'undefined') window.LiveCam = LiveCam;
  if (typeof AlcWizard !== 'undefined') window.AlcWizard = AlcWizard;
  if (typeof TruckWizard !== 'undefined') window.TruckWizard = TruckWizard;
  if (typeof MaintWizard !== 'undefined') window.MaintWizard = MaintWizard;
  if (typeof OfficialReportEngine !== 'undefined') window.OfficialReportEngine = OfficialReportEngine;
  if (typeof ESignPad !== 'undefined') window.ESignPad = ESignPad;
  if (typeof DriverHistoryAnalytics !== 'undefined') window.DriverHistoryAnalytics = DriverHistoryAnalytics;
  if (typeof PolicyAndEbookHub !== 'undefined') window.PolicyAndEbookHub = PolicyAndEbookHub;
  if (typeof AppVersionUpdater !== 'undefined') window.AppVersionUpdater = AppVersionUpdater;
}
