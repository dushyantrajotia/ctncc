require("dotenv").config();
const express = require("express");
const fs = require("fs");
const path = require("path");
const bodyParser = require("body-parser");
const cookieParser = require("cookie-parser");
const QRCode = require("qrcode");
const bcrypt = require("bcryptjs");
const XLSX = require("xlsx");
const { readCadets, readAttendance, writeAttendance } = require("./gsheet");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

const ADMIN_USER = "admin";
const ADMIN_PASS = "ncc@1948";
const MARK_SYMBOL = "P";

// 🟢 Mark attendance into Google Sheet
async function markAttendance(regNo) {
  const cadets = await readCadets();
  const u = cadets[regNo];
  const today = new Date().toISOString().split("T")[0];

  let data = await readAttendance();
  if (data.length === 0) {
    data = [["Reg No", "Name", "Course", "Semester", "Year in NCC", "School", "Attendance"]];
  }

  if (!data[0].includes(today)) {
    data[0].push(today);
    for (let r = 1; r < data.length; r++) {
      data[r].push("");
    }
  }

  let rowIndex = data.findIndex((row, i) => i > 0 && row[0] === regNo);

  if (rowIndex === -1) {
    const newRow = new Array(data[0].length).fill("");
    newRow[0] = regNo;
    if (u) {
      const headerMap = data[0].reduce((m, h, i) => (m[h] = i, m), {});
      if (headerMap["Name"] !== undefined) newRow[headerMap["Name"]] = u.name;
      if (headerMap["Course"] !== undefined) newRow[headerMap["Course"]] = u.course;
      if (headerMap["Semester"] !== undefined) newRow[headerMap["Semester"]] = u.semester;
      if (headerMap["Year in NCC"] !== undefined) newRow[headerMap["Year in NCC"]] = u.yearInNcc;
      if (headerMap["School"] !== undefined) newRow[headerMap["School"]] = u.school;
      if (headerMap["Attendance"] !== undefined) newRow[headerMap["Attendance"]] = u.attendance;
    }
    const tIdx = data[0].indexOf(today);
    newRow[tIdx] = MARK_SYMBOL;
    data.push(newRow);
  } else {
    const tIdx = data[0].indexOf(today);
    data[rowIndex][tIdx] = MARK_SYMBOL;
  }

  await writeAttendance("Attendance!A1", data);
  return `Marked ${regNo} for ${today}`;
}


// Routes
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "cadet.html"));
});

app.post("/cadet-login", async (req, res) => {
  const { regNo, password } = req.body;
  const cadets = await readCadets();
  const cadet = cadets[regNo];
  if (!cadet) return res.send("Invalid user");

  const ok = await bcrypt.compare(password, cadet.passwordHash);
  if (!ok) return res.send("Invalid password");

  const attendanceData = await readAttendance();
  const headers = attendanceData[0];
  const regNoIndex = headers.indexOf("Reg No");
  const attendanceIndex = headers.indexOf("Attendance");

  let attendanceValue = "N/A";

  if (regNoIndex !== -1 && attendanceIndex !== -1) {
    const row = attendanceData.find(
      (r, i) => i > 0 && r[regNoIndex] === regNo
    );
    if (row) {
      attendanceValue = row[attendanceIndex] || "N/A";
    }
  }

  const qrPayload = JSON.stringify({ regNo: cadet.regNo, name: cadet.name });
  const qrDataUrl = await QRCode.toDataURL(qrPayload);

  res.send(`
    <!doctype html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600&display=swap" rel="stylesheet">
      <link rel="stylesheet" href="/style.css">
      <title>Cadet QR</title>
    </head>
    <body>
      <div class="container">
        <h1>Welcome, ${cadet.name}</h1>
        <p><strong>Reg No:</strong> ${cadet.regNo}</p>
        <p><strong>Course:</strong> ${cadet.course} &nbsp;
           <strong>Semester:</strong> ${cadet.semester}</p>
        <p><strong>Year in NCC:</strong> ${cadet.yearInNcc} &nbsp;
           <strong>School:</strong> ${cadet.school}</p>
        <p><strong>Attendance:</strong> ${attendanceValue}</p>
        <h2>Your Permanent QR Code</h2>
        <img src="${qrDataUrl}" alt="QR" style="max-width:260px;">
        <p>Show this QR to the admin scanner to mark attendance.</p>
        <a class="btn" href="/">⬅ Logout</a>
      </div>
    </body>
    </html>
  `);
});


app.post("/admin-login", (req, res) => {
  if (req.body.username === ADMIN_USER && req.body.password === ADMIN_PASS) {
    res.cookie("admin", "1", { httpOnly: true });
    return res.redirect("/admin/dashboard");
  }
  res.send("Invalid admin credentials");
});

app.get("/admin/dashboard", async (req, res) => {
  if (!req.cookies || !req.cookies.admin) return res.redirect("/admin.html");
  const data = await readAttendance();
  let tableHTML = "<table border=1>";
  if (data.length) {
    data.forEach((row) => {
      tableHTML += "<tr>" + row.map(c => `<td>${c || ""}</td>`).join("") + "</tr>";
    });
  }
  tableHTML += "</table>";

  res.send(`
    <!doctype html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600&display=swap" rel="stylesheet">
      <link rel="stylesheet" href="/style.css">
      <title>Admin Dashboard</title>
    </head>
    <body>
      <div class="dash-container">
        <div style="text-align: center; margin-bottom: 20px;">
          <img src="/ncc_logo.png" alt="NCC Logo" style="width: 120px; height: auto;">
        </div>
        <h1>Admin Dashboard</h1>
        <div style="text-align:center; margin-bottom:12px;">
          <a class="btn" href="/scan.html">Mark Attendance</a>
          <a class="btn" href="/download" style="margin-left:10px">Export </a>
          <a class="btn" href="/admin-logout" style="margin-left:10px; background:#e53935">Logout</a>
        </div>
        ${tableHTML}
      </div>
    </body>
    </html>
  `);
});

// 🟢 Export to Excel
app.get("/download", async (req, res) => {
  if (!req.cookies || !req.cookies.admin) return res.status(403).send("Not authorized");

  const data = await readAttendance();
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(data);
  XLSX.utils.book_append_sheet(wb, ws, "Attendance");

  const filePath = path.join(__dirname, "attendance.xlsx");
  XLSX.writeFile(wb, filePath);

  res.download(filePath, "attendance.xlsx", (err) => {
    if (err) console.error("Download error:", err);
    fs.unlink(filePath, () => {}); // cleanup temp file
  });
});

app.post("/mark-attendance", async (req, res) => {
  if (!req.cookies || !req.cookies.admin) {
    return res.status(403).json({ success: false, message: "Not authorized" });
  }
  try {
    const msg = await markAttendance(req.body.regNo);
    res.json({ success: true, message: msg });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

app.get("/admin-logout", (req, res) => {
  res.clearCookie("admin");
  res.redirect("/admin.html");
});

// 🟢 JSON endpoint for Expo Admin app
app.get("/attendance", async (req, res) => {
  try {
    const data = await readAttendance(); // your existing GSheet data
    if (!data || data.length < 2) return res.json([]);

    const headers = data[0]; // first row = headers
    const rows = data.slice(1);

    // Convert each row to an object: { "Reg No": "123", Name: "John", ... }
    const jsonData = rows.map((row) => {
      const obj = {};
      headers.forEach((header, i) => {
        obj[header] = row[i] || "";
      });
      return obj;
    });

    res.json(jsonData);
  } catch (err) {
    console.error("Failed to fetch attendance JSON:", err.message);
    res.status(500).json({ error: "Failed to fetch attendance" });
  }
});

app.listen(PORT, () => console.log(`Server running on ${PORT}`));
