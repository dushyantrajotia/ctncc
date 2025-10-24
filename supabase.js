// supabase.js
require("dotenv").config();
const { createClient } = require("@supabase/supabase-js");

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

// Get credentials for login (password hash)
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

// Get cadet profile details (attendance, personal info)
async function getCadetProfile(regNo) {
  console.log('[Supabase] getCadetProfile called with regNo:', regNo, typeof regNo);
  const response = await supabase
    .from("attendance")
    .select("reg_no, name, course, sem, year_in_ncc, school, attendance")
    .eq("reg_no", String(regNo))
    .maybeSingle();
  console.log('[Supabase] getCadetProfile response:', response);
  return response;
}

// Fetch all attendance records for admin dashboard/export
async function getAllAttendance() {
  console.log('[Supabase] getAllAttendance called');
  const response = await supabase.from("attendance").select();
  console.log('[Supabase] getAllAttendance response:', response);
  return response;
}

// Mark attendance for a cadet on given date with given symbol (e.g. "P")
async function markAttendance(regNo, date, symbol = "P") {
  console.log('[Supabase] markAttendance called:', regNo, date, symbol);
  const { data: attendanceRow, error } = await supabase
    .from("attendance")
    .select()
    .eq("reg_no", String(regNo))
    .maybeSingle();

  if (attendanceRow) {
    const updateData = {};
    updateData[date] = symbol;
    const { error: updateError } = await supabase
      .from("attendance")
      .update(updateData)
      .eq("reg_no", String(regNo));
    if (updateError) {
      console.error('[Supabase] markAttendance update error:', updateError);
      throw new Error(updateError.message);
    }
    console.log(`[Supabase] markAttendance: Updated row for reg_no ${regNo}`);
    return `Marked ${regNo} present for ${date}`;
  } else {
    const newRow = { reg_no: String(regNo), [date]: symbol };
    const { error: insertError } = await supabase
      .from("attendance")
      .insert([newRow]);
    if (insertError) {
      console.error('[Supabase] markAttendance insert error:', insertError);
      throw new Error(insertError.message);
    }
    console.log(`[Supabase] markAttendance: Inserted new row for reg_no ${regNo}`);
    return `Marked ${regNo} present for ${date}`;
  }
}

module.exports = {
  getCadetCredentials,
  getCadetProfile,
  getAllAttendance,
  markAttendance,
  supabase,
};
