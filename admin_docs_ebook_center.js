/**
 * =========================================================================
 * TTMK Enterprise Control Center — Policy Documents, Safety E-Book Uploader
 * & Driver / Assistant (ผขถ.) Digital Signature Acknowledgment Matrix
 * =========================================================================
 */
(function () {
  'use strict';

  const SPREADSHEET_ID = '1JM-i8_nrGR7-VDEY82QZ5l5JMJTIBOIsuqOSQSrcD3Y';
  const GAS_URL =
    (window.CONFIG && window.CONFIG.GAS_URL) ||
    'https://script.google.com/macros/s/AKfycbxbyJ1yWNodowMh-OLxqBuFvH-Pk-TLwg7dRv_lwT7bbTJBu5MH_lhqxE3KwJ7lDH407g/exec';

  const DEFAULT_DOCS = [
    {
      docId: 'POL-2026-001',
      docType: 'policy',
      title: 'ประกาศนโยบายความปลอดภัย Zero Tolerance (แอลกอฮอล์ 0.00 mg%) และการคาดเข็มขัดนิรภัย',
      category: 'นโยบายบังคับ',
      publishedAt: '01/11/2569',
      attachmentUrl: '',
      content: [
        '1. พนักงานขับรถ (พขร.) ทุกคันต้องตรวจวัดระดับแอลกอฮอล์ก่อนปฏิบัติงานทุกเที่ยว ค่าที่วัดได้ต้องเป็น 0.00 mg% เท่านั้น และความดันโลหิตต้องต่ำกว่า 140/90 mmHg',
        '2. ทั้งพนักงานขับรถ (พขร.) และพนักงานท้ายรถ (ผขถ.) ต้องคาดเข็มขัดนิรภัยตลอดเวลาที่รถเคลื่อนตัว พร้อมถ่ายภาพยืนยันในระบบก่อนออกรถ',
        '3. กล้องบันทึกภาพหน้ารถ (Dashcam) ต้องเปิดทำงานขึ้นไฟสถานะ REC ตลอดเส้นทาง ห้ามถอดปลั๊กหรือบดบังหน้าเลนส์โดยเด็ดขาด'
      ]
    },
    {
      docId: 'POL-2026-002',
      docType: 'policy',
      title: 'ระเบียบจำกัดความเร็วรถบรรทุก 6 ล้อ (ไม่เกิน 80 กม./ชม.) และการแวะพักทุก 4 ชั่วโมง',
      category: 'ข้อบังคับการเดินรถ',
      publishedAt: '15/11/2569',
      attachmentUrl: '',
      content: [
        '1. ห้ามใช้ความเร็วเกิน 80 กม./ชม. บนทางหลวงทั่วไป และชะลอความเร็วในเขตชุมชนหรือขณะฝนตกถนนลื่น',
        '2. ตามกฎหมายขนส่ง ห้ามขับรถติดต่อกันเกิน 4 ชั่วโมง ต้องจอดพักในจุดพักรถที่ปลอดภัยอย่างน้อย 30 นาทีก่อนขับต่อ',
        '3. ก่อนลงจากรถหรือเปิดตู้สินค้า ต้องดึงเบรคมือ หนุนหมอนรองล้อ 2 จุด และตั้งกรวยสะท้อนแสงทุกครั้ง'
      ]
    },
    {
      docId: 'EBK-2026-001',
      docType: 'ebook',
      title: 'คู่มือมาตรฐานความปลอดภัย SCGJWD & การตรวจรถ F-CAM-032_r3',
      category: 'คู่มือหลัก พขร.',
      publishedAt: '01/11/2569',
      attachmentUrl: '',
      pages: [
        { pageTitle: 'บทที่ 1: มาตรฐานการแต่งกายและอุปกรณ์ประจำตัว (หมวด C)', body: '• สวมเครื่องแบบบริษัท SCGJWD / TTMK ให้เรียบร้อย\n• สวมรองเท้าเซฟตี้หัวเหล็กตลอดเวลา\n• พกบัตรพนักงานและใบอนุญาตขับขี่ชนิดที่ 2 ขึ้นไป' },
        { pageTitle: 'บทที่ 2: การตรวจเช็กรถ 6 ล้อก่อนออกเดินทาง 27 ข้อ', body: '• หมวด A (ข้อ 1-9): เบรค ยาง 6 เส้น กระจก ไฟสัญญาณ และแตร\n• หมวด B (ข้อ 10-17): หมอนรองล้อ 2 อัน กรวยสะท้อนแสง 2 อัน ถังดับเพลิง 10 ปอนด์' },
        { pageTitle: 'บทที่ 3: ขั้นตอนรับมือเหตุฉุกเฉินและรถเสียกลางทาง', body: '1. เปิดไฟฉุกเฉินและจอดไหล่ทางซ้าย\n2. วางกรวยสะท้อนแสงระยะ 50-100 เมตร\n3. กดโทรฟรี (เน็ต) ในแอปแจ้งศูนย์ควบคุม' }
      ]
    },
    {
      docId: 'EBK-2026-002',
      docType: 'ebook',
      title: 'คู่มือการขับขี่และดูแลรักษารถบรรทุกไฟฟ้า 6 ล้อ (EV 100%)',
      category: 'คู่มือรถไฟฟ้า EV',
      publishedAt: '10/11/2569',
      attachmentUrl: '',
      pages: [
        { pageTitle: 'หน้า 1: การตรวจเช็กระบบแรงดันสูง (High Voltage) ก่อนออกรถ', body: '• ตรวจระดับแบตเตอรี่ (SoC %) สำรองไม่ต่ำกว่า 20%\n• ก้มตรวจเคสแบตเตอรี่ใต้ท้องรถและสายไฟแรงสูงสีส้ม' },
        { pageTitle: 'หน้า 2: เทคนิคการใช้ Regenerative Braking', body: '• ถอนคันเร่งล่วงหน้าอย่างนุ่มนวลเพื่อชาร์จไฟกลับเข้าแบตเตอรี่\n• ขณะเสียบหัวชาร์จ CCS2 ต้องดับระบบขับเคลื่อนและดึงเบรคมือทุกครั้ง' }
      ]
    }
  ];

  const DocsAdminState = {
    subTab: 'tracking', // 'tracking' | 'policies' | 'ebooks'
    selectedDocIdForMatrix: 'POL-2026-001',
    docs: [],
    acks: [],
    tempAttachmentBase64: '',
    tempAttachmentFileName: ''
  };

  const docsBus = typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('TTMK_DOCS_SYNC_BUS')
    : null;

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function loadLocalDocsAndAcks() {
    try {
      const raw = localStorage.getItem('TTMK_SHARED_DOCS_CATALOG');
      const custom = raw ? JSON.parse(raw) : [];
      const map = new Map();
      DEFAULT_DOCS.forEach((d) => map.set(d.docId, d));
      custom.forEach((d) => {
        if (d && d.docId) {
          if (d.deleted) map.delete(d.docId);
          else map.set(d.docId, d);
        }
      });
      DocsAdminState.docs = Array.from(map.values());
    } catch (e) {
      DocsAdminState.docs = DEFAULT_DOCS.slice();
    }

    try {
      const rawA = localStorage.getItem('TTMK_SHARED_DOC_ACKS');
      DocsAdminState.acks = rawA ? JSON.parse(rawA) : [];
    } catch (e) {
      DocsAdminState.acks = [];
    }
  }

  async function syncDocsAndAcksFromCloud() {
    loadLocalDocsAndAcks();
    try {
      const gviz = async (sheet) => {
        const r = await fetch(`https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheet)}`);
        if (!r.ok) return [];
        const t = await r.text();
        const s = t.indexOf('{');
        const e = t.lastIndexOf('}');
        if (s < 0 || e < 0) return [];
        return (JSON.parse(t.slice(s, e + 1)).table?.rows) || [];
      };

      const docRows = await gviz('Company_Documents');
      if (docRows.length > 0) {
        const map = new Map();
        DocsAdminState.docs.forEach((d) => map.set(d.docId, d));
        docRows.forEach((r) => {
          const c = r.c || [];
          const v = (i) => (c[i] && c[i].v !== null && c[i].v !== undefined ? String(c[i].v) : '');
          const docId = v(0).trim();
          if (!docId || docId.toLowerCase() === 'doc_id') return;
          let parsed = [];
          try { parsed = JSON.parse(v(5) || '[]'); } catch (e) { parsed = [v(5)]; }
          const docType = v(1).trim() || 'policy';
          if (v(7) === 'DELETED') {
            map.delete(docId);
          } else {
            map.set(docId, {
              docId,
              docType,
              title: v(2),
              category: v(3),
              publishedAt: v(4),
              content: docType === 'policy' ? (Array.isArray(parsed) ? parsed : [String(parsed)]) : [],
              pages: docType === 'ebook' ? (Array.isArray(parsed) ? parsed : [{ pageTitle: v(2), body: String(parsed) }]) : [],
              attachmentUrl: v(6) || ''
            });
          }
        });
        DocsAdminState.docs = Array.from(map.values());
        localStorage.setItem('TTMK_SHARED_DOCS_CATALOG', JSON.stringify(DocsAdminState.docs));
      }

      const ackRows = await gviz('Document_Acknowledgments');
      if (ackRows.length > 0) {
        const byKey = new Map();
        DocsAdminState.acks.forEach((a) => byKey.set(`${a.docId}|${String(a.driverId).toUpperCase()}`, a));
        ackRows.forEach((r) => {
          const c = r.c || [];
          const v = (i) => (c[i] && c[i].v !== null && c[i].v !== undefined ? String(c[i].v) : '');
          const docId = v(1).trim();
          const drvId = v(2).trim().toUpperCase();
          if (!docId || !drvId || docId.toLowerCase() === 'doc_id') return;
          byKey.set(`${docId}|${drvId}`, {
            ackId: v(0),
            docId,
            driverId: drvId,
            driverName: v(3),
            vehiclePlate: v(4),
            acknowledgedAt: v(5),
            driverSignatureDataUrl: v(6),
            hasAssistant: v(7) === 'YES',
            assistantName: v(8),
            assistantSignatureDataUrl: v(9)
          });
        });
        DocsAdminState.acks = Array.from(byKey.values());
        localStorage.setItem('TTMK_SHARED_DOC_ACKS', JSON.stringify(DocsAdminState.acks));
      }
    } catch (e) {}
    renderAdminDocsWorkspace();
  }

  if (docsBus) {
    docsBus.onmessage = () => {
      loadLocalDocsAndAcks();
      renderAdminDocsWorkspace();
    };
  }
  window.addEventListener('message', (ev) => {
    if (ev.data && ev.data.type === 'TTMK_DOC_ACK_EVENT') {
      loadLocalDocsAndAcks();
      renderAdminDocsWorkspace();
    }
  });
  window.addEventListener('storage', (ev) => {
    if (ev.key === 'TTMK_SHARED_DOC_ACKS' || ev.key === 'TTMK_SHARED_DOCS_CATALOG') {
      loadLocalDocsAndAcks();
      renderAdminDocsWorkspace();
    }
  });

  window.switchAdminDocsSubTab = function (sub) {
    DocsAdminState.subTab = sub;
    DocsAdminState.tempAttachmentBase64 = '';
    DocsAdminState.tempAttachmentFileName = '';
    renderAdminDocsWorkspace();
  };

  window.selectDocForAdminMatrix = function (docId) {
    DocsAdminState.selectedDocIdForMatrix = docId;
    renderAdminDocsWorkspace();
  };

  window.handleAdminDocFileSelect = function (inputEl) {
    if (!inputEl.files || !inputEl.files[0]) return;
    const file = inputEl.files[0];
    DocsAdminState.tempAttachmentFileName = file.name;
    const reader = new FileReader();
    reader.onload = (ev) => {
      DocsAdminState.tempAttachmentBase64 = ev.target.result;
      const lbl = document.getElementById('adminDocFileSelectedLabel');
      if (lbl) lbl.textContent = `แนบไฟล์พร้อมอัปโหลด: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
    };
    reader.readAsDataURL(file);
  };

  window.publishNewAdminDocument = async function (docType) {
    const title = document.getElementById('adminNewDocTitle')?.value.trim();
    const category = document.getElementById('adminNewDocCategory')?.value.trim() || (docType === 'ebook' ? 'คู่มือความปลอดภัย' : 'ประกาศบริษัท');
    const rawBody = document.getElementById('adminNewDocBody')?.value.trim() || '';
    const externalUrl = document.getElementById('adminNewDocExternalUrl')?.value.trim() || '';

    if (!title || !rawBody) {
      Swal.fire('กรุณากรอกหัวข้อและเนื้อหาเอกสารให้ครบถ้วน', '', 'warning');
      return;
    }

    const now = new Date();
    const pubDate = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear() + 543}`;
    const docId = `${docType === 'ebook' ? 'EBK' : 'POL'}-${now.getFullYear()}-${Math.floor(100 + Math.random() * 899)}`;

    let newDoc;
    if (docType === 'policy') {
      const paragraphs = rawBody.split(/\n+/).map((x) => x.trim()).filter(Boolean);
      newDoc = {
        docId,
        docType: 'policy',
        title,
        category,
        publishedAt: pubDate,
        content: paragraphs,
        attachmentUrl: externalUrl || DocsAdminState.tempAttachmentBase64 || ''
      };
    } else {
      // Split E-Book pages by '---' separator or double newline sections
      const rawPages = rawBody.includes('---') ? rawBody.split('---') : rawBody.split(/\n\s*\n/);
      const pages = rawPages.map((chunk, idx) => {
        const lines = chunk.trim().split('\n');
        const hasHeader = lines.length > 1 && lines[0].length < 85;
        return {
          pageTitle: hasHeader ? lines[0].trim() : `หน้าที่ ${idx + 1}: ${title}`,
          body: (hasHeader ? lines.slice(1).join('\n') : chunk).trim()
        };
      }).filter((p) => p.body || p.pageTitle);

      newDoc = {
        docId,
        docType: 'ebook',
        title,
        category,
        publishedAt: pubDate,
        pages,
        attachmentUrl: externalUrl || DocsAdminState.tempAttachmentBase64 || ''
      };
    }

    Swal.fire({ title: 'กำลังเผยแพร่เอกสารไปยังแอปมือถือ พขร. ทุกคน...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    // Upload to Google Sheets + Google Drive via GAS ONLY if deployed GAS supports extV2 (prevents fallback into Alcohol_Logs)
    try {
      if (window.__ttmkGasExtV2Ok === undefined) {
        const pr = await fetch(`${GAS_URL}?action=listChat&driverId=CAP_PROBE`);
        const pj = pr.ok ? await pr.json() : null;
        window.__ttmkGasExtV2Ok = Boolean(pj && Array.isArray(pj.messages));
      }
      if (window.__ttmkGasExtV2Ok) {
        const resp = await fetch(GAS_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'saveCompanyDoc',
            ...newDoc,
            attachmentBase64: DocsAdminState.tempAttachmentBase64 || '',
            attachmentFileName: DocsAdminState.tempAttachmentFileName || ''
          })
        });
        const rj = await resp.json();
        if (rj && rj.attachmentUrl) newDoc.attachmentUrl = rj.attachmentUrl;
      }
    } catch (e) {}

    DocsAdminState.docs.unshift(newDoc);
    localStorage.setItem('TTMK_SHARED_DOCS_CATALOG', JSON.stringify(DocsAdminState.docs));
    if (docsBus) {
      try { docsBus.postMessage({ type: 'DOCS_UPDATED' }); } catch (e) {}
    }

    DocsAdminState.tempAttachmentBase64 = '';
    DocsAdminState.tempAttachmentFileName = '';
    if (docType === 'policy') {
      DocsAdminState.selectedDocIdForMatrix = docId;
      DocsAdminState.subTab = 'tracking';
    }
    renderAdminDocsWorkspace();

    Swal.fire({
      icon: 'success',
      title: docType === 'ebook' ? 'อัปโหลดคู่มือ E-Book สำเร็จ!' : 'ประกาศเอกสารให้ พขร. เซ็นรับทราบสำเร็จ!',
      text: 'เอกสารไปแสดงในแอปมือถือ TTMK Mobile ของคนขับทุกคนทันที',
      timer: 2000,
      showConfirmButton: false
    });
  };

  window.deleteAdminPublishedDoc = async function (docId) {
    const res = await Swal.fire({
      icon: 'warning',
      title: 'ลบเอกสารนี้ออกจากแอป?',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      confirmButtonText: 'ลบเอกสาร',
      cancelButtonText: 'ยกเลิก'
    });
    if (!res.isConfirmed) return;

    const raw = JSON.parse(localStorage.getItem('TTMK_SHARED_DOCS_CATALOG') || '[]').filter((d) => d.docId !== docId);
    raw.push({ docId, deleted: true });
    localStorage.setItem('TTMK_SHARED_DOCS_CATALOG', JSON.stringify(raw));
    loadLocalDocsAndAcks();
    renderAdminDocsWorkspace();

    if (window.__ttmkGasExtV2Ok) {
      fetch(GAS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'deleteCompanyDoc', docId })
      }).catch(() => {});
    }
  };

  window.previewSignatureModal = function (driverName, drvSig, assistantName, astSig) {
    Swal.fire({
      title: `หลักฐานลายมือชื่อรับทราบ (${driverName})`,
      html: `
        <div class="space-y-3 text-xs text-left">
          <div class="p-3 rounded-xl border border-slate-200 bg-slate-50 text-center">
            <div class="font-bold text-slate-700 mb-1">1. ลายมือชื่อ พนักงานขับรถ (พขร.): ${esc(driverName)}</div>
            ${drvSig ? `<img src="${esc(drvSig)}" class="mx-auto max-h-28 border border-slate-300 bg-white rounded-lg p-1">` : '-'}
          </div>
          ${assistantName && assistantName !== '-' ? `
            <div class="p-3 rounded-xl border border-purple-300 bg-purple-50 text-center">
              <div class="font-bold text-purple-800 mb-1">2. ลายมือชื่อ พนักงานท้ายรถ (ผขถ.): ${esc(assistantName)}</div>
              ${astSig ? `<img src="${esc(astSig)}" class="mx-auto max-h-28 border border-purple-300 bg-white rounded-lg p-1">` : '-'}
            </div>
          ` : '<div class="text-center text-slate-400">เที่ยวรถคันนี้ไม่มี ผขถ. ร่วมลงนาม</div>'}
        </div>
      `,
      confirmButtonText: 'ปิดหน้าต่าง'
    });
  };

  function renderAdminDocsWorkspace() {
    const mount = document.getElementById('adminDocsEbookMount');
    if (!mount) return;

    const policies = DocsAdminState.docs.filter((d) => d.docType === 'policy');
    const ebooks = DocsAdminState.docs.filter((d) => d.docType === 'ebook');
    if (!policies.some((p) => p.docId === DocsAdminState.selectedDocIdForMatrix) && policies[0]) {
      DocsAdminState.selectedDocIdForMatrix = policies[0].docId;
    }

    mount.innerHTML = `
      <!-- Top Sub-Navigation Bar -->
      <div class="glass-panel p-3 mb-4 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap gap-2">
          <button type="button" onclick="switchAdminDocsSubTab('tracking')"
                  class="px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 ${DocsAdminState.subTab === 'tracking' ? 'bg-purple-600 text-white shadow' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'}">
            <i class="fa-solid fa-clipboard-user"></i> 1. ตรวจสอบสถานะเซ็นรับทราบ (พขร. & ผขถ.)
          </button>
          <button type="button" onclick="switchAdminDocsSubTab('policies')"
                  class="px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 ${DocsAdminState.subTab === 'policies' ? 'bg-blue-600 text-white shadow' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'}">
            <i class="fa-solid fa-file-circle-plus"></i> 2. อัปโหลดประกาศ / นโยบาย (${policies.length})
          </button>
          <button type="button" onclick="switchAdminDocsSubTab('ebooks')"
                  class="px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 ${DocsAdminState.subTab === 'ebooks' ? 'bg-teal-600 text-white shadow' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'}">
            <i class="fa-solid fa-book-medical"></i> 3. อัปโหลดคู่มือความปลอดภัย E-Book (${ebooks.length})
          </button>
        </div>

        <button type="button" onclick="window.__TTMK_SYNC_DOCS_ADMIN__()"
                class="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold border border-slate-300 dark:border-slate-700">
          <i class="fa-solid fa-rotate text-purple-600 mr-1"></i> ซิงก์ข้อมูลการเซ็นล่าสุด
        </button>
      </div>

      ${DocsAdminState.subTab === 'tracking'
        ? renderSignTrackingMatrixHtml(policies)
        : DocsAdminState.subTab === 'policies'
          ? renderUploaderPanelHtml('policy', policies)
          : renderUploaderPanelHtml('ebook', ebooks)}
    `;
  }

  function renderSignTrackingMatrixHtml(policies) {
    const selectedDoc = policies.find((p) => p.docId === DocsAdminState.selectedDocIdForMatrix) || policies[0];
    const drivers = (window.appState && Array.isArray(window.appState.drivers)) ? window.appState.drivers : [];

    if (!selectedDoc) {
      return '<div class="glass-panel p-8 text-center text-slate-400">ยังไม่มีเอกสารประกาศ กรุณากดแท็บ "2. อัปโหลดประกาศ / นโยบาย" เพื่อเพิ่มเอกสาร</div>';
    }

    const acksForDoc = DocsAdminState.acks.filter((a) => a.docId === selectedDoc.docId);
    const ackByDrv = {};
    acksForDoc.forEach((a) => { ackByDrv[String(a.driverId).toUpperCase()] = a; });

    const signedDriversCount = drivers.filter((d) => Boolean(ackByDrv[String(d.driverId).toUpperCase()])).length;
    const assistantSignedCount = acksForDoc.filter((a) => a.hasAssistant).length;
    const pendingCount = Math.max(0, drivers.length - signedDriversCount);

    return `
      <div class="space-y-4">
        <!-- Document Selector + KPI Strip -->
        <div class="glass-panel p-4 border border-slate-200 dark:border-slate-800 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex-1 min-w-[260px]">
              <label class="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1">เลือกหัวข้อเอกสารนโยบายที่ต้องการตรวจสอบการเซ็นรับทราบ:</label>
              <select onchange="selectDocForAdminMatrix(this.value)"
                      class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-bold text-xs">
                ${policies.map((p) => `<option value="${esc(p.docId)}" ${p.docId === selectedDoc.docId ? 'selected' : ''}>[${esc(p.docId)}] ${esc(p.title)}</option>`).join('')}
              </select>
            </div>

            <div class="grid grid-cols-3 gap-2.5 text-center text-xs">
              <div class="px-4 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                <div class="text-lg font-extrabold text-emerald-600">${signedDriversCount} / ${drivers.length}</div>
                <div class="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">พขร. เซ็นรับทราบแล้ว</div>
              </div>
              <div class="px-4 py-2 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800">
                <div class="text-lg font-extrabold text-purple-600">${assistantSignedCount} คัน</div>
                <div class="text-[11px] font-bold text-purple-800 dark:text-purple-300">มี ผขถ. ร่วมเซ็นรับทราบ</div>
              </div>
              <div class="px-4 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
                <div class="text-lg font-extrabold text-amber-600">${pendingCount} คน</div>
                <div class="text-[11px] font-bold text-amber-800 dark:text-amber-300">รออ่าน / ยังไม่เซ็น</div>
              </div>
            </div>
          </div>
        </div>

        <!-- Per-Driver & Assistant Signature Status Table -->
        <div class="glass-panel border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table class="w-full text-xs text-left">
            <thead class="bg-slate-900 text-white">
              <tr>
                <th class="py-3 px-3">รหัส พขร.</th>
                <th class="py-3 px-3">ชื่อ-สกุล พนักงานขับรถ</th>
                <th class="py-3 px-3">ทะเบียนรถ</th>
                <th class="py-3 px-3 text-center">สถานะ พขร.</th>
                <th class="py-3 px-3">พนักงานท้ายรถ (ผขถ.) ที่เซ็นร่วม</th>
                <th class="py-3 px-3">วัน-เวลาที่รับทราบ</th>
                <th class="py-3 px-3 text-right">ดูลายเซ็น / ติดตาม</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200 dark:divide-slate-800">
              ${drivers.map((d) => {
                const ack = ackByDrv[String(d.driverId).toUpperCase()];
                return `
                  <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td class="py-2.5 px-3 font-mono font-bold text-blue-600 dark:text-blue-400">${esc(d.driverId)}</td>
                    <td class="py-2.5 px-3 font-bold text-slate-900 dark:text-white">${esc(d.driverName)}</td>
                    <td class="py-2.5 px-3 font-semibold text-amber-600">${esc(d.vehiclePlate || '-')}</td>
                    <td class="py-2.5 px-3 text-center">
                      ${ack
                        ? '<span class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">✓ เซ็นรับทราบแล้ว</span>'
                        : '<span class="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px]">⏳ ยังไม่เซ็น</span>'}
                    </td>
                    <td class="py-2.5 px-3">
                      ${ack && ack.hasAssistant
                        ? `<span class="px-2 py-0.5 rounded-lg bg-purple-100 text-purple-800 font-bold text-[11px]">👷 ${esc(ack.assistantName)} (เซ็นแล้ว)</span>`
                        : '<span class="text-slate-400">-</span>'}
                    </td>
                    <td class="py-2.5 px-3 font-mono text-[11px] text-slate-500">${ack ? esc(ack.acknowledgedAt) : '-'}</td>
                    <td class="py-2.5 px-3 text-right">
                      ${ack
                        ? `<button type="button" onclick="previewSignatureModal('${esc(d.driverName)}','${esc(ack.driverSignatureDataUrl || '')}','${esc(ack.assistantName || '')}','${esc(ack.assistantSignatureDataUrl || '')}')"
                                   class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px]">
                             <i class="fa-solid fa-signature"></i> ดูรูปลายเซ็น
                           </button>`
                        : `<button type="button" onclick="if(window.openAdminChatForDriver){ openAdminChatForDriver('${esc(d.driverId)}'); setTimeout(()=>sendAdminQuickPreset('📋 รบกวนเปิดเมนู 4 (เอกสารนโยบาย & เซ็นรับทราบ) ในแอป TTMK Mobile เพื่ออ่านและลงชื่อรับทราบเรื่อง: ${esc(selectedDoc.title)} ด้วยครับ'),250); }"
                                   class="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold text-[11px]">
                             <i class="fa-solid fa-paper-plane"></i> ทักแชทตามงาน
                           </button>`}
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderUploaderPanelHtml(docType, existingList) {
    const isEbook = docType === 'ebook';
    return `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <!-- Uploader Form -->
        <div class="lg:col-span-6 glass-panel p-5 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
          <h3 class="font-extrabold text-sm text-slate-900 dark:text-white">
            ${isEbook ? '📖 อัปโหลดคู่มือความปลอดภัยใหม่เข้าชั้นหนังสือ E-Book ในแอป' : '📋 สร้างประกาศ / นโยบายใหม่ส่งให้ พขร. & ผขถ. อ่านและเซ็นรับทราบ'}
          </h3>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div class="sm:col-span-2">
              <label class="block font-bold mb-1">ชื่อเรื่อง / ชื่อหนังสือ *</label>
              <input type="text" id="adminNewDocTitle" placeholder="${isEbook ? 'เช่น คู่มือความปลอดภัยการลงสินค้าคลัง SCG' : 'เช่น ประกาศมาตรการตรวจความพร้อมช่วงเทศกาล'}"
                     class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700">
            </div>
            <div>
              <label class="block font-bold mb-1">หมวดหมู่</label>
              <input type="text" id="adminNewDocCategory" value="${isEbook ? 'คู่มือความปลอดภัย' : 'นโยบายบังคับ'}"
                     class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700">
            </div>
          </div>

          <div>
            <label class="block font-bold mb-1">
              ${isEbook ? 'เนื้อหาแต่ละหน้าของ E-Book (คั่นหน้าใหม่ด้วยเครื่องหมาย --- บนบรรทัดแยก) *' : 'รายละเอียดเนื้อหาประกาศ (ขึ้นบรรทัดใหม่เพื่อแยกข้อ) *'}
            </label>
            <textarea id="adminNewDocBody" rows="7"
                      placeholder="${isEbook ? 'บทที่ 1: หัวข้อหน้าแรก\nรายละเอียดเนื้อหา...\n---\nบทที่ 2: หัวข้อหน้าที่สอง\nรายละเอียดเนื้อหา...' : '1. พนักงานขับรถทุกคนต้อง...\n2. กรณีมีพนักงานท้ายรถ (ผขถ.) ให้ลงชื่อรับทราบร่วมกันในแอป...'}"
                      class="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"></textarea>
          </div>

          <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
            <label class="block font-bold">แนบไฟล์เอกสาร PDF / รูปภาพประกอบ (อัปโหลดเก็บลง Google Drive อัตโนมัติ):</label>
            <div class="flex flex-wrap items-center gap-2">
              <label class="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-bold cursor-pointer hover:bg-slate-100">
                <i class="fa-solid fa-cloud-arrow-up text-blue-600 mr-1"></i> เลือกไฟล์ PDF / รูปภาพ
                <input type="file" accept=".pdf,image/*" class="hidden" onchange="handleAdminDocFileSelect(this)">
              </label>
              <span id="adminDocFileSelectedLabel" class="text-[11px] text-slate-500">หรือวางลิงก์ Google Drive ด้านล่าง</span>
            </div>
            <input type="url" id="adminNewDocExternalUrl" placeholder="ลิงก์ไฟล์เอกสาร Google Drive / PDF (ถ้ามี)"
                   class="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700">
          </div>

          <button type="button" onclick="publishNewAdminDocument('${docType}')"
                  class="w-full py-3 rounded-xl ${isEbook ? 'bg-teal-600 hover:bg-teal-700' : 'bg-blue-600 hover:bg-blue-700'} text-white font-extrabold text-xs shadow-lg">
            <i class="fa-solid fa-paper-plane mr-1"></i> เผยแพร่ขึ้นแอปมือถือ TTMK Mobile ทันที
          </button>
        </div>

        <!-- Existing Published List -->
        <div class="lg:col-span-6 glass-panel p-5 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
          <h3 class="font-extrabold text-sm text-slate-900 dark:text-white">
            รายการที่แสดงอยู่ในแอปมือถือปัจจุบัน (${existingList.length} รายการ)
          </h3>
          <div class="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
            ${existingList.map((doc) => `
              <div class="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 flex items-start justify-between gap-3">
                <div>
                  <span class="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold text-[10px]">${esc(doc.category)} • ${esc(doc.publishedAt)}</span>
                  <div class="font-extrabold text-slate-900 dark:text-white mt-1">${esc(doc.title)}</div>
                  <div class="text-[11px] text-slate-500 mt-0.5 font-mono">รหัส: ${esc(doc.docId)} ${isEbook ? `• ${(doc.pages || []).length} หน้า` : ''}</div>
                </div>
                <button type="button" onclick="deleteAdminPublishedDoc('${esc(doc.docId)}')"
                        class="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold shrink-0">
                  <i class="fa-solid fa-trash"></i>
                </button>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  window.__TTMK_SYNC_DOCS_ADMIN__ = syncDocsAndAcksFromCloud;

  function bootstrapDocsAdmin() {
    loadLocalDocsAndAcks();
    renderAdminDocsWorkspace();
    syncDocsAndAcksFromCloud();

    const origSwitch = window.switchTab;
    if (typeof origSwitch === 'function' && !origSwitch.__docsCenterWrapped) {
      const wrapped = function (tabName) {
        origSwitch(tabName);
        if (tabName === 'admin-docs') {
          loadLocalDocsAndAcks();
          renderAdminDocsWorkspace();
          syncDocsAndAcksFromCloud();
        }
      };
      wrapped.__docsCenterWrapped = true;
      window.switchTab = wrapped;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(bootstrapDocsAdmin, 400));
  } else {
    setTimeout(bootstrapDocsAdmin, 300);
  }
})();
