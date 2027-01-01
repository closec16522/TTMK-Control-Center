/**
 * ============================================================================
 * TTMK Mobile - Driver Edition | Driver Rewards Catalog, 6-Wheel Tire Check
 * & Quarterly 90-Day Equipment Audit Add-On Module (v2.5.1)
 * ============================================================================
 */
(function () {
  'use strict';

  const TIRE_INV_KEY = 'TTMK_TIRE_INVENTORY_V1';
  const TIRE_SWAP_KEY = 'TTMK_TIRE_SWAP_LOGS_V1';
  const QUARTERLY_AUDIT_KEY = 'TTMK_QUARTERLY_AUDIT_V1';
  const FALLBACK_LEDGER_KEY = 'TTMK_POINTS_LEDGER_V1';
  const FALLBACK_REDEEM_KEY = 'TTMK_REWARD_REDEMPTIONS_V1';

  const WHEELS = [
    { code: 'FL', name: 'ล้อหน้าซ้าย (FL)', psi: 105 },
    { code: 'FR', name: 'ล้อหน้าขวา (FR)', psi: 105 },
    { code: 'RL_OUT', name: 'หลังซ้าย-นอก (RL_OUT)', psi: 110 },
    { code: 'RL_IN', name: 'หลังซ้าย-ใน (RL_IN)', psi: 110 },
    { code: 'RR_IN', name: 'หลังขวา-ใน (RR_IN)', psi: 110 },
    { code: 'RR_OUT', name: 'หลังขวา-นอก (RR_OUT)', psi: 110 }
  ];

  const QA_ITEMS = [
    { key: 'front', label: '1.1 รูปรถด้านหน้า + แผ่นสะท้อนแสง' },
    { key: 'left', label: '1.2 รูปรถด้านซ้าย + แผ่นสะท้อนแสง' },
    { key: 'right', label: '1.3 รูปรถด้านขวา + แผ่นสะท้อนแสง' },
    { key: 'rear', label: '1.4 รูปรถด้านท้าย + แผ่นสะท้อนแสง' },
    { key: 'dashcam', label: '2. กล้องติดรถ (ไฟสถานะ REC)' },
    { key: 'cones3', label: '3. กรวยยาง/ป้ายสามเหลี่ยมสะท้อนแสง (>= 3 อัน)' },
    { key: 'flasher', label: '4. ไฟกระพริบฉุกเฉิน' },
    { key: 'chocks2', label: '5. หมอนรองล้อ (ครบ 2 อัน)' },
    { key: 'seatbeltDlt', label: '6. เข็มขัดนิรภัย (ตามเกณฑ์ ขบ.)' },
    { key: 'logbookDlt', label: '7. สมุดประจำรถ (ตามเกณฑ์ ขบ.)' },
    { key: 'contractorManual', label: '8. คู่มือความปลอดภัยของ ผรม.' },
    { key: 'extinguisher', label: '9. ถังดับเพลิงพร้อมเกจปกติ' },
    { key: 'reverseCam', label: '10. กล้องถอยหลัง (ติ๊กยกเว้นได้ถ้ารถไม่มีติดตั้ง)', optional: true }
  ];

  const FALLBACK_CATALOG = [
    { id: 'RWD-CAFE-50', name: 'คูปองเครื่องดื่ม Café Amazon 50 บาท', pointsCost: 15, category: 'เครื่องดื่ม', stockTotal: 30, stockRemaining: 30, imageUrl: '', status: 'ACTIVE', icon: '☕' },
    { id: 'RWD-FUEL-200', name: 'บัตรเติมน้ำมัน / ชาร์จไฟ มูลค่า 200 บาท', pointsCost: 45, category: 'เดินทาง', stockTotal: 20, stockRemaining: 20, imageUrl: '', status: 'ACTIVE', icon: '⛽' },
    { id: 'RWD-POLO-TTMK', name: 'เสื้อโปโล TTMK Safety Champion Limited', pointsCost: 60, category: 'เครื่องแต่งกาย', stockTotal: 15, stockRemaining: 15, imageUrl: '', status: 'ACTIVE', icon: '👕' },
    { id: 'RWD-LOTUS-300', name: 'บัตรของขวัญ Lotus / Big C มูลค่า 300 บาท', pointsCost: 80, category: 'ของใช้ครอบครัว', stockTotal: 15, stockRemaining: 15, imageUrl: '', status: 'ACTIVE', icon: '🛒' },
    { id: 'RWD-CASH-500', name: 'โบนัสพิเศษพนักงานขับรถดีเด่น 500 บาท', pointsCost: 120, category: 'รางวัลเงินสด', stockTotal: 10, stockRemaining: 10, imageUrl: '', status: 'ACTIVE', icon: '🏆' }
  ];

  const MobEntState = {
    tireTab: 'inventory', // 'inventory' | 'swap'
    tirePhotos: {},
    swapPhotos: { oldPhoto: '', newPhoto: '' },
    qaPhotos: {},
    qaReverseExempt: false
  };

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function getGasUrl() {
    return (window.TTMK_CONFIG && (TTMK_CONFIG.GAS_ALCOHOL_URL || TTMK_CONFIG.GAS_MOBILE_EXT_URL)) ||
      'https://script.google.com/macros/s/AKfycbxbyJ1yWNodowMh-OLxqBuFvH-Pk-TLwg7dRv_lwT7bbTJBu5MH_lhqxE3KwJ7lDH407g/exec';
  }

  function postEnterpriseToCloud(payload) {
    try {
      if (typeof isAppOnline === 'function' && !isAppOnline()) return;
      fetch(getGasUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      }).catch(() => {});
    } catch (_) {}
  }

  function normalizeMobileRewardImg(rawUrl) {
    const s = String(rawUrl || '').trim();
    if (!s) return '';
    if (s.startsWith('data:image/')) return s;
    if (typeof window.normalizeDriveImageUrl === 'function') return window.normalizeDriveImageUrl(s);
    const m = s.match(/\/file\/d\/([a-zA-Z0-9_-]{15,})/) || s.match(/[?&]id=([a-zA-Z0-9_-]{15,})/);
    if (m && m[1]) return `https://drive.google.com/thumbnail?id=${m[1]}&sz=w800`;
    return s;
  }

  async function syncMobileRewardsConfigFromGas() {
    const pe = getPointsEngine();
    if (!pe || typeof pe.syncRemoteConfig !== 'function') return false;
    if (typeof isAppOnline === 'function' && !isAppOnline()) return false;
    try {
      const base = getGasUrl();
      const sep = base.includes('?') ? '&' : '?';
      const res = await fetch(`${base}${sep}action=listRewardsConfig&_t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return false;
      const json = await res.json();
      if (json && json.success) {
        pe.syncRemoteConfig({
          catalog: Array.isArray(json.catalog) && json.catalog.length > 0 ? json.catalog : undefined,
          rules: Array.isArray(json.rules) && json.rules.length > 0 ? json.rules : undefined
        });
        return true;
      }
    } catch (_) {}
    return false;
  }

  // Self-contained fallback points engine in case offline/older APK runs before telemetry script loads
  function getPointsEngine() {
    if (window.TTMK_POINTS_ENGINE) return window.TTMK_POINTS_ENGINE;
    const loadJson = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (_) { return []; } };
    const saveJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
    return {
      REWARD_CATALOG: FALLBACK_CATALOG,
      getDriverPointsSummary(driverId) {
        const clean = String(driverId || 'DRV-001').trim().toUpperCase();
        const ledgerEntries = loadJson(FALLBACK_LEDGER_KEY).filter((e) => String(e.driverId).toUpperCase() === clean);
        const confirmedBalance = ledgerEntries.reduce((s, e) => s + (Number(e.pointsDelta) || 0), 0);
        const redemptions = loadJson(FALLBACK_REDEEM_KEY).filter((r) => String(r.driverId).toUpperCase() === clean);
        const pendingReserved = redemptions
          .filter((r) => r.status === 'PENDING_APPROVAL')
          .reduce((s, r) => s + (Number(r.pointsCost) || 0), 0);
        return {
          driverId: clean,
          confirmedBalance,
          pendingReserved,
          availableToRequest: Math.max(0, confirmedBalance - pendingReserved),
          ledgerEntries,
          redemptions
        };
      },
      awardPoints({ eventType, driverId, driverName = '', vehiclePlate = '-', refId = '' }) {
        const clean = String(driverId || 'DRV-001').trim().toUpperCase();
        const now = new Date();
        const dayStr = now.toISOString().slice(0, 10);
        const qTag = `${now.getFullYear()}-Q${Math.floor(now.getMonth() / 3) + 1}`;
        const idem = eventType === 'QUARTERLY_AUDIT'
          ? `QUARTER_${qTag}_${String(vehiclePlate || '-').split(' ')[0].toUpperCase()}`
          : `${dayStr}_${clean}_${eventType}`;
        const ledger = loadJson(FALLBACK_LEDGER_KEY);
        if (ledger.some((x) => x.idempotencyKey === idem)) {
          return { created: false, duplicate: true, balance: this.getDriverPointsSummary(clean).confirmedBalance };
        }
        const delta = eventType === 'QUARTERLY_AUDIT' ? 10 : 1;
        const entry = {
          ledgerId: 'PTS-' + Date.now().toString().slice(-7),
          timestamp: now.toISOString(),
          idempotencyKey: idem,
          driverId: clean,
          driverName,
          vehiclePlate,
          eventType,
          pointsDelta: delta,
          refId
        };
        ledger.push(entry);
        saveJson(FALLBACK_LEDGER_KEY, ledger);
        return { created: true, duplicate: false, entry, balance: this.getDriverPointsSummary(clean).confirmedBalance };
      },
      requestRedemption({ driverId, driverName = '', phone = '', rewardId }) {
        const rw = FALLBACK_CATALOG.find((x) => x.id === rewardId);
        if (!rw) throw new Error('ไม่พบรายการของรางวัล');
        const sum = this.getDriverPointsSummary(driverId);
        if (sum.availableToRequest < rw.pointsCost) {
          throw new Error(`คะแนนที่ใช้แลกได้ไม่เพียงพอ (${sum.availableToRequest}/${rw.pointsCost} คะแนน)`);
        }
        const all = loadJson(FALLBACK_REDEEM_KEY);
        const req = {
          redemptionId: 'RDM-' + Date.now().toString().slice(-6),
          requestedAt: new Date().toISOString(),
          driverId: String(driverId || 'DRV-001').toUpperCase(),
          driverName,
          phone,
          rewardId: rw.id,
          rewardName: rw.name,
          pointsCost: rw.pointsCost,
          status: 'PENDING_APPROVAL'
        };
        all.unshift(req);
        saveJson(FALLBACK_REDEEM_KEY, all);
        return req;
      }
    };
  }

  function getActiveDriver() {
    let base = (window.MobileState && window.MobileState.driver) ? window.MobileState.driver : {
      driverId: localStorage.getItem('TTMK_DRIVER_ID') || 'DRV-001',
      driverName: 'พนักงานขับรถ TTMK',
      vehiclePlate: '72-8297 สระบุรี',
      phone: ''
    };
    // Always sync latest plate/name if updated in ERP Master
    try {
      const ovMap = JSON.parse(localStorage.getItem('TTMK_ERP_DRIVERS_OVERRIDES') || '{}');
      const ov = ovMap[String(base.driverId || '').toUpperCase()];
      if (ov) {
        if (ov.driverName) base.driverName = ov.driverName;
        if (ov.vehiclePlate && ov.vehiclePlate !== '-') base.vehiclePlate = ov.vehiclePlate;
        if (ov.phone) base.phone = ov.phone;
      }
    } catch (_) {}
    return base;
  }

  function showModal(id) {
    const m = document.getElementById(id);
    if (!m) return null;
    m.classList.add('active');
    m.classList.add('open');
    m.scrollTop = 0;
    return m;
  }

  function hideModal(id) {
    const m = document.getElementById(id);
    if (!m) return;
    m.classList.remove('active');
    m.classList.remove('open');
  }

  async function compressSelectedFile(inputEl, onReady) {
    if (!inputEl.files || !inputEl.files[0]) return;
    try {
      const file = inputEl.files[0];
      const compressed = window.TTMK_IMAGE_UTILS
        ? await window.TTMK_IMAGE_UTILS.compressImageFile(file, 1024, 0.72)
        : await new Promise((res) => {
            const r = new FileReader();
            r.onload = () => res(String(r.result));
            r.readAsDataURL(file);
          });
      inputEl.value = '';
      onReady(compressed);
    } catch (err) {
      if (window.Swal) Swal.fire({ icon: 'error', title: 'อ่านไฟล์ภาพไม่สำเร็จ', text: err.message });
    }
  }

  function captureWithLiveCamera(slotId, title, onCaptured) {
    if (window.TruckWizard && typeof window.TruckWizard.openDedicatedLiveSnap === 'function') {
      window.TruckWizard.openDedicatedLiveSnap(slotId, title, 'environment', (dataUrl) => {
        onCaptured(dataUrl);
      });
      return;
    }
    const fallbackInput = document.getElementById('fileInput_' + slotId);
    if (fallbackInput) fallbackInput.click();
  }

  function refreshPointsBadge() {
    const pe = getPointsEngine();
    const drv = getActiveDriver();
    if (!drv || !drv.driverId) return;
    localStorage.setItem('TTMK_DRIVER_ID', drv.driverId);

    const sum = pe.getDriverPointsSummary(drv.driverId);
    const homeBadge = document.getElementById('homeDriverPointsBadge');
    if (homeBadge) {
      homeBadge.textContent = `🏆 ${sum.confirmedBalance} แต้มสะสม`;
    }

    // Update 90-day quarterly status badge on mobile home tile
    const qaBadge = document.getElementById('homeQuarterlyStatusBadge');
    if (qaBadge) {
      try {
        const audits = JSON.parse(localStorage.getItem(QUARTERLY_AUDIT_KEY) || '{}');
        const plateKey = String(drv.vehiclePlate || '').split(' ')[0];
        const list = audits[drv.vehiclePlate] || audits[plateKey] || [];
        if (window.TTMK_AUDIT_CYCLE) {
          const evalRes = window.TTMK_AUDIT_CYCLE.evaluateAuditStatus(list[0] ? list[0].timestamp : null);
          qaBadge.textContent = `${evalRes.badgeText} • +10 แต้ม`;
          qaBadge.className = `badge-pill ${evalRes.status === 'PASS' ? 'badge-pass' : 'badge-warn'}`;
        } else if (list[0]) {
          qaBadge.textContent = '✓ ตรวจแล้วในรอบนี้ • +10 แต้ม';
          qaBadge.className = 'badge-pill badge-pass';
        }
      } catch (_) {}
    }
  }

  // ==========================================================================
  // 1. MENU 8: DRIVER REWARDS & POINTS LEDGER MODAL (Mobile)
  // ==========================================================================
  function openRewardsModal() {
    if (!showModal('modal-driver-rewards')) return;
    renderRewardsModalBody();
    syncMobileRewardsConfigFromGas().then((synced) => {
      if (synced) renderRewardsModalBody();
    });
  }

  function closeRewardsModal() {
    hideModal('modal-driver-rewards');
    refreshPointsBadge();
  }

  function formatRuleFreqBadge(rule) {
    const f = String(rule.frequency || 'DAILY').toUpperCase();
    if (f === 'PER_TRIP') return `/รอบ (สูงสุด ${rule.maxPerDay || 3}/วัน)`;
    if (f === 'WEEKLY' || f === 'WEEKLY_PLATE') return '/สัปดาห์';
    if (f === 'QUARTERLY_PLATE') return '/3 เดือน';
    if (f === 'ONCE_PER_REF') return '/ฉบับ';
    if (f === 'STREAK_MILESTONE') return ' โบนัสต่อเนื่อง';
    return '/วัน';
  }

  function renderRewardsModalBody() {
    const body = document.getElementById('driverRewardsModalBody');
    if (!body) return;
    const drv = getActiveDriver();
    const pe = getPointsEngine();
    const sum = pe.getDriverPointsSummary(drv.driverId);
    const catalog = typeof pe.getRewardCatalog === 'function'
      ? pe.getRewardCatalog()
      : (pe.REWARD_CATALOG || FALLBACK_CATALOG);
    const enabledRules = typeof pe.loadPointRulesList === 'function'
      ? pe.loadPointRulesList().filter((r) => r.enabled)
      : [
          { label: 'เป่าแอลกอฮอล์', points: 1, frequency: 'DAILY' },
          { label: 'ตรวจรถ 6 ล้อ', points: 1, frequency: 'DAILY' },
          { label: 'อุปกรณ์ 3 เดือน', points: 10, frequency: 'QUARTERLY_PLATE' }
        ];

    body.innerHTML = `
      <div style="display:grid; gap:0.75rem;">
        <div class="ent-card" style="background:linear-gradient(135deg,#1e3a8a,#2563eb); color:#fff; padding:1rem;">
          <div style="font-size:0.82rem; opacity:0.9;">คะแนนสะสมของฉัน (${esc(drv.driverName)} • ${esc(drv.driverId)})</div>
          <div style="font-size:2rem; font-weight:900; line-height:1.15; margin-top:0.2rem;">🏆 ${sum.confirmedBalance} คะแนน</div>
          <div style="font-size:0.78rem; margin-top:0.35rem; opacity:0.92;">
            ใช้แลกได้ตอนนี้: <b>${sum.availableToRequest} แต้ม</b> ${sum.pendingReserved > 0 ? `(รออนุมัติ ${sum.pendingReserved} แต้ม — หักเมื่อ Admin อนุมัติเท่านั้น)` : ''}
          </div>
          <div style="display:flex; gap:0.35rem; flex-wrap:wrap; margin-top:0.55rem; font-size:0.71rem;">
            ${enabledRules.map((r) => `
              <span style="background:rgba(255,255,255,0.18); padding:0.2rem 0.5rem; border-radius:99px;">
                +${r.points} ${esc(String(r.label || r.eventType).split('(')[0].trim())}${esc(formatRuleFreqBadge(r))}
              </span>
            `).join('')}
          </div>
        </div>

        <div class="ent-card" style="padding:0.85rem;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.55rem;">
            <div style="font-weight:800; font-size:0.96rem;">🎁 ของรางวัลที่แลกได้ (${catalog.length})</div>
            <span style="font-size:0.72rem; color:var(--text-secondary); font-weight:700;">ตัดสต็อกเมื่ออนุมัติ</span>
          </div>
          <div style="display:grid; gap:0.55rem;">
            ${catalog.length === 0
              ? '<div style="font-size:0.82rem; color:var(--text-muted); text-align:center; padding:1rem 0;">ยังไม่มีรายการของรางวัลที่เปิดให้แลก</div>'
              : catalog.map((rw) => {
                const rem = rw.stockRemaining !== undefined ? Number(rw.stockRemaining) : 99;
                const inStock = rem > 0;
                const canAfford = sum.availableToRequest >= rw.pointsCost;
                const ok = inStock && canAfford;
                const imgSrc = normalizeMobileRewardImg(rw.imageUrl);
                const stockBadgeStyle = !inStock
                  ? 'background:#dc2626; color:#fff;'
                  : rem <= 3
                    ? 'background:rgba(245,158,11,0.18); color:#b45309;'
                    : 'background:rgba(16,185,129,0.15); color:#047857;';
                const btnLabel = !inStock
                  ? 'ของหมด'
                  : ok
                    ? 'แลกรางวัล'
                    : `ขาด ${rw.pointsCost - sum.availableToRequest}`;

                return `
                  <div style="display:flex; align-items:center; justify-content:space-between; gap:0.65rem; padding:0.65rem; border:1px solid var(--border-subtle); border-radius:0.85rem; ${!inStock ? 'opacity:0.68;' : ''}">
                    <div style="display:flex; align-items:center; gap:0.6rem; min-width:0; flex:1;">
                      ${imgSrc
                        ? `<img src="${esc(imgSrc)}" alt="${esc(rw.name)}" style="width:54px; height:54px; border-radius:0.65rem; object-fit:cover; flex-shrink:0; border:1px solid var(--border-subtle);">`
                        : `<div style="width:46px; height:46px; border-radius:0.65rem; background:var(--surface-muted); display:flex; align-items:center; justify-content:center; font-size:1.45rem; flex-shrink:0;">${esc(rw.icon || '🎁')}</div>`
                      }
                      <div style="min-width:0;">
                        <div style="font-weight:800; font-size:0.88rem; line-height:1.25;">${esc(rw.name)}</div>
                        <div style="display:flex; align-items:center; gap:0.35rem; flex-wrap:wrap; margin-top:0.2rem;">
                          <span style="font-size:0.76rem; color:#d97706; font-weight:800;">ใช้ ${rw.pointsCost} คะแนน</span>
                          <span style="font-size:0.7rem; padding:0.1rem 0.45rem; border-radius:99px; font-weight:800; ${stockBadgeStyle}">
                            ${inStock ? `คงเหลือ ${rem} ชิ้น` : 'ของหมด (0)'}
                          </span>
                        </div>
                        ${rw.description ? `<div style="font-size:0.72rem; color:var(--text-secondary); margin-top:0.15rem;">${esc(rw.description)}</div>` : ''}
                      </div>
                    </div>
                    <button type="button" class="btn-touch ${ok ? 'btn-primary' : 'btn-outline'}"
                            ${ok ? '' : 'disabled style="opacity:0.45; width:auto; min-height:40px; padding:0.35rem 0.75rem; font-size:0.78rem; flex-shrink:0;"'}
                            style="width:auto; min-height:40px; padding:0.35rem 0.75rem; font-size:0.78rem; flex-shrink:0;"
                            onclick="MobileEnterpriseAddons.redeemReward('${esc(rw.id)}')">
                      ${btnLabel}
                    </button>
                  </div>
                `;
              }).join('')}
          </div>
        </div>

        <div class="ent-card" style="padding:0.85rem;">
          <div style="font-weight:800; font-size:0.94rem; margin-bottom:0.45rem;">📋 สถานะคำขอแลกรางวัลของฉัน (${sum.redemptions.length})</div>
          ${sum.redemptions.length === 0
            ? '<div style="font-size:0.82rem; color:var(--text-muted);">ยังไม่มีคำขอแลกของรางวัล</div>'
            : `<div style="display:grid; gap:0.4rem;">
                ${sum.redemptions.slice(0, 10).map((r) => `
                  <div style="padding:0.55rem; border-radius:0.7rem; background:var(--surface-muted); font-size:0.8rem; display:flex; justify-content:space-between; align-items:center;">
                    <div>
                      <div style="font-weight:800;">${esc(r.rewardName)} (${r.pointsCost} แต้ม)</div>
                      <div style="font-size:0.72rem; color:var(--text-secondary);">${esc(String(r.requestedAt).slice(0, 16).replace('T', ' '))}</div>
                    </div>
                    <span class="badge-pill ${r.status === 'APPROVED' ? 'badge-pass' : 'badge-warn'}">
                      ${r.status === 'APPROVED' ? 'อนุมัติแล้ว' : r.status === 'REJECTED' ? 'ไม่อนุมัติ' : 'รออนุมัติ'}
                    </span>
                  </div>
                `).join('')}
              </div>`}
        </div>

        <div class="ent-card" style="padding:0.85rem;">
          <div style="font-weight:800; font-size:0.94rem; margin-bottom:0.45rem;">📜 ประวัติรับ/ใช้คะแนนล่าสุด</div>
          ${sum.ledgerEntries.length === 0
            ? '<div style="font-size:0.82rem; color:var(--text-muted);">ยังไม่มีรายการคะแนน — เมื่อส่งผลเป่าแอลกอฮอล์ (+1), ตรวจรถ (+1) หรือตรวจอุปกรณ์ครบ 3 เดือน (+10) แต้มจะสะสมที่นี่อัตโนมัติ</div>'
            : `<div style="display:grid; gap:0.35rem; font-size:0.8rem;">
                ${sum.ledgerEntries.slice().reverse().slice(0, 12).map((e) => `
                  <div style="display:flex; justify-content:space-between; padding:0.45rem 0; border-bottom:1px solid var(--border-subtle);">
                    <div>
                      <div style="font-weight:700;">${esc(e.eventType)}</div>
                      <div style="font-size:0.7rem; color:var(--text-muted);">${esc(e.idempotencyKey)}</div>
                    </div>
                    <strong style="color:${e.pointsDelta > 0 ? '#16a34a' : '#dc2626'};">${e.pointsDelta > 0 ? '+' + e.pointsDelta : e.pointsDelta} แต้ม</strong>
                  </div>
                `).join('')}
              </div>`}
        </div>
      </div>
    `;
  }

  function redeemReward(rewardId) {
    const drv = getActiveDriver();
    const pe = getPointsEngine();
    try {
      const req = pe.requestRedemption({
        driverId: drv.driverId,
        driverName: drv.driverName,
        phone: drv.phone || '',
        rewardId
      });
      postEnterpriseToCloud({
        action: 'REWARD_REQUEST',
        redemptionId: req.redemptionId,
        driverId: drv.driverId,
        driverName: drv.driverName,
        phone: drv.phone || '',
        rewardId: req.rewardId,
        rewardName: req.rewardName,
        pointsCost: req.pointsCost
      });
      renderRewardsModalBody();
      refreshPointsBadge();
      if (window.Swal) {
        Swal.fire({
          icon: 'success',
          title: 'ส่งคำขอแลกรางวัลแล้ว!',
          text: `รหัส ${req.redemptionId} ส่งถึงศูนย์ควบคุมแล้ว ระบบจะหักแต้มเมื่อแอดมินกดอนุมัติเท่านั้น`,
          confirmButtonText: 'ตกลง'
        });
      }
    } catch (err) {
      if (window.Swal) Swal.fire({ icon: 'error', title: 'แลกรางวัลไม่สำเร็จ', text: err.message });
    }
  }

  // ==========================================================================
  // 2. MENU 6: MOBILE 6-WHEEL TIRE LIFECYCLE MODAL
  // ==========================================================================
  function openTireModal() {
    if (!showModal('modal-mobile-tires')) return;
    renderTireModalBody();
  }

  function closeTireModal() {
    hideModal('modal-mobile-tires');
  }

  function snapshotTireInputsBeforeRerender() {
    const draft = {};
    WHEELS.forEach((w) => {
      const b = document.getElementById(`mobTireBrand_${w.code}`);
      if (!b) return;
      draft[w.code] = {
        brandModel: b.value,
        dotCode: document.getElementById(`mobTireDot_${w.code}`)?.value || '',
        treadMm: document.getElementById(`mobTireTread_${w.code}`)?.value || '',
        psi: document.getElementById(`mobTirePsi_${w.code}`)?.value || '',
        installOdometer: document.getElementById(`mobTireOdo_${w.code}`)?.value || ''
      };
    });
    return draft;
  }

  function renderTireModalBody(draftInputs) {
    const body = document.getElementById('mobileTireModalBody');
    if (!body) return;
    const drv = getActiveDriver();
    const plate = String(drv.vehiclePlate || '72-8297').split(' ')[0];
    let invAll = {};
    try { invAll = JSON.parse(localStorage.getItem(TIRE_INV_KEY) || '{}'); } catch (_) {}
    const curTires = (invAll[plate] && invAll[plate].tires) || {};
    const draft = draftInputs || {};

    body.innerHTML = `
      <div style="display:grid; gap:0.75rem;">
        <div class="font-scale-group" style="display:grid; grid-template-columns:1fr 1fr;">
          <button type="button" class="font-scale-btn ${MobEntState.tireTab === 'inventory' ? 'active' : ''}"
                  onclick="MobileEnterpriseAddons.setTireTab('inventory')">🛞 บันทึกยางครบ 6 เส้น</button>
          <button type="button" class="font-scale-btn ${MobEntState.tireTab === 'swap' ? 'active' : ''}"
                  onclick="MobileEnterpriseAddons.setTireTab('swap')">🔄 เปลี่ยน/สลับยาง</button>
        </div>

        ${MobEntState.tireTab === 'inventory' ? `
          <div class="ent-card" style="padding:0.8rem; display:grid; gap:0.65rem;">
            <div style="font-weight:800; font-size:0.92rem;">ทะเบียน ${esc(drv.vehiclePlate)} — บังคับถ่ายรูปสดครบ 6 เส้น</div>
            ${WHEELS.map((w) => {
              const t = Object.assign({}, curTires[w.code] || {}, draft[w.code] || {});
              const img = MobEntState.tirePhotos[w.code] || t.photoUrl || '';
              return `
                <div style="padding:0.65rem; border:1px solid var(--border-subtle); border-radius:0.8rem; display:grid; gap:0.45rem;">
                  <div style="display:flex; justify-content:space-between; align-items:center;">
                    <strong style="font-size:0.88rem;">🛞 ${esc(w.name)}</strong>
                    <span class="badge-pill ${img ? 'badge-pass' : 'badge-warn'}" style="font-size:0.7rem;">${img ? '✓ มีรูปแล้ว' : '* ต้องถ่ายรูป'}</span>
                  </div>
                  <input type="text" id="mobTireBrand_${w.code}" class="ent-input" placeholder="ยี่ห้อ/รุ่น เช่น Bridgestone R150 *" value="${esc(t.brandModel || '')}">
                  <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.4rem;">
                    <input type="text" id="mobTireDot_${w.code}" class="ent-input" placeholder="DOT/ล็อต เช่น 2425 *" value="${esc(t.dotCode || '')}">
                    <input type="number" step="0.1" id="mobTireTread_${w.code}" class="ent-input" placeholder="ดอกยาง mm *" value="${t.treadMm ?? ''}">
                    <input type="number" id="mobTirePsi_${w.code}" class="ent-input" placeholder="ลมยาง PSI *" value="${t.psi !== undefined && t.psi !== '' ? t.psi : w.psi}">
                    <input type="number" min="0" id="mobTireOdo_${w.code}" class="ent-input" placeholder="เลขไมล์ติดตั้ง *"
                           value="${t.installOdometer !== undefined && t.installOdometer !== '' ? t.installOdometer : 0}"
                           onfocus="if(this.value==='0')this.value=''">
                  </div>
                  <div style="display:grid; grid-template-columns:1.25fr 1fr; gap:0.4rem;">
                    <button type="button" class="btn-touch btn-primary" style="min-height:42px; font-size:0.8rem; padding:0.35rem 0.5rem;"
                            onclick="MobileEnterpriseAddons.snapTireLive('${w.code}', 'ถ่ายภาพสดยาง ${esc(w.name)}')">
                      <i class="fa-solid fa-camera"></i> กล้องสด ${w.code}
                    </button>
                    <label class="btn-touch btn-outline" style="min-height:42px; font-size:0.78rem; margin:0; padding:0.35rem 0.5rem;">
                      <i class="fa-solid fa-image"></i> เลือก/กล้องเครื่อง
                      <input type="file" id="fileInput_tire_${w.code}" accept="image/*" capture="environment" class="hidden"
                             onchange="MobileEnterpriseAddons.onTirePhotoPicked('${w.code}', this)">
                    </label>
                  </div>
                  ${img ? `<img src="${img}" style="width:100%; height:96px; object-fit:cover; border-radius:0.6rem;">` : ''}
                </div>
              `;
            }).join('')}
            <button type="button" class="btn-touch btn-success" onclick="MobileEnterpriseAddons.saveMobile6Tires()">
              <i class="fa-solid fa-floppy-disk"></i> บันทึกข้อมูลยางครบทั้ง 6 เส้น & ซิงก์ศูนย์ควบคุม
            </button>
          </div>
        ` : `
          <div class="ent-card" style="padding:0.8rem; display:grid; gap:0.6rem;">
            <div style="font-weight:800; font-size:0.92rem;">🔄 แจ้งเปลี่ยนยาง / สลับยาง (${esc(drv.vehiclePlate)})</div>
            <select id="mobSwapPos" class="ent-select">
              ${WHEELS.map((w) => `<option value="${w.code}">${esc(w.name)}</option>`).join('')}
            </select>
            <select id="mobSwapReason" class="ent-select">
              <option value="ดอกยางสึก">ดอกยางสึก</option>
              <option value="ยางรั่ว">ยางรั่ว</option>
              <option value="แก้มยางฉีก/บวม">แก้มยางฉีก/บวม</option>
              <option value="ครบกำหนดสลับยาง">ครบกำหนดสลับยาง</option>
            </select>
            <input type="number" min="0" value="0" onfocus="if(this.value==='0')this.value=''" id="mobSwapOdo" class="ent-input" placeholder="เลขไมล์ปัจจุบัน (กม.) *">
            <input type="text" id="mobSwapBrand" class="ent-input" placeholder="ยี่ห้อ/รุ่น & DOT ยางใหม่ *">
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.4rem;">
              <input type="number" step="0.1" id="mobSwapTread" class="ent-input" placeholder="ดอกยางใหม่ (mm) *">
              <input type="number" id="mobSwapPsi" class="ent-input" placeholder="ลมยางใหม่ (PSI) *">
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.45rem;">
              <div style="display:grid; gap:0.35rem;">
                <button type="button" class="btn-touch btn-outline" style="min-height:42px; font-size:0.78rem;"
                        onclick="MobileEnterpriseAddons.snapSwapLive('oldPhoto', 'ถ่ายรูปยางเก่าที่ถอด')">
                  📷 1. กล้องสดยางเก่า *
                </button>
                <label class="btn-touch btn-outline" style="min-height:36px; font-size:0.74rem; margin:0;">
                  แนบไฟล์ยางเก่า
                  <input type="file" accept="image/*" capture="environment" class="hidden"
                         onchange="MobileEnterpriseAddons.onSwapPhotoPicked('oldPhoto', this)">
                </label>
                ${MobEntState.swapPhotos.oldPhoto ? `<img src="${MobEntState.swapPhotos.oldPhoto}" style="width:100%; height:78px; object-fit:cover; border-radius:0.5rem;">` : ''}
              </div>
              <div style="display:grid; gap:0.35rem;">
                <button type="button" class="btn-touch btn-outline" style="min-height:42px; font-size:0.78rem;"
                        onclick="MobileEnterpriseAddons.snapSwapLive('newPhoto', 'ถ่ายรูปยางใหม่ที่ใส่')">
                  📷 2. กล้องสดยางใหม่ *
                </button>
                <label class="btn-touch btn-outline" style="min-height:36px; font-size:0.74rem; margin:0;">
                  แนบไฟล์ยางใหม่
                  <input type="file" accept="image/*" capture="environment" class="hidden"
                         onchange="MobileEnterpriseAddons.onSwapPhotoPicked('newPhoto', this)">
                </label>
                ${MobEntState.swapPhotos.newPhoto ? `<img src="${MobEntState.swapPhotos.newPhoto}" style="width:100%; height:78px; object-fit:cover; border-radius:0.5rem;">` : ''}
              </div>
            </div>
            <button type="button" class="btn-touch btn-success" onclick="MobileEnterpriseAddons.saveMobileTireSwap()">
              <i class="fa-solid fa-check"></i> ยืนยันบันทึกเปลี่ยน/สลับยาง & ซิงก์ข้อมูล
            </button>
          </div>
        `}
      </div>
    `;
  }

  // ==========================================================================
  // 3. MENU 7: MOBILE QUARTERLY EQUIPMENT AUDIT MODAL (+10 POINTS)
  // ==========================================================================
  function openQuarterlyModal() {
    if (!showModal('modal-mobile-quarterly')) return;
    renderQuarterlyModalBody();
  }

  function closeQuarterlyModal() {
    hideModal('modal-mobile-quarterly');
    refreshPointsBadge();
  }

  function renderQuarterlyModalBody() {
    const body = document.getElementById('mobileQuarterlyModalBody');
    if (!body) return;
    const drv = getActiveDriver();
    const completedCount = QA_ITEMS.filter((it) => (it.optional && MobEntState.qaReverseExempt) || Boolean(MobEntState.qaPhotos[it.key])).length;

    body.innerHTML = `
      <div style="display:grid; gap:0.7rem;">
        <div class="ent-card" style="padding:0.8rem; background:rgba(16,185,129,0.1); border:1px solid rgba(16,185,129,0.35);">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:0.4rem; flex-wrap:wrap;">
            <div style="font-weight:800; font-size:0.94rem; color:#047857;">🛡️ ตรวจอุปกรณ์ติดรถรอบ 3 เดือน (+10 คะแนน)</div>
            <span class="badge-pill ${completedCount === QA_ITEMS.length ? 'badge-pass' : 'badge-warn'}">ครบ ${completedCount}/${QA_ITEMS.length} จุด</span>
          </div>
          <div style="font-size:0.8rem; color:var(--text-secondary); margin-top:0.25rem;">
            ทะเบียน <b>${esc(drv.vehiclePlate)}</b> • ถ่ายรูปสดครบทั้ง 10 หมวด ระบบบีบอัดภาพอัตโนมัติ (&le; 1024px)
          </div>
        </div>

        ${QA_ITEMS.map((it) => {
          const exempt = it.optional && MobEntState.qaReverseExempt;
          const img = MobEntState.qaPhotos[it.key] || '';
          return `
            <div class="ent-card" style="padding:0.75rem; display:grid; gap:0.45rem;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:0.4rem;">
                <strong style="font-size:0.86rem;">${esc(it.label)}</strong>
                <span class="badge-pill ${exempt || img ? 'badge-pass' : 'badge-warn'}" style="font-size:0.7rem; flex-shrink:0;">
                  ${exempt ? 'ยกเว้น' : img ? '✓ ครบ' : '* ต้องถ่าย'}
                </span>
              </div>
              ${it.optional ? `
                <label style="display:flex; align-items:center; gap:0.4rem; font-size:0.8rem; font-weight:700; color:#b45309;">
                  <input type="checkbox" ${MobEntState.qaReverseExempt ? 'checked' : ''}
                         onchange="MobileEnterpriseAddons.toggleQaExempt(this.checked)">
                  <span>รถคันนี้ไม่มีติดตั้งกล้องถอยหลัง (ขอยกเว้น)</span>
                </label>
              ` : ''}
              ${!exempt ? `
                ${img ? `<img src="${img}" style="width:100%; height:110px; object-fit:cover; border-radius:0.65rem;">` : ''}
                <div style="display:grid; grid-template-columns:1.25fr 1fr; gap:0.4rem;">
                  <button type="button" class="btn-touch btn-primary" style="min-height:42px; font-size:0.8rem; padding:0.35rem 0.5rem;"
                          onclick="MobileEnterpriseAddons.snapQaLive('${it.key}', '${esc(it.label)}')">
                    <i class="fa-solid fa-camera"></i> ${img ? 'ถ่ายสดใหม่' : 'กดถ่ายภาพสด'}
                  </button>
                  <label class="btn-touch btn-outline" style="min-height:42px; font-size:0.78rem; margin:0; padding:0.35rem 0.5rem;">
                    <i class="fa-solid fa-image"></i> กล้องเครื่อง/ไฟล์
                    <input type="file" id="fileInput_qa_${it.key}" accept="image/*" capture="environment" class="hidden"
                           onchange="MobileEnterpriseAddons.onQaPhotoPicked('${it.key}', this)">
                  </label>
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}

        <button type="button" class="btn-touch btn-success" onclick="MobileEnterpriseAddons.submitMobileQuarterlyAudit()">
          <i class="fa-solid fa-cloud-arrow-up"></i> ส่งผลตรวจอุปกรณ์ 3 เดือน & รับ +10 แต้ม
        </button>
      </div>
    `;
  }

  window.MobileEnterpriseAddons = {
    refreshPointsBadge,
    openRewardsModal,
    closeRewardsModal,
    redeemReward,
    openTireModal,
    closeTireModal,
    setTireTab(t) { MobEntState.tireTab = t; renderTireModalBody(); },
    snapTireLive(code, label) {
      const draft = snapshotTireInputsBeforeRerender();
      captureWithLiveCamera('tire_' + code, label, (url) => {
        MobEntState.tirePhotos[code] = url;
        renderTireModalBody(draft);
      });
    },
    onTirePhotoPicked(code, input) {
      const draft = snapshotTireInputsBeforeRerender();
      compressSelectedFile(input, (url) => {
        MobEntState.tirePhotos[code] = url;
        renderTireModalBody(draft);
      });
    },
    snapSwapLive(slot, label) {
      captureWithLiveCamera('swap_' + slot, label, (url) => {
        MobEntState.swapPhotos[slot] = url;
        renderTireModalBody();
      });
    },
    onSwapPhotoPicked(slot, input) {
      compressSelectedFile(input, (url) => {
        MobEntState.swapPhotos[slot] = url;
        renderTireModalBody();
      });
    },
    saveMobile6Tires() {
      const drv = getActiveDriver();
      const plate = String(drv.vehiclePlate || '72-8297').split(' ')[0];
      let invAll = {};
      try { invAll = JSON.parse(localStorage.getItem(TIRE_INV_KEY) || '{}'); } catch (_) {}
      const prev = (invAll[plate] && invAll[plate].tires) || {};
      const next = {};
      const tiresPayload = [];

      for (const w of WHEELS) {
        const brandModel = (document.getElementById(`mobTireBrand_${w.code}`)?.value || '').trim();
        const dotCode = (document.getElementById(`mobTireDot_${w.code}`)?.value || '').trim();
        const treadMm = parseFloat(document.getElementById(`mobTireTread_${w.code}`)?.value || '');
        const psi = parseFloat(document.getElementById(`mobTirePsi_${w.code}`)?.value || '');
        const installOdometer = parseFloat(document.getElementById(`mobTireOdo_${w.code}`)?.value || '');
        const photoUrl = MobEntState.tirePhotos[w.code] || (prev[w.code] && prev[w.code].photoUrl) || '';
        if (!brandModel || !dotCode || Number.isNaN(treadMm) || Number.isNaN(psi) || Number.isNaN(installOdometer) || !photoUrl) {
          if (window.Swal) Swal.fire({ icon: 'warning', title: `ข้อมูลล้อ ${w.code} ไม่ครบ`, text: 'กรุณากรอกข้อมูลและถ่ายรูปสดให้ครบทั้ง 6 เส้น' });
          return;
        }
        next[w.code] = { position: w.code, brandModel, dotCode, treadMm, psi, installOdometer, photoUrl };
        tiresPayload.push({ position: w.code, brandModel, dotCode, treadMm, psi, installOdometer, photoBase64: photoUrl });
      }
      invAll[plate] = { updatedAt: new Date().toISOString(), updatedBy: drv.driverName, tires: next };
      localStorage.setItem(TIRE_INV_KEY, JSON.stringify(invAll));

      const pe = getPointsEngine();
      const tirePts = pe.awardPoints({
        eventType: 'TIRE_CHECK',
        driverId: drv.driverId,
        driverName: drv.driverName,
        vehiclePlate: plate,
        refId: `MOB_TIRE6_${plate}`
      });
      if (tirePts && tirePts.created && tirePts.entry) {
        postEnterpriseToCloud({
          action: 'POINTS_AWARD',
          eventType: 'TIRE_CHECK',
          idempotencyKey: tirePts.entry.idempotencyKey,
          driverId: drv.driverId,
          driverName: drv.driverName,
          vehiclePlate: plate,
          pointsDelta: tirePts.entry.pointsDelta,
          refId: tirePts.entry.refId
        });
      }

      postEnterpriseToCloud({
        action: 'TIRE_INVENTORY_SAVE',
        vehiclePlate: drv.vehiclePlate || plate,
        driverId: drv.driverId,
        driverName: drv.driverName,
        tires: tiresPayload
      });
      closeTireModal();
      refreshPointsBadge();
      if (window.Swal) {
        const ptsMsg = tirePts && tirePts.created && tirePts.entry ? ` (+${tirePts.entry.pointsDelta} แต้มสะสม)` : '';
        Swal.fire({ icon: 'success', title: 'บันทึกยางครบ 6 เส้นสำเร็จ!', text: `ซิงก์ข้อมูลเข้าตาราง Tire_Inventory เรียบร้อยแล้ว${ptsMsg}` });
      }
    },
    saveMobileTireSwap() {
      const drv = getActiveDriver();
      const plate = String(drv.vehiclePlate || '72-8297').split(' ')[0];
      const position = document.getElementById('mobSwapPos')?.value || 'FL';
      const reason = document.getElementById('mobSwapReason')?.value || '';
      const odometer = parseFloat(document.getElementById('mobSwapOdo')?.value || '');
      const newBrandDot = (document.getElementById('mobSwapBrand')?.value || '').trim();
      const newTreadMm = parseFloat(document.getElementById('mobSwapTread')?.value || '');
      const newPsi = parseFloat(document.getElementById('mobSwapPsi')?.value || '');
      if (!reason || Number.isNaN(odometer) || !newBrandDot || Number.isNaN(newTreadMm) || Number.isNaN(newPsi) || !MobEntState.swapPhotos.oldPhoto || !MobEntState.swapPhotos.newPhoto) {
        if (window.Swal) Swal.fire({ icon: 'warning', title: 'ข้อมูลไม่ครบ', text: 'ต้องระบุเลขไมล์ เหตุผล และถ่ายรูปยางเก่า vs ยางใหม่ครบทั้ง 2 รูป' });
        return;
      }
      let swaps = [];
      try { swaps = JSON.parse(localStorage.getItem(TIRE_SWAP_KEY) || '[]'); } catch (_) {}
      const swapId = 'SWP-' + Date.now().toString().slice(-6);
      const record = {
        swapId,
        timestamp: new Date().toISOString(),
        vehiclePlate: plate,
        actionType: 'เปลี่ยน/สลับยาง (Mobile)',
        position,
        reason,
        odometer,
        oldBrandDot: 'จากแอป พขร.',
        newBrandDot,
        newTreadMm,
        newPsi,
        oldPhotoUrl: MobEntState.swapPhotos.oldPhoto,
        newPhotoUrl: MobEntState.swapPhotos.newPhoto,
        recordedBy: `${drv.driverName} (${drv.driverId})`
      };
      swaps.unshift(record);
      localStorage.setItem(TIRE_SWAP_KEY, JSON.stringify(swaps));
      postEnterpriseToCloud({
        action: 'TIRE_SWAP_SAVE',
        swapId,
        vehiclePlate: drv.vehiclePlate || plate,
        actionType: 'REPLACE_MOBILE',
        position,
        reason,
        odometer,
        oldBrandDot: 'จากแอป พขร.',
        newBrandDot,
        newTreadMm,
        newPsi,
        oldPhotoBase64: MobEntState.swapPhotos.oldPhoto,
        newPhotoBase64: MobEntState.swapPhotos.newPhoto,
        recordedBy: record.recordedBy
      });
      MobEntState.swapPhotos = { oldPhoto: '', newPhoto: '' };
      closeTireModal();
      if (window.Swal) Swal.fire({ icon: 'success', title: 'บันทึกประวัติเปลี่ยน/สลับยางสำเร็จ!' });
    },
    openQuarterlyModal,
    closeQuarterlyModal,
    toggleQaExempt(v) { MobEntState.qaReverseExempt = Boolean(v); renderQuarterlyModalBody(); },
    snapQaLive(key, label) {
      captureWithLiveCamera('qa_' + key, label, (url) => {
        MobEntState.qaPhotos[key] = url;
        renderQuarterlyModalBody();
      });
    },
    onQaPhotoPicked(key, input) {
      compressSelectedFile(input, (url) => {
        MobEntState.qaPhotos[key] = url;
        renderQuarterlyModalBody();
      });
    },
    submitMobileQuarterlyAudit() {
      const drv = getActiveDriver();
      const plate = String(drv.vehiclePlate || '72-8297').split(' ')[0];
      for (const it of QA_ITEMS) {
        if (it.optional && MobEntState.qaReverseExempt) continue;
        if (!MobEntState.qaPhotos[it.key]) {
          if (window.Swal) Swal.fire({ icon: 'warning', title: 'รูปถ่ายไม่ครบ', text: `กรุณาถ่ายรูป "${it.label}"` });
          return;
        }
      }
      let audits = {};
      try { audits = JSON.parse(localStorage.getItem(QUARTERLY_AUDIT_KEY) || '{}'); } catch (_) {}
      if (!audits[plate]) audits[plate] = [];
      const auditId = 'QA-' + Date.now().toString().slice(-6);
      const quarterKey = window.TTMK_AUDIT_CYCLE
        ? window.TTMK_AUDIT_CYCLE.getQuarterTag()
        : `${new Date().getFullYear()}-Q${Math.floor(new Date().getMonth() / 3) + 1}`;
      const photosCopy = Object.assign({}, MobEntState.qaPhotos);

      audits[plate].unshift({
        auditId,
        timestamp: new Date().toISOString(),
        quarterKey,
        vehiclePlate: plate,
        driverId: drv.driverId,
        driverName: drv.driverName,
        reverseCamExempt: MobEntState.qaReverseExempt,
        photos: photosCopy
      });
      localStorage.setItem(QUARTERLY_AUDIT_KEY, JSON.stringify(audits));

      const pe = getPointsEngine();
      const pts = pe.awardPoints({
        eventType: 'QUARTERLY_AUDIT',
        driverId: drv.driverId,
        driverName: drv.driverName,
        vehiclePlate: plate,
        refId: auditId
      });

      postEnterpriseToCloud({
        action: 'QUARTERLY_AUDIT_SUBMIT',
        auditId,
        quarterKey,
        vehiclePlate: drv.vehiclePlate || plate,
        driverId: drv.driverId,
        driverName: drv.driverName,
        reverseCamExempt: MobEntState.qaReverseExempt,
        photos: photosCopy
      });

      MobEntState.qaPhotos = {};
      closeQuarterlyModal();
      if (window.Swal) {
        const gained = pts.entry ? pts.entry.pointsDelta : 10;
        Swal.fire({
          icon: 'success',
          title: 'ส่งผลตรวจอุปกรณ์ 3 เดือนสำเร็จ!',
          text: pts.created ? `รับคะแนนสะสม +${gained} แต้ม (รวม ${pts.balance} แต้ม)` : `บันทึกผลเรียบร้อย (รอบนี้รับคะแนนไปแล้ว)`
        });
      }
    }
  };

  document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
      refreshPointsBadge();
      syncMobileRewardsConfigFromGas().then(() => refreshPointsBadge());
    }, 600);
    setInterval(refreshPointsBadge, 5000);
  });
})();
