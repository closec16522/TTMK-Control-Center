/**
 * ==========================================================================
 * TTMK Mobile - Driver Edition | Configuration, IndexedDB, Offline Queue & Sync
 * หจก. ทั่วไทยขนส่งมงคล (Connected to Shared Enterprise Google Sheets & Drive)
 * ==========================================================================
 */

const TTMK_CONFIG = {
  APP_VERSION: '2.5.6',
  COMPANY_NAME: 'หจก. ทั่วไทยขนส่งมงคล',
  COMPANY_SUB: 'TTMK Logistics & TSM Safety Enterprise',
  SPREADSHEET_ID: '1JM-i8_nrGR7-VDEY82QZ5l5JMJTIBOIsuqOSQSrcD3Y',

  // Real Production Google Apps Script Endpoints (Shared Database with Control Center)
  GAS_ALCOHOL_URL: 'https://script.google.com/macros/s/AKfycbxbyJ1yWNodowMh-OLxqBuFvH-Pk-TLwg7dRv_lwT7bbTJBu5MH_lhqxE3KwJ7lDH407g/exec',
  GAS_TRUCK_URL: 'https://script.google.com/macros/s/AKfycbwvZxSw_p62y6ZwegF8iUiEdxyEJrF01yB37AumDHwgLcSFBoRSZUmwgvdtLJ-6hCFE/exec',
  GAS_MAINTENANCE_URL: 'https://script.google.com/macros/s/AKfycbxkyA3Ion2-rStHiNbiRhDGF105yy71O41LKdSH79CXyLw94ukyOoKBRUPj6dYZAmWn/exec',
  GAS_MOBILE_EXT_URL: localStorage.getItem('TTMK_MOBILE_EXT_GAS_URL') || 'https://script.google.com/macros/s/AKfycbxbyJ1yWNodowMh-OLxqBuFvH-Pk-TLwg7dRv_lwT7bbTJBu5MH_lhqxE3KwJ7lDH407g/exec',

  // Shared Google Drive Folders
  DRIVE_FOLDER_ALCOHOL: '1bCPdf6So1ZRz60L_zPFNQo_nEKLleqbS',
  DRIVE_FOLDER_TRUCK: '1ryLhwkO1lnv-2qgLbDDl0XyVaq8S2Szs',
  DRIVE_FOLDER_MAINTENANCE: '1YRkTR9dMz0PxKgF60edVF56Ckq909fMF',

  // Image Compression Policy
  MAX_IMAGE_WIDTH: 1024,
  JPEG_QUALITY: 0.75,

  // Chat Data Lifecycle Policy (180 Days Auto-Archive & Monthly Backup on Day 1)
  CHAT_RETENTION_DAYS: 180,
  BACKUP_DAY_OF_MONTH: 1,

  // PeerJS WebRTC Signaling Namespace
  PEER_PREFIX: 'ttmk-voip-',
  ADMIN_PEER_ID: 'ttmk-voip-control-center-hq'
};

// Standard Fleet List (18 Vehicles: 14 Diesel ICE + 4 EV 100%)
const TTMK_FLEET = [
  { plate: '70-8899 กทม.', fuel: 'ICE', brand: 'ISUZU Forward', body: 'รถบรรทุก 6 ล้อตู้ทึบ (ดีเซล)' },
  { plate: '72-8297 สระบุรี', fuel: 'EV', brand: 'BYD T8 EV', body: 'รถบรรทุก 6 ล้อคอกผ้าใบ (EV 100%)' },
  { plate: '72-1979 สระบุรี', fuel: 'ICE', brand: 'ISUZU FTR', body: 'รถบรรทุก 6 ล้อตู้ทึบ (ดีเซล)' },
  { plate: '72-8139 สระบุรี', fuel: 'ICE', brand: 'ISUZU FTR', body: 'รถบรรทุก 6 ล้อตู้แห้ง (ดีเซล)' },
  { plate: '73-1735 สระบุรี', fuel: 'EV', brand: 'BYD T8 EV', body: 'รถบรรทุก 6 ล้อตู้ทึบ (EV 100%)' },
  { plate: '72-5079 สระบุรี', fuel: 'EV', brand: 'NEX Point EV', body: 'รถบรรทุก 6 ล้อตู้แห้ง (EV 100%)' },
  { plate: '61-5463 กทม.', fuel: 'EV', brand: 'NEX Point EV', body: 'รถบรรทุก 6 ล้อตู้ทึบ (EV 100%)' },
  { plate: '70-9312 กทม.', fuel: 'ICE', brand: 'HINO 500', body: 'รถบรรทุก 6 ล้อคอก (ดีเซล)' },
  { plate: '71-8686 สระบุรี', fuel: 'ICE', brand: 'HINO 500', body: 'รถบรรทุก 6 ล้อคอก (ดีเซล)' },
  { plate: '72-3193 สระบุรี', fuel: 'ICE', brand: 'ISUZU Forward', body: 'รถบรรทุก 6 ล้อตู้ทึบ (ดีเซล)' },
  { plate: '8กส1201 กทม.', fuel: 'ICE', brand: 'HINO FC9J', body: 'รถบรรทุก 6 ล้อตู้ทึบ (ดีเซล)' },
  { plate: '73-0819 สระบุรี', fuel: 'ICE', brand: 'ISUZU Forward', body: 'รถบรรทุก 6 ล้อตู้ทึบ (ดีเซล)' }
];

// Generate crisp SVG Master Avatar Data URI for seed/demo profiles
function createAvatarSvgDataUri(initials, bgHex = '#0284c7') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
    <rect width="240" height="240" rx="40" fill="${bgHex}"/>
    <circle cx="120" cy="92" r="42" fill="#e0f2fe"/>
    <path d="M48 212c10-42 40-64 72-64s62 22 72 64" fill="#e0f2fe"/>
    <rect x="14" y="182" width="212" height="44" rx="14" fill="rgba(15,23,42,0.78)"/>
    <text x="120" y="211" font-family="sans-serif" font-size="22" font-weight="bold" fill="#38bdf8" text-anchor="middle">${initials}</text>
  </svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

// Private Drive Image 403 Auto-Proxy Resolver for TTMK-Mobile (DRIVE_SHARE_POLICY = PRIVATE)
if (typeof document !== 'undefined') {
  const mobProxyCache = {};
  document.addEventListener('error', async (ev) => {
    const img = ev && ev.target;
    if (!img || img.tagName !== 'IMG' || img.dataset.mobProxyTried === '1') return;
    const src = String(img.src || '');
    const m = src.match(/googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/) ||
              src.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) ||
              src.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (!m || !m[1]) return;
    const fid = m[1].split('=')[0];
    img.dataset.mobProxyTried = '1';
    if (mobProxyCache[fid]) { img.src = mobProxyCache[fid]; return; }
    try {
      const r = await fetch(`${TTMK_CONFIG.GAS_ALCOHOL_URL}?action=proxyDriveImage&fileId=${encodeURIComponent(fid)}`);
      if (r.ok) {
        const j = await r.json();
        if (j && j.success && j.dataUrl) {
          mobProxyCache[fid] = j.dataUrl;
          img.src = j.dataUrl;
          return;
        }
      }
    } catch (_) {}
    const drvLabel = (window.MobileState && window.MobileState.driver && window.MobileState.driver.driverId) || 'DRV';
    img.src = createAvatarSvgDataUri(drvLabel);
  }, true);
}

// Generate sample Thai Signature Data URI for instant testing
function createSampleSignatureDataUri(nameText) {
  const canvas = document.createElement('canvas');
  canvas.width = 420;
  canvas.height = 140;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#0369a1';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(45, 95);
  ctx.bezierCurveTo(95, 32, 145, 115, 205, 58);
  ctx.bezierCurveTo(245, 35, 290, 98, 365, 68);
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 18px Sarabun, sans-serif';
  ctx.fillText(nameText || 'ลายเซ็นมาตรฐาน พขร.', 110, 124);
  return canvas.toDataURL('image/png');
}

function isAppOnline() {
  return !window.__TTMK_FORCE_OFFLINE__ && navigator.onLine;
}

function normalizeThaiPhone(raw) {
  if (raw === null || raw === undefined) return '';
  // Strip hyphens, spaces, parentheses, dots, plus signs, and zero-width characters
  let d = String(raw).replace(/[^0-9]/g, '');
  if (!d) return '';
  // International prefix: 0066xxxxxxxxx -> 0xxxxxxxxx
  if (d.length === 13 && d.startsWith('0066')) {
    d = '0' + d.slice(4);
  }
  // International prefix: 66xxxxxxxxx (11 digits) -> 0xxxxxxxxx
  else if (d.length === 11 && d.startsWith('66')) {
    d = '0' + d.slice(2);
  }
  // Google Sheet stripped leading 0 on Thai mobile (9 digits starting with 6, 8, or 9) -> 0xxxxxxxxx
  else if (d.length === 9 && /^[689]/.test(d)) {
    d = '0' + d;
  }
  // Google Sheet stripped leading 0 on Bangkok/provincial landline (8 digits starting with 2,3,4,5,7) -> 0xxxxxxxx
  else if (d.length === 8 && /^[23457]/.test(d)) {
    d = '0' + d;
  }
  return d;
}

function normalizeDriverIdInput(raw) {
  const s = String(raw || '').trim().toUpperCase();
  // Allow typing "drv1" or "drv-1" -> "DRV-001"
  const m = s.match(/^DRV-?0*(\d{1,3})$/);
  if (m) return 'DRV-' + String(parseInt(m[1], 10)).padStart(3, '0');
  return s;
}

// Seed Drivers (Aligned 100% with Real Google Sheet Registered_Drivers & Control Center ERP)
const SEED_DRIVERS = [
  {
    driverId: 'DRV-001',
    driverName: 'วิทวัส สอนพรม',
    email: 'nayboy666@gmail.com',
    phone: '0614632533',
    pin: '2533',
    vehiclePlate: '72-8297 สระบุรี',
    fuelType: 'EV',
    department: 'แผนกขนส่งรถไฟฟ้า EV',
    status: 'ACTIVE',
    masterFaceUrl: createAvatarSvgDataUri('DRV-001', '#0369a1')
  },
  {
    driverId: 'DRV-012',
    driverName: 'นิชานันท์ เอื้อจิรพรชัย',
    email: 'lotzahaha@gmail.com',
    phone: '0949639161',
    pin: '9161',
    vehiclePlate: '8กส1201 กทม.',
    fuelType: 'ICE',
    department: 'แผนกขนส่งด่วนพิเศษ',
    status: 'ACTIVE',
    masterFaceUrl: createAvatarSvgDataUri('DRV-012', '#0f766e')
  },
  {
    driverId: 'DRV-999',
    driverName: 'ทวีศักดิ์ คำปก',
    email: 'taweesak.kom@gmail.com',
    phone: '0623285963',
    pin: '5963',
    vehiclePlate: '70-8899 กทม.',
    fuelType: 'ICE',
    department: 'ศูนย์ควบคุม & ขนส่งด่วนพิเศษ',
    status: 'ACTIVE',
    masterFaceUrl: createAvatarSvgDataUri('DRV-999', '#0f766e')
  },
  {
    driverId: 'DRV-003',
    driverName: 'ดุรงค์ฤทธิ์ ล้ำเลิศ',
    email: 'durongrit0779@gmail.com',
    phone: '0828094148',
    pin: '4148',
    vehiclePlate: '72-1979 สระบุรี',
    fuelType: 'ICE',
    department: 'แผนกขนส่งสายใต้-สระบุรี',
    status: 'ACTIVE',
    masterFaceUrl: createAvatarSvgDataUri('DRV-003', '#1d4ed8')
  },
  {
    driverId: 'DRV-006',
    driverName: 'สมชาย ส่องสว่าง',
    email: 'somc84134@gmail.com',
    phone: '0924758010',
    pin: '8010',
    vehiclePlate: '61-5463 กทม.',
    fuelType: 'EV',
    department: 'แผนกขนส่งรถไฟฟ้า EV',
    status: 'ACTIVE',
    masterFaceUrl: createAvatarSvgDataUri('DRV-006', '#4338ca')
  }
];

// Global Reactive App State
const MobileState = {
  driver: null,
  driversList: [...SEED_DRIVERS],
  reports: [],
  offlineQueue: [],
  activeTab: 'home',
  reportFilter: 'all',
  isOnline: navigator.onLine,
  lastSheetSyncAt: null,
  deferredPwaPrompt: null
};

/* ==========================================================================
   INDEXEDDB STORAGE ENGINE (Persistent Session, Reports, Chat, Offline Queue)
   ========================================================================== */
const TTMK_DB = {
  dbName: 'TTMK_Mobile_Enterprise_DB',
  version: 1,
  instance: null,

  open() {
    if (this.instance) return Promise.resolve(this.instance);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(this.dbName, this.version);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('kv_store')) {
          db.createObjectStore('kv_store', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('reports')) {
          db.createObjectStore('reports', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('offline_queue')) {
          db.createObjectStore('offline_queue', { keyPath: 'queueId' });
        }
        if (!db.objectStoreNames.contains('chat_messages')) {
          db.createObjectStore('chat_messages', { keyPath: 'msgId' });
        }
      };
      req.onsuccess = (e) => {
        this.instance = e.target.result;
        resolve(this.instance);
      };
      req.onerror = (err) => reject(err);
    });
  },

  async setKV(key, value) {
    try {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('kv_store', 'readwrite');
        tx.objectStore('kv_store').put({ key, value, updatedAt: Date.now() });
        tx.oncomplete = () => resolve(true);
        tx.onerror = (e) => reject(e);
      });
    } catch (e) {
      localStorage.setItem('TTMK_KV_' + key, JSON.stringify(value));
      return true;
    }
  },

  async getKV(key) {
    try {
      const db = await this.open();
      return new Promise((resolve) => {
        const tx = db.transaction('kv_store', 'readonly');
        const req = tx.objectStore('kv_store').get(key);
        req.onsuccess = () => resolve(req.result ? req.result.value : null);
        req.onerror = () => resolve(null);
      });
    } catch (e) {
      const raw = localStorage.getItem('TTMK_KV_' + key);
      return raw ? JSON.parse(raw) : null;
    }
  },

  async putItem(storeName, item) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(item);
      tx.oncomplete = () => resolve(item);
      tx.onerror = (e) => reject(e);
    });
  },

  async deleteItem(storeName, id) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = (e) => reject(e);
    });
  },

  async getAll(storeName) {
    const db = await this.open();
    return new Promise((resolve) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  }
};

/* ==========================================================================
   CLIENT-SIDE IMAGE COMPRESSION (Max Width <= 1024px, JPEG Quality 0.75)
   - Center-crops exact visible stage aspect ratio (matching object-fit: cover)
     so captured Face/Meter NEVER shifts position or zooms out!
   - Mirrors ONLY front-camera selfie stream (.camera-mirror), NEVER rear camera!
   ========================================================================== */
function compressVideoFrameToJpeg(videoEl, addWatermarkText = '') {
  const rawW = videoEl.videoWidth || 1280;
  const rawH = videoEl.videoHeight || 960;
  const stageEl = videoEl && videoEl.parentElement;
  const rect = stageEl && stageEl.getBoundingClientRect ? stageEl.getBoundingClientRect() : null;
  const stageAspect = (rect && rect.width > 40 && rect.height > 40)
    ? (rect.width / rect.height)
    : (stageEl && stageEl.classList.contains('camera-stage-face') ? 0.75 : (rawW / rawH));

  const rawAspect = rawW / rawH;
  let sx = 0;
  let sy = 0;
  let sW = rawW;
  let sH = rawH;
  if (Math.abs(rawAspect - stageAspect) > 0.02) {
    if (rawAspect > stageAspect) {
      // Video wider than portrait stage -> crop left/right equally just like CSS object-fit: cover
      sW = Math.round(rawH * stageAspect);
      sx = Math.round((rawW - sW) / 2);
    } else {
      // Video taller than stage -> crop top/bottom equally
      sH = Math.round(rawW / stageAspect);
      sy = Math.round((rawH - sH) / 2);
    }
  }

  const maxDim = TTMK_CONFIG.MAX_IMAGE_WIDTH || 1024;
  const scale = Math.max(sW, sH) > maxDim ? (maxDim / Math.max(sW, sH)) : 1;
  const targetW = Math.max(240, Math.round(sW * scale));
  const targetH = Math.max(240, Math.round(sH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');

  const isMirroredSelfie = Boolean(videoEl && videoEl.classList && videoEl.classList.contains('camera-mirror'));
  ctx.save();
  if (isMirroredSelfie) {
    ctx.translate(targetW, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(videoEl, sx, sy, sW, sH, 0, 0, targetW, targetH);
  ctx.restore();

  // Stamp tamper-proof Enterprise Timestamp Bar at bottom (always unmirrored & readable!)
  const nowStr = formatThaiDateTime(new Date());
  const plateStr = MobileState.driver ? MobileState.driver.vehiclePlate : '';
  const drvStr = MobileState.driver ? `${MobileState.driver.driverId} ${MobileState.driver.driverName}` : '';
  const stampText = `${nowStr} | ${drvStr} | ${plateStr} ${addWatermarkText ? '| ' + addWatermarkText : ''}`.trim();

  ctx.fillStyle = 'rgba(9, 13, 22, 0.72)';
  ctx.fillRect(0, targetH - 34, targetW, 34);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 14px Sarabun, sans-serif';
  ctx.fillText(stampText, 12, targetH - 12);

  const dataUrl = canvas.toDataURL('image/jpeg', TTMK_CONFIG.JPEG_QUALITY);
  const sizeKB = Math.round((dataUrl.length * 3) / 4 / 1024);
  return { dataUrl, width: targetW, height: targetH, sizeKB };
}

function compressFileToJpeg(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxW = TTMK_CONFIG.MAX_IMAGE_WIDTH;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', TTMK_CONFIG.JPEG_QUALITY);
        const sizeKB = Math.round((dataUrl.length * 3) / 4 / 1024);
        resolve({ dataUrl, width: w, height: h, sizeKB });
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/* ==========================================================================
   DATE / GPS / DRIVE URL HELPERS
   ========================================================================== */
function formatThaiDateTime(dateObj = new Date()) {
  const dd = String(dateObj.getDate()).padStart(2, '0');
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const yyyy = dateObj.getFullYear();
  const hh = String(dateObj.getHours()).padStart(2, '0');
  const min = String(dateObj.getMinutes()).padStart(2, '0');
  const ss = String(dateObj.getSeconds()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}:${ss}`;
}

const KNOWN_LOCAL_DRIVE_FACES = {
  '1nE0044o563jAJr86OZJHdO8u6Y_g4NEc': 'DRIVE_FACE_1_1nE0044o563jAJr86OZJHdO8u6Y_g4NEc.jpg',
  '1RFZK8PcukfCj6olKcE7BZx1StDCO2jkG': 'DRIVE_FACE_1234567_1RFZK8PcukfCj6olKcE7BZx1StDCO2jkG.jpg',
  '1RgCo_18Kiz7UHqatOD4DGVFNoVkTV448': 'DRIVE_FACE_DRV-999_1RgCo_18Kiz7UHqatOD4DGVFNoVkTV448.jpg',
  '1f7UT7wtn09q_6enyp1J3c2gmTMYjW77Z': 'DRIVE_FACE_DRV730819_1f7UT7wtn09q_6enyp1J3c2gmTMYjW77Z.jpg',
  '1UJcGYbTRV92w1gFiPSNhic1sTBPLNWDe': 'FACE_Drv70-9312_20261012_112021.jpg',
  '1Ew1vJ_3AVR77pD5XZ7wEd8qI_c8Z8_SX': 'DRIVE_FACE_71-8686_1Ew1vJ_3AVR77pD5XZ7wEd8qI_c8Z8_SX.jpg',
  '1heZWHll11K2GOyZqQo__LkjlvgeXwzGI': 'DRIVE_FACE_DRV73-1735_1heZWHll11K2GOyZqQo__LkjlvgeXwzGI.jpg',
  '1uNSHrl2L7rgU1e_0vU5jOPs2J1PPS9s9': 'DRIVE_FACE_DRV-003_1uNSHrl2L7rgU1e_0vU5jOPs2J1PPS9s9.jpg',
  '15z8xhItKY3wj4XfYHbQh9yflHBftKBpR': 'DRIVE_FACE_DRV-004_15z8xhItKY3wj4XfYHbQh9yflHBftKBpR.jpg',
  '1SQEY2MNnu-TwFIqmvSE5BA2YQw-kKtOz': 'DRIVE_FACE_DRV-005_1SQEY2MNnu-TwFIqmvSE5BA2YQw-kKtOz.jpg',
  '1m7u40acpWeh7whOcwkhZN2oMiLhKAoVB': 'DRIVE_FACE_DRV-006_1m7u40acpWeh7whOcwkhZN2oMiLhKAoVB.jpg',
  '1odNfycIXlaXirx3Mhd9yhGeWES9yMVxv': 'DRIVE_FACE_DRV-007_1odNfycIXlaXirx3Mhd9yhGeWES9yMVxv.jpg',
  '1nSm2PnubUQHfeBhicMk-nFiCzfYM257E': 'DRIVE_FACE_DRV-008_1nSm2PnubUQHfeBhicMk-nFiCzfYM257E.jpg',
  '1MFudfru7NKayubKlmPjhHBgXZxGBtmq4': 'DRIVE_FACE_DRV-009_1MFudfru7NKayubKlmPjhHBgXZxGBtmq4.jpg',
  '1NKeWGzUTTNBykLIFHWMO91NvYAMxgDYG': 'DRIVE_FACE_DRV-010_1NKeWGzUTTNBykLIFHWMO91NvYAMxgDYG.jpg',
  '1QAuM7xMA9AVg1Ncy8So_Rj9IYVoFz-vo': 'DRIVE_FACE_DRV-011_1QAuM7xMA9AVg1Ncy8So_Rj9IYVoFz-vo.jpg'
};

function toDirectDriveImage(url) {
  if (!url) return '';
  const s = String(url).trim();
  if (!s || s === '-') return '';
  if (s.startsWith('data:image') || s.startsWith('blob:')) return s;
  const isNativeApkHost = typeof window !== 'undefined' && window.location && window.location.hostname === 'ttmk-driver.local';
  if (!isNativeApkHost && s.startsWith('./assets/alcohol_evidence/')) {
    return '../' + s.slice(2);
  }
  const m = s.match(/googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/) ||
            s.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) ||
            s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (m && m[1]) {
    const fid = m[1].split('=')[0];
    if (!isNativeApkHost && KNOWN_LOCAL_DRIVE_FACES[fid]) {
      return `../assets/alcohol_evidence/${KNOWN_LOCAL_DRIVE_FACES[fid]}`;
    }
    return `https://drive.google.com/thumbnail?id=${fid}&sz=w600`;
  }
  return s;
}

function getCurrentGpsPosition(timeoutMs = 5000) {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve({ lat: '14.5289', lng: '100.9101', label: '14.5289, 100.9101 (สระบุรี)' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(5);
        const lng = pos.coords.longitude.toFixed(5);
        resolve({ lat, lng, label: `${lat}, ${lng}` });
      },
      () => resolve({ lat: '14.5289', lng: '100.9101', label: '14.5289, 100.9101 (ศูนย์สระบุรี)' }),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 }
    );
  });
}

/* ==========================================================================
   INITIAL SEED REPORTS & CHAT DATA (For Instant End-to-End Testing)
   ========================================================================== */
async function ensureSeedDataForDriver(driver) {
  const allReports = await TTMK_DB.getAll('reports');
  const myReports = allReports.filter((r) => r.driverId === driver.driverId);

  if (myReports.length === 0) {
    const sampleSig = driver.savedSignature || createSampleSignatureDataUri(driver.driverName);
    const seedReports = [
      {
        id: `ALC-SEED-${driver.driverId}-01`,
        category: 'alcohol',
        title: 'ใบรับรองตรวจแอลกอฮอล์และความดันโลหิต',
        createdAt: Date.now() - 3600 * 1000 * 3,
        timestampText: formatThaiDateTime(new Date(Date.now() - 3600 * 1000 * 3)),
        driverId: driver.driverId,
        driverName: driver.driverName,
        vehiclePlate: driver.vehiclePlate,
        gps: '14.5289, 100.9101',
        status: 'ผ่านพร้อมปฏิบัติงาน',
        statusType: 'pass',
        summaryBadge: '0.00 mg% • BP 118/76',
        details: {
          faceMatchPercent: '98.4%',
          alcoholMg: '0.00',
          bpSys: 118,
          bpDia: 76,
          bpPulse: 74,
          bpAssessment: 'ปกติ (SYS < 140, DIA < 90)'
        },
        photos: [
          { label: 'ภาพสแกนใบหน้า 1:1', url: driver.masterFaceUrl || createAvatarSvgDataUri(driver.driverId) }
        ],
        signatureDataUrl: sampleSig,
        signedAt: formatThaiDateTime(new Date(Date.now() - 3600 * 1000 * 3)),
        synced: true
      },
      {
        id: `TRK-SEED-${driver.driverId}-02`,
        category: 'truck',
        title: 'ใบตรวจสภาพรถบรรทุก 6 ล้อ (F-CAM-032_r3)',
        createdAt: Date.now() - 3600 * 1000 * 2.5,
        timestampText: formatThaiDateTime(new Date(Date.now() - 3600 * 1000 * 2.5)),
        driverId: driver.driverId,
        driverName: driver.driverName,
        vehiclePlate: driver.vehiclePlate,
        gps: '14.5289, 100.9101',
        status: 'พร้อมใช้งาน 100%',
        statusType: 'pass',
        summaryBadge: `${driver.fuelType === 'EV' ? 'EV 100%' : 'ดีเซล ICE'} • เข็มขัด & กล้อง REC ครบ`,
        details: {
          fuelType: driver.fuelType || 'ICE',
          inspectionMode: 'ตรวจก่อนออกเดินทางประจำวัน + ห้องโดยสาร',
          odometer: '152,480 กม.',
          passedCount: 15,
          defectCount: 0,
          noAssistant: true,
          checklistItems: [
            { name: 'ระบบเบรกและลมเบรก / เบรคมือล็อกแน่น', status: 'PASS' },
            { name: 'สภาพยาง 6 ล้อ ดอกยางและน็อตล้อครบ', status: 'PASS' },
            { name: 'ไฟส่องสว่าง ไฟเลี้ยว ไฟเบรก และแตรสัญญาณ', status: 'PASS' },
            { name: 'อุปกรณ์ฉุกเฉิน (ถังดับเพลิง 10 ปอนด์, กรวยสะท้อนแสง, หมอนรองล้อ)', status: 'PASS' },
            { name: 'ความพร้อมห้องโดยสาร: คาดเข็มขัด พขร. และกล้องหน้ารถสถานะ REC', status: 'PASS' }
          ]
        },
        photos: [],
        signatureDataUrl: sampleSig,
        signedAt: formatThaiDateTime(new Date(Date.now() - 3600 * 1000 * 2.5)),
        synced: true
      },
      {
        id: `MNT-SEED-${driver.driverId}-03`,
        category: 'maintenance',
        title: 'ใบแจ้งซ่อมบำรุงและบันทึกบิลค่าซ่อม',
        createdAt: Date.now() - 86400 * 1000 * 2,
        timestampText: formatThaiDateTime(new Date(Date.now() - 86400 * 1000 * 2)),
        driverId: driver.driverId,
        driverName: driver.driverName,
        vehiclePlate: driver.vehiclePlate,
        gps: '14.5289, 100.9101',
        status: 'ส่งเบิกบิลเรียบร้อย',
        statusType: 'warn',
        summaryBadge: 'ระบบไฟ • รวมสุทธิ 973.70 บ. (VAT 7%)',
        details: {
          ticketId: 'MNT-20261126-108',
          categoryName: 'ระบบไฟ',
          urgency: 'ปกติ',
          odometer: '151,920 กม.',
          symptom: 'เปลี่ยนหลอดไฟเลี้ยวหลังขวา 24V LED และขั้วกันน้ำมาตรฐาน',
          garageName: 'อู่สระบุรีการช่าง เซอร์วิส',
          items: [
            { name: 'หลอดไฟเลี้ยว LED 24V', qty: 2, price: 180, total: 360 },
            { name: 'ขั้วไฟกันน้ำ IP67', qty: 1, price: 250, total: 250 }
          ],
          partsCost: 610,
          laborCost: 300,
          includeVat: true,
          vatAmount: 63.70,
          grandTotal: 973.70
        },
        photos: [],
        signatureDataUrl: sampleSig,
        signedAt: formatThaiDateTime(new Date(Date.now() - 86400 * 1000 * 2)),
        synced: true
      }
    ];

    for (const rep of seedReports) {
      await TTMK_DB.putItem('reports', rep);
    }
  }
}

/* ==========================================================================
   LIVE GOOGLE SHEETS GVIZ SYNC & REAL GAS SUBMISSION + OFFLINE QUEUE
   ========================================================================== */
const DEFAULT_DRIVER_APP_PERMS = {
  alcohol: true,
  truck: true,
  maintenance: true,
  reportsPdf: true,
  requireFaceMatch: true
};

function applyLocalErpDriverOverrides() {
  try {
    const rawOv = localStorage.getItem('TTMK_ERP_DRIVERS_OVERRIDES');
    const rawDel = localStorage.getItem('TTMK_ERP_DELETED_DRIVERS');
    const ovMap = rawOv ? JSON.parse(rawOv) : {};
    const delSet = new Set((rawDel ? JSON.parse(rawDel) : []).map((x) => String(x).toUpperCase()));

    const byId = new Map();
    (MobileState.driversList || []).forEach((d) => {
      const k = String(d.driverId).toUpperCase();
      if (!delSet.has(k)) byId.set(k, d);
    });

    Object.keys(ovMap).forEach((kUpper) => {
      if (delSet.has(kUpper)) return;
      const ov = ovMap[kUpper];
      const prev = byId.get(kUpper) || {};
      const plate = ov.vehiclePlate || prev.vehiclePlate || '70-8899 กทม.';
      const isEv = plate.includes('8297') || plate.includes('1735') || plate.includes('5079') || plate.includes('5463') || String(ov.department || '').includes('EV');
      const mergedFaceRaw = ov.masterFaceUrl || prev.masterFaceUrl || '';
      byId.set(kUpper, Object.assign({}, prev, ov, {
        driverId: String(ov.driverId || kUpper).toUpperCase(),
        phone: normalizeThaiPhone(ov.phone || prev.phone || ''),
        pin: String(ov.appPin || ov.pin || prev.pin || '1234'),
        fuelType: isEv ? 'EV' : 'ICE',
        status: String(ov.status || prev.status || 'ACTIVE').toUpperCase(),
        masterFaceUrl: mergedFaceRaw ? toDirectDriveImage(mergedFaceRaw) : createAvatarSvgDataUri(String(ov.driverId || kUpper).toUpperCase()),
        appPermissions: Object.assign({}, DEFAULT_DRIVER_APP_PERMS, prev.appPermissions || {}, ov.appPermissions || {})
      }));
    });

    MobileState.driversList = Array.from(byId.values());

    // Also sync TTMK_FLEET with latest ERP Fleet_Vehicles master data so mobile dropdowns match Control Center 100%
    const rawErpVeh = localStorage.getItem('TTMK_ERP_VEHICLES');
    if (rawErpVeh && Array.isArray(TTMK_FLEET)) {
      const erpVehicles = JSON.parse(rawErpVeh);
      if (Array.isArray(erpVehicles) && erpVehicles.length > 0) {
        const mappedFleet = erpVehicles.map((v) => {
          const fullPlate = v.province ? `${v.plate} ${v.province}`.trim() : String(v.plate || '').trim();
          const isEv = v.fuelType === 'EV' || String(v.type || '').includes('EV');
          return {
            plate: fullPlate,
            fuel: isEv ? 'EV' : 'ICE',
            brand: v.brand || (isEv ? 'BYD / NEX EV' : 'ISUZU / HINO'),
            body: v.type || (isEv ? 'รถบรรทุก 6 ล้อ (EV 100%)' : 'รถบรรทุก 6 ล้อ (ดีเซล)')
          };
        }).filter((f) => f.plate && f.plate !== '-');
        if (mappedFleet.length > 0) {
          TTMK_FLEET.splice(0, TTMK_FLEET.length, ...mappedFleet);
        }
      }
    }
  } catch (e) {}
}

async function syncRegisteredDriversFromGoogleSheet() {
  applyLocalErpDriverOverrides();
  if (!isAppOnline()) {
    const cached = await TTMK_DB.getKV('drivers_cache');
    if (cached && Array.isArray(cached) && cached.length > 0) {
      MobileState.driversList = cached;
    }
    applyLocalErpDriverOverrides();
    return MobileState.driversList;
  }
  try {
    // Route Registered_Drivers lookup via Unified GAS Gateway instead of public GViz (PDPA Vault isolation)
    const sessionToken = (window.TTMK_GUARD && window.TTMK_GUARD.getActiveSession().token) || '';
    let gasDrivers = null;
    try {
      const pRes = await fetch(TTMK_CONFIG.GAS_ALCOHOL_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'VAULT_LIST_DRIVERS', sessionToken })
      });
      if (pRes.ok) {
        const pj = await pRes.json();
        if (pj && Array.isArray(pj.drivers)) gasDrivers = pj.drivers;
      }
    } catch (_) {}

    if (!gasDrivers) {
      const resp = await fetch(`${TTMK_CONFIG.GAS_ALCOHOL_URL}?action=listDrivers`);
      if (!resp.ok) return MobileState.driversList;
      const j = await resp.json();
      if (j && Array.isArray(j.drivers)) gasDrivers = j.drivers;
    }
    if (!Array.isArray(gasDrivers) || gasDrivers.length === 0) return MobileState.driversList;

    const customPins = (await TTMK_DB.getKV('custom_driver_pins')) || {};
    const fetched = [];
    gasDrivers.forEach((d) => {
      const driverId = String(d.driverId || d.id || '').trim();
      const driverName = String(d.driverName || d.name || '').trim();
      if (!driverId && !driverName) return;
      if (driverId.toLowerCase() === 'driver_id') return;

      const email = String(d.email || '');
      const phoneNorm = normalizeThaiPhone(d.phone || '');
      const plate = String(d.vehiclePlate || d.plate || '70-8899 กทม.');
      const dept = String(d.department || 'แผนกขนส่ง');
      const status = String(d.status || 'ACTIVE').toUpperCase();
      const masterFaceRaw = String(d.masterFaceUrl || '');
      const sheetPin = String(d.appPin || '');
      const sheetPermsJson = String(d.appPermissionsJson || '');
      let sheetPerms = Object.assign({}, DEFAULT_DRIVER_APP_PERMS);
      if (sheetPermsJson && sheetPermsJson.startsWith('{')) {
        try { sheetPerms = Object.assign(sheetPerms, JSON.parse(sheetPermsJson)); } catch (e) {}
      }

      const last4Hint = String(d.phoneLast4 || '');
      const defaultPin = sheetPin || customPins[driverId.toUpperCase()] ||
                         (phoneNorm.length >= 4 ? phoneNorm.slice(-4) : (last4Hint || '1234'));
      const isEv = plate.includes('8297') || plate.includes('1735') || plate.includes('5079') || plate.includes('5463') || dept.includes('EV');

      fetched.push({
        driverId: driverId.toUpperCase(),
        driverName,
        email,
        phone: phoneNorm || String(d.phone || ''),
        pin: defaultPin,
        vehiclePlate: plate,
        fuelType: isEv ? 'EV' : 'ICE',
        department: dept,
        status,
        appPermissions: sheetPerms,
        masterFaceUrl: masterFaceRaw ? toDirectDriveImage(masterFaceRaw) : createAvatarSvgDataUri(driverId.toUpperCase())
      });
    });

    if (fetched.length > 0) {
      // Backfill any blank phones in Registered_Drivers from Alcohol_Logs GViz if available
      try {
        const missingPhoneDrivers = fetched.filter((d) => !d.phone || d.phone.length < 9);
        if (missingPhoneDrivers.length > 0) {
          const alcUrl = `https://docs.google.com/spreadsheets/d/${TTMK_CONFIG.SPREADSHEET_ID}/gviz/tq?tqx=out:json&sheet=Alcohol_Logs`;
          const alcResp = await fetch(alcUrl);
          if (alcResp.ok) {
            const alcTxt = await alcResp.text();
            const as = alcTxt.indexOf('{');
            const ae = alcTxt.lastIndexOf('}');
            if (as >= 0 && ae >= 0) {
              const alcJson = JSON.parse(alcTxt.substring(as, ae + 1));
              const phoneByDrv = {};
              ((alcJson.table && alcJson.table.rows) || []).forEach((ar) => {
                const ac = ar.c || [];
                const aval = (i) => (ac[i] && ac[i].v !== null && ac[i].v !== undefined ? String(ac[i].v).trim() : '');
                const aid = aval(3).toUpperCase();
                const aem = aval(5).toLowerCase();
                const aph = normalizeThaiPhone(aval(6));
                if (aph.length >= 9) {
                  if (aid) phoneByDrv['ID:' + aid] = aph;
                  if (aem) phoneByDrv['EM:' + aem] = aph;
                }
              });
              missingPhoneDrivers.forEach((md) => {
                const recovered = phoneByDrv['ID:' + md.driverId] || (md.email ? phoneByDrv['EM:' + md.email.toLowerCase()] : '');
                if (recovered) {
                  md.phone = recovered;
                  if (!customPins[md.driverId] && md.pin === '1234') {
                    md.pin = recovered.slice(-4);
                  }
                }
              });
            }
          }
        }
      } catch (bfErr) {}

      // Preserve ALL drivers (even if two rows in Google Sheet accidentally share Driver_ID like DRV-021!)
      const mergedList = [];
      const seenComposite = new Set();
      fetched.forEach((d) => {
        const compKey = `${d.driverId.toUpperCase()}|${d.phone || d.driverName}`;
        if (seenComposite.has(compKey)) return;
        seenComposite.add(compKey);
        mergedList.push({
          ...d,
          pin: customPins[d.driverId.toUpperCase()] || d.pin || '1234'
        });
      });
      SEED_DRIVERS.forEach((sd) => {
        const exists = mergedList.some((m) => m.driverId.toUpperCase() === sd.driverId.toUpperCase() || (sd.phone && m.phone === sd.phone));
        if (!exists) mergedList.push(sd);
      });

      MobileState.driversList = mergedList;
      applyLocalErpDriverOverrides();
      MobileState.lastSheetSyncAt = formatThaiDateTime(new Date());
      await TTMK_DB.setKV('drivers_cache', MobileState.driversList);
    }
  } catch (err) {
    const cached = await TTMK_DB.getKV('drivers_cache');
    if (cached && Array.isArray(cached) && cached.length > 0) {
      MobileState.driversList = cached;
    }
    applyLocalErpDriverOverrides();
  }
  return MobileState.driversList;
}

// Extension Actions that MUST NOT be POSTed to an older GAS deployment (whose unguarded fallback appends to Alcohol_Logs!)
const EXT_V2_ACTIONS = new Set([
  'saveAppHeartbeat',
  'saveDocAck',
  'saveCompanyDoc',
  'deleteCompanyDoc',
  'publishAppRelease',
  'sendLineOaPush'
]);
const _gasExtV2Cache = new Map();

async function verifyGasExtV2Capability(endpointUrl) {
  if (!endpointUrl || !isAppOnline()) return false;
  if (_gasExtV2Cache.has(endpointUrl)) return _gasExtV2Cache.get(endpointUrl);

  const p = (async () => {
    try {
      const sep = endpointUrl.includes('?') ? '&' : '?';
      const resp = await fetch(`${endpointUrl}${sep}action=pingExtV2`, { method: 'GET' });
      if (!resp.ok) return false;
      const json = await resp.json();
      return Boolean(json && (json.extV2Supported || Array.isArray(json.docs)));
    } catch (e) {
      return false;
    }
  })();

  _gasExtV2Cache.set(endpointUrl, p);
  const supported = await p;
  _gasExtV2Cache.set(endpointUrl, supported);
  return supported;
}

// Universal GAS Dispatcher with Automatic IndexedDB Offline Queue Fallback & Anti-Duplicate Protection
let _isFlushingOfflineQueue = false;
const _inFlightSubmissionUids = new Set();

async function dispatchToGasOrQueue({ moduleType, endpointUrl, payload, localReport }) {
  const actionName = payload && payload.action ? String(payload.action) : '';

  // Guard: NEVER send extension v2 actions to an older GAS deployment that lacks extV2 handlers!
  if (EXT_V2_ACTIONS.has(actionName)) {
    const extSupported = await verifyGasExtV2Capability(endpointUrl);
    if (!extSupported) {
      return { ok: true, queuedOffline: false, skippedLegacyGas: true };
    }
  }

  // Stamp unique submissionUid for idempotency & block concurrent duplicate dispatch
  if (payload && !payload.submissionUid) {
    payload.submissionUid = (localReport && localReport.id)
      ? `UID-${localReport.id}`
      : `UID-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }
  const subUid = payload ? payload.submissionUid : '';
  if (subUid && _inFlightSubmissionUids.has(subUid)) {
    return { ok: true, duplicateBlocked: true };
  }
  if (subUid) _inFlightSubmissionUids.add(subUid);

  try {
    // Always save report immediately to local IndexedDB so driver sees it right away
    if (localReport) {
      await TTMK_DB.putItem('reports', localReport);
    }

    if (!isAppOnline()) {
      await enqueueOfflineJob({ moduleType, endpointUrl, payload, reportId: localReport ? localReport.id : null, submissionUid: subUid });
      return { ok: true, queuedOffline: true, message: 'ไม่มีสัญญาณเน็ต ระบบบันทึกลง Offline Queue ในเครื่องแล้ว จะซิงก์อัตโนมัติเมื่อออนไลน์' };
    }

    try {
      // Allow up to 55s for 4 high-res photos to upload to Google Drive on mobile 4G/5G without premature timeout+re-queue!
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 55000);
      const resp = await fetch(endpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      clearTimeout(timer);

      let data = null;
      try {
        data = await resp.json();
      } catch (parseErr) {
        data = { status: 'success' };
      }

      if (localReport) {
        localReport.synced = true;
        if (data) {
          if (data.pdfUrl || data.reportCardUrl || data.reportPhotoUrl || data.billUrl) {
            localReport.driveUrl = data.pdfUrl || data.reportCardUrl || data.reportPhotoUrl || data.billUrl;
          }
          if (data.monthlyPdfUrl && String(data.monthlyPdfUrl).startsWith('http')) {
            localReport.monthlyPdfUrl = data.monthlyPdfUrl;
          }
        }
        await TTMK_DB.putItem('reports', localReport);
      }
      return { ok: true, queuedOffline: false, data };
    } catch (netErr) {
      await enqueueOfflineJob({ moduleType, endpointUrl, payload, reportId: localReport ? localReport.id : null, submissionUid: subUid });
      return {
        ok: true,
        queuedOffline: true,
        message: 'สัญญาณอินเทอร์เน็ตขัดข้อง บันทึกข้อมูลและรูปภาพลง Offline Queue เรียบร้อยแล้ว'
      };
    }
  } finally {
    if (subUid) _inFlightSubmissionUids.delete(subUid);
  }
}

async function enqueueOfflineJob(job) {
  const existing = await TTMK_DB.getAll('offline_queue');
  const dup = existing.some((q) =>
    (job.reportId && q.reportId === job.reportId) ||
    (job.submissionUid && q.submissionUid === job.submissionUid)
  );
  if (dup) {
    await refreshOfflineQueueBadge();
    return;
  }
  const queueItem = {
    queueId: `Q-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    createdAt: Date.now(),
    createdText: formatThaiDateTime(new Date()),
    ...job
  };
  await TTMK_DB.putItem('offline_queue', queueItem);
  await refreshOfflineQueueBadge();
}

async function flushOfflineQueue(showNotification = false) {
  if (_isFlushingOfflineQueue) return 0;
  _isFlushingOfflineQueue = true;

  try {
    const queue = await TTMK_DB.getAll('offline_queue');
    MobileState.offlineQueue = queue;
    if (queue.length === 0 || !isAppOnline()) {
      await refreshOfflineQueueBadge();
      return 0;
    }

    let syncedCount = 0;
    for (const item of queue) {
      try {
        const act = item.payload && item.payload.action ? String(item.payload.action) : '';
        if (EXT_V2_ACTIONS.has(act)) {
          const okExt = await verifyGasExtV2Capability(item.endpointUrl);
          if (!okExt) {
            // Purge legacy-incompatible extension items from queue so they never spam Alcohol_Logs
            await TTMK_DB.deleteItem('offline_queue', item.queueId);
            continue;
          }
        }

        const resp = await fetch(item.endpointUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(item.payload)
        });
        if (resp.ok || resp.type === 'opaque') {
          await TTMK_DB.deleteItem('offline_queue', item.queueId);
          if (item.reportId) {
            const allReps = await TTMK_DB.getAll('reports');
            const target = allReps.find((r) => r.id === item.reportId);
            if (target) {
              target.synced = true;
              await TTMK_DB.putItem('reports', target);
            }
          }
          syncedCount++;
        }
      } catch (e) {
        // Keep remaining items in queue for next online cycle
      }
    }

    await refreshOfflineQueueBadge();
    if (syncedCount > 0 && showNotification && window.Swal) {
      Swal.fire({
        icon: 'success',
        title: `ซิงก์ข้อมูลออฟไลน์สำเร็จ ${syncedCount} รายการ`,
        text: 'ส่งข้อมูลและรูปภาพที่ค้างในเครื่องขึ้น Google Sheets & Google Drive เรียบร้อยแล้ว',
        timer: 2500,
        showConfirmButton: false
      });
    }
    return syncedCount;
  } finally {
    _isFlushingOfflineQueue = false;
  }
}

async function refreshOfflineQueueBadge() {
  const queue = await TTMK_DB.getAll('offline_queue');
  MobileState.offlineQueue = queue;
  const pill = document.getElementById('networkStatusPill');
  const homeBanner = document.getElementById('offlineQueueBanner');
  const countSpan = document.getElementById('offlineQueueCount');

  // Show minimal glowing LED signal dot instead of technical connection text
  if (pill) {
    if (!isAppOnline()) {
      pill.className = 'signal-led-dot offline';
      pill.title = `โหมดอับสัญญาณ (รอส่ง ${queue.length} รายการ)`;
    } else if (queue.length > 0) {
      pill.className = 'signal-led-dot syncing';
      pill.title = `กำลังซิงก์ข้อมูลค้าง ${queue.length} รายการ`;
    } else {
      pill.className = 'signal-led-dot';
      pill.title = 'สัญญาณเชื่อมต่อปกติ';
    }
    pill.innerHTML = '';
  }

  if (homeBanner && countSpan) {
    countSpan.textContent = queue.length;
    if (queue.length > 0) {
      homeBanner.classList.remove('hidden');
    } else {
      homeBanner.classList.add('hidden');
    }
  }
}
