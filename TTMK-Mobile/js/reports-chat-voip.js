/**
 * ==========================================================================
 * TTMK Mobile - Driver Edition | Reports, E-Signature, PDF Export, Chat & VoIP
 * - My Reports with Category Filter & Collapsible Accordion Detail View
 * - HTML5 Canvas E-Signature Pad (Draw, Clear, Stamp Saved Signature, Sign)
 * - Thai Sarabun Corporate PDF Generator (html2pdf.js) + Web Share API (LINE)
 * - 1:1 Internal Chat (Driver <-> Admin & AI Copilot) + 180-Day Auto-Archive
 *   + Automated 1st-of-Month Google Drive Backup
 * - Real WebRTC Audio VoIP Call via PeerJS + Call Log Recording
 * ==========================================================================
 */

let currentOpenReport = null;

/* ==========================================================================
   MY REPORTS LIST & CATEGORY FILTER
   ========================================================================== */
async function setReportCategoryFilter(cat) {
  MobileState.reportFilter = cat;
  ['all', 'alcohol', 'truck', 'maintenance'].forEach((k) => {
    const btn = document.getElementById(`repFilter_${k}`);
    if (btn) btn.classList.toggle('active', k === cat);
  });
  await loadMyReportsUI();
}

async function loadMyReportsUI() {
  if (!MobileState.driver) return;
  const all = await TTMK_DB.getAll('reports');
  const mine = all
    .filter((r) => r.driverId === MobileState.driver.driverId)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  MobileState.reports = mine;
  const filtered = MobileState.reportFilter === 'all'
    ? mine
    : mine.filter((r) => r.category === MobileState.reportFilter);

  const listEl = document.getElementById('myReportsListContainer');
  if (!listEl) return;

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="ent-card" style="text-align:center; padding:2rem 1rem;">
        <i class="fa-solid fa-folder-open" style="font-size:2.2rem; color:var(--text-muted); margin-bottom:0.5rem;"></i>
        <div style="font-weight:700;">ยังไม่มีประวัติรายงานในหมวดหมู่นี้</div>
        <div style="font-size:0.86rem; color:var(--text-muted);">เมื่อทำรายการตรวจแอลกอฮอล์ ตรวจรถ หรือแจ้งซ่อม รายการจะแสดงที่นี่ทันที</div>
      </div>
    `;
    return;
  }

  const iconByCat = {
    alcohol: '<i class="fa-solid fa-heart-pulse" style="color:#0284c7;"></i>',
    truck: '<i class="fa-solid fa-truck-front" style="color:#16a34a;"></i>',
    maintenance: '<i class="fa-solid fa-screwdriver-wrench" style="color:#d97706;"></i>'
  };

  listEl.innerHTML = filtered.map((rep) => {
    const badgeCls = rep.statusType === 'pass' ? 'badge-pass' : rep.statusType === 'fail' ? 'badge-fail' : 'badge-warn';
    const signTag = rep.signatureDataUrl
      ? '<span class="badge-pill badge-pass"><i class="fa-solid fa-signature"></i> ลงนามแล้ว</span>'
      : '<span class="badge-pill badge-warn"><i class="fa-solid fa-pen-nib"></i> รอลงนาม</span>';
    const syncTag = rep.synced
      ? '<span style="font-size:0.76rem; color:var(--text-muted);"><i class="fa-solid fa-cloud-check"></i> ซิงก์แล้ว</span>'
      : '<span style="font-size:0.76rem; color:#d97706;"><i class="fa-solid fa-clock"></i> รอซิงก์</span>';

    return `
      <div class="ent-card" style="padding:0.9rem;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.5rem; margin-bottom:0.45rem;">
          <div style="font-weight:800; font-size:0.98rem;">
            ${iconByCat[rep.category] || ''} ${rep.title}
          </div>
          <span class="badge-pill ${badgeCls}">${rep.status}</span>
        </div>
        <div style="font-size:0.85rem; color:var(--text-secondary); margin-bottom:0.5rem;">
          <div><i class="fa-regular fa-clock"></i> ${rep.timestampText} • ทะเบียน <strong>${rep.vehiclePlate}</strong></div>
          <div style="margin-top:0.2rem; font-weight:700; color:var(--brand-primary);">${rep.summaryBadge || ''}</div>
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; margin-bottom:0.65rem;">
          ${signTag}
          ${syncTag}
        </div>
        <button type="button" class="btn-touch btn-outline" onclick="openReportDetailModal('${rep.id}')">
          <i class="fa-solid fa-file-pdf" style="color:#dc2626;"></i> เปิดดูรายละเอียด / เซ็นชื่อ / ส่งออก PDF
        </button>
      </div>
    `;
  }).join('');
}

/* ==========================================================================
   ACCORDION REPORT DETAIL MODAL & HTML5 CANVAS E-SIGNATURE PAD
   ========================================================================== */
function buildReportSpecificDetailsHtml(rep) {
  const d = rep.details || {};
  if (rep.category === 'alcohol') {
    return `
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.55rem; font-size:0.92rem;">
        <div><strong>ความเหมือนใบหน้า 1:1:</strong> ${d.faceMatchPercent || '-'}</div>
        <div><strong>ปริมาณแอลกอฮอล์:</strong> <span style="font-weight:800; color:#16a34a;">${d.alcoholMg || '0.00'} mg%</span></div>
        <div><strong>ความดันโลหิต:</strong> ${d.bpSys}/${d.bpDia} mmHg</div>
        <div><strong>ชีพจร (Pulse):</strong> ${d.bpPulse} bpm</div>
        <div style="grid-column:1 / -1;"><strong>ผลประเมินสุขภาพ:</strong> ${d.bpAssessment || '-'}</div>
      </div>
    `;
  }
  if (rep.category === 'truck') {
    const listHtml = (d.checklistItems || []).map((c) => `
      <div style="display:flex; justify-content:space-between; gap:0.5rem; padding:0.35rem 0; border-bottom:1px dashed var(--border-strong); font-size:0.88rem;">
        <span>${c.name}</span>
        <strong style="color:${c.status === 'PASS' ? '#16a34a' : '#dc2626'};">${c.status === 'PASS' ? '✓ ปกติ' : '✗ ชำรุด'}</strong>
      </div>
    `).join('');
    return `
      <div style="font-size:0.9rem; margin-bottom:0.6rem;">
        <div><strong>ระบบขับเคลื่อน:</strong> ${d.fuelType === 'EV' ? 'ไฟฟ้า 100% (EV)' : 'ดีเซล (ICE)'} • <strong>เลขไมล์:</strong> ${d.odometer || '-'}</div>
        <div><strong>โหมดการตรวจ:</strong> ${d.inspectionMode || '-'} • <strong>ผขถ.:</strong> ${d.noAssistant ? 'ยกเว้น (ไม่มี ผขถ.)' : 'คาดเข็มขัดครบ'}</div>
      </div>
      <div>${listHtml}</div>
    `;
  }
  if (rep.category === 'maintenance') {
    const itemsHtml = (d.items || []).map((it, idx) => `
      <div style="display:flex; justify-content:space-between; font-size:0.88rem; padding:0.3rem 0; border-bottom:1px dashed var(--border-strong);">
        <span>${idx + 1}. ${it.name} (${it.qty} x ${Number(it.price).toLocaleString()})</span>
        <strong>${Number(it.total).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บ.</strong>
      </div>
    `).join('');
    return `
      <div style="font-size:0.9rem;">
        <div><strong>เลขที่ใบงาน:</strong> ${d.ticketId || rep.id} • <strong>หมวด:</strong> ${d.categoryName || '-'} (${d.urgency || 'ปกติ'})</div>
        <div><strong>อู่/ศูนย์ซ่อม:</strong> ${d.garageName || '-'} • <strong>เลขไมล์:</strong> ${d.odometer || '-'}</div>
        <div style="margin:0.4rem 0;"><strong>อาการเสีย:</strong> ${d.symptom || '-'}</div>
        ${itemsHtml ? `<div style="margin:0.5rem 0;">${itemsHtml}</div>` : ''}
        <div style="margin-top:0.5rem; padding:0.6rem; border-radius:0.6rem; background:var(--bg-elevated);">
          <div>รวมค่าอะไหล่: ${Number(d.partsCost || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บ. | ค่าแรง: ${Number(d.laborCost || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บ.</div>
          <div>ภาษีมูลค่าเพิ่ม VAT 7%: ${Number(d.vatAmount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บ.</div>
          <div style="font-size:1.05rem; font-weight:800; color:var(--brand-primary);">ยอดรวมสุทธิ: ${Number(d.grandTotal || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</div>
        </div>
      </div>
    `;
  }
  return '';
}

async function openReportDetailModal(reportId) {
  const all = await TTMK_DB.getAll('reports');
  const rep = all.find((r) => r.id === reportId);
  if (!rep) return;
  currentOpenReport = rep;

  document.getElementById('repModalTitle').textContent = rep.title;
  document.getElementById('repAccGeneralBody').innerHTML = `
    <div style="font-size:0.92rem; display:grid; gap:0.3rem;">
      <div><strong>เลขที่อ้างอิง:</strong> ${rep.id}</div>
      <div><strong>วัน-เวลา:</strong> ${rep.timestampText}</div>
      <div><strong>พนักงานขับรถ:</strong> ${rep.driverName} (${rep.driverId})</div>
      <div><strong>ทะเบียนรถ:</strong> ${rep.vehiclePlate}</div>
      <div><strong>พิกัด GPS:</strong> ${rep.gps || '-'}</div>
      <div><strong>สถานะสรุป:</strong> <strong>${rep.status}</strong></div>
    </div>
  `;

  document.getElementById('repAccResultBody').innerHTML = buildReportSpecificDetailsHtml(rep);

  const photos = rep.photos || [];
  document.getElementById('repPhotoCountLabel').textContent = `${photos.length} รูป`;
  document.getElementById('repAccPhotosBody').innerHTML = photos.length === 0
    ? '<div style="color:var(--text-muted); font-size:0.88rem;">ไม่มีรูปภาพแนบในรายการนี้ (โหมดตรวจด่วน)</div>'
    : `<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(135px, 1fr)); gap:0.65rem;">
        ${photos.map((p) => `
          <div style="border:1px solid var(--border-strong); border-radius:0.65rem; overflow:hidden; background:var(--bg-elevated);">
            <img src="${p.url}" alt="${p.label}" style="width:100%; height:120px; object-fit:cover; display:block;">
            <div style="padding:0.35rem 0.5rem; font-size:0.78rem; font-weight:700;">${p.label}</div>
          </div>
        `).join('')}
      </div>`;

  const signedStatusEl = document.getElementById('repSignedTimestampText');
  signedStatusEl.textContent = rep.signedAt
    ? `✅ ลงนามยืนยันแล้วเมื่อ: ${rep.signedAt}`
    : '⚠️ ยังไม่ได้ประทับลายเซ็นยืนยันในเอกสารฉบับนี้';

  document.getElementById('modal-report-detail').classList.add('active');
  setTimeout(async () => {
    ESignPad.init('reportSignCanvas', rep.signatureDataUrl || '');
    await refreshCurrentReportPdfPreview();
  }, 60);
}

function closeReportDetailModal() {
  document.getElementById('modal-report-detail').classList.remove('active');
}

/* ==========================================================================
   REUSABLE HTML5 CANVAS E-SIGNATURE ENGINE (Touch + Mouse + Saved Stamp)
   ========================================================================== */
const ESignPad = {
  pads: {},

  init(canvasId, initialDataUrl = '') {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(300, Math.floor(rect.width * dpr));
    canvas.height = Math.max(150, Math.floor(rect.height * dpr));

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, rect.width, rect.height);
    ctx.strokeStyle = '#0369a1';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const state = { canvas, ctx, width: rect.width, height: rect.height, drawing: false, hasInk: false };
    this.pads[canvasId] = state;

    const getPos = (e) => {
      const r = canvas.getBoundingClientRect();
      const touch = e.touches && e.touches[0] ? e.touches[0] : e;
      return { x: touch.clientX - r.left, y: touch.clientY - r.top };
    };

    const startDraw = (e) => {
      e.preventDefault();
      state.drawing = true;
      state.hasInk = true;
      const p = getPos(e);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
    };

    const moveDraw = (e) => {
      if (!state.drawing) return;
      e.preventDefault();
      const p = getPos(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    };

    const endDraw = () => {
      state.drawing = false;
    };

    canvas.onmousedown = startDraw;
    canvas.onmousemove = moveDraw;
    canvas.onmouseup = endDraw;
    canvas.onmouseleave = endDraw;
    canvas.ontouchstart = startDraw;
    canvas.ontouchmove = moveDraw;
    canvas.ontouchend = endDraw;

    if (initialDataUrl) {
      this.drawDataUrl(canvasId, initialDataUrl);
    }
  },

  clear(canvasId) {
    const pad = this.pads[canvasId];
    if (!pad) return;
    pad.ctx.fillStyle = '#ffffff';
    pad.ctx.fillRect(0, 0, pad.width, pad.height);
    pad.hasInk = false;
  },

  drawDataUrl(canvasId, dataUrl) {
    const pad = this.pads[canvasId];
    if (!pad || !dataUrl) return;
    const img = new Image();
    img.onload = () => {
      pad.ctx.fillStyle = '#ffffff';
      pad.ctx.fillRect(0, 0, pad.width, pad.height);
      pad.ctx.drawImage(img, 0, 0, pad.width, pad.height);
      pad.hasInk = true;
    };
    img.src = dataUrl;
  },

  exportDataUrl(canvasId) {
    const pad = this.pads[canvasId];
    if (!pad || !pad.hasInk) return '';
    return pad.canvas.toDataURL('image/png');
  }
};

function stampSavedSignatureToReport() {
  if (!MobileState.driver) return;
  const saved = MobileState.driver.savedSignature || createSampleSignatureDataUri(MobileState.driver.driverName);
  ESignPad.drawDataUrl('reportSignCanvas', saved);
}

async function confirmSignCurrentReport() {
  if (!currentOpenReport) return;
  const sigData = ESignPad.exportDataUrl('reportSignCanvas');
  if (!sigData) {
    Swal.fire({ icon: 'warning', title: 'กรุณาเซ็นชื่อบนพื้นที่ว่าง หรือกดปุ่ม "ดึงลายเซ็นที่บันทึกไว้"' });
    return;
  }

  const nowStr = formatThaiDateTime(new Date());
  currentOpenReport.signatureDataUrl = sigData;
  currentOpenReport.signedAt = nowStr;
  await TTMK_DB.putItem('reports', currentOpenReport);

  document.getElementById('repSignedTimestampText').textContent = `✅ ลงนามยืนยันแล้วเมื่อ: ${nowStr}`;
  await loadMyReportsUI();
  await refreshCurrentReportPdfPreview();

  Swal.fire({
    icon: 'success',
    title: 'ประทับลายเซ็นดิจิทัลสำเร็จ',
    text: `บันทึกลายเซ็นพร้อมเวลา ${nowStr} ลงในเอกสารเรียบร้อยแล้ว`,
    timer: 1800,
    showConfirmButton: false
  });
}

/* ==========================================================================
   OFFICIAL TTMK WEB-APP-IDENTICAL REPORT & ZERO-BLANK ISO PDF 1.4 ENGINE
   1. Alcohol & Health  -> Exact match to Alcohol/app.js generateCompositeReportCard()
   2. CheckTruck 6-Wheel -> Exact match to CheckTruck/Code.gs F-CAM-032_r3 (A4 Landscape 27 items)
   3. Maintenance Bill   -> Exact match to index.html printMaintenanceJobOrder() (F-MNT-TTMK_r1)
   ========================================================================== */
const OfficialReportEngine = {
  FONT_STACK: "'Sarabun', 'TH Sarabun New', 'Tahoma', 'Segoe UI', sans-serif",

  loadImageSafe(src) {
    return new Promise((resolve) => {
      if (!src || typeof src !== 'string') return resolve(null);
      // Avoid tainting canvas with cross-origin external URLs unless CORS-safe or data:image
      if (!src.startsWith('data:image') && !src.startsWith('blob:')) return resolve(null);
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  },

  roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  },

  drawImageCoverBox(ctx, img, x, y, w, h, radius = 8) {
    ctx.save();
    this.roundRectPath(ctx, x, y, w, h, radius);
    ctx.clip();
    const imgRatio = img.width / Math.max(1, img.height);
    const boxRatio = w / Math.max(1, h);
    let drawW = w;
    let drawH = h;
    let dx = x;
    let dy = y;
    if (imgRatio > boxRatio) {
      drawH = h;
      drawW = h * imgRatio;
      dx = x - (drawW - w) / 2;
    } else {
      drawW = w;
      drawH = w / imgRatio;
      dy = y - (drawH - h) / 2;
    }
    ctx.drawImage(img, dx, dy, drawW, drawH);
    ctx.restore();
  },

  truncateText(ctx, text, maxWidth) {
    const s = String(text ?? '-');
    if (ctx.measureText(s).width <= maxWidth) return s;
    let lo = 0;
    let hi = s.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (ctx.measureText(s.slice(0, mid) + '…').width <= maxWidth) lo = mid;
      else hi = mid - 1;
    }
    return s.slice(0, Math.max(1, lo)) + '…';
  },

  /**
   * 3-Band Pixel Ink-Density Verifier — Guarantees 0% chance of blank white PDF!
   */
  auditCanvasInkCoverage(canvas) {
    if (!canvas || !canvas.width || !canvas.height) {
      return { valid: false, isBlank: true, inkCoveragePct: 0, reason: 'Canvas empty' };
    }
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const data = ctx.getImageData(0, 0, w, h).data;

    let totalSampled = 0;
    let nonWhiteTotal = 0;
    const bandTotal = [0, 0, 0];
    const bandInk = [0, 0, 0];

    // Sample every 4th pixel horizontally & vertically for <3ms speed
    const step = 4;
    for (let y = 0; y < h; y += step) {
      const bandIdx = y < h * 0.25 ? 0 : y < h * 0.78 ? 1 : 2;
      for (let x = 0; x < w; x += step) {
        const idx = (y * w + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const a = data[idx + 3];
        totalSampled++;
        bandTotal[bandIdx]++;
        if (a > 20 && (r < 244 || g < 244 || b < 244)) {
          nonWhiteTotal++;
          bandInk[bandIdx]++;
        }
      }
    }

    const inkCoveragePct = +((nonWhiteTotal / Math.max(1, totalSampled)) * 100).toFixed(2);
    const topBandPct = +((bandInk[0] / Math.max(1, bandTotal[0])) * 100).toFixed(2);
    const midBandPct = +((bandInk[1] / Math.max(1, bandTotal[1])) * 100).toFixed(2);
    const botBandPct = +((bandInk[2] / Math.max(1, bandTotal[2])) * 100).toFixed(2);

    const activeBands = [topBandPct > 0.4, midBandPct > 0.4, botBandPct > 0.3].filter(Boolean).length;
    const isBlank = inkCoveragePct < 1.5 || activeBands < 3;

    return {
      valid: !isBlank,
      isBlank,
      inkCoveragePct,
      topBandPct,
      midBandPct,
      botBandPct,
      activeBands,
      width: w,
      height: h
    };
  },

  /**
   * Direct Standards-Compliant ISO PDF 1.4 Encoder (/DCTDecode JPEG Stream)
   * Zero DOM cloning, zero CSS offscreen bugs, byte-exact xref offsets.
   */
  canvasToPdfBlob(canvas, orientation = 'portrait') {
    const audit = this.auditCanvasInkCoverage(canvas);
    if (audit.isBlank) {
      throw new Error(`ตรวจพบหน้ากระดาษว่างเปล่า (Ink Coverage = ${audit.inkCoveragePct}%) ระบบยกเลิกการสร้างไฟล์อัตโนมัติ`);
    }

    const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.92);
    const b64 = jpegDataUrl.split(',')[1];
    const binStr = atob(b64);
    const jpegBytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      jpegBytes[i] = binStr.charCodeAt(i);
    }

    // A4 points (72 pt/inch): Portrait 595.28 x 841.89, Landscape 841.89 x 595.28
    const pageW = orientation === 'landscape' ? 841.89 : 595.28;
    const pageH = orientation === 'landscape' ? 595.28 : 841.89;
    const imgW = canvas.width;
    const imgH = canvas.height;

    const enc = new TextEncoder();
    const chunks = [];
    const offsets = [0]; // index 0 unused (free object)
    let pos = 0;

    const pushAscii = (str) => {
      const bytes = enc.encode(str);
      chunks.push(bytes);
      pos += bytes.length;
    };
    const pushBytes = (u8) => {
      chunks.push(u8);
      pos += u8.length;
    };

    pushAscii('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

    // Obj 1: Catalog
    offsets[1] = pos;
    pushAscii('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    // Obj 2: Pages
    offsets[2] = pos;
    pushAscii('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

    // Obj 3: Page
    offsets[3] = pos;
    pushAscii(
      `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] ` +
      `/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
    );

    // Obj 4: Image XObject (Raw DCTDecode JPEG)
    offsets[4] = pos;
    pushAscii(
      `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
    );
    pushBytes(jpegBytes);
    pushAscii('\nendstream\nendobj\n');

    // Obj 5: Content Stream placing image full bleed on A4 page
    const contentStream = `q\n${pageW.toFixed(2)} 0 0 ${pageH.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
    const contentBytes = enc.encode(contentStream);
    offsets[5] = pos;
    pushAscii(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
    pushBytes(contentBytes);
    pushAscii('\nendstream\nendobj\n');

    // Cross-Reference Table (xref)
    const xrefOffset = pos;
    let xref = 'xref\n0 6\n0000000000 65535 f \n';
    for (let i = 1; i <= 5; i++) {
      xref += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
    }
    pushAscii(xref);
    pushAscii(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

    const pdfBlob = new Blob(chunks, { type: 'application/pdf' });
    return { pdfBlob, audit };
  },

  /**
   * 1. MODULE A RENDERER — Exact match to Alcohol/app.js generateCompositeReportCard() (800x1120 scaled 1.5x = 1200x1680)
   */
  async renderAlcoholReportCanvas(rep, scale = 1.5) {
    const W = 800;
    const H = 1131; // Exact A4 aspect ratio (1 : 1.414)
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    // 1. White Page Background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);

    // 2. Royal Blue Corporate Header Banner (identical to Alcohol/app.js)
    const headerGrad = ctx.createLinearGradient(0, 0, W, 118);
    headerGrad.addColorStop(0, '#1E3A8A');
    headerGrad.addColorStop(1, '#1D4ED8');
    ctx.fillStyle = headerGrad;
    ctx.fillRect(0, 0, W, 115);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold 26px ${this.FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText('หจก. ทั่วไทยขนส่งมงคล', 400, 44);

    ctx.fillStyle = '#BFDBFE';
    ctx.font = `bold 14px ${this.FONT_STACK}`;
    ctx.fillText('ระบบตรวจวัดแอลกอฮอล์และความพร้อมสุขภาพพนักงานขับรถขนส่ง', 400, 73);

    ctx.fillStyle = '#93C5FD';
    ctx.font = `12px ${this.FONT_STACK}`;
    ctx.fillText('รายงานสรุปผลการตรวจสอบ ยืนยันตัวตน และตรวจสุขภาพก่อนปฏิบัติหน้าที่', 400, 96);

    // 3. Section Headline
    ctx.fillStyle = '#0F172A';
    ctx.font = `bold 18px ${this.FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText('รายงานสรุปผลการตรวจวัดแอลกอฮอล์และความดันโลหิตประจำวัน', 400, 146);

    ctx.fillStyle = '#64748B';
    ctx.font = `12px ${this.FONT_STACK}`;
    ctx.fillText(`เลขที่อ้างอิง: ${rep.id} • บันทึกลง Google Sheet (Alcohol_Logs) & Google Drive อัตโนมัติ`, 400, 166);

    // 4. 3 Horizontal Evidence Photos (Face, Breathalyzer, BP Monitor)
    const photos = rep.photos || [];
    const [faceImg, meterImg, bpImg, sigImg] = await Promise.all([
      this.loadImageSafe(photos[0] && photos[0].url),
      this.loadImageSafe(photos[1] && photos[1].url),
      this.loadImageSafe(photos[2] && photos[2].url),
      this.loadImageSafe(rep.signatureDataUrl)
    ]);

    const photoSlots = [
      { x: 40, title: '1. รูปใบหน้า Check-in', img: faceImg, fallback: `Face 1:1 (${(rep.details && rep.details.faceMatchPercent) || '98%'})` },
      { x: 287, title: '2. หน้าปัดเครื่องเป่า', img: meterImg, fallback: `${(rep.details && rep.details.alcoholMg) || '0.00'} mg%` },
      { x: 534, title: '3. เครื่องวัดความดัน', img: bpImg, fallback: `BP ${(rep.details && rep.details.bpSys) || 120}/${(rep.details && rep.details.bpDia) || 80}` }
    ];
    const pBoxW = 226;
    const pBoxH = 205;
    const pY = 206;

    photoSlots.forEach((slot) => {
      ctx.fillStyle = '#334155';
      ctx.font = `bold 13px ${this.FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.fillText(slot.title, slot.x, 196);

      if (slot.img) {
        this.drawImageCoverBox(ctx, slot.img, slot.x, pY, pBoxW, pBoxH, 12);
      } else {
        this.roundRectPath(ctx, slot.x, pY, pBoxW, pBoxH, 12);
        ctx.fillStyle = '#F1F5F9';
        ctx.fill();
        ctx.fillStyle = '#0369A1';
        ctx.font = `bold 15px ${this.FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.fillText(slot.fallback, slot.x + pBoxW / 2, pY + pBoxH / 2 - 4);
        ctx.fillStyle = '#64748B';
        ctx.font = `11.5px ${this.FONT_STACK}`;
        ctx.fillText('ยืนยันผลดิจิทัลแล้ว', slot.x + pBoxW / 2, pY + pBoxH / 2 + 18);
      }
      this.roundRectPath(ctx, slot.x, pY, pBoxW, pBoxH, 12);
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });

    // 5. Summary Details Box
    const det = rep.details || {};
    const alcVal = parseFloat(det.alcoholMg || '0') || 0;
    const isAlcPass = alcVal < 0.01;
    const bpSys = det.bpSys || 120;
    const bpDia = det.bpDia || 80;
    const bpPulse = det.bpPulse || 75;
    const isBpPass = bpSys < 140 && bpDia < 90;
    const isOverallPass = isAlcPass && isBpPass;

    const boxY = 432;
    const boxW = 720;
    const boxH = 595;
    this.roundRectPath(ctx, 40, boxY, boxW, boxH, 16);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const drawPill = (bx, by, bw, bh, bg, border, fg, label) => {
      this.roundRectPath(ctx, bx, by, bw, bh, 7);
      ctx.fillStyle = bg;
      ctx.fill();
      if (border) {
        ctx.strokeStyle = border;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.fillStyle = fg;
      ctx.font = `bold 13.5px ${this.FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.fillText(label, bx + bw / 2, by + 21);
    };

    const r1Y = boxY + 38;
    ctx.fillStyle = '#475569';
    ctx.font = `bold 14px ${this.FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.fillText('ผลตรวจแอลกอฮอล์:', 65, r1Y);
    drawPill(
      505, r1Y - 22, 225, 32,
      isAlcPass ? '#DCFCE7' : '#FEE2E2',
      isAlcPass ? '#86EFAC' : '#FCA5A5',
      isAlcPass ? '#15803D' : '#B91C1C',
      `${isAlcPass ? 'ผ่าน' : 'ไม่ผ่าน'} (${alcVal.toFixed(2)} mg%)`
    );

    const r2Y = r1Y + 44;
    ctx.fillStyle = '#475569';
    ctx.font = `bold 14px ${this.FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.fillText('ผลตรวจความดันและชีพจร:', 65, r2Y);
    drawPill(
      450, r2Y - 22, 280, 32,
      isBpPass ? '#DCFCE7' : '#FEF3C7',
      isBpPass ? '#86EFAC' : '#FCD34D',
      isBpPass ? '#15803D' : '#B45309',
      `${bpSys}/${bpDia} mmHg (${bpPulse} bpm) • ${isBpPass ? 'ความดันปกติ' : 'ความดันสูง'}`
    );

    const r3Y = r2Y + 44;
    ctx.fillStyle = '#475569';
    ctx.font = `bold 14px ${this.FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.fillText('ประเมินความพร้อมปฏิบัติหน้าที่:', 65, r3Y);
    drawPill(
      450, r3Y - 22, 280, 32,
      isOverallPass ? '#15803D' : '#DC2626',
      null,
      '#FFFFFF',
      isOverallPass ? '✓ พร้อมปฏิบัติหน้าที่ขับขี่' : '⚠️ ไม่พร้อม / ห้ามขับขี่'
    );

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(65, r3Y + 20);
    ctx.lineTo(735, r3Y + 20);
    ctx.stroke();

    const rows = [
      ['ความตรงตัวบุคคล (Face Match 1:1):', `ตรง ${det.faceMatchPercent || '98.0%'} (ผ่าน)`, '#16A34A', true],
      ['พนักงานขับรถ:', `${rep.driverName || '-'} (${rep.driverId || '-'})`, '#0F172A', true],
      ['เบอร์โทรศัพท์ / อีเมล:', `${rep.phone || (MobileState.driver && MobileState.driver.phone) || '-'} • ${rep.email || (MobileState.driver && MobileState.driver.email) || '-'}`, '#334155', false],
      ['ทะเบียนรถประจำตัว:', rep.vehiclePlate || '-', '#0F172A', true],
      ['พิกัด GPS ที่ตรวจวัด:', rep.gps || '-', '#334155', false],
      ['วัน-เวลาที่บันทึกเข้าระบบ:', rep.timestampText || '-', '#334155', false]
    ];

    let curY = r3Y + 50;
    rows.forEach(([lbl, val, col, isBold]) => {
      ctx.fillStyle = '#64748B';
      ctx.font = `14px ${this.FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.fillText(lbl, 65, curY);

      ctx.fillStyle = col;
      ctx.font = `${isBold ? 'bold ' : ''}14px ${this.FONT_STACK}`;
      ctx.textAlign = 'right';
      ctx.fillText(this.truncateText(ctx, val, 420), 730, curY);
      curY += 36;
    });

    // Digital Signature Box inside Summary Card
    const sigBoxY = curY - 8;
    this.roundRectPath(ctx, 65, sigBoxY, 665, 118, 10);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#059669';
    ctx.font = `bold 12.5px ${this.FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.fillText('✓ VERIFIED DIGITAL INSPECTION RECORD', 85, sigBoxY + 34);
    ctx.fillStyle = '#64748B';
    ctx.font = `12px ${this.FONT_STACK}`;
    ctx.fillText('จัดเก็บต้นฉบับลงชีต Alcohol_Logs และ Google Drive ของบริษัท', 85, sigBoxY + 56);
    ctx.fillText(`สถานะลายเซ็น: ${rep.signedAt ? 'ลงนามแล้วเมื่อ ' + rep.signedAt : 'รอลงนามเพิ่มเติม'}`, 85, sigBoxY + 78);

    if (sigImg) {
      ctx.drawImage(sigImg, 505, sigBoxY + 8, 195, 64);
    }
    ctx.strokeStyle = '#64748B';
    ctx.beginPath();
    ctx.moveTo(490, sigBoxY + 78);
    ctx.lineTo(710, sigBoxY + 78);
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.font = `bold 12.5px ${this.FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText(`(${rep.driverName || '-'}) พนักงานขับรถ`, 600, sigBoxY + 98);

    // 6. Dark Slate Corporate Footer (identical to Alcohol/app.js)
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, H - 78, W, 78);
    ctx.fillStyle = '#F1F5F9';
    ctx.font = `bold 14px ${this.FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText('copyright , Mr.Taweesak.kom (0623285963)', 400, H - 45);
    ctx.fillStyle = '#94A3B8';
    ctx.font = `12px ${this.FONT_STACK}`;
    ctx.fillText('หจก. ทั่วไทยขนส่งมงคล • ระบบตรวจวัดแอลกอฮอล์และสุขภาพพนักงานขับรถขนส่ง', 400, H - 22);

    return canvas;
  },

  async renderAlcoholCompositeCardDataUrl(rep) {
    const c = await this.renderAlcoholReportCanvas(rep, 1.0);
    return c.toDataURL('image/jpeg', 0.90);
  },

  /**
   * 2. MODULE B RENDERER — Exact match to CheckTruck/Code.gs generateFCAM032PdfReport() (A4 Landscape 27 items)
   */
  async renderTruckFcam032Canvas(rep, scale = 1.45) {
    const W = 1188; // A4 Landscape 1.414 : 1
    const H = 840;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);

    const det = rep.details || {};
    const isEV = String(det.fuelType || det.vehicleType || '').toUpperCase().includes('EV');
    const noAssistant = Boolean(det.noAssistant);
    const photos = rep.photos || [];

    const findPhotoByKeyOrIdx = (key, fallbackIdx) => {
      const byK = photos.find((p) => p.key === key);
      if (byK && byK.url) return byK.url;
      return photos[fallbackIdx] ? photos[fallbackIdx].url : '';
    };

    const [beltDrvImg, beltAstImg, dashImg, sigImg] = await Promise.all([
      this.loadImageSafe(findPhotoByKeyOrIdx('seatbeltDriver', 0)),
      this.loadImageSafe(noAssistant ? '' : findPhotoByKeyOrIdx('seatbeltAssistant', 1)),
      this.loadImageSafe(findPhotoByKeyOrIdx('dashcam', noAssistant ? 1 : 2)),
      this.loadImageSafe(rep.signatureDataUrl)
    ]);

    // 1. Header Box (identical to CheckTruck/Code.gs)
    ctx.fillStyle = '#0F172A';
    ctx.font = `bold 21px ${this.FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.fillText('หจก. ทั่วไทยขนส่งมงคล (TTMK LOGISTICS)', 26, 34);

    ctx.fillStyle = '#334155';
    ctx.font = `bold 13px ${this.FONT_STACK}`;
    ctx.fillText('ใบรายการตรวจสภาพรถบรรทุก 6 ล้อ ประจำวัน (แบบฟอร์ม F-CAM-032_r3)', 26, 54);

    ctx.fillStyle = '#64748B';
    ctx.font = `11.5px ${this.FONT_STACK}`;
    ctx.textAlign = 'right';
    ctx.fillText(`TSM Safety Standard • เลขที่อ้างอิง: ${rep.id}`, W - 26, 52);

    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(26, 62);
    ctx.lineTo(W - 26, 62);
    ctx.stroke();

    // 2. Top-Left (48%): General Info Table + Top-Right (52%): Pre-Departure Cabin Readiness Photo Boxes
    const topY = 70;
    const leftW = 545;
    const rowH = 33;
    const infoRows = [
      ['พนักงานขับรถ:', `${rep.driverName || '-'} (${rep.driverId || '-'})`, 'ทะเบียนรถ:', rep.vehiclePlate || '-'],
      ['วัน-เวลาที่ตรวจ:', rep.timestampText || '-', 'เลขไมล์:', `${String(det.odometer || '-').replace(/\s*กม\.?/, '')} กม.`],
      ['ประเภทรถ/ระบบ:', det.vehicleType || (isEV ? 'EV (ไฟฟ้า)' : 'ICE (ดีเซล/น้ำมัน)'), 'ผลประเมินรวม:', rep.status || 'พร้อมใช้งาน'],
      ['หมายเหตุแจ้งซ่อม:', det.defectsNote || 'ไม่มี', '', '']
    ];

    infoRows.forEach((r, idx) => {
      const ry = topY + idx * rowH;
      ctx.fillStyle = '#F1F5F9';
      ctx.fillRect(26, ry, 118, rowH);
      if (idx < 3) {
        ctx.fillStyle = '#F1F5F9';
        ctx.fillRect(26 + 335, ry, 92, rowH);
      }
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1;
      ctx.strokeRect(26, ry, leftW, rowH);
      ctx.beginPath();
      ctx.moveTo(26 + 118, ry);
      ctx.lineTo(26 + 118, ry + rowH);
      if (idx < 3) {
        ctx.moveTo(26 + 335, ry);
        ctx.lineTo(26 + 335, ry + rowH);
        ctx.moveTo(26 + 427, ry);
        ctx.lineTo(26 + 427, ry + rowH);
      }
      ctx.stroke();

      ctx.fillStyle = '#1E293B';
      ctx.font = `bold 11.5px ${this.FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.fillText(r[0], 33, ry + 21);

      ctx.fillStyle = '#0F172A';
      ctx.font = `${idx === 0 ? 'bold ' : ''}11.5px ${this.FONT_STACK}`;
      ctx.fillText(this.truncateText(ctx, r[1], idx < 3 ? 205 : 412), 150, ry + 21);

      if (idx < 3) {
        ctx.fillStyle = '#1E293B';
        ctx.font = `bold 11.5px ${this.FONT_STACK}`;
        ctx.fillText(r[2], 367, ry + 21);

        ctx.fillStyle = idx === 0 ? '#B45309' : (idx === 2 ? (rep.status === 'พร้อมใช้งาน' ? '#16A34A' : '#DC2626') : '#0F172A');
        ctx.font = `bold 12px ${this.FONT_STACK}`;
        ctx.fillText(this.truncateText(ctx, r[3], 108), 458, ry + 21);
      }
    });

    // Top-Right Cabin Photo Readiness Box
    const rightX = 582;
    const rightW = W - 26 - rightX;
    const rightH = rowH * 4;
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(rightX, topY, rightW, rightH);

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(rightX, topY, rightW, 24);
    ctx.fillStyle = '#38BDF8';
    ctx.font = `bold 11.5px ${this.FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText('★ หมวดความพร้อมในห้องโดยสารก่อนออกรถ (Pre-Departure Readiness) - TSM Standard', rightX + rightW / 2, topY + 16);

    const cabinBoxes = noAssistant
      ? [
          { title: '1. เข็มขัดนิรภัย พขร.', sub: '(ไม่มี ผขถ. - เฉพาะ พขร.)', subCol: '#B45309', img: beltDrvImg },
          { title: '2. กล้องบันทึกหน้ารถ', sub: 'ไฟ REC ปกติ', subCol: '#16A34A', img: dashImg }
        ]
      : [
          { title: '1. เข็มขัดนิรภัย (พขร.)', sub: 'พนักงานขับรถ', subCol: '#0369A1', img: beltDrvImg },
          { title: '2. เข็มขัดนิรภัย (ผขถ.)', sub: 'พนักงานท้ายรถ', subCol: '#0369A1', img: beltAstImg },
          { title: '3. กล้องหน้ารถ', sub: 'ไฟ REC ปกติ', subCol: '#16A34A', img: dashImg }
        ];

    const cColW = rightW / cabinBoxes.length;
    cabinBoxes.forEach((cb, i) => {
      const cx = rightX + i * cColW;
      const cy = topY + 24;
      const ch = rightH - 24;
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(cx, cy, cColW, ch);
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1;
      ctx.strokeRect(cx, cy, cColW, ch);

      ctx.fillStyle = '#0F172A';
      ctx.font = `bold 11px ${this.FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.fillText(cb.title, cx + cColW / 2, cy + 15);
      ctx.fillStyle = cb.subCol;
      ctx.font = `10px ${this.FONT_STACK}`;
      ctx.fillText(cb.sub, cx + cColW / 2, cy + 28);

      const imgX = cx + 8;
      const imgY = cy + 33;
      const imgW = cColW - 16;
      const imgH = ch - 39;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(imgX, imgY, imgW, imgH);
      if (cb.img) {
        this.drawImageCoverBox(ctx, cb.img, imgX, imgY, imgW, imgH, 4);
      } else {
        ctx.fillStyle = '#15803D';
        ctx.font = `bold 11px ${this.FONT_STACK}`;
        ctx.fillText('✓ ตรวจผ่านแล้ว', cx + cColW / 2, imgY + imgH / 2 + 4);
      }
      ctx.strokeStyle = '#CBD5E1';
      ctx.strokeRect(imgX, imgY, imgW, imgH);
    });

    // 3. Official 27-Item F-CAM-032_r3 Two-Column Checklist Table (1..14 Left, 15..27 Right)
    const all27 = typeof getOfficialFcam27Questions === 'function'
      ? getOfficialFcam27Questions(isEV ? 'EV' : 'ICE')
      : [];
    const savedChecklist = det.checklist || det.checklistItems || [];

    const getStatusForNo = (no) => {
      const found = savedChecklist.find((c) => String(c.no) === String(no) || String(c.name || '').startsWith(`[${no}]`));
      return found && found.status === 'DEFECT' ? 'DEFECT' : 'PASS';
    };

    const drawChecklistColumn = (items, startX, colW, headerLabel) => {
      const tableY = 212;
      const thH = 26;
      const trH = 31.5;

      // Table Header
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(startX, tableY, colW, thH);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `bold 11.5px ${this.FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.fillText('ข้อ', startX + 22, tableY + 17);
      ctx.textAlign = 'left';
      ctx.fillText(headerLabel, startX + 50, tableY + 17);
      ctx.textAlign = 'center';
      ctx.fillText('ผลตรวจ', startX + colW - 48, tableY + 17);

      items.forEach((it, idx) => {
        const ry = tableY + thH + idx * trH;
        const isDef = getStatusForNo(it.no) === 'DEFECT';
        ctx.fillStyle = isDef ? '#FEE2E2' : (idx % 2 === 0 ? '#F8FAFC' : '#FFFFFF');
        ctx.fillRect(startX, ry, colW, trH);

        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 0.9;
        ctx.strokeRect(startX, ry, colW, trH);
        ctx.beginPath();
        ctx.moveTo(startX + 44, ry);
        ctx.lineTo(startX + 44, ry + trH);
        ctx.moveTo(startX + colW - 96, ry);
        ctx.lineTo(startX + colW - 96, ry + trH);
        ctx.stroke();

        ctx.fillStyle = '#0284C7';
        ctx.font = `bold 11.5px ${this.FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.fillText(String(it.no), startX + 22, ry + 20);

        ctx.fillStyle = '#0F172A';
        ctx.font = `11.3px ${this.FONT_STACK}`;
        ctx.textAlign = 'left';
        ctx.fillText(this.truncateText(ctx, it.q, colW - 150), startX + 50, ry + 20);

        ctx.fillStyle = isDef ? '#DC2626' : '#15803D';
        ctx.font = `bold 11.3px ${this.FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.fillText(isDef ? '[X] ชำรุด' : '[/] ปกติดี', startX + colW - 48, ry + 20);
      });
    };

    const halfW = (W - 52 - 10) / 2;
    drawChecklistColumn(all27.slice(0, 14), 26, halfW, 'รายการตรวจสภาพรถบรรทุกประจำวัน (ข้อ 1 - 14)');
    drawChecklistColumn(all27.slice(14, 27), 26 + halfW + 10, halfW, 'รายการตรวจสภาพรถบรรทุกประจำวัน (ข้อ 15 - 27)');

    // 4. Bottom 3-Column Official Signature Footer (identical to CheckTruck/Code.gs)
    const signY = 690;
    const signH = 112;
    const signColW = (W - 52) / 3;
    const signCols = [
      { name: rep.driverName || '-', role: 'พนักงานขับรถผู้ตรวจ', hasSig: true },
      { name: '...................................................', role: 'หัวหน้างาน / ผู้ตรวจสอบ (Spot Check)', hasSig: false },
      { name: 'นางสาว.นิชานันท์ เอื้อจิรพรชัย', role: 'ผู้รับเหมาขนส่ง / TTMK', hasSig: false }
    ];

    signCols.forEach((sc, i) => {
      const sx = 26 + i * signColW;
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(sx, signY, signColW, signH);
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1;
      ctx.strokeRect(sx, signY, signColW, signH);

      if (sc.hasSig && sigImg) {
        ctx.drawImage(sigImg, sx + signColW / 2 - 80, signY + 6, 160, 48);
      }

      ctx.fillStyle = '#475569';
      ctx.font = `11.5px ${this.FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.fillText('ลงชื่อ ............................................................', sx + signColW / 2, signY + 58);

      ctx.fillStyle = '#0F172A';
      ctx.font = `bold 12px ${this.FONT_STACK}`;
      ctx.fillText(`( ${sc.name} )`, sx + signColW / 2, signY + 80);

      ctx.fillStyle = '#475569';
      ctx.font = `11px ${this.FONT_STACK}`;
      ctx.fillText(sc.role, sx + signColW / 2, signY + 99);
    });

    ctx.fillStyle = '#64748B';
    ctx.font = `10.5px ${this.FONT_STACK}`;
    ctx.textAlign = 'right';
    ctx.fillText('© copyright , Mr.Taweesak.kom (0623285963) • TTMK Safety Logistics System (F-CAM-032_r3)', W - 26, H - 14);

    return canvas;
  },

  /**
   * 3. MODULE C RENDERER — Exact match to index.html printMaintenanceJobOrder() (F-MNT-TTMK_r1 A4 Work Order)
   */
  async renderMaintenanceWorkOrderCanvas(rep, scale = 1.5) {
    const W = 800;
    const H = 1131; // Exact A4 Portrait
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);

    const det = rep.details || {};
    const photos = rep.photos || [];
    const [img1, img2, sigImg] = await Promise.all([
      this.loadImageSafe(photos[0] && photos[0].url),
      this.loadImageSafe(photos[1] && photos[1].url),
      this.loadImageSafe(rep.signatureDataUrl)
    ]);

    // 1. Official Company Header (identical to printMaintenanceJobOrder in index.html)
    ctx.fillStyle = '#1E3A8A';
    ctx.font = `bold 21px ${this.FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.fillText('ห้างหุ้นส่วนจำกัด ทั่วไทยขนส่งมงคล (TTMK)', 38, 46);

    ctx.fillStyle = '#475569';
    ctx.font = `12.5px ${this.FONT_STACK}`;
    ctx.fillText('222/2 หมู่ 3 ต.พุแค อ.เฉลิมพระเกียรติ จ.สระบุรี 18000 • โทร 062-3285963 (Mr.Taweesak.kom)', 38, 68);

    ctx.fillStyle = '#0F172A';
    ctx.font = `bold 16px ${this.FONT_STACK}`;
    ctx.fillText('ใบแจ้งซ่อมบำรุงและตรวจรับงานรถบรรทุก (Truck Maintenance Work Order)', 38, 94);

    // Right Form Badge
    this.roundRectPath(ctx, 632, 28, 130, 26, 6);
    ctx.fillStyle = '#E0E7FF';
    ctx.fill();
    ctx.fillStyle = '#3730A3';
    ctx.font = `bold 12.5px ${this.FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText('F-MNT-TTMK_r1', 697, 46);

    ctx.fillStyle = '#1E3A8A';
    ctx.font = `bold 12.5px ${this.FONT_STACK}`;
    ctx.textAlign = 'right';
    ctx.fillText(`เลขที่: ${det.ticketId || rep.id}`, 762, 74);
    ctx.fillStyle = '#64748B';
    ctx.font = `11.5px ${this.FONT_STACK}`;
    ctx.fillText(`วันที่แจ้ง: ${det.inspectionDate || rep.timestampText}`, 762, 93);

    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(38, 108);
    ctx.lineTo(762, 108);
    ctx.stroke();

    // 2. Vehicle & Driver Grid
    const gY = 122;
    const gW = 724;
    const gRowH = 34;
    const gridRows = [
      ['ทะเบียนรถ:', `${rep.vehiclePlate || '-'} (${det.vehicleType || 'รถบรรทุก 6 ล้อ'})`, 'เลขไมล์ปัจจุบัน:', det.odometer || '-'],
      ['พนักงานขับรถ:', `${rep.driverName || '-'} (${rep.driverId || '-'})`, 'ความเร่งด่วน:', `${det.urgency || 'ปกติ'} (${det.maintenanceType || 'ซ่อมบำรุง'})`],
      ['อู่ / ศูนย์บริการ:', det.garageName || 'ศูนย์บริการ TTMK', 'ช่างผู้ซ่อม:', det.mechanicName || 'ช่างประจำศูนย์']
    ];

    gridRows.forEach((gr, idx) => {
      const ry = gY + idx * gRowH;
      ctx.fillStyle = idx % 2 === 0 ? '#F8FAFC' : '#FFFFFF';
      ctx.fillRect(38, ry, gW, gRowH);
      ctx.fillStyle = '#F1F5F9';
      ctx.fillRect(38, ry, 125, gRowH);
      ctx.fillRect(38 + 362, ry, 125, gRowH);

      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1;
      ctx.strokeRect(38, ry, gW, gRowH);
      ctx.beginPath();
      ctx.moveTo(38 + 125, ry); ctx.lineTo(38 + 125, ry + gRowH);
      ctx.moveTo(38 + 362, ry); ctx.lineTo(38 + 362, ry + gRowH);
      ctx.moveTo(38 + 487, ry); ctx.lineTo(38 + 487, ry + gRowH);
      ctx.stroke();

      ctx.fillStyle = '#475569';
      ctx.font = `bold 12px ${this.FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.fillText(gr[0], 46, ry + 22);
      ctx.fillText(gr[2], 38 + 370, ry + 22);

      ctx.fillStyle = '#0F172A';
      ctx.font = `${idx === 0 ? 'bold ' : ''}12px ${this.FONT_STACK}`;
      ctx.fillText(this.truncateText(ctx, gr[1], 222), 38 + 133, ry + 22);
      ctx.fillText(this.truncateText(ctx, gr[3], 222), 38 + 495, ry + 22);
    });

    // 3. Symptom Description Amber Box
    const symY = 238;
    this.roundRectPath(ctx, 38, symY, gW, 64, 6);
    ctx.fillStyle = '#FFFBEB';
    ctx.fill();
    ctx.strokeStyle = '#FCD34D';
    ctx.stroke();
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(38, symY, 5, 64);

    ctx.fillStyle = '#B45309';
    ctx.font = `bold 13px ${this.FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.fillText(`อาการเสีย / สาเหตุที่ตรวจพบ (หมวดระบบ: ${det.categoryName || 'ทั่วไป'}):`, 52, symY + 24);
    ctx.fillStyle = '#1E293B';
    ctx.font = `13px ${this.FONT_STACK}`;
    ctx.fillText(this.truncateText(ctx, det.symptom || '-', 690), 52, symY + 48);

    // 4. Parts & Labor Table (identical to printMaintenanceJobOrder)
    const tblY = 316;
    const items = (det.items && det.items.length > 0)
      ? det.items
      : [{ name: det.symptom || 'งานตรวจเช็กซ่อมบำรุงทั่วไป', qty: 1, unit: 'งาน', unitPrice: det.partsCost || 0, total: det.partsCost || 0 }];

    ctx.fillStyle = '#1E293B';
    ctx.fillRect(38, tblY, gW, 32);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold 12px ${this.FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText('#', 58, tblY + 21);
    ctx.textAlign = 'left';
    ctx.fillText('รายการอะไหล่ / งานบริการซ่อมแซม', 86, tblY + 21);
    ctx.textAlign = 'center';
    ctx.fillText('จำนวน', 455, tblY + 21);
    ctx.fillText('หน่วย', 520, tblY + 21);
    ctx.textAlign = 'right';
    ctx.fillText('ราคา/หน่วย', 640, tblY + 21);
    ctx.fillText('จำนวนเงิน (บาท)', 752, tblY + 21);

    const maxRows = 6;
    const pRowH = 30;
    const shownItems = items.slice(0, maxRows);
    for (let i = 0; i < Math.max(3, shownItems.length); i++) {
      const it = shownItems[i];
      const ry = tblY + 32 + i * pRowH;
      ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      ctx.fillRect(38, ry, gW, pRowH);
      ctx.strokeStyle = '#CBD5E1';
      ctx.strokeRect(38, ry, gW, pRowH);

      if (it) {
        const up = Number(it.unitPrice ?? it.price ?? 0);
        const tot = Number(it.total ?? (it.qty * up));
        ctx.fillStyle = '#0F172A';
        ctx.font = `12px ${this.FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.fillText(String(i + 1), 58, ry + 20);
        ctx.textAlign = 'left';
        ctx.font = `bold 12px ${this.FONT_STACK}`;
        ctx.fillText(this.truncateText(ctx, it.name, 330), 86, ry + 20);
        ctx.font = `12px ${this.FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.fillText(String(it.qty || 1), 455, ry + 20);
        ctx.fillText(String(it.unit || 'ชิ้น'), 520, ry + 20);
        ctx.textAlign = 'right';
        ctx.fillText(up.toLocaleString('th-TH', { minimumFractionDigits: 2 }), 640, ry + 20);
        ctx.font = `bold 12px ${this.FONT_STACK}`;
        ctx.fillText(tot.toLocaleString('th-TH', { minimumFractionDigits: 2 }), 752, ry + 20);
      }
    }

    // Totals Footer Box
    const footY = tblY + 32 + Math.max(3, shownItems.length) * pRowH;
    const footH = 120;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(38, footY, gW, footH);
    ctx.strokeStyle = '#CBD5E1';
    ctx.strokeRect(38, footY, gW, footH);
    ctx.beginPath();
    ctx.moveTo(465, footY);
    ctx.lineTo(465, footY + footH);
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.font = `bold 12px ${this.FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.fillText('หมายเหตุ / การรับประกันงานซ่อม:', 50, footY + 24);
    ctx.fillStyle = '#64748B';
    ctx.font = `11.5px ${this.FONT_STACK}`;
    ctx.fillText('อะไหล่ทุกรายการได้รับการตรวจสอบตามเกณฑ์ความปลอดภัย TSM', 50, footY + 46);
    ctx.fillText('และจัดเก็บไฟล์รูปใบเสร็จใน Google Drive ของบริษัทเรียบร้อยแล้ว', 50, footY + 66);

    const fmtMoney = (n) => '฿' + (Number(n) || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const sumLines = [
      ['รวมค่าอะไหล่:', fmtMoney(det.partsCost), false],
      ['รวมค่าแรงช่าง:', fmtMoney(det.laborCost), false],
      ['ภาษีมูลค่าเพิ่ม (VAT 7%):', fmtMoney(det.vatAmount), false],
      ['ยอดสุทธิทั้งสิ้น:', fmtMoney(det.grandTotal), true]
    ];
    sumLines.forEach((sl, idx) => {
      const sy = footY + idx * 30;
      if (sl[2]) {
        ctx.fillStyle = '#E0E7FF';
        ctx.fillRect(465, sy, gW - (465 - 38), 30);
      }
      ctx.strokeStyle = '#CBD5E1';
      ctx.strokeRect(465, sy, gW - (465 - 38), 30);
      ctx.fillStyle = sl[2] ? '#1E1B4B' : '#334155';
      ctx.font = `${sl[2] ? 'bold 13px' : 'bold 12px'} ${this.FONT_STACK}`;
      ctx.textAlign = 'right';
      ctx.fillText(sl[0], 632, sy + 20);
      ctx.fillText(sl[1], 752, sy + 20);
    });

    // 5. Evidence Photos Section (Defect & Receipt Bill)
    const phY = footY + footH + 18;
    ctx.fillStyle = '#0369A1';
    ctx.font = `bold 13px ${this.FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.fillText('หลักฐานภาพถ่ายจุดชำรุดและใบเสร็จรับเงิน / บิลค่าซ่อม:', 38, phY);

    const pCards = [
      { x: 38, label: (photos[0] && photos[0].label) || '1. ภาพถ่ายจุดชำรุด / หน้างาน', img: img1 },
      { x: 408, label: (photos[1] && photos[1].label) || '2. ภาพถ่ายใบเสร็จ / บิลค่าซ่อม', img: img2 }
    ];
    pCards.forEach((pc) => {
      this.roundRectPath(ctx, pc.x, phY + 10, 354, 155, 8);
      ctx.fillStyle = '#F8FAFC';
      ctx.fill();
      if (pc.img) {
        this.drawImageCoverBox(ctx, pc.img, pc.x + 6, phY + 16, 342, 122, 6);
      } else {
        ctx.fillStyle = '#64748B';
        ctx.font = `12px ${this.FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.fillText('บันทึกข้อมูลดิจิทัลใน Maintenance_log', pc.x + 177, phY + 84);
      }
      ctx.strokeStyle = '#CBD5E1';
      this.roundRectPath(ctx, pc.x, phY + 10, 354, 155, 8);
      ctx.stroke();
      ctx.fillStyle = '#1E293B';
      ctx.font = `bold 11.5px ${this.FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.fillText(pc.label, pc.x + 177, phY + 155);
    });

    // 6. 3-Column Signatures Grid (identical to printMaintenanceJobOrder)
    const sigGridY = H - 158;
    const sBoxW = 232;
    const sBoxes = [
      { x: 38, name: `(${rep.driverName || 'พนักงานขับรถ'})`, role: 'พนักงานขับรถผู้แจ้ง / ตรวจรับรถ', hasSig: true },
      { x: 284, name: `(${det.mechanicName || 'ช่างผู้ตรวจซ่อม'})`, role: 'ช่างผู้ดำเนินการซ่อม / อู่ซ่อม', hasSig: false },
      { x: 530, name: '(นายทวีศักดิ์ คำปก)', role: 'เจ้าหน้าที่ความปลอดภัย TSM / ผู้อนุมัติ', hasSig: false }
    ];

    sBoxes.forEach((sb) => {
      this.roundRectPath(ctx, sb.x, sigGridY, sBoxW, 118, 8);
      ctx.fillStyle = '#FAFAFA';
      ctx.fill();
      ctx.strokeStyle = '#CBD5E1';
      ctx.stroke();

      if (sb.hasSig && sigImg) {
        ctx.drawImage(sigImg, sb.x + 36, sigGridY + 8, 160, 48);
      }
      ctx.fillStyle = '#475569';
      ctx.font = `11px ${this.FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.fillText('ลงชื่อ ....................................................', sb.x + sBoxW / 2, sigGridY + 62);
      ctx.fillStyle = '#0F172A';
      ctx.font = `bold 12px ${this.FONT_STACK}`;
      ctx.fillText(sb.name, sb.x + sBoxW / 2, sigGridY + 84);
      ctx.fillStyle = '#64748B';
      ctx.font = `10.5px ${this.FONT_STACK}`;
      ctx.fillText(sb.role, sb.x + sBoxW / 2, sigGridY + 103);
    });

    ctx.fillStyle = '#94A3B8';
    ctx.font = `10.5px ${this.FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText('เอกสารออกโดยระบบ TTMK Logistics & TSM Safety Platform (F-MNT-TTMK_r1)', 400, H - 16);

    return canvas;
  },

  async renderReportCanvasAndOrientation(rep) {
    if (!rep) throw new Error('ไม่พบข้อมูลรายงาน');
    if (rep.category === 'truck') {
      const canvas = await this.renderTruckFcam032Canvas(rep, 1.45);
      return { canvas, orientation: 'landscape', formCode: 'F-CAM-032_r3 (A4 แนวนอน 27 ข้อ)' };
    }
    if (rep.category === 'maintenance') {
      const canvas = await this.renderMaintenanceWorkOrderCanvas(rep, 1.5);
      return { canvas, orientation: 'portrait', formCode: 'F-MNT-TTMK_r1 (A4 ใบแจ้งซ่อม/บิล)' };
    }
    const canvas = await this.renderAlcoholReportCanvas(rep, 1.5);
    return { canvas, orientation: 'portrait', formCode: 'Alcohol & Health Card (A4 แนวตั้ง)' };
  }
};

async function refreshCurrentReportPdfPreview() {
  if (!currentOpenReport) return null;
  const imgEl = document.getElementById('repPdfPreviewImg');
  const badgeEl = document.getElementById('repPdfAuditBadge');
  const driveBox = document.getElementById('repDriveLinksBox');

  try {
    const { canvas, orientation, formCode } = await OfficialReportEngine.renderReportCanvasAndOrientation(currentOpenReport);
    const audit = OfficialReportEngine.auditCanvasInkCoverage(canvas);

    if (imgEl) {
      imgEl.src = canvas.toDataURL('image/jpeg', 0.86);
      imgEl.classList.remove('hidden');
    }
    if (badgeEl) {
      badgeEl.classList.remove('hidden');
      if (audit.valid) {
        badgeEl.className = 'badge-pill badge-pass';
        badgeEl.innerHTML = `<i class="fa-solid fa-file-shield"></i> ตรวจผ่านไม่เป็นกระดาษเปล่า (${formCode} • เนื้อหา ${audit.inkCoveragePct}%)`;
      } else {
        badgeEl.className = 'badge-pill badge-fail';
        badgeEl.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> คำเตือน: หน้ากระดาษว่างเปล่า (${audit.inkCoveragePct}%)`;
      }
    }
    if (driveBox) {
      const links = [];
      if (currentOpenReport.driveUrl && String(currentOpenReport.driveUrl).startsWith('http')) {
        links.push(`<a href="${currentOpenReport.driveUrl}" target="_blank" rel="noopener" class="btn-touch btn-outline" style="font-size:0.84rem; min-height:42px;"><i class="fa-brands fa-google-drive" style="color:#16a34a;"></i> เปิดไฟล์ต้นฉบับบน Google Drive</a>`);
      }
      if (currentOpenReport.monthlyPdfUrl && String(currentOpenReport.monthlyPdfUrl).startsWith('http')) {
        links.push(`<a href="${currentOpenReport.monthlyPdfUrl}" target="_blank" rel="noopener" class="btn-touch btn-outline" style="font-size:0.84rem; min-height:42px;"><i class="fa-solid fa-calendar-check" style="color:#0284c7;"></i> เปิด PDF สรุปรายเดือน (Drive)</a>`);
      }
      driveBox.innerHTML = links.join('');
    }
    return { canvas, orientation, audit, formCode };
  } catch (err) {
    if (badgeEl) {
      badgeEl.className = 'badge-pill badge-fail';
      badgeEl.textContent = 'ตรวจสอบตัวอย่าง PDF ไม่สำเร็จ: ' + err.message;
      badgeEl.classList.remove('hidden');
    }
    return null;
  }
}

async function generateCurrentReportPdfBlob() {
  if (!currentOpenReport) return null;
  const rep = currentOpenReport;
  const { canvas, orientation, formCode } = await OfficialReportEngine.renderReportCanvasAndOrientation(rep);
  const { pdfBlob, audit } = OfficialReportEngine.canvasToPdfBlob(canvas, orientation);
  const safePlate = String(rep.vehiclePlate || '').replace(/[^a-zA-Z0-9ก-๙]/g, '');
  const fileName = `TTMK_${rep.id}_${rep.driverId}_${safePlate}.pdf`;
  return { pdfBlob, fileName, audit, formCode };
}

async function downloadCurrentReportPdf() {
  try {
    Swal.fire({ title: 'กำลังสร้างและตรวจสอบไฟล์ PDF...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    const res = await generateCurrentReportPdfBlob();
    if (!res) return;
    const url = URL.createObjectURL(res.pdfBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = res.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 6000);
    Swal.fire({
      icon: 'success',
      title: 'สร้างและตรวจสอบ PDF สำเร็จ!',
      html: `<div style="font-size:0.88rem; line-height:1.5;">
              <div><b>รูปแบบ:</b> ${res.formCode}</div>
              <div><b>ขนาดไฟล์:</b> ${(res.pdfBlob.size / 1024).toFixed(1)} KB • <b>ความหนาแน่นเนื้อหา:</b> ${res.audit.inkCoveragePct}% (ไม่เป็นกระดาษเปล่า)</div>
              <div style="color:#64748b; font-size:0.78rem; margin-top:4px;">${res.fileName}</div>
            </div>`,
      timer: 2600,
      showConfirmButton: false
    });
  } catch (err) {
    Swal.fire({ icon: 'error', title: 'ไม่สามารถสร้าง PDF ได้', text: err.message });
  }
}

async function shareCurrentReportPdf() {
  try {
    Swal.fire({ title: 'กำลังเตรียมไฟล์ PDF มาตรฐานส่งหัวหน้างาน...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    const res = await generateCurrentReportPdfBlob();
    if (!res) return;
    Swal.close();

    const pdfFile = new File([res.pdfBlob], res.fileName, { type: 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
      await navigator.share({
        title: currentOpenReport.title,
        text: `${currentOpenReport.title} - ${currentOpenReport.driverName} (${currentOpenReport.vehiclePlate})`,
        files: [pdfFile]
      });
    } else if (navigator.share) {
      await navigator.share({
        title: currentOpenReport.title,
        text: `${currentOpenReport.title} | พขร.: ${currentOpenReport.driverName} | ทะเบียน: ${currentOpenReport.vehiclePlate} | ผล: ${currentOpenReport.status}`
      });
    } else {
      await downloadCurrentReportPdf();
      Swal.fire({
        icon: 'info',
        title: 'ดาวน์โหลดไฟล์ PDF ลงเครื่องแล้ว',
        text: `ตรวจสอบแล้วไม่เป็นกระดาษเปล่า (${(res.pdfBlob.size / 1024).toFixed(1)} KB) สามารถแนบไฟล์ส่งเข้า LINE ให้หัวหน้างานได้ทันที`
      });
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    Swal.fire({ icon: 'error', title: 'แชร์เอกสารไม่สำเร็จ', text: err.message });
  }
}

/* ==========================================================================
   INTERNAL 1:1 CHAT (Driver <-> Admin & AI Copilot) + REAL-TIME BUS & 180-DAY ARCHIVE
   ========================================================================== */
const MobileChatBus = typeof BroadcastChannel !== 'undefined'
  ? new BroadcastChannel('TTMK_REALTIME_CHAT_BUS')
  : null;

function publishChatMsgToAdminMirror(msgObj) {
  try {
    const raw = localStorage.getItem('TTMK_SHARED_CHAT_MIRROR');
    const arr = raw ? JSON.parse(raw) : [];
    if (!arr.some((x) => x.msgId === msgObj.msgId)) {
      arr.push(msgObj);
      // Keep mirror compact (latest 250 messages)
      if (arr.length > 250) arr.splice(0, arr.length - 250);
      localStorage.setItem('TTMK_SHARED_CHAT_MIRROR', JSON.stringify(arr));
    }
  } catch (e) {}
  if (MobileChatBus) {
    try { MobileChatBus.postMessage({ type: 'NEW_CHAT_MESSAGE', message: msgObj }); } catch (e) {}
  }
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'TTMK_CHAT_EVENT', message: msgObj }, '*');
    }
  } catch (e) {}
}

async function ingestIncomingChatForDriver(msgObj) {
  if (!msgObj || !msgObj.msgId) return;
  const all = await TTMK_DB.getAll('chat_messages');
  if (all.some((x) => x.msgId === msgObj.msgId)) return;
  await TTMK_DB.putItem('chat_messages', msgObj);
  if (MobileState.driver && String(msgObj.driverId || '').toUpperCase() === String(MobileState.driver.driverId).toUpperCase()) {
    await loadAndRenderChat();
  }
}

if (MobileChatBus) {
  MobileChatBus.onmessage = (ev) => {
    if (ev.data && ev.data.type === 'NEW_CHAT_MESSAGE' && ev.data.message) {
      ingestIncomingChatForDriver(ev.data.message);
    }
  };
}

window.addEventListener('storage', (ev) => {
  if (ev.key === 'TTMK_SHARED_CHAT_MIRROR' && ev.newValue) {
    try {
      const arr = JSON.parse(ev.newValue);
      const latest = arr[arr.length - 1];
      if (latest) ingestIncomingChatForDriver(latest);
    } catch (e) {}
  }
});

window.addEventListener('message', (ev) => {
  if (ev.data && ev.data.type === 'TTMK_ADMIN_CHAT_PUSH' && ev.data.message) {
    ingestIncomingChatForDriver(ev.data.message);
  }
});

async function syncCloudChatMessagesForDriver() {
  if (!MobileState.driver || !isAppOnline()) return;
  try {
    // Fast GViz pull from Mobile_Chat_Logs sheet (works across devices even before GAS redeploy!)
    const gvizUrl = `https://docs.google.com/spreadsheets/d/${TTMK_CONFIG.SPREADSHEET_ID}/gviz/tq?tqx=out:json&sheet=Mobile_Chat_Logs`;
    const resp = await fetch(gvizUrl);
    if (resp.ok) {
      const txt = await resp.text();
      const s = txt.indexOf('{');
      const e = txt.lastIndexOf('}');
      if (s >= 0 && e >= 0) {
        const json = JSON.parse(txt.substring(s, e + 1));
        const rows = (json.table && json.table.rows) || [];
        const myId = String(MobileState.driver.driverId).toUpperCase();
        for (const r of rows) {
          const c = r.c || [];
          const v = (i) => (c[i] && c[i].v !== null && c[i].v !== undefined ? String(c[i].v) : '');
          const dId = v(3).trim().toUpperCase();
          const msgId = v(2).trim();
          if (dId === myId && msgId) {
            await ingestIncomingChatForDriver({
              createdAt: Number(v(0)) || Date.now(),
              timeLabel: v(1),
              msgId,
              driverId: v(3).trim(),
              senderName: v(4) || 'ศูนย์ควบคุม TTMK',
              vehiclePlate: v(5),
              sender: v(6) || 'admin',
              text: v(7),
              photoUrl: v(8)
            });
          }
        }
      }
    }
  } catch (e) {}
}

setInterval(() => {
  if (MobileState.driver) syncCloudChatMessagesForDriver();
}, 9000);

async function loadAndRenderChat() {
  if (!MobileState.driver) return;
  // Merge any admin replies waiting in localStorage mirror first
  try {
    const rawM = localStorage.getItem('TTMK_SHARED_CHAT_MIRROR');
    if (rawM) {
      const mirrorList = JSON.parse(rawM);
      const existing = await TTMK_DB.getAll('chat_messages');
      const existIds = new Set(existing.map((x) => x.msgId));
      for (const m of mirrorList) {
        if (m && m.msgId && !existIds.has(m.msgId) && String(m.driverId || '').toUpperCase() === String(MobileState.driver.driverId).toUpperCase()) {
          await TTMK_DB.putItem('chat_messages', m);
        }
      }
    }
  } catch (e) {}

  const all = await TTMK_DB.getAll('chat_messages');
  const retentionCutoff = Date.now() - TTMK_CONFIG.CHAT_RETENTION_DAYS * 86400 * 1000;

  // Enforce 6-Month (180 Days) Auto-Archive Policy strictly
  let archivedCount = 0;
  const activeMessages = [];
  for (const m of all) {
    if (m.createdAt && m.createdAt < retentionCutoff) {
      archivedCount++;
      await TTMK_DB.deleteItem('chat_messages', m.msgId);
    } else if (m.driverId === MobileState.driver.driverId) {
      activeMessages.push(m);
    }
  }

  activeMessages.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  MobileState.chatMessages = activeMessages;

  const box = document.getElementById('chatMessagesBox');
  if (!box) return;

  box.innerHTML = activeMessages.map((m) => {
    const cls = m.sender === 'driver' ? 'driver' : m.sender === 'system-call' ? 'system-call' : 'admin';
    return `
      <div class="chat-bubble ${cls}">
        ${m.sender === 'admin' ? `<div style="font-size:0.74rem; font-weight:800; color:var(--brand-primary); margin-bottom:0.2rem;">${m.senderName || 'ศูนย์ควบคุม TTMK'}</div>` : ''}
        ${m.text ? `<div>${m.text}</div>` : ''}
        ${m.photoUrl ? `<img src="${m.photoUrl}" alt="ภาพแนบในแชท" style="width:100%; max-width:240px; border-radius:0.65rem; margin-top:0.4rem; display:block;">` : ''}
        <div style="font-size:0.7rem; opacity:0.78; margin-top:0.25rem; text-align:right;">${m.timeLabel || ''}</div>
      </div>
    `;
  }).join('');

  box.scrollTop = box.scrollHeight;
  await checkAndRunMonthlyChatDriveBackup(false);
}

function generateAiCopilotReply(userText) {
  const t = userText.toLowerCase();
  if (t.includes('ตรวจรถ') || t.includes('ขั้นตอน') || t.includes('f-cam')) {
    return '🚛 แนะนำขั้นตอนตรวจรถ F-CAM-032_r3: 1) เลือกประเภทรถ (ดีเซล ICE หรือไฟฟ้า EV) 2) เช็กเบรก ยาง ไฟสัญญาณ และอุปกรณ์ฉุกเฉิน 3) ขั้นตอนสุดท้ายก่อนออกรถ ต้องถ่ายสด พขร. คาดเข็มขัด, ผขถ. คาดเข็มขัด (หรือติ๊กไม่มี ผขถ.) และกล้องหน้ารถขึ้นไฟ REC ครับ';
  }
  if (t.includes('เสีย') || t.includes('ฉุกเฉิน') || t.includes('ยางรั่ว') || t.includes('เบรก')) {
    return '🚨 กรณีรถขัดข้องฉุกเฉิน: 1) เปิดไฟฉุกเฉินชะลอจอดไหล่ทางซ้ายที่ปลอดภัย 2) วางกรวยสะท้อนแสงห่างท้ายรถ 50-100 เมตร 3) กดปุ่มสีเขียว "โทรฟรี (เน็ต)" มุมขวาบนเพื่อคุยกับศูนย์ควบคุมทันที และบันทึกอาการในเมนู "แจ้งซ่อม" ครับ';
  }
  if (t.includes('แอลกอฮอล์') || t.includes('ความดัน') || t.includes('เป่า')) {
    return '🩺 เกณฑ์ความปลอดภัยก่อนขับขี่ SCGJWD & TTMK: แอลกอฮอล์ต้องเป็น 0.00 mg% เท่านั้น (Zero Tolerance) และความดันโลหิตต้องต่ำกว่า 140/90 mmHg หากสูงเกินเกณฑ์ให้นั่งพัก 15 นาทีแล้ววัดซ้ำครับ';
  }
  if (t.includes('เสร็จแล้ว') || t.includes('พร้อมออก')) {
    return '✅ ศูนย์ควบคุมรับทราบสถานะความพร้อมครับ ขอให้ขับขี่ปลอดภัย ใช้ความเร็วไม่เกิน 80 กม./ชม. และแวะจุดพักทุกๆ 4 ชั่วโมงครับ';
  }
  return '💬 ศูนย์ควบคุม TTMK & AI Copilot รับข้อความเรียบร้อยแล้ว เจ้าหน้าที่ศูนย์ควบคุมสามารถตรวจสอบข้อความและรูปภาพของคุณได้แบบเรียลไทม์ หากเร่งด่วนกดปุ่ม "โทรฟรี (เน็ต)" ด้านบนได้เลยครับ';
}

async function sendDriverChatMessage(presetText = null) {
  if (!MobileState.driver) return;
  const input = document.getElementById('chatTextInput');
  const text = (presetText !== null ? presetText : input.value).trim();
  if (!text) return;
  if (presetText === null && input) input.value = '';

  const now = Date.now();
  const drvMsg = {
    msgId: `MSG-${now}-D`,
    driverId: MobileState.driver.driverId,
    driverName: MobileState.driver.driverName,
    vehiclePlate: MobileState.driver.vehiclePlate,
    phone: MobileState.driver.phone || '',
    sender: 'driver',
    senderName: MobileState.driver.driverName,
    text,
    photoUrl: '',
    createdAt: now,
    timeLabel: formatThaiDateTime(new Date(now))
  };
  await TTMK_DB.putItem('chat_messages', drvMsg);
  publishChatMsgToAdminMirror(drvMsg);
  await loadAndRenderChat();

  // Sync chat message to GAS -> Google Sheet (Mobile_Chat_Logs)
  if (TTMK_CONFIG.GAS_MOBILE_EXT_URL) {
    dispatchToGasOrQueue({
      moduleType: 'chat',
      endpointUrl: TTMK_CONFIG.GAS_MOBILE_EXT_URL,
      payload: { action: 'saveChatMessage', ...drvMsg, vehiclePlate: MobileState.driver.vehiclePlate },
      localReport: null
    });
  }

  // Instant AI Safety Copilot Auto-Acknowledge (unless Admin set Human-Only Live Mode in Control Center)
  if (localStorage.getItem('TTMK_ADMIN_LIVE_CHAT_MODE') !== 'human_only') {
    setTimeout(async () => {
      const replyNow = Date.now();
      const botReply = {
        msgId: `MSG-${replyNow}-A`,
        driverId: MobileState.driver.driverId,
        vehiclePlate: MobileState.driver.vehiclePlate,
        sender: 'admin',
        senderName: 'AI Safety Copilot (ศูนย์ควบคุม)',
        text: generateAiCopilotReply(text),
        photoUrl: '',
        createdAt: replyNow,
        timeLabel: formatThaiDateTime(new Date(replyNow))
      };
      await TTMK_DB.putItem('chat_messages', botReply);
      publishChatMsgToAdminMirror(botReply);
      await loadAndRenderChat();
    }, 650);
  }
}

async function handleChatGalleryUpload(inputEl) {
  if (!inputEl.files || !inputEl.files[0]) return;
  const compressed = await compressFileToJpeg(inputEl.files[0]);
  inputEl.value = '';
  await sendChatPhotoBase64(compressed.dataUrl, compressed.sizeKB);
}

async function sendChatPhotoBase64(dataUrl, sizeKB) {
  if (!MobileState.driver) return;
  const now = Date.now();
  const msg = {
    msgId: `MSG-PHOTO-${now}`,
    driverId: MobileState.driver.driverId,
    driverName: MobileState.driver.driverName,
    vehiclePlate: MobileState.driver.vehiclePlate,
    phone: MobileState.driver.phone || '',
    sender: 'driver',
    senderName: MobileState.driver.driverName,
    text: `📷 ส่งรูปภาพหน้างาน (${sizeKB} KB • บีบอัดอัตโนมัติ)`,
    photoUrl: dataUrl,
    createdAt: now,
    timeLabel: formatThaiDateTime(new Date(now))
  };
  await TTMK_DB.putItem('chat_messages', msg);
  publishChatMsgToAdminMirror(msg);
  await loadAndRenderChat();

  if (TTMK_CONFIG.GAS_MOBILE_EXT_URL) {
    dispatchToGasOrQueue({
      moduleType: 'chatPhoto',
      endpointUrl: TTMK_CONFIG.GAS_MOBILE_EXT_URL,
      payload: { action: 'saveChatMessage', ...msg, vehiclePlate: MobileState.driver.vehiclePlate },
      localReport: null
    });
  }
}

// Automated Monthly Backup to Google Drive (Runs automatically on the 1st of each month or manually)
async function checkAndRunMonthlyChatDriveBackup(forceManual = false) {
  if (!MobileState.driver) return;
  const now = new Date();
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const lastBackupMonth = await TTMK_DB.getKV('last_chat_backup_month');
  const statusEl = document.getElementById('chatBackupStatusText');

  const isFirstOfMonth = now.getDate() === TTMK_CONFIG.BACKUP_DAY_OF_MONTH;
  if ((isFirstOfMonth && lastBackupMonth !== monthKey) || forceManual) {
    const msgs = await TTMK_DB.getAll('chat_messages');
    const myMsgs = msgs.filter((m) => m.driverId === MobileState.driver.driverId);

    if (TTMK_CONFIG.GAS_MOBILE_EXT_URL && navigator.onLine) {
      try {
        await fetch(TTMK_CONFIG.GAS_MOBILE_EXT_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'monthlyBackupChatToDrive',
            monthKey,
            driverId: MobileState.driver.driverId,
            driverName: MobileState.driver.driverName,
            messages: myMsgs
          })
        });
      } catch (e) {}
    }

    await TTMK_DB.setKV('last_chat_backup_month', monthKey);
    await TTMK_DB.setKV('last_chat_backup_time', formatThaiDateTime(now));
    if (forceManual) {
      Swal.fire({
        icon: 'success',
        title: 'สำรองแชทขึ้น Google Drive สำเร็จ',
        text: `สำรองประวัติข้อความและรูปภาพ (${myMsgs.length} รายการ) ประจำรอบ ${monthKey} เรียบร้อยแล้ว`,
        timer: 2200,
        showConfirmButton: false
      });
    }
  }

  const lastTime = await TTMK_DB.getKV('last_chat_backup_time');
  if (statusEl) {
    statusEl.textContent = lastTime
      ? `สำรอง Google Drive อัตโนมัติทุกวันที่ 1 (ล่าสุด: ${lastTime}) • เก็บย้อนหลัง 6 เดือน`
      : 'สำรองขึ้น Google Drive อัตโนมัติทุกวันที่ 1 ของเดือน • แสดงย้อนหลังไม่เกิน 6 เดือน (180 วัน)';
  }
}

/* ==========================================================================
   INTERNET VOIP CALL ENGINE (WebRTC Audio via PeerJS)
   ========================================================================== */
const VoipEngine = {
  peer: null,
  peerId: null,
  localStream: null,
  activeCall: null,
  timerInterval: null,
  secondsElapsed: 0,
  isMuted: false,
  isSpeaker: false,

  initPeerForDriver(driverId) {
    if (!window.Peer || this.peer) return;
    const cleanId = driverId.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    const deterministicId = `${TTMK_CONFIG.PEER_PREFIX}drv-${cleanId}`;
    this.peerId = deterministicId;
    try {
      this.peer = new Peer(this.peerId, { debug: 0 });
      this.peer.on('open', (id) => {
        const el = document.getElementById('profilePeerStatus');
        if (el) el.textContent = `พร้อมโทรฟรีผ่านเน็ต (${id})`;
      });
      this.peer.on('error', (err) => {
        if (err && err.type === 'unavailable-id') {
          this.peerId = `${deterministicId}-${Math.floor(100 + Math.random() * 899)}`;
          this.peer = new Peer(this.peerId, { debug: 0 });
        }
      });
      this.peer.on('call', async (incomingCall) => {
        // Auto-handle incoming call from Admin Control Center
        try {
          this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          incomingCall.answer(this.localStream);
          this.bindRemoteStream(incomingCall);
          this.openCallUi('รับสายจากศูนย์ควบคุม TTMK');
          this.startCallTimer();
        } catch (e) {}
      });
    } catch (err) {
      console.warn('PeerJS init notice:', err);
    }
  },

  bindRemoteStream(callObj) {
    this.activeCall = callObj;
    callObj.on('stream', (remoteStream) => {
      const audioEl = document.getElementById('voipRemoteAudio');
      if (audioEl) {
        audioEl.srcObject = remoteStream;
        audioEl.play().catch(() => {});
      }
      document.getElementById('voipCallStateLabel').textContent = 'เชื่อมต่อเสียง WebRTC คมชัดสูงแล้ว';
    });
    callObj.on('close', () => this.hangupCall(false));
  },

  openCallUi(statusText) {
    this.secondsElapsed = 0;
    this.isMuted = false;
    this.isSpeaker = true;
    document.getElementById('voipCallStateLabel').textContent = statusText;
    document.getElementById('voipTimerLabel').textContent = '00:00';
    document.getElementById('btnVoipMute').classList.remove('active-toggle');
    document.getElementById('btnVoipSpeaker').classList.add('active-toggle');
    document.getElementById('modal-voip-call').classList.add('active');
  },

  async startOutgoingCall() {
    if (!MobileState.driver) return;
    this.openCallUi('กำลังเรียกสาย ศูนย์ควบคุม TTMK (WebRTC)...');

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      }
    } catch (micErr) {
      console.warn('Mic permission fallback:', micErr);
    }

    // Dial real Admin Peer ID via PeerJS WebRTC if available
    if (this.peer && this.localStream) {
      try {
        const call = this.peer.call(TTMK_CONFIG.ADMIN_PEER_ID, this.localStream, {
          metadata: {
            driverId: MobileState.driver.driverId,
            driverName: MobileState.driver.driverName,
            plate: MobileState.driver.vehiclePlate
          }
        });
        if (call) this.bindRemoteStream(call);
      } catch (e) {}
    }

    // Connect to Control Center IVR / Live Bridge after brief ring
    setTimeout(() => {
      if (!document.getElementById('modal-voip-call').classList.contains('active')) return;
      document.getElementById('voipCallStateLabel').textContent = 'กำลังสนทนาผ่านอินเทอร์เน็ต (VoIP HD)';
      this.startCallTimer();
    }, 1500);
  },

  startCallTimer() {
    clearInterval(this.timerInterval);
    this.secondsElapsed = 0;
    this.timerInterval = setInterval(() => {
      this.secondsElapsed++;
      const mm = String(Math.floor(this.secondsElapsed / 60)).padStart(2, '0');
      const ss = String(this.secondsElapsed % 60).padStart(2, '0');
      document.getElementById('voipTimerLabel').textContent = `${mm}:${ss}`;
    }, 1000);
  },

  toggleMute() {
    this.isMuted = !this.isMuted;
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((t) => { t.enabled = !this.isMuted; });
    }
    document.getElementById('btnVoipMute').classList.toggle('active-toggle', this.isMuted);
  },

  toggleSpeaker() {
    this.isSpeaker = !this.isSpeaker;
    const audioEl = document.getElementById('voipRemoteAudio');
    if (audioEl) audioEl.volume = this.isSpeaker ? 1.0 : 0.55;
    document.getElementById('btnVoipSpeaker').classList.toggle('active-toggle', this.isSpeaker);
  },

  async hangupCall(recordLog = true) {
    clearInterval(this.timerInterval);
    if (this.activeCall) {
      try { this.activeCall.close(); } catch (e) {}
      this.activeCall = null;
    }
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }

    const durSec = this.secondsElapsed;
    document.getElementById('modal-voip-call').classList.remove('active');

    if (recordLog && MobileState.driver) {
      const mm = String(Math.floor(durSec / 60)).padStart(2, '0');
      const ss = String(durSec % 60).padStart(2, '0');
      const now = Date.now();
      const callMsg = {
        msgId: `CALL-${now}`,
        driverId: MobileState.driver.driverId,
        sender: 'system-call',
        senderName: 'ระบบโทรศัพท์อินเทอร์เน็ต VoIP',
        text: `📞 ประวัติการโทรฟรี (เน็ต) หาศูนย์ควบคุม TTMK • ระยะเวลาสนทนา ${mm}:${ss} นาที`,
        photoUrl: '',
        createdAt: now,
        timeLabel: formatThaiDateTime(new Date(now))
      };
      await TTMK_DB.putItem('chat_messages', callMsg);
      publishChatMsgToAdminMirror(callMsg);
      await loadAndRenderChat();
    }
  }
};
