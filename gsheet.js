// gsheet.js - Google Sheets helper
const { google } = require("googleapis");

// Load credentials
const credentials = process.env.GSHEET_CREDENTIALS
  ? JSON.parse(process.env.GSHEET_CREDENTIALS)
  : require("./credentials.json");

// Authenticate
const auth = new google.auth.GoogleAuth({
  credentials,
  scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});

const sheets = google.sheets({ version: "v4", auth });

// Spreadsheet ID
const SHEET_ID = process.env.SHEET_ID || "PUT_YOUR_SHEET_ID_HERE";

// ---- Cadets Sheet ----
async function readCadets(range = "Cadets!A:G") {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: process.env.SHEET_ID,
    range,
  });
  const rows = res.data.values || [];
  if (rows.length < 2) return {};

  const headers = rows[0];
  const cadets = {};
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const regNo = row[0];
    if (!regNo) continue;
    cadets[regNo] = {
      regNo,
      name: row[1] || "",
      course: row[2] || "",
      semester: row[3] || "",
      yearInNcc: row[4] || "",
      school: row[5] || "",
      passwordHash: row[6] || "",
    };
  }
  return cadets;
}

// ---- Attendance Sheet ----
async function readAttendance(range = "Attendance!A:Z") {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: process.env.SHEET_ID,
    range,
  });
  return res.data.values || [];
}

async function writeAttendance(range, values) {
  await sheets.spreadsheets.values.update({
    spreadsheetId: process.env.SHEET_ID,
    range,
    valueInputOption: "RAW",
    requestBody: { values },
  });
}

module.exports = { readCadets, readAttendance, writeAttendance };
