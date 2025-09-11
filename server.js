const express = require("express");
const fs = require("fs");
const path = require("path");
const bodyParser = require("body-parser");
const cookieParser = require("cookie-parser");
const XLSX = require("xlsx");

const app = express();
const port = 3000;

const deletionScheduled = {};

app.use(bodyParser.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

// Student login & attendance
app.post("/login", (req, res) => {
  const { regNo, name, course, semester, school_name } = req.body;
  const now = Date.now();

  const lastAttendance = req.cookies.lastAttendance;
  if (lastAttendance && now - Number.parseInt(lastAttendance) < 3600000) {
    return res.send(`<h1>Attendance Already Recorded</h1>`);
  }

  res.cookie("lastAttendance", now.toString(), { maxAge: 3600000, httpOnly: true });

  const studentsFilePath = path.join(__dirname, "students.json");
  let students = [];
  if (fs.existsSync(studentsFilePath)) {
    try {
      const data = fs.readFileSync(studentsFilePath, "utf-8");
      students = JSON.parse(data);
    } catch (error) {
      console.error("Error reading students.json:", error);
    }
  }

  if (!students.find((student) => student.regNo === regNo)) {
    students.push({ name, regNo, course, semester, school_name });
    fs.writeFileSync(studentsFilePath, JSON.stringify(students, null, 2));
  }

  const today = new Date();
  const dateString = today.toISOString().split("T")[0];
  const timeString = today.toTimeString().split(" ")[0];

  // Save attendance to Excel
  const excelFilename = `${dateString}.xlsx`;
  const excelFilePath = path.join(__dirname, excelFilename);

  let workbook, worksheet;
  if (fs.existsSync(excelFilePath)) {
    workbook = XLSX.readFile(excelFilePath);
    worksheet = workbook.Sheets["Attendance"];
  } else {
    workbook = XLSX.utils.book_new();
    worksheet = XLSX.utils.json_to_sheet([]);
    XLSX.utils.book_append_sheet(workbook, worksheet, "Attendance");
  }

  const newEntry = {
    Name: name,
    "Registration Number": regNo,
    Course: course,
    Semester: semester,
    "School Name": school_name,
    Date: dateString,
    Time: timeString
  };

  const existingData = XLSX.utils.sheet_to_json(worksheet);
  existingData.push(newEntry);

  const newWorksheet = XLSX.utils.json_to_sheet(existingData);
  workbook.Sheets["Attendance"] = newWorksheet;

  XLSX.writeFile(workbook, excelFilePath);

  // Delete file after 2 hours
  if (!deletionScheduled[dateString]) {
    deletionScheduled[dateString] = true;
    setTimeout(() => {
      if (fs.existsSync(excelFilePath)) {
        fs.unlink(excelFilePath, (err) => {
          if (err) {
            console.error(`Error deleting ${excelFilename}:`, err);
          } else {
            console.log(`${excelFilename} has been deleted after 2 hours.`);
          }
        });
      }
    }, 2 * 60 * 60 * 1000);
  }

  // Thank You page
  res.send(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Attendance Marked</title>
      <link rel="stylesheet" href="style.css">
    </head>
    <body>
      <div class="thankyou-card">
        <h1>Thank You, ${name} 🎉</h1>
        <p>Your attendance has been marked successfully!</p>
        <a href="/" class="btn">⬅ Back to Student Login</a>
      </div>
    </body>
    </html>
  `);
});

// Admin login
app.post("/admin-login", (req, res) => {
  const { username, password } = req.body;

  if ((username === "Admin" || username === "Senior") && password === "ncc2025") {
    const today = new Date();
    const dateString = today.toISOString().split("T")[0];
    const excelFilename = `${dateString}.xlsx`;
    const excelFilePath = path.join(__dirname, excelFilename);

    if (fs.existsSync(excelFilePath)) {
      const workbook = XLSX.readFile(excelFilePath);
      const worksheet = workbook.Sheets["Attendance"];
      const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

      let tableHTML = "<table><thead><tr>";
      data[0].forEach((header) => {
        tableHTML += `<th>${header}</th>`;
      });
      tableHTML += "</tr></thead><tbody>";
      for (let i = 1; i < data.length; i++) {
        tableHTML += "<tr>";
        data[i].forEach((cell) => {
          tableHTML += `<td>${cell}</td>`;
        });
        tableHTML += "</tr>";
      }
      tableHTML += "</tbody></table>";

      res.send(`
        <h1>Today's Attendance Records</h1>
        <a href="/download" class="download-btn">Download Excel</a>
        ${tableHTML}
      `);
    } else {
      res.send("<h1>No attendance records for today.</h1>");
    }
  } else {
    res.send("<h1>Invalid Credentials</h1>");
  }
});

// Download route
app.get("/download", (req, res) => {
  const today = new Date();
  const dateString = today.toISOString().split("T")[0];
  const excelFilename = `${dateString}.xlsx`;
  const excelFilePath = path.join(__dirname, excelFilename);

  if (fs.existsSync(excelFilePath)) {
    res.download(excelFilePath, excelFilename);
  } else {
    res.send("<h1>No Attendance Data</h1>");
  }
});

app.listen(port, () => {
  console.log(`✅ Server running at http://localhost:${port}`);
});
