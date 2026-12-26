import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#generate")).toBeEnabled();
  await page.locator("#access-token").fill("browser-test-password");
});

test("generates through the real app and copies the edited result", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByLabel("Your notes").fill("Thank Sam for meeting with me");
  await page.getByRole("button", { name: "Write my email" }).click();
  await expect(page.getByLabel("Your email")).toHaveValue(/Hello Sam,/);
  await page.screenshot({
    path: test.info().outputPath("preview.png"),
    fullPage: true,
  });
  await page.getByLabel("Your email").fill("My edited email");
  await page.getByRole("button", { name: "Copy email" }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe("My edited email");
  await expect(page.getByRole("button", { name: "Copied!" })).toBeVisible();
});

test("submits every tone, context, and Spanish language correctly", async ({
  page,
}) => {
  const payloads = [];
  await page.route("**/api/generate", async (route) => {
    payloads.push(route.request().postDataJSON());
    await route.fulfill({ json: { text: "Gracias, Sam." } });
  });
  await page.getByLabel("Your notes").fill("Thank Sam");
  await page.locator("summary").click();
  await page.getByLabel("Original email").fill("Meet on Monday");
  await page.getByLabel("Language").selectOption("es-ES");
  for (const tone of [
    "professional",
    "warm",
    "concise",
    "formal",
    "casual",
    "persuasive",
  ]) {
    await page.locator(`input[value="${tone}"]`).check();
    await page.locator("#generate").click();
    await expect(page.locator("#generate")).toBeEnabled();
  }
  expect(payloads.map((p) => p.tone)).toEqual([
    "professional",
    "warm",
    "concise",
    "formal",
    "casual",
    "persuasive",
  ]);
  expect(payloads[0]).toEqual({
    thoughts: "Thank Sam",
    tone: "professional",
    context: "Meet on Monday",
    locale: "es-ES",
  });
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(
    page.getByRole("button", { name: "Escribir mi correo" }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Contraseña de acceso")).toHaveValue("");
});

test("blocks blank notes and concurrent keyboard submissions", async ({
  page,
}) => {
  await page.locator("#generate").click();
  await expect(page.locator("#thoughts:invalid")).toBeVisible();
  let calls = 0;
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route("**/api/generate", async (route) => {
    calls++;
    await gate;
    await route.fulfill({ json: { text: "Done" } });
  });
  await page.locator("#thoughts").fill("Thank Sam");
  await page.locator("#thoughts").press("Control+Enter");
  await expect(page.locator("#generate")).toBeDisabled();
  await page.locator("#thoughts").press("Control+Enter");
  await page.locator("#thoughts").press("Control+Enter");
  release();
  await expect(page.locator("#output")).toHaveValue("Done");
  expect(calls).toBe(1);
});

test("shows API errors and renders model content as editable plain text", async ({
  page,
}) => {
  await page.route("**/api/generate", (route) =>
    route.fulfill({
      status: 429,
      json: { error: "Try again later.", code: "rate_limit" },
    }),
  );
  await page.locator("#thoughts").fill("Thank Sam");
  await page.locator("#generate").click();
  await expect(page.getByRole("alert")).toContainText("Too many requests");
  await page.unroute("**/api/generate");
  await page.route("**/api/generate", (route) =>
    route.fulfill({ json: { text: "<img src=x onerror=alert(1)>" } }),
  );
  await page.locator("#generate").click();
  await expect(page.locator("#output")).toHaveValue(
    "<img src=x onerror=alert(1)>",
  );
  expect(await page.locator('img[src="x"]').count()).toBe(0);
});

test("fits the viewport and provides labels and keyboard focus", async ({
  page,
}) => {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(page.getByLabel("Your notes")).toHaveAttribute(
    "maxlength",
    "5000",
  );
  await expect(page.locator("#access-token")).toHaveAttribute(
    "type",
    "password",
  );
  await expect(page.locator("#copy")).toBeDisabled();
  await page.getByLabel("Your notes").focus();
  await expect(page.getByLabel("Your notes")).toBeFocused();
});

test("reviews submitted notes and clears stale warnings after edits or regeneration", async ({
  page,
}) => {
  await page.locator("#thoughts").fill("Thank Sam for $2,500 by March 15");
  await page.locator("#generate").click();
  const review = page.getByRole("region", { name: "Check these details" });
  await expect(review).toBeVisible();
  await expect(review).toContainText("March 15");
  await expect(review).toContainText("$2,500");
  await expect(review).toContainText("Missing from draft");
  await page.locator("#locale").selectOption("es-ES");
  await expect(
    page.getByRole("region", { name: "Revisa estos datos" }),
  ).toContainText("15");
  await page.locator("#output").fill("Gracias, Sam. $2,500.");
  await expect(page.getByText("Revisa estos datos")).toBeHidden();
  await expect(page.getByRole("status")).toContainText("ediciones");
  await page.locator("#thoughts").fill("Gracias");
  await page.locator("#generate").click();
  await expect(page.locator("#output")).toHaveValue(/Hello Sam/);
  await expect(page.getByText("Revisa estos datos")).toBeHidden();
  await expect(page.getByRole("status")).not.toContainText("ediciones");
});

test("distinguishes new values and missing values and wraps long URLs", async ({
  page,
}) => {
  const url = "https://example.com/" + "a".repeat(200);
  await page.route("**/api/generate", (route) =>
    route.fulfill({
      json: {
        text: "We can send $90. " + url,
        warnings: [
          { kind: "amount", missing: ["$80"], added: ["$90"] },
          { kind: "url", missing: [], added: [url] },
        ],
      },
    }),
  );
  await page.locator("#thoughts").fill("Send $80");
  await page.locator("#generate").click();
  const review = page.getByRole("region", { name: "Check these details" });
  await expect(review).toContainText("Missing from draft");
  await expect(review).toContainText("New in draft");
  for (const value of ["$80", "$90", url])
    await expect(review).toContainText(value);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(page.locator("#copy")).toBeEnabled();
});
