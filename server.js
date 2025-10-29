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
  supabase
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

  const isDefaulter = cadetDetails.attendance && parseFloat(cadetDetails.attendance) < 75;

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

  // Fetch distinct schools to list in the filter dropdown
  const { data: schools, error: schoolErr } = await supabase
    .from("cadets")
    .select("school")
    .neq("school", null);
  const schoolList = [...new Set((schools || []).map(row => row.school).filter(Boolean))].sort();

  // Read filters from query params
  const yearFilter = req.query.year_in_ncc || "";
  const schoolFilter = req.query.school || "";

  // Fetch attendance data applying both filters
  const { data: attendanceRows, error: attError } = await getAllAttendance(yearFilter, schoolFilter);
  if (attError) return res.send("Failed to load attendance");

  // Build filter HTML with Year and School selects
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

  // Build attendance table with default borders and grouping (already handled via sorting inside getAllAttendance)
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

  console.log('Schools fetched:', schoolList);
  console.log('FilterForm HTML:', filterForm);

  // Responsive header + buttons arrangement
  res.send(`
    <!doctype html>
    <html>
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width,initial-scale=1" />
      <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600&display=swap" rel="stylesheet" />
      <link rel="stylesheet" href="/style.css" />
      <title>Admin Dashboard</title>
      <style>
        /* Header with logo and title side by side */
        .header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          max-width: 900px;
          margin: 20px auto 10px auto;
          padding: 0 16px;
          gap: 14px;
        }
        .header img {
          height: 72px;
        }
        .header h1 {
          font-weight: 600;
          color: #1f2937;
          margin: 0;
          flex: 1;
          text-align: center;
        }

        /* Button row */
        .button-row {
          max-width: 900px;
          margin: 14px auto;
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          align-items: center;
          justify-content: center;
        }

        .button-row a.btn, .button-row form {
          margin: 0;
          display: inline-block;
        }

        .button-row form input,
        .button-row form button {
          margin-right: 6px;
          padding: 8px 14px;
          border-radius: 6px;
          border: 1px solid #ddd;
          font-weight: 600;
          cursor: pointer;
        }

        .button-row form button {
          background-color: #2563eb;
          color: white;
          border: none;
        }
        .button-row a.btn.logout {
          background-color: #e53935;
          color: white;
          padding: 10px 16px;
          border-radius: 8px;
          text-decoration: none;
          font-weight: 600;
          border: none;
          cursor: pointer;
        }

        /* Container for filters and table */
        .content-container {
          max-width: 900px;
          margin: 20px auto;
          padding: 0 16px;
        }

        /* Filters form margin to separate from buttons */
        .filters-form {
          margin-bottom: 20px;
          display: flex;
          gap: 1rem;
          justify-content: center;
          flex-wrap: wrap;
        }

        .filters-form label {
          font-weight: 600;
          margin-right: 8px;
        }

        .filters-form select {
          border-radius: 6px;
          padding: 6px 10px;
          border: 1px solid #ccc;
          font-size: 1rem;
          cursor: pointer;
        }

      </style>
    </head>
    <body>
      <div class="header">
        <img src="/ncc_logo.png" alt="NCC Logo" style="height:72px;" />
        <h1>CT - NCC Attendance</h1>
        <img src="/ct_university.png" alt="CT University" style="height:72px;" />
      </div>

      <div class="button-row">
        <a href="/scan.html" class="btn">Mark Attendance</a>
        <a href="/download" class="btn">Export</a>

        <form action="/export-excel" method="get" target="_blank" style="display: inline-flex; align-items: center;">
          <input type="date" name="date" required />
          <button type="submit">Export Present Excel</button>
        </form>

        <form action="/export-absent-excel" method="get" target="_blank" style="display: inline-flex; align-items: center;">
          <input type="date" name="date" required />
          <select name="year_in_ncc" required>
            <option value="">Select Year</option>
            <option value="1st">1st Year</option>
            <option value="2nd">2nd Year</option>
            <option value="3rd">3rd Year</option>
          </select>
          <button type="submit">Download Absent Cadets Excel</button>
        </form>
        <a href="/admin/defaulters" class="btn" style="background:#e53935;">Defaulter List</a>

        <a href="/admin-logout" class="btn logout">Logout</a>
      </div>

      <div class="content-container">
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

        ${tableHTML}
      </div>
    </body>
    </html>
  `);
});


app.get("/export-excel", async (req, res) => {
  if (!req.cookies || !req.cookies.admin) {
    return res.status(403).send("Not authorized");
  }
  const date = req.query.date;
  if (!date) return res.status(400).send("Date parameter required as 'date=YYYY-MM-DD'");

  // Get list of cadets who are present on that date
  const { data: presentRecords, error } = await supabase
    .from("attendance_records")
    .select("reg_no")
    .eq("date", date)
    .eq("status", "P");

  if (error) return res.status(500).send("DB error");

  const presentRegNos = presentRecords.map(r => r.reg_no);

  if (presentRegNos.length === 0) {
    return res.status(404).send("No present cadets for this date");
  }

  // Fetch cadet profile info for those present
  const { data: cadets, error: cadetError } = await supabase
    .from("cadets")
    .select("reg_no, name, course, sem, school")
    .in("reg_no", presentRegNos);

  if (cadetError) return res.status(500).send("DB error: Failed to fetch cadets");

  // Prepare data for Excel
  const headers = ["Reg No", "Name", "Course", "Sem", "School"];

  // After fetching cadets (present ones)
  cadets.sort((a, b) => a.school.localeCompare(b.school));

  const rows = cadets.map(cadet => [
    cadet.reg_no,
    cadet.name,
    cadet.course,
    cadet.sem,
    cadet.school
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
});

app.get("/export-absent-excel", async (req, res) => {
  if (!req.cookies || !req.cookies.admin) {
    return res.status(403).send("Not authorized");
  }

  const date = req.query.date;
  const year = req.query.year_in_ncc || "";

  if (!date) return res.status(400).send("Date query parameter required");

  const { data: absentCadets, error } = await getAbsentCadetsByDate(year, date);

  if (error) return res.status(500).send("Failed to fetch absent cadets");

  if (!absentCadets || absentCadets.length === 0) {
    return res.status(404).send("No absent cadets found");
  }

  // Prepare the Excel data
  const headers = ["Reg No", "Name", "Course", "Sem", "School"];

  absentCadets.sort((a, b) => a.school.localeCompare(b.school));

  const rows = absentCadets.map(cadet => [
    cadet.reg_no,
    cadet.name,
    cadet.course,
    cadet.sem,
    cadet.school,
  ]);

  const dataArray = [headers, ...rows];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(dataArray);
  XLSX.utils.book_append_sheet(wb, ws, `Absent_${date}`);

  const filePath = path.join(__dirname, `absent_cadets_${date}.xlsx`);
  XLSX.writeFile(wb, filePath);

  res.download(filePath, `absent_cadets_${date}.xlsx`, err => {
    if (err) console.error("Download error:", err);
    fs.unlink(filePath, () => {});
  });
});

app.get("/admin/defaulters", async (req, res) => {
  if (!req.cookies || !req.cookies.admin) return res.redirect("/admin.html");
  const yearFilter = req.query.year_in_ncc || "";
  const { data: defaulters, error } = await getDefaulters(yearFilter);
  if (error) return res.send("Failed to load defaulters list.");

  // Table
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

  // Filters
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
      <link rel="stylesheet" href="/style.css" />
      <style>
        /* Header with logo and title side by side */
        .header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          max-width: 900px;
          margin: 20px auto 10px auto;
          padding: 0 16px;
          gap: 14px;
        }
        .header img {
          height: 72px;
        }
        .header h1 {
          font-weight: 600;
          color: #1f2937;
          margin: 0;
          flex: 1;
          text-align: center;
        }
      </style>
    </head>
    <body>
      <div class="header">
        <img src="/ncc_logo.png" alt="NCC Logo" style="height:72px;" />
        <h1>CT - NCC Attendance</h1>
        <img src="/ct_university.png" alt="CT University" style="height:72px;" />
      </div>
      <h2 style="text-align:center; margin-top:0; margin-bottom:24px; font-size:2rem; color:#e53935; font-weight:700;">Defaulters List</h2>
      <div class="content-container">
        <div style="text-align:center; margin-bottom:10px;">
          <a href="/admin/dashboard" class="btn">Back to Dashboard</a>
        </div>
        ${filterForm}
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
    console.log('[Server] /attendance endpoint:', data, error);
    if (error || !data) return res.json([]);
    res.json(data);
  } catch (err) {
    console.error("Failed to fetch attendance JSON:", err.message);
    res.status(500).json({ error: "Failed to fetch attendance" });
  }
});

app.listen(PORT, () => console.log(`Server running on ${PORT}`));
