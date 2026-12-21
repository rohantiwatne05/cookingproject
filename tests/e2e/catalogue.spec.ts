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

test("public catalogue hero links directly to the dish browser", async ({
  page,
}) => {
  await page.goto("/menu");
  await page.getByRole("link", { name: "Browse dishes" }).click();

  await expect(page).toHaveURL(/\/menu#food-catalogue$/);
  await expect(
    page.getByRole("heading", { name: "Browse the catalogue" }),
  ).toBeInViewport();
});

test("curated dish photos display and unmapped dishes keep their fallback", async ({
  page,
}) => {
  await page.goto("/menu");

  const catalogue = page.locator("#food-catalogue");
  const kandaPoha = catalogue.getByRole("button", {
    name: "Add Kanda Poha to your menu",
  });
  await expect(kandaPoha.locator("img")).toHaveAttribute(
    "alt",
    "Kanda poha topped with peanuts, grated coconut, and curry leaves.",
  );

  const chickenBiryani = catalogue.getByRole("button", {
    name: "Add Chicken Biryani to your menu",
  });
  await expect(chickenBiryani.locator("img")).toHaveAttribute(
    "alt",
    "Chicken biryani with basmati rice, herbs, and lime.",
  );

  const bombaySandwich = catalogue.getByRole("button", {
    name: "Add Bombay Sandwich to your menu",
  });
  await expect(bombaySandwich.locator("img")).toHaveAttribute(
    "alt",
    "Indian vegetable grilled sandwich topped with sev and chutney.",
  );

  await expect(
    catalogue
      .getByRole("button", { name: "Add Egg Bhurji to your menu" })
      .locator("img"),
  ).toHaveCount(0);
});

test("dish cards use their illustration when a curated photo fails to load", async ({
  page,
}) => {
  await page.route("**/_next/image**", (route) => route.abort());
  await page.goto("/menu");

  await expect(
    page
      .locator("#food-catalogue")
      .getByRole("button", { name: "Add Kanda Poha to your menu" })
      .locator("img"),
  ).toHaveCount(0);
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
  await expect(
    page.getByRole("heading", { name: "Menu", level: 1 }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "customer portal navigation" })
      .getByRole("link", { name: "Menu" }),
  ).toHaveAttribute("aria-current", "page");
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

  await page.getByRole("radio", { name: "Weekly Visit" }).check();
  const weeklySchedule = page.getByLabel("Weekly schedule");
  await expect(weeklySchedule.locator("option")).toHaveCount(2);
  expect(await weeklySchedule.locator("option").allTextContents()).toEqual([
    "Weekdays (Monday – Friday)",
    "Weekends (Saturday – Sunday)",
  ]);
  await weeklySchedule.selectOption("weekdays");
  await page.getByLabel("Start weekly visits from").fill(tomorrow);

  await page.getByRole("radio", { name: "Monthly Visit" }).check();
  await expect(weeklySchedule).toHaveCount(0);
  await expect(page.getByLabel("Start monthly visits from")).toHaveValue(
    tomorrow,
  );
  await page.getByRole("radio", { name: "Weekly Visit" }).check();
  await expect(weeklySchedule).toHaveValue("weekdays");
  await weeklySchedule.selectOption("weekends");

  await page.getByRole("radio", { name: "One-time Visit" }).check();
  await expect(weeklySchedule).toHaveCount(0);
  await expect(page.getByLabel("Date")).toHaveValue("");
  await page.getByLabel("Date").fill(tomorrow);
  await page.getByLabel("Start time").fill("10:00");

  await page.getByRole("button", { name: "Add more items" }).click();
  await page
    .getByRole("button", { name: "Add Egg Curry to your menu" })
    .click();
  await expect(
    page.getByRole("button", { name: "Remove Egg Curry from your menu" }),
  ).toHaveAttribute("aria-pressed", "true");
  const frequencyCards = page.locator(
    'label:has(input[name="bookingFrequency"])',
  );
  for (const width of [390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const documentWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(documentWidth).toBeLessThanOrEqual(width);
    const cardRects = await frequencyCards.evaluateAll((cards) =>
      cards.map((card) => {
        const { x, y } = card.getBoundingClientRect();
        return { x, y };
      }),
    );
    if (width < 640) {
      expect(cardRects[0].y).toBeLessThan(cardRects[1].y);
      expect(cardRects[1].y).toBeLessThan(cardRects[2].y);
    } else {
      expect(cardRects[0].y).toBe(cardRects[1].y);
      expect(cardRects[1].y).toBe(cardRects[2].y);
      expect(cardRects[0].x).toBeLessThan(cardRects[1].x);
      expect(cardRects[1].x).toBeLessThan(cardRects[2].x);
    }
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
