import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClientMock, isAdminEmailMock } = vi.hoisted(() => ({
  createClientMock: vi.fn(),
  isAdminEmailMock: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));
vi.mock("@/lib/supabase/admin-session", () => ({
  isAdminEmail: isAdminEmailMock,
}));

import { sendEmailOtp, verifyEmailOtp } from "@/app/actions/email-auth";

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
});

describe("email OTP actions", () => {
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

  it("does not reveal a missing account when login creation is disabled", async () => {
    const supabase = createSupabaseMock({
      requestError: { code: "signup_disabled" },
    });
    createClientMock.mockResolvedValue(supabase);
    expect(await sendEmailOtp("customer", "login", {}, form())).toMatchObject({
      status: "sent",
    });
    expect(supabase.auth.signInWithOtp).toHaveBeenCalledWith({
      email: "person@example.test",
      options: { shouldCreateUser: false },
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
