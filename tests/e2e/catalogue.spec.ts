import { expect, test } from "@playwright/test";

test("customers can filter dishes and select a canonical dish across meals", async ({
  page,
}) => {
  await page.goto("/menu");

  await expect(
    page.getByRole("heading", {
      name: "Choose the dishes that feel like home.",
    }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Menu categories" })
      .getByRole("button", { name: "All" }),
  ).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Lunch" }).click();
  await page.getByRole("button", { name: "Egg", exact: true }).click();
  const eggBhurji = page.getByRole("button", {
    name: "Add Egg Bhurji to your menu",
  });
  await expect(eggBhurji).toBeVisible();
  await eggBhurji.click();
  const selectedEggBhurji = page.getByRole("button", {
    name: "Remove Egg Bhurji from your menu",
  });
  await expect(selectedEggBhurji).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Dinner" }).click();
  await page.getByRole("button", { name: "Egg", exact: true }).click();
  await expect(selectedEggBhurji).toBeVisible();
});

test("catalogue fits narrow mobile viewports without horizontal scrolling", async ({
  page,
}) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/menu");

    const documentWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(documentWidth).toBeLessThanOrEqual(width);
    await expect(
      page.getByRole("combobox", { name: "Filter by subcategory" }),
    ).toBeVisible();
  }
});

test("customers can add more menu items from booking without losing selections or details", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Mobile number").fill("9404857754");
  await page.getByRole("button", { name: "Send WhatsApp code" }).click();
  await expect(page.getByText(/We sent a 6-digit WhatsApp code/)).toBeVisible();
  await page.getByLabel("OTP digit 1 of 6").fill("123456");
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await expect(page).toHaveURL(/\/customer\/dashboard$/);

  await page.goto("/customer/menu");
  await page
    .getByRole("button", { name: "Add Egg Bhurji to your menu" })
    .click();
  await page.getByRole("link", { name: "Book Instant" }).click();
  await expect(page).toHaveURL(/\/customer\/bookings\/new/);

  const tomorrow = await page.evaluate(() => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  });
  await page.getByLabel("Date").fill(tomorrow);
  await page.getByLabel("Start time").fill("10:00");

  await page.getByRole("button", { name: "Add more items" }).click();
  await page
    .getByRole("button", { name: "Add Egg Curry to your menu" })
    .click();
  await expect(
    page.getByRole("button", { name: "Remove Egg Curry from your menu" }),
  ).toHaveAttribute("aria-pressed", "true");
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const documentWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(documentWidth).toBeLessThanOrEqual(width);
  }
  await page.getByRole("button", { name: "Done adding items" }).click();

  const menuChoices = page.locator(
    "section[aria-labelledby='booking-menu-heading']",
  );
  await expect(
    menuChoices.getByText("Egg Bhurji", { exact: true }),
  ).toBeVisible();
  await expect(
    menuChoices.getByText("Egg Curry", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Date")).toHaveValue(tomorrow);
  await expect(page.getByLabel("Start time")).toHaveValue("10:00");
});
