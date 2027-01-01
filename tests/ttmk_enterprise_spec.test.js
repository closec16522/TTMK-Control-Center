/**
 * ============================================================================
 * TTMK Enterprise Unit & Integration Test Suite
 * Run via: node c:\TTMK\tests\ttmk_enterprise_spec.test.js
 *
 * Covers:
 *  1. Points_Ledger Append-Only Idempotency (+1 Alcohol, +1 Truck, +10 Quarterly)
 *  2. Anti-Point-Farming (Duplicate daily / quarterly submissions blocked)
 *  3. Reward Redemption Lifecycle (Deducts ONLY on Admin Approve; Reject = 0 deduction)
 *  4. Hash-Chain Tamper Detection on Points_Ledger
 *  5. PR Approval Gate & Automatic Deployment Blocker on HIGH Risk PRs
 *  6. Error Telemetry PDPA Masking (Phones, Emails, Base64 blobs redacted)
 *  7. 90-Day Quarterly Equipment Audit Countdown Status (PASS / DUE_SOON / OVERDUE)
 * ============================================================================
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const {
  TTMK_TELEMETRY,
  TTMK_POINTS_ENGINE,
  TTMK_AUDIT_CYCLE
} = require(path.resolve(__dirname, '../ttmk-telemetry-pr.js'));
const TTMK_GUARD = require(path.resolve(__dirname, '../ttmk-rbac-updater.js'));

let passed = 0;
const testQueue = [];
function test(name, fn) {
  testQueue.push({ name, fn });
}

console.log('=== TTMK Enterprise Unit & Integration Tests ===');

// ---------------------------------------------------------------------------
// SUITE 1: POINTS LEDGER & IDEMPOTENCY ANTI-FARMING
// ---------------------------------------------------------------------------
test('1.1 Daily Alcohol (+1) & Truck (+1) idempotency prevents same-day point farming', () => {
  TTMK_POINTS_ENGINE.resetForTests();

  // Round 1 alcohol check on 2026-12-26 -> +1 point
  const r1 = TTMK_POINTS_ENGINE.awardPoints({
    eventType: 'ALCOHOL_CHECK',
    driverId: 'DRV-001',
    driverName: 'วิทวัส สอนพรม',
    vehiclePlate: '72-8297',
    date: '2026-12-26'
  });
  assert.strictEqual(r1.created, true);
  assert.strictEqual(r1.entry.idempotencyKey, '2026-12-26_DRV-001_ALCOHOL');
  assert.strictEqual(r1.balance, 1);

  // Round 2 & Round 3 alcohol check on same day -> allowed operationally, but 0 extra points!
  const r2 = TTMK_POINTS_ENGINE.awardPoints({
    eventType: 'ALCOHOL_CHECK',
    driverId: 'DRV-001',
    vehiclePlate: '72-8297',
    date: '2026-12-26'
  });
  assert.strictEqual(r2.created, false);
  assert.strictEqual(r2.duplicateIgnored, true);
  assert.strictEqual(r2.balance, 1);

  // Truck inspection on same day -> +1 point (total = 2)
  const t1 = TTMK_POINTS_ENGINE.awardPoints({
    eventType: 'TRUCK_INSPECT',
    driverId: 'DRV-001',
    vehiclePlate: '72-8297',
    date: '2026-12-26'
  });
  assert.strictEqual(t1.created, true);
  assert.strictEqual(t1.entry.idempotencyKey, '2026-12-26_DRV-001_TRUCK');
  assert.strictEqual(t1.balance, 2);

  // Duplicate Truck inspection on same day -> ignored (total stays 2)
  const t2 = TTMK_POINTS_ENGINE.awardPoints({
    eventType: 'TRUCK_INSPECT',
    driverId: 'DRV-001',
    vehiclePlate: '72-8297',
    date: '2026-12-26'
  });
  assert.strictEqual(t2.duplicateIgnored, true);
  assert.strictEqual(t2.balance, 2);
});

test('1.2 Quarterly Equipment Audit awards +10 once per quarter per plate', () => {
  const q1 = TTMK_POINTS_ENGINE.awardPoints({
    eventType: 'QUARTERLY_AUDIT',
    driverId: 'DRV-001',
    vehiclePlate: '72-8297',
    date: '2026-12-26'
  });
  assert.strictEqual(q1.created, true);
  assert.strictEqual(q1.entry.idempotencyKey, 'QUARTER_2026-Q4_72-8297');
  assert.strictEqual(q1.balance, 12); // 2 + 10

  // Replay in same quarter Q4 2026 -> blocked
  const qDup = TTMK_POINTS_ENGINE.awardPoints({
    eventType: 'QUARTERLY_AUDIT',
    driverId: 'DRV-001',
    vehiclePlate: '72-8297',
    date: '2026-12-30'
  });
  assert.strictEqual(qDup.duplicateIgnored, true);
  assert.strictEqual(qDup.balance, 12);

  // Next quarter Q1 2027 -> awards +10 (total = 22)
  const qNext = TTMK_POINTS_ENGINE.awardPoints({
    eventType: 'QUARTERLY_AUDIT',
    driverId: 'DRV-001',
    vehiclePlate: '72-8297',
    date: '2027-03-15'
  });
  assert.strictEqual(qNext.created, true);
  assert.strictEqual(qNext.entry.idempotencyKey, 'QUARTER_2027-Q1_72-8297');
  assert.strictEqual(qNext.balance, 22);
});

// ---------------------------------------------------------------------------
// SUITE 2: REWARD REDEMPTION & HASH-CHAIN APPEND-ONLY LEDGER
// ---------------------------------------------------------------------------
test('2.1 Redemption holds pending points without deducting confirmed balance until Admin approves', () => {
  // Current DRV-001 balance is 22. Request Cafe Amazon coupon (15 pts)
  const req = TTMK_POINTS_ENGINE.requestRedemption({
    driverId: 'DRV-001',
    driverName: 'วิทวัส สอนพรม',
    rewardId: 'RWD-CAFE-50' // 15 pts
  });
  assert.strictEqual(req.status, 'PENDING_APPROVAL');

  const sumPending = TTMK_POINTS_ENGINE.getDriverPointsSummary('DRV-001');
  assert.strictEqual(sumPending.confirmedBalance, 22, 'Confirmed balance MUST NOT deduct while PENDING_APPROVAL');
  assert.strictEqual(sumPending.pendingReserved, 15);
  assert.strictEqual(sumPending.availableToRequest, 7);

  // Trying to request another 15-pt reward while only 7 unreserved points remain must throw
  assert.throws(() => {
    TTMK_POINTS_ENGINE.requestRedemption({ driverId: 'DRV-001', rewardId: 'RWD-CAFE-50' });
  }, /คะแนนไม่เพียงพอ/);

  // If Admin REJECTS, 0 points are deducted and reserved points are released back to 22
  const rejRes = TTMK_POINTS_ENGINE.decideRedemption(req.redemptionId, 'REJECTED', 'Taweesak.kom', 'สินค้าหมดชั่วคราว');
  assert.strictEqual(rejRes.balanceAfter, 22);
  assert.strictEqual(TTMK_POINTS_ENGINE.getDriverPointsSummary('DRV-001').availableToRequest, 22);

  // Submit new request and APPROVE -> deducts -15 in Points_Ledger -> confirmedBalance = 7
  const req2 = TTMK_POINTS_ENGINE.requestRedemption({ driverId: 'DRV-001', rewardId: 'RWD-CAFE-50' });
  const appRes = TTMK_POINTS_ENGINE.decideRedemption(req2.redemptionId, 'APPROVED', 'Taweesak.kom');
  assert.strictEqual(appRes.balanceAfter, 7);
  assert.ok(appRes.redemption.ledgerRefId.startsWith('PTS-'));

  // Double-approving same redemption ID must be idempotent (no second deduction!)
  const dupApprove = TTMK_POINTS_ENGINE.decideRedemption(req2.redemptionId, 'APPROVED', 'Taweesak.kom');
  assert.strictEqual(dupApprove.alreadyDecided, true);
  assert.strictEqual(TTMK_POINTS_ENGINE.getDriverPointsSummary('DRV-001').confirmedBalance, 7);
});

test('2.2 Append-Only Ledger hash chain detects retroactive point tampering', () => {
  const integrityOk = TTMK_POINTS_ENGINE.verifyLedgerIntegrity();
  assert.strictEqual(integrityOk.valid, true);

  // Clone ledger and mutate an old row's pointsDelta from +1 to +999
  const forged = TTMK_POINTS_ENGINE.loadLedger().map((e) => Object.assign({}, e));
  forged[0].pointsDelta = 999;
  const integrityCheck = TTMK_POINTS_ENGINE.verifyLedgerIntegrity(forged);
  assert.strictEqual(integrityCheck.valid, false);
  assert.strictEqual(integrityCheck.tamperedIndex, 0);
});

// ---------------------------------------------------------------------------
// SUITE 3: PR APPROVAL GATE & HIGH-RISK DEPLOY BLOCKER
// ---------------------------------------------------------------------------
test('3.1 Unapproved HIGH risk PR blocks automatic deployment; Admin approval unlocks gate & logs audit', () => {
  const highPr = TTMK_TELEMETRY.submitChangePR({
    title: 'Database Migration Points_Ledger',
    moduleName: 'GAS Core',
    summary: 'Add append-only protection and idempotency check',
    riskLevel: 'HIGH',
    requestedBy: 'CI_BOT'
  });
  assert.strictEqual(highPr.status, 'PENDING_APPROVAL');

  const gateBlocked = TTMK_TELEMETRY.canDeployRelease();
  assert.strictEqual(gateBlocked.allowed, false);
  assert.ok(gateBlocked.pendingHighCount >= 1);

  // Approve all pending HIGH PRs as Taweesak.kom
  TTMK_TELEMETRY.getPrList()
    .filter((p) => p.riskLevel === 'HIGH' && p.status !== 'APPROVED')
    .forEach((p) => {
      TTMK_TELEMETRY.decidePR(p.prId, 'APPROVED', 'Taweesak.kom', { commitTag: 'v2.5.0-prod' });
    });

  const gateOpen = TTMK_TELEMETRY.canDeployRelease();
  assert.strictEqual(gateOpen.allowed, true);

  const audits = TTMK_TELEMETRY.getAuditLogs();
  assert.ok(audits.some((a) => a.prId === highPr.prId && a.action === 'APPROVED' && a.actor === 'Taweesak.kom'));
});

test('3.2 Rejected HIGH risk PR keeps release gate blocked until resolved', () => {
  const riskyPr = TTMK_TELEMETRY.submitChangePR({
    title: 'Public Drive Folder Override',
    moduleName: 'Drive Storage',
    summary: 'Attempt to set ANYONE_WITH_LINK',
    riskLevel: 'HIGH'
  });
  TTMK_TELEMETRY.decidePR(riskyPr.prId, 'REJECTED', 'Taweesak.kom', { note: 'Violates PDPA policy' });
  const gateAfterReject = TTMK_TELEMETRY.canDeployRelease();
  assert.strictEqual(gateAfterReject.allowed, false);
  assert.strictEqual(gateAfterReject.rejectedHighCount, 1);
});

// ---------------------------------------------------------------------------
// SUITE 4: TELEMETRY PDPA MASKING & 90-DAY QUARTERLY AUDIT CYCLE
// ---------------------------------------------------------------------------
test('4.1 Error Telemetry masks Thai phone numbers, emails, and base64 images (PDPA)', () => {
  const err = TTMK_TELEMETRY.recordError('UPLOAD_FAILURE', {
    message: 'Failed for phone 0891234567 email test.driver@ttmk.co.th img data:image/jpeg;base64,' + 'A'.repeat(80)
  });
  assert.ok(!err.message.includes('0891234567'), 'Raw phone must be masked');
  assert.ok(err.message.includes('089-XXX-4567'), 'Masked phone format expected');
  assert.ok(!err.message.includes('test.driver@ttmk.co.th'), 'Raw email must be masked');
  assert.ok(err.message.includes('[BASE64_MEDIA_REDACTED]'), 'Base64 payload must be stripped');
});

test('4.2 Quarterly 90-Day Audit status classifies PASS, DUE_SOON (<=15d), and OVERDUE (>90d)', () => {
  const refNow = '2026-12-26T00:00:00Z';
  const passEval = TTMK_AUDIT_CYCLE.evaluateAuditStatus('2026-11-26T00:00:00Z', refNow); // 30 days elapsed -> 60 left
  assert.strictEqual(passEval.status, 'PASS');
  assert.strictEqual(passEval.daysRemaining, 60);

  const soonEval = TTMK_AUDIT_CYCLE.evaluateAuditStatus('2026-10-07T00:00:00Z', refNow); // 80 days elapsed -> 10 left
  assert.strictEqual(soonEval.status, 'DUE_SOON');
  assert.strictEqual(soonEval.daysRemaining, 10);

  const overEval = TTMK_AUDIT_CYCLE.evaluateAuditStatus('2026-09-10T00:00:00Z', refNow); // 107 days elapsed -> -17 left
  assert.strictEqual(overEval.status, 'OVERDUE');
  assert.ok(overEval.daysRemaining < 0);
});

// ---------------------------------------------------------------------------
// SUITE 5: RBAC PERMISSIONS, HMAC SIGNED SESSION TOKEN & SECURITY AUDIT
// ---------------------------------------------------------------------------
test('5.1 RBAC Menu & Action ACL enforces DRIVER, SUPERVISOR, and ADMIN boundaries', () => {
  // DRIVER allowed field modules, strictly blocked from PR_Gate, Bug_Logs, System_Config, User_Permissions
  assert.strictEqual(TTMK_GUARD.canAccess('DRIVER', 'alcohol'), true);
  assert.strictEqual(TTMK_GUARD.canAccess('DRIVER', 'tire'), true);
  assert.strictEqual(TTMK_GUARD.canAccess('DRIVER', 'quarterly'), true);
  assert.strictEqual(TTMK_GUARD.canAccess('DRIVER', 'rewards'), true);
  assert.strictEqual(TTMK_GUARD.canAccess('DRIVER', 'pr_gate'), false);
  assert.strictEqual(TTMK_GUARD.canAccess('DRIVER', 'bug_logs'), false);
  assert.strictEqual(TTMK_GUARD.canAccess('DRIVER', 'system_config'), false);
  assert.strictEqual(TTMK_GUARD.canAccess('DRIVER', 'user_permissions'), false);
  assert.strictEqual(TTMK_GUARD.canPerformAction('DRIVER', 'APPROVE_REWARD'), false);

  // SUPERVISOR can view reports & approve rewards + LOW/MEDIUM PRs, but CANNOT edit System_Config or approve HIGH Risk PRs
  assert.strictEqual(TTMK_GUARD.canAccess('SUPERVISOR', 'reports'), true);
  assert.strictEqual(TTMK_GUARD.canPerformAction('SUPERVISOR', 'APPROVE_REWARD'), true);
  assert.strictEqual(TTMK_GUARD.canPerformAction('SUPERVISOR', 'APPROVE_PR', { riskLevel: 'MEDIUM' }), true);
  assert.strictEqual(TTMK_GUARD.canPerformAction('SUPERVISOR', 'APPROVE_PR', { riskLevel: 'HIGH' }), false);
  assert.strictEqual(TTMK_GUARD.canAccess('SUPERVISOR', 'system_config'), false);
  assert.strictEqual(TTMK_GUARD.canAccess('SUPERVISOR', 'user_permissions'), false);

  // ADMIN has full access including HIGH Risk PR approval & RBAC management
  assert.strictEqual(TTMK_GUARD.canAccess('ADMIN', 'system_config'), true);
  assert.strictEqual(TTMK_GUARD.canAccess('ADMIN', 'user_permissions'), true);
  assert.strictEqual(TTMK_GUARD.canPerformAction('ADMIN', 'APPROVE_PR', { riskLevel: 'HIGH' }), true);

  // Non-ADMIN attempting to modify User_Roles must throw RBAC_FORBIDDEN
  assert.throws(() => {
    TTMK_GUARD.upsertUserRole({ userId: 'DRV-999', role: 'ADMIN' }, 'SUPERVISOR');
  }, /RBAC_FORBIDDEN/);
});

test('5.2 HMAC-SHA256 Signed Session Token verifies signature, role, and TTL expiration', () => {
  const secret = 'ttmk-test-hmac-secret-256-bit-key';
  const adminToken = TTMK_GUARD.issueSignedTokenForNode(
    { userId: 'ADM-001', displayName: 'Taweesak.kom', role: 'ADMIN', ttlSeconds: 3600 },
    secret
  );

  // Valid ADMIN token passes ADMIN check
  const okAdmin = TTMK_GUARD.verifySignedTokenForNode(adminToken, secret, ['ADMIN']);
  assert.strictEqual(okAdmin.valid, true);
  assert.strictEqual(okAdmin.session.role, 'ADMIN');

  // Tampered payload (forging DRIVER -> ADMIN) fails signature verification
  const driverToken = TTMK_GUARD.issueSignedTokenForNode(
    { userId: 'DRV-001', displayName: 'วิทวัส', role: 'DRIVER', ttlSeconds: 3600 },
    secret
  );
  const forgedPayload = Buffer.from(JSON.stringify({ uid: 'DRV-001', role: 'ADMIN', exp: Date.now() + 999999 })).toString('base64url');
  const forgedToken = `${forgedPayload}.${driverToken.split('.')[1]}`;
  const tamperedCheck = TTMK_GUARD.verifySignedTokenForNode(forgedToken, secret, ['ADMIN']);
  assert.strictEqual(tamperedCheck.valid, false);
  assert.strictEqual(tamperedCheck.code, 'INVALID_SIGNATURE');

  // Valid DRIVER token rejected when endpoint requires ['SUPERVISOR', 'ADMIN']
  const roleForbidden = TTMK_GUARD.verifySignedTokenForNode(driverToken, secret, ['SUPERVISOR', 'ADMIN']);
  assert.strictEqual(roleForbidden.valid, false);
  assert.strictEqual(roleForbidden.code, 'ROLE_FORBIDDEN');

  // Expired token (-10s TTL) rejected with TOKEN_EXPIRED
  const expiredToken = TTMK_GUARD.issueSignedTokenForNode(
    { userId: 'ADM-001', displayName: 'Taweesak.kom', role: 'ADMIN', ttlSeconds: -10 },
    secret
  );
  const expCheck = TTMK_GUARD.verifySignedTokenForNode(expiredToken, secret, ['ADMIN']);
  assert.strictEqual(expCheck.valid, false);
  assert.strictEqual(expCheck.code, 'TOKEN_EXPIRED');
});

test('5.3 User Issue Reporter & Remote Bug_Logs Cloud Puller deduplicate and scrub PDPA', async () => {
  const userIssue = TTMK_TELEMETRY.reportUserIssue({
    category: 'USER_UI_ISSUE',
    moduleName: 'TTMK-Mobile',
    driverId: 'DRV-001',
    message: 'แชทพิมพ์ไม่ได้ เบอร์ 0812345678 email drv1@ttmk.co.th'
  });
  assert.ok(userIssue && userIssue.id, 'User issue must produce an Error_ID');
  assert.ok(userIssue.message.includes('081-XXX-5678'), 'User issue phone must be PDPA-masked');
  assert.ok(!userIssue.message.includes('drv1@ttmk.co.th'), 'User issue email must be PDPA-masked');

  // Mock fetch to verify pullRemoteBugLogs merges new cloud logs & deduplicates existing IDs
  const origFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    json: async () => ({
      success: true,
      logs: [
        { id: userIssue.id, timestamp: '2026-12-27T01:00:00Z', type: 'USER_UI_ISSUE', message: 'Duplicate should be skipped' },
        { id: 'ERR-CLOUD-REMOTE-9001', timestamp: '2026-12-27T02:00:00Z', type: 'CAMERA_DEVICE_ERROR', driverId: 'DRV-007', url: 'android://apk', message: 'Camera busy on 0899998888' }
      ]
    })
  });
  try {
    const pullRes = await TTMK_TELEMETRY.pullRemoteBugLogs({ endpoint: 'https://mock.gas/exec' });
    assert.strictEqual(pullRes.pulled, 2);
    assert.strictEqual(pullRes.added, 1, 'Only non-duplicate remote log should be added');
    const merged = TTMK_TELEMETRY.getErrorHistory().find((x) => x.id === 'ERR-CLOUD-REMOTE-9001');
    assert.ok(merged, 'Merged remote bug must exist in history');
    assert.strictEqual(merged.sourceOrigin, 'CLOUD_BUG_LOGS');
    assert.ok(merged.message.includes('089-XXX-8888'), 'Pulled remote bug message must also be PDPA-masked');
  } finally {
    global.fetch = origFetch;
  }
});

// ---------------------------------------------------------------------------
// SUITE 6: PRE-BOOT TELEMETRY LOAD ORDER & INLINE HTML <SCRIPT> SYNTAX GUARD
// ---------------------------------------------------------------------------
test('6.1 Every HTML page loads ttmk-telemetry-pr.js in <head> FIRST and all inline <script> blocks compile with zero SyntaxErrors', () => {
  const rootDir = path.resolve(__dirname, '..');
  const htmlFiles = [
    'index.html',
    'TTMK-Mobile/index.html',
    'TTMK-Mobile/simulator.html',
    'Alcohol/index.html',
    'Alcohol/register.html',
    'CheckTruck/index.html',
    'maintenance/index.html'
  ];

  for (const rel of htmlFiles) {
    const fullPath = path.join(rootDir, rel);
    const html = fs.readFileSync(fullPath, 'utf8');

    // 1. Verify ttmk-telemetry-pr.js is loaded inside <head> BEFORE any inline <script> block!
    const headEnd = html.indexOf('</head>');
    assert.ok(headEnd > 0, `${rel} must have a </head> tag`);
    const headHtml = html.slice(0, headEnd);
    const telIdx = headHtml.indexOf('ttmk-telemetry-pr.js');
    assert.ok(telIdx > 0, `${rel} MUST load ttmk-telemetry-pr.js inside <head> to catch parse/boot SyntaxErrors!`);

    const firstScriptIdx = html.indexOf('<script');
    const telScriptTagIdx = html.lastIndexOf('<script', telIdx);
    assert.strictEqual(
      firstScriptIdx,
      telScriptTagIdx,
      `${rel} MUST load ttmk-telemetry-pr.js as the VERY FIRST <script> tag on the page!`
    );

    // 2. Parse every inline <script> block with Node vm.Script to catch any SyntaxError at build/test time!
    const scriptRegex = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
    let match;
    let blockIdx = 0;
    while ((match = scriptRegex.exec(html)) !== null) {
      const attrs = match[1] || '';
      const code = match[2] || '';
      if (/\bsrc\s*=/i.test(attrs)) continue;
      if (/\btype\s*=\s*["'](?!text\/javascript|application\/javascript)[^"']+["']/i.test(attrs)) continue;
      blockIdx++;
      if (!code.trim()) continue;
      // Calculate exact starting line number in the HTML file for clear diagnostics
      const lineOffset = html.slice(0, match.index).split('\n').length - 1;
      new vm.Script(code, { filename: `${rel}#inline-script-${blockIdx}`, lineOffset });
    }
  }
});

test('6.2 Zero empty <img/iframe src=""> or .src="" across all HTML/JS modules and all JS files compile with zero SyntaxErrors', () => {
  const rootDir = path.resolve(__dirname, '..');
  const htmlFiles = [
    'index.html',
    'TTMK-Mobile/index.html',
    'TTMK-Mobile/simulator.html',
    'Alcohol/index.html',
    'Alcohol/register.html',
    'CheckTruck/index.html',
    'maintenance/index.html'
  ];
  for (const rel of htmlFiles) {
    const html = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    assert.strictEqual(
      /<(img|iframe)\b[^>]*\bsrc=["']\s*["']/i.test(html),
      false,
      `${rel} must NOT contain empty <img src=""> or <iframe src=""> tags!`
    );
  }

  const jsFiles = [
    'ttmk-telemetry-pr.js',
    'ttmk-rbac-updater.js',
    'erp_driver_app_control.js',
    'enterprise_fleet_ops.js',
    'admin_docs_ebook_center.js',
    'admin_chat_and_line_oa.js',
    'thai_desk_calendar.js',
    'server.js',
    'TTMK-Mobile/js/ttmk-telemetry-pr.js',
    'TTMK-Mobile/js/ttmk-rbac-updater.js',
    'TTMK-Mobile/js/config-and-db.js',
    'TTMK-Mobile/js/modules-wizard.js',
    'TTMK-Mobile/js/reports-chat-voip.js',
    'TTMK-Mobile/js/driver-history-docs-ebook.js',
    'TTMK-Mobile/js/mobile-enterprise-addons.js',
    'TTMK-Mobile/js/app-main.js',
    'Alcohol/app.js',
    'Alcohol/register.js',
    'maintenance/app.js'
  ];
  for (const rel of jsFiles) {
    const code = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    new vm.Script(code, { filename: rel });
    assert.strictEqual(
      /<img\b[^>]*\bsrc=["']\s*["']/i.test(code) || /\.src\s*=\s*["']\s*["']/.test(code),
      false,
      `${rel} must NOT assign empty src="" on image/iframe elements!`
    );
  }
});

test('6.3 Pre-fix RESOURCE_LOAD_ERROR (#1 /file/d/<ID>/view & #2 empty img src) reconciles LIVE ERROR to 0 while new post-fix errors stay LIVE', () => {
  TTMK_TELEMETRY.clearErrorHistory();

  // Simulate historical pre-fix RESOURCE_LOAD_ERROR #1 & #2 pulled from Bug_Logs / stored before v2.5.3 fix
  TTMK_TELEMETRY.recordError('RESOURCE_LOAD_ERROR', {
    id: 'ERR-OLD-DRIVE-VIEW',
    timestamp: '2026-12-27T12:10:00.000Z',
    message: 'โหลดไฟล์ IMG ไม่สำเร็จ: https://drive.google.com/file/d/1RgCo_18Kiz7UHqatOD4DGVFNoVkTV448/view?usp=drivesdk',
    source: 'https://drive.google.com/file/d/1RgCo_18Kiz7UHqatOD4DGVFNoVkTV448/view?usp=drivesdk',
    skipCloudQueue: true
  });
  TTMK_TELEMETRY.recordError('RESOURCE_LOAD_ERROR', {
    id: 'ERR-OLD-EMPTY-SRC',
    timestamp: '2026-12-27T12:10:05.000Z',
    message: 'โหลดไฟล์ IMG ไม่สำเร็จ: https://closec16522.github.io/TTMK-Control-Center/index.html',
    source: 'https://closec16522.github.io/TTMK-Control-Center/index.html',
    skipCloudQueue: true
  });

  const hist = TTMK_TELEMETRY.getErrorHistory();
  const activeLive = hist.filter((b) => !TTMK_TELEMETRY.isBugResolved(b));
  assert.strictEqual(activeLive.length, 0, 'Pre-fix RESOURCE_LOAD_ERROR #1 and #2 must reconcile to RESOLVED so LIVE ERROR = 0');

  // Verify genuine future RESOURCE_LOAD_ERROR after fix cutoff STILL triggers LIVE ERROR!
  TTMK_TELEMETRY.recordError('RESOURCE_LOAD_ERROR', {
    id: 'ERR-FUTURE-GENUINE',
    timestamp: '2027-01-15T09:00:00.000Z',
    message: 'โหลดไฟล์ IMG ไม่สำเร็จ: https://example.com/missing_photo.jpg',
    source: 'https://example.com/missing_photo.jpg',
    skipCloudQueue: true
  });
  const afterNew = TTMK_TELEMETRY.getErrorHistory().filter((b) => !TTMK_TELEMETRY.isBugResolved(b));
  assert.strictEqual(afterNew.length, 1, 'Genuine post-fix resource errors must still surface as LIVE ERROR');
  TTMK_TELEMETRY.clearErrorHistory();
});

test('6.4 All Chat & VoIP UI, tabs, permissions, and polling loops are completely removed', () => {
  const rootDir = path.resolve(__dirname, '..');
  const ccHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  const mobHtml = fs.readFileSync(path.join(rootDir, 'TTMK-Mobile/index.html'), 'utf8');
  const simHtml = fs.readFileSync(path.join(rootDir, 'TTMK-Mobile/simulator.html'), 'utf8');
  const erpJs = fs.readFileSync(path.join(rootDir, 'erp_driver_app_control.js'), 'utf8');
  const repJs = fs.readFileSync(path.join(rootDir, 'TTMK-Mobile/js/reports-chat-voip.js'), 'utf8');
  const gsRoot = fs.readFileSync(path.join(rootDir, 'google_apps_script.gs'), 'utf8');
  const gsAlc = fs.readFileSync(path.join(rootDir, 'Alcohol/Code.gs'), 'utf8');

  assert.ok(!ccHtml.includes('nav-admin-chat') && !ccHtml.includes('tab-admin-chat') && !ccHtml.includes('admin_chat_and_line_oa.js'));
  assert.ok(!ccHtml.includes('openLineOaDockedChatWindow'));
  assert.ok(!mobHtml.includes('tab-view-chat') && !mobHtml.includes('bnav-chat') && !mobHtml.includes('modal-voip-call'));
  assert.ok(!simHtml.includes("openTabInSim('chat')") && !simHtml.includes('sendDriverChatMessage'));
  assert.ok(!erpJs.includes('openAdminChatForDriver') && !erpJs.includes('erpPermChat') && !erpJs.includes('inspChkChat'));
  assert.ok(!repJs.includes('sendDriverChatMessage') && !repJs.includes('VoipEngine') && !repJs.includes('Mobile_Chat_Logs'));
  assert.strictEqual(gsRoot, gsAlc, 'google_apps_script.gs and Alcohol/Code.gs must stay 100% identical');
  new vm.Script(gsRoot, { filename: 'google_apps_script.gs' });
});

// ============================================================================
// 7. REWARD CATALOG CRUD + PHOTO + STOCK & DYNAMIC POINT RULES TESTS
// ============================================================================
test('7.1 Reward Catalog CRUD, photo upload, stock=0 blocking, and stock decrement ONLY on APPROVED', () => {
  // 1. Add new reward item with uploaded photo DataURL & stockRemaining = 1
  const created = TTMK_POINTS_ENGINE.upsertRewardItem({
    id: 'RWD-TEST-JACKET',
    name: 'เสื้อแจ็คเก็ตสะท้อนแสง TTMK Limited',
    category: 'เครื่องแต่งกาย',
    pointsCost: 10,
    stockTotal: 5,
    stockRemaining: 1,
    imageUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/',
    icon: '🧥',
    status: 'ACTIVE',
    updatedBy: 'Taweesak.kom'
  });
  assert.strictEqual(created.id, 'RWD-TEST-JACKET');
  assert.strictEqual(created.stockRemaining, 1);
  assert.ok(created.imageUrl.startsWith('data:image/jpeg;base64,'));

  // 2. Give DRV-777 enough points (+25 via manual bonus)
  const bonusRes = TTMK_POINTS_ENGINE.awardManualAdjustment({
    driverId: 'DRV-777',
    driverName: 'สมชาย ทดสอบสต็อก',
    pointsDelta: 25,
    reason: 'โบนัสขับรถปลอดภัยประจำเดือน',
    adminName: 'Taweesak.kom'
  });
  assert.strictEqual(bonusRes.created, true);
  assert.strictEqual(bonusRes.balance, 25);

  // 3. First redemption request reserves last remaining unit (1 left -> 1 pending)
  const req1 = TTMK_POINTS_ENGINE.requestRedemption({
    driverId: 'DRV-777',
    driverName: 'สมชาย ทดสอบสต็อก',
    rewardId: 'RWD-TEST-JACKET'
  });
  assert.strictEqual(req1.status, 'PENDING_APPROVAL');

  // Second request before decision must be blocked because pending requests reserve remaining stock!
  assert.throws(
    () => TTMK_POINTS_ENGINE.requestRedemption({ driverId: 'DRV-777', driverName: 'สมชาย', rewardId: 'RWD-TEST-JACKET' }),
    /ถูกส่งคำขอรออนุมัติครบจำนวนคงเหลือ|หมดสต็อก/
  );

  // 4. Rejecting req1 must NOT deduct points or stock!
  const rej = TTMK_POINTS_ENGINE.decideRedemption(req1.redemptionId, 'REJECTED', 'Taweesak.kom');
  assert.strictEqual(rej.balanceAfter, 25);
  assert.strictEqual(TTMK_POINTS_ENGINE.loadCatalog().find((x) => x.id === 'RWD-TEST-JACKET').stockRemaining, 1);

  // 5. Re-request and APPROVE -> must deduct 10 points AND decrement stockRemaining from 1 -> 0
  const req2 = TTMK_POINTS_ENGINE.requestRedemption({
    driverId: 'DRV-777',
    driverName: 'สมชาย ทดสอบสต็อก',
    rewardId: 'RWD-TEST-JACKET'
  });
  const app = TTMK_POINTS_ENGINE.decideRedemption(req2.redemptionId, 'APPROVED', 'Taweesak.kom');
  assert.strictEqual(app.balanceAfter, 15);
  assert.strictEqual(app.rewardAfter.stockRemaining, 0);

  // 6. When stockRemaining == 0, further requests are blocked immediately
  assert.throws(
    () => TTMK_POINTS_ENGINE.requestRedemption({ driverId: 'DRV-777', driverName: 'สมชาย', rewardId: 'RWD-TEST-JACKET' }),
    /หมดสต็อก/
  );

  // 7. Restock +3 and delete item cleanly
  const restocked = TTMK_POINTS_ENGINE.adjustRewardStock('RWD-TEST-JACKET', 3, 'Taweesak.kom');
  assert.strictEqual(restocked.stockRemaining, 3);
  const delRes = TTMK_POINTS_ENGINE.deleteRewardItem('RWD-TEST-JACKET');
  assert.ok(Array.isArray(delRes));
  assert.strictEqual(TTMK_POINTS_ENGINE.loadCatalog().some((x) => x.id === 'RWD-TEST-JACKET'), false);
});

test('7.2 Dynamic Point_Rules: PER_TRIP maxPerDay cap, custom point value, 7-day Streak Bonus & Hash-Chain integrity', () => {
  // 1. Switch ALCOHOL_CHECK to PER_TRIP (+2 pts per trip, max 2 trips/day)
  TTMK_POINTS_ENGINE.upsertPointRule({
    eventType: 'ALCOHOL_CHECK',
    label: 'ตรวจแอลกอฮอล์ต่อรอบงาน',
    points: 2,
    frequency: 'PER_TRIP',
    maxPerDay: 2,
    enabled: true
  });

  const t1 = TTMK_POINTS_ENGINE.awardPoints({
    eventType: 'ALCOHOL_CHECK',
    driverId: 'DRV-888',
    driverName: 'วีระ หลายเที่ยว',
    vehiclePlate: '72-8297',
    date: '2026-12-28',
    refId: 'TRIP-1'
  });
  const t2 = TTMK_POINTS_ENGINE.awardPoints({
    eventType: 'ALCOHOL_CHECK',
    driverId: 'DRV-888',
    driverName: 'วีระ หลายเที่ยว',
    vehiclePlate: '72-8297',
    date: '2026-12-28',
    refId: 'TRIP-2'
  });
  const t3 = TTMK_POINTS_ENGINE.awardPoints({
    eventType: 'ALCOHOL_CHECK',
    driverId: 'DRV-888',
    driverName: 'วีระ หลายเที่ยว',
    vehiclePlate: '72-8297',
    date: '2026-12-28',
    refId: 'TRIP-3'
  });

  assert.strictEqual(t1.created, true);
  assert.strictEqual(t1.entry.pointsDelta, 2);
  assert.strictEqual(t2.created, true);
  assert.strictEqual(t2.entry.pointsDelta, 2);
  assert.strictEqual(t3.created, false);
  assert.strictEqual(t3.capReached, true, '3rd trip on same day must be capped by maxPerDay=2');

  // 2. Restore default rules and test 7-day consecutive STREAK_7D_BONUS (+5 pts on day 7)
  TTMK_POINTS_ENGINE.resetPointRulesToDefault();
  let seventhDayRes = null;
  for (let d = 1; d <= 7; d++) {
    const dt = `2026-11-0${d}`;
    seventhDayRes = TTMK_POINTS_ENGINE.awardPoints({
      eventType: 'TRUCK_INSPECT',
      driverId: 'DRV-999',
      driverName: 'ทวีศักดิ์ วินัยดี',
      vehiclePlate: '72-8297',
      date: dt,
      refId: `CHK-${d}`
    });
  }
  assert.strictEqual(seventhDayRes.created, true);
  assert.ok(Array.isArray(seventhDayRes.streakBonuses) && seventhDayRes.streakBonuses.length === 1, '7th consecutive day must auto-award STREAK_7D_BONUS');
  assert.strictEqual(seventhDayRes.streakBonuses[0].pointsDelta, 5);
  assert.strictEqual(seventhDayRes.balance, 7 + 5);

  // 3. Verify Append-Only Hash-Chain integrity across all new operations
  const chainCheck = TTMK_POINTS_ENGINE.verifyLedgerIntegrity();
  assert.strictEqual(chainCheck.valid, true, 'Points_Ledger Hash-Chain must remain 100% valid after CRUD, redemptions, streaks, and manual bonuses');
});

test('7.3 Inline Reward/Stock editors, 2-way ERP Driver-Vehicle sync, Odometer=0 defaults, BP Confirm buttons, and Bank e-KYC Camera alignment', () => {
  const rootDir = path.resolve(__dirname, '..');
  const entOps = fs.readFileSync(path.join(rootDir, 'enterprise_fleet_ops.js'), 'utf8');
  const erpJs = fs.readFileSync(path.join(rootDir, 'erp_driver_app_control.js'), 'utf8');
  const mobHtml = fs.readFileSync(path.join(rootDir, 'TTMK-Mobile/index.html'), 'utf8');
  const mobCss = fs.readFileSync(path.join(rootDir, 'TTMK-Mobile/css/app.css'), 'utf8');
  const mobCfg = fs.readFileSync(path.join(rootDir, 'TTMK-Mobile/js/config-and-db.js'), 'utf8');
  const mobWiz = fs.readFileSync(path.join(rootDir, 'TTMK-Mobile/js/modules-wizard.js'), 'utf8');
  const mobMain = fs.readFileSync(path.join(rootDir, 'TTMK-Mobile/js/app-main.js'), 'utf8');
  const alcHtml = fs.readFileSync(path.join(rootDir, 'Alcohol/index.html'), 'utf8');
  const alcJs = fs.readFileSync(path.join(rootDir, 'Alcohol/app.js'), 'utf8');
  const regHtml = fs.readFileSync(path.join(rootDir, 'Alcohol/register.html'), 'utf8');
  const regJs = fs.readFileSync(path.join(rootDir, 'Alcohol/register.js'), 'utf8');
  const chkHtml = fs.readFileSync(path.join(rootDir, 'CheckTruck/index.html'), 'utf8');
  const mntHtml = fs.readFileSync(path.join(rootDir, 'maintenance/index.html'), 'utf8');

  // 1. Direct Reward Catalog & Stock controls + token fix
  assert.ok(entOps.includes('setRewardStockDirect') && entOps.includes('quickDeltaRewardStock') && entOps.includes('setRewardPointsDirect'));
  assert.ok(entOps.includes('sess.token || sess.sessionToken'));

  // 2. 2-way ERP Driver <-> Vehicle sync across Control Center & Mobile
  assert.ok(entOps.includes('refreshEnterpriseViewsFromErp') && erpJs.includes('refreshEnterpriseViewsFromErp'));
  assert.ok(mobMain.includes('MOBILE_SELF_PROFILE_UPDATED') && erpJs.includes('MOBILE_SELF_PROFILE_UPDATED'));
  assert.ok(mobMain.includes('getMergedFleetPlatesForMobile'));

  // 3. Odometer defaults to 0 (never pre-filled 152500 / 120000)
  assert.ok(!mobWiz.includes("'152500'") && !mobHtml.includes('value="152500"'));
  assert.ok(!erpJs.includes('odo: 120000'));
  assert.ok(chkHtml.includes('id="finalOdometer" value="0"') && mntHtml.includes('id="odometer" value="0"'));

  // 4. Explicit Blood Pressure Confirm button on both Mobile & Web Alcohol apps
  assert.ok(mobHtml.includes('btnConfirmBpReading') && mobWiz.includes('confirmBpValues()') && mobWiz.includes('this.bpConfirmed'));
  assert.ok(alcHtml.includes('btnConfirmBPReading') && alcJs.includes('window.confirmBPReading') && alcJs.includes('appState.bpConfirmed'));

  // 5. Bank e-KYC full-viewport Face & Shoulders SVG reticle + 3:4 center-crop alignment + anti-mirror rear camera + 3-col bottom nav
  assert.ok(mobHtml.includes('kycFaceCutoutAlc') && alcHtml.includes('webAlcKycMask') && regHtml.includes('regMasterKycMask'));
  assert.ok(mobCfg.includes('stageAspect') && alcJs.includes('stageAspect') && regJs.includes('stageAspect'));
  assert.ok(mobWiz.includes('camera-unmirrored') && mobCss.includes('grid-template-columns: repeat(3, minmax(0, 1fr))'));
});

test('7.4 Dashboard Daily Alcohol & Truck Inspection Compliance Cards mount & compute done vs pending rosters', () => {
  const rootDir = path.resolve(__dirname, '..');
  const ccHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  const entOps = fs.readFileSync(path.join(rootDir, 'enterprise_fleet_ops.js'), 'utf8');

  assert.strictEqual((ccHtml.match(/id="entDailyComplianceMount"/g) || []).length, 1, 'Overview Dashboard must contain exactly 1 #entDailyComplianceMount');
  assert.ok(ccHtml.includes('renderDailyComplianceDashboard()'), 'renderAllTables must refresh daily compliance dashboard');
  assert.ok(
    entOps.includes('computeDailyComplianceSummary') &&
    entOps.includes('setDailyComplianceDate') &&
    entOps.includes('setDailyAlcFilter') &&
    entOps.includes('setDailyTruckFilter'),
    'enterprise_fleet_ops.js must expose daily alcohol & truck compliance summary and filter controls'
  );
});

test('7.5 Manual Bonus supports Driver/Vehicle ERP selection & Route_Plans /file/d/<ID>/view RESOURCE_LOAD_ERROR is eliminated', () => {
  const rootDir = path.resolve(__dirname, '..');
  const ccHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  const entOps = fs.readFileSync(path.join(rootDir, 'enterprise_fleet_ops.js'), 'utf8');
  const mobCfg = fs.readFileSync(path.join(rootDir, 'TTMK-Mobile/js/config-and-db.js'), 'utf8');
  const mobCss = fs.readFileSync(path.join(rootDir, 'TTMK-Mobile/css/app.css'), 'utf8');

  // 1. Manual Bonus panel allows selecting by Driver OR by Vehicle + quick search filter
  assert.ok(
    entOps.includes('id="manualPtsDriverSelect"') &&
    entOps.includes('id="manualPtsVehicleSelect"') &&
    entOps.includes('onManualBonusDriverPick') &&
    entOps.includes('onManualBonusVehiclePick') &&
    entOps.includes('filterManualBonusTargets'),
    'Manual Bonus panel must let Admin select either Driver or Vehicle from ERP with auto-linking'
  );

  // 2. Route_Plans waypoint photos normalize Google Drive /file/d/<ID>/view links before setting <img src>
  assert.ok(
    ccHtml.includes('window.normalizeDriveImageUrl(wp.photoUrl)'),
    'Route_Plans waypoint images must pass through normalizeDriveImageUrl to prevent RESOURCE_LOAD_ERROR'
  );

  // 3. Historical Route_Plans 1YyUvG2M /view errors up to 2027-01-01T10:54Z reconcile to RESOLVED (LIVE ERROR = 0)
  TTMK_TELEMETRY.clearErrorHistory();
  TTMK_TELEMETRY.recordError('RESOURCE_LOAD_ERROR', {
    id: 'ERR-ROUTE-PLAN-DRIVE-VIEW',
    timestamp: '2027-01-01T10:47:20.000Z',
    message: 'โหลดไฟล์ IMG ไม่สำเร็จ: https://drive.google.com/file/d/1YyUvG2M_m_tbgcQf604-0HkTpnTkY5CV/view?usp=drivesdk',
    source: 'https://drive.google.com/file/d/1YyUvG2M_m_tbgcQf604-0HkTpnTkY5CV/view?usp=drivesdk',
    skipCloudQueue: true
  });
  const liveBugs = TTMK_TELEMETRY.getErrorHistory().filter((b) => !TTMK_TELEMETRY.isBugResolved(b));
  assert.strictEqual(liveBugs.length, 0, 'Pre-fix Route_Plans /file/d/1YyUvG2M.../view errors must reconcile to 0 LIVE ERROR');
  TTMK_TELEMETRY.clearErrorHistory();

  // 4. Mobile SEED_DRIVERS DRV-001 aligned with ERP + solid SweetAlert2 popup CSS
  assert.ok(mobCfg.includes("driverId: 'DRV-001'") && mobCfg.includes("driverName: 'วิทวัส สอนพรม'"));
  assert.ok(mobCss.includes('.swal2-popup'));
});

test('7.6 Bug Report clears fixed Alerts, groups what was fixed, and preserves remaining active bugs', () => {
  TTMK_TELEMETRY.clearErrorHistory();

  // Record 2 duplicate occurrences of Bug A (to be fixed) and 1 occurrence of Bug B (remaining unfixed)
  const a1 = TTMK_TELEMETRY.recordError('WINDOW_ERROR', {
    id: 'ERR-TEST-FIX-A1',
    timestamp: '2027-01-16T08:00:00.000Z',
    message: 'TypeError: sample bug A',
    skipCloudQueue: true
  });
  TTMK_TELEMETRY.recordError('WINDOW_ERROR', {
    id: 'ERR-TEST-FIX-A2',
    timestamp: '2027-01-16T08:01:00.000Z',
    message: 'TypeError: sample bug A',
    skipCloudQueue: true
  });
  TTMK_TELEMETRY.recordError('PROMISE_REJECTION', {
    id: 'ERR-TEST-REMAIN-B1',
    timestamp: '2027-01-16T08:02:00.000Z',
    message: 'Timeout: remaining bug B',
    skipCloudQueue: true
  });

  let sum = TTMK_TELEMETRY.getBugResolutionSummary();
  assert.strictEqual(sum.activeCount, 3);
  assert.strictEqual(sum.resolvedCount, 0);

  // Resolving A1 clears Alert for A1 + duplicate A2 with fix note, leaving only B1 active!
  const res = TTMK_TELEMETRY.resolveBugById(a1.id, {
    versionTag: 'v2.5.7',
    note: 'เพิ่ม null-check ป้องกัน TypeError แล้ว'
  });
  assert.strictEqual(res.resolvedCount, 2);

  sum = TTMK_TELEMETRY.getBugResolutionSummary();
  assert.strictEqual(sum.activeCount, 1, 'Only unfixed Bug B1 must remain in Active Alerts');
  assert.strictEqual(sum.activeBugs[0].id, 'ERR-TEST-REMAIN-B1');
  assert.strictEqual(sum.resolvedCount, 2);
  assert.strictEqual(sum.groupedResolved.length, 1, 'Duplicate fixed alerts must group into 1 summary topic');
  assert.strictEqual(sum.groupedResolved[0].count, 2);
  assert.ok(sum.groupedResolved[0].resolvedNote.includes('null-check'));

  // Purging resolved history removes ONLY resolved items and keeps unfixed B1 intact!
  const purged = TTMK_TELEMETRY.clearResolvedHistoryOnly();
  assert.strictEqual(purged.removedCount, 2);
  assert.strictEqual(purged.remainingActiveCount, 1);
  assert.strictEqual(TTMK_TELEMETRY.getBugResolutionSummary().activeCount, 1);

  // Finally resolving all remaining active bugs drops Active Alerts to 0
  const allRes = TTMK_TELEMETRY.resolveAllActiveBugs({ versionTag: 'v2.5.7', note: 'แก้ครบทุกข้อแล้ว' });
  assert.strictEqual(allRes.resolvedCount, 1);
  assert.strictEqual(TTMK_TELEMETRY.getBugResolutionSummary().activeCount, 0);
  TTMK_TELEMETRY.clearErrorHistory();
});

test('7.7 Multi-User Account & SHA-256 Login Credential Management (9.2 User_Roles + Staff/Admin Login)', () => {
  const rootDir = path.resolve(__dirname, '..');
  const ccHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  const entOps = fs.readFileSync(path.join(rootDir, 'enterprise_fleet_ops.js'), 'utf8');
  const gasCode = fs.readFileSync(path.join(rootDir, 'google_apps_script.gs'), 'utf8');

  // 1. UI & GAS integration hooks exist
  assert.ok(ccHtml.includes('openStaffUserLoginModal') && ccHtml.includes('topStaffLoginBtnLabel'));
  assert.ok(
    entOps.includes('openUserAccountEditorModal') &&
    entOps.includes('openStaffUserLoginModal') &&
    entOps.includes('copyUserLoginCard') &&
    entOps.includes('removeUserAccount')
  );
  assert.ok(
    gasCode.includes('listSanitizedUserRolesFromVault') &&
    gasCode.includes('RBAC_DELETE_USER_ROLE') &&
    gasCode.includes('"Username", "Department"')
  );

  // 2. Create Co-Admin & Tracking Supervisor accounts with plaintext password -> stored strictly as 64-char SHA-256 hash
  const nextAdmId = TTMK_GUARD.generateNextRoleUserId('ADMIN', TTMK_GUARD.getUserRolesDirectory());
  assert.ok(/^ADM-\d{3}$/.test(nextAdmId) && nextAdmId !== 'ADM-001');

  TTMK_GUARD.upsertUserRole({
    userId: 'ADM-002',
    username: 'admin_helper',
    displayName: 'คุณนิตยา ช่วยติดตามงาน',
    phoneOrEmail: '089-123-4567',
    department: 'ทีม Admin ช่วยติดตามผลตรวจรายวัน',
    role: 'ADMIN',
    plainPasscode: 'Track@2027',
    requirePasscode: true
  }, 'ADMIN');

  const rawVaultJson = JSON.stringify(TTMK_GUARD.getUserRolesDirectory());
  assert.ok(!rawVaultJson.includes('Track@2027'), 'Plaintext passcode must NEVER be stored in User_Roles directory');
  const savedCoAdmin = TTMK_GUARD.getUserRolesDirectory().find((u) => u.userId === 'ADM-002');
  assert.ok(savedCoAdmin && savedCoAdmin.passcodeSha256.length === 64 && savedCoAdmin.hasLoginPasscode === true);
  assert.strictEqual(savedCoAdmin.phoneNormalized, '0891234567');

  // 3. Authenticate using Username, User_ID, and 10-digit Phone; reject wrong password
  const badLogin = TTMK_GUARD.authenticateLocalUser({ identifier: 'admin_helper', passcode: 'WrongPass' });
  assert.strictEqual(badLogin.ok, false);

  const loginByUsername = TTMK_GUARD.authenticateLocalUser({ identifier: 'admin_helper', passcode: 'Track@2027' });
  assert.strictEqual(loginByUsername.ok, true);
  assert.strictEqual(loginByUsername.session.role, 'ADMIN');
  assert.strictEqual(loginByUsername.session.userId, 'ADM-002');

  const loginByPhone = TTMK_GUARD.authenticateLocalUser({ identifier: '0891234567', passcode: 'Track@2027' });
  assert.strictEqual(loginByPhone.ok, true);

  // 4. Editing displayName without re-entering password preserves existing SHA-256 login hash
  TTMK_GUARD.upsertUserRole({
    userId: 'ADM-002',
    username: 'admin_helper',
    displayName: 'คุณนิตยา (Admin ติดตามงาน)',
    role: 'ADMIN'
  }, 'ADMIN');
  assert.strictEqual(TTMK_GUARD.authenticateLocalUser({ identifier: 'ADM-002', passcode: 'Track@2027' }).ok, true);

  // 5. Suspending account blocks login immediately; Primary Owner ADM-001 cannot be suspended or deleted
  TTMK_GUARD.setUserRoleStatus('ADM-002', 'SUSPENDED', 'ADMIN');
  const suspendedLogin = TTMK_GUARD.authenticateLocalUser({ identifier: 'admin_helper', passcode: 'Track@2027' });
  assert.strictEqual(suspendedLogin.ok, false);
  assert.strictEqual(suspendedLogin.code, 'ACCOUNT_SUSPENDED');

  assert.throws(() => TTMK_GUARD.deleteUserRole('ADM-001', 'ADMIN'), /ADM-001/);
  assert.throws(() => TTMK_GUARD.setUserRoleStatus('ADM-001', 'SUSPENDED', 'ADMIN'), /ADM-001/);

  // Clean up test user & restore ADM-001 active session
  TTMK_GUARD.deleteUserRole('ADM-002', 'ADMIN');
  TTMK_GUARD.clearActiveSession();
});

(async () => {
  for (const t of testQueue) {
    await t.fn();
    passed++;
    console.log(`  [PASS] ${t.name}`);
  }
  console.log(`\nALL ${passed} TESTS PASSED SUCCESSFULLY!`);
})().catch((err) => {
  console.error('\nTEST SUITE FAILED:', err);
  process.exit(1);
});
