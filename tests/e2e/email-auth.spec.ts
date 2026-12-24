import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";

test.skip(
  process.env.RUN_LOCAL_EMAIL_OTP_E2E !== "1" ||
    process.env.EMAIL_OTP_ENABLED !== "true",
  "Requires the local Supabase stack and email OTP enabled.",
);

function localEmail(request: APIRequestContext, email: string) {
  const search = `http://127.0.0.1:54324/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`;

  async function latestCode(previousIds: string[] = []) {
    let messageId = "";
    await expect
      .poll(async () => {
        const response = await request.get(search);
        if (!response.ok()) throw new Error("Local mail capture is unavailable.");
        const result = await response.json();
        messageId =
          result.messages?.find(
            (message: { ID: string }) => !previousIds.includes(message.ID),
          )?.ID ?? "";
        return Boolean(messageId);
      })
      .toBe(true);

    const response = await request.get(
      `http://127.0.0.1:54324/api/v1/message/${messageId}`,
    );
    expect(response.ok()).toBe(true);
    const message = await response.json();
    const code = String(message.HTML).match(/<strong>\s*(\d{6})\s*<\/strong>/)?.[1];
    if (!code) throw new Error("The local email did not contain a six-digit code.");
    return { code, messageId };
  }

  async function cleanup() {
    execFileSync("docker", [
      "exec",
      "supabase_db_rasoigo",
      "psql",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      `DELETE FROM auth.users WHERE email = '${email}' AND raw_user_meta_data->>'full_name' = 'Local Email OTP Test'`,
    ]);
    const response = await request.delete(search);
    if (!response.ok()) throw new Error("Could not remove local test emails.");
  }

  return { latestCode, cleanup };
}

test("customer registers, resends, and signs in with an emailed code", async ({
  page,
  request,
}) => {
  test.setTimeout(210_000);
  const email = `otp-test-${randomUUID()}@example.test`;
  const { latestCode, cleanup } = localEmail(request, email);

  try {
    await page.goto("/register");
    await page.getByLabel("Your name").fill("Local Email OTP Test");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Mobile number").fill("9876543210");
    await page.getByRole("button", { name: "Send email code" }).click();
    await expect(page.getByText(/if this request is eligible/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /Send code again/ })).toBeDisabled();

    const signup = await latestCode();
    const invalidCode = signup.code === "000000" ? "999999" : "000000";
    await page.getByLabel("OTP digit 1 of 6").fill(invalidCode);
    await page.getByRole("button", { name: "Verify and continue" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: /invalid or has expired/i }),
    ).toBeVisible();
    await page.waitForTimeout(60_000);
    await page.getByRole("button", { name: /Send code again/ }).click();
    const resent = await latestCode([signup.messageId]);
    await page.getByLabel("OTP digit 1 of 6").fill(resent.code);
    await page.getByRole("button", { name: "Verify and continue" }).click();
    await expect(page).toHaveURL(/\/customer\/profile$/);

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.waitForTimeout(60_000);
    await page.getByLabel("Email address").fill(email);
    await page.getByRole("button", { name: "Send email code" }).click();
    const signin = await latestCode([signup.messageId, resent.messageId]);
    await page.getByLabel("OTP digit 1 of 6").fill(signin.code);
    await page.getByRole("button", { name: "Verify and continue" }).click();
    await expect(page).toHaveURL(/\/customer\/dashboard$/);
  } finally {
    await cleanup();
  }
});

test("cook registers with an emailed code and a pending application", async ({
  page,
  request,
}) => {
  const email = `otp-test-${randomUUID()}@example.test`;
  const { latestCode, cleanup } = localEmail(request, email);
  try {
    await page.goto("/cook/register");
    await page.getByLabel("Full name").fill("Local Email OTP Test");
    await page.getByLabel("Mobile number").fill("9876543210");
    await page.getByLabel("Maharashtrian").check();
    await page.getByLabel("Service PIN codes").fill("411001");
    await page.getByLabel("Monday").check();
    await page.getByLabel("Available from").fill("09:00");
    await page.getByLabel("Available until").fill("17:00");
    await page.getByLabel("Email address").fill(email);
    await page.getByRole("button", { name: "Send email code" }).click();
    const signup = await latestCode();
    await page.getByLabel("OTP digit 1 of 6").fill(signup.code);
    await page.getByRole("button", { name: "Verify and continue" }).click();
    await expect(page).toHaveURL(/\/cook\/application-status$/);
    await expect(page.getByText("Your application is being reviewed")).toBeVisible();
  } finally {
    await cleanup();
  }
});
