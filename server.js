require("dotenv").config();
const express = require("express");
const path = require("path");
const bodyParser = require("body-parser");
const cookieParser = require("cookie-parser");
const QRCode = require("qrcode");
const bcrypt = require("bcryptjs");
const XLSX = require("xlsx");
const {
  getCadetCredentials,
  getCadetProfileWithAttendance,
  getAllAttendance,
  markAttendance,
} = require("./supabase");

const app = express();
const PORT = process.env.PORT || 3000;

const ADMIN_USER = "admin";
const ADMIN_PASS = "ncc@1948";
const MARK_SYMBOL = "P";

app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "cadet.html"));
});

app.post("/cadet-login", async (req, res) => {
  const { regNo, password } = req.body;
  console.log('[Server] Login attempt for regNo:', regNo);

  const { data: userCred, error } = await getCadetCredentials(regNo);
  console.log('[Server] getCadetCredentials result:', userCred, error);

  if (error || !userCred) {
    console.log('[Server] Invalid user');
    return res.send("Invalid user");
  }

  const validPassword = await bcrypt.compare(password, userCred.passwordhash);
  console.log('[Server] Password valid:', validPassword);

  if (!validPassword) {
    console.log('[Server] Invalid password');
    return res.send("Invalid password");
  }

  // CHANGED: Use getCadetProfileWithAttendance instead of getCadetProfile
  const { data: cadetDetails, error: cdError } = await getCadetProfileWithAttendance(regNo);
  console.log('[Server] getCadetProfileWithAttendance result:', cadetDetails, cdError);

  if (cdError || !cadetDetails) {
    console.log('[Server] Cadet profile not found');
    return res.send("Cadet profile not found");
  }

  const qrPayload = JSON.stringify({ regNo, name: cadetDetails.name });
  const qrDataUrl = await QRCode.toDataURL(qrPayload);

  res.send(`
    <!doctype html>
    <html>
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width,initial-scale=1" />
      <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600&display=swap" rel="stylesheet" />
      <link rel="stylesheet" href="/style.css" />
      <title>Cadet QR</title>
    </head>
    <body>
      <div class="container">
        <h1>Welcome, ${cadetDetails.name}</h1>
        <p><strong>Reg No:</strong> ${regNo}</p>
        <p><strong>Course:</strong> ${cadetDetails.course}</p>
        <p><strong>Semester:</strong> ${cadetDetails.sem}</p>
        <p><strong>Year in NCC:</strong> ${cadetDetails.year_in_ncc}</p>
        <p><strong>School:</strong> ${cadetDetails.school}</p>
        <p><strong>Attendance:</strong> ${cadetDetails.attendance}</p>
        <p><strong>Present Days:</strong> ${cadetDetails.present_days} / ${cadetDetails.total_days}</p>
        <h2>Your Permanent QR Code</h2>
        <img src="${qrDataUrl}" alt="QR" style="max-width:260px;" />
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

  const { data: attendanceRows, error: attError } = await getAllAttendance();
  console.log('[Server] getAllAttendance result:', attendanceRows, attError);
  if (attError) return res.send("Failed to load attendance");

  let tableHTML = "<table border=1>";
  if (attendanceRows.length) {
    const headers = Object.keys(attendanceRows[0]);
    tableHTML += "<tr>" + headers.map(h => `<th>${h}</th>`).join("") + "</tr>";

    attendanceRows.forEach(row => {
      tableHTML += "<tr>" + headers.map(h => `<td>${row[h] || ""}</td>`).join("") + "</tr>";
    });
  }
  tableHTML += "</table>";

  res.send(`
    <!doctype html>
    <html>
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width,initial-scale=1" />
      <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600&display=swap" rel="stylesheet" />
      <link rel="stylesheet" href="/style.css" />
      <title>Admin Dashboard</title>
    </head>
    <body>
      <div class="dash-container">
        <div style="text-align: center; margin-bottom: 20px;">
          <img src="/ncc_logo.png" alt="NCC Logo" style="width: 120px; height: auto;" />
        </div>
        <h1>Admin Dashboard</h1>
        <div style="text-align:center; margin-bottom:12px;">
          <a class="btn" href="/scan.html">Mark Attendance</a>
          <a class="btn" href="/download" style="margin-left:10px">Export</a>
          <a class="btn" href="/admin-logout" style="margin-left:10px; background:#e53935">Logout</a>
        </div>
        ${tableHTML}
      </div>
    </body>
    </html>
  `);
});

app.get("/download", async (req, res) => {
  if (!req.cookies || !req.cookies.admin) return res.status(403).send("Not authorized");

  const { data, error } = await getAllAttendance();
  console.log('[Server] Download attendance:', data, error);

  if (error) return res.status(500).send("Failed to fetch attendance");
  if (!data || data.length === 0) return res.status(404).send("No attendance data");

  const headers = Object.keys(data[0]);
  const rows = data.map(row => headers.map(h => row[h]));

  const aoa = [headers, ...rows];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  XLSX.utils.book_append_sheet(wb, ws, "Attendance");

  const filePath = path.join(__dirname, "attendance.xlsx");
  XLSX.writeFile(wb, filePath);

  res.download(filePath, "attendance.xlsx", (err) => {
    if (err) console.error("Download error:", err);
    fs.unlink(filePath, () => {});
  });
});

app.post("/mark-attendance", async (req, res) => {
  if (!req.cookies || !req.cookies.admin) {
    return res.status(403).json({ success: false, message: "Not authorized" });
  }
  try {
    const regNo = req.body.regNo;
    const today = new Date().toISOString().split("T")[0];
    console.log('[Server] Mark attendance request:', regNo, today);
    const msg = await markAttendance(regNo, today, MARK_SYMBOL);
    res.json({ success: true, message: msg });
  } catch (err) {
    console.error('[Server] Mark attendance error:', err.message);
    res.json({ success: false, message: err.message });
  }
});

app.get("/admin-logout", (req, res) => {
  res.clearCookie("admin");
  res.redirect("/admin.html");
});

app.get("/attendance", async (req, res) => {
  try {
    const { data, error } = await getAllAttendance();
    console.log('[Server] /attendance endpoint:', data, error);
    if (error || !data) return res.json([]);
    res.json(data);
  } catch (err) {
    console.error("Failed to fetch attendance JSON:", err.message);
    res.status(500).json({ error: "Failed to fetch attendance" });
  }
});

app.listen(PORT, () => console.log(`Server running on ${PORT}`));
