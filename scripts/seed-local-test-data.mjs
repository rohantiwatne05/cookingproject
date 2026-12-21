import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const rootDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const envFile = await readFile(resolve(rootDirectory, ".env.local"), "utf8");
const env = Object.fromEntries(
  envFile
    .split(/\r?\n/)
    .map((line) => line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/))
    .filter(Boolean)
    .map(([, key, rawValue]) => {
      const value = rawValue.trim();
      const unquoted =
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
          ? value.slice(1, -1)
          : value;
      return [key, unquoted];
    }),
);

const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceRoleKey) {
  throw new Error(
    "Local Supabase URL and service-role key are required in .env.local.",
  );
}

const endpoint = new URL(supabaseUrl);
if (
  !["127.0.0.1", "localhost", "::1"].includes(endpoint.hostname) ||
  endpoint.port !== "54321"
) {
  throw new Error(
    "Refusing to seed test users outside the local Supabase endpoint.",
  );
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const postalCodes = ["411001", "411014", "411015"];
const weekdays = [1, 2, 3, 4, 5, 6, 7];

const accounts = [
  {
    phone: "+919028719200",
    metadata: { account_type: "admin", full_name: "Admin" },
  },
  {
    phone: "+917387764512",
    metadata: {
      account_type: "cook",
      full_name: "Aishwarya",
      phone: "+917387764512",
      supported_cuisines: ["North Indian", "Maharashtrian"],
      can_cook_non_veg: false,
      service_postal_codes: postalCodes,
      available_weekdays: weekdays,
      available_from: "08:00",
      available_to: "20:00",
      experience_years: 5,
      bio: "Local test cook",
    },
  },
  {
    phone: "+918421160046",
    metadata: {
      account_type: "cook",
      full_name: "Prajakta",
      phone: "+918421160046",
      supported_cuisines: ["South Indian", "Maharashtrian"],
      can_cook_non_veg: false,
      service_postal_codes: postalCodes,
      available_weekdays: weekdays,
      available_from: "08:00",
      available_to: "20:00",
      experience_years: 5,
      bio: "Local test cook",
    },
  },
  {
    phone: "+918788192628",
    metadata: { account_type: "customer", full_name: "Rajesh Tiwatne" },
  },
  {
    phone: "+919404857754",
    metadata: { account_type: "customer", full_name: "Pravin" },
  },
];

function phoneKey(phone) {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("91") ? digits : `91${digits}`;
}

function metadataMatches(user, expected) {
  return Object.entries(expected).every(
    ([key, value]) =>
      JSON.stringify(user.user_metadata?.[key]) === JSON.stringify(value),
  );
}

async function listAllUsers() {
  const users = [];
  for (let page = 1; page <= 100; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage: 1000,
    });
    if (error)
      throw new Error(`Could not list local test users: ${error.message}`);
    users.push(...data.users);
    if (data.users.length < 1000) return users;
  }
  throw new Error("Too many auth users to safely seed local test data.");
}

async function ensureUser(spec, users) {
  let user = users.find(
    (candidate) => phoneKey(candidate.phone ?? "") === phoneKey(spec.phone),
  );
  const userMetadata = { ...user?.user_metadata, ...spec.metadata };

  if (!user) {
    const { data, error } = await supabase.auth.admin.createUser({
      phone: spec.phone,
      phone_confirm: true,
      user_metadata: userMetadata,
    });
    if (error)
      throw new Error(`Could not create a local test user: ${error.message}`);
    user = data.user;
  } else if (
    !user.phone_confirmed_at ||
    !metadataMatches(user, spec.metadata)
  ) {
    const { data, error } = await supabase.auth.admin.updateUserById(user.id, {
      phone: spec.phone,
      phone_confirm: true,
      user_metadata: userMetadata,
    });
    if (error)
      throw new Error(`Could not update a local test user: ${error.message}`);
    user = data.user;
  }

  if (!user?.phone_confirmed_at) {
    throw new Error(
      `Local test account ${spec.metadata.account_type} is not phone verified.`,
    );
  }
  return user;
}

const users = await listAllUsers();
const ensuredAccounts = new Map();
for (const account of accounts) {
  const user = await ensureUser(account, users);
  ensuredAccounts.set(account.metadata.full_name, user);
}

const admin = ensuredAccounts.get("Admin");
for (const name of ["Aishwarya", "Prajakta"]) {
  const user = ensuredAccounts.get(name);
  const spec = accounts.find((account) => account.metadata.full_name === name);
  const profile = {
    user_id: user.id,
    full_name: name,
    email: null,
    email_verified_at: null,
    phone: spec.phone,
    phone_verified_at: user.phone_confirmed_at,
    supported_cuisines: spec.metadata.supported_cuisines,
    can_cook_non_veg: false,
    service_postal_codes: postalCodes,
    available_weekdays: weekdays,
    available_from: "08:00",
    available_to: "20:00",
    experience_years: 5,
    bio: "Local test cook",
    status: "approved",
    rejection_reason: null,
    reviewed_at: new Date().toISOString(),
    reviewed_by: admin.id,
  };
  const { error: applicationError } = await supabase
    .from("cook_applications")
    .upsert(profile, { onConflict: "user_id" });
  if (applicationError) {
    throw new Error(
      `Could not ensure the ${name} cook application: ${applicationError.message}`,
    );
  }

  const { error: cookProfileError } = await supabase
    .from("cook_profiles")
    .upsert(
      {
        id: user.id,
        display_name: name,
        supported_cuisines: spec.metadata.supported_cuisines,
        can_cook_non_veg: false,
        experience_years: 5,
        bio: "Local test cook",
        service_postal_codes: postalCodes,
        available_weekdays: weekdays,
        available_from: "08:00",
        available_to: "20:00",
        is_active: true,
      },
      { onConflict: "id" },
    );
  if (cookProfileError) {
    throw new Error(
      `Could not ensure the ${name} cook profile: ${cookProfileError.message}`,
    );
  }
}

for (const name of ["Rajesh Tiwatne", "Pravin"]) {
  const { data, error } = await supabase
    .from("customer_profiles")
    .upsert(
      {
        user_id: ensuredAccounts.get(name).id,
        full_name: name,
      },
      { onConflict: "user_id" },
    )
    .select("user_id")
    .single();
  if (error || !data) {
    throw new Error(
      `Could not ensure the ${name} customer profile: ${error?.message ?? "No profile returned."}`,
    );
  }
}

const demoCooks = Array.from({ length: 9 }, (_, index) => {
  const number = index + 1;
  return {
    id: `d4110010-0000-4000-8000-${String(number).padStart(12, "0")}`,
    display_name: `Demo Cook 411001 ${String(number).padStart(2, "0")}`,
    supported_cuisines: ["North Indian", "Maharashtrian"],
    can_cook_non_veg: number <= 3,
    service_postal_codes: ["411001"],
    available_weekdays: weekdays,
    available_from: "08:00",
    available_to: "20:00",
    is_active: true,
  };
});

const { error: demoCookError } = await supabase
  .from("cook_profiles")
  .upsert(demoCooks, { onConflict: "id" });
if (demoCookError) {
  throw new Error(
    `Could not ensure booking demo cooks: ${demoCookError.message}`,
  );
}

const { data: readiness, error: readinessError } = await supabase.rpc(
  "is_booking_service_area_ready",
  { p_postal_code: "411001" },
);
if (readinessError) {
  throw new Error(
    `Could not verify local booking readiness: ${readinessError.message}`,
  );
}
if (!readiness) {
  throw new Error(
    "Local test data did not make PIN 411001 ready for bookings.",
  );
}

console.log(
  "Local test accounts and booking-ready cook profiles are present (PIN 411001).",
);
