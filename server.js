require("dotenv").config({ quiet: true });
const express = require("express");
const path = require("path");
const bodyParser = require("body-parser");
const cookieParser = require("cookie-parser");
const QRCode = require("qrcode");
const bcrypt = require("bcryptjs");
const XLSX = require("xlsx");
const fs = require("fs");
const nodemailer = require("nodemailer");
const crypto = require("crypto");
const { parse: csvParse } = require("csv-parse/sync");
const {
  getCadetCredentials,
  getCadetProfile,
  getCadetProfileWithAttendance,
  getAllAttendance,
  markAttendance,
  getAbsentCadetsByDate,
  supabase,
  recordEventAttendance,
  getCadetEvents,
  getAllEventAttendance,
  getDetained,
  addCadet,
  updateCadet,
  deleteCadet,
  deleteCadetsBulk,
  bulkUpsertCadetsWithCredentials,
  createCadetCredentials,
  resetCadetPassword,
  deleteAttendanceRecord,
  bulkMarkAttendance,
  bulkRecordEventAttendance,
  updateCadetRank,
  createEvent,
  deleteEvent,
  recordCampAttendance,
  getCadetCamps,
  getAllCampAttendance,
  createCamp,
  deleteCamp,
  bulkRecordCampAttendance,
  getAllTables,
  getSessionDateRange
} = require("./supabase");

const {
  getCoordinators,
  findCoordinator,
  isCoordinatorIdentifier,
  ensureCoordinatorCredentials,
  verifyCoordinatorLogin,
} = require("./coordinators");

const {
  ensureSemesterAutoPromotions,
  getSemesterPromotionStatus,
  getCurrentAcademicSession,
  getAvailableSessions,
  getContinuingAttendanceMap,
  attachContinuingAttendance,
  getIstDateInfo,
} = require("./semesterPromotion");

const app = express();
const PORT = process.env.PORT || 3000;
const MARK_SYMBOL = "P";
const DEFAULT_ADMIN_PASS_HASH = "$2a$10$G3NiEhAGeKknnSxL2SKwjO9Q9D.wMrfBIwgo6I1/CG70rGAo5h2jO";
const ADMIN_PASSWORD_AUDIT_ACTION = "admin_password_update";
let cachedAdminPassHash = process.env.ADMIN_PASS_HASH || null;

const COOKIE_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");

function signCookieValue(rawValue) {
  const value = String(rawValue);
  const sig = crypto.createHmac("sha256", COOKIE_SECRET).update(value).digest("hex").slice(0, 32);
  return `${value}.${sig}`;
}

function getVerifiedCookie(req, cookieName) {
  const raw = req?.cookies?.[cookieName];
  if (!raw || typeof raw !== "string") return null;
  const dotIdx = raw.lastIndexOf(".");
  if (dotIdx <= 0) return null;
  const value = raw.slice(0, dotIdx);
  const sig = raw.slice(dotIdx + 1);
  const expected = crypto.createHmac("sha256", COOKIE_SECRET).update(value).digest("hex").slice(0, 32);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  return crypto.timingSafeEqual(sigBuf, expBuf) ? value : null;
}

function isAdminAuthenticated(req) {
  return getVerifiedCookie(req, "admin") === "1";
}

function getCoordinatorUsername(req) {
  return getVerifiedCookie(req, "coordinator");
}

function getCadetRegNoCookie(req) {
  return getVerifiedCookie(req, "cadet_reg_no");
}

function getAuthCookieOptions() {
  return {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    maxAge: 30 * 24 * 60 * 60 * 1000,
  };
}

async function getEffectiveAdminPassHash() {
  if (process.env.ADMIN_PASS_HASH) return process.env.ADMIN_PASS_HASH;
  if (cachedAdminPassHash) return cachedAdminPassHash;
  try {
    const { data, error } = await supabase
      .from("audit_logs")
      .select("metadata")
      .eq("action", ADMIN_PASSWORD_AUDIT_ACTION)
      .eq("target_reg_no", "admin")
      .order("created_at", { ascending: false })
      .limit(1);
    if (!error && data && data[0]?.metadata?.passwordHash) {
      cachedAdminPassHash = data[0].metadata.passwordHash;
      return cachedAdminPassHash;
    }
  } catch (err) {
    console.warn("[Auth] Could not query persisted admin password hash:", err.message || err);
  }
  return DEFAULT_ADMIN_PASS_HASH;
}

const ALLOWED_ORIGINS = new Set([
  'capacitor://localhost',
  'http://localhost',
  'http://127.0.0.1',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    const normalizedOrigin = origin.replace(/\/$/, '');
    const allowed = ALLOWED_ORIGINS.has(normalizedOrigin) ||
      normalizedOrigin.startsWith('http://localhost:') ||
      normalizedOrigin.startsWith('http://127.0.0.1:');

    if (allowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
  }

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  next();
});

const CUSTOM_EXPORT_COLUMNS = {
  regimental_number: 'Regimental No',
  rank: 'Rank',
  name: 'Name',
  father_name: 'Father Name',
  mother_name: 'Mother Name',
  address: 'Residential Address',
  date_of_birth: 'D.O.B',
  bank_account_number: 'Bank Acct No',
  ifsc_code: 'IFSC Code',
  blood_group: 'Blood Gp',
  mobile_number: 'Mob No',
  email_address: 'Email Address',
  parents_mobile: 'Parents Mob',
  aadhar_number: 'Aadhar No',
  reg_no: 'URN (Reg No)',
  course: 'Course',
  school: 'School',
  sem: 'Sem',
  year_in_ncc: 'Year in NCC',
  team: 'Team',
  is_2ic: '2IC',
  prev_year1_attendance: '1st Yr Att',
  prev_year2_attendance: '2nd Yr Att',
  photo_url: 'Photo URL',
};

app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));
app.use(bodyParser.json({ limit: '10mb' }));
app.use(cookieParser());
// Serve static client only in production (prevents dev server and backend both serving the page)
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, "client", "dist")));
}

app.post("/api/cadet/login", async (req, res) => {
  try {
    const { regNo, password, session = getCurrentAcademicSession() } = req.body;
    const { data: userCred, error: credError } = await getCadetCredentials(regNo);
    if (credError || !userCred) return res.status(401).json({ error: "Invalid user" });

    const validPassword = await bcrypt.compare(password, userCred.passwordhash);
    if (!validPassword) return res.status(401).json({ error: "Invalid password" });

    const payload = await buildCadetSessionPayload(regNo, session);
    if (!payload) return res.status(404).json({ error: "Cadet profile not found" });

    res.cookie("cadet_reg_no", signCookieValue(String(regNo)), getAuthCookieOptions());

    res.json({
      success: true,
      cadet: payload.cadet,
      qrDataUrl: payload.qrDataUrl,
    });
  } catch (err) {
    console.error("API cadet login error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

async function buildCadetSessionPayload(regNo, session = getCurrentAcademicSession()) {
  const { data: cadetDetails, error: cdError } = await getCadetProfileWithAttendance(regNo, session);
  if (cdError || !cadetDetails) return null;

  const qrPayload = JSON.stringify({ regNo, name: cadetDetails.name });
  const qrDataUrl = await QRCode.toDataURL(qrPayload);

  const isShortAttendance = cadetDetails.total_days > 0 && cadetDetails.attendance && parseFloat(cadetDetails.attendance) < 75;

  const { data: cadetEvents } = await getCadetEvents(regNo);
  const { data: cadetCamps } = await getCadetCamps(regNo);

  let schoolCadetOverview = null;
  if (cadetDetails.rank && cadetDetails.rank !== 'CDT') {
    const hasAllTeamScope = cadetDetails.rank === 'SUO';
    const scopeTeam = hasAllTeamScope ? "" : (cadetDetails.team || "");

    const { data: teamCadets, error: teamError } = await getAllAttendance("", "", scopeTeam, session);
    const { data: teamEvents, error: teamEventsError } = await getAllEventAttendance();
    const { data: teamCamps, error: teamCampsError } = await getAllCampAttendance();

    if (!teamError && !teamEventsError && !teamCampsError) {
      const eventMap = new Map();
      (teamEvents || [])
        .filter(item => hasAllTeamScope || item.team === cadetDetails.team)
        .forEach(item => {
          const key = String(item.reg_no);
          if (!eventMap.has(key)) eventMap.set(key, []);
          eventMap.get(key).push(item.event_name);
        });

      const campMap = new Map();
      (teamCamps || [])
        .filter(item => hasAllTeamScope || item.team === cadetDetails.team)
        .forEach(item => {
          const key = String(item.reg_no);
          if (!campMap.has(key)) campMap.set(key, []);
          campMap.get(key).push(item.camp_name);
        });

      schoolCadetOverview = {
        rank: cadetDetails.rank,
        is2ic: Boolean(cadetDetails.is_2ic),
        team: hasAllTeamScope ? 'All Teams' : cadetDetails.team,
        scope: hasAllTeamScope ? 'all-teams' : 'own-team',
        cadets: (teamCadets || []).map(cadet => ({
          reg_no: cadet.reg_no,
          name: cadet.name,
          mobile_number: cadet.mobile_number || '',
          mobile: cadet.mobile_number || '',
          school: cadet.school,
          team: cadet.team || '',
          course: cadet.course,
          year_in_ncc: cadet.year_in_ncc,
          attendance: cadet.attendance,
          events: [...new Set(eventMap.get(String(cadet.reg_no)) || [])],
          camps: [...new Set(campMap.get(String(cadet.reg_no)) || [])],
        })),
      };
    }
  }

  return {
    cadet: {
      ...cadetDetails,
      shortAttendance: isShortAttendance,
      events: cadetEvents || [],
      camps: cadetCamps || [],
      rank_scope: schoolCadetOverview,
    },
    qrDataUrl,
  };
}

app.post("/api/cadet/logout", (req, res) => {
  res.clearCookie("cadet_reg_no", { path: "/" });
  res.json({ success: true });
});

// ==========================================
// CADET FORGOT PASSWORD (REG NO + EMAIL + DOB VERIFICATION)
// ==========================================

const OTP_AUDIT_ACTION = "password_reset_otp";
const FORGOT_PASSWORD_WINDOW_MS = 15 * 60 * 1000;
const FORGOT_PASSWORD_MAX_ATTEMPTS = 10;
const forgotPasswordAttempts = new Map();

function normalizeDobToYyyyMmDd(rawDob) {
  const value = String(rawDob || "").trim();
  if (!value) return "";

  // ISO timestamp or YYYY-MM-DD
  const isoMatch = value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  // DD-MM-YYYY, DD/MM/YYYY, DD.MM.YYYY (with MM-DD-YYYY disambiguation if month > 12)
  const dmyMatch = value.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmyMatch) {
    const p1 = Number.parseInt(dmyMatch[1], 10);
    const p2 = Number.parseInt(dmyMatch[2], 10);
    const year = dmyMatch[3];
    const [day, month] = (p1 <= 12 && p2 > 12) ? [p2, p1] : [p1, p2];
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // Excel serial date fallback (e.g. "38852")
  if (/^\d{5}$/.test(value)) {
    const serial = Number.parseInt(value, 10);
    const utcMs = Date.UTC(1899, 11, 30) + serial * 86400 * 1000;
    const dt = new Date(utcMs);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toISOString().slice(0, 10);
    }
  }

  return value.toLowerCase();
}

function createPasswordResetToken(regNo) {
  const payload = Buffer.from(
    JSON.stringify({
      regNo: String(regNo),
      exp: Date.now() + 10 * 60 * 1000, // 10 minutes
    })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", COOKIE_SECRET)
    .update(`pwreset:${payload}`)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function verifyPasswordResetToken(token, expectedRegNo) {
  if (!token || typeof token !== "string") return false;
  const dotIdx = token.lastIndexOf(".");
  if (dotIdx <= 0) return false;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac("sha256", COOKIE_SECRET)
    .update(`pwreset:${payload}`)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return parsed && String(parsed.regNo) === String(expectedRegNo) && Number(parsed.exp) >= Date.now();
  } catch (_) {
    return false;
  }
}

// Verify cadet identity (Reg No + Registered Email + Date of Birth)
app.post("/api/cadet/forgot-password/verify", async (req, res) => {
  try {
    const { regNo, email, dob } = req.body || {};
    const cleanRegNo = String(regNo || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanDob = normalizeDobToYyyyMmDd(dob);

    if (!cleanRegNo || !cleanEmail || !cleanDob) {
      return res.status(400).json({
        error: "Please enter your registration number, registered email address, and date of birth."
      });
    }

    const now = Date.now();
    const attemptKey = cleanRegNo.toLowerCase();
    const attemptEntry = forgotPasswordAttempts.get(attemptKey);
    if (attemptEntry && now - attemptEntry.firstAt < FORGOT_PASSWORD_WINDOW_MS) {
      if (attemptEntry.count >= FORGOT_PASSWORD_MAX_ATTEMPTS) {
        return res.status(429).json({
          error: "Too many failed verification attempts. Please wait 15 minutes or contact the NCC office."
        });
      }
    } else if (attemptEntry) {
      forgotPasswordAttempts.delete(attemptKey);
    }

    const { data: cadet, error: cadetErr } = await supabase
      .from("cadets")
      .select("reg_no, name, email_address, date_of_birth")
      .eq("reg_no", cleanRegNo)
      .maybeSingle();

    if (cadetErr) {
      console.error("[Forgot Password] Supabase query error:", cadetErr);
      return res.status(500).json({ error: "Error looking up cadet records." });
    }

    if (!cadet) {
      return res.status(404).json({
        error: `Registration number "${cleanRegNo}" was not found in the cadet database. Please verify your registration number or contact the NCC office.`
      });
    }

    const dbEmail = String(cadet.email_address || "").trim().toLowerCase();
    const dbDob = normalizeDobToYyyyMmDd(cadet.date_of_birth);

    if (!dbEmail || !dbDob) {
      return res.status(400).json({
        error: `Your registered email or date of birth is missing in the NCC database for Cadet ${cadet.name || cleanRegNo}. Please contact the NCC Office (B Block, Ground Floor) to update your profile.`
      });
    }

    if (cleanEmail !== dbEmail || cleanDob !== dbDob) {
      const prev = forgotPasswordAttempts.get(attemptKey);
      if (prev && now - prev.firstAt < FORGOT_PASSWORD_WINDOW_MS) {
        prev.count += 1;
      } else {
        forgotPasswordAttempts.set(attemptKey, { count: 1, firstAt: now });
      }
      return res.status(401).json({
        error: "The entered Registration Number, Registered Email, or Date of Birth does not match our records. Please check your details and try again."
      });
    }

    forgotPasswordAttempts.delete(attemptKey);
    const resetToken = createPasswordResetToken(cadet.reg_no);

    res.json({
      success: true,
      message: "Details verified. You can now create a new password.",
      resetToken,
      cadetName: cadet.name || "Cadet"
    });
  } catch (err) {
    console.error("[Forgot Password Verify] Unexpected error:", err);
    res.status(500).json({ error: "Internal server error while verifying details." });
  }
});

// Create new password after identity verification
app.post("/api/cadet/forgot-password/reset", async (req, res) => {
  try {
    const { regNo, resetToken, newPassword } = req.body || {};
    const cleanRegNo = String(regNo || "").trim();
    const cleanPass = String(newPassword || "");

    if (!cleanRegNo || !resetToken || !cleanPass) {
      return res.status(400).json({ error: "Verification session and new password are required." });
    }

    if (cleanPass.length < 6) {
      return res.status(400).json({ error: "New password must be at least 6 characters long." });
    }

    if (!verifyPasswordResetToken(resetToken, cleanRegNo)) {
      return res.status(401).json({
        error: "Verification expired or invalid. Please re-enter your details to verify again."
      });
    }

    await resetCadetPassword(cleanRegNo, cleanPass);

    try {
      await writeAuditLog(req, {
        action: 'reset_password_self',
        table_name: 'credentials',
        target_reg_no: cleanRegNo,
        details: `Cadet ${cleanRegNo} self-reset their password using Reg No, Email & DOB verification`,
        metadata: { reg_no: cleanRegNo }
      });
    } catch (_) {}

    res.json({
      success: true,
      message: "Password reset successfully! You can now log in with your new password."
    });
  } catch (err) {
    console.error("[Forgot Password Reset] Unexpected error:", err);
    res.status(500).json({ error: err.message || "Failed to reset password." });
  }
});

app.post("/api/admin/login", async (req, res) => {
  try {
    const { username, password } = req.body;
    if ((username || "").trim().toLowerCase() !== "admin") {
      return res.status(401).json({ success: false, error: "Invalid admin credentials" });
    }
    const adminHash = await getEffectiveAdminPassHash();
    const validPassword = await bcrypt.compare(password, adminHash);
    if (!validPassword) {
      return res.status(401).json({ success: false, error: "Invalid admin credentials" });
    }
    res.cookie("admin", signCookieValue("1"), getAuthCookieOptions());
    res.json({ success: true });
  } catch (err) {
    console.error("Admin login error:", err);
    res.status(500).json({ success: false, error: "Internal server error" });
  }
});

app.post("/api/admin/change-password", authenticateAdmin, async (req, res) => {
  try {
    const { currentPassword = "", newPassword = "" } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: "Current password and new password are required." });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ error: "New password must be at least 6 characters long." });
    }
    const adminHash = await getEffectiveAdminPassHash();
    const validCurrent = await bcrypt.compare(currentPassword, adminHash);
    if (!validCurrent) {
      return res.status(401).json({ error: "Current admin password is incorrect." });
    }
    const nextHash = await bcrypt.hash(String(newPassword), 10);
    const { error: insertErr } = await supabase.from("audit_logs").insert({
      actor_role: "admin",
      actor_id: "admin",
      action: ADMIN_PASSWORD_AUDIT_ACTION,
      table_name: "system",
      target_reg_no: "admin",
      details: "Admin password updated via System Configuration",
      metadata: { passwordHash: nextHash },
    });
    if (insertErr) {
      return res.status(500).json({ error: `Failed to save admin password: ${insertErr.message}` });
    }
    cachedAdminPassHash = nextHash;
    res.json({ success: true, message: "Admin password updated successfully." });
  } catch (err) {
    console.error("Change admin password error:", err);
    res.status(500).json({ error: err.message || "Failed to update admin password" });
  }
});

app.post("/api/admin/logout", (req, res) => {
  res.clearCookie("admin", { path: "/" });
  res.json({ success: true });
});

app.post("/api/coordinator/login", async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ success: false, error: "Username and password required" });
    }
    const result = await verifyCoordinatorLogin(username, password, supabase);
    if (!result.success) {
      return res.status(401).json({ success: false, error: result.error });
    }
    const coord = result.coordinator;
    res.cookie("coordinator", signCookieValue(coord.username), getAuthCookieOptions());
    res.json({
      success: true,
      coordinator: {
        username: coord.username,
        school: coord.school,
        department: coord.department,
        shortCode: coord.shortCode,
      },
    });
  } catch (err) {
    console.error("Coordinator login error:", err);
    res.status(500).json({ success: false, error: "Internal server error" });
  }
});

app.post("/api/coordinator/logout", (req, res) => {
  res.clearCookie("coordinator", { path: "/" });
  res.json({ success: true });
});

app.get("/api/session", async (req, res) => {
  if (isAdminAuthenticated(req)) {
    return res.json({ authenticated: true, role: "admin" });
  }

  const coordUsername = getCoordinatorUsername(req);
  if (coordUsername) {
    const coord = findCoordinator(coordUsername);
    if (coord) {
      return res.json({
        authenticated: true,
        role: "coordinator",
        coordinator: {
          username: coord.username,
          school: coord.school,
          department: coord.department,
          shortCode: coord.shortCode,
        },
      });
    }
  }

  const regNo = getCadetRegNoCookie(req);
  if (regNo) {
    try {
      const payload = await buildCadetSessionPayload(regNo);
      if (payload) {
        return res.json({
          authenticated: true,
          role: "cadet",
          cadet: payload.cadet,
          qrDataUrl: payload.qrDataUrl,
        });
      }
    } catch (err) {
      console.error("Session cadet load error:", err);
    }
    return res.json({ authenticated: true, role: "cadet" });
  }

  return res.json({ authenticated: false, role: null });
});

app.get("/api/sessions", async (req, res) => {
  ensureSemesterAutoPromotions({ supabase }).catch(err => {
    console.error("[Semester Auto-Promotion] Background check error:", err.message || err);
  });
  const { currentSession, sessions } = getAvailableSessions();
  let currentClassCount = 0;
  try {
    const range = getSessionDateRange(currentSession);
    if (range) {
      const { data: dateRows } = await supabase
        .from("attendance_records")
        .select("date")
        .gte("date", range.start)
        .lte("date", range.end);
      currentClassCount = new Set((dateRows || []).map(r => r.date).filter(Boolean)).size;
    }
  } catch (err) {
    console.warn("[Sessions] Class count lookup warning:", err.message || err);
  }
  res.json({
    success: true,
    currentSession,
    currentClassCount,
    sessions,
  });
});

app.get("/api/admin/semester-promotion/status", authenticateAdmin, async (req, res) => {
  try {
    await ensureSemesterAutoPromotions({ supabase });
    const status = await getSemesterPromotionStatus(supabase);
    const { error: dbErr } = await supabase.from("cadets").select("reg_no").limit(1);
    res.json({
      success: true,
      ...status,
      health: {
        smtpConfigured: Boolean(process.env.SMTP_USER && process.env.SMTP_PASS),
        smtpUser: process.env.SMTP_USER || "",
        serviceRoleConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
        databaseConnected: !dbErr,
        currentSession: getCurrentAcademicSession(),
      },
    });
  } catch (err) {
    console.error("Semester promotion status error:", err);
    res.status(500).json({ error: err.message || "Failed to load semester promotion status" });
  }
});

app.get("/api/admin/ranks", authenticateAdmin, async (req, res) => {
  try {
    const { session = getCurrentAcademicSession() } = req.query;
    const { data, error } = await getAllAttendance("", "", "", session);
    if (error) return res.status(500).json({ error: error.message });
    res.json({
      data: (data || []).map(row => ({
        ...row,
        rank: row.rank || 'CDT',
        is_2ic: Boolean(row.is_2ic),
        team: row.team || '',
      })),
    });
  } catch (err) {
    console.error("Rank list fetch error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.put("/api/admin/ranks/:regNo", authenticateAdmin, async (req, res) => {
  try {
    const { regNo } = req.params;
    const { rank = "", is2ic = false, team = '' } = req.body || {};

    const result = await updateCadetRank(regNo, rank, is2ic, team);
    await writeAuditLog(req, {
      action: 'update',
      table_name: 'cadets',
      target_reg_no: regNo,
      details: `Updated rank=${rank || 'CDT'}, is_2ic=${Boolean(is2ic)}, team=${team || ''}`,
      metadata: { rank, is2ic: Boolean(is2ic), team },
    });
    res.json({
      success: true,
      message: `Rank updated for ${regNo}`,
      warning: result.warning || null,
    });
  } catch (err) {
    console.error("Rank update error:", err);
    res.status(500).json({ error: err.message || "Internal server error" });
  }
});

function authenticateAdmin(req, res, next) {
  if (!isAdminAuthenticated(req)) {
    return res.status(403).json({ error: "Admin access required" });
  }
  next();
}

function authenticateCoordinator(req, res, next) {
  const coordUser = getCoordinatorUsername(req);
  if (!coordUser) {
    return res.status(401).json({ error: "Coordinator access required" });
  }
  const coord = findCoordinator(coordUser);
  if (!coord) {
    return res.status(401).json({ error: "Invalid coordinator session" });
  }
  req.coordinator = coord;
  next();
}

function parseMissingColumnName(error) {
  const message = String(error?.message || '');
  const match = message.match(/'([^']+)' column/);
  return match ? match[1] : null;
}

async function writeAuditLog(req, payload) {
  const adminAuthed = isAdminAuthenticated(req);
  const coordUser = getCoordinatorUsername(req);
  const cadetReg = getCadetRegNoCookie(req);
  const actorRole = adminAuthed
    ? 'admin'
    : (coordUser ? 'coordinator' : (cadetReg ? 'cadet' : 'system'));
  const actorId = adminAuthed
    ? 'admin'
    : (coordUser ? coordUser : (cadetReg || null));

  const activePayload = {
    actor_role: actorRole,
    actor_id: actorId,
    action: payload.action,
    table_name: payload.table_name,
    target_reg_no: payload.target_reg_no ? String(payload.target_reg_no) : null,
    details: payload.details || null,
    metadata: payload.metadata || null,
  };

  while (Object.keys(activePayload).length > 0) {
    const { error } = await supabase.from('audit_logs').insert(activePayload);
    if (!error) return;

    if (error.code === 'PGRST204') {
      const missingColumn = parseMissingColumnName(error);
      if (missingColumn && Object.prototype.hasOwnProperty.call(activePayload, missingColumn)) {
        delete activePayload[missingColumn];
        continue;
      }
    }

    const message = String(error.message || '');
    if (message.includes('audit_logs') || message.includes('relation') || message.includes('does not exist')) {
      return;
    }

    console.warn('[Audit Log] Failed to write log:', message);
    return;
  }
}

app.get("/api/coordinator/cadets", authenticateCoordinator, async (req, res) => {
  try {
    const { year_in_ncc = "", session = getCurrentAcademicSession() } = req.query;
    const school = req.coordinator.school;
    const { data, error } = await getAllAttendance(year_in_ncc, school, "", session);
    if (error) {
      return res.status(500).json({ success: false, error: error.message });
    }

    const formattedCadets = (data || []).map((c) => ({
      reg_no: c.reg_no,
      name: c.name || '',
      rank: c.rank || 'CDT',
      photo_url: c.photo_url || '',
      father_name: c.father_name || '',
      mother_name: c.mother_name || '',
      mobile_number: c.mobile_number || '',
      parents_mobile: c.parents_mobile || '',
      sem: c.sem || '',
      course: c.course || '',
      year_in_ncc: c.year_in_ncc || '',
      school: c.school || school,
      sd_sw: c.sd_sw || '',
      regimental_number: c.regimental_number || '',
      blood_group: c.blood_group || '',
      date_of_birth: c.date_of_birth || '',
      address: c.address || '',
      attendance: c.attendance || '0%',
      total_days: c.total_days || 0,
      present_days: c.present_days || 0,
      absent_days: c.absent_days || 0,
    }));

    res.json({
      success: true,
      coordinator: {
        username: req.coordinator.username,
        school: req.coordinator.school,
        department: req.coordinator.department,
        shortCode: req.coordinator.shortCode,
      },
      cadets: formattedCadets,
    });
  } catch (err) {
    console.error("Coordinator cadets fetch error:", err);
    res.status(500).json({ success: false, error: "Internal server error" });
  }
});

async function getCoordinatorTodayPresentCadets(school) {
  const today = getIstDateInfo().dateStr;
  const { data: presentRecords, error: recError } = await supabase
    .from("attendance_records")
    .select("reg_no")
    .eq("date", today)
    .eq("status", "P");

  if (recError) throw recError;

  const presentRegNos = [...new Set((presentRecords || []).map((r) => String(r.reg_no || '').trim()).filter(Boolean))];
  if (presentRegNos.length === 0) {
    return { date: today, school, cadets: [] };
  }

  const { data: deptCadets, error: cadetError } = await supabase
    .from("cadets")
    .select("reg_no, regimental_number, rank, name, course, sem, year_in_ncc, school, mobile_number")
    .eq("school", school)
    .in("reg_no", presentRegNos);

  if (cadetError) throw cadetError;

  const sorted = (deptCadets || []).slice().sort((a, b) => {
    const yrCompare = String(a.year_in_ncc || '').localeCompare(String(b.year_in_ncc || ''));
    if (yrCompare !== 0) return yrCompare;
    const nameCompare = String(a.name || '').localeCompare(String(b.name || ''));
    if (nameCompare !== 0) return nameCompare;
    return String(a.reg_no || '').localeCompare(String(b.reg_no || ''));
  });

  return { date: today, school, cadets: sorted };
}

app.get("/api/coordinator/today-attendance", authenticateCoordinator, async (req, res) => {
  try {
    const { date, school, cadets } = await getCoordinatorTodayPresentCadets(req.coordinator.school);
    const hasClassToday = cadets.length > 0;
    res.json({
      success: true,
      hasClassToday,
      date,
      school,
      count: cadets.length,
      cadets,
      message: hasClassToday ? `${cadets.length} present cadet(s) today` : "No class today",
    });
  } catch (err) {
    console.error("Coordinator today attendance fetch error:", err);
    res.status(500).json({ success: false, error: "Internal server error" });
  }
});

app.get("/api/coordinator/today-attendance/download", authenticateCoordinator, async (req, res) => {
  try {
    const { date, school, cadets } = await getCoordinatorTodayPresentCadets(req.coordinator.school);
    if (cadets.length === 0) {
      return res.status(404).json({
        success: false,
        hasClassToday: false,
        date,
        message: "No class today",
      });
    }

    const headers = [
      "Sr. No.",
      "Reg No",
      "Regimental No",
      "Rank",
      "Name",
      "Course",
      "Sem",
      "Year in NCC",
      "Mobile Number",
      "School",
      "Date",
    ];

    const rows = cadets.map((c, idx) => [
      idx + 1,
      c.reg_no || "",
      c.regimental_number || "",
      c.rank || "CDT",
      c.name || "",
      c.course || "",
      c.sem || "",
      c.year_in_ncc || "",
      c.mobile_number || "",
      c.school || school,
      date,
    ]);

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    XLSX.utils.book_append_sheet(wb, ws, `Present_${date}`);
    const buffer = XLSX.write(wb, { bookType: "xlsx", type: "buffer" });

    const safeCode = String(req.coordinator.shortCode || "department").replace(/[^a-zA-Z0-9_-]/g, "");
    const fileName = `${safeCode}_today_present_${date}.xlsx`;

    await writeAuditLog(req, {
      action: "export",
      table_name: "attendance_records",
      details: `Coordinator ${req.coordinator.username} downloaded today's present cadets (${cadets.length}) for ${school} on ${date}`,
      metadata: { date, school, count: cadets.length },
    });

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.send(buffer);
  } catch (err) {
    console.error("Coordinator today attendance download error:", err);
    res.status(500).json({ success: false, error: "Internal server error" });
  }
});

app.get("/api/admin/coordinators", authenticateAdmin, async (req, res) => {
  try {
    const coords = getCoordinators();
    const { data: allCadets } = await supabase.from("cadets").select("school");
    const counts = {};
    (allCadets || []).forEach((c) => {
      const s = c.school || '';
      counts[s] = (counts[s] || 0) + 1;
    });

    const result = coords.map((c) => ({
      ...c,
      cadetCount: counts[c.school] || 0,
    }));

    res.json({ success: true, coordinators: result });
  } catch (err) {
    console.error("Admin coordinators fetch error:", err);
    res.status(500).json({ success: false, error: "Internal server error" });
  }
});

app.post("/api/admin/coordinators/reset-password", authenticateAdmin, async (req, res) => {
  try {
    const { username, newPassword } = req.body || {};
    if (!username || !newPassword) {
      return res.status(400).json({ success: false, error: "Username and new password required" });
    }
    const coord = findCoordinator(username);
    if (!coord) {
      return res.status(404).json({ success: false, error: "Coordinator not found" });
    }
    const salt = await bcrypt.genSalt(10);
    const passwordhash = await bcrypt.hash(newPassword, salt);
    const { error } = await supabase
      .from("credentials")
      .upsert({ reg_no: coord.username, passwordhash }, { onConflict: "reg_no" });

    if (error) {
      return res.status(500).json({ success: false, error: error.message });
    }

    await writeAuditLog(req, {
      action: "update",
      table_name: "credentials",
      target_reg_no: coord.username,
      details: `Password reset for department coordinator ${coord.username} (${coord.school})`,
    });

    res.json({ success: true, message: `Password reset successfully for ${coord.username}` });
  } catch (err) {
    console.error("Admin coordinator password reset error:", err);
    res.status(500).json({ success: false, error: "Internal server error" });
  }
});

app.get("/api/admin/attendance", authenticateAdmin, async (req, res) => {
  try {
    const { year_in_ncc = "", school = "", team = "", session = getCurrentAcademicSession() } = req.query;
    const { data, error } = await getAllAttendance(year_in_ncc, school, team, session);
    if (error) return res.status(500).json({ error: error.message });
    res.json({ data });
  } catch (err) {
    console.error("Admin attendance error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.get("/api/admin/event-attendance", authenticateAdmin, async (req, res) => {
  try {
    const { data, error } = await getAllEventAttendance();
    if (error) return res.status(500).json({ error: error.message });
    res.json({ data });
  } catch (err) {
    console.error("Admin event attendance error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.get("/api/admin/camp-attendance", authenticateAdmin, async (req, res) => {
  try {
    const { data, error } = await getAllCampAttendance();
    if (error) return res.status(500).json({ error: error.message });
    res.json({ data });
  } catch (err) {
    console.error("Admin camp attendance error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.get("/api/admin/detained", authenticateAdmin, async (req, res) => {
  try {
    const yearFilter = req.query.year_in_ncc || "";
    const schoolFilter = req.query.school || "";
    const session = req.query.session || getCurrentAcademicSession();
    const { data, error } = await getDetained(yearFilter, schoolFilter, session);
    if (error) return res.status(500).json({ error: error.message });
    res.json({ data });
  } catch (err) {
    console.error("Admin detained error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

async function resolveAccessContext(req) {
  if (isAdminAuthenticated(req)) {
    return {
      isAdmin: true,
      is2ic: false,
      hasAllSchoolScope: true,
      school: '',
      regNo: null,
    };
  }

  const cadetRegNo = getCadetRegNoCookie(req);
  if (!cadetRegNo) {
    return null;
  }

  try {
    const { data: cadetProfile, error } = await getCadetProfile(cadetRegNo);
    if (error || !cadetProfile) return null;

    const is2ic = Boolean(cadetProfile.is_2ic);
    if (!is2ic) return null;

    const rank = String(cadetProfile.rank || '').toUpperCase();
    return {
      isAdmin: false,
      is2ic: true,
      hasAllSchoolScope: rank === 'SUO',
      school: cadetProfile.school || '',
      regNo: String(cadetRegNo),
    };
  } catch (err) {
    console.error('Access context resolution failed:', err);
    return null;
  }
}

async function ensureMarkingAccess(req, res) {
  const accessContext = await resolveAccessContext(req);
  if (!accessContext || (!accessContext.isAdmin && !accessContext.is2ic)) {
    res.status(403).json({ success: false, message: 'Not authorized' });
    return null;
  }
  return accessContext;
}

async function ensureExportAccess(req, res) {
  const accessContext = await resolveAccessContext(req);
  if (!accessContext || (!accessContext.isAdmin && !accessContext.is2ic)) {
    res.status(403).send('Not authorized');
    return null;
  }
  return accessContext;
}

app.post('/mark-event-attendance', async (req, res) => {
  const accessContext = await ensureMarkingAccess(req, res);
  if (!accessContext) return;

  const { regNo, eventName } = req.body;

  if (!regNo || !eventName) {
    return res.status(400).json({ success: false, message: 'regNo and eventName are required' });
  }

  try {
    const msg = await recordEventAttendance(regNo, eventName.trim());
    res.json({ success: true, message: msg });
  } catch (error) {
    console.error("Mark event attendance error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

app.post('/mark-camp-attendance', async (req, res) => {
  const accessContext = await ensureMarkingAccess(req, res);
  if (!accessContext) return;

  const { regNo, campName } = req.body;

  if (!regNo || !campName) {
    return res.status(400).json({ success: false, message: 'regNo and campName are required' });
  }

  try {
    const msg = await recordCampAttendance(regNo, campName.trim());
    res.json({ success: true, message: msg });
  } catch (error) {
    console.error("Mark camp attendance error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get("/export-excel", async (req, res) => {
  try {
    const accessContext = await ensureExportAccess(req, res);
    if (!accessContext) return;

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
    const accessContext = await ensureExportAccess(req, res);
    if (!accessContext) return;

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

app.get("/export-event-attendance-excel", async (req, res) => {
  try {
    const accessContext = await ensureExportAccess(req, res);
    if (!accessContext) return;

    const eventName = (req.query.event_name || "").trim();
    const yearFilter = (req.query.year_in_ncc || "").trim();
    const schoolFilter = (req.query.school || "").trim();

    if (!eventName) return res.status(400).send("event_name query parameter required");

    const { data: eventRecords, error: eventError } = await supabase
      .from("event_attendance")
      .select("reg_no, event_name")
      .eq("event_name", eventName);

    if (eventError) throw eventError;
    if (!eventRecords || eventRecords.length === 0) {
      return res.status(404).send("No attendance records found for selected event");
    }

    const eventRegNos = [...new Set(eventRecords.map(row => row.reg_no))];

    let cadetQuery = supabase
      .from("cadets")
      .select("reg_no, name, course, sem, school, year_in_ncc")
      .in("reg_no", eventRegNos);

    if (yearFilter) {
      cadetQuery = cadetQuery.eq("year_in_ncc", yearFilter);
    }
    if (schoolFilter) {
      cadetQuery = cadetQuery.eq("school", schoolFilter);
    }

    const { data: cadets, error: cadetsError } = await cadetQuery;
    if (cadetsError) throw cadetsError;

    if (!cadets || cadets.length === 0) {
      return res.status(404).send("No cadets found for selected event and filters");
    }

    cadets.sort((a, b) => a.school.localeCompare(b.school));

    const headers = ["Event", "Reg No", "Name", "Course", "Sem", "School", "Year in NCC"];
    const rows = cadets.map(cadet => [
      eventName,
      cadet.reg_no,
      cadet.name,
      cadet.course,
      cadet.sem,
      cadet.school,
      cadet.year_in_ncc,
    ]);

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const safeSheetName = `Event_${eventName}`.slice(0, 31);
    XLSX.utils.book_append_sheet(wb, ws, safeSheetName);

    const safeEventName = eventName.replace(/[^a-zA-Z0-9_-]/g, "_");
    const suffix = yearFilter ? `_${yearFilter}` : "";
    const fileName = `event_attendance_${safeEventName}${suffix}.xlsx`;
    const filePath = path.join(__dirname, fileName);

    XLSX.writeFile(wb, filePath);

    res.download(filePath, fileName, err => {
      if (err) console.error("Download error:", err);
      fs.unlink(filePath, () => {});
    });
  } catch (err) {
    console.error("Export event attendance excel error:", err);
    res.status(500).send("Internal server error");
  }
});

app.get("/export-camp-attendance-excel", async (req, res) => {
  try {
    const accessContext = await ensureExportAccess(req, res);
    if (!accessContext) return;

    const campName = (req.query.camp_name || "").trim();
    const yearFilter = (req.query.year_in_ncc || "").trim();
    const schoolFilter = (req.query.school || "").trim();

    if (!campName) return res.status(400).send("camp_name query parameter required");

    const { data: campRecords, error: campError } = await supabase
      .from("camp_attendance")
      .select("reg_no, camp_name")
      .eq("camp_name", campName);

    if (campError) throw campError;
    if (!campRecords || campRecords.length === 0) {
      return res.status(404).send("No attendance records found for selected camp");
    }

    const campRegNos = [...new Set(campRecords.map(row => row.reg_no))];

    let cadetQuery = supabase
      .from("cadets")
      .select("reg_no, name, course, sem, school, year_in_ncc")
      .in("reg_no", campRegNos);

    if (yearFilter) {
      cadetQuery = cadetQuery.eq("year_in_ncc", yearFilter);
    }
    if (schoolFilter) {
      cadetQuery = cadetQuery.eq("school", schoolFilter);
    }

    const { data: cadets, error: cadetsError } = await cadetQuery;
    if (cadetsError) throw cadetsError;

    if (!cadets || cadets.length === 0) {
      return res.status(404).send("No cadets found for selected camp and filters");
    }

    cadets.sort((a, b) => a.school.localeCompare(b.school));

    const headers = ["Camp", "Reg No", "Name", "Course", "Sem", "School", "Year in NCC"];
    const rows = cadets.map(cadet => [
      campName,
      cadet.reg_no,
      cadet.name,
      cadet.course,
      cadet.sem,
      cadet.school,
      cadet.year_in_ncc,
    ]);

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const safeSheetName = `Camp_${campName}`.slice(0, 31);
    XLSX.utils.book_append_sheet(wb, ws, safeSheetName);

    const safeCampName = campName.replace(/[^a-zA-Z0-9_-]/g, "_");
    const suffix = yearFilter ? `_${yearFilter}` : "";
    const fileName = `camp_attendance_${safeCampName}${suffix}.xlsx`;
    const filePath = path.join(__dirname, fileName);

    XLSX.writeFile(wb, filePath);

    res.download(filePath, fileName, err => {
      if (err) console.error("Download error:", err);
      fs.unlink(filePath, () => {});
    });
  } catch (err) {
    console.error("Export camp attendance excel error:", err);
    res.status(500).send("Internal server error");
  }
});

app.post("/api/admin/export-custom-cadets-excel", authenticateAdmin, async (req, res) => {
  try {
    const { regNos = [], columns = [], years = [] } = req.body || {};

    if (!Array.isArray(regNos) || regNos.length === 0) {
      return res.status(400).json({ error: "At least one cadet must be selected" });
    }

    if (!Array.isArray(columns) || columns.length === 0) {
      return res.status(400).json({ error: "At least one column must be selected" });
    }

    const unknownColumns = columns.filter(column => !Object.prototype.hasOwnProperty.call(CUSTOM_EXPORT_COLUMNS, column));
    if (unknownColumns.length > 0) {
      return res.status(400).json({ error: `Unsupported column(s): ${unknownColumns.join(', ')}` });
    }

    const orderedRegNos = [...new Set(regNos.map(value => String(value).trim()).filter(Boolean))];
    if (orderedRegNos.length === 0) {
      return res.status(400).json({ error: "At least one cadet must be selected" });
    }

    const { data: cadets, error } = await supabase
      .from('cadets')
      .select('*')
      .in('reg_no', orderedRegNos);

    if (error) throw error;

    if (!cadets || cadets.length === 0) {
      return res.status(404).json({ error: 'No cadets found for the selected registration numbers' });
    }

    const cadetMap = new Map(cadets.map(cadet => [String(cadet.reg_no), cadet]));
    const rows = orderedRegNos
      .map(regNo => cadetMap.get(String(regNo)))
      .filter(Boolean);

    if (rows.length === 0) {
      return res.status(404).json({ error: 'No matching cadets found to export' });
    }

    rows.sort((a, b) => {
      const schoolCompare = String(a.school || '').localeCompare(String(b.school || ''));
      if (schoolCompare !== 0) return schoolCompare;
      return String(a.reg_no || '').localeCompare(String(b.reg_no || ''));
    });

    const continuingMap = (columns.includes('prev_year1_attendance') || columns.includes('prev_year2_attendance'))
      ? await getContinuingAttendanceMap(supabase)
      : null;

    const headers = columns.map(column => CUSTOM_EXPORT_COLUMNS[column]);
    const dataArray = [headers, ...rows.map(cadet => {
      const enriched = continuingMap ? { ...cadet, ...attachContinuingAttendance(cadet, continuingMap) } : cadet;
      return columns.map(column => {
        const value = enriched[column];
        if (column === 'is_2ic') return value ? 'Yes' : 'No';
        return value == null ? '' : String(value);
      });
    })];

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(dataArray);
    XLSX.utils.book_append_sheet(wb, ws, 'Custom Export');

    const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
    const fileName = `custom_cadet_export_${new Date().toISOString().slice(0, 10)}.xlsx`;

    await writeAuditLog(req, {
      action: 'export',
      table_name: 'cadets',
      details: `Exported ${rows.length} cadets with columns: ${columns.join(', ')}`,
      metadata: { regNos: orderedRegNos, columns, years: Array.isArray(years) ? years : [] },
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(buffer);
  } catch (err) {
    console.error('Custom export error:', err);
    res.status(500).json({ error: err.message || 'Internal server error' });
  }
});

app.get("/api/admin/download-archive-2025-26", (req, res) => {
  if (!isAdminAuthenticated(req)) return res.status(403).send("Not authorized");
  const filePath = path.join(__dirname, "archives", "session_2025_26_attendance_archive.xlsx");
  if (!fs.existsSync(filePath)) return res.status(404).send("Archive not found");
  res.download(filePath, "session_2025_26_attendance_archive.xlsx");
});

app.post("/mark-attendance", async (req, res) => {
  const accessContext = await ensureMarkingAccess(req, res);
  if (!accessContext) return;

  try {
    const regNo = req.body.regNo;
    const today = new Date().toISOString().split("T")[0];
    const actorId = accessContext.isAdmin ? 'admin' : (accessContext.regNo || '2ic');
    const msg = await markAttendance(regNo, today, MARK_SYMBOL, 'qr', actorId);
    res.json({ success: true, message: msg });
  } catch (err) {
    console.error("Mark attendance error:", err);
    res.json({ success: false, message: err.message });
  }
});

app.post('/mark-attendance-date', async (req, res) => {
  const accessContext = await ensureMarkingAccess(req, res);
  if (!accessContext) return;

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

app.get("/api/admin/dashboard", authenticateAdmin, async (req, res) => {
  try {
    const tablesData = await getAllTables();
    res.json({ success: true, data: tablesData });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/admin/logs", authenticateAdmin, async (req, res) => {
  try {
    const parsedLimit = Number.parseInt(String(req.query.limit || '100'), 10);
    const limit = Number.isNaN(parsedLimit) ? 100 : Math.min(Math.max(parsedLimit, 1), 500);

    const { data: auditRows, error: auditError } = await supabase
      .from('audit_logs')
      .select('id, created_at, table_name, action, target_reg_no, details, actor_role, actor_id')
      .neq('action', OTP_AUDIT_ACTION)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (!auditError && Array.isArray(auditRows)) {
      const mapped = auditRows.map((row, index) => ({
        id: row.id || `audit-${index}`,
        timestamp: row.created_at || null,
        table_name: row.table_name || '-',
        action: row.action || '-',
        actor: `${row.actor_role || 'system'}${row.actor_id ? ` (${row.actor_id})` : ''}`,
        reg_no: row.target_reg_no || '-',
        details: row.details || `${row.actor_role || 'system'} updated record`,
      }));
      return res.json({ success: true, data: mapped });
    }

    const { data: attendanceRows, error: attendanceError } = await supabase
      .from("attendance_records")
      .select("reg_no, date, status")
      .order("date", { ascending: false })
      .limit(limit);

    if (attendanceError) throw attendanceError;

    let eventRows = [];
    let eventError = null;

    ({ data: eventRows, error: eventError } = await supabase
      .from("event_attendance")
      .select("reg_no, event_name, created_at")
      .order("created_at", { ascending: false })
      .limit(limit));

    if (eventError) {
      const message = String(eventError.message || '');
      if (message.includes('created_at')) {
        const fallback = await supabase
          .from("event_attendance")
          .select("reg_no, event_name")
          .limit(limit);
        eventRows = fallback.data || [];
        eventError = fallback.error;
      }
    }

    if (eventError) throw eventError;

    let campRows = [];
    let campError = null;

    ({ data: campRows, error: campError } = await supabase
      .from("camp_attendance")
      .select("reg_no, camp_name, created_at")
      .order("created_at", { ascending: false })
      .limit(limit));

    if (campError) {
      const message = String(campError.message || '');
      if (message.includes('created_at')) {
        const fallback = await supabase
          .from("camp_attendance")
          .select("reg_no, camp_name")
          .limit(limit);
        campRows = fallback.data || [];
        campError = fallback.error;
      }
    }

    if (campError) throw campError;

    const attendanceLogs = (attendanceRows || []).map((row, index) => ({
      id: `attendance-${row.reg_no}-${row.date}-${index}`,
      timestamp: row.date ? `${row.date}T00:00:00.000Z` : null,
      table_name: 'attendance_records',
      action: 'upsert',
      actor: 'system',
      reg_no: row.reg_no,
      details: `Status set to ${row.status || '-'}`,
    }));

    const eventLogs = (eventRows || []).map((row, index) => ({
      id: `event-${row.reg_no}-${row.event_name}-${index}`,
      timestamp: row.created_at || null,
      table_name: 'event_attendance',
      action: 'upsert',
      actor: 'system',
      reg_no: row.reg_no,
      details: `Event attendance set for ${row.event_name || '-'}`,
    }));

    const campLogs = (campRows || []).map((row, index) => ({
      id: `camp-${row.reg_no}-${row.camp_name}-${index}`,
      timestamp: row.created_at || null,
      table_name: 'camp_attendance',
      action: 'upsert',
      actor: 'system',
      reg_no: row.reg_no,
      details: `Camp attendance set for ${row.camp_name || '-'}`,
    }));

    const logs = [...attendanceLogs, ...eventLogs, ...campLogs]
      .sort((a, b) => {
        const aTime = a.timestamp ? new Date(a.timestamp).getTime() : 0;
        const bTime = b.timestamp ? new Date(b.timestamp).getTime() : 0;
        return bTime - aTime;
      })
      .slice(0, limit);

    res.json({ success: true, data: logs });
  } catch (error) {
    console.error("Admin logs fetch error:", error);
    res.status(500).json({ error: error.message || 'Failed to fetch logs' });
  }
});

app.post("/api/admin/cadets", authenticateAdmin, async (req, res) => {
  try {
    const cadetData = req.body;
    
    if (!cadetData.reg_no || !cadetData.name) {
      return res.status(400).json({ error: "Registration number and name are required" });
    }
    
    const result = await addCadet(cadetData);
    
    if (cadetData.password) {
      await createCadetCredentials(cadetData.reg_no, cadetData.password);
    }

    await writeAuditLog(req, {
      action: 'insert',
      table_name: 'cadets',
      target_reg_no: cadetData.reg_no,
      details: `Created cadet ${cadetData.name || cadetData.reg_no}`,
    });
    
    res.json({ success: true, data: result.data });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create cadet credentials
app.post("/api/admin/create-credentials", authenticateAdmin, async (req, res) => {
  try {
    const { regNo, password } = req.body;
    
    if (!regNo || !password) {
      return res.status(400).json({ error: "Registration number and password are required" });
    }
    
    await createCadetCredentials(regNo, password);
    await writeAuditLog(req, {
      action: 'upsert',
      table_name: 'credentials',
      target_reg_no: regNo,
      details: `Created/updated credentials for ${regNo}`,
    });
    res.json({ success: true, message: `Credentials created for cadet ${regNo}` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put("/api/admin/cadets/:regNo", authenticateAdmin, async (req, res) => {
  try {
    const { regNo } = req.params;
    const updateData = req.body;
    
    const result = await updateCadet(regNo, updateData);
    await writeAuditLog(req, {
      action: 'update',
      table_name: 'cadets',
      target_reg_no: regNo,
      details: `Updated cadet profile for ${regNo}`,
      metadata: { fields: Object.keys(updateData || {}) },
    });
    res.json({ success: true, data: result.data });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete("/api/admin/cadets/:regNo", authenticateAdmin, async (req, res) => {
  try {
    const { regNo } = req.params;
    const result = await deleteCadet(regNo);
    await writeAuditLog(req, {
      action: 'delete',
      table_name: 'cadets',
      target_reg_no: regNo,
      details: `Deleted cadet ${regNo}`,
    });
    res.json({
      success: true,
      message: `Cadet ${regNo} deleted successfully`,
      warning: result.warning || null,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/admin/cadets/bulk-delete", authenticateAdmin, async (req, res) => {
  try {
    const { regNos = [], year_in_ncc = '' } = req.body || {};
    let targets = Array.isArray(regNos) ? regNos.map(r => String(r || '').trim()).filter(Boolean) : [];
    if (targets.length === 0 && year_in_ncc) {
      const { data: rows, error } = await supabase
        .from('cadets')
        .select('reg_no')
        .eq('year_in_ncc', String(year_in_ncc).trim());
      if (error) throw error;
      targets = (rows || []).map(r => r.reg_no);
    }
    if (targets.length === 0) {
      return res.json({ success: true, deletedCount: 0, message: 'No matching cadets found.' });
    }
    const result = await deleteCadetsBulk(targets);
    await writeAuditLog(req, {
      action: 'delete',
      table_name: 'cadets',
      details: `Bulk deleted ${result.deletedCount} cadets${year_in_ncc ? ` (${year_in_ncc})` : ''}`,
      metadata: { count: result.deletedCount, year_in_ncc: year_in_ncc || null },
    });
    res.json({
      success: true,
      deletedCount: result.deletedCount,
      warning: result.warning || null,
      message: `Deleted ${result.deletedCount} cadets successfully.`,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

function getEmailTransporter(configOverride = {}) {
  const service = (configOverride.service || process.env.SMTP_SERVICE || '').trim().toLowerCase();
  const host = (configOverride.host || process.env.SMTP_HOST || '').trim();
  const port = parseInt(configOverride.port || process.env.SMTP_PORT || '587', 10);
  const secure = configOverride.secure !== undefined ? Boolean(configOverride.secure) : (port === 465);
  const user = (configOverride.user || process.env.SMTP_USER || '').trim();
  const pass = (configOverride.pass || process.env.SMTP_PASS || '').trim();

  if (!user || !pass) {
    throw new Error("SMTP credentials missing. Please enter your email and App Password / Password.");
  }

  // Gmail configuration
  if (service === 'gmail' || (!host && user.toLowerCase().endsWith('@gmail.com'))) {
    return nodemailer.createTransport({
      service: 'gmail',
      auth: { user, pass }
    });
  }

  // Outlook / Office 365 configuration
  if (service === 'outlook' || service === 'office365' || (!host && (user.toLowerCase().endsWith('@outlook.com') || user.toLowerCase().endsWith('@hotmail.com')))) {
    return nodemailer.createTransport({
      host: 'smtp-mail.outlook.com',
      port: 587,
      secure: false,
      auth: { user, pass },
      tls: { ciphers: 'SSLv3' }
    });
  }

  // Custom SMTP configuration
  return nodemailer.createTransport({
    host: host || 'smtp.gmail.com',
    port: port || 587,
    secure: secure,
    auth: { user, pass },
    tls: { rejectUnauthorized: false }
  });
}

function getPortalLoginUrl(req) {
  if (process.env.PORTAL_URL) {
    return process.env.PORTAL_URL.trim();
  }
  const host = req?.get?.('host');
  if (host) {
    return `${req.protocol || 'https'}://${host}/login`;
  }
  return 'https://ctncc.onrender.com/login';
}

function generateCredentialEmailHtml({ name, reg_no, password, customNote = '', portalUrl = 'https://ctncc.onrender.com/login' }) {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>CT University NCC Portal Credentials</title>
</head>
<body style="margin: 0; padding: 20px; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0">
    <tr>
      <td align="center">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; background: #ffffff; border-radius: 14px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 16px rgba(0,0,0,0.06);">
          
          <!-- Header -->
          <tr>
            <td style="background: linear-gradient(135deg, #1e3a8a 0%, #1f5eff 100%); padding: 30px 24px; text-align: center; color: #ffffff;">
              <h1 style="margin: 0; font-size: 22px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase;">
                CT UNIVERSITY &mdash; NCC
              </h1>
              <p style="margin: 6px 0 0; font-size: 14px; font-weight: 500; opacity: 0.95;">
                Unity and Discipline &bull; 1 PB AIR SQN NCC
              </p>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding: 32px 28px; color: #1e293b; font-size: 15px; line-height: 1.6;">
              <p style="margin: 0 0 16px; font-size: 17px; font-weight: 600; color: #0f172a;">
                Dear Cadet ${name || 'Cadet'},
              </p>
              <p style="margin: 0 0 20px; color: #334155;">
                Welcome to the <strong>CT University NCC Cadet Portal</strong>. Your official portal account has been set up. Below are your login credentials:
              </p>

              <!-- Credentials Box -->
              <div style="background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 10px; padding: 20px 24px; margin: 24px 0;">
                <table width="100%" border="0" cellspacing="0" cellpadding="0">
                  <tr>
                    <td style="padding-bottom: 4px; font-size: 12px; color: #64748b; text-transform: uppercase; font-weight: 700; letter-spacing: 0.05em;">
                      Portal URL
                    </td>
                  </tr>
                  <tr>
                    <td style="padding-bottom: 16px; font-size: 15px;">
                      <a href="${portalUrl}" style="color: #1f5eff; font-weight: 600; text-decoration: none;">${portalUrl}</a>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding-bottom: 4px; font-size: 12px; color: #64748b; text-transform: uppercase; font-weight: 700; letter-spacing: 0.05em;">
                      Registration Number (Login ID)
                    </td>
                  </tr>
                  <tr>
                    <td style="padding-bottom: 16px; font-size: 18px; font-weight: 700; color: #0f172a; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;">
                      ${reg_no}
                    </td>
                  </tr>
                  <tr>
                    <td style="padding-bottom: 4px; font-size: 12px; color: #64748b; text-transform: uppercase; font-weight: 700; letter-spacing: 0.05em;">
                      Initial Password
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <span style="display: inline-block; font-size: 18px; font-weight: 700; color: #1e3a8a; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; background: #e0e7ff; padding: 4px 14px; border-radius: 6px; border: 1px solid #c7d2fe; letter-spacing: 0.06em;">
                        ${password}
                      </span>
                    </td>
                  </tr>
                </table>
              </div>

              ${customNote ? `<div style="background: #fef9c3; border-left: 4px solid #ca8a04; padding: 12px 16px; margin: 18px 0; border-radius: 4px; font-size: 14px; color: #854d0e;"><strong>Note:</strong> ${customNote}</div>` : ''}

              <!-- Action Button -->
              <div style="text-align: center; margin: 28px 0;">
                <a href="${portalUrl}" style="background: linear-gradient(180deg, #1f5eff, #184bd1); color: #ffffff; padding: 13px 32px; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 15px; display: inline-block; box-shadow: 0 4px 12px rgba(31,94,255,0.25);">
                  Log In to Cadet Portal &rarr;
                </a>
              </div>

              <div style="background: #f1f5f9; border-radius: 8px; padding: 14px 18px; font-size: 13px; color: #475569; margin-top: 20px;">
                <strong>What you can do on your portal:</strong>
                <ul style="margin: 6px 0 0; padding-left: 20px;">
                  <li>Check your parade and classroom attendance percentage</li>
                  <li>View your camp and event participation history</li>
                  <li>Access and display your personalized Cadet QR code</li>
                  <li>View your profile and unit rank announcements</li>
                </ul>
              </div>

              <p style="margin: 24px 0 0; font-size: 13px; color: #64748b;">
                <em>🔒 Security notice: Please keep your password safe. Do not share your login credentials with anyone.</em>
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background: #f8fafc; padding: 18px 24px; text-align: center; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; line-height: 1.5;">
              CT University NCC Unit &bull; Ferozepur Road, Sidhwan Bet, Ludhiana, Punjab 142024<br>
              This is an automated system notification. For any queries, contact your ANO / NCC Senior.
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}

// Get email preview list from cadet_credentials_list.csv merged with DB emails
app.get("/api/admin/credentials/email-list", authenticateAdmin, async (req, res) => {
  try {
    const csvPath = path.join(__dirname, "cadet_credentials_list.csv");
    if (!fs.existsSync(csvPath)) {
      return res.status(404).json({ error: "cadet_credentials_list.csv not found on server" });
    }

    const fileContent = fs.readFileSync(csvPath, "utf8");
    const records = csvParse(fileContent, { columns: true, skip_empty_lines: true, trim: true });

    // Fetch all cadets to match emails
    const { data: allCadets, error: dbError } = await supabase
      .from("cadets")
      .select("reg_no, name, email_address, course, year_in_ncc, school, mobile_number");

    if (dbError) {
      console.error("Supabase fetch cadets error:", dbError);
    }

    const cadetMap = new Map((allCadets || []).map(c => [String(c.reg_no).trim(), c]));

    const list = records.map(row => {
      const regNo = String(row['Registration Number'] || row.reg_no || '').trim();
      const dbCadet = cadetMap.get(regNo);

      const email = (dbCadet?.email_address || row.email || row.email_address || '').trim();
      const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

      return {
        reg_no: regNo,
        name: (dbCadet?.name || row.Name || row.name || '').trim(),
        course: (dbCadet?.course || row.Course || row.course || '').trim(),
        year_in_ncc: (dbCadet?.year_in_ncc || row['Year in NCC'] || row.year_in_ncc || '').trim(),
        school: dbCadet?.school || '',
        mobile_number: dbCadet?.mobile_number || '',
        password: (row['Initial Password'] || row.password || '').trim(),
        email: email,
        isValidEmail: isValidEmail,
      };
    });

    const smtpConfigured = Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
    const defaultService = (process.env.SMTP_SERVICE || (process.env.SMTP_USER?.toLowerCase().includes('@gmail.com') ? 'gmail' : (process.env.SMTP_USER?.toLowerCase().includes('@outlook.com') ? 'outlook' : 'gmail'))).toLowerCase();

    res.json({
      success: true,
      total: list.length,
      cadets: list,
      smtpStatus: {
        configured: smtpConfigured,
        user: process.env.SMTP_USER || '',
        service: defaultService,
        host: process.env.SMTP_HOST || '',
        port: process.env.SMTP_PORT || '587',
        from: process.env.SMTP_FROM || process.env.SMTP_USER || '',
      }
    });
  } catch (error) {
    console.error("Credentials email list error:", error);
    res.status(500).json({ error: error.message });
  }
});

// Send test email
app.post("/api/admin/credentials/send-test-email", authenticateAdmin, async (req, res) => {
  try {
    const { testEmail, smtpConfig } = req.body;
    if (!testEmail) {
      return res.status(400).json({ error: "Test recipient email address is required" });
    }

    const transporter = getEmailTransporter(smtpConfig);
    const sender = (smtpConfig?.from || smtpConfig?.user || process.env.SMTP_FROM || process.env.SMTP_USER || 'noreply@ctuniversity.in').trim();

    const portalUrl = getPortalLoginUrl(req);
    const testHtml = generateCredentialEmailHtml({
      name: "Cadet Test User",
      reg_no: "TEST001",
      password: "SamplePassword#123",
      customNote: "This is a TEST EMAIL to verify that your email dispatcher is working properly.",
      portalUrl,
    });

    const mailOptions = {
      from: `"CT University NCC" <${sender}>`,
      to: testEmail.trim(),
      subject: "TEST: CT University NCC Portal Login Credentials",
      html: testHtml,
      text: `Dear Cadet Test User,\n\nYour portal account credentials:\nPortal URL: ${portalUrl}\nRegistration Number: TEST001\nPassword: SamplePassword#123\n\nThis is a test email sent from CT NCC Admin Portal.`
    };

    await transporter.sendMail(mailOptions);

    await writeAuditLog(req, {
      action: 'email_test',
      table_name: 'credentials',
      details: `Sent test credential email to ${testEmail}`,
    });

    res.json({ success: true, message: `Test email sent successfully to ${testEmail}` });
  } catch (error) {
    console.error("Send test email error:", error);
    res.status(500).json({ error: error.message || "Failed to send test email" });
  }
});

// Send batch emails to selected cadets
app.post("/api/admin/credentials/send-batch-emails", authenticateAdmin, async (req, res) => {
  try {
    const { recipients = [], smtpConfig = {}, customSubject = "", customNote = "" } = req.body;

    if (!Array.isArray(recipients) || recipients.length === 0) {
      return res.status(400).json({ error: "Recipients list cannot be empty" });
    }

    const transporter = getEmailTransporter(smtpConfig);
    
    // Verify connection before starting batch
    try {
      await transporter.verify();
    } catch (verifyErr) {
      console.error("Transporter verify failed:", verifyErr);
      return res.status(400).json({ error: `SMTP Authentication failed: ${verifyErr.message}. Please check your email and App Password.` });
    }

    const sender = (smtpConfig?.from || smtpConfig?.user || process.env.SMTP_FROM || process.env.SMTP_USER || 'noreply@ctuniversity.in').trim();
    const subject = (customSubject || "CT University NCC Portal - Your Login Credentials").trim();

    const results = [];
    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < recipients.length; i++) {
      const cadet = recipients[i];
      const email = String(cadet.email || '').trim();

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        failCount++;
        results.push({
          reg_no: cadet.reg_no,
          name: cadet.name,
          email: email,
          success: false,
          error: "Invalid or missing email address"
        });
        continue;
      }

      const portalUrl = getPortalLoginUrl(req);
      const html = generateCredentialEmailHtml({
        name: cadet.name,
        reg_no: cadet.reg_no,
        password: cadet.password,
        customNote: customNote,
        portalUrl,
      });

      const textFallback = `Dear Cadet ${cadet.name || ''},\n\nWelcome to CT University NCC Portal.\n\nPortal URL: ${portalUrl}\nRegistration Number: ${cadet.reg_no}\nPassword: ${cadet.password}\n\nPlease keep your credentials safe.\n\nCT University NCC Unit`;

      try {
        await transporter.sendMail({
          from: `"CT University NCC" <${sender}>`,
          to: email,
          subject: subject,
          html: html,
          text: textFallback,
        });

        successCount++;
        results.push({
          reg_no: cadet.reg_no,
          name: cadet.name,
          email: email,
          success: true,
          error: null
        });
      } catch (sendErr) {
        console.error(`Failed to send email to ${cadet.reg_no} (${email}):`, sendErr.message);
        failCount++;
        results.push({
          reg_no: cadet.reg_no,
          name: cadet.name,
          email: email,
          success: false,
          error: sendErr.message
        });
      }

      // Small throttle pause (300ms) between emails to avoid spam filters and rate limits
      if (i < recipients.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 300));
      }
    }

    await writeAuditLog(req, {
      action: 'email_batch',
      table_name: 'credentials',
      details: `Batch sent credential emails: ${successCount} successful, ${failCount} failed out of ${recipients.length}`,
      metadata: { total: recipients.length, successCount, failCount }
    });

    res.json({
      success: true,
      total: recipients.length,
      sent: successCount,
      failed: failCount,
      results: results
    });
  } catch (error) {
    console.error("Batch send email error:", error);
    res.status(500).json({ error: error.message || "Failed to process batch emails" });
  }
});

// Update cadet email in Supabase directly
app.post("/api/admin/credentials/update-cadet-email", authenticateAdmin, async (req, res) => {
  try {
    const { reg_no, email } = req.body;
    if (!reg_no || !email) {
      return res.status(400).json({ error: "Registration number and email are required" });
    }

    const cleanEmail = String(email).trim();
    const { error } = await supabase
      .from("cadets")
      .update({ email_address: cleanEmail })
      .eq("reg_no", String(reg_no));

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    await writeAuditLog(req, {
      action: 'update',
      table_name: 'cadets',
      target_reg_no: reg_no,
      details: `Updated email address to ${cleanEmail} for ${reg_no}`,
      metadata: { reg_no, email: cleanEmail }
    });

    res.json({ success: true, message: `Email updated for cadet ${reg_no}` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

function mapImportedRowToCadet(rawRow = {}) {
  const norm = {};
  for (const [k, v] of Object.entries(rawRow)) {
    const key = String(k || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    norm[key] = v == null ? "" : String(v).trim();
  }
  const pick = (...keys) => {
    for (const k of keys) {
      if (norm[k]) return norm[k];
    }
    return "";
  };
  return {
    reg_no: pick("regno", "urn", "urnregno", "registrationnumber", "registrationno"),
    name: pick("name", "fullname", "cadetname"),
    course: pick("course", "branch"),
    sem: pick("sem", "semester"),
    year_in_ncc: pick("yearinncc", "year", "nccyear") || "1st",
    school: pick("school", "department", "dept"),
    sd_sw: pick("sdsw", "wing"),
    regimental_number: pick("regimentalno", "regimentalnumber", "regtno"),
    father_name: pick("fathername", "father"),
    mother_name: pick("mothername", "mother"),
    address: pick("residentialaddress", "address"),
    date_of_birth: pick("dob", "dateofbirth"),
    bank_account_number: pick("bankacctno", "bankaccountnumber", "bankac", "bankaccount"),
    ifsc_code: pick("ifsccode", "ifsc"),
    blood_group: pick("bloodgp", "bloodgroup", "blood"),
    mobile_number: pick("mobno", "mobilenumber", "mobile", "phone"),
    email_address: pick("emailaddress", "email"),
    parents_mobile: pick("parentsmob", "parentsmobile", "parentmobile"),
    aadhar_number: pick("aadharno", "aadharnumber", "aadhaarnumber", "aadhar"),
    photo_url: pick("photourl", "photo"),
    password: pick("password", "initialpassword"),
  };
}

app.get("/api/admin/cadets/import-template", authenticateAdmin, (req, res) => {
  const headers = [
    'Regimental No', 'Rank', 'Name', 'Father Name', 'Mother Name',
    'Residential Address', 'D.O.B', 'Bank Acct No', 'IFSC Code', 'Blood Gp',
    'Mob No', 'Email Address', 'Parents Mob', 'Aadhar No', 'URN (Reg No)',
    'Course', 'School', 'Sem', 'Year in NCC', 'Password',
  ];
  const sampleRow = [
    'PB/26/SDA/123456', 'CDT', 'Sample Cadet', 'Father Name', 'Mother Name',
    'Ludhiana, Punjab', '2006-05-15', '123456789012', 'SBIN0001234', 'B+',
    '9876543210', 'cadet@example.com', '9876543211', '123456789012', '72610001',
    'B.Tech CSE', 'School of Engineering and Technology', '1st', '1st', '',
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headers, sampleRow]);
  XLSX.utils.book_append_sheet(wb, ws, 'Cadet Import Template');
  const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="cadet_import_template.xlsx"');
  res.send(buffer);
});

app.post("/api/admin/cadets/bulk-import", authenticateAdmin, async (req, res) => {
  try {
    const { fileName = "", fileBase64 = "", rows = null } = req.body || {};
    let rawRows = Array.isArray(rows) ? rows : [];

    if (rawRows.length === 0 && fileBase64) {
      const buffer = Buffer.from(String(fileBase64), "base64");
      if (String(fileName).toLowerCase().endsWith(".csv")) {
        rawRows = csvParse(buffer.toString("utf8"), { columns: true, skip_empty_lines: true, trim: true });
      } else {
        const wb = XLSX.read(buffer, { type: "buffer" });
        const firstSheet = wb.SheetNames[0];
        if (!firstSheet) return res.status(400).json({ error: "Uploaded spreadsheet has no sheets." });
        rawRows = XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: "" });
      }
    }

    if (!Array.isArray(rawRows) || rawRows.length === 0) {
      return res.status(400).json({ error: "No cadet rows found in uploaded file." });
    }

    const mappedRows = rawRows.map(mapImportedRowToCadet);
    const result = await bulkUpsertCadetsWithCredentials(mappedRows);

    await writeAuditLog(req, {
      action: "bulk_import",
      table_name: "cadets",
      details: `Bulk imported ${result.imported} cadets (${result.credentialsCreated} credentials created, ${result.skipped} skipped)`,
      metadata: { ...result, fileName: fileName || null },
    });

    res.json({ success: true, ...result });
  } catch (error) {
    console.error("Bulk import error:", error);
    res.status(500).json({ error: error.message || "Bulk import failed" });
  }
});

app.post("/api/admin/attendance/manual", authenticateAdmin, async (req, res) => {
  try {
    const { regNo, date, status } = req.body;
    
    if (!regNo || !date || !status) {
      return res.status(400).json({ error: "regNo, date, and status are required" });
    }
    
    const result = await markAttendance(regNo, date, status);
    res.json({ success: true, message: result });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete("/api/admin/attendance", authenticateAdmin, async (req, res) => {
  try {
    const { regNo, date } = req.body;
    
    if (!regNo || !date) {
      return res.status(400).json({ error: "regNo and date are required" });
    }
    
    await deleteAttendanceRecord(regNo, date);
    res.json({ success: true, message: `Attendance record deleted for ${regNo} on ${date}` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/admin/attendance/bulk", authenticateAdmin, async (req, res) => {
  try {
    const { attendanceData } = req.body;
    
    if (!attendanceData || !Array.isArray(attendanceData)) {
      return res.status(400).json({ error: "attendanceData array is required" });
    }
    
    const result = await bulkMarkAttendance(attendanceData);
    res.json({ success: true, message: `${attendanceData.length} records updated` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/admin/event-attendance/bulk", authenticateAdmin, async (req, res) => {
  try {
    const { eventAttendanceData } = req.body;

    if (!eventAttendanceData || !Array.isArray(eventAttendanceData)) {
      return res.status(400).json({ error: "eventAttendanceData array is required" });
    }

    // Ensure event_name provided for every record
    const missing = eventAttendanceData.find(r => !r.regNo || !r.eventName);
    if (missing) {
      return res.status(400).json({ error: "regNo and eventName are required for each record" });
    }

    await bulkRecordEventAttendance(eventAttendanceData);
    res.json({ success: true, message: `${eventAttendanceData.length} event records updated` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/admin/camp-attendance/bulk", authenticateAdmin, async (req, res) => {
  try {
    const { campAttendanceData } = req.body;

    if (!campAttendanceData || !Array.isArray(campAttendanceData)) {
      return res.status(400).json({ error: "campAttendanceData array is required" });
    }

    // Ensure camp_name provided for every record
    const missing = campAttendanceData.find(r => !r.regNo || !r.campName);
    if (missing) {
      return res.status(400).json({ error: "regNo and campName are required for each record" });
    }

    await bulkRecordCampAttendance(campAttendanceData);
    res.json({ success: true, message: `${campAttendanceData.length} camp records updated` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/admin/events", authenticateAdmin, async (req, res) => {
  try {
    const eventData = req.body;
    
    if (!eventData.name || !eventData.date) {
      return res.status(400).json({ error: "Event name and date are required" });
    }
    
    const result = await createEvent(eventData);
    res.json({ success: true, data: result.data });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/admin/camps", authenticateAdmin, async (req, res) => {
  try {
    const campData = req.body;
    
    if (!campData.name || !campData.fromDate || !campData.toDate) {
      return res.status(400).json({ error: "Camp name, starting date, and ending date are required" });
    }
    
    const result = await createCamp(campData);
    res.json({ success: true, data: result.data });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete("/api/admin/events/:eventName", authenticateAdmin, async (req, res) => {
  try {
    const { eventName } = req.params;
    
    await deleteEvent(eventName);
    res.json({ success: true, message: `Event '${eventName}' deleted` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete("/api/admin/camps/:campName", authenticateAdmin, async (req, res) => {
  try {
    const { campName } = req.params;
    
    await deleteCamp(campName);
    res.json({ success: true, message: `Camp '${campName}' deleted` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/admin/config", authenticateAdmin, async (req, res) => {
  try {
    // You could store configuration in a separate table
    // This is just a placeholder for configuration endpoints
    res.json({ success: true, message: "Configuration updated" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// In production serve the client app for unknown routes
if (process.env.NODE_ENV === 'production') {
  app.get("*", (req, res) => {
    res.sendFile(path.join(__dirname, "client", "dist", "index.html"));
  });
}

async function logCadetSchemaWarnings() {
  try {
    const { error } = await supabase
      .from("cadets")
      .select("reg_no, rank, is_2ic")
      .limit(1);

    if (!error) return;

    const message = String(error.message || "");
    if (message.includes("rank") || message.includes("is_2ic") || message.includes("column")) {
      console.warn("[Schema Warning] 'cadets' table should include 'rank' and 'is_2ic' columns for full admin/rank features.");
    }
  } catch (err) {
    console.warn("[Schema Warning] Could not verify cadet schema:", err.message || err);
  }
}

app.listen(PORT, () => {
  console.log(`Server running on ${PORT}`);
  logCadetSchemaWarnings();
  ensureCoordinatorCredentials(supabase).catch(err => {
    console.error("[Startup] Coordinator credentials check failed:", err.message);
  });
  ensureSemesterAutoPromotions({ supabase }).catch(err => {
    console.error("[Startup] Semester auto-promotion check failed:", err.message);
  });
  setInterval(() => {
    ensureSemesterAutoPromotions({ supabase }).catch(err => {
      console.error("[Scheduler] Semester auto-promotion check failed:", err.message);
    });
  }, 6 * 60 * 60 * 1000);
});
