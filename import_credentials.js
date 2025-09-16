// import_credentials.js
// Usage: node import_credentials.js cadet_credentials.csv
require("dotenv").config();
const fs = require("fs");
const csv = require("csv-parse/sync");
const bcrypt = require("bcryptjs");
const { google } = require("googleapis");

const SHEET_ID = process.env.SHEET_ID;
const CREDS = JSON.parse(process.env.GSHEET_CREDENTIALS || "{}");

const auth = new google.auth.GoogleAuth({
  credentials: CREDS,
  scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
const sheets = google.sheets({ version: "v4", auth });

async function importCSV(filePath) {
  const csvData = fs.readFileSync(filePath, "utf8");
  const records = csv.parse(csvData, { skip_empty_lines: true, from_line: 2 });

  // Fetch existing sheet
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: "Cadets!A1:Z",
  });
  const rows = res.data.values || [];
  const headers = rows[0];

  const regNoIdx = headers.indexOf("Reg No");
  const nameIdx = headers.indexOf("Name");
  const passIdx = headers.indexOf("PasswordHash");

  if (regNoIdx === -1 || nameIdx === -1 || passIdx === -1) {
    throw new Error("Cadets sheet must have headers: Reg No, Name, PasswordHash");
  }

  // Map RegNo → row index
  const cadetMap = {};
  for (let i = 1; i < rows.length; i++) {
    const regNo = rows[i][regNoIdx];
    if (regNo) cadetMap[regNo] = i;
  }

  for (const [regNo, name, password] of records) {
    const rowIndex = cadetMap[regNo];
    if (rowIndex !== undefined) {
      // Existing cadet
      const existingRow = rows[rowIndex];
      const existingName = existingRow[nameIdx] || "";
      const existingHash = existingRow[passIdx] || "";

      let updateNeeded = false;
      let updates = [];
      let logMsg = [];

      // Update name if changed
      if (name !== existingName) {
        existingRow[nameIdx] = name;
        updateNeeded = true;
        logMsg.push("Name updated");
      }

      // Update password if different
      const passwordMatches = existingHash
        ? await bcrypt.compare(password, existingHash)
        : false;

      if (!passwordMatches) {
        existingRow[passIdx] = await bcrypt.hash(password, 10);
        updateNeeded = true;
        logMsg.push("Password updated");
      }

      if (updateNeeded) {
        const updateRange = `Cadets!A${rowIndex + 1}:Z${rowIndex + 1}`;
        await sheets.spreadsheets.values.update({
          spreadsheetId: SHEET_ID,
          range: updateRange,
          valueInputOption: "RAW",
          requestBody: { values: [existingRow] },
        });
        console.log(`🔄 Updated cadet ${regNo}: ${logMsg.join(", ")}`);
      } else {
        console.log(`✔ No changes for cadet ${regNo}`);
      }
    } else {
      // New cadet
      const passwordHash = await bcrypt.hash(password, 10);
      const newRow = [];
      newRow[regNoIdx] = regNo;
      newRow[nameIdx] = name;
      newRow[passIdx] = passwordHash;

      await sheets.spreadsheets.values.append({
        spreadsheetId: SHEET_ID,
        range: "Cadets!A1:Z1",
        valueInputOption: "RAW",
        insertDataOption: "INSERT_ROWS",
        requestBody: { values: [newRow] },
      });
      console.log(`➕ Added cadet ${regNo}`);
    }
  }

  console.log("✅ Import complete");
}

// Run
const file = process.argv[2];
if (!file) {
  console.error("Usage: node import_credentials.js cadet_credentials.csv");
  process.exit(1);
}
importCSV(file).catch(console.error);
