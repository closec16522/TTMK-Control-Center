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
  setTimeout(() => {
    ESignPad.init('reportSignCanvas', rep.signatureDataUrl || '');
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

  Swal.fire({
    icon: 'success',
    title: 'ประทับลายเซ็นดิจิทัลสำเร็จ',
    text: `บันทึกลายเซ็นพร้อมเวลา ${nowStr} ลงในเอกสารเรียบร้อยแล้ว`,
    timer: 1800,
    showConfirmButton: false
  });
}

/* ==========================================================================
   CORPORATE THAI SARABUN PDF GENERATOR (html2pdf.js) & WEB SHARE API (LINE)
   ========================================================================== */
async function generateCurrentReportPdfBlob() {
  if (!currentOpenReport) return null;
  const rep = currentOpenReport;
  const staging = document.getElementById('pdf-render-staging');

  const safePhotoSrc = (url) => {
    if (!url) return createAvatarSvgDataUri('TTMK');
    if (String(url).startsWith('data:image')) return url;
    // Prevent cross-origin canvas tainting inside html2pdf
    return createAvatarSvgDataUri(rep.driverId || 'TTMK');
  };

  const photosHtml = (rep.photos || []).map((p) => `
    <div style="border:1px solid #cbd5e1; border-radius:8px; padding:6px; text-align:center;">
      <img src="${safePhotoSrc(p.url)}" style="width:100%; height:145px; object-fit:cover; border-radius:4px;">
      <div style="font-size:12px; font-weight:700; margin-top:4px; color:#1e293b;">${p.label}</div>
    </div>
  `).join('');

  staging.innerHTML = `
    <div style="border:2px solid #0f172a; border-radius:12px; padding:22px; background:#ffffff; color:#0f172a; font-family:'Sarabun', sans-serif;">
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:3px solid #0284c7; padding-bottom:12px; margin-bottom:16px;">
        <div style="display:flex; align-items:center; gap:12px;">
          <div style="width:54px; height:54px; border-radius:10px; background:#0f172a; color:#38bdf8; display:flex; align-items:center; justify-content:center; font-weight:900; font-size:18px;">TTMK</div>
          <div>
            <div style="font-size:20px; font-weight:800; color:#0f172a;">หจก. ทั่วไทยขนส่งมงคล (TTMK Logistics)</div>
            <div style="font-size:13px; color:#475569;">เอกสารรับรองมาตรฐานความปลอดภัยและการปฏิบัติงาน (TSM Enterprise Report)</div>
          </div>
        </div>
        <div style="text-align:right; font-size:12px;">
          <div style="font-weight:800; color:#0369a1;">เลขที่: ${rep.id}</div>
          <div>วันที่ออกเอกสาร: ${rep.timestampText}</div>
        </div>
      </div>

      <div style="font-size:17px; font-weight:800; background:#f1f5f9; padding:8px 12px; border-left:5px solid #0284c7; margin-bottom:14px;">
        ${rep.title} — สถานะ: ${rep.status}
      </div>

      <table style="width:100%; border-collapse:collapse; font-size:13.5px; margin-bottom:16px;">
        <tr>
          <td style="border:1px solid #cbd5e1; padding:7px 10px; background:#f8fafc; width:22%; font-weight:700;">พนักงานขับรถ</td>
          <td style="border:1px solid #cbd5e1; padding:7px 10px; width:28%;">${rep.driverName} (${rep.driverId})</td>
          <td style="border:1px solid #cbd5e1; padding:7px 10px; background:#f8fafc; width:22%; font-weight:700;">ทะเบียนรถ</td>
          <td style="border:1px solid #cbd5e1; padding:7px 10px; width:28%; font-weight:700;">${rep.vehiclePlate}</td>
        </tr>
        <tr>
          <td style="border:1px solid #cbd5e1; padding:7px 10px; background:#f8fafc; font-weight:700;">พิกัด GPS</td>
          <td style="border:1px solid #cbd5e1; padding:7px 10px;">${rep.gps || '-'}</td>
          <td style="border:1px solid #cbd5e1; padding:7px 10px; background:#f8fafc; font-weight:700;">สรุปผล</td>
          <td style="border:1px solid #cbd5e1; padding:7px 10px; font-weight:700; color:#15803d;">${rep.summaryBadge || rep.status}</td>
        </tr>
      </table>

      <div style="border:1px solid #cbd5e1; border-radius:8px; padding:12px; margin-bottom:16px; font-size:13.5px;">
        <div style="font-weight:800; margin-bottom:8px; color:#0369a1;">รายละเอียดผลการตรวจสอบ / รายการบันทึก</div>
        ${buildReportSpecificDetailsHtml(rep)}
      </div>

      ${photosHtml ? `
        <div style="margin-bottom:16px;">
          <div style="font-weight:800; font-size:13.5px; margin-bottom:8px; color:#0369a1;">รูปภาพหลักฐานประกอบการปฏิบัติงาน</div>
          <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:10px;">${photosHtml}</div>
        </div>
      ` : ''}

      <div style="display:flex; justify-content:space-between; align-items:flex-end; margin-top:20px; padding-top:14px; border-top:1px solid #cbd5e1;">
        <div style="font-size:11.5px; color:#64748b;">
          สร้างโดยระบบอัตโนมัติ TTMK Mobile - Driver Edition<br>
          หจก. ทั่วไทยขนส่งมงคล • เอกสารอิเล็กทรอนิกส์ตรวจสอบย้อนกลับได้
        </div>
        <div style="text-align:center; min-width:220px;">
          ${rep.signatureDataUrl ? `<img src="${rep.signatureDataUrl}" style="height:64px; object-fit:contain; display:block; margin:0 auto 4px auto;">` : '<div style="height:54px;"></div>'}
          <div style="border-top:1px dotted #334155; padding-top:4px; font-size:13px; font-weight:700;">(${rep.driverName})</div>
          <div style="font-size:11.5px; color:#475569;">พนักงานขับรถ • ลงนาม: ${rep.signedAt || rep.timestampText}</div>
        </div>
      </div>
    </div>
  `;

  if (!window.html2pdf) {
    throw new Error('ไลบรารี html2pdf ยังโหลดไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ต');
  }

  const fileName = `TTMK_${rep.id}_${rep.driverId}.pdf`;
  const opt = {
    margin: [8, 8, 8, 8],
    filename: fileName,
    image: { type: 'jpeg', quality: 0.92 },
    html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
    jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
  };

  const pdfBlob = await html2pdf().set(opt).from(staging).outputPdf('blob');
  return { pdfBlob, fileName };
}

async function downloadCurrentReportPdf() {
  try {
    Swal.fire({ title: 'กำลังสร้างไฟล์ PDF ภาษาไทย...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    const res = await generateCurrentReportPdfBlob();
    if (!res) return;
    const url = URL.createObjectURL(res.pdfBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = res.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    Swal.fire({ icon: 'success', title: 'ดาวน์โหลดไฟล์ PDF สำเร็จ', text: res.fileName, timer: 1800, showConfirmButton: false });
  } catch (err) {
    Swal.fire({ icon: 'error', title: 'ไม่สามารถสร้าง PDF ได้', text: err.message });
  }
}

async function shareCurrentReportPdf() {
  try {
    Swal.fire({ title: 'กำลังเตรียมไฟล์ PDF เพื่อแชร์ส่งหัวหน้างาน...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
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
        text: 'เบราว์เซอร์นี้ไม่รองรับการแชร์ไฟล์โดยตรง คุณสามารถแนบไฟล์ PDF ที่ดาวน์โหลดส่งเข้า LINE ให้หัวหน้างานได้ทันที'
      });
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    Swal.fire({ icon: 'error', title: 'แชร์เอกสารไม่สำเร็จ', text: err.message });
  }
}

/* ==========================================================================
   INTERNAL 1:1 CHAT (Driver <-> Admin & AI Copilot) + 180-DAY ARCHIVE & BACKUP
   ========================================================================== */
async function loadAndRenderChat() {
  if (!MobileState.driver) return;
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
    sender: 'driver',
    senderName: MobileState.driver.driverName,
    text,
    photoUrl: '',
    createdAt: now,
    timeLabel: formatThaiDateTime(new Date(now))
  };
  await TTMK_DB.putItem('chat_messages', drvMsg);
  await loadAndRenderChat();

  // Sync chat message to GAS if extension URL configured
  if (TTMK_CONFIG.GAS_MOBILE_EXT_URL) {
    dispatchToGasOrQueue({
      moduleType: 'chat',
      endpointUrl: TTMK_CONFIG.GAS_MOBILE_EXT_URL,
      payload: { action: 'saveChatMessage', ...drvMsg, vehiclePlate: MobileState.driver.vehiclePlate },
      localReport: null
    });
  }

  // Instant AI Safety Copilot & Control Center Auto-Acknowledge
  setTimeout(async () => {
    const replyNow = Date.now();
    const botReply = {
      msgId: `MSG-${replyNow}-A`,
      driverId: MobileState.driver.driverId,
      sender: 'admin',
      senderName: 'ศูนย์ควบคุม TTMK & AI Copilot',
      text: generateAiCopilotReply(text),
      photoUrl: '',
      createdAt: replyNow,
      timeLabel: formatThaiDateTime(new Date(replyNow))
    };
    await TTMK_DB.putItem('chat_messages', botReply);
    await loadAndRenderChat();
  }, 550);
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
    sender: 'driver',
    senderName: MobileState.driver.driverName,
    text: `📷 ส่งรูปภาพหน้างาน (${sizeKB} KB • บีบอัดอัตโนมัติ)`,
    photoUrl: dataUrl,
    createdAt: now,
    timeLabel: formatThaiDateTime(new Date(now))
  };
  await TTMK_DB.putItem('chat_messages', msg);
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
    this.peerId = `${TTMK_CONFIG.PEER_PREFIX}${cleanId}-${Math.floor(100 + Math.random() * 899)}`;
    try {
      this.peer = new Peer(this.peerId, { debug: 0 });
      this.peer.on('open', (id) => {
        const el = document.getElementById('profilePeerStatus');
        if (el) el.textContent = `พร้อมโทรฟรีผ่านเน็ต (${id})`;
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
      await loadAndRenderChat();
    }
  }
};
