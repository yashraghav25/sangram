import { ApiError, type VolunteerProfile, type VolunteerProfileInput } from "../../api/types";
import { type Backend, StepError } from "./backend";

export const DEMO_CODE = "123456";

type User = {
  password: string;
  phone: string;
  confirmed: boolean;
  emailVerified: boolean;
  profile: VolunteerProfile | null;
};

const PASSWORD = "winter-night-1";

function account(
  phone: string,
  profile: Omit<VolunteerProfile, "sms_alerts" | "phone"> | null,
  emailVerified = true,
): User {
  return {
    password: PASSWORD,
    phone,
    confirmed: true,
    emailVerified,
    profile: profile && { ...profile, sms_alerts: true, phone },
  };
}

const users = new Map<string, User>([
  [
    "on@demo.test",
    account("+919876543210", {
      name: "Harpreet Kaur",
      org_type: "gurudwara",
      org: "Neighbourhood langar seva (demo)",
      area: { lat: 28.6264, lon: 77.2091, radius_m: 2500 },
      hours: { start: "21:00", end: "05:00" },
      can_offer: ["blankets", "food", "transport"],
      languages: ["hi", "pa", "en"],
      updated_at: "2026-12-14T22:41:00+05:30",
      email_alerts: "on",
      blocked: false,
      cases_taken: 7,
    }),
  ],
  [
    "pending@demo.test",
    account("+919812345678", {
      name: "Aman Verma",
      org_type: "student_group",
      org: "College service club (demo)",
      area: { lat: 28.6675, lon: 77.2285, radius_m: 800 },
      hours: { start: "22:00", end: "01:30" },
      can_offer: ["blankets"],
      languages: ["hi", "en"],
      updated_at: "2026-12-16T19:05:00+05:30",
      email_alerts: "pending_confirmation",
      blocked: false,
      cases_taken: 0,
    }),
  ],
  [
    "off@demo.test",
    account(
      "+919810022334",
      {
        name: "Farah Siddiqui",
        org_type: "individual",
        area: { lat: 28.5913, lon: 77.2425, radius_m: 1500 },
        hours: { start: "20:00", end: "23:30" },
        can_offer: ["food", "first_aid"],
        languages: ["hi", "ur"],
        updated_at: "2026-12-12T21:10:00+05:30",
        email_alerts: "off",
        blocked: false,
        cases_taken: 2,
      },
      false,
    ),
  ],
  [
    "blocked@demo.test",
    account("+919899887766", {
      name: "Rohit Malhotra",
      org_type: "ngo",
      org: "Night Warmth Collective (demo)",
      area: { lat: 28.643, lon: 77.2194, radius_m: 1200 },
      hours: { start: "23:00", end: "04:00" },
      can_offer: ["blankets"],
      languages: ["hi", "en"],
      updated_at: "2026-12-10T23:55:00+05:30",
      email_alerts: "off",
      blocked: true,
      cases_taken: 1,
    }),
  ],
  ["new@demo.test", account("+919811111111", null)],
]);

let signedIn: string | null = null;

const wait = (ms = 700) => new Promise((r) => setTimeout(r, ms));

function fail(name: string): never {
  throw new StepError(name);
}

// A pilot SMS sandbox only reaches registered numbers; a number ending 0000 stands in for an unregistered one.
const undeliverable = (phone: string) => phone.endsWith("0000");

function me(): User {
  const u = signedIn ? users.get(signedIn) : undefined;
  if (!u) throw new ApiError(401, "sign in required");
  return u;
}

export const demoBackend: Backend = {
  demo: true,

  async currentUser() {
    await wait(300);
    return signedIn;
  },

  async signUp(email, password, phone) {
    await wait();
    const key = email.trim().toLowerCase();
    if (users.has(key)) fail("UsernameExistsException");
    users.set(key, { password, phone, confirmed: false, emailVerified: true, profile: null });
    if (undeliverable(phone)) fail("CodeDeliveryFailureException");
    return "confirm";
  },

  async confirmSignUp(email, code) {
    await wait();
    const u = users.get(email.trim().toLowerCase());
    if (!u) fail("UserNotFoundException");
    if (u.confirmed) fail("NotAuthorizedException");
    if (code === "000000") fail("ExpiredCodeException");
    if (code !== DEMO_CODE) fail("CodeMismatchException");
    u.confirmed = true;
    signedIn = email.trim().toLowerCase();
    return "signed_in";
  },

  async resendCode(email) {
    await wait();
    const u = users.get(email.trim().toLowerCase());
    if (u && undeliverable(u.phone)) fail("CodeDeliveryFailureException");
  },

  async signIn(email, password) {
    await wait();
    const key = email.trim().toLowerCase();
    const u = users.get(key);
    if (!u || u.password !== password) fail("NotAuthorizedException");
    if (!u.confirmed) return "confirm";
    signedIn = key;
    return "signed_in";
  },

  async signOut() {
    await wait(400);
    signedIn = null;
  },

  async resetPassword() {
    await wait();
    return { medium: "SMS", destination: "+*******3210" };
  },

  async confirmResetPassword(email, code, password) {
    await wait();
    if (code !== DEMO_CODE) fail("CodeMismatchException");
    const u = users.get(email.trim().toLowerCase());
    if (u) u.password = password;
  },

  async myProfile() {
    await wait();
    return me().profile;
  },

  async saveProfile(p: VolunteerProfileInput) {
    await wait(900);
    const u = me();
    if (p.org === "server-400") throw new ApiError(400, "area is outside Delhi");
    if (p.org === "server-500") throw new ApiError(500, "Internal Server Error");
    if (p.email_alerts && !u.emailVerified)
      throw new ApiError(400, "email_alerts needs a verified email address on your account");
    const before = u.profile?.email_alerts ?? "off";
    u.profile = {
      ...p,
      org: p.org ?? "",
      can_offer: p.can_offer ?? [],
      languages: p.languages ?? [],
      sms_alerts: u.confirmed,
      phone: u.confirmed ? u.phone : null,
      updated_at: new Date().toISOString(),
      email_alerts: !p.email_alerts ? "off" : before === "off" ? "pending_confirmation" : before,
      blocked: u.profile?.blocked ?? false,
      cases_taken: u.profile?.cases_taken ?? 0,
    };
    return u.profile;
  },

  async deleteProfile() {
    await wait();
    me().profile = null;
  },
};
