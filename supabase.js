require("dotenv").config();
const { createClient } = require("@supabase/supabase-js");

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

async function getCadetCredentials(regNo) {
  console.log('[Supabase] getCadetCredentials called with regNo:', regNo, typeof regNo);
  const response = await supabase
    .from("credentials")
    .select("reg_no, passwordhash")
    .eq("reg_no", String(regNo))
    .maybeSingle();
  console.log('[Supabase] getCadetCredentials response:', response);
  return response;
}

async function getCadetProfile(regNo) {
  console.log('[Supabase] getCadetProfile called with regNo:', regNo, typeof regNo);
  const response = await supabase
    .from("cadets")
    .select("reg_no, name, course, sem, year_in_ncc, school")
    .eq("reg_no", String(regNo))
    .maybeSingle();
  console.log('[Supabase] getCadetProfile response:', response);
  return response;
}

async function getAllAttendance(yearFilter = "", schoolFilter = "") {

  let cadetQuery = supabase.from("cadets").select("*");
  if (yearFilter) cadetQuery = cadetQuery.eq("year_in_ncc", yearFilter);
  if (schoolFilter) cadetQuery = cadetQuery.eq("school", schoolFilter);
  const { data: cadets, error: cadetsError } = await cadetQuery;

  if (cadetsError) {
    console.error('[Supabase] Error fetching cadets:', cadetsError);
    return { data: null, error: cadetsError };
  }

  const { data: records, error: recordsError } = await supabase
    .from("attendance_records")
    .select("*")
    .order("date", { ascending: true });

  if (recordsError) {
    console.error('[Supabase] Error fetching attendance records:', recordsError);
    return { data: null, error: recordsError };
  }

  cadets.sort((a, b) => {
    if (a.school < b.school) return -1;
    if (a.school > b.school) return 1;
    return String(a.reg_no).localeCompare(String(b.reg_no));
  });

  const uniqueDates = [...new Set(records.map(r => r.date))];
  const totalClassDays = uniqueDates.length;
  console.log(`[Supabase] Total class days: ${totalClassDays}`);

  const attendanceMap = {};
  records.forEach(record => {
    if (!attendanceMap[record.reg_no]) {
      attendanceMap[record.reg_no] = { present: 0 };
    }
    if (record.status === 'P') {
      attendanceMap[record.reg_no].present++;
    }
  });

  const result = cadets.map(cadet => {
    const att = attendanceMap[cadet.reg_no] || { present: 0 };
    const percentage = totalClassDays > 0
      ? ((att.present / totalClassDays) * 100).toFixed(2)
      : '0.00';

    return {
      ...cadet,
      attendance: `${percentage}%`,
      total_days: totalClassDays,
      present_days: att.present,
      absent_days: totalClassDays - att.present
    };
  });

  console.log('[Supabase] getAllAttendance response:', result);
  return { data: result, error: null };
}

async function getDefaulters(yearFilter = "") {
  let cadetQuery = supabase.from("cadets").select("*");
  if (yearFilter) cadetQuery = cadetQuery.eq("year_in_ncc", yearFilter);
  const { data: cadets, error: cadetsError } = await cadetQuery;
  if (cadetsError) return { data: null, error: cadetsError };

  const { data: records, error: recordsError } = await supabase
    .from("attendance_records")
    .select("*");
  if (recordsError) return { data: null, error: recordsError };

  const uniqueDates = [...new Set(records.map(r => r.date))];
  const totalClassDays = uniqueDates.length;

  const attendanceMap = {};
  records.forEach(record => {
    if (!attendanceMap[record.reg_no]) {
      attendanceMap[record.reg_no] = { present: 0 };
    }
    if (record.status === 'P') {
      attendanceMap[record.reg_no].present++;
    }
  });

  const defaulters = cadets.filter(cadet => {
    const att = attendanceMap[cadet.reg_no] || { present: 0 };
    return totalClassDays > 0 && att.present / totalClassDays < 0.8;
  }).map(cadet => {
    const att = attendanceMap[cadet.reg_no] || { present: 0 };
    return {
      ...cadet,
      present_days: att.present,
      total_days: totalClassDays,
      attendance: totalClassDays > 0
        ? ((att.present / totalClassDays) * 100).toFixed(2)
        : '0.00'
    };
  });

  return { data: defaulters, error: null };
}

async function markAttendance(regNo, date, symbol = "P") {
  console.log('[Supabase] markAttendance called:', regNo, date, symbol);
  
  const { data, error } = await supabase
    .from("attendance_records")
    .upsert(
      { reg_no: String(regNo), date, status: symbol },
      { onConflict: "reg_no,date" }
    );

  if (error) {
    console.error('[Supabase] markAttendance error:', error);
    throw new Error(error.message);
  }

  console.log(`[Supabase] markAttendance: Marked ${regNo} as ${symbol} for ${date}`);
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

async function getCadetProfileWithAttendance(regNo) {
  console.log('[Supabase] getCadetProfileWithAttendance called with regNo:', regNo, typeof regNo);
  
  const { data: cadet, error: cadetError } = await supabase
    .from("cadets")
    .select("reg_no, name, course, sem, year_in_ncc, school")
    .eq("reg_no", String(regNo))
    .maybeSingle();

  if (cadetError || !cadet) {
    console.log('[Supabase] Cadet not found:', cadetError);
    return { data: null, error: cadetError };
  }

  const { data: allRecords, error: allRecordsError } = await supabase
    .from("attendance_records")
    .select("date");

  if (allRecordsError) {
    console.error('[Supabase] Error fetching all records:', allRecordsError);
    return { data: null, error: allRecordsError };
  }

  const uniqueDates = [...new Set(allRecords.map(r => r.date))];
  const totalClassDays = uniqueDates.length;

  const { data: cadetRecords, error: cadetRecordsError } = await supabase
    .from("attendance_records")
    .select("*")
    .eq("reg_no", String(regNo));

  if (cadetRecordsError) {
    console.error('[Supabase] Error fetching cadet records:', cadetRecordsError);
    return { data: null, error: cadetRecordsError };
  }

  const presentDays = cadetRecords.filter(r => r.status === 'P').length;
  const percentage = totalClassDays > 0 
    ? ((presentDays / totalClassDays) * 100).toFixed(2) 
    : '0.00';

  const result = {
    ...cadet,
    attendance: `${percentage}%`,
    total_days: totalClassDays,
    present_days: presentDays,
    absent_days: totalClassDays - presentDays
  };

  console.log('[Supabase] getCadetProfileWithAttendance response:', result);
  return { data: result, error: null };
}

async function getCadetAttendanceHistory(regNo) {
  const { data, error } = await supabase
    .from("attendance_records")
    .select("*")
    .eq("reg_no", String(regNo))
    .order("date", { ascending: false });
  
  return { data, error };
}

async function recordEventAttendance(regNo, eventName, date) {
  console.log('[Supabase] recordEventAttendance:', regNo, eventName, date);

  const payload = {
    reg_no: String(regNo),
    event_name: eventName,
    date,
  };

  const { data, error } = await supabase
    .from('event_attendance')
    .upsert(payload, { onConflict: 'reg_no,event_name,date' });

  if (error) {
    console.error('[Supabase] recordEventAttendance error:', error);
    throw new Error(error.message);
  }

  return `Registered ${regNo} for event "${eventName}" on ${date}`;
}

async function getCadetEvents(regNo) {
  const { data, error } = await supabase
    .from('event_attendance')
    .select('event_name, date')
    .eq('reg_no', String(regNo))
    .order('date', { ascending: true });

  if (error) {
    console.error('[Supabase] getCadetEvents error:', error);
    return { data: [], error };
  }

  return { data, error: null };
}

async function getDetained(yearFilter = "", schoolFilter = "") {
  let cadetQuery = supabase.from("cadets").select("*");
  if (yearFilter) cadetQuery = cadetQuery.eq("year_in_ncc", yearFilter);
  if (schoolFilter) cadetQuery = cadetQuery.eq("school", schoolFilter);

  const { data: cadets, error: cadetsError } = await cadetQuery;
  if (cadetsError) return { data: null, error: cadetsError };

  const { data: records, error: recordsError } = await supabase
    .from("attendance_records")
    .select("*");

  if (recordsError) return { data: null, error: recordsError };

  const uniqueDates = [...new Set(records.map(r => r.date))];
  const totalClassDays = uniqueDates.length;

  const attendanceMap = {};
  records.forEach(record => {
    if (!attendanceMap[record.reg_no]) {
      attendanceMap[record.reg_no] = { present: 0 };
    }
    if (record.status === "P") {
      attendanceMap[record.reg_no].present++;
    }
  });

  const detained = cadets.filter(cadet => {
    const att = attendanceMap[cadet.reg_no] || { present: 0 };
    if (totalClassDays === 0) return false;
    const ratio = att.present / totalClassDays;
    return ratio < 0.75; // < 75%
  }).map(cadet => {
    const att = attendanceMap[cadet.reg_no] || { present: 0 };
    return {
      ...cadet,
      present_days: att.present,
      total_days: totalClassDays,
      attendance: totalClassDays > 0
        ? ((att.present / totalClassDays) * 100).toFixed(2)
        : "0.00"
    };
  });

  return { data: detained, error: null };
}

async function getAllEventAttendance() {
  const { data: events, error: eventsError } = await supabase
    .from('event_attendance')
    .select('*')
    .order('date', { ascending: true });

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
    .select('reg_no, name, course, sem, year_in_ncc, school')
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
      date: ev.date,
      name: cadet.name || '',
      course: cadet.course || '',
      sem: cadet.sem || '',
      year_in_ncc: cadet.year_in_ncc || '',
      school: cadet.school || ''
    };
  });

  return { data: result, error: null };
}

module.exports = {
  getCadetCredentials,
  getCadetProfile,
  getCadetProfileWithAttendance,
  getAllAttendance,
  markAttendance,
  getCadetAttendanceHistory,
  getAbsentCadetsByDate,
  getDefaulters,
  supabase,
  recordEventAttendance,
  getCadetEvents,
  getAllEventAttendance,
  getDetained,
};
