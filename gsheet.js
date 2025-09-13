// gsheet.js - Google Sheets helper
const { google } = require("googleapis");
const fs = require("fs");
const path = require("path");

// Load credentials from env or file
const credentials = process.env.GSHEET_CREDENTIALS
  ? JSON.parse(process.env.GSHEET_CREDENTIALS)
  : require("./credentials.json");

// Authenticate
const auth = new google.auth.GoogleAuth({
  credentials,
  scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});

const sheets = google.sheets({ version: "v4", auth });

// Your sheet ID (from Google Sheets URL)
const SHEET_ID = process.env.SHEET_ID || "PUT_YOUR_SHEET_ID_HERE";

// Read entire sheet
async function readSheet(range = "Attendance!A:Z") {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range,
  });
  return res.data.values || [];
}

// Write to sheet (overwrite)
async function writeSheet(range, values) {
  await sheets.spreadsheets.values.update({
    spreadsheetId: SHEET_ID,
    range,
    valueInputOption: "RAW",
    requestBody: { values },
  });
}

// Append row
async function appendRow(values) {
  await sheets.spreadsheets.values.append({
    spreadsheetId: SHEET_ID,
    range: "Attendance!A:Z",
    valueInputOption: "RAW",
    requestBody: { values: [values] },
  });
}

module.exports = { readSheet, writeSheet, appendRow };
