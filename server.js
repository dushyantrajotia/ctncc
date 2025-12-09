require("dotenv").config();
const express = require("express");
const path = require("path");
const bodyParser = require("body-parser");
const cookieParser = require("cookie-parser");
const QRCode = require("qrcode");
const bcrypt = require("bcryptjs");
const XLSX = require("xlsx");
const fs = require("fs");
const {
  getCadetCredentials,
  getCadetProfileWithAttendance,
  getAllAttendance,
  markAttendance,
  getAbsentCadetsByDate,
  getDefaulters,
  supabase,
  recordEventAttendance,
  getCadetEvents,
  getAllEventAttendance,
  getDetained,
} = require("./supabase");

const app = express();
const PORT = process.env.PORT || 3000;

const ADMIN_USER = process.env.ADMIN_USER || "admin";
const ADMIN_PASS = process.env.ADMIN_PASS || "ncc@1948";
const MARK_SYMBOL = "P";

app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "client", "dist")));

app.post("/api/cadet/login", async (req, res) => {
  try {
    const { regNo, password } = req.body;
    const { data: userCred, error: credError } = await getCadetCredentials(regNo);
    if (credError || !userCred) return res.status(401).json({ error: "Invalid user" });

    const validPassword = await bcrypt.compare(password, userCred.passwordhash);
    if (!validPassword) return res.status(401).json({ error: "Invalid password" });

    const { data: cadetDetails, error: cdError } = await getCadetProfileWithAttendance(regNo);
    if (cdError || !cadetDetails) return res.status(404).json({ error: "Cadet profile not found" });

    const qrPayload = JSON.stringify({ regNo, name: cadetDetails.name });
    const qrDataUrl = await QRCode.toDataURL(qrPayload);

    const isDefaulter = cadetDetails.attendance && parseFloat(cadetDetails.attendance) < 75;

    const { data: cadetEvents } = await getCadetEvents(regNo);

    res.json({
      success: true,
      cadet: {
        ...cadetDetails,
        isDefaulter,
        events: cadetEvents || [],
      },
      qrDataUrl,
    });
  } catch (err) {
    console.error("API cadet login error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.post("/api/admin/login", (req, res) => {
  const { username, password } = req.body;
  if (username === ADMIN_USER && password === ADMIN_PASS) {
    res.cookie("admin", "1", { httpOnly: true });
    return res.json({ success: true });
  }
  return res.status(401).json({ success: false, error: "Invalid admin credentials" });
});

app.post("/api/admin/logout", (req, res) => {
  res.clearCookie("admin");
  res.json({ success: true });
});

app.get("/api/admin/attendance", async (req, res) => {
  try {
    if (!req.cookies || !req.cookies.admin) {
      return res.status(403).json({ error: "Not authorized" });
    }
    const { year_in_ncc = "", school = "" } = req.query;
    const { data, error } = await getAllAttendance(year_in_ncc, school);
    if (error) return res.status(500).json({ error: error.message });
    res.json({ data });
  } catch (err) {
    console.error("API admin attendance error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.get("/api/admin/event-attendance", async (req, res) => {
  try {
    if (!req.cookies || !req.cookies.admin) {
      return res.status(403).json({ error: "Not authorized" });
    }

    const { data, error } = await getAllEventAttendance();
    if (error) return res.status(500).json({ error: error.message });

    res.json({ data });
  } catch (err) {
    console.error("API admin event attendance error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.get("/api/admin/detained", async (req, res) => {
  try {
    if (!req.cookies || !req.cookies.admin) {
      return res.status(403).json({ error: "Not authorized" });
    }
    const yearFilter = req.query.year_in_ncc || "";
    const schoolFilter = req.query.school || "";

    const { data, error } = await getDetained(yearFilter, schoolFilter);
    if (error) return res.status(500).json({ error: error.message });

    res.json({ data });
  } catch (err) {
    console.error("API admin detained error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.post('/mark-event-attendance', async (req, res) => {
  if (!req.cookies || !req.cookies.admin) {
    return res.status(403).json({ success: false, message: 'Not authorized' });
  }
  const { regNo, eventName, date } = req.body;

  if (!regNo || !eventName) {
    return res.status(400).json({ success: false, message: 'regNo and eventName are required' });
  }

  try {
    const eventDate = date || new Date().toISOString().split('T')[0];
    const msg = await recordEventAttendance(regNo, eventName.trim(), eventDate);
    res.json({ success: true, message: msg });
  } catch (error) {
    console.error("Mark event attendance error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});


app.post("/cadet-login", async (req, res) => {
  try {
    const { regNo, password } = req.body;
    const { data: userCred, error: credError } = await getCadetCredentials(regNo);
    if (credError || !userCred) return res.status(401).json({ error: "Invalid user" });

    const validPassword = await bcrypt.compare(password, userCred.passwordhash);
    if (!validPassword) return res.status(401).json({ error: "Invalid password" });

    const { data: cadetDetails, error: cdError } = await getCadetProfileWithAttendance(regNo);
    if (cdError || !cadetDetails) return res.status(404).json({ error: "Cadet profile not found" });

    const qrPayload = JSON.stringify({ regNo, name: cadetDetails.name });
    const qrDataUrl = await QRCode.toDataURL(qrPayload);

    const isDefaulter = cadetDetails.attendance && parseFloat(cadetDetails.attendance) < 75;

    res.send(`
      <!doctype html>
      <html>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600&display=swap" rel="stylesheet" />
        <link rel="stylesheet" href="/global.css" />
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
          <p style="color:${isDefaulter ? '#e53935' : '#222'};font-weight:600;">
            Status: ${isDefaulter ? "Short Attendance (Less than 75%)" : "Attendance OK"}
          </p>
          <p><strong>Present Days:</strong> ${cadetDetails.present_days} / ${cadetDetails.total_days}</p>
          <h2>Your Permanent QR Code</h2>
          <img src="${qrDataUrl}" alt="QR" style="max-width:260px;" />
          <p>Show this QR to the admin scanner to mark attendance.</p>
          <a class="btn" href="/">⬅ Logout</a>
        </div>
      </body>
      </html>
    `);
  } catch (err) {
    console.error("Cadet login error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
});

app.post("/admin-login", (req, res) => {
  if (req.body.username === ADMIN_USER && req.body.password === ADMIN_PASS) {
    res.cookie("admin", "1", { httpOnly: true });
    return res.redirect("/admin/dashboard");
  }
  return res.status(401).send("Invalid admin credentials");
});

app.get("/admin/dashboard", async (req, res) => {
  try {
    if (!req.cookies || !req.cookies.admin) return res.redirect("/admin.html");

    const { data: schools, error: schoolErr } = await supabase
      .from("cadets")
      .select("school")
      .neq("school", null);
    if (schoolErr) throw schoolErr;

    const schoolList = [...new Set((schools || []).map(row => row.school).filter(Boolean))].sort();

    const yearFilter = req.query.year_in_ncc || "";
    const schoolFilter = req.query.school || "";

    const { data: attendanceRows, error: attError } = await getAllAttendance(yearFilter, schoolFilter);
    if (attError) throw attError;

    const filterForm = `
      <form method="get" action="/admin/dashboard" class="filters-form">
        <div>
          <label for="year_in_ncc">Year in NCC:</label>
          <select name="year_in_ncc" id="year_in_ncc" onchange="this.form.submit()">
            <option value="" ${yearFilter === '' ? 'selected' : ''}>All Years</option>
            <option value="1st" ${yearFilter === '1st' ? 'selected' : ''}>1st Year</option>
            <option value="2nd" ${yearFilter === '2nd' ? 'selected' : ''}>2nd Year</option>
            <option value="3rd" ${yearFilter === '3rd' ? 'selected' : ''}>3rd Year</option>
          </select>
        </div>
        <div>
          <label for="school">School:</label>
          <select name="school" id="school" onchange="this.form.submit()">
            <option value="" ${schoolFilter === '' ? 'selected' : ''}>All Schools</option>
            ${schoolList.map(school =>
              `<option value="${school}" ${schoolFilter === school ? 'selected' : ''}>${school}</option>`
            ).join('')}
          </select>
        </div>
      </form>
    `;

    let tableHTML = '<table border="1" cellspacing="0" cellpadding="6" style="width: 100%; border-collapse: collapse;">';
    if (attendanceRows.length) {
      const headers = Object.keys(attendanceRows[0]);
      tableHTML += '<thead><tr>' + headers.map(h => `<th style="background:#77b4e6ff;">${h}</th>`).join("") + '</tr></thead>';
      tableHTML += '<tbody>';
      attendanceRows.forEach(row => {
        tableHTML += '<tr>' + headers.map(h => `<td>${row[h] || ""}</td>`).join("") + '</tr>';
      });
      tableHTML += '</tbody>';
    } else {
      tableHTML += '<tr><td colspan="10" style="text-align:center;">No attendance data available.</td></tr>';
    }
    tableHTML += '</table>';

    res.send(`
      <!doctype html>
      <html>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600&display=swap" rel="stylesheet" />
        <link rel="stylesheet" href="/global.css" />
        <title>CT UNIVERSITY - NCC Attendance</title>
      </head>
      <body>
        <div class="header">
          <img src="/ncc_logo.png" alt="NCC Logo" />
          <div class="header-title">
            <h1>CT UNIVERSITY - NCC Attendance</h1>
          </div>
          <img src="/ct_university.png" alt="CT University" />
        </div>
        <div class="button-row">
          <a href="/scan.html" class="btn">Mark Attendance</a>
          <a href="/download" class="btn">Export</a>
          <form action="/export-excel" method="get" target="_blank">
            <input type="date" name="date" required />
            <button type="submit">Export Present Excel</button>
          </form>
          <form action="/export-absent-excel" method="get" target="_blank">
            <input type="date" name="date" required />
            <select name="year_in_ncc" required>
              <option value="">Select Year</option>
              <option value="1st">1st Year</option>
              <option value="2nd">2nd Year</option>
              <option value="3rd">3rd Year</option>
            </select>
            <button type="submit">Download Absent Cadets Excel</button>
          </form>
          <a href="/admin/defaulters" class="btn defaulter">Defaulter List</a>
          <a href="/admin-logout" class="btn logout">Logout</a>
        </div>
        <div class="content-container">
          ${filterForm}
          ${tableHTML}
        </div>
      </body>
      </html>
    `);
  } catch (err) {
    console.error('Admin dashboard error:', err);
    res.status(500).send("Internal Server Error");
  }
});

app.get("/export-excel", async (req, res) => {
  try {
    if (!req.cookies || !req.cookies.admin) return res.status(403).send("Not authorized");
    const date = req.query.date;
    const yearFilter = req.query.year_in_ncc || "";
    const schoolFilter = req.query.school || "";

    if (!date) return res.status(400).send("Date parameter required as 'date=YYYY-MM-DD'");

    const { data: presentRecords, error } = await supabase
      .from("attendance_records")
      .select("reg_no")
      .eq("date", date)
      .eq("status", "P");

    if (error) throw error;
    if (!presentRecords.length) return res.status(404).send("No present cadets for this date");

    const presentRegNos = presentRecords.map(r => r.reg_no);

    const { data: cadets, error: cadetError } = await supabase
      .from("cadets")
      .select("reg_no, name, course, sem, school, year_in_ncc")
      .in("reg_no", presentRegNos);

    if (cadetError) throw cadetError;

    // Apply filters
    let filteredCadets = cadets;
    if (yearFilter) {
      filteredCadets = filteredCadets.filter(c => c.year_in_ncc === yearFilter);
    }
    if (schoolFilter) {
      filteredCadets = filteredCadets.filter(c => c.school === schoolFilter);
    }

    if (!filteredCadets.length) return res.status(404).send("No present cadets matching filters");

    filteredCadets.sort((a, b) => a.school.localeCompare(b.school));

    const headers = ["Reg No", "Name", "Course", "Sem", "School", "Year in NCC"];
    const rows = filteredCadets.map(cadet => [
      cadet.reg_no,
      cadet.name,
      cadet.course,
      cadet.sem,
      cadet.school,
      cadet.year_in_ncc,
    ]);
    const dataArray = [headers, ...rows];

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(dataArray);
    XLSX.utils.book_append_sheet(wb, ws, `Present_${date}`);

    const filePath = path.join(__dirname, `present_cadets_${date}.xlsx`);
    XLSX.writeFile(wb, filePath);

    res.download(filePath, `present_cadets_${date}.xlsx`, (err) => {
      if (err) console.error("Download error:", err);
      fs.unlink(filePath, () => {});
    });
  } catch (err) {
    console.error("Export excel error:", err);
    res.status(500).send("Internal server error");
  }
});


app.get("/export-absent-excel", async (req, res) => {
  try {
    if (!req.cookies || !req.cookies.admin) return res.status(403).send("Not authorized");

    const date = req.query.date;
    const year = req.query.year_in_ncc || "";
    const school = req.query.school || "";

    if (!date) return res.status(400).send("Date query parameter required");

    const { data: absentCadets, error } = await getAbsentCadetsByDate(year, date, school);
    if (error) throw error;

    if (!absentCadets || absentCadets.length === 0) return res.status(404).send("No absent cadets found");

    const headers = ["Reg No", "Name", "Course", "Sem", "School", "Year in NCC"];

    absentCadets.sort((a, b) => a.school.localeCompare(b.school));

    const rows = absentCadets.map(cadet => [
      cadet.reg_no,
      cadet.name,
      cadet.course,
      cadet.sem,
      cadet.school,
      cadet.year_in_ncc,
    ]);

    const dataArray = [headers, ...rows];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(dataArray);
    XLSX.utils.book_append_sheet(wb, ws, `Absent_${date}`);

    const filePath = path.join(__dirname, `absent_cadets_${date}.xlsx`);
    XLSX.writeFile(wb, filePath);

    res.download(filePath, `absent_cadets_${date}.xlsx`, err => {
      if (err) console.error("Download error:", err);
      fs.unlink(filePath, () => { });
    });
  } catch (err) {
    console.error("Export absent excel error:", err);
    res.status(500).send("Internal server error");
  }
});

app.get("/admin/defaulters", async (req, res) => {
  try {
    if (!req.cookies || !req.cookies.admin) return res.redirect("/admin.html");

    const yearFilter = req.query.year_in_ncc || "";
    const { data: defaulters, error } = await getDefaulters(yearFilter);
    if (error) throw error;

    let tableHTML = '<table border="1" cellspacing="0" cellpadding="6" style="width: 100%; border-collapse: collapse;">';
    if (defaulters.length) {
      const headers = Object.keys(defaulters[0]);
      tableHTML += '<thead><tr>' + headers.map(h => `<th>${h}</th>`).join("") + '</tr></thead><tbody>';
      defaulters.forEach(row => {
        tableHTML += '<tr>' + headers.map(h => `<td>${row[h] || ""}</td>`).join("") + '</tr>';
      });
      tableHTML += '</tbody>';
    } else {
      tableHTML += '<tr><td colspan="10" style="text-align:center;">No defaulters found.</td></tr>';
    }
    tableHTML += '</table>';

    const filterForm = `
      <form method="get" action="/admin/defaulters" style="margin-bottom:14px;">
        <label>Year in NCC:
          <select name="year_in_ncc" onchange="this.form.submit()">
            <option value="" ${yearFilter === "" ? "selected" : ""}>All Years</option>
            <option value="1st" ${yearFilter === "1st" ? "selected" : ""}>1st Year</option>
            <option value="2nd" ${yearFilter === "2nd" ? "selected" : ""}>2nd Year</option>
            <option value="3rd" ${yearFilter === "3rd" ? "selected" : ""}>3rd Year</option>
          </select>
        </label>
      </form>`;

    res.send(`
      <!doctype html>
      <html>
      <head>
        <title>Defaulter List</title>
        <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600&display=swap" rel="stylesheet" />
        <link rel="stylesheet" href="/global.css" />
      </head>
      <body>
        <div class="header">
          <img src="/ncc_logo.png" alt="NCC Logo" />
          <div class="header-title">
            <h1>CT UNIVERSITY - NCC Attendance</h1>
          </div>
          <img src="/ct_university.png" alt="CT University" />
        </div>
        <h2 style="text-align:center; margin-top:0; margin-bottom:24px; font-size:2rem; color:#e53935; font-weight:700;">Defaulters List</h2>
        <div class="content-container">
          <div class="button-row" style="justify-content: center; margin-bottom: 14px;">
            <a href="/admin/dashboard" class="btn">Back to Dashboard</a>
          </div>
          ${filterForm}
          ${tableHTML}
        </div>
      </body>
      </html>
    `);

  } catch (err) {
    console.error("Defaulters page error:", err);
    res.status(500).send("Internal server error");
  }
});

app.get("/download", async (req, res) => {
  try {
    if (!req.cookies || !req.cookies.admin) return res.status(403).send("Not authorized");

    const { data, error } = await getAllAttendance();
    if (error) throw error;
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
      fs.unlink(filePath, () => { });
    });
  } catch (err) {
    console.error("Download error:", err);
    res.status(500).send("Internal server error");
  }
});

app.post("/mark-attendance", async (req, res) => {
  if (!req.cookies || !req.cookies.admin) {
    return res.status(403).json({ success: false, message: "Not authorized" });
  }
  try {
    const regNo = req.body.regNo;
    const today = new Date().toISOString().split("T")[0];
    const msg = await markAttendance(regNo, today, MARK_SYMBOL);
    res.json({ success: true, message: msg });
  } catch (err) {
    console.error("Mark attendance error:", err);
    res.json({ success: false, message: err.message });
  }
});

app.post('/mark-attendance-date', async (req, res) => {
  if (!req.cookies || !req.cookies.admin) {
    return res.status(403).json({ success: false, message: 'Not authorized' });
  }
  const { regNo, date, status } = req.body;

  if (!regNo || !date || !status) {
    return res.status(400).json({ success: false, message: 'Missing parameters' });
  }

  try {
    const msg = await markAttendance(regNo, date, status);
    res.json({ success: true, message: msg });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get("/admin-logout", (req, res) => {
  res.clearCookie("admin");
  res.redirect("/admin.html");
});

app.get("/attendance", async (req, res) => {
  try {
    const { data, error } = await getAllAttendance();
    if (error || !data) return res.json([]);
    res.json(data);
  } catch (err) {
    console.error("Failed to fetch attendance JSON:", err);
    res.status(500).json({ error: "Failed to fetch attendance" });
  }
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "client", "dist", "index.html"));
});

app.listen(PORT, () => console.log(`Server running on ${PORT}`));
