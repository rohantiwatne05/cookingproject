import { expect, test } from "@playwright/test";

test("home page introduces RasoiGo and links to core pages", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      name: /your kitchen, our care\./i,
    }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Find a cook" })).toHaveAttribute(
    "href",
    "/register",
  );
  const heroImage = page.getByRole("img", {
    name: "A cook in a RasoiGo apron in a home kitchen",
  });
  await expect(heroImage).toBeVisible();
  await expect
    .poll(() =>
      heroImage.evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(0);
  await expect(
    page.getByRole("link", { name: /how it works/i }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /become a cook/i }).first(),
  ).toBeVisible();
});

test("home branding fits mobile and desktop with reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Your kitchen, our care." }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
});

test("mobile navigation and offline notice remain usable", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const menuButton = page.getByRole("button", { name: "Open navigation menu" });
  await menuButton.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("navigation", { name: "Mobile navigation" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("navigation", { name: "Mobile navigation" }),
  ).toHaveCount(0);

  await context.setOffline(true);
  await expect(
    page.getByRole("status").filter({ hasText: "You're offline" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Retry connection" }),
  ).toBeVisible();
  await context.setOffline(false);
  await expect(
    page.getByRole("button", { name: "Retry connection" }),
  ).toHaveCount(0);
});

test("customer registration page collects name and mobile number", async ({
  page,
}) => {
  await page.goto("/register");

  await expect(
    page.getByRole("heading", {
      name: "Let’s find what works for your home.",
    }),
  ).toBeVisible();
  await expect(page.getByLabel("Your name")).toBeVisible();
  await expect(page.getByLabel("Mobile number")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Continue with WhatsApp" }),
  ).toBeVisible();
});

test("customer sign-in page defaults to phone OTP and keeps legacy sign-in", async ({
  page,
}) => {
  await page.goto("/login");

  await expect(
    page.getByRole("heading", { name: "Welcome back to RasoiGo." }),
  ).toBeVisible();
  await expect(page.getByLabel("Mobile number")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Send WhatsApp code" }),
  ).toBeVisible();
  await expect(page.getByLabel("Email address")).toHaveCount(0);
  await page
    .getByRole("button", {
      name: "Existing account? Sign in with email and password",
    })
    .click();
  await expect(page.getByLabel("Email address")).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Create an account" }),
  ).toHaveAttribute("href", "/register");
});

test("cook and admin sign-in pages default to phone OTP", async ({ page }) => {
  for (const route of ["/cook/login", "/admin/login"]) {
    await page.goto(route);
    await expect(page.getByLabel("Mobile number")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Send WhatsApp code" }),
    ).toBeVisible();
  }
});

test("anonymous visitors are redirected from customer routes to sign-in", async ({
  page,
}) => {
  await page.goto("/customer/dashboard");

  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", { name: "Welcome back to RasoiGo." }),
  ).toBeVisible();

  for (const route of [
    "/customer/profile",
    "/customer/addresses",
    "/customer/menu",
    "/customer/bookings",
    "/customer/bookings/new",
  ]) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/login$/);
  }

  await page.goto("/cook/schedule");
  await expect(page).toHaveURL(/\/cook\/login$/);

  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
});
