// create_users.js
// Usage: node create_users.js
// - reads cadets.csv (Reg No,Name,Course,Semester,Year in NCC,School)
// - creates users.json (regNo -> { ... , passwordHash })
// - writes public/qrcodes/<regNo>.png per cadet
// - writes cadet_credentials.csv (regNo,name,password) so you can distribute.

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const qrcode = require('qrcode');

const CADETS_CSV = path.join(__dirname, 'cadets.csv');
const USERS_JSON = path.join(__dirname, 'users.json');
const QRCODE_DIR = path.join(__dirname, 'public', 'qrcodes');
const CREDS_CSV = path.join(__dirname, 'cadet_credentials.csv');

if (!fs.existsSync(CADETS_CSV)) {
  console.error('Please create cadets.csv in project root with header: Reg No,Name,Course,Semester,Year in NCC,School');
  process.exit(1);
}

if (!fs.existsSync(QRCODE_DIR)) fs.mkdirSync(QRCODE_DIR, { recursive: true });

const csv = fs.readFileSync(CADETS_CSV, 'utf8').trim();
const lines = csv.split('\n').map(l => l.trim()).filter(Boolean);
const header = lines.shift().split(',').map(h => h.trim());
function idx(name) { return header.findIndex(h => h.toLowerCase().replace(/\s+/g,'') === name.toLowerCase().replace(/\s+/g,'')); }

// columns we expect
const REG_IDX = idx('RegNo') !== -1 ? idx('RegNo') : (idx('Reg No') !== -1 ? idx('Reg No') : 0);
const NAME_IDX = idx('Name') !== -1 ? idx('Name') : 1;
const COURSE_IDX = idx('Course') !== -1 ? idx('Course') : 2;
const SEM_IDX = idx('Semester') !== -1 ? idx('Semester') : 3;
const YEAR_IDX = idx('YearinNCC') !== -1 ? idx('YearinNCC') : (idx('Year in NCC') !== -1 ? idx('Year in NCC') : 4);
const SCHOOL_IDX = idx('School') !== -1 ? idx('School') : 5;

const users = {}; // regNo -> user object
const credsLines = [];
const randomPassword = () => Math.random().toString(36).slice(-8);

(async () => {
  for (const line of lines) {
    // naive CSV split — if you have commas inside fields use a CSV parser
    const parts = line.split(',').map(p => p.trim());
    const regNo = parts[REG_IDX];
    const name = parts[NAME_IDX] || '';
    const course = parts[COURSE_IDX] || '';
    const semester = parts[SEM_IDX] || '';
    const yearInNcc = parts[YEAR_IDX] || '';
    const school = parts[SCHOOL_IDX] || '';

    if (!regNo) continue;

    const password = randomPassword();
    const passwordHash = bcrypt.hashSync(password, 10);

    users[regNo] = {
      regNo,
      name,
      course,
      semester,
      yearInNcc,
      school,
      passwordHash
    };

    credsLines.push(`${regNo},${name},${password}`);

    // generate QR image containing the regNo (simple payload). Store as PNG.
    const qrPath = path.join(QRCODE_DIR, `${regNo}.png`);
    // QR payload can be just regNo or a JSON string; we use regNo (keeps size small)
    await qrcode.toFile(qrPath, regNo, { width: 300 });
    console.log(`Wrote QR: ${qrPath}`);
  }

  fs.writeFileSync(USERS_JSON, JSON.stringify(users, null, 2));
  fs.writeFileSync(CREDS_CSV, 'RegNo,Name,Password\n' + credsLines.join('\n'));

  console.log('Users written to', USERS_JSON);
  console.log('Credentials CSV written to', CREDS_CSV);
  console.log('QR codes stored in public/qrcodes/');
})();
