// server.js - final single-file backend
const express = require("express");
const fs = require("fs");
const path = require("path");
const bodyParser = require("body-parser");
const cookieParser = require("cookie-parser");
const XLSX = require("xlsx");
const QRCode = require("qrcode");
const bcrypt = require("bcryptjs");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

// paths
const USERS_PATH = path.join(__dirname, "users.json"); // your existing users.json
const ATT_PATH = path.join(__dirname, "attendance.xlsx");

// defaults
const ADMIN_USER = "admin";
const ADMIN_PASS = "ncc123";
const MARK_SYMBOL = "P"; // per your choice

// ensure attendance master file with headers exists
function ensureAttendanceFile() {
  if (!fs.existsSync(ATT_PATH)) {
    const headers = ["Reg No", "Name", "Course", "Semester", "Year in NCC", "School"];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([headers]);
    XLSX.utils.book_append_sheet(wb, ws, "Attendance");
    XLSX.writeFile(wb, ATT_PATH);
    console.log("Created attendance.xlsx with headers");
  }
}
ensureAttendanceFile();

// helper: read users
function readUsers() {
  if (!fs.existsSync(USERS_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(USERS_PATH, "utf8"));
  } catch (e) {
    console.error("Failed to parse users.json:", e);
    return {};
  }
}

// helper: load attendance as 2D array (AOA)
function loadAttendanceAoA() {
  ensureAttendanceFile();
  const wb = XLSX.readFile(ATT_PATH);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
  return { wb, ws, data };
}

// helper: save AOA back to excel
function saveAttendanceAoA(wb, data) {
  const newWs = XLSX.utils.aoa_to_sheet(data);
  wb.Sheets[wb.SheetNames[0]] = newWs;
  XLSX.writeFile(wb, ATT_PATH);
}

// Route: default -> cadet login page
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "cadet.html"));
});

// Route: cadet login -> show permanent QR (regNo/password via users.json)
app.post("/cadet-login", async (req, res) => {
  const { regNo, password } = req.body;
  if (!regNo || !password) return res.send(`<h1>Missing credentials</h1><a href="/">Back</a>`);

  const users = readUsers();
  const cadet = users[regNo];
  if (!cadet) return res.send(`<h1>Invalid Reg No</h1><a href="/">Back</a>`);

  // compare passwordHash (bcryptjs)
  const ok = await bcrypt.compare(password, cadet.passwordHash);
  if (!ok) return res.send(`<h1>Invalid Password</h1><a href="/">Back</a>`);

  // generate QR data (stable/permanent)
  const qrPayload = JSON.stringify({ regNo: cadet.regNo, name: cadet.name });
  const qrDataUrl = await QRCode.toDataURL(qrPayload);

  // show page with QR
  return res.send(`
    <!doctype html><html><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <link rel="stylesheet" href="/style.css">
    <title>Cadet QR</title></head><body>
      <div class="container">
        <h1>Welcome, ${cadet.name}</h1>
        <p><strong>Reg No:</strong> ${cadet.regNo}</p>
        <p><strong>Course:</strong> ${cadet.course || ""} &nbsp; <strong>Semester:</strong> ${cadet.semester || ""}</p>
        <p><strong>Year in NCC:</strong> ${cadet.yearInNcc || ""} &nbsp; <strong>School:</strong> ${cadet.school || ""}</p>
        <h2>Your Permanent QR Code</h2>
        <img src="${qrDataUrl}" alt="QR" style="max-width:260px;">
        <p>Show this QR to the admin scanner to mark attendance.</p>
        <a class="btn" href="/">⬅ Logout</a>
      </div>
    </body></html>
  `);
});

// Route: admin login -> set admin cookie and redirect to dashboard
app.post("/admin-login", (req, res) => {
  const { username, password } = req.body;
  if (username === ADMIN_USER && password === ADMIN_PASS) {
    // set admin cookie for 3 hours
    res.cookie("admin", "1", { httpOnly: true, maxAge: 3 * 60 * 60 * 1000 });
    return res.redirect("/admin/dashboard");
  }
  return res.send(`<h1>Invalid admin credentials</h1><a href="/admin.html">Back</a>`);
});

// Route: admin dashboard (protected)
app.get("/admin/dashboard", (req, res) => {
  if (!req.cookies || !req.cookies.admin) {
    return res.redirect("/admin.html");
  }

  const { wb, data } = (function(){ // inline load
    ensureAttendanceFile();
    const w = XLSX.readFile(ATT_PATH);
    const ws = w.Sheets[w.SheetNames[0]];
    const d = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
    return { wb: w, data: d };
  })();

  let tableHTML = "<p>No attendance data yet.</p>";
  if (Array.isArray(data) && data.length > 0) {
    tableHTML = "<table><thead><tr>";
    data[0].forEach(h => tableHTML += `<th>${h}</th>`);
    tableHTML += "</tr></thead><tbody>";
    for (let r = 1; r < data.length; r++) {
      tableHTML += "<tr>";
      for (let c = 0; c < data[0].length; c++) {
        tableHTML += `<td>${data[r][c] || ""}</td>`;
      }
      tableHTML += "</tr>";
    }
    tableHTML += "</tbody></table>";
  }

  res.send(`
    <!doctype html><html><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <link rel="stylesheet" href="/style.css">
    <title>Admin Dashboard</title></head><body>
      <div class="container">
        <h1>Admin Dashboard</h1>
        <div style="text-align:center; margin-bottom:12px;">
          <a class="btn" href="/scan.html">📷 Open Scanner</a>
          <a class="btn" href="/download" style="margin-left:10px">⬇ Download Excel</a>
          <a class="btn" href="/admin-logout" style="margin-left:10px; background:#e53935">Logout</a>
        </div>
        ${tableHTML}
      </div>
    </body></html>
  `);
});

// Admin logout
app.get("/admin-logout", (req, res) => {
  res.clearCookie("admin");
  res.redirect("/admin.html");
});

// Protected download (admin only)
app.get("/download", (req, res) => {
  if (!req.cookies || !req.cookies.admin) {
    return res.status(403).send("Not authorized");
  }
  if (!fs.existsSync(ATT_PATH)) return res.send("<h1>No attendance file</h1>");
  res.download(ATT_PATH, "attendance.xlsx");
});

// Mark attendance (protected: admin cookie required)
// Expects JSON body: { regNo: "..." }
app.post("/mark-attendance", (req, res) => {
  if (!req.cookies || !req.cookies.admin) {
    return res.status(403).json({ success: false, message: "Not authorized (admin login required)" });
  }

  const regNo = (req.body.regNo || "").toString().trim();
  if (!regNo) return res.status(400).json({ success: false, message: "Missing regNo" });

  // load attendance file AOA
  const { wb, data } = (function(){
    ensureAttendanceFile();
    const w = XLSX.readFile(ATT_PATH);
    const ws = w.Sheets[w.SheetNames[0]];
    const d = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
    return { wb: w, data: d };
  })();

  // ensure header contains today's date
  const today = new Date().toISOString().split("T")[0];
  if (!data[0].includes(today)) {
    data[0].push(today);
    for (let r = 1; r < data.length; r++) data[r].push("");
  }

  // find regNo row (first column is Reg No)
  let rowIndex = -1;
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]).trim() === regNo) { rowIndex = r; break; }
  }

  // if not found, try to populate from users.json and append
  if (rowIndex === -1) {
    const users = readUsers();
    const u = users[regNo];
    const newRow = new Array(data[0].length).fill("");
    newRow[0] = regNo;
    if (u) {
      // fill columns if headers present
      const headerMap = data[0].reduce((m, h, i) => (m[h]=i,m), {});
      if (headerMap["Name"] !== undefined) newRow[headerMap["Name"]] = u.name || "";
      if (headerMap["Course"] !== undefined) newRow[headerMap["Course"]] = u.course || "";
      if (headerMap["Semester"] !== undefined) newRow[headerMap["Semester"]] = u.semester || "";
      if (headerMap["Year in NCC"] !== undefined) newRow[headerMap["Year in NCC"]] = u.yearInNcc || "";
      if (headerMap["School"] !== undefined) newRow[headerMap["School"]] = u.school || "";
    }
    // mark present for today column
    const tIdx = data[0].indexOf(today);
    newRow[tIdx] = MARK_SYMBOL;
    data.push(newRow);
    rowIndex = data.length - 1;
  } else {
    // mark present
    const tIdx = data[0].indexOf(today);
    data[rowIndex][tIdx] = MARK_SYMBOL;
  }

  // save workbook
  saveAttendanceAoA(wb, data);

  return res.json({ success: true, message: `Marked ${regNo} for ${today}` });
});

// start server
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
