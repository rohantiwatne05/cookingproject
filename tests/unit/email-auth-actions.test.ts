import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createClientMock, isAdminEmailMock } = vi.hoisted(() => ({
  createClientMock: vi.fn(),
  isAdminEmailMock: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));
vi.mock("@/lib/supabase/admin-session", () => ({
  isAdminEmail: isAdminEmailMock,
}));

import {
  resendEmailOtp,
  sendEmailOtp,
  verifyEmailOtp,
} from "@/app/actions/email-auth";

function createSupabaseMock({
  requestError = null,
  profile = { user_id: "customer-id" },
  confirmed = true,
}: {
  requestError?: { code: string } | null;
  profile?: { user_id: string } | { status: string } | null;
  confirmed?: boolean;
} = {}) {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue({ data: profile, error: null }),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);

  return {
    auth: {
      signInWithOtp: vi.fn().mockResolvedValue({ error: requestError }),
      verifyOtp: vi.fn().mockResolvedValue({
        data: {
          session: { access_token: "test-session" },
          user: {
            id: "customer-id",
            email: "person@example.test",
            email_confirmed_at: confirmed ? "2026-01-01T00:00:00Z" : null,
          },
        },
        error: null,
      }),
      signOut: vi.fn().mockResolvedValue({ error: null }),
    },
    from: vi.fn(() => query),
  };
}

function form() {
  const data = new FormData();
  data.set("email", " Person@Example.Test ");
  data.set("fullName", "Asha Rao");
  data.set("phone", "9876543210");
  data.set("token", "123456");
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("EMAIL_OTP_ENABLED", "true");
});

afterEach(() => vi.unstubAllEnvs());

describe("email OTP actions", () => {
  it("does not call Supabase while email OTP is disabled", async () => {
    vi.stubEnv("EMAIL_OTP_ENABLED", "false");
    expect(await sendEmailOtp("customer", "login", {}, form())).toMatchObject({
      status: "error",
    });
    expect(await verifyEmailOtp("customer", "login", {}, form())).toMatchObject({
      status: "error",
    });
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("requests customer registration using email and stores phone as contact metadata", async () => {
    const supabase = createSupabaseMock();
    createClientMock.mockResolvedValue(supabase);
    expect(
      await sendEmailOtp("customer", "register", {}, form()),
    ).toMatchObject({
      status: "sent",
      email: "person@example.test",
    });
    expect(supabase.auth.signInWithOtp).toHaveBeenCalledWith({
      email: "person@example.test",
      options: {
        shouldCreateUser: true,
        data: {
          account_type: "customer",
          full_name: "Asha Rao",
          contact_phone: "+919876543210",
        },
      },
    });
  });

  it.each(["signup_disabled", "otp_disabled", "user_not_found"])(
    "does not reveal a missing account when Supabase returns %s",
    async (code) => {
    const supabase = createSupabaseMock({
      requestError: { code },
    });
    createClientMock.mockResolvedValue(supabase);
    expect(await sendEmailOtp("customer", "login", {}, form())).toMatchObject({
      status: "sent",
    });
    expect(supabase.auth.signInWithOtp).toHaveBeenCalledWith({
      email: "person@example.test",
      options: { shouldCreateUser: false },
    });
    },
  );

  it("resends without creating a user or replacing registration details", async () => {
    const supabase = createSupabaseMock();
    createClientMock.mockResolvedValue(supabase);
    expect(await resendEmailOtp("cook", {}, form())).toMatchObject({
      status: "sent",
      email: "person@example.test",
    });
    expect(supabase.auth.signInWithOtp).toHaveBeenCalledWith({
      email: "person@example.test",
      options: { shouldCreateUser: false },
    });
  });

  it("saves a cook's phone as contact metadata rather than a phone identity", async () => {
    const supabase = createSupabaseMock();
    createClientMock.mockResolvedValue(supabase);
    const data = form();
    data.set("supportedCuisines", "Maharashtrian");
    data.set("servicePostalCodes", "411001");
    data.set("availableWeekdays", "1");
    data.set("availableFrom", "09:00");
    data.set("availableTo", "17:00");
    expect(await sendEmailOtp("cook", "register", {}, data)).toMatchObject({
      status: "sent",
    });
    expect(supabase.auth.signInWithOtp).toHaveBeenCalledWith({
      email: "person@example.test",
      options: {
        shouldCreateUser: true,
        data: expect.objectContaining({
          account_type: "cook",
          phone: "+919876543210",
        }),
      },
    });
  });

  it("rejects malformed registration contact details without contacting Supabase", async () => {
    const data = form();
    data.set("phone", "123");
    const result = await sendEmailOtp("customer", "register", {}, data);
    expect(result.fieldErrors?.phone).toBeDefined();
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("verifies a customer email and checks the customer's profile", async () => {
    const supabase = createSupabaseMock();
    createClientMock.mockResolvedValue(supabase);
    expect(await verifyEmailOtp("customer", "login", {}, form())).toMatchObject(
      {
        status: "success",
        redirectTo: "/customer/dashboard",
      },
    );
    expect(supabase.auth.verifyOtp).toHaveBeenCalledWith({
      email: "person@example.test",
      token: "123456",
      type: "email",
    });
    expect(supabase.from).toHaveBeenCalledWith("customer_profiles");
  });

  it.each([
    { profile: null, confirmed: true },
    { profile: { user_id: "customer-id" }, confirmed: false },
  ])(
    "closes sessions without a confirmed email and matching role",
    async (options) => {
      const supabase = createSupabaseMock(options);
      createClientMock.mockResolvedValue(supabase);
      expect(
        await verifyEmailOtp("customer", "login", {}, form()),
      ).toMatchObject({ status: "error" });
      expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    },
  );

  it("requires a confirmed allowlisted email for admin access", async () => {
    const supabase = createSupabaseMock();
    createClientMock.mockResolvedValue(supabase);
    isAdminEmailMock.mockReturnValue(false);
    expect(await verifyEmailOtp("admin", "login", {}, form())).toMatchObject({
      status: "error",
    });
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("routes an approved cook to the dashboard", async () => {
    const supabase = createSupabaseMock({ profile: { status: "approved" } });
    createClientMock.mockResolvedValue(supabase);
    expect(await verifyEmailOtp("cook", "login", {}, form())).toMatchObject({
      status: "success",
      redirectTo: "/cook/dashboard",
    });
    expect(supabase.from).toHaveBeenCalledWith("cook_applications");
  });
});
