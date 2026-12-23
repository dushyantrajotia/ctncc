const fs = require('fs');
const path = require('path');

const BASELINE_TERM_KEY = '2026-H2';
const MAX_SEMESTER = 10;
const AUDIT_SEMESTER_ACTION = 'auto_semester_promotion';
const AUDIT_YEAR_ACTION = 'auto_year_promotion';
const ARCHIVE_SNAPSHOT_ACTION = 'continuing_attendance_snapshot';
const INITIAL_ARCHIVE_PATH = path.join(__dirname, 'archives', 'continuing_attendance_2025_26.json');

let verifiedUpToTermKey = null;
let inFlightPromise = null;
let continuingCache = { fetchedAt: 0, map: null };

function getIstDateInfo(now = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const dateStr = formatter.format(now); // YYYY-MM-DD
  const [yearStr, monthStr, dayStr] = dateStr.split('-');
  return {
    year: parseInt(yearStr, 10),
    month: parseInt(monthStr, 10),
    day: parseInt(dayStr, 10),
    dateStr,
  };
}

function getTermKey({ year, month }) {
  return `${year}-${month <= 6 ? 'H1' : 'H2'}`;
}

function parseTermKey(termKey) {
  const match = String(termKey || '').match(/^(\d{4})-(H1|H2)$/);
  if (!match) return null;
  return {
    year: parseInt(match[1], 10),
    half: match[2],
  };
}

function compareTermKeys(a, b) {
  const pa = parseTermKey(a);
  const pb = parseTermKey(b);
  if (!pa || !pb) return 0;
  const va = pa.year * 2 + (pa.half === 'H2' ? 1 : 0);
  const vb = pb.year * 2 + (pb.half === 'H2' ? 1 : 0);
  return va - vb;
}

function getNextTermKey(termKey) {
  const parsed = parseTermKey(termKey);
  if (!parsed) return null;
  return parsed.half === 'H1' ? `${parsed.year}-H2` : `${parsed.year + 1}-H1`;
}

function getPendingTermKeys(currentTermKey, baselineTermKey = BASELINE_TERM_KEY) {
  if (compareTermKeys(currentTermKey, baselineTermKey) <= 0) {
    return [];
  }
  const terms = [];
  let cursor = getNextTermKey(baselineTermKey);
  while (cursor && compareTermKeys(cursor, currentTermKey) <= 0) {
    terms.push(cursor);
    cursor = getNextTermKey(cursor);
  }
  return terms;
}

function getEndingSessionForJulyTerm(termKey) {
  const parsed = parseTermKey(termKey);
  if (!parsed || parsed.half !== 'H2') return null;
  const startYear = parsed.year - 1;
  const endShort = String(parsed.year).slice(-2);
  return `${startYear}-${endShort}`;
}

function getSessionDateBounds(sessionId) {
  const parts = String(sessionId || '').split('-');
  if (parts.length !== 2) return null;
  const startYear = parseInt(parts[0], 10);
  if (Number.isNaN(startYear)) return null;
  return {
    start: `${startYear}-07-01`,
    end: `${startYear + 1}-06-30`,
  };
}

function getCurrentAcademicSession(now = new Date()) {
  const { year, month } = getIstDateInfo(now);
  const startYear = month >= 7 ? year : year - 1;
  const endShort = String(startYear + 1).slice(-2);
  return `${startYear}-${endShort}`;
}

function getAvailableSessions(now = new Date()) {
  const currentSession = getCurrentAcademicSession(now);
  const sessions = [
    { id: currentSession, label: `Session ${currentSession} (Current)`, isCurrent: true },
  ];
  if (currentSession !== '2025-26') {
    sessions.push({
      id: '2025-26',
      label: 'Session 2025-26 (38 Classes Archive)',
      isCurrent: false,
    });
  }
  return { currentSession, sessions };
}

function getNextScheduledPromotionDate(istInfo) {
  if (istInfo.month <= 6) {
    return `${istInfo.year}-07-01`;
  }
  return `${istInfo.year + 1}-01-01`;
}

function getNextScheduledYearPromotionDate(istInfo) {
  if (istInfo.month <= 6) {
    return `${istInfo.year}-07-01`;
  }
  return `${istInfo.year + 1}-07-01`;
}

function parseSemesterNumber(semValue) {
  const raw = String(semValue || '').trim();
  if (!raw) return null;
  const match = raw.match(/^(\d+)(?:\s*(?:st|nd|rd|th))?(?:\s*sem(?:ester)?)?$/i);
  if (!match) return null;
  const num = parseInt(match[1], 10);
  return Number.isFinite(num) && num >= 1 ? num : null;
}

function formatOrdinalSemester(n) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
}

function getNextSemesterValue(semValue, maxSem = MAX_SEMESTER) {
  const num = parseSemesterNumber(semValue);
  if (!num || num >= maxSem) return null;
  return formatOrdinalSemester(num + 1);
}

function normalizeNccYearBucket(yearValue) {
  const raw = String(yearValue || '').trim().toLowerCase();
  if (!raw) return '';
  if (raw.startsWith('1')) return '1st';
  if (raw.startsWith('2')) return '2nd';
  if (raw.startsWith('3')) return '3rd';
  return '';
}

function getNextNccYearValue(yearValue) {
  const bucket = normalizeNccYearBucket(yearValue);
  if (bucket === '1st') return '2nd';
  if (bucket === '2nd') return '3rd';
  if (bucket === '3rd') return 'Passed Out';
  return null;
}

function loadBaselineContinuingSnapshot() {
  try {
    if (!fs.existsSync(INITIAL_ARCHIVE_PATH)) return null;
    const parsed = JSON.parse(fs.readFileSync(INITIAL_ARCHIVE_PATH, 'utf8'));
    return parsed && typeof parsed.records === 'object' ? parsed : null;
  } catch (err) {
    console.warn('[Continuing Attendance] Could not read baseline archive JSON:', err.message);
    return null;
  }
}

function mergeSnapshotRecordsIntoMap(targetMap, recordsObj) {
  if (!recordsObj || typeof recordsObj !== 'object') return;
  for (const [rawRegNo, entry] of Object.entries(recordsObj)) {
    const regNo = String(rawRegNo || '').trim();
    if (!regNo || !entry || !entry.percentage) continue;
    const existing = targetMap.get(regNo) || { year1: null, year2: null };
    if (entry.slot === 'year1') {
      existing.year1 = entry.percentage;
    } else if (entry.slot === 'year2') {
      existing.year2 = entry.percentage;
    }
    targetMap.set(regNo, existing);
  }
}

async function getContinuingAttendanceMap(supabase, { forceRefresh = false } = {}) {
  const nowMs = Date.now();
  if (!forceRefresh && continuingCache.map && (nowMs - continuingCache.fetchedAt < 5 * 60 * 1000)) {
    return continuingCache.map;
  }

  const map = new Map();
  const baseline = loadBaselineContinuingSnapshot();
  if (baseline) {
    mergeSnapshotRecordsIntoMap(map, baseline.records);
  }

  try {
    const { data: snapshotRows, error } = await supabase
      .from('audit_logs')
      .select('target_reg_no, metadata, created_at')
      .eq('action', ARCHIVE_SNAPSHOT_ACTION)
      .eq('table_name', 'cadets')
      .order('created_at', { ascending: true });

    if (!error && Array.isArray(snapshotRows)) {
      snapshotRows.forEach(row => {
        if (row?.metadata?.records) {
          mergeSnapshotRecordsIntoMap(map, row.metadata.records);
        }
      });
    }
  } catch (err) {
    console.warn('[Continuing Attendance] Snapshot query warning:', err.message || err);
  }

  continuingCache = { fetchedAt: nowMs, map };
  return map;
}

function attachContinuingAttendance(cadet, continuingMap) {
  const bucket = normalizeNccYearBucket(cadet?.year_in_ncc);
  const regNo = String(cadet?.reg_no || '').trim();
  const entry = continuingMap && regNo ? continuingMap.get(regNo) : null;

  if (bucket === '2nd') {
    const y1 = entry?.year1 || null;
    return {
      prev_year1_attendance: y1,
      prev_year2_attendance: null,
      previous_year_attendance: y1,
    };
  }

  if (bucket === '3rd') {
    const y1 = entry?.year1 || null;
    const y2 = entry?.year2 || null;
    return {
      prev_year1_attendance: y1,
      prev_year2_attendance: y2,
      previous_year_attendance: y2,
    };
  }

  // 1st year cadets (new enrollments) and Passed Out cadets have blank previous attendance
  return {
    prev_year1_attendance: null,
    prev_year2_attendance: null,
    previous_year_attendance: null,
  };
}

async function snapshotContinuingAttendanceForSession({ supabase, endingSession, termKey, workingCadets, istDateStr, logger }) {
  if (!endingSession) return null;

  const { data: existingSnap, error: snapCheckErr } = await supabase
    .from('audit_logs')
    .select('id')
    .eq('action', ARCHIVE_SNAPSHOT_ACTION)
    .eq('table_name', 'cadets')
    .eq('target_reg_no', endingSession)
    .limit(1);

  if (snapCheckErr) {
    logger.error(`[Continuing Attendance] Could not verify snapshot for ${endingSession}:`, snapCheckErr.message);
    return null;
  }

  if (existingSnap && existingSnap.length > 0) {
    return { session: endingSession, skipped: true };
  }

  const bounds = getSessionDateBounds(endingSession);
  if (!bounds) return null;

  const { data: sessionRecords, error: recErr } = await supabase
    .from('attendance_records')
    .select('reg_no, date, status')
    .gte('date', bounds.start)
    .lte('date', bounds.end);

  if (recErr) {
    logger.error(`[Continuing Attendance] Failed reading attendance_records for ${endingSession}:`, recErr.message);
    return null;
  }

  const cadetBucketByRegNo = new Map();
  workingCadets.forEach(c => {
    cadetBucketByRegNo.set(String(c.reg_no), normalizeNccYearBucket(c.year_in_ncc));
  });

  const yearDates = { '1st': new Set(), '2nd': new Set() };
  const allDates = new Set();
  const presentCounts = {};

  (sessionRecords || []).forEach(r => {
    allDates.add(r.date);
    const bucket = cadetBucketByRegNo.get(String(r.reg_no));
    if (bucket === '1st' || bucket === '2nd') {
      yearDates[bucket].add(r.date);
    }
    if (r.status === 'P') {
      presentCounts[r.reg_no] = (presentCounts[r.reg_no] || 0) + 1;
    }
  });

  const records = {};
  let retained1stTo2nd = 0;
  let retained2ndTo3rd = 0;

  for (const cadet of workingCadets) {
    const regNo = String(cadet.reg_no || '').trim();
    const bucket = normalizeNccYearBucket(cadet.year_in_ncc);
    if (bucket !== '1st' && bucket !== '2nd') {
      // 3rd year cadets are passing out; do not retain their archive percentage
      continue;
    }

    const present = presentCounts[regNo] || 0;
    const baseDates = yearDates[bucket].size > 0 ? yearDates[bucket] : allDates;
    const total = Math.max(baseDates.size, present);
    const percentage = total > 0 ? `${((present / total) * 100).toFixed(2)}%` : '0.00%';

    records[regNo] = {
      slot: bucket === '1st' ? 'year1' : 'year2',
      fromYear: bucket,
      toYear: bucket === '1st' ? '2nd' : '3rd',
      percentage,
      present,
      total,
    };

    if (bucket === '1st') retained1stTo2nd++;
    else retained2ndTo3rd++;
  }

  const details = `Saved continuing attendance snapshot for ${endingSession} (${retained1stTo2nd} 1st→2nd, ${retained2ndTo3rd} 2nd→3rd; 3rd-year pass-outs excluded)`;
  const { error: insertErr } = await supabase.from('audit_logs').insert({
    actor_role: 'system',
    actor_id: 'auto_scheduler',
    action: ARCHIVE_SNAPSHOT_ACTION,
    table_name: 'cadets',
    target_reg_no: endingSession,
    details,
    metadata: {
      session: endingSession,
      termKey,
      istDate: istDateStr,
      counts: { retained1stTo2nd, retained2ndTo3rd, totalRetained: retained1stTo2nd + retained2ndTo3rd },
      records,
    },
  });

  if (insertErr) {
    logger.error(`[Continuing Attendance] Failed storing snapshot for ${endingSession}:`, insertErr.message);
  } else {
    continuingCache = { fetchedAt: 0, map: null };
    logger.log(`[Continuing Attendance] ${details}`);
  }

  return {
    session: endingSession,
    retained1stTo2nd,
    retained2ndTo3rd,
  };
}

async function applyCadetFieldUpdates(supabase, updates, fieldName, logger, label) {
  const chunkSize = 20;
  let failedUpdates = 0;
  for (let i = 0; i < updates.length; i += chunkSize) {
    const batch = updates.slice(i, i + chunkSize);
    const results = await Promise.all(
      batch.map(u =>
        supabase
          .from('cadets')
          .update({ [fieldName]: u.nextValue })
          .eq('reg_no', u.reg_no)
      )
    );
    results.forEach((res, idx) => {
      if (res.error) {
        failedUpdates++;
        logger.error(`[${label}] Failed updating ${batch[idx].reg_no}:`, res.error.message);
      }
    });
  }
  return failedUpdates;
}

async function runPendingPromotions({ supabase, now, logger, useCache }) {
  const istInfo = getIstDateInfo(now);
  const currentTermKey = getTermKey(istInfo);

  if (useCache && verifiedUpToTermKey === currentTermKey) {
    return {
      currentTermKey,
      promotedTerms: [],
      yearPromotedTerms: [],
      snapshotsSaved: [],
      skippedTerms: [],
      cached: true,
    };
  }

  const candidateTerms = getPendingTermKeys(currentTermKey, BASELINE_TERM_KEY);
  if (candidateTerms.length === 0) {
    if (useCache) verifiedUpToTermKey = currentTermKey;
    return {
      currentTermKey,
      promotedTerms: [],
      yearPromotedTerms: [],
      snapshotsSaved: [],
      skippedTerms: [],
      cached: false,
    };
  }

  const julyCandidateTerms = candidateTerms.filter(t => t.endsWith('-H2'));

  const { data: existingLogs, error: logQueryErr } = await supabase
    .from('audit_logs')
    .select('action, target_reg_no')
    .in('action', [AUDIT_SEMESTER_ACTION, AUDIT_YEAR_ACTION])
    .eq('table_name', 'cadets')
    .in('target_reg_no', candidateTerms);

  if (logQueryErr) {
    logger.error('[Auto-Promotion] Could not verify audit_logs; aborting safely:', logQueryErr.message);
    return {
      currentTermKey,
      promotedTerms: [],
      yearPromotedTerms: [],
      snapshotsSaved: [],
      skippedTerms: [],
      error: logQueryErr.message,
    };
  }

  const completedSemesterTerms = new Set();
  const completedYearTerms = new Set();
  (existingLogs || []).forEach(row => {
    const term = String(row.target_reg_no || '').trim();
    if (row.action === AUDIT_SEMESTER_ACTION) completedSemesterTerms.add(term);
    if (row.action === AUDIT_YEAR_ACTION) completedYearTerms.add(term);
  });

  const missingSemesterTerms = candidateTerms.filter(term => !completedSemesterTerms.has(term));
  const missingYearTerms = julyCandidateTerms.filter(term => !completedYearTerms.has(term));

  if (missingSemesterTerms.length === 0 && missingYearTerms.length === 0) {
    if (useCache) verifiedUpToTermKey = currentTermKey;
    return {
      currentTermKey,
      promotedTerms: [],
      yearPromotedTerms: [],
      snapshotsSaved: [],
      skippedTerms: candidateTerms,
      cached: false,
    };
  }

  const { data: cadets, error: cadetsErr } = await supabase
    .from('cadets')
    .select('reg_no, sem, year_in_ncc');

  if (cadetsErr) {
    logger.error('[Auto-Promotion] Failed to fetch cadets:', cadetsErr.message);
    return {
      currentTermKey,
      promotedTerms: [],
      yearPromotedTerms: [],
      snapshotsSaved: [],
      skippedTerms: [...completedSemesterTerms],
      error: cadetsErr.message,
    };
  }

  const workingCadets = (cadets || []).map(c => ({
    reg_no: c.reg_no,
    sem: c.sem,
    year_in_ncc: c.year_in_ncc,
  }));

  const promotedTerms = [];
  const yearPromotedTerms = [];
  const snapshotsSaved = [];

  for (const termKey of missingSemesterTerms) {
    const updates = [];
    let skippedCount = 0;

    for (const cadet of workingCadets) {
      const nextSem = getNextSemesterValue(cadet.sem);
      if (nextSem && nextSem !== cadet.sem) {
        updates.push({
          reg_no: cadet.reg_no,
          previousValue: cadet.sem,
          nextValue: nextSem,
        });
        cadet.sem = nextSem;
      } else {
        skippedCount++;
      }
    }

    const failedUpdates = await applyCadetFieldUpdates(
      supabase,
      updates,
      'sem',
      logger,
      'Semester Auto-Promotion'
    );
    const promotedCount = updates.length - failedUpdates;
    const summaryDetails = `Auto-promoted ${promotedCount} cadet semesters for term ${termKey} (IST ${istInfo.dateStr}); skipped ${skippedCount} non-numeric/max-sem records`;

    const { error: insertLogErr } = await supabase.from('audit_logs').insert({
      actor_role: 'system',
      actor_id: 'auto_scheduler',
      action: AUDIT_SEMESTER_ACTION,
      table_name: 'cadets',
      target_reg_no: termKey,
      details: summaryDetails,
      metadata: {
        termKey,
        istDate: istInfo.dateStr,
        promotedCount,
        skippedCount,
        failedUpdates,
      },
    });

    if (insertLogErr) {
      logger.error(`[Semester Auto-Promotion] Failed recording audit log for ${termKey}:`, insertLogErr.message);
    } else {
      logger.log(`[Semester Auto-Promotion] ${summaryDetails}`);
    }

    promotedTerms.push({
      termKey,
      promotedCount,
      skippedCount,
      failedUpdates,
    });
  }

  for (const termKey of missingYearTerms) {
    const endingSession = getEndingSessionForJulyTerm(termKey);
    const snapResult = await snapshotContinuingAttendanceForSession({
      supabase,
      endingSession,
      termKey,
      workingCadets,
      istDateStr: istInfo.dateStr,
      logger,
    });
    if (snapResult && !snapResult.skipped) {
      snapshotsSaved.push(snapResult);
    }

    const updates = [];
    let skippedCount = 0;
    const breakdown = { '1st_to_2nd': 0, '2nd_to_3rd': 0, '3rd_to_passed_out': 0 };

    for (const cadet of workingCadets) {
      const nextYear = getNextNccYearValue(cadet.year_in_ncc);
      if (nextYear && nextYear !== cadet.year_in_ncc) {
        updates.push({
          reg_no: cadet.reg_no,
          previousValue: cadet.year_in_ncc,
          nextValue: nextYear,
        });
        if (nextYear === '2nd') breakdown['1st_to_2nd']++;
        else if (nextYear === '3rd') breakdown['2nd_to_3rd']++;
        else if (nextYear === 'Passed Out') breakdown['3rd_to_passed_out']++;
        cadet.year_in_ncc = nextYear;
      } else {
        skippedCount++;
      }
    }

    const failedUpdates = await applyCadetFieldUpdates(
      supabase,
      updates,
      'year_in_ncc',
      logger,
      'NCC Year Auto-Promotion'
    );
    const promotedCount = updates.length - failedUpdates;
    const summaryDetails = `Auto-promoted year_in_ncc for ${promotedCount} cadets on July cycle ${termKey} (1st→2nd: ${breakdown['1st_to_2nd']}, 2nd→3rd: ${breakdown['2nd_to_3rd']}, 3rd→Passed Out: ${breakdown['3rd_to_passed_out']}; IST ${istInfo.dateStr})`;

    const { error: insertLogErr } = await supabase.from('audit_logs').insert({
      actor_role: 'system',
      actor_id: 'auto_scheduler',
      action: AUDIT_YEAR_ACTION,
      table_name: 'cadets',
      target_reg_no: termKey,
      details: summaryDetails,
      metadata: {
        termKey,
        istDate: istInfo.dateStr,
        promotedCount,
        skippedCount,
        failedUpdates,
        breakdown,
      },
    });

    if (insertLogErr) {
      logger.error(`[NCC Year Auto-Promotion] Failed recording audit log for ${termKey}:`, insertLogErr.message);
    } else {
      logger.log(`[NCC Year Auto-Promotion] ${summaryDetails}`);
    }

    yearPromotedTerms.push({
      termKey,
      promotedCount,
      skippedCount,
      failedUpdates,
      breakdown,
    });
  }

  if (useCache) verifiedUpToTermKey = currentTermKey;
  return {
    currentTermKey,
    promotedTerms,
    yearPromotedTerms,
    snapshotsSaved,
    skippedTerms: [...completedSemesterTerms],
    cached: false,
  };
}

async function ensureSemesterAutoPromotions({ supabase, now, logger = console } = {}) {
  const isDefaultClock = !now;
  const effectiveNow = now || new Date();

  if (isDefaultClock && verifiedUpToTermKey === getTermKey(getIstDateInfo(effectiveNow))) {
    return {
      currentTermKey: verifiedUpToTermKey,
      promotedTerms: [],
      yearPromotedTerms: [],
      snapshotsSaved: [],
      skippedTerms: [],
      cached: true,
    };
  }

  if (isDefaultClock && inFlightPromise) {
    return inFlightPromise;
  }

  const runPromise = runPendingPromotions({
    supabase,
    now: effectiveNow,
    logger,
    useCache: isDefaultClock,
  });

  if (!isDefaultClock) {
    return runPromise;
  }

  inFlightPromise = runPromise;
  try {
    return await inFlightPromise;
  } finally {
    inFlightPromise = null;
  }
}

async function getSemesterPromotionStatus(supabase, now = new Date()) {
  const istInfo = getIstDateInfo(now);
  const currentTermKey = getTermKey(istInfo);
  const nextPromotionDate = getNextScheduledPromotionDate(istInfo);
  const nextYearPromotionDate = getNextScheduledYearPromotionDate(istInfo);
  const baseline = loadBaselineContinuingSnapshot();

  const { data: history, error } = await supabase
    .from('audit_logs')
    .select('id, created_at, action, target_reg_no, details, metadata')
    .in('action', [AUDIT_SEMESTER_ACTION, AUDIT_YEAR_ACTION, ARCHIVE_SNAPSHOT_ACTION])
    .eq('table_name', 'cadets')
    .order('created_at', { ascending: false })
    .limit(20);

  return {
    istDate: istInfo.dateStr,
    currentTermKey,
    baselineTermKey: BASELINE_TERM_KEY,
    nextPromotionDate,
    nextYearPromotionDate,
    baselineArchiveCounts: baseline?.counts || null,
    history: error ? [] : (history || []),
  };
}

module.exports = {
  BASELINE_TERM_KEY,
  MAX_SEMESTER,
  AUDIT_ACTION: AUDIT_SEMESTER_ACTION,
  AUDIT_SEMESTER_ACTION,
  AUDIT_YEAR_ACTION,
  ARCHIVE_SNAPSHOT_ACTION,
  getIstDateInfo,
  getTermKey,
  getNextTermKey,
  compareTermKeys,
  getPendingTermKeys,
  getEndingSessionForJulyTerm,
  getSessionDateBounds,
  getCurrentAcademicSession,
  getAvailableSessions,
  getNextScheduledPromotionDate,
  getNextScheduledYearPromotionDate,
  parseSemesterNumber,
  formatOrdinalSemester,
  getNextSemesterValue,
  normalizeNccYearBucket,
  getNextNccYearValue,
  getContinuingAttendanceMap,
  attachContinuingAttendance,
  ensureSemesterAutoPromotions,
  getSemesterPromotionStatus,
};
