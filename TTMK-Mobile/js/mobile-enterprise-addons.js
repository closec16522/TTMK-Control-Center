/**
 * ============================================================================
 * TTMK Mobile - Driver Edition | Driver Rewards Catalog, 6-Wheel Tire Check
 * & Quarterly 90-Day Equipment Audit Add-On Module
 * ============================================================================
 */
(function () {
  'use strict';

  const TIRE_INV_KEY = 'TTMK_TIRE_INVENTORY_V1';
  const TIRE_SWAP_KEY = 'TTMK_TIRE_SWAP_LOGS_V1';
  const QUARTERLY_AUDIT_KEY = 'TTMK_QUARTERLY_AUDIT_V1';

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

  function getActiveDriver() {
    if (window.MobileState && window.MobileState.driver) {
      return window.MobileState.driver;
    }
    return {
      driverId: localStorage.getItem('TTMK_DRIVER_ID') || 'DRV-001',
      driverName: 'พนักงานขับรถ TTMK',
      vehiclePlate: '72-8297',
      phone: ''
    };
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

  function refreshPointsBadge() {
    if (!window.TTMK_POINTS_ENGINE) return;
    const drv = getActiveDriver();
    if (!drv || !drv.driverId) return;
    localStorage.setItem('TTMK_DRIVER_ID', drv.driverId);

    const sum = window.TTMK_POINTS_ENGINE.getDriverPointsSummary(drv.driverId);
    const homeBadge = document.getElementById('homeDriverPointsBadge');
    if (homeBadge) {
      homeBadge.textContent = `🏆 ${sum.confirmedBalance} แต้มสะสม`;
    }

    // Update 90-day quarterly status badge on mobile home tile
    const qaBadge = document.getElementById('homeQuarterlyStatusBadge');
    if (qaBadge && window.TTMK_AUDIT_CYCLE) {
      try {
        const audits = JSON.parse(localStorage.getItem(QUARTERLY_AUDIT_KEY) || '{}');
        const plateKey = String(drv.vehiclePlate || '').split(' ')[0];
        const list = audits[drv.vehiclePlate] || audits[plateKey] || [];
        const evalRes = window.TTMK_AUDIT_CYCLE.evaluateAuditStatus(list[0] ? list[0].timestamp : null);
        qaBadge.textContent = `${evalRes.badgeText} • +10 แต้ม`;
        qaBadge.className = `badge-pill ${evalRes.status === 'PASS' ? 'badge-pass' : 'badge-warn'}`;
      } catch (_) {}
    }
  }

  // ==========================================================================
  // 1. DRIVER REWARDS & POINTS LEDGER MODAL (Mobile)
  // ==========================================================================
  function openRewardsModal() {
    const modal = document.getElementById('modal-driver-rewards');
    if (!modal || !window.TTMK_POINTS_ENGINE) return;
    modal.classList.add('open');
    renderRewardsModalBody();
  }

  function closeRewardsModal() {
    document.getElementById('modal-driver-rewards')?.classList.remove('open');
    refreshPointsBadge();
  }

  function renderRewardsModalBody() {
    const body = document.getElementById('driverRewardsModalBody');
    if (!body || !window.TTMK_POINTS_ENGINE) return;
    const drv = getActiveDriver();
    const pe = window.TTMK_POINTS_ENGINE;
    const sum = pe.getDriverPointsSummary(drv.driverId);

    body.innerHTML = `
      <div style="display:grid; gap:0.75rem;">
        <div class="ent-card" style="background:linear-gradient(135deg,#1e3a8a,#2563eb); color:#fff; padding:1rem;">
          <div style="font-size:0.82rem; opacity:0.9;">คะแนนสะสมของฉัน (${esc(drv.driverName)} • ${esc(drv.driverId)})</div>
          <div style="font-size:2rem; font-weight:900; line-height:1.15; margin-top:0.2rem;">🏆 ${sum.confirmedBalance} คะแนน</div>
          <div style="font-size:0.78rem; margin-top:0.35rem; opacity:0.92;">
            ใช้แลกได้ตอนนี้: <b>${sum.availableToRequest} แต้ม</b> ${sum.pendingReserved > 0 ? `(รออนุมัติ ${sum.pendingReserved} แต้ม — หักเมื่อ Admin อนุมัติเท่านั้น)` : ''}
          </div>
          <div style="display:flex; gap:0.35rem; flex-wrap:wrap; margin-top:0.55rem; font-size:0.72rem;">
            <span style="background:rgba(255,255,255,0.18); padding:0.2rem 0.5rem; border-radius:99px;">🍺 แอลกอฮอล์ +1/วัน</span>
            <span style="background:rgba(255,255,255,0.18); padding:0.2rem 0.5rem; border-radius:99px;">🚛 ตรวจรถ +1/วัน</span>
            <span style="background:rgba(255,255,255,0.18); padding:0.2rem 0.5rem; border-radius:99px;">🛡️ อุปกรณ์ 3 เดือน +10</span>
          </div>
        </div>

        <div class="ent-card" style="padding:0.85rem;">
          <div style="font-weight:800; font-size:0.96rem; margin-bottom:0.55rem;">🎁 ของรางวัลที่แลกได้</div>
          <div style="display:grid; gap:0.55rem;">
            ${pe.REWARD_CATALOG.map((rw) => {
              const ok = sum.availableToRequest >= rw.pointsCost;
              return `
                <div style="display:flex; align-items:center; justify-content:space-between; gap:0.6rem; padding:0.65rem; border:1px solid var(--border-subtle); border-radius:0.85rem;">
                  <div>
                    <div style="font-weight:800; font-size:0.9rem;">${rw.icon} ${esc(rw.name)}</div>
                    <div style="font-size:0.78rem; color:var(--text-secondary); font-weight:700;">ใช้ ${rw.pointsCost} คะแนน • ${esc(rw.category)}</div>
                  </div>
                  <button type="button" class="btn-touch ${ok ? 'btn-primary' : 'btn-outline'}"
                          ${ok ? '' : 'disabled style="opacity:0.45; width:auto; min-height:40px; padding:0.35rem 0.75rem; font-size:0.8rem;"'}
                          style="width:auto; min-height:40px; padding:0.35rem 0.75rem; font-size:0.8rem;"
                          onclick="MobileEnterpriseAddons.redeemReward('${esc(rw.id)}')">
                    ${ok ? 'แลกรางวัล' : `ขาด ${rw.pointsCost - sum.availableToRequest}`}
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
            ? '<div style="font-size:0.82rem; color:var(--text-muted);">ยังไม่มีรายการคะแนน</div>'
            : `<div style="display:grid; gap:0.35rem; font-size:0.8rem;">
                ${sum.ledgerEntries.slice(0, 12).map((e) => `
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
    try {
      const req = window.TTMK_POINTS_ENGINE.requestRedemption({
        driverId: drv.driverId,
        driverName: drv.driverName,
        phone: drv.phone || '',
        rewardId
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
  // 2. MOBILE 6-WHEEL TIRE LIFECYCLE MODAL
  // ==========================================================================
  function openTireModal() {
    const m = document.getElementById('modal-mobile-tires');
    if (!m) return;
    m.classList.add('open');
    renderTireModalBody();
  }

  function closeTireModal() {
    document.getElementById('modal-mobile-tires')?.classList.remove('open');
  }

  function renderTireModalBody() {
    const body = document.getElementById('mobileTireModalBody');
    if (!body) return;
    const drv = getActiveDriver();
    const plate = String(drv.vehiclePlate || '72-8297').split(' ')[0];
    let invAll = {};
    try { invAll = JSON.parse(localStorage.getItem(TIRE_INV_KEY) || '{}'); } catch (_) {}
    const curTires = (invAll[plate] && invAll[plate].tires) || {};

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
              const t = curTires[w.code] || {};
              const img = MobEntState.tirePhotos[w.code] || t.photoUrl || '';
              return `
                <div style="padding:0.65rem; border:1px solid var(--border-subtle); border-radius:0.8rem; display:grid; gap:0.45rem;">
                  <div style="display:flex; justify-content:space-between; align-items:center;">
                    <strong style="font-size:0.88rem;">🛞 ${esc(w.name)}</strong>
                    <span class="badge-pill ${img ? 'badge-pass' : 'badge-warn'}" style="font-size:0.7rem;">${img ? 'มีรูปแล้ว' : '* ต้องถ่ายรูป'}</span>
                  </div>
                  <input type="text" id="mobTireBrand_${w.code}" class="ent-input" placeholder="ยี่ห้อ/รุ่น *" value="${esc(t.brandModel || '')}">
                  <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.4rem;">
                    <input type="text" id="mobTireDot_${w.code}" class="ent-input" placeholder="DOT/ล็อต *" value="${esc(t.dotCode || '')}">
                    <input type="number" step="0.1" id="mobTireTread_${w.code}" class="ent-input" placeholder="ดอกยาง mm *" value="${t.treadMm ?? ''}">
                    <input type="number" id="mobTirePsi_${w.code}" class="ent-input" placeholder="ลมยาง PSI *" value="${t.psi ?? w.psi}">
                    <input type="number" id="mobTireOdo_${w.code}" class="ent-input" placeholder="เลขไมล์ติดตั้ง *" value="${t.installOdometer ?? ''}">
                  </div>
                  <label class="btn-touch btn-outline" style="min-height:42px; font-size:0.84rem; margin:0;">
                    <i class="fa-solid fa-camera"></i> ถ่ายรูปสด ${w.code}
                    <input type="file" accept="image/*" capture="environment" class="hidden"
                           onchange="MobileEnterpriseAddons.onTirePhotoPicked('${w.code}', this)">
                  </label>
                  ${img ? `<img src="${img}" style="width:100%; height:90px; object-fit:cover; border-radius:0.6rem;">` : ''}
                </div>
              `;
            }).join('')}
            <button type="button" class="btn-touch btn-primary" onclick="MobileEnterpriseAddons.saveMobile6Tires()">
              <i class="fa-solid fa-floppy-disk"></i> บันทึกข้อมูลยางครบทั้ง 6 เส้น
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
            <input type="number" id="mobSwapOdo" class="ent-input" placeholder="เลขไมล์ปัจจุบัน (กม.) *">
            <input type="text" id="mobSwapBrand" class="ent-input" placeholder="ยี่ห้อ/รุ่น & DOT ยางใหม่ *">
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.4rem;">
              <input type="number" step="0.1" id="mobSwapTread" class="ent-input" placeholder="ดอกยางใหม่ (mm) *">
              <input type="number" id="mobSwapPsi" class="ent-input" placeholder="ลมยางใหม่ (PSI) *">
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.45rem;">
              <label class="btn-touch btn-outline" style="min-height:44px; font-size:0.8rem; margin:0;">
                📷 1. รูปยางเก่า *
                <input type="file" accept="image/*" capture="environment" class="hidden"
                       onchange="MobileEnterpriseAddons.onSwapPhotoPicked('oldPhoto', this)">
              </label>
              <label class="btn-touch btn-outline" style="min-height:44px; font-size:0.8rem; margin:0;">
                📷 2. รูปยางใหม่ *
                <input type="file" accept="image/*" capture="environment" class="hidden"
                       onchange="MobileEnterpriseAddons.onSwapPhotoPicked('newPhoto', this)">
              </label>
            </div>
            <button type="button" class="btn-touch btn-primary" onclick="MobileEnterpriseAddons.saveMobileTireSwap()">
              <i class="fa-solid fa-check"></i> ยืนยันบันทึกเปลี่ยน/สลับยาง
            </button>
          </div>
        `}
      </div>
    `;
  }

  // ==========================================================================
  // 3. MOBILE QUARTERLY EQUIPMENT AUDIT MODAL (+10 POINTS)
  // ==========================================================================
  function openQuarterlyModal() {
    const m = document.getElementById('modal-mobile-quarterly');
    if (!m) return;
    m.classList.add('open');
    renderQuarterlyModalBody();
  }

  function closeQuarterlyModal() {
    document.getElementById('modal-mobile-quarterly')?.classList.remove('open');
    refreshPointsBadge();
  }

  function renderQuarterlyModalBody() {
    const body = document.getElementById('mobileQuarterlyModalBody');
    if (!body) return;
    const drv = getActiveDriver();

    body.innerHTML = `
      <div style="display:grid; gap:0.7rem;">
        <div class="ent-card" style="padding:0.8rem; background:rgba(16,185,129,0.1); border:1px solid rgba(16,185,129,0.35);">
          <div style="font-weight:800; font-size:0.94rem; color:#047857;">🛡️ ตรวจอุปกรณ์ติดรถรอบ 3 เดือน (+10 คะแนน)</div>
          <div style="font-size:0.8rem; color:var(--text-secondary); margin-top:0.2rem;">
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
                <label class="btn-touch btn-outline" style="min-height:42px; font-size:0.84rem; margin:0;">
                  <i class="fa-solid fa-camera"></i> ${img ? 'ถ่ายภาพใหม่' : 'กดถ่ายภาพสด'}
                  <input type="file" accept="image/*" capture="environment" class="hidden"
                         onchange="MobileEnterpriseAddons.onQaPhotoPicked('${it.key}', this)">
                </label>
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
    onTirePhotoPicked(code, input) {
      compressSelectedFile(input, (url) => { MobEntState.tirePhotos[code] = url; renderTireModalBody(); });
    },
    onSwapPhotoPicked(slot, input) {
      compressSelectedFile(input, (url) => { MobEntState.swapPhotos[slot] = url; renderTireModalBody(); });
    },
    saveMobile6Tires() {
      const drv = getActiveDriver();
      const plate = String(drv.vehiclePlate || '72-8297').split(' ')[0];
      let invAll = {};
      try { invAll = JSON.parse(localStorage.getItem(TIRE_INV_KEY) || '{}'); } catch (_) {}
      const prev = (invAll[plate] && invAll[plate].tires) || {};
      const next = {};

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
      }
      invAll[plate] = { updatedAt: new Date().toISOString(), updatedBy: drv.driverName, tires: next };
      localStorage.setItem(TIRE_INV_KEY, JSON.stringify(invAll));
      closeTireModal();
      if (window.Swal) Swal.fire({ icon: 'success', title: 'บันทึกยางครบ 6 เส้นสำเร็จ!' });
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
      swaps.unshift({
        swapId: 'SWP-' + Date.now().toString().slice(-6),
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
      });
      localStorage.setItem(TIRE_SWAP_KEY, JSON.stringify(swaps));
      MobEntState.swapPhotos = { oldPhoto: '', newPhoto: '' };
      closeTireModal();
      if (window.Swal) Swal.fire({ icon: 'success', title: 'บันทึกประวัติเปลี่ยน/สลับยางสำเร็จ!' });
    },
    openQuarterlyModal,
    closeQuarterlyModal,
    toggleQaExempt(v) { MobEntState.qaReverseExempt = Boolean(v); renderQuarterlyModalBody(); },
    onQaPhotoPicked(key, input) {
      compressSelectedFile(input, (url) => { MobEntState.qaPhotos[key] = url; renderQuarterlyModalBody(); });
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
      audits[plate].unshift({
        auditId,
        timestamp: new Date().toISOString(),
        quarterKey: window.TTMK_AUDIT_CYCLE ? window.TTMK_AUDIT_CYCLE.getQuarterTag() : '2026-Q4',
        vehiclePlate: plate,
        driverId: drv.driverId,
        driverName: drv.driverName,
        reverseCamExempt: MobEntState.qaReverseExempt,
        photos: Object.assign({}, MobEntState.qaPhotos)
      });
      localStorage.setItem(QUARTERLY_AUDIT_KEY, JSON.stringify(audits));

      const pts = window.TTMK_POINTS_ENGINE.awardPoints({
        eventType: 'QUARTERLY_AUDIT',
        driverId: drv.driverId,
        driverName: drv.driverName,
        vehiclePlate: plate,
        refId: auditId
      });
      MobEntState.qaPhotos = {};
      closeQuarterlyModal();
      if (window.Swal) {
        Swal.fire({
          icon: 'success',
          title: 'ส่งผลตรวจอุปกรณ์ 3 เดือนสำเร็จ!',
          text: pts.created ? `รับคะแนนสะสม +10 แต้ม (รวม ${pts.balance} แต้ม)` : `บันทึกผลเรียบร้อย (ไตรมาสนี้รับ +10 แต้มแล้ว)`
        });
      }
    }
  };

  document.addEventListener('DOMContentLoaded', () => {
    setTimeout(refreshPointsBadge, 600);
    setInterval(refreshPointsBadge, 5000);
  });
})();
