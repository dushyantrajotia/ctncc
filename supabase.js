require("dotenv").config({ quiet: true });
const { createClient } = require("@supabase/supabase-js");
const bcrypt = require("bcryptjs");
const {
  getContinuingAttendanceMap,
  attachContinuingAttendance,
  getCurrentAcademicSession,
} = require("./semesterPromotion");
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

function getYearFolder(yearInNcc) {
  const str = String(yearInNcc || '').toLowerCase().trim();
  if (str.startsWith('1')) return '1st';
  if (str.startsWith('2')) return '2nd';
  if (str.startsWith('3')) return '3rd';
  return '';
}

function normalizePhotoUrl(photoUrl, regNo, yearInNcc) {
  const raw = String(photoUrl || '').trim();
  const base = String(supabaseUrl || '').replace(/\/$/, '');
  const yearFolder = getYearFolder(yearInNcc);
  // Default extension: 2nd year is .png, 1st & 3rd year are .jpeg
  const defaultExt = yearFolder === '2nd' ? 'png' : 'jpeg';

  if (!base) return raw;

  const publicPhotosPrefix = `${base}/storage/v1/object/public/photos/`;

  // 1. Full URLs
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    if (raw.startsWith(publicPhotosPrefix)) {
      const rest = raw.slice(publicPhotosPrefix.length);
      // If it doesn't already have a year subfolder (1st/, 2nd/, 3rd/), route into the correct folder
      if (!rest.startsWith('1st/') && !rest.startsWith('2nd/') && !rest.startsWith('3rd/')) {
        if (yearFolder) {
          let targetFile = rest;
          if ((yearFolder === '1st' || yearFolder === '3rd') && targetFile.toLowerCase().endsWith('.png')) {
            targetFile = targetFile.replace(/\.png$/i, '.jpeg');
          }
          return `${publicPhotosPrefix}${yearFolder}/${targetFile}`;
        }
      }
    }
    return raw;
  }

  // 2. Relative paths
  if (raw) {
    if (raw.startsWith('/storage/')) {
      return `${base}${raw}`;
    }
    if (raw.startsWith('photos/')) {
      const rest = raw.slice('photos/'.length);
      if (yearFolder && !rest.startsWith('1st/') && !rest.startsWith('2nd/') && !rest.startsWith('3rd/')) {
        let targetFile = rest;
        if ((yearFolder === '1st' || yearFolder === '3rd') && targetFile.toLowerCase().endsWith('.png')) {
          targetFile = targetFile.replace(/\.png$/i, '.jpeg');
        }
        return `${publicPhotosPrefix}${yearFolder}/${targetFile}`;
      }
      return `${base}/storage/v1/object/public/${raw}`;
    }
    if (!raw.includes('/')) {
      let targetFile = raw;
      if (yearFolder) {
        if ((yearFolder === '1st' || yearFolder === '3rd') && targetFile.toLowerCase().endsWith('.png')) {
          targetFile = targetFile.replace(/\.png$/i, '.jpeg');
        }
        return `${publicPhotosPrefix}${yearFolder}/${encodeURIComponent(targetFile)}`;
      }
      return `${publicPhotosPrefix}${encodeURIComponent(raw)}`;
    }
  }

  // 3. Fallback when photo_url is empty
  if (regNo) {
    const safeReg = encodeURIComponent(String(regNo).trim());
    if (yearFolder) {
      return `${publicPhotosPrefix}${yearFolder}/${safeReg}.${defaultExt}`;
    }
    return `${publicPhotosPrefix}${safeReg}.png`;
  }

  return raw;
}

// Password hashes for Seniors and ANO are stored in the credentials table in Supabase.

async function getCadetCredentials(regNo) {
  const response = await supabase
    .from("credentials")
    .select("reg_no, passwordhash")
    .eq("reg_no", String(regNo))
    .maybeSingle();
  return response;
}

async function getCadetProfile(regNo) {
  const response = await supabase
    .from("cadets")
    .select("*")
    .eq("reg_no", String(regNo))
    .maybeSingle();

  if (response.data) {
    response.data.photo_url = normalizePhotoUrl(response.data.photo_url, response.data.reg_no, response.data.year_in_ncc);
    response.data.rank = response.data.rank || 'CDT';
    response.data.is_2ic = Boolean(response.data.is_2ic);
  }

  return response;
}

function getSessionDateRange(session = getCurrentAcademicSession()) {
  if (!session || session === 'all') return null;
  if (session === '2025-26') {
    return { start: '2025-07-01', end: '2026-06-30' };
  }
  if (session === '2026-27') {
    return { start: '2026-07-01', end: '2027-06-30' };
  }
  const parts = String(session).split('-');
  if (parts.length === 2) {
    const startYear = parseInt(parts[0], 10);
    if (!isNaN(startYear)) {
      return { start: `${startYear}-07-01`, end: `${startYear + 1}-06-30` };
    }
  }
  return null;
}

async function buildCadetYearDatesMap(records, sessionCadets = null) {
  const cadetYearMap = new Map();
  if (sessionCadets && sessionCadets.length > 0) {
    sessionCadets.forEach(c => {
      if (c.reg_no) cadetYearMap.set(String(c.reg_no), String(c.year_in_ncc || '').trim());
    });
  } else {
    const { data: allCadetYears } = await supabase.from("cadets").select("reg_no, year_in_ncc");
    (allCadetYears || []).forEach(c => {
      if (c.reg_no) cadetYearMap.set(String(c.reg_no), String(c.year_in_ncc || '').trim());
    });
  }

  const allUniqueDates = new Set();
  const yearDatesMap = new Map();

  (records || []).forEach(record => {
    allUniqueDates.add(record.date);
    const cadetYear = cadetYearMap.get(String(record.reg_no));
    if (cadetYear) {
      if (!yearDatesMap.has(cadetYear)) {
        yearDatesMap.set(cadetYear, new Set());
      }
      yearDatesMap.get(cadetYear).add(record.date);
    }
  });

  return { cadetYearMap, yearDatesMap, allUniqueDates };
}

async function fetchAttendanceNamesByRegNo(tableName, columnName) {
  const map = new Map();
  const { data: rows, error } = await supabase
    .from(tableName)
    .select(`reg_no, ${columnName}`)
    .order(columnName, { ascending: true });
  if (error) {
    console.error(`[Supabase] Error fetching ${tableName}:`, error);
    return map;
  }
  (rows || []).forEach(row => {
    const key = String(row.reg_no || '').trim();
    const val = String(row[columnName] || '').trim();
    if (!key || !val) return;
    if (!map.has(key)) map.set(key, new Set());
    map.get(key).add(val);
  });
  return map;
}

async function getAllAttendance(yearFilter = "", schoolFilter = "", teamFilter = "", session = getCurrentAcademicSession()) {
  let cadetQuery = supabase.from("cadets").select("*");
  if (yearFilter) cadetQuery = cadetQuery.eq("year_in_ncc", yearFilter);
  if (schoolFilter) cadetQuery = cadetQuery.eq("school", schoolFilter);
  if (teamFilter) cadetQuery = cadetQuery.eq("team", teamFilter);
  const { data: cadets, error: cadetsError } = await cadetQuery;

  if (cadetsError) {
    console.error('[Supabase] Error fetching cadets:', cadetsError);
    return { data: null, error: cadetsError };
  }

  let recordsQuery = supabase
    .from("attendance_records")
    .select("*")
    .order("date", { ascending: true });

  const dateRange = getSessionDateRange(session);
  if (dateRange) {
    recordsQuery = recordsQuery.gte("date", dateRange.start).lte("date", dateRange.end);
  }

  const { data: records, error: recordsError } = await recordsQuery;

  if (recordsError) {
    console.error('[Supabase] Error fetching attendance records:', recordsError);
    return { data: null, error: recordsError };
  }

  cadets.sort((a, b) => {
    if (a.school < b.school) return -1;
    if (a.school > b.school) return 1;
    return String(a.reg_no).localeCompare(String(b.reg_no));
  });

  // Calculate unique class dates per year rather than aggregating all years together
  const { yearDatesMap, allUniqueDates } = await buildCadetYearDatesMap(
    records,
    (!yearFilter && !schoolFilter && !teamFilter) ? cadets : null
  );


  const attendanceMap = {};
  (records || []).forEach(record => {
    if (!attendanceMap[record.reg_no]) {
      attendanceMap[record.reg_no] = { present: 0 };
    }
    if (record.status === 'P') {
      attendanceMap[record.reg_no].present++;
    }
  });

  const continuingMap = await getContinuingAttendanceMap(supabase);

  const [eventsByRegNo, campsByRegNo] = await Promise.all([
    fetchAttendanceNamesByRegNo("event_attendance", "event_name"),
    fetchAttendanceNamesByRegNo("camp_attendance", "camp_name"),
  ]);

  const result = cadets.map(cadet => {
    const att = attendanceMap[cadet.reg_no] || { present: 0 };
    const cadetYear = String(cadet.year_in_ncc || '').trim();
    const yearDates = cadetYear && yearDatesMap.has(cadetYear) ? yearDatesMap.get(cadetYear) : allUniqueDates;
    const totalClassDays = Math.max(yearDates ? yearDates.size : 0, att.present);

    const percentage = totalClassDays > 0
      ? ((att.present / totalClassDays) * 100).toFixed(2)
      : '0.00';

    return {
      ...cadet,
      ...attachContinuingAttendance(cadet, continuingMap),
      photo_url: normalizePhotoUrl(cadet.photo_url, cadet.reg_no, cadet.year_in_ncc),
      events: [...(eventsByRegNo.get(String(cadet.reg_no)) || [])],
      camps: [...(campsByRegNo.get(String(cadet.reg_no)) || [])],
      attendance: `${percentage}%`,
      total_days: totalClassDays,
      present_days: att.present,
      absent_days: Math.max(0, totalClassDays - att.present),
      session: session
    };
  });

  return { data: result, error: null };
}

async function markAttendance(regNo, date, symbol = "P", method = "qr", markedBy = null) {
  
  const payload = {
    reg_no: String(regNo),
    date,
    status: symbol,
    method: method || 'qr',
    session: date
  };
  if (markedBy) payload.marked_by = String(markedBy);

  const { data, error } = await supabase
    .from("attendance_records")
    .upsert(
      payload,
      { onConflict: "reg_no,date" }
    );

  if (error) {
    if (error.message && (error.message.includes('method') || error.message.includes('session') || error.message.includes('marked_by'))) {
      const fallback = await supabase
        .from("attendance_records")
        .upsert(
          { reg_no: String(regNo), date, status: symbol },
          { onConflict: "reg_no,date" }
        );
      if (fallback.error) throw new Error(fallback.error.message);
    } else {
      console.error('[Supabase] markAttendance error:', error);
      throw new Error(error.message);
    }
  }

  return `Marked ${regNo} ${symbol === 'P' ? 'present' : 'absent'} for ${date}`;
}

async function getAbsentCadetsByDate(year, date, school = "") {
  let cadetQuery = supabase
    .from("cadets")
    .select("reg_no, name, course, sem, school, year_in_ncc");

  if (year) cadetQuery = cadetQuery.eq("year_in_ncc", year);
  if (school) cadetQuery = cadetQuery.eq("school", school);

  const { data: allCadets, error: cadetsError } = await cadetQuery;

  if (cadetsError) {
    console.error('Error fetching cadets:', cadetsError);
    return { data: null, error: cadetsError };
  }

  const { data: presentRecords, error: presentError } = await supabase
    .from("attendance_records")
    .select("reg_no")
    .eq("date", date)
    .eq("status", "P");

  if (presentError) {
    console.error('Error fetching present attendance:', presentError);
    return { data: null, error: presentError };
  }

  const presentRegNos = new Set(presentRecords.map(r => r.reg_no));
  const absentCadets = allCadets.filter(cadet => !presentRegNos.has(cadet.reg_no));

  return { data: absentCadets, error: null };
}

async function getCadetProfileWithAttendance(regNo, session = getCurrentAcademicSession()) {

  const { data: cadet, error: cadetError } = await supabase
    .from("cadets")
    .select("*")
    .eq("reg_no", String(regNo))
    .maybeSingle();

  if (cadetError || !cadet) {
    return { data: null, error: cadetError };
  }

  const dateRange = getSessionDateRange(session);

  let allRecordsQuery = supabase
    .from("attendance_records")
    .select("date, reg_no");

  if (dateRange) {
    allRecordsQuery = allRecordsQuery.gte("date", dateRange.start).lte("date", dateRange.end);
  }

  const { data: allRecords, error: allRecordsError } = await allRecordsQuery;

  if (allRecordsError) {
    console.error('[Supabase] Error fetching all records:', allRecordsError);
    return { data: null, error: allRecordsError };
  }

  const { yearDatesMap, allUniqueDates } = await buildCadetYearDatesMap(allRecords);

  const cadetYear = String(cadet.year_in_ncc || '').trim();
  const yearDates = cadetYear && yearDatesMap.has(cadetYear) ? yearDatesMap.get(cadetYear) : allUniqueDates;

  let cadetRecordsQuery = supabase
    .from("attendance_records")
    .select("*")
    .eq("reg_no", String(regNo));

  if (dateRange) {
    cadetRecordsQuery = cadetRecordsQuery.gte("date", dateRange.start).lte("date", dateRange.end);
  }

  const { data: cadetRecords, error: cadetRecordsError } = await cadetRecordsQuery;

  if (cadetRecordsError) {
    console.error('[Supabase] Error fetching cadet records:', cadetRecordsError);
    return { data: null, error: cadetRecordsError };
  }

  const presentDays = (cadetRecords || []).filter(r => r.status === 'P').length;
  const totalClassDays = Math.max(yearDates ? yearDates.size : 0, presentDays);

  const percentage = totalClassDays > 0 
    ? ((presentDays / totalClassDays) * 100).toFixed(2) 
    : '0.00';

  const presentDatesSet = new Set(
    (cadetRecords || [])
      .filter(r => r.status === 'P' && r.date)
      .map(r => r.date)
  );

  const allCadetDatesSet = new Set(yearDates || []);
  (cadetRecords || []).forEach(r => {
    if (r.date) allCadetDatesSet.add(r.date);
  });

  const sortedDates = Array.from(allCadetDatesSet).sort().reverse();

  const classHistory = sortedDates.map(dateStr => {
    const isPresent = presentDatesSet.has(dateStr);
    return {
      date: dateStr,
      status: isPresent ? 'P' : 'A'
    };
  });

  const continuingMap = await getContinuingAttendanceMap(supabase);

  const result = {
    ...cadet,
    ...attachContinuingAttendance(cadet, continuingMap),
    photo_url: normalizePhotoUrl(cadet.photo_url, cadet.reg_no, cadet.year_in_ncc),
    rank: cadet.rank || 'CDT',
    is_2ic: Boolean(cadet.is_2ic),
    attendance: `${percentage}%`,
    total_days: totalClassDays,
    present_days: presentDays,
    absent_days: Math.max(0, totalClassDays - presentDays),
    class_history: classHistory,
    session: session
  };

  return { data: result, error: null };
}

async function updateCadetRank(regNo, rank, is2ic = false, team = '') {

  const payload = {
    rank: rank || 'CDT',
    is_2ic: Boolean(is2ic),
    team: typeof team === 'string' && team.trim() !== '' ? team.trim() : null,
  };

  const activePayload = { ...payload };
  let data = null;
  let error = null;
  let warning = null;

  while (Object.keys(activePayload).length > 0) {
    ({ data, error } = await supabase
      .from('cadets')
      .update(activePayload)
      .eq('reg_no', String(regNo)));

    if (!error) break;
    if (error.code !== 'PGRST204') break;

    const message = String(error.message || '');
    const missingColumnMatch = message.match(/'([^']+)' column/);
    const missingColumn = missingColumnMatch ? missingColumnMatch[1] : null;

    if (!missingColumn || !Object.prototype.hasOwnProperty.call(activePayload, missingColumn)) {
      break;
    }

    delete activePayload[missingColumn];
    if (missingColumn === 'team') {
      warning = "Column 'team' is missing in cadets table. Add a text column named team in Supabase to save team assignments.";
    } else {
      warning = `Column '${missingColumn}' missing in cadets table. Saved available rank fields only.`;
    }
  }

  if (error) {
    console.error('[Supabase] updateCadetRank error:', error);
    if (error.code === 'PGRST204') {
      throw new Error("Rank columns are missing in cadets table. Please add 'rank' and 'is_2ic' columns in Supabase.");
    }
    throw new Error(error.message);
  }

  if (Object.keys(activePayload).length === 0) {
    warning = "No rank fields could be saved because rank columns are missing in cadets table.";
  }

  return { data, error: null, warning };
}

async function getCadetAttendanceHistory(regNo, session = getCurrentAcademicSession()) {
  let query = supabase
    .from("attendance_records")
    .select("*")
    .eq("reg_no", String(regNo))
    .order("date", { ascending: false });

  const dateRange = getSessionDateRange(session);
  if (dateRange) {
    query = query.gte("date", dateRange.start).lte("date", dateRange.end);
  }
  
  const { data, error } = await query;
  return { data, error };
}

async function recordEventAttendance(regNo, eventName, date) {

  const payload = {
    reg_no: String(regNo),
    event_name: eventName,
  };

  const { data, error } = await supabase
    .from('event_attendance')
    .upsert(payload, { onConflict: 'reg_no,event_name' });

  if (error) {
    console.error('[Supabase] recordEventAttendance error:', error);
    throw new Error(error.message);
  }

  return `Registered ${regNo} for event "${eventName}"`;
}

async function getCadetEvents(regNo) {
  const { data, error } = await supabase
    .from('event_attendance')
    .select('event_name')
    .eq('reg_no', String(regNo))
    .order('event_name', { ascending: true });

  if (error) {
    console.error('[Supabase] getCadetEvents error:', error);
    return { data: [], error };
  }

  return { data, error: null };
}

async function getDetained(yearFilter = "", schoolFilter = "", session = getCurrentAcademicSession()) {
  let cadetQuery = supabase.from("cadets").select("*");
  if (yearFilter) cadetQuery = cadetQuery.eq("year_in_ncc", yearFilter);
  if (schoolFilter) cadetQuery = cadetQuery.eq("school", schoolFilter);

  const { data: cadets, error: cadetsError } = await cadetQuery;
  if (cadetsError) return { data: null, error: cadetsError };

  let recordsQuery = supabase
    .from("attendance_records")
    .select("*");

  const dateRange = getSessionDateRange(session);
  if (dateRange) {
    recordsQuery = recordsQuery.gte("date", dateRange.start).lte("date", dateRange.end);
  }

  const { data: records, error: recordsError } = await recordsQuery;

  if (recordsError) return { data: null, error: recordsError };

  // Calculate unique class dates per year rather than aggregating all years together
  const { yearDatesMap, allUniqueDates } = await buildCadetYearDatesMap(
    records,
    (!yearFilter && !schoolFilter) ? cadets : null
  );

  if (allUniqueDates.size === 0) {
    return { data: [], error: null };
  }

  const attendanceMap = {};
  (records || []).forEach(record => {
    if (!attendanceMap[record.reg_no]) {
      attendanceMap[record.reg_no] = { present: 0 };
    }
    if (record.status === "P") {
      attendanceMap[record.reg_no].present++;
    }
  });

  const detained = cadets.filter(cadet => {
    const att = attendanceMap[cadet.reg_no] || { present: 0 };
    const cadetYear = String(cadet.year_in_ncc || '').trim();
    const yearDates = cadetYear && yearDatesMap.has(cadetYear) ? yearDatesMap.get(cadetYear) : allUniqueDates;
    const totalClassDays = Math.max(yearDates ? yearDates.size : 0, att.present);
    if (totalClassDays === 0) return false;
    const ratio = att.present / totalClassDays;
    return ratio < 0.75;
  }).map(cadet => {
    const att = attendanceMap[cadet.reg_no] || { present: 0 };
    const cadetYear = String(cadet.year_in_ncc || '').trim();
    const yearDates = cadetYear && yearDatesMap.has(cadetYear) ? yearDatesMap.get(cadetYear) : allUniqueDates;
    const totalClassDays = Math.max(yearDates ? yearDates.size : 0, att.present);
    const percentage = totalClassDays > 0 ? ((att.present / totalClassDays) * 100).toFixed(2) : '0.00';
    return {
      ...cadet,
      present_days: att.present,
      total_days: totalClassDays,
      attendance: percentage
    };
  });

  return { data: detained, error: null };
}

async function getAllEventAttendance() {
  const { data: events, error: eventsError } = await supabase
    .from('event_attendance')
    .select('*')
    .order('event_name', { ascending: true });

  if (eventsError) {
    console.error('[Supabase] getAllEventAttendance events error:', eventsError);
    return { data: null, error: eventsError };
  }

  if (!events || events.length === 0) {
    return { data: [], error: null };
  }

  const regNos = [...new Set(events.map(e => e.reg_no))];

  const { data: cadets, error: cadetsError } = await supabase
    .from('cadets')
    .select('reg_no, name, course, sem, year_in_ncc, school, team')
    .in('reg_no', regNos);

  if (cadetsError) {
    console.error('[Supabase] getAllEventAttendance cadets error:', cadetsError);
    return { data: null, error: cadetsError };
  }

  const cadetMap = new Map();
  cadets.forEach(c => cadetMap.set(String(c.reg_no), c));

  const result = events.map(ev => {
    const cadet = cadetMap.get(String(ev.reg_no)) || {};
    return {
      reg_no: ev.reg_no,
      event_name: ev.event_name,
      name: cadet.name || '',
      course: cadet.course || '',
      sem: cadet.sem || '',
      year_in_ncc: cadet.year_in_ncc || '',
      school: cadet.school || '',
      team: cadet.team || '',
      created_at: ev.created_at
    };
  });

  return { data: result, error: null };
}

async function addCadet(cadetData) {
  
  const { data, error } = await supabase
    .from('cadets')
    .insert([{
      reg_no: String(cadetData.reg_no),
      name: cadetData.name,
      course: cadetData.course,
      sem: cadetData.sem,
      year_in_ncc: cadetData.year_in_ncc,
      school: cadetData.school,
      sd_sw: cadetData.sd_sw,
      regimental_number: cadetData.regimental_number,
      father_name: cadetData.father_name,
      mother_name: cadetData.mother_name,
      address: cadetData.address,
      date_of_birth: cadetData.date_of_birth || null,
      bank_account_number: cadetData.bank_account_number,
      ifsc_code: cadetData.ifsc_code,
      blood_group: cadetData.blood_group,
      mobile_number: cadetData.mobile_number,
      email_address: cadetData.email_address,
      parents_mobile: cadetData.parents_mobile,
      aadhar_number: cadetData.aadhar_number,
      photo_url: cadetData.photo_url,
      rank: cadetData.rank || 'CDT',
      team: cadetData.team && String(cadetData.team).trim() ? String(cadetData.team).trim() : null,
      is_2ic: Boolean(cadetData.is_2ic),
    }]);
    
  if (error) {
    console.error('[Supabase] addCadet error:', error);
    throw new Error(error.message);
  }
  
  return { data, error: null };
}

async function updateCadet(regNo, updateData) {
  
  const { data, error } = await supabase
    .from('cadets')
    .update(updateData)
    .eq('reg_no', String(regNo));
    
  if (error) {
    console.error('[Supabase] updateCadet error:', error);
    throw new Error(error.message);
  }
  
  return { data, error: null };
}

async function deleteCadet(regNo) {
  const targetReg = String(regNo).trim();

  const tablesByRegNo = ['attendance_records', 'event_attendance', 'camp_attendance'];
  for (const tbl of tablesByRegNo) {
    const { error: childErr } = await supabase.from(tbl).delete().eq('reg_no', targetReg);
    if (childErr) {
      throw new Error(`Failed deleting from ${tbl}: ${childErr.message}`);
    }
  }

  const { error: credErr } = await supabase.from('credentials').delete().eq('reg_no', targetReg);
  if (credErr) {
    throw new Error(`Failed deleting from credentials: ${credErr.message}`);
  }
  const { data: leftoverCred } = await supabase
    .from('credentials')
    .select('reg_no')
    .eq('reg_no', targetReg)
    .maybeSingle();

  const { error: auditErr } = await supabase.from('audit_logs').delete().eq('target_reg_no', targetReg);
  if (auditErr) {
    console.warn('[Supabase] deleteCadet audit_logs warning:', auditErr.message);
  }

  const { data, error } = await supabase
    .from('cadets')
    .delete()
    .eq('reg_no', targetReg);

  if (error) {
    console.error('[Supabase] deleteCadet error:', error);
    throw new Error(error.message);
  }

  const warning = leftoverCred
    ? 'Cadet removed, but credentials row remained because Supabase RLS blocks DELETE on credentials without SUPABASE_SERVICE_ROLE_KEY or a DELETE policy.'
    : null;
  if (warning) console.warn('[Supabase] deleteCadet:', warning);

  return { data, error: null, warning };
}

async function deleteCadetsBulk(regNos = []) {
  const cleanRegs = [...new Set((regNos || []).map(r => String(r || '').trim()).filter(Boolean))];
  if (cleanRegs.length === 0) return { deletedCount: 0, warnings: [] };

  let credentialsBlocked = false;
  for (let i = 0; i < cleanRegs.length; i += 50) {
    const batch = cleanRegs.slice(i, i + 50);
    for (const tbl of ['attendance_records', 'event_attendance', 'camp_attendance']) {
      const { error } = await supabase.from(tbl).delete().in('reg_no', batch);
      if (error) throw new Error(`Failed bulk deleting from ${tbl}: ${error.message}`);
    }
    await supabase.from('credentials').delete().in('reg_no', batch);
    const { data: leftover } = await supabase.from('credentials').select('reg_no').in('reg_no', batch).limit(1);
    if (leftover && leftover.length > 0) credentialsBlocked = true;

    await supabase.from('audit_logs').delete().in('target_reg_no', batch);
    const { error: cadetsErr } = await supabase.from('cadets').delete().in('reg_no', batch);
    if (cadetsErr) throw new Error(`Failed bulk deleting cadets: ${cadetsErr.message}`);
  }

  return {
    deletedCount: cleanRegs.length,
    warning: credentialsBlocked
      ? 'Cadets deleted, but credentials rows could not be removed due to Supabase RLS DELETE policy.'
      : null,
  };
}

async function bulkUpsertCadetsWithCredentials(rows = []) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { imported: 0, credentialsCreated: 0, skipped: 0, errors: [] };
  }

  let imported = 0;
  let credentialsCreated = 0;
  let skipped = 0;
  const errors = [];

  for (const row of rows) {
    const regNo = String(row.reg_no || '').trim();
    const name = String(row.name || '').trim();
    if (!regNo || !name) {
      skipped++;
      continue;
    }

    const cadetPayload = {
      reg_no: regNo,
      name,
      course: String(row.course || '').trim(),
      sem: String(row.sem || '').trim(),
      year_in_ncc: String(row.year_in_ncc || '1st').trim(),
      school: String(row.school || '').trim(),
      sd_sw: String(row.sd_sw || '').trim(),
      regimental_number: String(row.regimental_number || '').trim(),
      father_name: String(row.father_name || '').trim(),
      mother_name: String(row.mother_name || '').trim(),
      address: String(row.address || '').trim(),
      date_of_birth: row.date_of_birth ? String(row.date_of_birth).trim() : null,
      bank_account_number: String(row.bank_account_number || '').trim(),
      ifsc_code: String(row.ifsc_code || '').trim(),
      blood_group: String(row.blood_group || '').trim(),
      mobile_number: String(row.mobile_number || '').trim(),
      email_address: String(row.email_address || '').trim(),
      parents_mobile: String(row.parents_mobile || '').trim(),
      aadhar_number: String(row.aadhar_number || '').trim(),
      photo_url: row.photo_url ? String(row.photo_url).trim() : null,
    };

    const { error: upsertErr } = await supabase
      .from('cadets')
      .upsert(cadetPayload, { onConflict: 'reg_no' });

    if (upsertErr) {
      errors.push(`${regNo}: ${upsertErr.message}`);
      continue;
    }
    imported++;

    const rawPassword = String(row.password || regNo).trim();
    if (rawPassword) {
      const { data: existingCred } = await supabase
        .from('credentials')
        .select('reg_no')
        .eq('reg_no', regNo)
        .maybeSingle();

      if (!existingCred || row.password) {
        const passwordhash = await bcrypt.hash(rawPassword, 10);
        const { error: credErr } = await supabase
          .from('credentials')
          .upsert({ reg_no: regNo, passwordhash }, { onConflict: 'reg_no' });
        if (!credErr) credentialsCreated++;
      }
    }
  }

  return { imported, credentialsCreated, skipped, errors };
}

async function createCadetCredentials(regNo, password) {
  
  const salt = await bcrypt.genSalt(10);
  const passwordhash = await bcrypt.hash(password, salt);
  
  const { data, error } = await supabase
    .from('credentials')
    .upsert({
      reg_no: String(regNo),
      passwordhash
    }, { onConflict: 'reg_no' });
    
  if (error) {
    console.error('[Supabase] createCadetCredentials error:', error);
    throw new Error(error.message);
  }
  
  return { data, error: null };
}

async function resetCadetPassword(regNo, newPassword) {
  
  const salt = await bcrypt.genSalt(10);
  const passwordhash = await bcrypt.hash(newPassword, salt);
  
  const { data, error } = await supabase
    .from('credentials')
    .upsert({
      reg_no: String(regNo),
      passwordhash
    }, { onConflict: 'reg_no' });
    
  if (error) {
    console.error('[Supabase] resetCadetPassword error:', error);
    throw new Error(error.message);
  }
  
  return { data, error: null };
}

async function deleteAttendanceRecord(regNo, date) {
  
  const { data, error } = await supabase
    .from('attendance_records')
    .delete()
    .eq('reg_no', String(regNo))
    .eq('date', date);
    
  if (error) {
    console.error('[Supabase] deleteAttendanceRecord error:', error);
    throw new Error(error.message);
  }
  
  return { data, error: null };
}

async function bulkMarkAttendance(attendanceData) {
  
  const formattedData = attendanceData.map(record => ({
    reg_no: String(record.regNo),
    date: record.date,
    status: record.status || 'P'
  }));
  
  const { data, error } = await supabase
    .from('attendance_records')
    .upsert(formattedData, { onConflict: 'reg_no,date' });
    
  if (error) {
    console.error('[Supabase] bulkMarkAttendance error:', error);
    throw new Error(error.message);
  }
  
  return { data, error: null };
}

async function bulkRecordEventAttendance(eventAttendanceData) {

  const formattedData = eventAttendanceData.map(record => ({
    reg_no: String(record.regNo),
    event_name: record.eventName.trim(),
  }));

  const { data, error } = await supabase
    .from('event_attendance')
    .upsert(formattedData, { onConflict: 'reg_no,event_name' });

  if (error) {
    console.error('[Supabase] bulkRecordEventAttendance error:', error);
    throw new Error(error.message);
  }

  return { data, error: null };
}

async function createEvent(eventData) {
  
  // this function is just for consistency with the API.
  // Events are created automatically when attendance is recorded.
  
  return { 
    data: { 
      event_name: eventData.name,
      message: "Event will be created when attendance is recorded"
    }, 
    error: null 
  };
}

async function deleteEvent(eventName) {
  
  const { data, error } = await supabase
    .from('event_attendance')
    .delete()
    .eq('event_name', eventName);
    
  if (error) {
    console.error('[Supabase] deleteEvent error:', error);
    throw new Error(error.message);
  }
  
  return { data, error: null };
}

// CAMP HELPER FUNCTIONS
async function recordCampAttendance(regNo, campName) {

  const payload = {
    reg_no: String(regNo),
    camp_name: campName,
  };

  const { data, error } = await supabase
    .from('camp_attendance')
    .upsert(payload, { onConflict: 'reg_no,camp_name' });

  if (error) {
    console.error('[Supabase] recordCampAttendance error:', error);
    throw new Error(error.message);
  }

  return `Registered ${regNo} for camp "${campName}"`;
}

async function getCadetCamps(regNo) {
  const { data, error } = await supabase
    .from('camp_attendance')
    .select('camp_name')
    .eq('reg_no', String(regNo))
    .order('camp_name', { ascending: true });

  if (error) {
    console.error('[Supabase] getCadetCamps error:', error);
    return { data: [], error };
  }

  return { data, error: null };
}

async function getAllCampAttendance() {
  const { data: camps, error: campsError } = await supabase
    .from('camp_attendance')
    .select('*')
    .order('camp_name', { ascending: true });

  if (campsError) {
    console.error('[Supabase] getAllCampAttendance camps error:', campsError);
    return { data: null, error: campsError };
  }

  if (!camps || camps.length === 0) {
    return { data: [], error: null };
  }

  const regNos = [...new Set(camps.map(c => c.reg_no))];

  const { data: cadets, error: cadetsError } = await supabase
    .from('cadets')
    .select('reg_no, name, course, sem, year_in_ncc, school, team')
    .in('reg_no', regNos);

  if (cadetsError) {
    console.error('[Supabase] getAllCampAttendance cadets error:', cadetsError);
    return { data: null, error: cadetsError };
  }

  const cadetMap = new Map();
  cadets.forEach(c => cadetMap.set(String(c.reg_no), c));

  const result = camps.map(c => {
    const cadet = cadetMap.get(String(c.reg_no)) || {};
    return {
      reg_no: c.reg_no,
      camp_name: c.camp_name,
      name: cadet.name || '',
      course: cadet.course || '',
      sem: cadet.sem || '',
      year_in_ncc: cadet.year_in_ncc || '',
      school: cadet.school || '',
      team: cadet.team || '',
      created_at: c.created_at
    };
  });

  return { data: result, error: null };
}

async function createCamp(campData) {
  return { 
    data: { 
      camp_name: campData.name,
      message: "Camp will be created when attendance is recorded"
    }, 
    error: null 
  };
}

async function deleteCamp(campName) {
  
  const { data, error } = await supabase
    .from('camp_attendance')
    .delete()
    .eq('camp_name', campName);
    
  if (error) {
    console.error('[Supabase] deleteCamp error:', error);
    throw new Error(error.message);
  }
  
  return { data, error: null };
}

async function bulkRecordCampAttendance(campAttendanceData) {

  const formattedData = campAttendanceData.map(record => ({
    reg_no: String(record.regNo),
    camp_name: record.campName.trim(),
  }));

  const { data, error } = await supabase
    .from('camp_attendance')
    .upsert(formattedData, { onConflict: 'reg_no,camp_name' });

  if (error) {
    console.error('[Supabase] bulkRecordCampAttendance error:', error);
    throw new Error(error.message);
  }

  return { data, error: null };
}

async function getAllTables() {
  
  const { count: cadetsCount, error: cadetsError } = await supabase
    .from('cadets')
    .select('*', { count: 'exact', head: true });
    
  const { count: attendanceCount, error: attendanceError } = await supabase
    .from('attendance_records')
    .select('*', { count: 'exact', head: true });
    
  const { count: eventsCount, error: eventsError } = await supabase
    .from('event_attendance')
    .select('*', { count: 'exact', head: true });
    
  const { count: campsCount, error: campsError } = await supabase
    .from('camp_attendance')
    .select('*', { count: 'exact', head: true });
    
  return {
    cadets: cadetsError ? 0 : cadetsCount,
    attendance_records: attendanceError ? 0 : attendanceCount,
    event_attendance: eventsError ? 0 : eventsCount,
    camp_attendance: campsError ? 0 : campsCount
  };
}


module.exports = {
  getCadetCredentials,
  getCadetProfile,
  getCadetProfileWithAttendance,
  getAllAttendance,
  markAttendance,
  getCadetAttendanceHistory,
  getAbsentCadetsByDate,
  supabase,
  recordEventAttendance,
  getCadetEvents,
  getAllEventAttendance,
  getDetained,
  addCadet,
  updateCadet,
  deleteCadet,
  deleteCadetsBulk,
  bulkUpsertCadetsWithCredentials,
  createCadetCredentials,
  resetCadetPassword,
  deleteAttendanceRecord,
  bulkMarkAttendance,
  bulkRecordEventAttendance,
  updateCadetRank,
  createEvent,
  deleteEvent,
  recordCampAttendance,
  getCadetCamps,
  getAllCampAttendance,
  createCamp,
  deleteCamp,
  bulkRecordCampAttendance,
  getAllTables,
  getSessionDateRange
};
