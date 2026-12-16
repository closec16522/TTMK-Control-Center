/**
 * =========================================================================
 * TTMK Enterprise Control Center — Admin Driver Chat, WebRTC VoIP & LINE OA Hub
 * หจก. ทั่วไทยขนส่งมงคล (Desktop Omnichannel Dispatcher Console)
 *
 * Features:
 * 1. Real-time 1:1 Chat with TTMK Mobile Drivers (Text, Photos, Quick Replies)
 *    - Instant local sync (BroadcastChannel + IndexedDB + localStorage mirror)
 *    - Cross-device cloud sync via Google Sheets (Mobile_Chat_Logs GViz + GAS)
 *    - Live Toast Alerts + Sound Chime + Unread Red Badges across all tabs
 * 2. Live WebRTC VoIP Audio Receiver & Dialer (PeerJS 'ttmk-voip-control-center-hq')
 * 3. LINE Official Account (LINE OA) Desktop Suite for PC Admins:
 *    - 1-Click Docked Companion Window for Official LINE OA Chat (chat.line.biz)
 *    - Direct LINE OA Manager (manager.line.biz) launcher
 *    - Built-in LINE Messaging API Push / Broadcast Composer + Webhook Inbox (LINE_OA_Logs)
 * =========================================================================
 */
(function () {
  'use strict';

  const SPREADSHEET_ID = '1JM-i8_nrGR7-VDEY82QZ5l5JMJTIBOIsuqOSQSrcD3Y';
  const GAS_CHAT_AND_LINE_URL =
    (window.CONFIG && window.CONFIG.GAS_URL) ||
    'https://script.google.com/macros/s/AKfycbxbyJ1yWNodowMh-OLxqBuFvH-Pk-TLwg7dRv_lwT7bbTJBu5MH_lhqxE3KwJ7lDH407g/exec';

  const ADMIN_PEER_ID = 'ttmk-voip-control-center-hq';
  const PEER_PREFIX = 'ttmk-voip-';

  const ChatHubState = {
    activeChannelTab: 'mobile', // 'mobile' | 'lineoa'
    selectedDriverId: '',
    searchQuery: '',
    filterUnreadOnly: false,
    messages: [], // Unified array of { msgId, driverId, driverName, vehiclePlate, sender, senderName, text, photoUrl, createdAt, timeLabel }
    unreadByDriver: {}, // { [DRV_ID]: count }
    lastReadEpochByDriver: JSON.parse(localStorage.getItem('TTMK_ADMIN_CHAT_LAST_READ') || '{}'),
    seenMsgIds: new Set(),
    aiAutoReplyEnabled: localStorage.getItem('TTMK_ADMIN_LIVE_CHAT_MODE') !== 'human_only',
    lineOaLogs: [],
    lineOaId: localStorage.getItem('TTMK_LINE_OA_BASIC_ID') || '@ttmk-logistics',
    peer: null,
    activeVoipCall: null,
    localMicStream: null,
    voipTimer: null,
    voipSec: 0
  };

  const chatBus = typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('TTMK_REALTIME_CHAT_BUS')
    : null;

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatNowTH(dateObj = new Date()) {
    return dateObj.toLocaleString('th-TH', {
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    });
  }

  function playIncomingChatChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(740, ctx.currentTime);
      osc.frequency.setValueAtTime(988, ctx.currentTime + 0.09);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch (e) {}
  }

  // =========================================================================
  // 1. SHARED INDEXEDDB + LOCALSTORAGE MIRROR + CLOUD GVIZ SYNC
  // =========================================================================
  function readMobileIndexedDbMessages() {
    return new Promise((resolve) => {
      if (!window.indexedDB) return resolve([]);
      try {
        const req = indexedDB.open('TTMK_Enterprise_Mobile_DB', 1);
        req.onsuccess = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains('chat_messages')) {
            db.close();
            return resolve([]);
          }
          const tx = db.transaction('chat_messages', 'readonly');
          const getAll = tx.objectStore('chat_messages').getAll();
          getAll.onsuccess = () => {
            db.close();
            resolve(getAll.result || []);
          };
          getAll.onerror = () => { db.close(); resolve([]); };
        };
        req.onerror = () => resolve([]);
      } catch (err) {
        resolve([]);
      }
    });
  }

  function writeMessageToSharedStores(msgObj) {
    // 1. Write to localStorage mirror
    try {
      const raw = localStorage.getItem('TTMK_SHARED_CHAT_MIRROR');
      const arr = raw ? JSON.parse(raw) : [];
      if (!arr.some((x) => x.msgId === msgObj.msgId)) {
        arr.push(msgObj);
        if (arr.length > 250) arr.splice(0, arr.length - 250);
        localStorage.setItem('TTMK_SHARED_CHAT_MIRROR', JSON.stringify(arr));
      }
    } catch (e) {}

    // 2. Write directly to TTMK_Enterprise_Mobile_DB IndexedDB if on same origin
    try {
      const req = indexedDB.open('TTMK_Enterprise_Mobile_DB', 1);
      req.onsuccess = (e) => {
        const db = e.target.result;
        if (db.objectStoreNames.contains('chat_messages')) {
          const tx = db.transaction('chat_messages', 'readwrite');
          tx.objectStore('chat_messages').put(msgObj);
          tx.oncomplete = () => db.close();
        } else {
          db.close();
        }
      };
    } catch (e) {}

    // 3. Broadcast immediately to all open tabs & Simulator iframes
    if (chatBus) {
      try { chatBus.postMessage({ type: 'NEW_CHAT_MESSAGE', message: msgObj }); } catch (e) {}
    }
    const simFrame = document.getElementById('ccPhoneSimulatorFrame');
    if (simFrame && simFrame.contentWindow) {
      try { simFrame.contentWindow.postMessage({ type: 'TTMK_ADMIN_CHAT_PUSH', message: msgObj }, '*'); } catch (e) {}
    }
  }

  function mergeMessages(list, triggerAlertOnNewDriverMsg = false) {
    let changed = false;
    let newestDriverMsg = null;

    (list || []).forEach((m) => {
      if (!m || !m.msgId) return;
      if (ChatHubState.seenMsgIds.has(m.msgId)) return;
      ChatHubState.seenMsgIds.add(m.msgId);
      ChatHubState.messages.push(m);
      changed = true;

      const drvKey = String(m.driverId || '').toUpperCase();
      const lastRead = ChatHubState.lastReadEpochByDriver[drvKey] || 0;
      const isCurrentlyViewingThisDriver =
        window.appState &&
        window.appState.currentTab === 'admin-chat' &&
        ChatHubState.activeChannelTab === 'mobile' &&
        String(ChatHubState.selectedDriverId).toUpperCase() === drvKey;

      if (m.sender === 'driver' && (m.createdAt || 0) > lastRead) {
        if (isCurrentlyViewingThisDriver) {
          markDriverThreadRead(drvKey);
        } else {
          ChatHubState.unreadByDriver[drvKey] = (ChatHubState.unreadByDriver[drvKey] || 0) + 1;
          if (triggerAlertOnNewDriverMsg) newestDriverMsg = m;
        }
      }
    });

    if (changed) {
      ChatHubState.messages.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      updateGlobalUnreadBadges();
      renderAdminChatWorkspace();
    }

    if (newestDriverMsg) {
      playIncomingChatChime();
      showIncomingDriverChatToast(newestDriverMsg);
    }
  }

  function markDriverThreadRead(driverId) {
    const key = String(driverId || '').toUpperCase();
    if (!key) return;
    ChatHubState.unreadByDriver[key] = 0;
    ChatHubState.lastReadEpochByDriver[key] = Date.now();
    localStorage.setItem('TTMK_ADMIN_CHAT_LAST_READ', JSON.stringify(ChatHubState.lastReadEpochByDriver));
    updateGlobalUnreadBadges();
  }

  function updateGlobalUnreadBadges() {
    const total = Object.values(ChatHubState.unreadByDriver).reduce((s, n) => s + (Number(n) || 0), 0);
    ['navChatUnreadBadge', 'topChatUnreadBadge', 'subTabMobileUnreadBadge'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = total > 99 ? '99+' : String(total);
      el.classList.toggle('hidden', total <= 0);
    });
  }

  function showIncomingDriverChatToast(msg) {
    let container = document.getElementById('adminLiveChatToastBox');
    if (!container) {
      container = document.createElement('div');
      container.id = 'adminLiveChatToastBox';
      container.className = 'fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = 'p-3.5 rounded-2xl bg-slate-900 text-white border-2 border-emerald-500 shadow-2xl cursor-pointer transition hover:scale-[1.02]';
    toast.innerHTML = `
      <div class="flex items-start gap-3">
        <div class="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold shrink-0">
          <i class="fa-solid fa-comment-dots"></i>
        </div>
        <div class="min-w-0 flex-1 text-xs">
          <div class="font-extrabold text-emerald-400 flex items-center justify-between gap-2">
            <span>💬 ข้อความใหม่จาก พขร. (${esc(msg.driverId)})</span>
            <span class="text-[10px] text-slate-400">${esc((msg.timeLabel || '').split(' ').pop())}</span>
          </div>
          <div class="font-bold text-white mt-0.5">${esc(msg.senderName || msg.driverName || msg.driverId)} ${msg.vehiclePlate ? '• ' + esc(msg.vehiclePlate) : ''}</div>
          <div class="text-slate-300 truncate mt-0.5">${esc(msg.text || '📷 ส่งรูปภาพหน้างาน')}</div>
          <div class="text-[10px] text-sky-400 font-bold mt-1">คลิกเพื่อเปิดห้องแชทตอบกลับทันที →</div>
        </div>
      </div>
    `;
    toast.onclick = () => {
      toast.remove();
      window.openAdminChatForDriver(msg.driverId);
    };
    container.appendChild(toast);
    setTimeout(() => { if (toast.parentNode) toast.remove(); }, 8000);
  }

  async function syncAllDriverChatsFromSources(isInitial = false) {
    // 1. Local IndexedDB (TTMK-Mobile same browser)
    const idbMsgs = await readMobileIndexedDbMessages();
    mergeMessages(idbMsgs, false);

    // 2. LocalStorage mirror
    try {
      const raw = localStorage.getItem('TTMK_SHARED_CHAT_MIRROR');
      if (raw) mergeMessages(JSON.parse(raw), !isInitial);
    } catch (e) {}

    // 3. Google Sheets Mobile_Chat_Logs via GViz (fast cross-device pull from real phones!)
    try {
      const url = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:json&sheet=Mobile_Chat_Logs`;
      const resp = await fetch(url);
      if (resp.ok) {
        const txt = await resp.text();
        const s = txt.indexOf('{');
        const e = txt.lastIndexOf('}');
        if (s >= 0 && e >= 0) {
          const json = JSON.parse(txt.substring(s, e + 1));
          const rows = (json.table && json.table.rows) || [];
          const cloudMsgs = [];
          rows.forEach((r) => {
            const c = r.c || [];
            const v = (i) => (c[i] && c[i].v !== null && c[i].v !== undefined ? String(c[i].v) : '');
            const msgId = v(2).trim();
            const dId = v(3).trim();
            if (!msgId || !dId || dId.toLowerCase() === 'driver_id') return;
            cloudMsgs.push({
              createdAt: Number(v(0)) || Date.now(),
              timeLabel: v(1),
              msgId,
              driverId: dId.toUpperCase(),
              driverName: v(4),
              senderName: v(4),
              vehiclePlate: v(5),
              sender: v(6) || 'driver',
              text: v(7),
              photoUrl: v(8)
            });
          });
          mergeMessages(cloudMsgs, !isInitial);
        }
      }
    } catch (e) {}
  }

  async function syncLineOaLogsFromSheet() {
    try {
      const url = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:json&sheet=LINE_OA_Logs`;
      const resp = await fetch(url);
      if (!resp.ok) return;
      const txt = await resp.text();
      const s = txt.indexOf('{');
      const e = txt.lastIndexOf('}');
      if (s < 0 || e < 0) return;
      const json = JSON.parse(txt.substring(s, e + 1));
      const rows = (json.table && json.table.rows) || [];
      const parsed = [];
      rows.forEach((r) => {
        const c = r.c || [];
        const v = (i) => (c[i] && c[i].v !== null && c[i].v !== undefined ? String(c[i].v) : '');
        const ts = v(0).trim();
        if (!ts || ts.toLowerCase() === 'timestamp') return;
        parsed.push({
          timestamp: ts,
          sourceType: v(1),
          targetId: v(2),
          direction: v(3),
          text: v(4),
          status: v(5)
        });
      });
      ChatHubState.lineOaLogs = parsed.reverse();
      renderLineOaLogsFeed();
    } catch (e) {}
  }

  // Listen to live BroadcastChannel, postMessage, and storage events
  if (chatBus) {
    chatBus.onmessage = (ev) => {
      if (ev.data && ev.data.type === 'NEW_CHAT_MESSAGE' && ev.data.message) {
        mergeMessages([ev.data.message], true);
      }
    };
  }
  window.addEventListener('message', (ev) => {
    if (ev.data && ev.data.type === 'TTMK_CHAT_EVENT' && ev.data.message) {
      mergeMessages([ev.data.message], true);
    }
  });
  window.addEventListener('storage', (ev) => {
    if (ev.key === 'TTMK_SHARED_CHAT_MIRROR' && ev.newValue) {
      try { mergeMessages(JSON.parse(ev.newValue), true); } catch (e) {}
    }
  });

  // =========================================================================
  // 2. WEBRTC VOIP ADMIN DISPATCHER HEADSET ('ttmk-voip-control-center-hq')
  // =========================================================================
  function initAdminVoipHeadset() {
    if (!window.Peer || ChatHubState.peer) return;
    try {
      ChatHubState.peer = new Peer(ADMIN_PEER_ID, { debug: 0 });
      ChatHubState.peer.on('open', (id) => {
        const badge = document.getElementById('adminVoipReadyBadge');
        if (badge) {
          badge.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30';
          badge.innerHTML = `<i class="fa-solid fa-headset mr-1"></i> ระบบรับสาย VoIP ออนไลน์ (${esc(id)})`;
        }
      });
      ChatHubState.peer.on('error', (err) => {
        if (err && err.type === 'unavailable-id') {
          ChatHubState.peer = new Peer(ADMIN_PEER_ID + '-' + Math.floor(10 + Math.random() * 89), { debug: 0 });
        }
      });
      ChatHubState.peer.on('call', (incomingCall) => {
        playIncomingChatChime();
        const meta = incomingCall.metadata || {};
        showIncomingVoipCallBanner(incomingCall, meta);
      });
    } catch (e) {}
  }

  function showIncomingVoipCallBanner(incomingCall, meta) {
    const drvLabel = meta.driverName ? `${meta.driverName} (${meta.driverId || ''} • ${meta.plate || ''})` : incomingCall.peer;
    if (!window.Swal) return;
    Swal.fire({
      icon: 'info',
      title: '📞 สายเรียกเข้าฟรีผ่านเน็ต (VoIP)',
      html: `<div class="text-sm font-bold text-slate-700">พนักงานขับรถ: ${esc(drvLabel)} กำลังโทรหาศูนย์ควบคุม</div>`,
      showCancelButton: true,
      confirmButtonColor: '#16a34a',
      cancelButtonColor: '#dc2626',
      confirmButtonText: '📞 กดรับสายทันที',
      cancelButtonText: 'วางสาย'
    }).then(async (res) => {
      if (!res.isConfirmed) {
        try { incomingCall.close(); } catch (e) {}
        return;
      }
      try {
        ChatHubState.localMicStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        incomingCall.answer(ChatHubState.localMicStream);
        bindAdminActiveVoipCall(incomingCall, drvLabel);
      } catch (micErr) {
        Swal.fire('ไม่สามารถเปิดไมโครโฟนได้', micErr.message, 'error');
      }
    });
  }

  function bindAdminActiveVoipCall(callObj, labelText) {
    ChatHubState.activeVoipCall = callObj;
    const bar = document.getElementById('adminActiveVoipCallBar');
    const lbl = document.getElementById('adminActiveVoipLabel');
    if (bar && lbl) {
      lbl.textContent = `กำลังสนทนา VoIP กับ: ${labelText}`;
      bar.classList.remove('hidden');
    }
    let audioEl = document.getElementById('adminVoipRemoteAudioEl');
    if (!audioEl) {
      audioEl = document.createElement('audio');
      audioEl.id = 'adminVoipRemoteAudioEl';
      audioEl.autoplay = true;
      document.body.appendChild(audioEl);
    }
    callObj.on('stream', (remoteStream) => {
      audioEl.srcObject = remoteStream;
      audioEl.play().catch(() => {});
    });
    callObj.on('close', () => window.hangupAdminVoipCall());
  }

  window.startAdminVoipCallToDriver = async function (driverId) {
    const drv = getDriverListForChat().find((d) => String(d.driverId).toUpperCase() === String(driverId).toUpperCase());
    if (!drv) return;
    initAdminVoipHeadset();

    try {
      ChatHubState.localMicStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    } catch (err) {
      Swal.fire({
        icon: 'warning',
        title: 'กรุณาอนุญาตไมโครโฟนบนเบราว์เซอร์',
        text: `หรือโทรเบอร์มือถือ พขร. โดยตรงที่ ${drv.phone || '-'}`
      });
      return;
    }

    const cleanId = String(drv.driverId).replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    const targetPeerId = `${PEER_PREFIX}drv-${cleanId}`;
    if (ChatHubState.peer && ChatHubState.localMicStream) {
      const call = ChatHubState.peer.call(targetPeerId, ChatHubState.localMicStream, {
        metadata: { caller: 'ศูนย์ควบคุม TTMK (Admin)' }
      });
      if (call) {
        bindAdminActiveVoipCall(call, `${drv.driverName} (${drv.driverId})`);
      }
    }

    // Log call notice in driver's chat room
    await sendAdminReplyToDriver(
      drv.driverId,
      `📞 ศูนย์ควบคุม TTMK กำลังเรียกสายสนทนาผ่านเน็ต (VoIP) หารถทะเบียน ${drv.vehiclePlate || '-'}`
    );
  };

  window.hangupAdminVoipCall = function () {
    if (ChatHubState.activeVoipCall) {
      try { ChatHubState.activeVoipCall.close(); } catch (e) {}
      ChatHubState.activeVoipCall = null;
    }
    if (ChatHubState.localMicStream) {
      ChatHubState.localMicStream.getTracks().forEach((t) => t.stop());
      ChatHubState.localMicStream = null;
    }
    const bar = document.getElementById('adminActiveVoipCallBar');
    if (bar) bar.classList.add('hidden');
  };

  // =========================================================================
  // 3. DRIVER ROSTER, ADMIN CHAT SENDER & PHOTO ATTACHMENT
  // =========================================================================
  function getDriverListForChat() {
    const list = (window.appState && Array.isArray(window.appState.drivers) && window.appState.drivers.length > 0)
      ? window.appState.drivers.slice()
      : [];

    // Also include any driverId present in messages even if not yet in appState.drivers
    const knownIds = new Set(list.map((d) => String(d.driverId).toUpperCase()));
    ChatHubState.messages.forEach((m) => {
      const k = String(m.driverId || '').toUpperCase();
      if (k && !knownIds.has(k)) {
        knownIds.add(k);
        list.push({
          driverId: m.driverId,
          driverName: m.driverName || m.senderName || m.driverId,
          vehiclePlate: m.vehiclePlate || '-',
          phone: m.phone || ''
        });
      }
    });
    return list;
  }

  async function sendAdminReplyToDriver(driverId, customText = null, photoDataUrl = '') {
    const targetId = driverId || ChatHubState.selectedDriverId;
    if (!targetId) {
      if (window.Swal) Swal.fire('กรุณาเลือกรายชื่อพนักงานขับรถด้านซ้ายก่อน', '', 'info');
      return;
    }
    const inp = document.getElementById('adminChatReplyInput');
    const text = customText !== null ? customText : (inp ? inp.value.trim() : '');
    if (!text && !photoDataUrl) return;
    if (customText === null && inp) inp.value = '';

    const drv = getDriverListForChat().find((d) => String(d.driverId).toUpperCase() === String(targetId).toUpperCase()) || {};
    const now = Date.now();
    const adminMsg = {
      msgId: `MSG-ADM-${now}-${Math.floor(10 + Math.random() * 89)}`,
      driverId: String(targetId).toUpperCase(),
      driverName: drv.driverName || targetId,
      vehiclePlate: drv.vehiclePlate || '-',
      sender: 'admin',
      senderName: 'แอดมินศูนย์ควบคุม TTMK (PC)',
      text: text || '📷 ส่งรูปภาพจากศูนย์ควบคุม',
      photoUrl: photoDataUrl || '',
      createdAt: now,
      timeLabel: formatNowTH(new Date(now))
    };

    writeMessageToSharedStores(adminMsg);
    mergeMessages([adminMsg], false);

    // Sync to Cloud Google Sheet (Mobile_Chat_Logs) ONLY if deployed GAS supports extV2 (prevents fallback into Alcohol_Logs)
    try {
      if (window.__ttmkGasExtV2Ok === undefined) {
        const pr = await fetch(`${GAS_CHAT_AND_LINE_URL}?action=listChat&driverId=CAP_PROBE`);
        const pj = pr.ok ? await pr.json() : null;
        window.__ttmkGasExtV2Ok = Boolean(pj && Array.isArray(pj.messages));
      }
      if (window.__ttmkGasExtV2Ok) {
        await fetch(GAS_CHAT_AND_LINE_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'saveChatMessage', ...adminMsg })
        });
      }
    } catch (e) {}

    // Optional: if "Also forward to LINE OA" checkbox is checked
    const fwdChk = document.getElementById('adminChatForwardToLineChk');
    if (fwdChk && fwdChk.checked && text) {
      window.sendDirectLineOaMessage({
        mode: 'push',
        text: `📢 [ข้อความจากศูนย์ควบคุม TTMK ถึง ${drv.driverName || targetId} (${drv.vehiclePlate || '-'})]\n${text}`,
        silentSuccess: true
      });
    }
  }

  window.handleAdminChatFormSubmit = function (ev) {
    if (ev) ev.preventDefault();
    sendAdminReplyToDriver(ChatHubState.selectedDriverId);
  };

  window.sendAdminQuickPreset = function (presetText) {
    sendAdminReplyToDriver(ChatHubState.selectedDriverId, presetText);
  };

  window.handleAdminChatPhotoInput = function (inputEl) {
    if (!inputEl.files || !inputEl.files[0]) return;
    const file = inputEl.files[0];
    inputEl.value = '';
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxW = 960;
        const sc = img.width > maxW ? maxW / img.width : 1;
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * sc);
        c.height = Math.round(img.height * sc);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const jpegUrl = c.toDataURL('image/jpeg', 0.78);
        sendAdminReplyToDriver(ChatHubState.selectedDriverId, '📷 แนบรูปภาพจากศูนย์ควบคุม TTMK', jpegUrl);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  window.toggleAdminAiAutoReplyMode = function () {
    ChatHubState.aiAutoReplyEnabled = !ChatHubState.aiAutoReplyEnabled;
    localStorage.setItem('TTMK_ADMIN_LIVE_CHAT_MODE', ChatHubState.aiAutoReplyEnabled ? 'ai_assist' : 'human_only');
    renderAdminChatWorkspace();
  };

  // =========================================================================
  // 4. LINE OFFICIAL ACCOUNT (LINE OA) DESKTOP COMPANION & PUSH/BROADCAST API
  // =========================================================================
  window.openLineOaDockedChatWindow = function () {
    const w = 1220;
    const h = 860;
    const left = Math.max(0, Math.round((window.screen.width - w) / 2));
    const top = Math.max(0, Math.round((window.screen.height - h) / 2));
    window.open(
      'https://chat.line.biz/',
      'TTMK_LINE_OA_DESKTOP_CHAT',
      `width=${w},height=${h},left=${left},top=${top},resizable=yes,scrollbars=yes`
    );
  };

  window.openLineOaManagerPortal = function () {
    window.open('https://manager.line.biz/', '_blank', 'noopener,noreferrer');
  };

  window.saveLineOaBasicId = function () {
    const inp = document.getElementById('lineOaBasicIdInput');
    if (!inp) return;
    let val = inp.value.trim();
    if (val && !val.startsWith('@')) val = '@' + val;
    ChatHubState.lineOaId = val || '@ttmk-logistics';
    localStorage.setItem('TTMK_LINE_OA_BASIC_ID', ChatHubState.lineOaId);
    renderAdminChatWorkspace();
    if (window.Swal) {
      Swal.fire({ icon: 'success', title: 'บันทึก LINE OA ID เรียบร้อย', text: ChatHubState.lineOaId, timer: 1400, showConfirmButton: false });
    }
  };

  window.copyLineOaAddFriendUrl = function () {
    const url = `https://line.me/R/ti/p/${encodeURIComponent(ChatHubState.lineOaId)}`;
    navigator.clipboard.writeText(url).then(() => {
      if (window.Swal) Swal.fire({ icon: 'success', title: 'คัดลอกลิงก์เพิ่มเพื่อน LINE OA แล้ว', text: url, timer: 1600, showConfirmButton: false });
    });
  };

  window.fillLineOaComposerTemplate = function (type) {
    const box = document.getElementById('lineOaMessageTextarea');
    if (!box) return;
    const appLink = window.location.origin + window.location.pathname.replace(/\/[^\/]*$/, '') + '/TTMK-Mobile/index.html';
    const templates = {
      morning: `🌅 [ศูนย์ควบคุมการเดินรถ หจก.ทั่วไทยขนส่งมงคล]\nแจ้งเตือนพนักงานขับรถทุกท่านก่อนออกปฏิบัติงานเช้านี้:\n1) เป่าแอลกอฮอล์ (ต้อง 0.00 mg%) และวัดความดันโลหิต\n2) ตรวจเช็กรถ 6 ล้อ 27 ข้อ (F-CAM-032_r3) พร้อมถ่ายภาพเข็มขัดนิรภัย & กล้อง REC\n📲 เข้าใช้งานผ่านแอป TTMK Mobile: ${appLink}`,
      dispatch: `🚚 [แจ้งปล่อยคิวงานขนส่งประจำวัน]\nกรุณาตรวจสอบตารางคิวรถและเส้นทางจุดพักรถในระบบ พร้อมรายงานตัวในห้องแชทแอป TTMK Mobile เมื่อถึงต้นทางครับ`,
      weather: `🌧️ [แจ้งเตือนความปลอดภัย TSM]\nขณะนี้หลายพื้นที่มีฝนตกหนัก ถนนลื่น ขอให้ พขร. ทุกคันใช้ความเร็วไม่เกิน 80 กม./ชม. เว้นระยะเบรกปลอดภัย และเปิดไฟหน้าตลอดเส้นทางครับ`,
      app_apk: `📲 [อัปเดตแอป TTMK Mobile - Driver Edition]\nพนักงานขับรถสามารถล็อกอินด้วยเบอร์โทรศัพท์ (มี 0 นำหน้าครบ 10 หลัก) คู่กับรหัส PIN 4 หลัก เพื่อส่งผลแอลกอฮอล์ ตรวจรถ แจ้งซ่อม และแชท/โทรฟรีหาศูนย์ควบคุมได้ในแอปเดียว:\n👉 ${appLink}`
    };
    box.value = templates[type] || '';
    box.focus();
  };

  window.sendDirectLineOaMessage = async function (overrideOpts = null) {
    const mode = overrideOpts
      ? overrideOpts.mode
      : (document.getElementById('lineOaSendModeSelect')?.value || 'push');
    const targetId = overrideOpts
      ? (overrideOpts.targetId || '')
      : (document.getElementById('lineOaCustomTargetInput')?.value.trim() || '');
    const text = overrideOpts
      ? overrideOpts.text
      : (document.getElementById('lineOaMessageTextarea')?.value.trim() || '');

    if (!text) {
      if (window.Swal) Swal.fire('กรุณาพิมพ์ข้อความที่จะส่งเข้า LINE OA', '', 'warning');
      return;
    }

    if (!overrideOpts && window.Swal) {
      Swal.fire({ title: 'กำลังส่งข้อความผ่าน LINE Official Account...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    }

    try {
      if (window.__ttmkGasExtV2Ok === undefined) {
        const pr = await fetch(`${GAS_CHAT_AND_LINE_URL}?action=listChat&driverId=CAP_PROBE`);
        const pj = pr.ok ? await pr.json() : null;
        window.__ttmkGasExtV2Ok = Boolean(pj && Array.isArray(pj.messages));
      }
      if (!window.__ttmkGasExtV2Ok) {
        if (!overrideOpts && window.Swal) {
          Swal.fire({
            icon: 'info',
            title: 'กรุณาอัปเดต Deploy ของ Apps Script (Code.gs) เป็นเวอร์ชันใหม่ก่อน',
            text: 'ระบบป้องกันการส่งซ้ำไว้ชั่วคราว หรือสามารถกดปุ่ม "เปิดแชท LINE OA คู่ขนาน (PC)" เพื่อส่งผ่าน LINE Official Account Manager ได้ทันที'
          });
        }
        return;
      }
      const resp = await fetch(GAS_CHAT_AND_LINE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'sendLineOaPush',
          mode,
          targetId,
          text
        })
      });
      const resJson = await resp.json();

      ChatHubState.lineOaLogs.unshift({
        timestamp: formatNowTH(),
        sourceType: mode.toUpperCase(),
        targetId: mode === 'broadcast' ? 'ผู้ติดตามทุกคน (Broadcast)' : (targetId || 'กลุ่มหลักบริษัท (LINE_TARGET_ID)'),
        direction: 'OUTGOING',
        text,
        status: resJson.success ? 'SENT' : 'PENDING_CONFIG'
      });
      renderLineOaLogsFeed();

      if (!overrideOpts) {
        if (resJson.success) {
          const box = document.getElementById('lineOaMessageTextarea');
          if (box) box.value = '';
          Swal.fire({ icon: 'success', title: 'ส่งเข้า LINE OA สำเร็จ!', text: resJson.message, timer: 2000, showConfirmButton: false });
        } else {
          Swal.fire({
            icon: 'info',
            title: 'บันทึกคิวข้อความแล้ว (ตรวจสอบคีย์ LINE OA)',
            html: `<div class="text-xs text-left space-y-2">
                    <p>${esc(resJson.message || 'กรุณาตรวจสอบการตั้งค่า LINE_CHANNEL_ACCESS_TOKEN และ Deploy สคริปต์เวอร์ชันล่าสุด')}</p>
                    <p class="text-emerald-700 font-bold">💡 แอดมินสามารถกดปุ่มสีเขียว "เปิดหน้าแชท LINE OA Official (chat.line.biz)" ด้านซ้ายเพื่อคุยกับคนขับ/ลูกค้าผ่านเว็บ LINE OA บนคอมพิวเตอร์ได้ทันทีโดยไม่ต้องใช้ Token</p>
                  </div>`,
            showCancelButton: true,
            confirmButtonText: 'เปิดตั้งค่า Token (เมนู 9)',
            cancelButtonText: 'รับทราบ'
          }).then((r) => {
            if (r.isConfirmed && typeof window.switchTab === 'function') window.switchTab('settings');
          });
        }
      }
    } catch (err) {
      if (!overrideOpts && window.Swal) {
        Swal.fire('ไม่สามารถเชื่อมต่อ LINE API ได้', err.message, 'error');
      }
    }
  };

  window.replyToLineOaTargetId = function (targetId) {
    const modeSel = document.getElementById('lineOaSendModeSelect');
    const targetInp = document.getElementById('lineOaCustomTargetInput');
    if (modeSel) modeSel.value = 'custom';
    if (targetInp) {
      targetInp.classList.remove('hidden');
      targetInp.value = targetId;
    }
    document.getElementById('lineOaMessageTextarea')?.focus();
  };

  // =========================================================================
  // 5. RENDER ADMIN CHAT & LINE OA WORKSPACE INSIDE CONTROL CENTER
  // =========================================================================
  window.switchAdminChatChannelTab = function (subTab) {
    ChatHubState.activeChannelTab = subTab;
    renderAdminChatWorkspace();
    if (subTab === 'lineoa') syncLineOaLogsFromSheet();
  };

  window.selectAdminChatDriver = function (driverId) {
    ChatHubState.selectedDriverId = driverId;
    markDriverThreadRead(driverId);
    renderAdminChatWorkspace();
    setTimeout(() => {
      const box = document.getElementById('adminChatScrollStream');
      if (box) box.scrollTop = box.scrollHeight;
    }, 30);
  };

  window.openAdminChatForDriver = function (driverId) {
    ChatHubState.activeChannelTab = 'mobile';
    if (driverId) {
      ChatHubState.selectedDriverId = driverId;
      markDriverThreadRead(driverId);
    }
    if (typeof window.switchTab === 'function') {
      window.switchTab('admin-chat');
    }
    renderAdminChatWorkspace();
  };

  function renderLineOaLogsFeed() {
    const feedEl = document.getElementById('lineOaLogsFeedContainer');
    if (!feedEl) return;
    if (!ChatHubState.lineOaLogs.length) {
      feedEl.innerHTML = `
        <div class="text-center py-8 text-xs text-slate-400">
          <i class="fa-brands fa-line text-3xl text-emerald-500/50 mb-2 block"></i>
          ยังไม่มีประวัติข้อความผ่าน LINE Webhook / Messaging API ในรอบนี้
        </div>`;
      return;
    }
    feedEl.innerHTML = ChatHubState.lineOaLogs.slice(0, 40).map((item) => {
      const isIncoming = String(item.direction).toUpperCase() === 'INCOMING';
      return `
        <div class="p-3 rounded-xl border ${isIncoming ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'} text-xs space-y-1">
          <div class="flex items-center justify-between gap-2">
            <span class="font-extrabold ${isIncoming ? 'text-emerald-700 dark:text-emerald-400' : 'text-indigo-700 dark:text-indigo-400'}">
              ${isIncoming ? '📥 ขาเข้าจาก LINE OA' : '📤 ส่งออกจาก Admin PC'} • ${esc(item.sourceType)}
            </span>
            <span class="text-[10px] text-slate-400 font-mono">${esc(item.timestamp)}</span>
          </div>
          <div class="text-slate-800 dark:text-slate-200 whitespace-pre-line">${esc(item.text)}</div>
          <div class="flex items-center justify-between pt-1 text-[10px] text-slate-500">
            <span class="font-mono truncate max-w-[240px]">Target: ${esc(item.targetId)} (${esc(item.status)})</span>
            ${item.targetId && item.targetId.length > 10 && !item.targetId.includes(' ')
              ? `<button type="button" onclick="replyToLineOaTargetId('${esc(item.targetId)}')" class="text-emerald-600 font-bold hover:underline">ตอบกลับ ID นี้</button>`
              : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  function renderAdminChatWorkspace() {
    const root = document.getElementById('adminChatHubMount');
    if (!root) return;

    const drivers = getDriverListForChat();
    if (!ChatHubState.selectedDriverId && drivers.length > 0) {
      // Pick driver with most recent message or first driver
      const lastMsg = ChatHubState.messages[ChatHubState.messages.length - 1];
      ChatHubState.selectedDriverId = (lastMsg && lastMsg.driverId) || drivers[0].driverId;
    }

    // Build latest message lookup per driver
    const latestByDrv = {};
    ChatHubState.messages.forEach((m) => {
      const k = String(m.driverId || '').toUpperCase();
      if (!latestByDrv[k] || (m.createdAt || 0) >= (latestByDrv[k].createdAt || 0)) {
        latestByDrv[k] = m;
      }
    });

    const q = ChatHubState.searchQuery.trim().toLowerCase();
    const filteredDrivers = drivers
      .filter((d) => {
        const key = String(d.driverId).toUpperCase();
        if (ChatHubState.filterUnreadOnly && !(ChatHubState.unreadByDriver[key] > 0)) return false;
        if (!q) return true;
        return `${d.driverId} ${d.driverName} ${d.vehiclePlate} ${d.phone}`.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const ka = String(a.driverId).toUpperCase();
        const kb = String(b.driverId).toUpperCase();
        const ua = ChatHubState.unreadByDriver[ka] || 0;
        const ub = ChatHubState.unreadByDriver[kb] || 0;
        if (ub !== ua) return ub - ua;
        const ta = latestByDrv[ka]?.createdAt || 0;
        const tb = latestByDrv[kb]?.createdAt || 0;
        return tb - ta;
      });

    const activeDrv = drivers.find((d) => String(d.driverId).toUpperCase() === String(ChatHubState.selectedDriverId).toUpperCase()) || drivers[0] || null;
    const activeKey = activeDrv ? String(activeDrv.driverId).toUpperCase() : '';
    const activeThreadMsgs = ChatHubState.messages.filter((m) => String(m.driverId || '').toUpperCase() === activeKey);
    const totalUnread = Object.values(ChatHubState.unreadByDriver).reduce((s, n) => s + (Number(n) || 0), 0);

    root.innerHTML = `
      <!-- Active VoIP Call Top Banner -->
      <div id="adminActiveVoipCallBar" class="${ChatHubState.activeVoipCall ? '' : 'hidden'} mb-3 p-3 rounded-2xl bg-emerald-600 text-white flex items-center justify-between shadow-lg">
        <div class="flex items-center gap-2.5 font-bold text-xs sm:text-sm">
          <i class="fa-solid fa-phone-volume animate-bounce"></i>
          <span id="adminActiveVoipLabel">กำลังสนทนาผ่านเน็ต (WebRTC VoIP HD)</span>
        </div>
        <button type="button" onclick="hangupAdminVoipCall()" class="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shadow">
          วางสาย
        </button>
      </div>

      <!-- Top Dual-Channel Switcher Bar (In-App Mobile Chat vs LINE OA PC Console) -->
      <div class="glass-panel p-3 mb-3 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="switchAdminChatChannelTab('mobile')"
                  class="px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 ${ChatHubState.activeChannelTab === 'mobile' ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'}">
            <i class="fa-solid fa-mobile-screen-button"></i>
            <span>1. แชทตรงจากแอปมือถือ พขร. & โทร VoIP (ไร้โควตา)</span>
            <span id="subTabMobileUnreadBadge" class="${totalUnread > 0 ? '' : 'hidden'} px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-mono">${totalUnread}</span>
          </button>

          <button type="button" onclick="switchAdminChatChannelTab('lineoa')"
                  class="px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 ${ChatHubState.activeChannelTab === 'lineoa' ? 'bg-[#06C755] text-white shadow-md' : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 hover:bg-emerald-100'}">
            <i class="fa-brands fa-line text-sm"></i>
            <span>2. LINE Official Account (LINE OA สำหรับ Admin บนคอมพิวเตอร์)</span>
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <span id="adminVoipReadyBadge" class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
            <i class="fa-solid fa-headset mr-1"></i> พร้อมรับสาย VoIP จาก พขร.
          </span>
          <button type="button" onclick="openLineOaDockedChatWindow()"
                  class="px-3 py-1.5 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-xs font-extrabold shadow flex items-center gap-1.5 transition">
            <i class="fa-brands fa-line"></i> เปิดแชท LINE OA คู่ขนาน (PC)
          </button>
          <button type="button" onclick="window.__TTMK_REFRESH_CHAT_NOW__()"
                  class="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-300 dark:border-slate-700 transition">
            <i class="fa-solid fa-rotate"></i> ซิงก์ข้อความล่าสุด
          </button>
        </div>
      </div>

      ${ChatHubState.activeChannelTab === 'mobile' ? renderMobileDriverMessengerHtml(filteredDrivers, activeDrv, activeThreadMsgs, latestByDrv) : renderLineOaDesktopSuiteHtml()}
    `;

    if (ChatHubState.activeChannelTab === 'lineoa') {
      renderLineOaLogsFeed();
    } else {
      const stream = document.getElementById('adminChatScrollStream');
      if (stream) stream.scrollTop = stream.scrollHeight;
    }
  }

  function renderMobileDriverMessengerHtml(filteredDrivers, activeDrv, activeThreadMsgs, latestByDrv) {
    return `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4" style="min-height: 690px;">
        <!-- LEFT 4 COLS: Driver Conversations Roster -->
        <div class="lg:col-span-4 glass-panel border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden" style="height: 700px;">
          <div class="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2 bg-slate-50/70 dark:bg-slate-900/60">
            <div class="flex items-center justify-between">
              <span class="font-extrabold text-xs text-slate-800 dark:text-white">
                <i class="fa-solid fa-users text-blue-600 mr-1"></i> รายชื่อห้องแชท พขร. (${filteredDrivers.length} คน)
              </span>
              <button type="button" onclick="window.__TTMK_TOGGLE_UNREAD_FILTER__()"
                      class="px-2 py-0.5 rounded-lg text-[10px] font-bold ${ChatHubState.filterUnreadOnly ? 'bg-rose-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">
                เฉพาะยังไม่อ่าน
              </button>
            </div>
            <input type="text" value="${esc(ChatHubState.searchQuery)}"
                   oninput="window.__TTMK_SEARCH_CHAT_DRIVER__(this.value)"
                   placeholder="ค้นหาชื่อ พขร., รหัส DRV, ทะเบียนรถ, เบอร์โทร..."
                   class="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 outline-none focus:ring-2 focus:ring-blue-500">
          </div>

          <div class="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
            ${filteredDrivers.map((d) => {
              const key = String(d.driverId).toUpperCase();
              const isSelected = activeDrv && String(activeDrv.driverId).toUpperCase() === key;
              const unread = ChatHubState.unreadByDriver[key] || 0;
              const last = latestByDrv[key];
              return `
                <button type="button" onclick="selectAdminChatDriver('${esc(d.driverId)}')"
                        class="w-full text-left px-3.5 py-3 transition flex items-start gap-3 ${isSelected ? 'bg-blue-50 dark:bg-blue-950/40 border-l-4 border-blue-600' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}">
                  <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-slate-900 text-white font-extrabold text-xs flex items-center justify-center shrink-0">
                    ${esc(String(d.driverName || d.driverId).slice(0, 2))}
                  </div>
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center justify-between gap-1">
                      <span class="font-extrabold text-xs text-slate-900 dark:text-white truncate">${esc(d.driverName)}</span>
                      ${unread > 0
                        ? `<span class="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-mono font-bold">${unread} ใหม่</span>`
                        : `<span class="text-[10px] text-slate-400 font-mono">${esc(d.driverId)}</span>`}
                    </div>
                    <div class="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                      🚛 ${esc(d.vehiclePlate || '-')} ${d.phone ? '• 📞 ' + esc(d.phone) : ''}
                    </div>
                    <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      ${last ? `${last.sender === 'driver' ? '👤 พขร.: ' : '🛡️ ศูนย์: '}${esc(last.text || 'ส่งรูปภาพ')}` : 'ยังไม่มีข้อความสนทนา'}
                    </div>
                  </div>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <!-- RIGHT 8 COLS: Active 1:1 Driver Chat Room -->
        <div class="lg:col-span-8 glass-panel border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden" style="height: 700px;">
          ${activeDrv ? `
            <!-- Chat Room Header -->
            <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
              <div>
                <div class="font-extrabold text-sm flex items-center gap-2">
                  <span>${esc(activeDrv.driverName)}</span>
                  <span class="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono text-xs">${esc(activeDrv.driverId)}</span>
                  <span class="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-xs">🚛 ${esc(activeDrv.vehiclePlate || '-')}</span>
                </div>
                <div class="text-[11px] text-slate-300 mt-0.5">
                  เบอร์โทรล็อกอิน: <strong>${esc(activeDrv.phone || '-')}</strong> • ข้อความส่งตรงเข้าแอปมือถือ TTMK Mobile ของคนขับทันที
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-1.5">
                <button type="button" onclick="toggleAdminAiAutoReplyMode()"
                        class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition ${ChatHubState.aiAutoReplyEnabled ? 'bg-indigo-600/30 border-indigo-400 text-indigo-200' : 'bg-amber-500 text-slate-950 border-amber-400'}">
                  <i class="fa-solid fa-robot mr-1"></i> ${ChatHubState.aiAutoReplyEnabled ? 'AI ช่วยตอบ: เปิด' : 'แอดมินตอบสดเอง (ปิด AI)'}
                </button>
                <button type="button" onclick="startAdminVoipCallToDriver('${esc(activeDrv.driverId)}')"
                        class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow flex items-center gap-1.5">
                  <i class="fa-solid fa-phone-volume"></i> โทรฟรีเข้าแอป (VoIP)
                </button>
                ${activeDrv.phone ? `
                  <a href="tel:${esc(activeDrv.phone)}" class="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700">
                    <i class="fa-solid fa-phone"></i> เบอร์ปกติ
                  </a>` : ''}
              </div>
            </div>

            <!-- Messages Stream -->
            <div id="adminChatScrollStream" class="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-100/70 dark:bg-slate-950/60">
              ${activeThreadMsgs.length === 0 ? `
                <div class="text-center py-16 text-slate-400 text-xs">
                  <i class="fa-regular fa-comments text-4xl mb-2 block text-slate-300"></i>
                  ยังไม่มีประวัติข้อความกับ ${esc(activeDrv.driverName)} — พิมพ์ข้อความด้านล่างเพื่อทักเข้าแอปมือถือของคนขับได้ทันที
                </div>
              ` : activeThreadMsgs.map((m) => {
                const isDrv = m.sender === 'driver';
                const isCall = m.sender === 'system-call';
                if (isCall) {
                  return `
                    <div class="text-center">
                      <span class="inline-block px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[11px] font-bold border border-amber-300 dark:border-amber-800">
                        ${esc(m.text)} • ${esc(m.timeLabel || '')}
                      </span>
                    </div>`;
                }
                return `
                  <div class="flex ${isDrv ? 'justify-start' : 'justify-end'}">
                    <div class="max-w-[78%] rounded-2xl px-3.5 py-2.5 shadow-sm text-xs ${isDrv ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700' : 'bg-blue-600 text-white'}">
                      <div class="font-extrabold text-[10px] mb-1 ${isDrv ? 'text-emerald-600 dark:text-emerald-400' : 'text-blue-100'}">
                        ${isDrv ? `👤 พขร. ${esc(m.senderName || activeDrv.driverName)}` : `🛡️ ${esc(m.senderName || 'แอดมินศูนย์ควบคุม')}`}
                      </div>
                      ${m.text ? `<div class="leading-relaxed whitespace-pre-line text-[13px]">${esc(m.text)}</div>` : ''}
                      ${m.photoUrl ? `<a href="${esc(m.photoUrl)}" target="_blank" rel="noopener"><img src="${esc(m.photoUrl)}" alt="รูปแนบ" class="mt-2 rounded-xl max-h-56 w-auto border border-white/20"></a>` : ''}
                      <div class="text-[10px] mt-1 text-right ${isDrv ? 'text-slate-400' : 'text-blue-200'}">${esc(m.timeLabel || '')}</div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>

            <!-- Quick Reply Presets + Input Composer -->
            <div class="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <div class="flex flex-wrap gap-1.5">
                  <button type="button" onclick="sendAdminQuickPreset('✅ ศูนย์ควบคุมรับทราบ เดินทางปลอดภัย ใช้ความเร็วไม่เกิน 80 กม./ชม. ครับ')"
                          class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 text-[11px] font-semibold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    ✅ รับทราบ เดินทางปลอดภัย
                  </button>
                  <button type="button" onclick="sendAdminQuickPreset('🍺 กรุณาเป่าแอลกอฮอล์และส่งใบตรวจรถ F-CAM-032 ในแอปก่อนเคลื่อนรถครับ')"
                          class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 text-[11px] font-semibold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    🍺 เตือนเป่าแอลกอฮอล์/ตรวจรถ
                  </button>
                  <button type="button" onclick="sendAdminQuickPreset('📍 กรุณาถ่ายรูปหน้างานและแจ้งเลขไมล์เข้าห้องแชทนี้ด้วยครับ')"
                          class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 text-[11px] font-semibold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    📍 ขอรูปหน้างาน
                  </button>
                </div>

                <label class="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 cursor-pointer">
                  <input type="checkbox" id="adminChatForwardToLineChk" class="rounded text-emerald-600">
                  <span><i class="fa-brands fa-line"></i> ส่งสำเนาเข้า LINE OA ด้วย</span>
                </label>
              </div>

              <form onsubmit="handleAdminChatFormSubmit(event)" class="flex items-center gap-2">
                <label class="px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 cursor-pointer border border-slate-300 dark:border-slate-700 text-xs font-bold shrink-0" title="แนบรูปภาพส่งให้คนขับ">
                  <i class="fa-solid fa-image text-blue-600"></i> แนบรูป
                  <input type="file" accept="image/*" class="hidden" onchange="handleAdminChatPhotoInput(this)">
                </label>
                <input type="text" id="adminChatReplyInput"
                       placeholder="พิมพ์ข้อความตอบกลับถึง ${esc(activeDrv.driverName)} (ส่งตรงเข้าแอปมือถือทันที)..."
                       class="flex-1 px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 outline-none focus:ring-2 focus:ring-blue-500">
                <button type="submit" class="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs shadow flex items-center gap-1.5 shrink-0">
                  <i class="fa-solid fa-paper-plane"></i> ส่งข้อความ
                </button>
              </form>
            </div>
          ` : '<div class="p-10 text-center text-slate-400">ไม่พบรายชื่อพนักงานขับรถ</div>'}
        </div>
      </div>
    `;
  }

  function renderLineOaDesktopSuiteHtml() {
    const addFriendUrl = `https://line.me/R/ti/p/${encodeURIComponent(ChatHubState.lineOaId)}`;
    return `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <!-- LEFT 5 COLS: Official LINE OA Desktop Companion & Account Tools -->
        <div class="lg:col-span-5 space-y-4">
          <div class="glass-panel p-5 border-2 border-[#06C755]/40 space-y-3.5">
            <div class="flex items-center gap-3">
              <div class="w-12 h-12 rounded-2xl bg-[#06C755] text-white flex items-center justify-center text-2xl shadow-lg">
                <i class="fa-brands fa-line"></i>
              </div>
              <div>
                <h3 class="font-extrabold text-base text-slate-900 dark:text-white">LINE Official Account สำหรับ Admin (PC)</h3>
                <p class="text-xs text-slate-500 dark:text-slate-400">ใช้งานแชท LINE OA Official คู่กับระบบศูนย์ควบคุมบนคอมพิวเตอร์</p>
              </div>
            </div>

            <div class="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              💡 <strong>วิธีใช้งานบนคอมพิวเตอร์ที่เสถียรที่สุด:</strong> กดปุ่มสีเขียวด้านล่างเพื่อเปิดหน้าต่างแชททางการของ LINE (<code>chat.line.biz</code>) เป็นหน้าต่างคู่ขนานบนจอคอมพิวเตอร์ รองรับแชท 1:1 สติกเกอร์ รูปภาพ วิดีโอ และแท็กลูกค้า/คนขับครบทุกฟีเจอร์ของ LINE OA
            </div>

            <div class="space-y-2">
              <button type="button" onclick="openLineOaDockedChatWindow()"
                      class="w-full py-3 px-4 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white font-extrabold text-sm shadow-lg flex items-center justify-center gap-2 transition">
                <i class="fa-brands fa-line text-lg"></i> เปิดหน้าแชท LINE OA Official (chat.line.biz)
              </button>

              <div class="grid grid-cols-2 gap-2">
                <button type="button" onclick="openLineOaManagerPortal()"
                        class="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition">
                  <i class="fa-solid fa-gauge-high text-emerald-400"></i> LINE OA Manager
                </button>
                <button type="button" onclick="switchTab('settings')"
                        class="py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 font-bold text-xs border border-slate-300 dark:border-slate-700 flex items-center justify-center gap-1.5 transition">
                  <i class="fa-solid fa-key text-amber-500"></i> ตั้งค่า LINE Token
                </button>
              </div>
            </div>

            <div class="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <label class="block font-bold text-slate-700 dark:text-slate-300">รหัส LINE OA Basic ID ของบริษัท (สำหรับสร้างลิงก์เพิ่มเพื่อน):</label>
              <div class="flex gap-2">
                <input type="text" id="lineOaBasicIdInput" value="${esc(ChatHubState.lineOaId)}" placeholder="@ttmk"
                       class="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono font-bold text-xs">
                <button type="button" onclick="saveLineOaBasicId()" class="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs">บันทึก</button>
                <button type="button" onclick="copyLineOaAddFriendUrl()" class="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs">คัดลอกลิงก์</button>
              </div>
              <div class="text-[11px] text-slate-500 font-mono truncate">ลิงก์เชิญเข้า LINE OA: <a href="${esc(addFriendUrl)}" target="_blank" class="text-emerald-600 underline">${esc(addFriendUrl)}</a></div>
            </div>
          </div>
        </div>

        <!-- RIGHT 7 COLS: Direct LINE Messaging API Push / Broadcast Composer + Webhook Logs -->
        <div class="lg:col-span-7 space-y-4">
          <div class="glass-panel p-5 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
            <div class="font-extrabold text-sm text-slate-900 dark:text-white flex items-center justify-between">
              <span><i class="fa-solid fa-bullhorn text-[#06C755] mr-1.5"></i> ส่งประกาศ / แจ้งเตือนด่วนเข้า LINE OA โดยตรงจากศูนย์ควบคุม</span>
              <span class="text-[11px] font-mono text-slate-400">LINE Messaging API</span>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label class="block font-bold text-slate-600 dark:text-slate-300 mb-1">รูปแบบการส่งออก:</label>
                <select id="lineOaSendModeSelect"
                        onchange="document.getElementById('lineOaCustomTargetInput').classList.toggle('hidden', this.value !== 'custom')"
                        class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-bold">
                  <option value="push">📌 ส่งเข้ากลุ่มหลัก / ผู้รับหลัก (LINE_TARGET_ID)</option>
                  <option value="broadcast">📢 Broadcast แจ้งผู้ติดตาม LINE OA ทุกคน</option>
                  <option value="custom">🎯 ระบุ User ID / Group ID เอง</option>
                </select>
              </div>
              <div>
                <label class="block font-bold text-slate-600 dark:text-slate-300 mb-1">เทมเพลตข้อความด่วนสำหรับงานขนส่ง:</label>
                <div class="flex flex-wrap gap-1">
                  <button type="button" onclick="fillLineOaComposerTemplate('morning')" class="px-2 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-200 dark:border-emerald-800">🌅 เตือนกะเช้า</button>
                  <button type="button" onclick="fillLineOaComposerTemplate('dispatch')" class="px-2 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-bold border border-blue-200 dark:border-blue-800">🚚 ปล่อยคิวรถ</button>
                  <button type="button" onclick="fillLineOaComposerTemplate('weather')" class="px-2 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-bold border border-amber-200 dark:border-amber-800">🌧️ เตือนฝนตก</button>
                  <button type="button" onclick="fillLineOaComposerTemplate('app_apk')" class="px-2 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-bold border border-indigo-200 dark:border-indigo-800">📲 ส่งลิงก์แอป</button>
                </div>
              </div>
            </div>

            <input type="text" id="lineOaCustomTargetInput" placeholder="ระบุ LINE User ID (Uxxxx...) หรือ Group ID (Cxxxx...)"
                   class="hidden w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono">

            <textarea id="lineOaMessageTextarea" rows="4"
                      placeholder="พิมพ์ข้อความประกาศ คำสั่งงาน หรือแจ้งเตือนความปลอดภัยที่จะยิงเข้า LINE OA..."
                      class="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 outline-none focus:ring-2 focus:ring-emerald-500"></textarea>

            <div class="flex justify-end">
              <button type="button" onclick="sendDirectLineOaMessage()"
                      class="px-5 py-2.5 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white font-extrabold text-xs shadow-md flex items-center gap-2 transition">
                <i class="fa-brands fa-line text-base"></i> ส่งข้อความออกทาง LINE OA ทันที
              </button>
            </div>
          </div>

          <div class="glass-panel p-4 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div class="flex items-center justify-between">
              <span class="font-extrabold text-xs text-slate-800 dark:text-white">
                <i class="fa-solid fa-inbox text-emerald-600 mr-1"></i> ประวัติข้อความขาเข้า-ขาออก LINE OA Webhook (LINE_OA_Logs)
              </span>
              <button type="button" onclick="window.__TTMK_SYNC_LINE_LOGS__()" class="text-[11px] font-bold text-blue-600 hover:underline">รีเฟรชประวัติ</button>
            </div>
            <div id="lineOaLogsFeedContainer" class="max-h-64 overflow-y-auto space-y-2 pr-1"></div>
          </div>
        </div>
      </div>
    `;
  }

  // Expose internal UI helpers
  window.__TTMK_SEARCH_CHAT_DRIVER__ = function (val) {
    ChatHubState.searchQuery = val || '';
    renderAdminChatWorkspace();
  };
  window.__TTMK_TOGGLE_UNREAD_FILTER__ = function () {
    ChatHubState.filterUnreadOnly = !ChatHubState.filterUnreadOnly;
    renderAdminChatWorkspace();
  };
  window.__TTMK_REFRESH_CHAT_NOW__ = function () {
    syncAllDriverChatsFromSources(false);
    syncLineOaLogsFromSheet();
  };
  window.__TTMK_SYNC_LINE_LOGS__ = syncLineOaLogsFromSheet;

  // =========================================================================
  // 6. BOOTSTRAP & HOOK INTO CONTROL CENTER TAB SWITCHING
  // =========================================================================
  function ensurePeerJsLoadedForAdmin() {
    if (window.Peer) {
      initAdminVoipHeadset();
      return;
    }
    const sc = document.createElement('script');
    sc.src = './TTMK-Mobile/vendor/peerjs.min.js';
    sc.onload = () => initAdminVoipHeadset();
    document.head.appendChild(sc);
  }

  function bootstrapAdminChatHub() {
    ensurePeerJsLoadedForAdmin();
    syncAllDriverChatsFromSources(true).then(() => {
      renderAdminChatWorkspace();
    });

    // Poll Google Sheets Mobile_Chat_Logs every 8 seconds for messages sent from external phones
    setInterval(() => {
      syncAllDriverChatsFromSources(false);
    }, 8000);

    // Wrap switchTab so opening 'admin-chat' marks selected driver read & renders cleanly
    const origSwitch = window.switchTab;
    if (typeof origSwitch === 'function' && !origSwitch.__chatHubWrapped) {
      const wrapped = function (tabName) {
        origSwitch(tabName);
        if (tabName === 'admin-chat') {
          if (ChatHubState.selectedDriverId) {
            markDriverThreadRead(ChatHubState.selectedDriverId);
          }
          renderAdminChatWorkspace();
          syncAllDriverChatsFromSources(false);
        }
      };
      wrapped.__chatHubWrapped = true;
      window.switchTab = wrapped;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(bootstrapAdminChatHub, 350));
  } else {
    setTimeout(bootstrapAdminChatHub, 250);
  }
})();
