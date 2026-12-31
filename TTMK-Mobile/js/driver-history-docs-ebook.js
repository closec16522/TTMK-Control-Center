/**
 * ==========================================================================
 * TTMK Mobile - Driver Edition | Personal Cloud History, Calendar, Charts,
 * Policy Acknowledgment (Driver + Assistant ผขถ. Co-Sign) & Safety E-Books
 * ==========================================================================
 */

const THAI_MONTHS_FULL = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];
const THAI_DAYS_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

function parseAnyDateToIso(rawVal) {
  if (!rawVal) return '';
  const s = String(rawVal).trim();
  // GViz Date(2026,9,15,...) -> month is 0-indexed!
  const gviz = s.match(/Date\((\d{4}),\s*(\d{1,2}),\s*(\d{1,2})/);
  if (gviz) {
    let yr = parseInt(gviz[1], 10);
    if (yr > 2400) yr -= 543;
    const mo = String(parseInt(gviz[2], 10) + 1).padStart(2, '0');
    const dy = String(parseInt(gviz[3], 10)).padStart(2, '0');
    return `${yr}-${mo}-${dy}`;
  }
  // YYYY-MM-DD...
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    let yr = parseInt(iso[1], 10);
    if (yr > 2400) yr -= 543;
    return `${yr}-${String(iso[2]).padStart(2, '0')}-${String(iso[3]).padStart(2, '0')}`;
  }
  // DD/MM/YYYY...
  const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) {
    let yr = parseInt(dmy[3], 10);
    if (yr > 2400) yr -= 543;
    return `${yr}-${String(dmy[2]).padStart(2, '0')}-${String(dmy[1]).padStart(2, '0')}`;
  }
  return '';
}

function getTodayIsoLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/* ==========================================================================
   1. DRIVER HISTORICAL REPORTS SYNC, DATE FILTER, CALENDAR & FREQUENCY CHART
   ========================================================================== */
const DriverHistoryAnalytics = {
  viewMode: 'list', // 'list' | 'calendar' | 'chart'
  chartGranularity: 'month', // 'week' | 'month'
  selectedMonth: new Date().getMonth() + 1, // 1..12 (0 = ทุกเดือน)
  selectedYear: new Date().getFullYear(),
  exactDateIso: '', // 'YYYY-MM-DD' when filtering a single day
  syncing: false,

  initControlsAndSync() {
    const now = new Date();
    this.selectedMonth = now.getMonth() + 1;
    this.selectedYear = now.getFullYear();
    this.exactDateIso = '';
    this.populateMonthYearSelects();
    this.renderActiveView();
    this.syncFromCloudSheets(false);
  },

  populateMonthYearSelects() {
    const mSel = document.getElementById('repFilterMonthSelect');
    const ySel = document.getElementById('repFilterYearSelect');
    if (mSel) {
      let mHtml = `<option value="0" ${this.selectedMonth === 0 ? 'selected' : ''}>ทุกเดือน</option>`;
      THAI_MONTHS_FULL.forEach((name, idx) => {
        const mNum = idx + 1;
        mHtml += `<option value="${mNum}" ${this.selectedMonth === mNum ? 'selected' : ''}>${mNum}. ${name}</option>`;
      });
      mSel.innerHTML = mHtml;
    }
    if (ySel) {
      const curY = new Date().getFullYear();
      const years = [curY - 1, curY, curY + 1];
      ySel.innerHTML = years.map((yr) => `<option value="${yr}" ${this.selectedYear === yr ? 'selected' : ''}>พ.ศ. ${yr + 543} (${yr})</option>`).join('');
    }
  },

  setViewMode(mode) {
    this.viewMode = mode;
    ['list', 'calendar', 'chart'].forEach((k) => {
      const b = document.getElementById(`repViewMode_${k}`);
      if (b) b.classList.toggle('active', k === mode);
    });
    if (mode === 'calendar' && this.selectedMonth === 0) {
      this.selectedMonth = new Date().getMonth() + 1;
      this.populateMonthYearSelects();
    }
    this.renderActiveView();
  },

  onMonthYearChange() {
    const mSel = document.getElementById('repFilterMonthSelect');
    const ySel = document.getElementById('repFilterYearSelect');
    if (mSel) this.selectedMonth = parseInt(mSel.value, 10) || 0;
    if (ySel) this.selectedYear = parseInt(ySel.value, 10) || new Date().getFullYear();
    this.exactDateIso = '';
    const dInp = document.getElementById('repFilterExactDateInput');
    if (dInp) dInp.value = '';
    this.renderActiveView();
  },

  onExactDateChange(val) {
    this.exactDateIso = val || '';
    if (val) {
      const [yr, mo] = val.split('-').map(Number);
      if (yr && mo) {
        this.selectedYear = yr;
        this.selectedMonth = mo;
        this.populateMonthYearSelects();
      }
    }
    this.renderActiveView();
  },

  selectToday() {
    const today = getTodayIsoLocal();
    const dInp = document.getElementById('repFilterExactDateInput');
    if (dInp) dInp.value = today;
    this.onExactDateChange(today);
  },

  clearDateFilter() {
    this.exactDateIso = '';
    this.selectedMonth = 0;
    const dInp = document.getElementById('repFilterExactDateInput');
    if (dInp) dInp.value = '';
    this.populateMonthYearSelects();
    this.renderActiveView();
  },

  pickDayFromCalendar(dateIso) {
    if (this.exactDateIso === dateIso) {
      this.exactDateIso = '';
    } else {
      this.exactDateIso = dateIso;
    }
    const dInp = document.getElementById('repFilterExactDateInput');
    if (dInp) dInp.value = this.exactDateIso;
    this.renderActiveView();
  },

  setChartGranularity(gran) {
    this.chartGranularity = gran;
    this.renderActiveView();
  },

  doesRowBelongToCurrentDriver(rowDrvId, rowName, rowEmail, rowPhone) {
    const drv = MobileState.driver;
    if (!drv) return false;
    if (rowDrvId && String(rowDrvId).trim().toUpperCase() === String(drv.driverId).trim().toUpperCase()) return true;
    if (rowEmail && drv.email && String(rowEmail).trim().toLowerCase() === String(drv.email).trim().toLowerCase()) return true;
    if (rowPhone && drv.phone && normalizeThaiPhone(rowPhone) === normalizeThaiPhone(drv.phone)) return true;
    if (rowName && drv.driverName && String(rowName).trim() === String(drv.driverName).trim()) return true;
    return false;
  },

  async fetchGvizRows(sheetName) {
    const url = `https://docs.google.com/spreadsheets/d/${TTMK_CONFIG.SPREADSHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetName)}`;
    const resp = await fetch(url);
    if (!resp.ok) return [];
    const txt = await resp.text();
    const s = txt.indexOf('{');
    const e = txt.lastIndexOf('}');
    if (s < 0 || e < 0) return [];
    const json = JSON.parse(txt.substring(s, e + 1));
    return (json.table && json.table.rows) || [];
  },

  async syncFromCloudSheets(showToast = false) {
    if (!MobileState.driver || !isAppOnline() || this.syncing) return;
    this.syncing = true;
    const drv = MobileState.driver;

    try {
      const existing = await TTMK_DB.getAll('reports');
      const existingIds = new Set(existing.map((r) => r.id));
      // Keep non-cloud local reports to prevent cloud echo duplicates within ±3 minutes of local submission
      const localNativeReports = [];
      let importedCount = 0;

      // Remove synthetic seed placeholders and any previously imported phantom heartbeat rows
      for (const ex of existing) {
        const eid = String(ex.id || '');
        const isSeed = eid.includes('-SEED-');
        const isCachedPhantomAlc = eid.startsWith('ALC-CLOUD-') &&
          !ex.driveUrl &&
          (!ex.gps || ex.gps === '-') &&
          ex.details &&
          Number(ex.details.alcoholMg || 0) === 0 &&
          (Number(ex.details.bpSys) === 120 || isNaN(Number(ex.details.bpSys))) &&
          (!ex.details.remarks || ex.details.remarks === '-');
        if (isSeed || isCachedPhantomAlc) {
          await TTMK_DB.deleteItem('reports', ex.id);
          existingIds.delete(ex.id);
        } else if (!eid.includes('-CLOUD-')) {
          localNativeReports.push(ex);
        }
      }

      // 1. Pull Alcohol_Logs (with Phantom Heartbeat Row Filter & Local-vs-Cloud Deduplication)
      try {
        const alcRows = await this.fetchGvizRows('Alcohol_Logs');
        for (let i = 0; i < alcRows.length; i++) {
          const c = alcRows[i].c || [];
          const val = (idx) => (c[idx] && (c[idx].f || c[idx].v) !== undefined && c[idx].v !== null ? String(c[idx].f || c[idx].v).trim() : '');
          const rawV = (idx) => (c[idx] && c[idx].v !== null && c[idx].v !== undefined ? String(c[idx].v).trim() : '');
          const rId = val(3);
          const rName = val(4);
          const rEmail = val(5);
          const rPhone = val(6);
          if (!this.doesRowBelongToCurrentDriver(rId, rName, rEmail, rPhone)) continue;

          // Filter out phantom 25s heartbeat rows that fell through older GAS deployments
          const faceUrl = rawV(10) || val(10);
          const meterUrl = rawV(11) || val(11);
          const reportCardUrl = rawV(22) || val(22);
          const bpPhotoUrl = rawV(23) || val(23);
          const gpsVal = val(12);
          const methodVal = val(14);
          const remarksVal = val(15);
          const noPhotos = (!faceUrl || faceUrl === '-') &&
                           (!meterUrl || meterUrl === '-') &&
                           (!reportCardUrl || reportCardUrl === '-') &&
                           (!bpPhotoUrl || bpPhotoUrl === '-');
          const isPhantomHeartbeat = noPhotos &&
            (!gpsVal || gpsVal === '-') &&
            (!remarksVal || remarksVal === '-') &&
            methodVal === 'Face 1:1 Matching & AI OCR' &&
            val(16) === '120' && val(17) === '80' && val(18) === '75' &&
            (val(8) === '0' || val(8) === '0.00');
          if (isPhantomHeartbeat) continue;

          const dateIso = parseAnyDateToIso(rawV(1) || val(1) || rawV(0) || val(0));
          if (!dateIso) continue;
          const timeStr = val(2) || (val(0).split(' ')[1] || '08:00:00');
          const normTime = timeStr.replace(/^(\d):/, '0$1:').slice(0, 8);
          const epoch = new Date(`${dateIso}T${normTime}`).getTime() || Date.now();

          // Skip cloud echo if this device already saved the local report within ±150 seconds
          const hasLocalEcho = localNativeReports.some((lr) =>
            lr.category === 'alcohol' && Math.abs((lr.createdAt || 0) - epoch) <= 150000
          );
          if (hasLocalEcho) continue;

          const cloudId = `ALC-CLOUD-${drv.driverId}-${dateIso}-${normTime.replace(/[^0-9]/g, '')}-${i}`;
          if (existingIds.has(cloudId)) continue;

          const alcNum = parseFloat(rawV(8) || '0') || 0;
          const bpSys = parseInt(rawV(16) || val(16) || '120', 10) || 120;
          const bpDia = parseInt(rawV(17) || val(17) || '80', 10) || 80;
          const bpPulse = parseInt(rawV(18) || val(18) || '75', 10) || 75;
          const overall = val(20) || (alcNum < 0.01 ? 'ผ่านพร้อมปฏิบัติงาน' : 'ไม่ผ่านเกณฑ์');
          const [yy, mm, dd] = dateIso.split('-');
          const roundMatch = remarksVal.match(/รอบที่\s*(\d+)/);
          const roundSuffix = roundMatch ? ` (รอบที่ ${roundMatch[1]})` : '';
          const cloudPhotos = [];
          if (faceUrl && faceUrl !== '-') cloudPhotos.push({ key: 'face', label: '1. รูปใบหน้า Check-in', url: toDirectDriveImage(faceUrl) });
          if (meterUrl && meterUrl !== '-') cloudPhotos.push({ key: 'meter', label: '2. หน้าปัดเครื่องเป่า', url: toDirectDriveImage(meterUrl) });
          if (bpPhotoUrl && bpPhotoUrl !== '-') cloudPhotos.push({ key: 'bp', label: '3. เครื่องวัดความดัน', url: toDirectDriveImage(bpPhotoUrl) });

          await TTMK_DB.putItem('reports', {
            id: cloudId,
            category: 'alcohol',
            title: `ใบรับรองตรวจแอลกอฮอล์และความดันโลหิต${roundSuffix}`,
            createdAt: epoch,
            dateIso,
            timestampText: `${dd}/${mm}/${Number(yy) + 543} ${timeStr}`,
            driverId: drv.driverId,
            driverName: rName || drv.driverName,
            email: rEmail || drv.email || '-',
            phone: normalizeThaiPhone(rPhone || drv.phone),
            vehiclePlate: val(7) || drv.vehiclePlate,
            gps: gpsVal || '-',
            status: overall,
            statusType: alcNum < 0.01 ? 'pass' : 'fail',
            summaryBadge: `${roundMatch ? `รอบที่ ${roundMatch[1]} • ` : ''}${alcNum.toFixed(2)} mg% • BP ${bpSys}/${bpDia}`,
            driveUrl: (reportCardUrl && reportCardUrl !== '-') ? reportCardUrl : ((faceUrl && faceUrl !== '-') ? faceUrl : ''),
            details: {
              faceMatchPercent: val(21) || '98%',
              alcoholMg: alcNum.toFixed(2),
              bpSys,
              bpDia,
              bpPulse,
              bpAssessment: val(19) || 'ความดันปกติ',
              remarks: remarksVal || 'ตรวจก่อนปฏิบัติหน้าที่ประจำวัน',
              tripRound: roundMatch ? parseInt(roundMatch[1], 10) : 1
            },
            photos: cloudPhotos,
            signatureDataUrl: drv.savedSignature || '',
            signedAt: `${dd}/${mm}/${Number(yy) + 543} ${timeStr}`,
            synced: true
          });
          importedCount++;
        }
      } catch (e) {}

      // 2. Pull Truck_Inspection_Logs
      try {
        const trkRows = await this.fetchGvizRows('Truck_Inspection_Logs');
        for (let i = 0; i < trkRows.length; i++) {
          const c = trkRows[i].c || [];
          const val = (idx) => (c[idx] && (c[idx].f || c[idx].v) !== undefined && c[idx].v !== null ? String(c[idx].f || c[idx].v).trim() : '');
          const rawV = (idx) => (c[idx] && c[idx].v !== null && c[idx].v !== undefined ? String(c[idx].v).trim() : '');
          const rId = val(1);
          const rName = val(2);
          const rEmail = val(3);
          if (!this.doesRowBelongToCurrentDriver(rId, rName, rEmail, '')) continue;

          const tsDisplay = val(0) || rawV(0);
          const dateIso = parseAnyDateToIso(tsDisplay || rawV(0));
          if (!dateIso) continue;
          const timePart = (tsDisplay.split(' ')[1] || '08:00:00');
          const cloudId = `TRK-CLOUD-${drv.driverId}-${dateIso}-${timePart.replace(/[^0-9]/g, '')}-${i}`;
          if (existingIds.has(cloudId)) continue;

          let parsedChecklist = [];
          try {
            if (rawV(8) && rawV(8).startsWith('[')) parsedChecklist = JSON.parse(rawV(8));
          } catch (e) {}

          const plateStr = val(4) || drv.vehiclePlate;
          const isKnownEvPlate = /8297|1735|5079|5463/i.test(plateStr);
          const rawVType = val(5) || '';
          const isEvTruck = rawVType.toUpperCase().includes('EV') || (!rawVType && isKnownEvPlate) || (isKnownEvPlate && drv.fuelType === 'EV');
          const vType = isEvTruck ? 'EV (ไฟฟ้า 100%)' : (rawVType || 'ICE (ดีเซล/น้ำมัน)');
          const rawOdo = val(6);
          const odoText = (rawOdo && rawOdo !== '0') ? `${rawOdo} กม.` : 'ตามไมล์รถปัจจุบัน';
          const status = val(7) || 'พร้อมใช้งาน';
          const [yy, mm, dd] = dateIso.split('-');
          const epoch = new Date(`${dateIso}T${timePart.slice(0, 8)}`).getTime() || Date.now();

          // Deduplicate / re-index historical checklist numbering if legacy row had duplicate [13] or [17]
          const seenNos = new Set();
          let hasDupNo = false;
          parsedChecklist.forEach((x) => {
            const nKey = String(x.no || '');
            if (seenNos.has(nKey)) hasDupNo = true;
            seenNos.add(nKey);
          });
          const normalizedChecklistItems = parsedChecklist.map((x, idx) => {
            const dispNo = hasDupNo ? String(idx + 1) : String(x.no || (idx + 1));
            const cleanQ = String(x.question || x.text || '').replace(/^\[\d+\]\s*/, '');
            return { no: dispNo, name: `[${dispNo}] ${cleanQ}`, status: x.status || 'PASS' };
          });

          await TTMK_DB.putItem('reports', {
            id: cloudId,
            category: 'truck',
            title: 'ใบรายการตรวจสภาพรถบรรทุก 6 ล้อ ประจำวัน (F-CAM-032_r3)',
            createdAt: epoch,
            dateIso,
            timestampText: `${dd}/${mm}/${Number(yy) + 543} ${timePart}`,
            driverId: drv.driverId,
            driverName: rName || drv.driverName,
            email: rEmail || drv.email || '-',
            vehiclePlate: plateStr,
            gps: '-',
            status,
            statusType: status.includes('พร้อม') ? 'pass' : 'warn',
            summaryBadge: `${isEvTruck ? 'EV 100%' : 'ดีเซล'} • เลขไมล์ ${odoText}`,
            driveUrl: rawV(14) || '',
            monthlyPdfUrl: rawV(18) || '',
            details: {
              fuelType: isEvTruck ? 'EV' : 'ICE',
              vehicleType: vType,
              odometer: odoText,
              defectsNote: val(9) || 'ไม่มี',
              noAssistant: rawV(17) === '-' || !rawV(17),
              checklist: parsedChecklist,
              checklistItems: normalizedChecklistItems
            },
            photos: [],
            signatureDataUrl: drv.savedSignature || '',
            signedAt: `${dd}/${mm}/${Number(yy) + 543} ${timePart}`,
            synced: true
          });
          importedCount++;
        }
      } catch (e) {}

      // 3. Pull Maintenance_log
      try {
        const mntRows = await this.fetchGvizRows('Maintenance_log');
        for (let i = 0; i < mntRows.length; i++) {
          const c = mntRows[i].c || [];
          const val = (idx) => (c[idx] && (c[idx].f || c[idx].v) !== undefined && c[idx].v !== null ? String(c[idx].f || c[idx].v).trim() : '');
          const rawV = (idx) => (c[idx] && c[idx].v !== null && c[idx].v !== undefined ? String(c[idx].v).trim() : '');
          const rName = val(6);
          const rEmail = val(7);
          const rPhone = val(8);
          if (!this.doesRowBelongToCurrentDriver('', rName, rEmail, rPhone)) continue;

          const ticketId = val(1) || `MNT-CLOUD-${i}`;
          if (existingIds.has(ticketId)) continue;
          const dateIso = parseAnyDateToIso(val(2) || val(0)) || getTodayIsoLocal();
          const [yy, mm, dd] = dateIso.split('-');
          const epoch = new Date(`${dateIso}T12:00:00`).getTime() || Date.now();
          let items = [];
          try { if (rawV(17).startsWith('[')) items = JSON.parse(rawV(17)); } catch (e) {}

          const totalCost = parseFloat(rawV(22) || '0') || 0;
          await TTMK_DB.putItem('reports', {
            id: ticketId,
            category: 'maintenance',
            title: 'ใบแจ้งซ่อมบำรุงและตรวจรับงานรถบรรทุก (F-MNT-TTMK_r1)',
            createdAt: epoch,
            dateIso,
            timestampText: `${dd}/${mm}/${Number(yy) + 543}`,
            driverId: drv.driverId,
            driverName: rName || drv.driverName,
            vehiclePlate: val(3) || drv.vehiclePlate,
            gps: '-',
            status: val(23) || 'บันทึกแจ้งซ่อมแล้ว',
            statusType: 'warn',
            summaryBadge: `${val(11) || 'ซ่อมบำรุง'} • สุทธิ ${totalCost.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บ.`,
            driveUrl: rawV(24) || '',
            details: {
              ticketId,
              inspectionDate: `${dd}/${mm}/${yy}`,
              vehicleType: val(4) || 'รถบรรทุก 6 ล้อ',
              odometer: val(5) || '-',
              urgency: val(10) || 'ปกติ',
              categoryName: val(11) || 'ทั่วไป',
              symptom: val(12) || '-',
              garageName: val(13) || '-',
              mechanicName: val(14) || '-',
              items,
              partsCost: parseFloat(rawV(19) || '0') || 0,
              laborCost: parseFloat(rawV(20) || '0') || 0,
              vatAmount: parseFloat(rawV(21) || '0') || 0,
              grandTotal: totalCost
            },
            photos: [],
            signatureDataUrl: drv.savedSignature || '',
            signedAt: `${dd}/${mm}/${Number(yy) + 543}`,
            synced: true
          });
          importedCount++;
        }
      } catch (e) {}

      await this.renderActiveView();
      if (typeof updateHomeReadinessCards === 'function') updateHomeReadinessCards();

      if (showToast && window.Swal) {
        Swal.fire({
          icon: 'success',
          title: 'อัปเดตประวัติรายงานแล้ว',
          text: importedCount > 0 ? `ดึงประวัติเพิ่มเติมจากฐานข้อมูล ${importedCount} รายการ` : 'ข้อมูลรายงานของคุณเป็นปัจจุบันครบถ้วนแล้ว',
          timer: 1500,
          showConfirmButton: false
        });
      }
    } finally {
      this.syncing = false;
    }
  },

  getNormalizedReportDateIso(rep) {
    if (rep.dateIso) return rep.dateIso;
    const fromTs = parseAnyDateToIso(rep.timestampText);
    if (fromTs) return fromTs;
    if (rep.createdAt) {
      const d = new Date(rep.createdAt);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
    return getTodayIsoLocal();
  },

  async getMyReportsSorted() {
    if (!MobileState.driver) return [];
    const all = await TTMK_DB.getAll('reports');
    const drvKey = String(MobileState.driver.driverId || '').toUpperCase();
    return all
      .filter((r) => String(r.driverId || '').toUpperCase() === drvKey && !String(r.id || '').includes('-SEED-'))
      .map((r) => ({ ...r, dateIso: this.getNormalizedReportDateIso(r) }))
      .sort((a, b) => {
        if (b.dateIso !== a.dateIso) return b.dateIso.localeCompare(a.dateIso);
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
  },

  async renderActiveView() {
    if (!MobileState.driver) return;
    const allMine = await this.getMyReportsSorted();
    MobileState.reports = allMine;

    const host = document.getElementById('myReportsCalendarAndChartHost');
    if (host) {
      if (this.viewMode === 'calendar') {
        host.innerHTML = this.buildMonthlyCalendarHtml(allMine);
      } else if (this.viewMode === 'chart') {
        host.innerHTML = this.buildFrequencyChartHtml(allMine);
      } else {
        host.innerHTML = '';
      }
    }

    // Filter reports for the cards list below
    let filtered = allMine;
    if (MobileState.reportFilter && MobileState.reportFilter !== 'all') {
      filtered = filtered.filter((r) => r.category === MobileState.reportFilter);
    }
    if (this.exactDateIso) {
      filtered = filtered.filter((r) => r.dateIso === this.exactDateIso);
    } else if (this.selectedMonth > 0) {
      const ymPrefix = `${this.selectedYear}-${String(this.selectedMonth).padStart(2, '0')}`;
      filtered = filtered.filter((r) => String(r.dateIso || '').startsWith(ymPrefix));
    }

    this.renderReportCardsWithTodayPinned(filtered, allMine.length);
  },

  buildMonthlyCalendarHtml(allMine) {
    const yr = this.selectedYear;
    const mo = this.selectedMonth > 0 ? this.selectedMonth : (new Date().getMonth() + 1);
    const ymPrefix = `${yr}-${String(mo).padStart(2, '0')}`;
    const daysInMonth = new Date(yr, mo, 0).getDate();
    const firstDow = new Date(yr, mo - 1, 1).getDay(); // 0=Sun..6=Sat
    const todayIso = getTodayIsoLocal();

    const byDay = {};
    allMine.forEach((r) => {
      if (String(r.dateIso || '').startsWith(ymPrefix)) {
        if (!byDay[r.dateIso]) byDay[r.dateIso] = { alc: false, alcCount: 0, trk: false, trkCount: 0, mnt: false, count: 0 };
        if (r.category === 'alcohol') {
          byDay[r.dateIso].alc = true;
          byDay[r.dateIso].alcCount++;
        }
        if (r.category === 'truck') {
          byDay[r.dateIso].trk = true;
          byDay[r.dateIso].trkCount++;
        }
        if (r.category === 'maintenance') byDay[r.dateIso].mnt = true;
        byDay[r.dateIso].count++;
      }
    });

    let doneFullDays = 0;
    let partialDays = 0;
    let missedPastDays = 0;
    let cellsHtml = '';

    for (let b = 0; b < firstDow; b++) {
      cellsHtml += `<div style="min-height:54px;"></div>`;
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${ymPrefix}-${String(d).padStart(2, '0')}`;
      const info = byDay[iso] || { alc: false, alcCount: 0, trk: false, trkCount: 0, mnt: false, count: 0 };
      const isPastOrToday = iso <= todayIso;
      const dow = new Date(yr, mo - 1, d).getDay();
      const isSunday = dow === 0;
      const alcBadge = info.alc ? (info.alcCount > 1 ? `🍺×${info.alcCount}✓` : '🍺✓') : '🍺-';
      const trkBadge = info.trk ? (info.trkCount > 1 ? `🚛×${info.trkCount}✓` : '🚛✓') : '🚛-';

      let stateCls = '';
      let icons = '';
      if (info.alc && info.trk) {
        stateCls = 'done-all';
        doneFullDays++;
        icons = `<span style="font-size:0.65rem; font-weight:800; color:#15803d;">${alcBadge} ${trkBadge}</span>`;
      } else if (info.alc || info.trk || info.mnt) {
        stateCls = 'done-partial';
        partialDays++;
        icons = `<span style="font-size:0.65rem; font-weight:800;">${alcBadge} ${trkBadge}</span>`;
      } else if (isPastOrToday && !isSunday) {
        stateCls = 'missed-day';
        missedPastDays++;
        icons = '<span style="font-size:0.66rem; font-weight:800; color:#dc2626;">✗ ไม่ได้ทำ</span>';
      } else {
        icons = '<span style="font-size:0.66rem; color:var(--text-muted);">-</span>';
      }

      const selCls = this.exactDateIso === iso ? 'selected-day' : '';
      cellsHtml += `
        <div class="cal-day-cell ${stateCls} ${selCls}" onclick="DriverHistoryAnalytics.pickDayFromCalendar('${iso}')">
          <div style="font-weight:800; ${iso === todayIso ? 'color:var(--brand-primary); text-decoration:underline;' : ''}">${d}</div>
          ${icons}
        </div>
      `;
    }

    return `
      <div class="ent-card" style="padding:0.8rem;">
        <div style="font-weight:800; font-size:0.95rem; margin-bottom:0.45rem; display:flex; justify-content:space-between; align-items:center;">
          <span>📅 ปฏิทินตรวจสอบประจำเดือน ${THAI_MONTHS_FULL[mo - 1]} ${yr + 543}</span>
        </div>

        <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:0.35rem; margin-bottom:0.6rem; text-align:center; font-size:0.76rem;">
          <div style="padding:0.35rem; border-radius:0.5rem; background:var(--status-pass-bg); color:var(--status-pass-text); font-weight:800;">ครบ ${doneFullDays} วัน</div>
          <div style="padding:0.35rem; border-radius:0.5rem; background:var(--status-warn-bg); color:var(--status-warn-text); font-weight:800;">บางส่วน ${partialDays} วัน</div>
          <div style="padding:0.35rem; border-radius:0.5rem; background:var(--status-fail-bg); color:var(--status-fail-text); font-weight:800;">ขาดส่ง ${missedPastDays} วัน</div>
        </div>

        <div class="cal-grid-7" style="text-align:center; font-size:0.74rem; font-weight:800; color:var(--text-secondary); margin-bottom:4px;">
          ${THAI_DAYS_SHORT.map((dn, idx) => `<div style="${idx === 0 ? 'color:#ef4444;' : ''}">${dn}</div>`).join('')}
        </div>
        <div class="cal-grid-7">${cellsHtml}</div>
        <div style="font-size:0.74rem; color:var(--text-muted); margin-top:0.5rem; text-align:center;">
          แตะที่ช่องวันที่เพื่อดูใบรายงานของวันนั้น (สีเขียว = ตรวจครบ, สีเหลือง = ทำบางรายการ, สีแดง = วันทำงานที่ไม่ได้ส่ง)
        </div>
      </div>
    `;
  },

  buildFrequencyChartHtml(allMine) {
    const isWeek = this.chartGranularity === 'week';
    const yr = this.selectedYear;
    const mo = this.selectedMonth > 0 ? this.selectedMonth : (new Date().getMonth() + 1);
    const buckets = [];

    if (isWeek) {
      // Last 7 days up to today (or selected exact date)
      const anchor = this.exactDateIso ? new Date(this.exactDateIso + 'T12:00:00') : new Date();
      for (let offset = 6; offset >= 0; offset--) {
        const d = new Date(anchor);
        d.setDate(anchor.getDate() - offset);
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        buckets.push({
          iso,
          label: `${THAI_DAYS_SHORT[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`,
          alc: 0,
          trk: 0,
          mnt: 0
        });
      }
    } else {
      const daysInMo = new Date(yr, mo, 0).getDate();
      const ymPrefix = `${yr}-${String(mo).padStart(2, '0')}`;
      for (let d = 1; d <= daysInMo; d++) {
        buckets.push({
          iso: `${ymPrefix}-${String(d).padStart(2, '0')}`,
          label: String(d),
          alc: 0,
          trk: 0,
          mnt: 0
        });
      }
    }

    const mapB = {};
    buckets.forEach((b) => { mapB[b.iso] = b; });
    allMine.forEach((r) => {
      const b = mapB[r.dateIso];
      if (!b) return;
      if (r.category === 'alcohol') b.alc++;
      else if (r.category === 'truck') b.trk++;
      else if (r.category === 'maintenance') b.mnt++;
    });

    const maxTotal = Math.max(2, ...buckets.map((b) => b.alc + b.trk + b.mnt));
    const activeDaysCount = buckets.filter((b) => (b.alc + b.trk) > 0).length;

    const barsHtml = buckets.map((b) => {
      const sum = b.alc + b.trk + b.mnt;
      const alcH = Math.round((b.alc / maxTotal) * 110);
      const trkH = Math.round((b.trk / maxTotal) * 110);
      const mntH = Math.round((b.mnt / maxTotal) * 110);
      return `
        <div onclick="DriverHistoryAnalytics.pickDayFromCalendar('${b.iso}')"
             style="flex:1; min-width:${isWeek ? '36px' : '9px'}; display:flex; flex-direction:column; align-items:center; justify-content:flex-end; height:138px; cursor:pointer;"
             title="วันที่ ${b.iso}: แอลกอฮอล์ ${b.alc}, ตรวจรถ ${b.trk}">
          <div style="font-size:0.62rem; font-weight:800; color:var(--text-secondary); margin-bottom:2px;">${sum > 0 ? sum : ''}</div>
          <div style="width:${isWeek ? '22px' : '7px'}; display:flex; flex-direction:column-reverse; border-radius:4px 4px 0 0; overflow:hidden; background:var(--border-strong); min-height:3px;">
            ${b.alc > 0 ? `<div style="height:${Math.max(8, alcH)}px; background:#0284c7;"></div>` : ''}
            ${b.trk > 0 ? `<div style="height:${Math.max(8, trkH)}px; background:#16a34a;"></div>` : ''}
            ${b.mnt > 0 ? `<div style="height:${Math.max(8, mntH)}px; background:#d97706;"></div>` : ''}
          </div>
          <div style="font-size:${isWeek ? '0.7rem' : '0.58rem'}; font-weight:700; margin-top:4px; color:var(--text-secondary); white-space:nowrap;">
            ${isWeek || Number(b.label) % 2 === 1 ? b.label : '·'}
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="ent-card" style="padding:0.85rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.4rem; margin-bottom:0.55rem; flex-wrap:wrap;">
          <div style="font-weight:800; font-size:0.95rem;">📊 กราฟความถี่การส่งรายงานรายวัน</div>
          <div class="font-scale-group">
            <button type="button" class="font-scale-btn ${isWeek ? 'active' : ''}" onclick="DriverHistoryAnalytics.setChartGranularity('week')" style="padding:0.25rem 0.55rem; font-size:0.75rem;">รายสัปดาห์ (7 วัน)</button>
            <button type="button" class="font-scale-btn ${!isWeek ? 'active' : ''}" onclick="DriverHistoryAnalytics.setChartGranularity('month')" style="padding:0.25rem 0.55rem; font-size:0.75rem;">รายเดือน (1-31)</button>
          </div>
        </div>

        <div style="font-size:0.8rem; color:var(--brand-primary); font-weight:700; margin-bottom:0.5rem;">
          ส่งรายงานแล้ว ${activeDaysCount} วัน จาก ${buckets.length} วันในช่วงที่เลือก
        </div>

        <div style="display:flex; align-items:flex-end; gap:2px; padding:0.5rem 0.25rem 0.25rem 0.25rem; border-bottom:1.5px solid var(--border-strong); overflow-x:auto;">
          ${barsHtml}
        </div>

        <div style="display:flex; justify-content:center; gap:0.9rem; margin-top:0.55rem; font-size:0.75rem; font-weight:700;">
          <span><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:#0284c7;"></span> แอลกอฮอล์</span>
          <span><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:#16a34a;"></span> ตรวจรถ 6 ล้อ</span>
          <span><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:#d97706;"></span> แจ้งซ่อม</span>
        </div>
      </div>
    `;
  },

  renderReportCardsWithTodayPinned(filtered, totalMineCount) {
    const listEl = document.getElementById('myReportsListContainer');
    if (!listEl) return;

    if (filtered.length === 0) {
      listEl.innerHTML = `
        <div class="ent-card" style="text-align:center; padding:1.6rem 1rem;">
          <i class="fa-regular fa-calendar-xmark" style="font-size:2rem; color:var(--text-muted); margin-bottom:0.45rem;"></i>
          <div style="font-weight:800;">ไม่พบรายงานในช่วงวันที่เลือก</div>
          <div style="font-size:0.84rem; color:var(--text-muted); margin-top:0.2rem;">
            ${totalMineCount > 0 ? 'กดปุ่ม "ดูทั้งหมด" ด้านบนเพื่อดูประวัติรายงานย้อนหลังทุกเดือนของคุณ' : 'เมื่อส่งผลตรวจแอลกอฮอล์หรือตรวจรถ รายงานจะแสดงที่นี่ทันที'}
          </div>
        </div>
      `;
      return;
    }

    const todayIso = getTodayIsoLocal();
    const latestDateIso = filtered[0].dateIso;
    const pinnedTop = filtered.filter((r) => r.dateIso === todayIso || (!this.exactDateIso && r.dateIso === latestDateIso));
    const olderHistory = filtered.filter((r) => !pinnedTop.includes(r));

    const iconByCat = {
      alcohol: '<i class="fa-solid fa-heart-pulse" style="color:#0284c7;"></i>',
      truck: '<i class="fa-solid fa-truck-front" style="color:#16a34a;"></i>',
      maintenance: '<i class="fa-solid fa-screwdriver-wrench" style="color:#d97706;"></i>'
    };

    const renderCard = (rep, isPinned) => {
      const badgeCls = rep.statusType === 'pass' ? 'badge-pass' : rep.statusType === 'fail' ? 'badge-fail' : 'badge-warn';
      return `
        <div class="ent-card" style="padding:0.85rem; ${isPinned ? 'border-left:5px solid var(--brand-primary);' : ''}">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.5rem; margin-bottom:0.35rem;">
            <div style="font-weight:800; font-size:0.95rem;">
              ${iconByCat[rep.category] || ''} ${rep.title}
            </div>
            <span class="badge-pill ${badgeCls}" style="flex-shrink:0;">${rep.status}</span>
          </div>
          <div style="font-size:0.83rem; color:var(--text-secondary); margin-bottom:0.55rem;">
            <div><i class="fa-regular fa-clock"></i> ${rep.timestampText} • ทะเบียน <strong>${rep.vehiclePlate}</strong></div>
            <div style="margin-top:0.15rem; font-weight:700; color:var(--brand-primary);">${rep.summaryBadge || ''}</div>
          </div>
          <button type="button" class="btn-touch btn-outline" style="min-height:46px; font-size:0.88rem;" onclick="openReportDetailModal('${rep.id}')">
            <i class="fa-solid fa-file-pdf" style="color:#dc2626;"></i> เปิดดูรายงาน / เซ็นชื่อ / แชร์ PDF
          </button>
        </div>
      `;
    };

    let html = '';
    if (pinnedTop.length > 0) {
      const headerLbl = pinnedTop[0].dateIso === todayIso ? '📌 รายงานของวันนี้ (ล่าสุด)' : `📌 รายงานล่าสุด (${pinnedTop[0].dateIso})`;
      html += `<div style="font-weight:800; font-size:0.88rem; color:var(--brand-primary); margin:0.35rem 0.2rem 0.45rem 0.2rem;">${headerLbl}</div>`;
      html += pinnedTop.map((r) => renderCard(r, true)).join('');
    }
    if (olderHistory.length > 0) {
      html += `<div style="font-weight:800; font-size:0.88rem; color:var(--text-secondary); margin:0.85rem 0.2rem 0.45rem 0.2rem;">📂 ประวัติย้อนหลัง (${olderHistory.length} รายการ)</div>`;
      html += olderHistory.map((r) => renderCard(r, false)).join('');
    }
    listEl.innerHTML = html;
  }
};

// Hook existing loadMyReportsUI so any wizard submission refreshes the new Calendar/Chart/Pinned List seamlessly!
window.loadMyReportsUI = async function () {
  await DriverHistoryAnalytics.renderActiveView();
};

/* ==========================================================================
   2. POLICY DOCUMENT ACKNOWLEDGMENT (+ ASSISTANT ผขถ. CO-SIGN) & SAFETY E-BOOKS
   ========================================================================== */
const DEFAULT_STARTER_DOCS = [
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
      {
        pageTitle: 'บทที่ 1: มาตรฐานการแต่งกายและอุปกรณ์ประจำตัว (หมวด C)',
        body: '• สวมเครื่องแบบบริษัท SCGJWD / TTMK ให้เรียบร้อย\n• สวมรองเท้าเซฟตี้หัวเหล็กตลอดเวลาในพื้นที่คลังสินค้าและจุดลงของ\n• พกบัตรประจำตัวพนักงานและใบอนุญาตขับขี่ชนิดที่ 2 ขึ้นไป\n• โทรศัพท์มือถือต้องชาร์จแบตเตอรี่พร้อมติดต่อศูนย์ควบคุม'
      },
      {
        pageTitle: 'บทที่ 2: การตรวจเช็กรถ 6 ล้อก่อนออกเดินทาง 27 ข้อ',
        body: '• หมวด A (ข้อ 1-9): ตรวจน้ำมันเบรก ลมเบรก เบรคมือ ยางทั้ง 6 เส้น กระจก ไฟสัญญาณ และแตร\n• หมวด B (ข้อ 10-17): หมอนรองล้อ 2 อัน กรวยสะท้อนแสง 2 อัน ถังดับเพลิง 10 ปอนด์เกจ์เขียว ผ้าแดง และ GPS\n• หมวด D (ข้อ 22-27): น้ำมันเครื่อง น้ำหล่อเย็น สภาพผ้าใบ/ตู้บรรทุกสะอาดไม่รั่วซึม'
      },
      {
        pageTitle: 'บทที่ 3: ขั้นตอนรับมือเหตุฉุกเฉินและรถเสียกลางทาง',
        body: '1. เปิดไฟฉุกเฉินทันทีและประคองรถจอดไหล่ทางด้านซ้ายที่ปลอดภัย\n2. นำกรวยสะท้อนแสงและป้ายสามเหลี่ยมไปวางเตือนหลังรถระยะ 50-100 เมตร\n3. โทรแจ้งศูนย์ควบคุม TTMK และถ่ายภาพจุดชำรุดในเมนูแจ้งซ่อมทันที'
      }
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
      {
        pageTitle: 'หน้า 1: การตรวจเช็กระบบแรงดันสูง (High Voltage) ก่อนออกรถ',
        body: '• ตรวจสอบระดับแบตเตอรี่ (SoC %) ให้เพียงพอต่อระยะทางแผนวิ่ง + สำรองไม่ต่ำกว่า 20%\n• ก้มตรวจเคสแบตเตอรี่ใต้ท้องรถต้องไม่บุบหรือมีรอยครูด\n• สายไฟแรงสูงสีส้ม (HV Orange Cable) ห้ามแตะต้องหากพบฉนวนฉีกขาด ให้แจ้งช่างศูนย์ทันที'
      },
      {
        pageTitle: 'หน้า 2: เทคนิคการใช้ Regenerative Braking ประหยัดพลังงาน',
        body: '• ถอนคันเร่งล่วงหน้าอย่างนุ่มนวลเพื่อให้มอเตอร์ปั่นไฟกลับเข้าแบตเตอรี่และช่วยชะลอความเร็วลดความร้อนผ้าเบรก\n• ห้ามลุยน้ำท่วมขังสูงเกินเกณฑ์มาตรฐานโรงงาน (เกินครึ่งล้อ)\n• ขณะเสียบหัวชาร์จ CCS2 ต้องดับระบบขับเคลื่อนและดึงเบรคมือทุกครั้ง'
      }
    ]
  }
];

const docsSyncBus = typeof BroadcastChannel !== 'undefined'
  ? new BroadcastChannel('TTMK_DOCS_SYNC_BUS')
  : null;

const PolicyAndEbookHub = {
  docs: [],
  acks: [], // { ackId, docId, driverId, driverName, vehiclePlate, driverSignatureDataUrl, hasAssistant, assistantName, assistantSignatureDataUrl, acknowledgedAt }
  activePolicyDocId: '',
  includeAssistantSign: false,
  activeEbookId: '',
  activeEbookPageIdx: 0,

  loadLocalDocsAndAcks() {
    try {
      const rawDocs = localStorage.getItem('TTMK_SHARED_DOCS_CATALOG');
      const customDocs = rawDocs ? JSON.parse(rawDocs) : [];
      const mergedMap = new Map();
      DEFAULT_STARTER_DOCS.forEach((d) => mergedMap.set(d.docId, d));
      customDocs.forEach((d) => {
        if (d && d.docId) {
          if (d.deleted) mergedMap.delete(d.docId);
          else mergedMap.set(d.docId, d);
        }
      });
      this.docs = Array.from(mergedMap.values());
    } catch (e) {
      this.docs = DEFAULT_STARTER_DOCS.slice();
    }

    try {
      const rawAcks = localStorage.getItem('TTMK_SHARED_DOC_ACKS');
      this.acks = rawAcks ? JSON.parse(rawAcks) : [];
    } catch (e) {
      this.acks = [];
    }
  },

  async syncDocsAndAcksFromCloud() {
    this.loadLocalDocsAndAcks();
    if (!isAppOnline()) return;
    try {
      // Pull Company_Documents via GViz
      const docRows = await DriverHistoryAnalytics.fetchGvizRows('Company_Documents');
      if (docRows.length > 0) {
        const cloudDocs = [];
        docRows.forEach((r) => {
          const c = r.c || [];
          const v = (i) => (c[i] && c[i].v !== null && c[i].v !== undefined ? String(c[i].v) : '');
          const docId = v(0).trim();
          if (!docId || docId.toLowerCase() === 'doc_id') return;
          let parsedBody = [];
          try { parsedBody = JSON.parse(v(5) || '[]'); } catch (e) { parsedBody = [v(5)]; }
          const docType = v(1).trim() || 'policy';
          cloudDocs.push({
            docId,
            docType,
            title: v(2),
            category: v(3) || 'ประกาศ',
            publishedAt: v(4) || '-',
            content: docType === 'policy' ? (Array.isArray(parsedBody) ? parsedBody : [String(parsedBody)]) : [],
            pages: docType === 'ebook' ? (Array.isArray(parsedBody) ? parsedBody : [{ pageTitle: v(2), body: String(parsedBody) }]) : [],
            attachmentUrl: v(6) || '',
            deleted: v(7) === 'DELETED'
          });
        });
        if (cloudDocs.length > 0) {
          const merged = new Map();
          this.docs.forEach((d) => merged.set(d.docId, d));
          cloudDocs.forEach((cd) => {
            if (cd.deleted) merged.delete(cd.docId);
            else merged.set(cd.docId, cd);
          });
          this.docs = Array.from(merged.values());
          localStorage.setItem('TTMK_SHARED_DOCS_CATALOG', JSON.stringify(this.docs));
        }
      }

      // Pull Document_Acknowledgments via GViz
      const ackRows = await DriverHistoryAnalytics.fetchGvizRows('Document_Acknowledgments');
      if (ackRows.length > 0) {
        const existKeys = new Set(this.acks.map((a) => `${a.docId}|${String(a.driverId).toUpperCase()}`));
        ackRows.forEach((r) => {
          const c = r.c || [];
          const v = (i) => (c[i] && c[i].v !== null && c[i].v !== undefined ? String(c[i].v) : '');
          const docId = v(1).trim();
          const drvId = v(2).trim().toUpperCase();
          if (!docId || !drvId || docId.toLowerCase() === 'doc_id') return;
          const k = `${docId}|${drvId}`;
          if (!existKeys.has(k)) {
            existKeys.add(k);
            this.acks.push({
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
          }
        });
        localStorage.setItem('TTMK_SHARED_DOC_ACKS', JSON.stringify(this.acks));
      }
    } catch (e) {}
    this.refreshHomeBadges();
  },

  initAndRefreshHomeBadges() {
    this.loadLocalDocsAndAcks();
    this.refreshHomeBadges();
    this.syncDocsAndAcksFromCloud();
  },

  getDriverAckForDoc(docId) {
    if (!MobileState.driver) return null;
    const myId = String(MobileState.driver.driverId).toUpperCase();
    return this.acks.find((a) => a.docId === docId && String(a.driverId).toUpperCase() === myId) || null;
  },

  refreshHomeBadges() {
    if (!MobileState.driver) return;
    const policies = this.docs.filter((d) => d.docType === 'policy');
    const ebooks = this.docs.filter((d) => d.docType === 'ebook');
    const pendingCount = policies.filter((p) => !this.getDriverAckForDoc(p.docId)).length;

    const polBadge = document.getElementById('homePendingDocsBadge');
    if (polBadge) {
      if (pendingCount > 0) {
        polBadge.className = 'badge-pill badge-fail';
        polBadge.innerHTML = `รอเซ็นรับทราบ ${pendingCount} เรื่อง`;
      } else {
        polBadge.className = 'badge-pill badge-pass';
        polBadge.innerHTML = `<i class="fa-solid fa-check"></i> รับทราบครบ ${policies.length} เรื่อง`;
      }
    }

    const ebkBadge = document.getElementById('homeEbookCountBadge');
    if (ebkBadge) {
      ebkBadge.className = 'badge-pill badge-pass';
      ebkBadge.textContent = `มีคู่มือ ${ebooks.length} เล่ม`;
    }
  },

  /* ---------------- POLICY LIST & CO-SIGNING (Driver + ผขถ.) ---------------- */
  openPolicyModal(docId = '') {
    this.loadLocalDocsAndAcks();
    this.activePolicyDocId = docId || '';
    this.includeAssistantSign = false;
    document.getElementById('modal-policy-docs').classList.add('active');
    this.renderPolicyModal();
  },

  closePolicyModal() {
    document.getElementById('modal-policy-docs').classList.remove('active');
  },

  toggleAssistantSignSection() {
    this.includeAssistantSign = !this.includeAssistantSign;
    const box = document.getElementById('ackAssistantSignBox');
    const btn = document.getElementById('btnToggleAssistantAck');
    if (box) box.classList.toggle('hidden', !this.includeAssistantSign);
    if (btn) {
      btn.innerHTML = this.includeAssistantSign
        ? '<i class="fa-solid fa-user-minus"></i> ยกเลิกการเพิ่ม ผขถ. (เซ็นเฉพาะ พขร.)'
        : '<i class="fa-solid fa-user-plus"></i> + เพิ่มพนักงานท้ายรถ (ผขถ.) เซ็นรับทราบด้วย';
    }
    if (this.includeAssistantSign) {
      setTimeout(() => ESignPad.init('ackAssistantSignCanvas', ''), 50);
    }
  },

  renderPolicyModal() {
    const container = document.getElementById('policyDocsModalBody');
    if (!container) return;
    const policies = this.docs.filter((d) => d.docType === 'policy');

    if (!this.activePolicyDocId) {
      container.innerHTML = policies.length === 0
        ? '<div class="ent-card" style="text-align:center;">ยังไม่มีเอกสารประกาศจากศูนย์ควบคุม</div>'
        : policies.map((doc) => {
            const ack = this.getDriverAckForDoc(doc.docId);
            return `
              <div class="ent-card" style="border-left:5px solid ${ack ? '#16a34a' : '#7c3aed'};">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.4rem; margin-bottom:0.35rem;">
                  <span class="badge-pill ${ack ? 'badge-pass' : 'badge-warn'}">
                    ${ack ? '✓ เซ็นรับทราบแล้ว' : '⏳ รออ่านและเซ็นรับทราบ'}
                  </span>
                  <span style="font-size:0.75rem; color:var(--text-muted);">${doc.publishedAt || ''}</span>
                </div>
                <div style="font-weight:800; font-size:0.98rem; margin-bottom:0.45rem;">${doc.title}</div>
                ${ack ? `<div style="font-size:0.78rem; color:#15803d; margin-bottom:0.5rem;">รับทราบเมื่อ: ${ack.acknowledgedAt} ${ack.hasAssistant ? '• ผขถ.: ' + ack.assistantName : ''}</div>` : ''}
                <button type="button" class="btn-touch ${ack ? 'btn-outline' : 'btn-primary'}" onclick="PolicyAndEbookHub.openPolicyModal('${doc.docId}')">
                  <i class="fa-solid fa-book-open"></i> ${ack ? 'เปิดอ่านทบทวน / แก้ไขผู้เซ็นร่วม' : 'เปิดอ่านและลงชื่อรับทราบ'}
                </button>
              </div>
            `;
          }).join('');
      return;
    }

    const doc = policies.find((d) => d.docId === this.activePolicyDocId);
    if (!doc) {
      this.activePolicyDocId = '';
      return this.renderPolicyModal();
    }

    const existingAck = this.getDriverAckForDoc(doc.docId);
    const savedAssistantName = (existingAck && existingAck.assistantName) ||
                               (MobileState.driver && MobileState.driver.assistantName) ||
                               localStorage.getItem('TTMK_ASSISTANT_NAME_' + MobileState.driver.driverId) || '';
    this.includeAssistantSign = Boolean(existingAck && existingAck.hasAssistant);

    const paragraphs = Array.isArray(doc.content) ? doc.content : [String(doc.content || '')];

    container.innerHTML = `
      <button type="button" class="btn-touch btn-outline" style="min-height:42px; margin-bottom:0.7rem;" onclick="PolicyAndEbookHub.openPolicyModal('')">
        <i class="fa-solid fa-arrow-left"></i> กลับหน้ารายการประกาศทั้งหมด
      </button>

      <div class="ent-card">
        <span class="badge-pill badge-pass" style="margin-bottom:0.4rem;">${doc.category || 'ประกาศบริษัท'} • ${doc.publishedAt || ''}</span>
        <h3 style="margin:0 0 0.65rem 0; font-size:1.05rem; font-weight:800;">${doc.title}</h3>
        <div style="display:grid; gap:0.55rem; font-size:0.93rem; line-height:1.55; padding:0.75rem; border-radius:0.75rem; background:var(--bg-elevated); border:1px solid var(--border-strong);">
          ${paragraphs.map((p) => `<div>${p}</div>`).join('')}
        </div>
        ${doc.attachmentUrl ? `
          <a href="${doc.attachmentUrl}" target="_blank" rel="noopener" class="btn-touch btn-outline" style="margin-top:0.65rem;">
            <i class="fa-solid fa-paperclip" style="color:#dc2626;"></i> เปิดดูไฟล์เอกสารแนบต้นฉบับ
          </a>
        ` : ''}
      </div>

      <!-- 1. Driver Acknowledgment Signature -->
      <div class="ent-card">
        <div style="font-weight:800; font-size:0.96rem; margin-bottom:0.35rem;">
          1. ลายมือชื่อพนักงานขับรถ (พขร.): ${MobileState.driver.driverName}
        </div>
        <div class="esign-canvas-wrap">
          <canvas id="ackDriverSignCanvas"></canvas>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1.4fr; gap:0.45rem; margin-top:0.5rem;">
          <button type="button" class="btn-touch btn-outline" style="min-height:44px;" onclick="ESignPad.clear('ackDriverSignCanvas')">ล้าง</button>
          <button type="button" class="btn-touch btn-amber" style="min-height:44px;" onclick="ESignPad.drawDataUrl('ackDriverSignCanvas', MobileState.driver.savedSignature || '')">
            <i class="fa-solid fa-stamp"></i> ดึงลายเซ็นประจำตัว
          </button>
        </div>
      </div>

      <!-- 2. Optional Assistant (ผขถ.) Co-Signing Toggle & Signature Pad -->
      <button type="button" id="btnToggleAssistantAck" class="btn-touch btn-outline" style="margin-bottom:0.75rem; border-style:dashed;" onclick="PolicyAndEbookHub.toggleAssistantSignSection()">
        <i class="fa-solid ${this.includeAssistantSign ? 'fa-user-minus' : 'fa-user-plus'}" style="color:#7c3aed;"></i>
        ${this.includeAssistantSign ? 'ยกเลิกการเพิ่ม ผขถ. (เซ็นเฉพาะ พขร.)' : '+ เพิ่มพนักงานท้ายรถ (ผขถ.) เซ็นรับทราบด้วย'}
      </button>

      <div id="ackAssistantSignBox" class="ent-card ${this.includeAssistantSign ? '' : 'hidden'}" style="border:2px solid #7c3aed;">
        <div style="font-weight:800; font-size:0.96rem; color:#7c3aed; margin-bottom:0.45rem;">
          👷 2. ลงชื่อรับทราบสำหรับพนักงานท้ายรถ (ผขถ.)
        </div>
        <div style="margin-bottom:0.55rem;">
          <label class="ent-label" for="ackAssistantNameInput">ชื่อ - นามสกุล พนักงานท้ายรถ (ผขถ.) *</label>
          <input type="text" id="ackAssistantNameInput" class="ent-input" value="${savedAssistantName}" placeholder="ระบุชื่อ-นามสกุล ผขถ.">
        </div>
        <label class="ent-label">ลายมือชื่อ ผขถ. (ใช้นิ้วเซ็นด้านล่าง) *</label>
        <div class="esign-canvas-wrap">
          <canvas id="ackAssistantSignCanvas"></canvas>
        </div>
        <button type="button" class="btn-touch btn-outline" style="min-height:42px; margin-top:0.45rem;" onclick="ESignPad.clear('ackAssistantSignCanvas')">
          <i class="fa-solid fa-eraser"></i> ล้างลายเซ็น ผขถ.
        </button>
      </div>

      <button type="button" class="btn-touch btn-success" onclick="PolicyAndEbookHub.submitPolicyAcknowledgment('${doc.docId}')">
        <i class="fa-solid fa-circle-check"></i> ข้าพเจ้าได้อ่านและลงนามรับทราบเอกสารนี้
      </button>
    `;

    setTimeout(() => {
      const initDrvSig = (existingAck && existingAck.driverSignatureDataUrl) || MobileState.driver.savedSignature || '';
      ESignPad.init('ackDriverSignCanvas', initDrvSig);
      if (this.includeAssistantSign) {
        ESignPad.init('ackAssistantSignCanvas', (existingAck && existingAck.assistantSignatureDataUrl) || '');
      }
    }, 60);
  },

  async submitPolicyAcknowledgment(docId) {
    if (!MobileState.driver) return;
    const drvSig = ESignPad.exportDataUrl('ackDriverSignCanvas');
    if (!drvSig) {
      Swal.fire({ icon: 'warning', title: 'กรุณาลงลายมือชื่อ พขร. ก่อนกดยืนยัน' });
      return;
    }

    let assistantName = '';
    let assistantSig = '';
    if (this.includeAssistantSign) {
      assistantName = (document.getElementById('ackAssistantNameInput')?.value || '').trim();
      assistantSig = ESignPad.exportDataUrl('ackAssistantSignCanvas');
      if (!assistantName || !assistantSig) {
        Swal.fire({ icon: 'warning', title: 'ข้อมูล ผขถ. ไม่ครบถ้วน', text: 'กรุณาระบุชื่อ-นามสกุล ผขถ. และให้ ผขถ. ลงลายมือชื่อให้ครบถ้วน' });
        return;
      }
      MobileState.driver.assistantName = assistantName;
      localStorage.setItem('TTMK_ASSISTANT_NAME_' + MobileState.driver.driverId, assistantName);
    }

    const nowStr = formatThaiDateTime(new Date());
    const ackRecord = {
      ackId: `ACK-${docId}-${MobileState.driver.driverId}-${Date.now()}`,
      docId,
      driverId: MobileState.driver.driverId,
      driverName: MobileState.driver.driverName,
      vehiclePlate: MobileState.driver.vehiclePlate,
      acknowledgedAt: nowStr,
      driverSignatureDataUrl: drvSig,
      hasAssistant: this.includeAssistantSign,
      assistantName,
      assistantSignatureDataUrl: assistantSig
    };

    // Replace previous ack for same docId + driverId
    this.acks = this.acks.filter(
      (a) => !(a.docId === docId && String(a.driverId).toUpperCase() === String(MobileState.driver.driverId).toUpperCase())
    );
    this.acks.push(ackRecord);
    localStorage.setItem('TTMK_SHARED_DOC_ACKS', JSON.stringify(this.acks));

    if (docsSyncBus) {
      try { docsSyncBus.postMessage({ type: 'DOC_ACK_UPDATED', ack: ackRecord }); } catch (e) {}
    }
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'TTMK_DOC_ACK_EVENT', ack: ackRecord }, '*');
      }
    } catch (e) {}

    // Sync to Google Sheet (Document_Acknowledgments) ONLY when deployed GAS supports extV2
    if (isAppOnline() && typeof verifyGasExtV2Capability === 'function') {
      verifyGasExtV2Capability(TTMK_CONFIG.GAS_ALCOHOL_URL).then((extOk) => {
        if (!extOk) return;
        fetch(TTMK_CONFIG.GAS_ALCOHOL_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'saveDocAck', ...ackRecord })
        }).catch(() => {});
      });
    }

    let policyPtsMsg = '';
    if (window.TTMK_POINTS_ENGINE && MobileState && MobileState.driver) {
      try {
        const ptsRes = window.TTMK_POINTS_ENGINE.awardPoints({
          eventType: 'POLICY_ACK',
          driverId: MobileState.driver.driverId,
          driverName: MobileState.driver.driverName,
          vehiclePlate: MobileState.driver.vehiclePlate || '-',
          refId: ackRecord.docId || this.activePolicyDocId || 'POLICY_DOC'
        });
        if (ptsRes && ptsRes.created && ptsRes.entry) {
          policyPtsMsg = ` (+${ptsRes.entry.pointsDelta} แต้มสะสม)`;
          if (window.MobileEnterpriseAddons) window.MobileEnterpriseAddons.refreshPointsBadge();
        }
      } catch (_) {}
    }

    this.refreshHomeBadges();
    this.activePolicyDocId = '';
    this.renderPolicyModal();

    Swal.fire({
      icon: 'success',
      title: 'บันทึกลงนามรับทราบสำเร็จ!',
      text: (this.includeAssistantSign
        ? `ส่งลายเซ็นรับทราบของ ${MobileState.driver.driverName} และ ผขถ. (${assistantName}) เข้าศูนย์ควบคุมแล้ว`
        : 'ส่งสถานะการเซ็นรับทราบเข้าศูนย์ควบคุมเรียบร้อยแล้ว') + policyPtsMsg,
      timer: 2000,
      showConfirmButton: false
    });
  },

  /* ---------------- E-BOOK SAFETY MANUAL READER ---------------- */
  openEbookModal(ebookId = '') {
    this.loadLocalDocsAndAcks();
    this.activeEbookId = ebookId || '';
    this.activeEbookPageIdx = 0;
    document.getElementById('modal-ebook-reader').classList.add('active');
    this.renderEbookModal();
  },

  closeEbookModal() {
    document.getElementById('modal-ebook-reader').classList.remove('active');
  },

  stepEbookPage(delta) {
    const book = this.docs.find((d) => d.docId === this.activeEbookId);
    if (!book) return;
    const pages = book.pages || [];
    const next = this.activeEbookPageIdx + delta;
    if (next >= 0 && next < pages.length) {
      this.activeEbookPageIdx = next;
      this.renderEbookModal();
    }
  },

  renderEbookModal() {
    const container = document.getElementById('ebookModalBody');
    if (!container) return;
    const ebooks = this.docs.filter((d) => d.docType === 'ebook');

    if (!this.activeEbookId) {
      container.innerHTML = ebooks.length === 0
        ? '<div class="ent-card" style="text-align:center;">ยังไม่มีคู่มือ E-Book ในชั้นหนังสือ</div>'
        : `<div style="display:grid; gap:0.7rem;">
            ${ebooks.map((bk) => `
              <div class="ent-card" style="display:flex; gap:0.85rem; align-items:center; border-left:6px solid #0d9488;">
                <div style="width:3.6rem; height:4.6rem; border-radius:0.6rem; background:linear-gradient(135deg,#0d9488,#0f172a); color:#fff; display:flex; flex-direction:column; align-items:center; justify-content:center; flex-shrink:0; font-weight:800;">
                  <i class="fa-solid fa-book" style="font-size:1.35rem;"></i>
                  <span style="font-size:0.65rem; margin-top:3px;">E-BOOK</span>
                </div>
                <div style="flex:1; min-width:0;">
                  <span class="badge-pill badge-pass" style="font-size:0.72rem;">${bk.category || 'คู่มือความปลอดภัย'} • ${(bk.pages || []).length} หน้า</span>
                  <div style="font-weight:800; font-size:0.96rem; margin:0.3rem 0 0.5rem 0;">${bk.title}</div>
                  <button type="button" class="btn-touch btn-primary" style="min-height:44px; font-size:0.88rem;" onclick="PolicyAndEbookHub.openEbookModal('${bk.docId}')">
                    <i class="fa-solid fa-book-open-reader"></i> เปิดอ่าน E-Book
                  </button>
                </div>
              </div>
            `).join('')}
          </div>`;
      return;
    }

    const book = ebooks.find((d) => d.docId === this.activeEbookId);
    if (!book) {
      this.activeEbookId = '';
      return this.renderEbookModal();
    }

    const pages = (book.pages && book.pages.length > 0) ? book.pages : [{ pageTitle: book.title, body: 'เปิดดูไฟล์คู่มือแนบด้านล่าง' }];
    const p = pages[this.activeEbookPageIdx] || pages[0];

    container.innerHTML = `
      <button type="button" class="btn-touch btn-outline" style="min-height:42px; margin-bottom:0.7rem;" onclick="PolicyAndEbookHub.openEbookModal('')">
        <i class="fa-solid fa-arrow-left"></i> กลับชั้นหนังสือ E-Book
      </button>

      <div class="ent-card" style="min-height:340px; display:flex; flex-direction:column; justify-content:space-between; border-top:5px solid #0d9488;">
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem;">
            <span class="badge-pill badge-pass">${book.category || 'คู่มือความปลอดภัย'}</span>
            <span style="font-weight:800; font-size:0.85rem; color:var(--brand-primary);">หน้า ${this.activeEbookPageIdx + 1} / ${pages.length}</span>
          </div>
          <h3 style="margin:0 0 0.35rem 0; font-size:1rem; color:var(--text-secondary);">${book.title}</h3>
          <div style="font-weight:800; font-size:1.08rem; margin-bottom:0.75rem; padding-bottom:0.5rem; border-bottom:1.5px solid var(--border-strong);">
            ${p.pageTitle || `หน้าที่ ${this.activeEbookPageIdx + 1}`}
          </div>
          ${p.imageUrl ? `<img src="${p.imageUrl}" alt="หน้าคู่มือ" style="width:100%; border-radius:0.65rem; margin-bottom:0.65rem;">` : ''}
          <div style="font-size:0.96rem; line-height:1.65; white-space:pre-line;">${p.body || ''}</div>
        </div>

        <div style="margin-top:1.2rem;">
          ${book.attachmentUrl ? `
            <a href="${book.attachmentUrl}" target="_blank" rel="noopener" class="btn-touch btn-outline" style="margin-bottom:0.6rem;">
              <i class="fa-solid fa-file-pdf" style="color:#dc2626;"></i> เปิดไฟล์คู่มือฉบับเต็ม (PDF / รูปภาพ)
            </a>
          ` : ''}
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.5rem;">
            <button type="button" class="btn-touch btn-outline" ${this.activeEbookPageIdx <= 0 ? 'disabled' : ''} onclick="PolicyAndEbookHub.stepEbookPage(-1)">
              <i class="fa-solid fa-chevron-left"></i> หน้าก่อนหน้า
            </button>
            <button type="button" class="btn-touch btn-primary" ${this.activeEbookPageIdx >= pages.length - 1 ? 'disabled' : ''} onclick="PolicyAndEbookHub.stepEbookPage(1)">
              หน้าถัดไป <i class="fa-solid fa-chevron-right"></i>
            </button>
          </div>
        </div>
      </div>
    `;
  }
};

if (docsSyncBus) {
  docsSyncBus.onmessage = () => {
    PolicyAndEbookHub.loadLocalDocsAndAcks();
    PolicyAndEbookHub.refreshHomeBadges();
  };
}
window.addEventListener('storage', (ev) => {
  if (ev.key === 'TTMK_SHARED_DOCS_CATALOG' || ev.key === 'TTMK_SHARED_DOC_ACKS') {
    PolicyAndEbookHub.loadLocalDocsAndAcks();
    PolicyAndEbookHub.refreshHomeBadges();
  }
});


/* ==========================================================================
   3. OTA APP VERSION CHECKER, AUTO-UPDATE POPUP, HEARTBEAT & DEVELOPER CREDIT
   ========================================================================== */
const versionBus = typeof BroadcastChannel !== 'undefined'
  ? new BroadcastChannel('TTMK_APP_VERSION_BUS')
  : null;

const PUBLIC_OTA_BASE_URL = 'https://closec16522.github.io/TTMK-Control-Center/TTMK-Mobile';
const PUBLIC_APK_DOWNLOAD_URL = `${PUBLIC_OTA_BASE_URL}/TTMK-Mobile-Driver.apk`;
const PUBLIC_VERSION_JSON_URL = `${PUBLIC_OTA_BASE_URL}/version.json`;

const AppVersionUpdater = {
  deviceKey: '',
  promptOpen: false,

  isRunningInsideNativeApk() {
    return Boolean(
      (window.AndroidNativeUpdater && typeof window.AndroidNativeUpdater.isNativeApk === 'function') ||
      window.location.hostname === 'ttmk-driver.local' ||
      window.location.protocol === 'file:'
    );
  },

  hasNativeBridge() {
    return Boolean(
      window.AndroidNativeUpdater &&
      typeof window.AndroidNativeUpdater.startInstantOtaUpdate === 'function' &&
      typeof window.AndroidNativeUpdater.downloadAndInstallApk === 'function'
    );
  },

  getOrCreateDeviceKey() {
    if (this.deviceKey) return this.deviceKey;
    let k = localStorage.getItem('TTMK_UNIQUE_DEVICE_ID');
    if (!k) {
      k = 'DEV-' + Math.random().toString(36).slice(2, 8).toUpperCase();
      localStorage.setItem('TTMK_UNIQUE_DEVICE_ID', k);
    }
    this.deviceKey = k;
    return k;
  },

  getInstalledVersion() {
    const codeVer = TTMK_CONFIG.APP_VERSION || '2.4.2';
    if (localStorage.getItem('TTMK_SIMULATE_OUTDATED_MODE') === '1') {
      return localStorage.getItem('TTMK_INSTALLED_APP_VERSION') || '2.3.0';
    }
    let bestVer = codeVer;
    try {
      if (this.hasNativeBridge() && typeof window.AndroidNativeUpdater.getActiveOtaVersion === 'function') {
        const otaVer = window.AndroidNativeUpdater.getActiveOtaVersion();
        if (otaVer && this.compareVersions(bestVer, otaVer) < 0) bestVer = otaVer;
      }
    } catch (e) {}

    const stored = localStorage.getItem('TTMK_INSTALLED_APP_VERSION');
    if (stored && this.compareVersions(bestVer, stored) < 0) {
      bestVer = stored;
    } else if (stored !== bestVer) {
      localStorage.setItem('TTMK_INSTALLED_APP_VERSION', bestVer);
    }
    return bestVer;
  },

  detectPlatformLabel() {
    const ua = navigator.userAgent || '';
    if (this.isRunningInsideNativeApk()) return 'Android APK (Native)';
    if (window.parent && window.parent !== window) return 'Phone Simulator (PC)';
    if (/Android/i.test(ua)) return 'Android Browser / PWA';
    if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS Safari / PWA';
    return 'Web Browser';
  },

  compareVersions(vA, vB) {
    const clean = (v) => String(v || '0.0.0').replace(/^v/i, '').split(/[^0-9]+/).map((n) => parseInt(n, 10) || 0);
    const a = clean(vA);
    const b = clean(vB);
    for (let i = 0; i < 3; i++) {
      if ((a[i] || 0) < (b[i] || 0)) return -1;
      if ((a[i] || 0) > (b[i] || 0)) return 1;
    }
    return 0;
  },

  updateHeaderVersionBadge(latestVer = '') {
    const installed = this.getInstalledVersion();
    const btn = document.getElementById('btnTopUpdateApp');
    const lbl = document.getElementById('btnTopUpdateLabel');
    if (!btn || !lbl) return;

    const hasNewer = latestVer && this.compareVersions(installed, latestVer) < 0;
    if (hasNewer) {
      btn.style.background = '#f59e0b';
      btn.style.color = '#0f172a';
      btn.style.borderColor = '#d97706';
      lbl.textContent = `อัปเดต v${latestVer}!`;
    } else {
      btn.style.background = '';
      btn.style.color = '';
      btn.style.borderColor = '';
      lbl.textContent = `v${installed}`;
    }
  },

  async fetchLatestControlCenterRelease() {
    let release = {
      version: TTMK_CONFIG.APP_VERSION || '2.4.2',
      notes: 'รองรับกดปุ่ม Update อัปเดตแอปอัตโนมัติในเครื่อง Android (.APK) + ตรวจแอลกอฮอล์หลายรอบ/วัน',
      apkUrl: PUBLIC_APK_DOWNLOAD_URL,
      otaBaseUrl: PUBLIC_OTA_BASE_URL,
      publishedAt: ''
    };

    // 1. Check live GitHub Pages version.json (works directly inside Native Android .APK & all browsers!)
    if (isAppOnline()) {
      try {
        const vUrl = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
          ? `./version.json?t=${Date.now()}`
          : `${PUBLIC_VERSION_JSON_URL}?t=${Date.now()}`;
        const resp = await fetch(vUrl, { cache: 'no-store' });
        if (resp.ok) {
          const remoteMeta = await resp.json();
          if (remoteMeta && remoteMeta.version && this.compareVersions(release.version, remoteMeta.version) <= 0) {
            release = Object.assign({}, release, remoteMeta, {
              apkUrl: remoteMeta.apkUrl || PUBLIC_APK_DOWNLOAD_URL,
              otaBaseUrl: remoteMeta.otaBaseUrl || PUBLIC_OTA_BASE_URL
            });
            localStorage.setItem('TTMK_CONTROL_CENTER_RELEASE_META', JSON.stringify(release));
          }
        }
      } catch (e) {}
    }

    // 2. Check localStorage shared release meta (instant when Admin publishes from Control Center / Simulator)
    try {
      const localMeta = localStorage.getItem('TTMK_CONTROL_CENTER_RELEASE_META');
      if (localMeta) {
        const parsed = JSON.parse(localMeta);
        if (parsed && parsed.version && this.compareVersions(release.version, parsed.version) < 0) {
          release = Object.assign({}, release, parsed);
        }
      }
    } catch (e) {}

    // 3. Check Cloud Google Sheet (App_Version_Control via GViz) if configured
    if (isAppOnline()) {
      try {
        const rows = await DriverHistoryAnalytics.fetchGvizRows('App_Version_Control');
        if (rows.length > 0) {
          const c = rows[0].c || [];
          const v = (i) => (c[i] && c[i].v !== null && c[i].v !== undefined ? String(c[i].v).trim() : '');
          const sheetVer = v(0);
          if (sheetVer && sheetVer.toLowerCase() !== 'latest_version') {
            if (this.compareVersions(release.version, sheetVer) < 0) {
              release = {
                version: sheetVer,
                notes: v(1) || release.notes,
                apkUrl: (v(2) && v(2).startsWith('http')) ? v(2) : PUBLIC_APK_DOWNLOAD_URL,
                otaBaseUrl: PUBLIC_OTA_BASE_URL,
                publishedAt: v(3) || ''
              };
              localStorage.setItem('TTMK_CONTROL_CENTER_RELEASE_META', JSON.stringify(release));
            }
          }
        }
      } catch (e) {}
    }

    if (!release.apkUrl || !release.apkUrl.startsWith('http')) {
      release.apkUrl = PUBLIC_APK_DOWNLOAD_URL;
    }

    this.updateHeaderVersionBadge(release.version);
    return release;
  },

  async checkAndPromptUpdate(isManualClick = false) {
    if (this.promptOpen && !isManualClick) return;
    const installed = this.getInstalledVersion();
    const release = await this.fetchLatestControlCenterRelease();
    const isOutdated = this.compareVersions(installed, release.version) < 0;
    const isApk = this.isRunningInsideNativeApk();

    if (!isOutdated) {
      if (isManualClick && window.Swal) {
        if (isApk) {
          const r = await Swal.fire({
            icon: 'success',
            title: `แอป Android เป็นเวอร์ชันล่าสุดแล้ว (v${installed})`,
            html: `
              <div style="font-size:0.88rem; color:#475569; line-height:1.5;">
                เชื่อมต่อศูนย์ควบคุม TTMK เรียบร้อย หากต้องการดึงไฟล์อัปเดตซ้ำหรือโหลดไฟล์ <code>.APK</code> มาติดตั้งทับ สามารถเลือกได้ทันที:
              </div>
            `,
            showDenyButton: true,
            showCancelButton: true,
            confirmButtonColor: '#16a34a',
            denyButtonColor: '#0284c7',
            confirmButtonText: '⚡ อัปเดตซิงก์ในแอปทันที',
            denyButtonText: '📥 โหลดไฟล์ .APK ติดตั้งทับ',
            cancelButtonText: 'ปิด'
          });
          if (r.isConfirmed) {
            await this.performHotUpdate(release.version, release.apkUrl, release.otaBaseUrl);
          } else if (r.isDenied) {
            await this.performNativeApkDownload(release.apkUrl, release.version);
          }
        } else {
          Swal.fire({
            icon: 'success',
            title: `แอปเป็นเวอร์ชันล่าสุดแล้ว (v${installed})`,
            html: `<div style="font-size:0.88rem; color:#475569;">เชื่อมต่อกับศูนย์ควบคุม TTMK เรียบร้อย ไม่มีรายการอัปเดตค้าง</div>`,
            showCancelButton: true,
            confirmButtonText: 'ตกลง',
            cancelButtonText: 'บังคับรีโหลดแคชใหม่'
          }).then((r) => {
            if (r.dismiss === Swal.DismissReason.cancel) {
              this.performHotUpdate(release.version, release.apkUrl, release.otaBaseUrl);
            }
          });
        }
      }
      return;
    }

    if (!window.Swal) return;
    this.promptOpen = true;
    const res = await Swal.fire({
      icon: 'info',
      title: `🚀 พบอัปเดตเวอร์ชันใหม่ v${release.version}`,
      html: `
        <div style="text-align:left; font-size:0.9rem; line-height:1.5;">
          <div style="margin-bottom:0.45rem;">เวอร์ชันเครื่องของคุณ: <strong style="color:#dc2626;">v${installed} (เวอร์ชันเก่า)</strong> &rarr; เวอร์ชันล่าสุด: <strong style="color:#16a34a;">v${release.version}</strong></div>
          <div style="padding:0.65rem; border-radius:0.6rem; background:#f8fafc; border:1px solid #cbd5e1; color:#1e293b; font-size:0.84rem;">
            <strong>รายการปรับปรุงจากศูนย์ควบคุม:</strong><br>${release.notes || 'อัปเดตฟังก์ชันใหม่และแก้ไขข้อผิดพลาด'}
          </div>
          <div style="font-size:0.78rem; color:#64748b; margin-top:0.45rem;">* ข้อมูลการล็อกอิน ประวัติรายงาน และลายเซ็นของคุณจะไม่สูญหาย</div>
        </div>
      `,
      showDenyButton: isApk,
      showCancelButton: true,
      confirmButtonColor: '#16a34a',
      denyButtonColor: '#0284c7',
      cancelButtonColor: '#64748b',
      confirmButtonText: isApk ? '⚡ Update อัปเดตในแอปทันที' : '🚀 Update อัปเดตทันที',
      denyButtonText: '📥 โหลดไฟล์ .APK ติดตั้งทับ',
      cancelButtonText: 'ยกเลิก (ไว้ทีหลัง)',
      allowOutsideClick: false
    });
    this.promptOpen = false;

    if (res.isConfirmed) {
      await this.performHotUpdate(release.version, release.apkUrl, release.otaBaseUrl);
    } else if (res.isDenied) {
      await this.performNativeApkDownload(release.apkUrl, release.version);
    }
  },

  async performNativeApkDownload(apkUrl = PUBLIC_APK_DOWNLOAD_URL, targetVersion = '') {
    const finalUrl = (apkUrl && apkUrl.startsWith('http')) ? apkUrl : PUBLIC_APK_DOWNLOAD_URL;

    if (this.hasNativeBridge()) {
      if (window.Swal) {
        Swal.fire({
          title: `กำลังดาวน์โหลดไฟล์ติดตั้ง Android (.APK)${targetVersion ? ' v' + targetVersion : ''}...`,
          html: `
            <div style="font-size:0.86rem; color:#475569; margin-bottom:0.6rem;" id="nativeApkProgText">กำลังเชื่อมต่อเซิร์ฟเวอร์ดาวน์โหลด...</div>
            <div style="width:100%; height:12px; background:#e2e8f0; border-radius:999px; overflow:hidden;">
              <div id="nativeApkProgBar" style="width:8%; height:100%; background:#16a34a; transition:width 0.2s;"></div>
            </div>
          `,
          allowOutsideClick: false,
          showConfirmButton: false
        });
      }

      window.__onTtmkNativeUpdateEvent = (ev) => {
        if (!ev) return;
        const bar = document.getElementById('nativeApkProgBar');
        const txt = document.getElementById('nativeApkProgText');
        if (ev.type === 'apk_progress') {
          if (bar) bar.style.width = `${ev.percent}%`;
          if (txt) txt.textContent = `ดาวน์โหลดแล้ว ${ev.kb} / ${ev.totalKb} KB (${ev.percent}%)`;
        } else if (ev.type === 'apk_need_install_permission') {
          if (window.Swal) {
            Swal.fire({
              icon: 'info',
              title: 'กรุณากดเปิดสวิตช์ "อนุญาตจากแหล่งนี้" 1 ครั้ง',
              text: 'เมื่อกดอนุญาตแล้วกดย้อนกลับ ระบบจะเปิดหน้าติดตั้งอัปเดตแอปให้อัตโนมัติทันทีครับ'
            });
          }
        } else if (ev.type === 'apk_ready') {
          if (window.Swal) {
            Swal.fire({
              icon: 'success',
              title: 'ดาวน์โหลดไฟล์ .APK สำเร็จ!',
              text: 'กำลังเปิดหน้าต่างติดตั้งอัปเดตของระบบ Android กดปุ่ม "อัปเดต (Update)" ได้เลยครับ',
              timer: 3000,
              showConfirmButton: true,
              confirmButtonText: 'ตกลง'
            });
          }
        } else if (ev.type === 'apk_error') {
          if (window.Swal) {
            Swal.fire({
              icon: 'warning',
              title: 'สลับไปดาวน์โหลดผ่านเบราว์เซอร์เครื่อง',
              text: ev.message || 'กำลังเปิดลิงก์ดาวน์โหลดไฟล์ .APK โดยตรง',
              confirmButtonText: 'ดาวน์โหลด .APK'
            }).then(() => {
              window.location.href = finalUrl;
            });
          }
        }
      };

      window.AndroidNativeUpdater.downloadAndInstallApk(finalUrl);
      return;
    }

    // Fallback for older APK or Android browser: trigger direct APK file download
    const a = document.createElement('a');
    a.href = finalUrl;
    a.download = 'TTMK-Mobile-Driver.apk';
    a.target = '_blank';
    document.body.appendChild(a);
    a.click();
    a.remove();
  },

  async performHotUpdate(targetVersion, apkUrl = PUBLIC_APK_DOWNLOAD_URL, otaBaseUrl = PUBLIC_OTA_BASE_URL) {
    localStorage.removeItem('TTMK_SIMULATE_OUTDATED_MODE');

    // Case 1: Native Android APK with Native OTA Bridge -> instant 1.5s live update inside the APK!
    if (this.hasNativeBridge()) {
      const remoteBase = (otaBaseUrl && otaBaseUrl.startsWith('http')) ? otaBaseUrl : PUBLIC_OTA_BASE_URL;
      if (window.Swal) {
        Swal.fire({
          title: `⚡ กำลังอัปเดตแอปเป็น v${targetVersion}...`,
          html: `
            <div style="font-size:0.86rem; color:#475569; margin-bottom:0.6rem;" id="nativeOtaProgText">กำลังดึงชุดคำสั่งล่าสุดเข้าแอปโดยตรง...</div>
            <div style="width:100%; height:12px; background:#e2e8f0; border-radius:999px; overflow:hidden;">
              <div id="nativeOtaProgBar" style="width:10%; height:100%; background:#0284c7; transition:width 0.2s;"></div>
            </div>
          `,
          allowOutsideClick: false,
          showConfirmButton: false
        });
      }

      window.__onTtmkNativeUpdateEvent = (ev) => {
        if (!ev) return;
        const bar = document.getElementById('nativeOtaProgBar');
        const txt = document.getElementById('nativeOtaProgText');
        if (ev.type === 'ota_progress') {
          if (bar) bar.style.width = `${ev.percent}%`;
          if (txt) txt.textContent = `กำลังอัปเดตไฟล์ (${ev.percent}%): ${ev.file}`;
        } else if (ev.type === 'ota_complete') {
          localStorage.setItem('TTMK_INSTALLED_APP_VERSION', targetVersion);
          if (txt) txt.textContent = `อัปเดตเป็น v${targetVersion} สำเร็จ! กำลังเปิดแอปใหม่...`;
        } else if (ev.type === 'ota_error') {
          // If OTA file fetch fails for any reason, automatically offer 1-click APK download fallback!
          this.performNativeApkDownload(apkUrl, targetVersion);
        }
      };

      window.AndroidNativeUpdater.startInstantOtaUpdate(remoteBase, targetVersion);
      return;
    }

    // Case 2: Older Native APK (before v2.4.2 without AndroidNativeUpdater) -> trigger direct .APK download!
    if (this.isRunningInsideNativeApk()) {
      await this.performNativeApkDownload(apkUrl, targetVersion);
      return;
    }

    // Case 3: Web / PWA -> unregister old Service Worker, purge Cache Storage, reload fresh version
    if (window.Swal) {
      Swal.fire({ title: `กำลังอัปเดตเป็นเวอร์ชัน v${targetVersion}...`, text: 'กำลังล้างแคชเก่าและดึงชุดคำสั่งล่าสุดจากศูนย์ควบคุม', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    }

    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        for (const r of regs) {
          await r.update().catch(() => {});
          await r.unregister().catch(() => {});
        }
      }
      if (window.caches && caches.keys) {
        const keys = await caches.keys();
        for (const k of keys) await caches.delete(k);
      }
    } catch (e) {}

    localStorage.setItem('TTMK_INSTALLED_APP_VERSION', targetVersion);
    await this.sendDeviceHeartbeat(targetVersion);

    setTimeout(() => {
      const base = window.location.href.split('?')[0];
      window.location.replace(`${base}?updated=${encodeURIComponent(targetVersion)}&t=${Date.now()}`);
    }, 650);
  },

  async sendDeviceHeartbeat(overrideVer = '') {
    const ver = overrideVer || this.getInstalledVersion();
    const drv = MobileState.driver;
    const key = drv ? `DRV-${drv.driverId}` : this.getOrCreateDeviceKey();
    const payload = {
      deviceKey: key,
      driverId: drv ? drv.driverId : '-',
      driverName: drv ? drv.driverName : 'เปิดหน้า Login (รอเข้าสู่ระบบ)',
      vehiclePlate: drv ? drv.vehiclePlate : '-',
      appVersion: ver,
      platformLabel: this.detectPlatformLabel(),
      lastSeenEpoch: Date.now(),
      lastSeenTH: formatThaiDateTime(new Date())
    };

    // 1. Update local shared heartbeat registry (instant visibility in Simulator & Control Center)
    try {
      const map = JSON.parse(localStorage.getItem('TTMK_DEVICE_HEARTBEATS_MAP') || '{}');
      map[key] = payload;
      localStorage.setItem('TTMK_DEVICE_HEARTBEATS_MAP', JSON.stringify(map));
    } catch (e) {}

    if (versionBus) {
      try { versionBus.postMessage({ type: 'DEVICE_HEARTBEAT', heartbeat: payload }); } catch (e) {}
    }
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'TTMK_DEVICE_HEARTBEAT', heartbeat: payload }, '*');
      }
    } catch (e) {}

    // 2. Sync to Google Sheet (Mobile_Device_Heartbeats) ONLY when deployed GAS supports extV2 AND throttled to >= 180s
    if (isAppOnline() && typeof verifyGasExtV2Capability === 'function') {
      const nowMs = Date.now();
      const forceCloud = Boolean(overrideVer) || (this._lastCloudHbKey !== `${key}|${ver}`);
      if (forceCloud || !this._lastCloudHbAt || (nowMs - this._lastCloudHbAt >= 180000)) {
        this._lastCloudHbAt = nowMs;
        this._lastCloudHbKey = `${key}|${ver}`;
        verifyGasExtV2Capability(TTMK_CONFIG.GAS_ALCOHOL_URL).then((extOk) => {
          if (!extOk) return;
          fetch(TTMK_CONFIG.GAS_ALCOHOL_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'saveAppHeartbeat', ...payload })
          }).catch(() => {});
        });
      }
    }
  },

  openDeveloperCreditModal() {
    if (!window.Swal) return;
    const ver = this.getInstalledVersion();
    Swal.fire({
      title: 'TTMK Mobile — Driver Edition',
      html: `
        <div style="font-size:0.9rem; line-height:1.6; text-align:center;">
          <div style="font-weight:800; color:#0284c7; font-size:1rem;">หจก. ทั่วไทยขนส่งมงคล</div>
          <div style="font-size:0.82rem; color:#64748b; margin-bottom:0.75rem;">Enterprise Safety & Logistics Mobile Platform • เวอร์ชัน <strong>v${ver}</strong></div>

          <div style="padding:0.85rem; border-radius:0.85rem; background:#0f172a; color:#f8fafc; border:1px solid #334155; margin-bottom:0.75rem;">
            <div style="font-size:0.75rem; color:#38bdf8; font-weight:700; letter-spacing:0.04em;">SYSTEM ARCHITECT & DEVELOPER</div>
            <div style="font-size:1.05rem; font-weight:800; margin-top:0.2rem;">Dev by Taweesak.kom</div>
            <div style="margin-top:0.35rem;">
              <a href="tel:0623285963" style="display:inline-flex; align-items:center; gap:0.4rem; padding:0.35rem 0.85rem; border-radius:999px; background:#16a34a; color:#ffffff; text-decoration:none; font-weight:800; font-size:0.86rem;">
                <i class="fa-solid fa-phone"></i> 062-3285963
              </a>
            </div>
          </div>

          <button type="button" onclick="Swal.close(); AppVersionUpdater.checkAndPromptUpdate(true);"
                  style="width:100%; padding:0.6rem; border-radius:0.65rem; border:1px solid #0284c7; background:#f0f9ff; color:#0369a1; font-weight:800; font-size:0.86rem; cursor:pointer;">
            🔄 ตรวจสอบอัปเดตเวอร์ชันล่าสุดจากศูนย์ควบคุม
          </button>
        </div>
      `,
      confirmButtonText: 'ปิดหน้าต่าง'
    });
  },

  init() {
    this.updateHeaderVersionBadge();
    this.sendDeviceHeartbeat();
    setTimeout(() => this.checkAndPromptUpdate(false), 1200);

    // Periodic heartbeat & remote release check every 25s
    setInterval(() => {
      this.sendDeviceHeartbeat();
      this.checkAndPromptUpdate(false);
    }, 25000);

    if (versionBus) {
      versionBus.onmessage = (ev) => {
        if (ev.data && ev.data.type === 'NEW_RELEASE_PUBLISHED') {
          this.checkAndPromptUpdate(false);
        }
      };
    }
    window.addEventListener('message', (ev) => {
      if (ev.data && ev.data.type === 'TTMK_FORCE_CHECK_UPDATE') {
        this.checkAndPromptUpdate(false);
      }
    });
    window.addEventListener('storage', (ev) => {
      if (ev.key === 'TTMK_CONTROL_CENTER_RELEASE_META') {
        this.checkAndPromptUpdate(false);
      }
    });
  }
};

document.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => AppVersionUpdater.init(), 350);
});
