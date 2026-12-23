const bcrypt = require("bcryptjs");

const DEPARTMENT_COORDINATORS = [
  {
    id: "soet",
    shortCode: "SOET",
    school: "School of Engineering & Technology",
    department: "Engineering & Technology",
    username: "coord_soet",
    aliases: ["coord_soet", "soet_coord", "soet", "engineering"],
  },
  {
    id: "sms",
    shortCode: "SMS",
    school: "School of Management Studies",
    department: "Management Studies",
    username: "coord_sms",
    aliases: ["coord_sms", "sms_coord", "sms", "management"],
  },
  {
    id: "sossla",
    shortCode: "SOSSLA",
    school: "School of Social Science & Liberal Arts",
    department: "Social Science & Liberal Arts",
    username: "coord_sossla",
    aliases: ["coord_sossla", "sossla_coord", "sossla", "liberalarts"],
  },
  {
    id: "collegiate",
    shortCode: "COLLEGIATE",
    school: "Collegiate",
    department: "Collegiate (Senior Secondary)",
    username: "coord_collegiate",
    aliases: ["coord_collegiate", "collegiate_coord", "collegiate"],
  },
  {
    id: "sops",
    shortCode: "SOPS",
    school: "School of Pharmaceutical Sciences",
    department: "Pharmaceutical Sciences",
    username: "coord_sops",
    aliases: ["coord_sops", "sops_coord", "sops", "pharmacy"],
  },
  {
    id: "sol",
    shortCode: "SOL",
    school: "School of Law",
    department: "Law",
    username: "coord_law",
    aliases: ["coord_law", "law_coord", "law", "sol", "coord_sol"],
  },
  {
    id: "sahs",
    shortCode: "SAHS",
    school: "School of Allied and Healthcare",
    department: "Allied and Healthcare Sciences",
    username: "coord_sahs",
    aliases: ["coord_sahs", "sahs_coord", "sahs", "healthcare"],
  },
  {
    id: "sohmat",
    shortCode: "SOHMAT",
    school: "School of Hotel Management, Airlines and Tourism",
    department: "Hotel Management, Airlines and Tourism",
    username: "coord_sohmat",
    aliases: ["coord_sohmat", "sohmat_coord", "sohmat", "hotelmanagement"],
  },
  {
    id: "sodi",
    shortCode: "SODI",
    school: "School of Design and Innovation",
    department: "Design and Innovation",
    username: "coord_sodi",
    aliases: ["coord_sodi", "sodi_coord", "sodi", "design"],
  },
];

function getCoordinators() {
  return DEPARTMENT_COORDINATORS;
}

function findCoordinator(identifier) {
  if (!identifier) return null;
  const normalized = String(identifier).trim().toLowerCase();
  return (
    DEPARTMENT_COORDINATORS.find(
      (c) =>
        c.username.toLowerCase() === normalized ||
        c.id.toLowerCase() === normalized ||
        c.shortCode.toLowerCase() === normalized ||
        (c.aliases && c.aliases.some((a) => a.toLowerCase() === normalized)) ||
        c.school.toLowerCase() === normalized
    ) || null
  );
}

function isCoordinatorIdentifier(identifier) {
  return Boolean(findCoordinator(identifier));
}

async function ensureCoordinatorCredentials(supabase) {
  if (!supabase) return;

  try {
    const { data: existingCreds, error: fetchErr } = await supabase
      .from("credentials")
      .select("reg_no");

    if (fetchErr) {
      console.warn("[Coordinators] Could not fetch credentials table:", fetchErr.message);
      return;
    }

    const existingSet = new Set((existingCreds || []).map((c) => String(c.reg_no).trim().toLowerCase()));

    for (const coord of DEPARTMENT_COORDINATORS) {
      if (!existingSet.has(coord.username.toLowerCase())) {
        const seedPassword =
          process.env[`COORD_PASS_${coord.shortCode}`] ||
          process.env.COORDINATOR_DEFAULT_PASSWORD ||
          "";

        if (!seedPassword) {
          console.warn(
            `[Coordinators] No credentials found in DB for ${coord.username}. Set COORD_PASS_${coord.shortCode} or COORDINATOR_DEFAULT_PASSWORD to seed.`
          );
          continue;
        }

        const salt = await bcrypt.genSalt(10);
        const passwordhash = await bcrypt.hash(seedPassword, salt);
        const { error: insErr } = await supabase
          .from("credentials")
          .upsert(
            {
              reg_no: coord.username,
              passwordhash,
            },
            { onConflict: "reg_no" }
          );

        if (insErr) {
          console.error(`[Coordinators] Failed to create credentials for ${coord.username}:`, insErr.message);
        }
      }
    }
  } catch (err) {
    console.error("[Coordinators] Error in ensureCoordinatorCredentials:", err);
  }
}

async function verifyCoordinatorLogin(identifier, password, supabase) {
  const coord = findCoordinator(identifier);
  if (!coord) {
    return { success: false, error: "Coordinator account not found" };
  }

  // Check Supabase credentials
  const { data: userCred, error: credError } = await supabase
    .from("credentials")
    .select("reg_no, passwordhash")
    .eq("reg_no", coord.username)
    .maybeSingle();

  if (credError || !userCred) {
    return { success: false, error: "Invalid coordinator credentials" };
  }

  const validPassword = await bcrypt.compare(password, userCred.passwordhash);
  if (!validPassword) {
    return { success: false, error: "Invalid coordinator password" };
  }

  return { success: true, coordinator: coord };
}

module.exports = {
  DEPARTMENT_COORDINATORS,
  getCoordinators,
  findCoordinator,
  isCoordinatorIdentifier,
  ensureCoordinatorCredentials,
  verifyCoordinatorLogin,
};
