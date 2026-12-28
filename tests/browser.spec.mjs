import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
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
  await page.locator(".context summary").click();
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

test.describe("draft history", () => {
  test.beforeEach(async ({ page }) => {
    await page.locator("#thoughts").fill("Thank Sam for meeting");
    await page.locator("#generate").click();
    await expect(page.locator("#output")).toHaveValue(/Hello Sam/);
  });

  test("late response leaves edits and cursor alone and offers the new draft", async ({
    page,
  }) => {
    const output = page.locator("#output");
    await output.fill("My first edit");
    const pending = new Promise((resolve) =>
      page.route("**/api/generate", resolve),
    );
    await page.locator("#generate").click();
    const route = await pending;
    await output.fill("Keep this change too.");
    await output.press("ArrowLeft");
    const cursor = await output.evaluate((el) => el.selectionStart);
    await route.fulfill({ json: { text: "Another option" } });
    await expect(page.locator("#generate")).toBeEnabled();
    await expect(output).toHaveValue("Keep this change too.");
    await expect(output).toBeFocused();
    expect(await output.evaluate((el) => el.selectionStart)).toBe(cursor);
    expect(route.request().postDataJSON()).toEqual({
      thoughts: "Thank Sam for meeting",
      tone: "professional",
      context: "",
      locale: "en-US",
    });
    await page.getByRole("button", { name: "View new draft" }).click();
    await expect(output).toHaveValue("Another option");
    await expect(
      page.getByRole("button", { name: "View new draft" }),
    ).toBeHidden();
    await page.getByRole("button", { name: "Previous draft" }).click();
    await expect(output).toHaveValue("Keep this change too.");
    await expect(
      page.getByRole("button", { name: "View new draft" }),
    ).toBeHidden();
  });

  test("keeps edits and fact warnings with their own versions across language switches", async ({
    page,
  }) => {
    const output = page.locator("#output");
    await output.fill("My version");
    await page.locator("#thoughts").fill("Discuss $250");
    await page.locator("#generate").click();
    await expect(page.locator("#review")).toContainText("$250");
    await page.getByRole("button", { name: "Previous draft" }).click();
    await expect(output).toHaveValue("My version");
    await expect(
      page.getByRole("button", { name: "View new draft" }),
    ).toBeHidden();
    await expect(page.locator("#review")).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Previous draft" }),
    ).toBeDisabled();
    await page.locator("#locale").selectOption("es-ES");
    await expect(page.getByText("Borrador 1 de 2")).toBeVisible();
    await page.getByRole("button", { name: "Borrador siguiente" }).click();
    await expect(page.locator("#review")).toContainText("$250");
    await output.fill("");
    await page.getByRole("button", { name: "Borrador anterior" }).click();
    await page.getByRole("button", { name: "Borrador siguiente" }).click();
    await expect(output).toBeVisible();
    await expect(output).toHaveValue("");
    await expect(page.locator("#copy")).toBeDisabled();
    await expect(page.locator("#review")).toBeHidden();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });

  test("a failed regeneration adds no version and clear requires confirmation", async ({
    page,
  }) => {
    await page.locator("#output").fill("Private edit");
    await page.route("**/api/generate", (route) =>
      route.fulfill({ status: 503, json: { code: "server_busy" } }),
    );
    await page.locator("#generate").click();
    await expect(page.getByRole("alert")).toContainText("busy");
    await expect(page.locator("#output")).toHaveValue("Private edit");
    await expect(page.getByText("Draft 1 of 1")).toBeVisible();
    const clear = page.getByRole("button", { name: "Clear drafts" });
    page.once("dialog", (d) => d.dismiss());
    await clear.click();
    await expect(page.locator("#output")).toHaveValue("Private edit");
    page.once("dialog", (d) => d.accept());
    await clear.click();
    await expect(page.locator("#empty-state")).toBeVisible();
    await expect(page.locator("#output")).toHaveValue("");
    await expect(page.locator("#copy")).toBeDisabled();
    await expect(page.locator("#thoughts")).toHaveValue(
      "Thank Sam for meeting",
    );
    await page.unroute("**/api/generate");
    await page.locator("#generate").click();
    await expect(page.getByText("Draft 1 of 1")).toBeVisible();
  });

  test("navigation while waiting keeps the selected version and reload drops all drafts", async ({
    page,
  }) => {
    await page.locator("#output").fill("Original edit");
    await page.locator("#generate").click();
    await expect(page.getByText("Draft 2 of 2")).toBeVisible();
    const pending = new Promise((resolve) =>
      page.route("**/api/generate", resolve),
    );
    await page.locator("#generate").click();
    const route = await pending;
    await expect(
      page.getByRole("button", { name: "Clear drafts" }),
    ).toBeDisabled();
    await page.getByRole("button", { name: "Previous draft" }).click();
    await route.fulfill({ json: { text: "Third option" } });
    await expect(page.getByText("Draft 1 of 3")).toBeVisible();
    await expect(page.locator("#output")).toHaveValue("Original edit");
    await page.getByRole("button", { name: "View new draft" }).click();
    await expect(page.locator("#output")).toHaveValue("Third option");
    await page.reload();
    await expect(page.locator("#empty-state")).toBeVisible();
    await expect(page.locator("#output")).toHaveValue("");
    await expect(
      page.getByRole("button", { name: "Previous draft" }),
    ).toBeHidden();
  });
});

test.describe("reply context", () => {
  const paste = (page) =>
    page.getByRole("button", { name: "Paste email", exact: true });
  const original = (page) => page.locator("#context");

  // Keep browser permission and timing cases isolated from the system clipboard.
  async function setClipboard(page, text) {
    await page.evaluate((value) => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { readText: async () => value },
      });
    }, text);
  }

  test("reads on demand, includes a collapsed message and removes it by keyboard", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.reads = 0;
      Object.defineProperty(navigator, "clipboard", {
        value: {
          readText: async () => {
            window.reads++;
            return "Hi Sam,\r\nFriday?";
          },
        },
      });
    });
    await page.reload();
    await page.locator("#access-token").fill("browser-test-password");
    const requests = [];
    page.on("request", (request) => {
      if (request.method() === "POST") requests.push(request.postDataJSON());
    });
    await page.locator("#thoughts").fill("Yes, Friday works");
    await page.locator("#locale").selectOption("es-ES");
    await page.locator("#locale").selectOption("en-US");
    await expect(paste(page)).toBeVisible();
    expect(await page.evaluate(() => window.reads)).toBe(0);
    await paste(page).click();
    await expect(original(page)).toHaveValue("Hi Sam,\nFriday?");
    await expect(original(page)).toBeVisible();
    await page.locator(".context summary").click();
    await expect(original(page)).toBeHidden();
    await expect(
      page.getByText("Original email included", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("Review", { exact: true })).toBeVisible();
    await expect(page.locator("#context-count")).toHaveText("15 / 10,000");
    expect(requests).toHaveLength(0);
    await page.locator("#generate").click();
    await expect(page.locator("#output")).toHaveValue(/Hello Sam/);
    expect(requests[0].context).toBe("Hi Sam,\nFriday?");
    await page.locator("#output").fill("Personal edit");
    await page
      .getByRole("button", { name: "Remove", exact: true })
      .press("Enter");
    await expect(original(page)).toHaveValue("");
    await expect(page.locator("#thoughts")).toHaveValue("Yes, Friday works");
    await expect(page.locator("#output")).toHaveValue("Personal edit");
    await expect(page.locator("#access-token")).toHaveValue(
      "browser-test-password",
    );
    await page.locator("#thoughts").press("Control+Enter");
    await expect(page.locator("#draft-position")).toHaveText("Draft 2 of 2");
    expect(requests.map((payload) => payload.context)).toEqual([
      "Hi Sam,\nFriday?",
      "",
    ]);
    expect(await page.evaluate(() => window.reads)).toBe(1);
  });

  for (const scenario of ["denied", "unsupported", "empty", "non-text"]) {
    test(`${scenario} clipboard opens manual entry without losing the original`, async ({
      page,
    }) => {
      await page.locator(".context summary").click();
      await original(page).fill("Keep this message");
      await page.evaluate((mode) => {
        Object.defineProperty(navigator, "clipboard", {
          value:
            mode === "unsupported"
              ? undefined
              : {
                  readText: async () => {
                    if (mode === "denied")
                      throw new DOMException("Blocked", "NotAllowedError");
                    return mode === "empty" ? "  \n" : "";
                  },
                },
        });
      }, scenario);
      const replace = page.getByRole("button", {
        name: "Replace from clipboard",
      });
      await expect(replace).toBeVisible();
      await replace.click();
      await expect(original(page)).toBeFocused();
      await expect(original(page)).toHaveValue("Keep this message");
      await expect(page.locator("#context-message")).toContainText(/paste/i);
      await page.locator("#locale").selectOption("es-ES");
      await expect(page.locator("#context-message")).toContainText(/pega/i);
      await original(page).fill("Correo manual");
      await expect(page.locator("#context-message")).toBeHidden();
      await page.locator(".context summary").click();
      await expect(
        page.getByText("Correo original incluido", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Quitar", exact: true }),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    });
  }

  test("honors normalized length and asks before replacing an existing email", async ({
    page,
  }) => {
    const full = "x".repeat(9997) + "\r\n😀";
    await setClipboard(page, full);
    await expect(paste(page)).toBeVisible();
    await paste(page).click();
    await expect(page.locator("#context-count")).toHaveText("10,000 / 10,000");
    const replace = page.getByRole("button", {
      name: "Replace from clipboard",
    });
    await setClipboard(page, full + "!");
    await replace.click();
    await expect(page.locator("#context-message")).toContainText("10,000");
    await expect(original(page)).toHaveValue(full.replace("\r", ""));
    await setClipboard(page, "New email");
    page.once("dialog", (dialog) => dialog.dismiss());
    await replace.click();
    await expect(original(page)).toHaveValue(full.replace("\r", ""));
    page.once("dialog", (dialog) => dialog.accept());
    await replace.click();
    await expect(original(page)).toHaveValue("New email");
    await expect(page.locator("#context-count")).toHaveText("9 / 10,000");
  });

  test("uses the server limit for clipboard and manual paste without truncating", async ({
    page,
  }) => {
    await page.route("**/api/config", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: { ...(await response.json()), max_context_length: 8 },
      });
    });
    await page.reload();
    await expect(page.locator("#generate")).toBeEnabled();
    await setClipboard(page, "123456789");
    await expect(paste(page)).toBeVisible();
    await paste(page).click();
    await expect(original(page)).toHaveAttribute("maxlength", "8");
    await expect(original(page)).toHaveValue("");
    await expect(original(page)).toBeFocused();
    await original(page).fill("abc");
    const prevented = await original(page).evaluate((el) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", "123456");
      return !el.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    expect(prevented).toBe(true);
    await expect(page.locator("#context-message")).toContainText("8");
    await expect(original(page)).toHaveValue("abc");
  });

  for (const action of ["edit", "cancel", "remove"]) {
    test(`${action} invalidates a pending read and keeps generation consistent`, async ({
      page,
    }) => {
      await page.locator("#thoughts").fill("Thank Sam");
      const requests = [];
      page.on("request", (r) => {
        if (r.method() === "POST") requests.push(r.postDataJSON());
      });
      await page.evaluate(() => {
        Object.defineProperty(navigator, "clipboard", {
          value: {
            readText: () =>
              new Promise((resolve) => {
                window.finishRead = resolve;
              }),
          },
        });
      });
      await expect(paste(page)).toBeVisible();
      if (action === "remove") {
        await page.locator(".context summary").click();
        await original(page).fill("Remove me");
        await page
          .getByRole("button", { name: "Replace from clipboard" })
          .click();
      } else await paste(page).click();
      await expect(page.locator("#generate")).toBeDisabled();
      await page.locator("#thoughts").press("Control+Enter");
      await page
        .locator("#email-form")
        .evaluate((form) => form.requestSubmit());
      expect(requests).toHaveLength(0);
      if (action === "edit") {
        if (!(await original(page).isVisible()))
          await page.locator(".context summary").click();
        await original(page).fill("Newer edit");
      } else if (action === "cancel") {
        await page.getByRole("button", { name: "Cancel paste" }).click();
      } else
        await page.getByRole("button", { name: "Remove", exact: true }).click();
      await expect(page.locator("#generate")).toBeEnabled();
      await page.locator("#generate").click();
      const dialogs = [];
      page.on("dialog", async (dialog) => {
        dialogs.push(dialog.message());
        await dialog.dismiss();
      });
      await page.evaluate(() => window.finishRead("Late message"));
      await expect(page.locator("#output")).toHaveValue(/Hello Sam/);
      expect(dialogs).toEqual([]);
      const expected = action === "edit" ? "Newer edit" : "";
      await expect(original(page)).toHaveValue(expected);
      expect(requests.map((r) => r.context)).toEqual([expected]);
    });
  }
});

test.describe("mail handoff", () => {
  // Capture only the outgoing link. CI must never launch a real mail client.
  test.beforeEach(async ({ page }) => {
    await page.evaluate(() => {
      window.mailLinks = [];
      HTMLAnchorElement.prototype.click = function () {
        window.mailLinks.push(this.href);
      };
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async (text) => (window.copied = text) },
      });
    });
  });

  async function generate(page) {
    await page.locator("#thoughts").fill("Private notes for Sam");
    await page.locator("#generate").click();
    await expect(page.locator("#output")).toHaveValue(/Hello Sam/);
  }

  test("builds only encoded recipient, subject and body, with CRLF line breaks", async ({
    page,
  }) => {
    const links = await page.evaluate(async () => {
      const { buildMailto } = await import("/static/mailto.js");
      return [
        buildMailto({
          to: "alex+mlh@example.com",
          subject: "Café & plan #2 &bcc=other@example.com",
          body: " 100% + 😄\nA\rB\r\nC &? ",
        }),
        buildMailto({ to: "", subject: "", body: "Only me" }),
      ];
    });
    const url = new URL(links[0]);
    expect(url.protocol).toBe("mailto:");
    expect(decodeURIComponent(url.pathname)).toBe("alex+mlh@example.com");
    expect([...url.searchParams]).toEqual([
      ["subject", "Café & plan #2 &bcc=other@example.com"],
      ["body", " 100% + 😄\r\nA\r\nB\r\nC &? "],
    ]);
    expect(links[1]).toBe("mailto:?body=Only%20me");
  });

  test("rejects invalid recipients and header controls", async ({ page }) => {
    const accepted = await page.evaluate(async () => {
      const { buildMailto } = await import("/static/mailto.js");
      const invalid = [
        ...[
          "sam",
          "a@b.com,c@d.com",
          "a@b.com; c@d.com",
          "a@bad domain.com",
          "bad..name@x.com",
          "a@-bad.com",
          "a@@example.org",
          "a@example.org\nBcc:b@example.org",
          "\ta@example.org",
        ].map((to) => ({ to })),
        ...["One\nTwo", "a\rBcc: other", "hello\u0000", "A\u007fB"].map(
          (subject) => ({ subject }),
        ),
      ];
      return invalid.filter((fields) => {
        try {
          buildMailto({ to: "", subject: "", body: "Hello", ...fields });
          return true;
        } catch {
          return false;
        }
      });
    });
    expect(accepted).toEqual([]);
  });

  test("keeps addresses and edits per draft, out of generation and storage, then clears them", async ({
    page,
  }) => {
    const payloads = [];
    page.on("request", (r) => {
      if (r.method() === "POST") payloads.push(r.postDataJSON());
    });
    const open = page.getByRole("button", { name: "Open in Mail" });
    const to = page.getByLabel("To", { exact: true });
    const subject = page.getByLabel("Subject", { exact: true });
    await expect(open).toBeHidden();
    await generate(page);
    const options = page.locator("#mail-options summary");
    await expect(options).toHaveText("Add recipient or subject");
    await options.press("Enter");
    await page.keyboard.press("Tab");
    await expect(to).toBeFocused();
    await to.fill("alex+mlh@example.com");
    await subject.fill("Café & plan #2");
    await page.locator("#output").fill(" My edit\n100% ");
    await page.locator("#generate").click();
    await expect(page.locator("#draft-position")).toHaveText("Draft 2 of 2");
    await page.getByText("Add recipient or subject", { exact: true }).click();
    await expect(to).toHaveValue("");
    await expect(subject).toHaveValue("");
    await to.fill("b@example.org");
    await subject.fill("Second");
    await page.locator("#output").fill("Draft B");
    await page.locator("#previous-draft").click();
    await expect(to).toHaveValue("alex+mlh@example.com");
    await expect(subject).toHaveValue("Café & plan #2");
    await expect(page.locator("#output")).toHaveValue(" My edit\n100% ");
    await options.click();
    await expect(options).toContainText("alex+mlh@example.com");
    await open.press("Enter");
    await page.locator("#next-draft").click();
    await expect(to).toHaveValue("b@example.org");
    await expect(subject).toHaveValue("Second");
    await expect(page.locator("#output")).toHaveValue("Draft B");
    await open.click();
    const links = await page.evaluate(() => window.mailLinks);
    expect(links).toHaveLength(2);
    expect(decodeURIComponent(links[0])).toBe(
      "mailto:alex+mlh@example.com?subject=Café & plan #2&body= My edit\r\n100% ",
    );
    expect(links[1]).toBe("mailto:b@example.org?subject=Second&body=Draft%20B");
    expect(payloads).toHaveLength(2);
    for (const payload of payloads)
      expect(payload).toEqual({
        thoughts: "Private notes for Sam",
        tone: "professional",
        context: "",
        locale: "en-US",
      });
    expect(
      await page.evaluate(() =>
        Object.keys({ ...localStorage, ...sessionStorage }).filter(
          (k) => k !== "letterwell-locale",
        ),
      ),
    ).toEqual([]);
    page.once("dialog", (d) => d.accept());
    await page.locator("#clear-drafts").click();
    await expect(open).toBeHidden();
    await expect(page.locator("#mail-to")).toHaveValue("");
    await expect(page.locator("#mail-subject")).toHaveValue("");
  });

  test("uses submitted context even after removal and keeps the reply copyable", async ({
    page,
  }) => {
    await page.locator(".context summary").click();
    await page.locator("#context").fill("Original");
    await page.locator("#thoughts").fill("Thanks");
    const pending = new Promise((resolve) =>
      page.route("**/api/generate", resolve),
    );
    await page.locator("#generate").click();
    const route = await pending;
    await page.locator("#remove-context").click();
    await page.locator("#thoughts").fill("New message");
    await route.fulfill({ json: { text: "A reply" } });
    await page.locator("#output").fill("Edited reply");
    const copy = page.getByRole("button", { name: "Copy reply" });
    await expect(page.locator("#open-mail")).toBeHidden();
    await expect(page.locator("#mail-options")).toBeHidden();
    await copy.click();
    expect(await page.evaluate(() => window.copied)).toBe("Edited reply");
    await page.locator("#locale").selectOption("es-ES");
    await expect(page.locator("#copy")).toHaveText("Copiar respuesta");
    await page.unroute("**/api/generate");
    await generate(page);
    await page.locator(".context summary").click();
    await page.locator("#context").fill("Next original");
    await expect(page.locator("#open-mail")).toHaveText("Abrir en Mail");
    await expect(page.locator("#open-mail")).toBeVisible();
    await page.locator("#previous-draft").click();
    await expect(page.locator("#open-mail")).toBeHidden();
    await expect(page.locator("#copy")).toHaveText("Copiar respuesta");
  });

  test("a delayed copy never marks another draft as copied", async ({
    page,
  }) => {
    await generate(page);
    await page.locator(".context summary").click();
    await page.locator("#context").fill("Original");
    await page.locator("#generate").click();
    await expect(page.locator("#copy")).toHaveText("Copy reply");
    await page.evaluate(() => {
      navigator.clipboard.writeText = () =>
        new Promise((resolve) => {
          window.finishCopy = resolve;
        });
    });
    await page.locator("#copy").click();
    await page.locator("#previous-draft").click();
    await page.evaluate(() => window.finishCopy());
    expect(await page.locator("#copy").textContent()).toBe("Copy email");
  });

  test("editing an address during generation keeps the selected draft and focus", async ({
    page,
  }) => {
    await generate(page);
    await page.locator("#mail-options summary").click();
    const pending = new Promise((resolve) =>
      page.route("**/api/generate", resolve),
    );
    await page.locator("#generate").click();
    const route = await pending;
    const to = page.locator("#mail-to");
    await to.fill("new@example.com");
    await route.fulfill({ json: { text: "New draft" } });
    await expect(page.locator("#view-latest")).toBeVisible();
    await expect(to).toBeFocused();
    await expect(to).toHaveValue("new@example.com");
    await page.locator("#view-latest").click();
    await expect(to).toHaveValue("");
  });

  test("refuses a multiline header paste without silently changing a field", async ({
    page,
  }) => {
    await generate(page);
    await page.locator("#mail-options summary").click();
    const subject = page.locator("#mail-subject");
    await subject.fill("Keep this");
    const prevented = await subject.evaluate((field) => {
      const data = new DataTransfer();
      data.setData("text/plain", "Meeting\r\nBcc: other@example.com");
      return !field.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: data, cancelable: true }),
      );
    });
    expect(prevented).toBe(true);
    await expect(subject).toHaveValue("Keep this");
    await expect(page.locator("#mail-error")).toContainText("single line");
  });

  test("keeps copy available on invalid input and above the encoded limit", async ({
    page,
  }) => {
    await generate(page);
    const open = page.locator("#open-mail");
    const output = page.locator("#output");
    const problem = page.locator("#mail-error");
    await page.locator("#mail-options summary").click();
    await page.locator("#mail-to").fill("bad@");
    await open.click();
    await expect(problem).toContainText("one email address");
    await expect(page.locator("#mail-to")).toBeFocused();
    await expect(page.locator("#copy")).toBeEnabled();
    await page.locator("#mail-to").fill("");
    await output.fill("");
    await expect(open).toBeDisabled();
    const exact = "a".repeat(1800 - "mailto:?body=".length);
    await output.fill(exact);
    await open.click();
    expect(
      await page.evaluate(() => window.mailLinks.map((s) => s.length)),
    ).toEqual([1800]);
    const long = exact.slice(1) + "😄";
    await output.fill(long);
    await open.click();
    await expect(problem).toContainText("too long");
    await page.locator("#locale").selectOption("es-ES");
    await expect(problem).toContainText("demasiado largo");
    await page.locator("#copy").click();
    expect(await page.evaluate(() => window.copied)).toBe(long);
    expect(await page.evaluate(() => window.mailLinks.length)).toBe(1);
    await output.fill("Short");
    await expect(problem).toBeHidden();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
});

test.describe("refine draft", () => {
  const preset = (page, style) => page.locator(`[data-refine="${style}"]`);
  async function generate(page, notes = "Private notes") {
    await page.locator("#thoughts").fill(notes);
    await page.locator("#generate").click();
    await expect(page.locator("#output")).toHaveValue(/Hello Sam/);
    await expect(page.locator("#refine")).toBeVisible();
  }

  test("appends a revision of edited draft 1 with its language, address and earlier warnings", async ({
    page,
  }) => {
    await expect(page.locator("#refine")).toBeHidden();
    await generate(page, "Check the $250 fee");
    await expect(page.locator("#review")).toContainText("$250");
    const output = page.locator("#output");
    const edited = "  Dear Sam, I agree to $500.\nSincerely, Alex  ";
    await output.fill(edited);
    await page.locator("#mail-options summary").click();
    await page.locator("#mail-to").fill("private@example.com");
    await page.locator("#mail-subject").fill("Private subject");
    await page.locator("#locale").selectOption("es-ES");
    await page.locator(".context summary").click();
    await page.locator("#context").fill("Unrelated private email");
    await generate(page, "Other notes");
    await page.locator("#previous-draft").click();
    const requests = [];
    await page.route("**/api/generate", (route) => {
      requests.push(route.request());
      return route.fulfill({ json: { text: "Thanks, Sam. I agree to $500." } });
    });
    await expect(page.locator("#refine")).toContainText("Anthropic");
    await preset(page, "shorter").press("Enter");
    await expect(page.locator("#draft-position")).toHaveText("Borrador 3 de 3");
    expect(requests).toHaveLength(1);
    expect(requests[0].headers()["x-access-token"]).toBe(
      "browser-test-password",
    );
    expect(requests[0].postDataJSON()).toEqual({
      action: "refine",
      style: "shorter",
      draft: edited,
      locale: "en-US",
    });
    await expect(output).toHaveValue("Thanks, Sam. I agree to $500.");
    await expect(page.locator("#mail-to")).toHaveValue("private@example.com");
    await expect(page.locator("#mail-subject")).toHaveValue("Private subject");
    await expect(page.locator("#open-mail")).toBeVisible();
    await expect(page.locator("#review")).toBeHidden();
    await expect(page.locator("#draft-source")).toContainText(
      "borrador anterior",
    );
    await page.locator("#locale").selectOption("en-US");
    await expect(page.locator("#draft-source")).toContainText(
      "Compared with the previous draft",
    );
    await expect(page.locator("#earlier-warnings summary")).toContainText(
      "draft 1",
    );
    await page.locator("#earlier-warnings summary").click();
    await expect(page.locator("#earlier-warnings")).toContainText("$250");
    await page.locator("#view-source").click();
    await expect(output).toHaveValue(edited);
    await expect(page.locator("#draft-position")).toHaveText("Draft 1 of 3");
    await page.locator("#next-draft").click();
    await expect(page.locator("#copy")).toHaveText("Copy reply");
    expect(requests).toHaveLength(1);
  });

  test("uses custom instructions only on explicit request and carries reply mode forward", async ({
    page,
  }) => {
    await page.locator(".context summary").click();
    await page.locator("#context").fill("Original");
    await generate(page);
    await page.locator("#remove-context").click();
    const requests = [];
    page.on("request", (r) => {
      if (r.method() === "POST") requests.push(r.postDataJSON());
    });
    const more = page.locator("#refine-options summary");
    await more.press("Enter");
    for (const style of ["formal", "natural"])
      await expect(preset(page, style)).toBeEnabled();
    const instruction = page.locator("#refine-instruction");
    const apply = preset(page, "custom");
    await instruction.fill("  ");
    await expect(apply).toBeDisabled();
    await instruction.fill("😀".repeat(501));
    await expect(apply).toBeDisabled();
    await instruction.fill("😀".repeat(500));
    await expect(apply).toBeEnabled();
    await instruction.fill("Use a gentler greeting");
    expect(requests).toEqual([]);
    const draft = await page.locator("#output").inputValue();
    await apply.click();
    await expect(page.locator("#draft-position")).toHaveText("Draft 2 of 2");
    expect(requests).toEqual([
      {
        action: "refine",
        style: "custom",
        draft,
        locale: "en-US",
        instruction: "Use a gentler greeting",
      },
    ]);
    await expect(instruction).toHaveValue("");
    await expect(page.locator("#copy")).toHaveText("Copy reply");
    await page.locator("#thoughts").press("Control+Enter");
    await expect(page.locator("#draft-position")).toHaveText("Draft 3 of 3");
    expect(requests[1]).toEqual({
      thoughts: "Private notes",
      tone: "professional",
      context: "",
      locale: "en-US",
    });
    await expect(page.locator("#open-mail")).toBeVisible();
    await expect(page.locator("#draft-source")).toBeHidden();
  });

  test("checks the submitted draft and keeps earlier warnings through multiple refinements", async ({
    page,
  }) => {
    await generate(page, "Budget $250");
    await page.locator("#output").fill("Budget $500");
    await preset(page, "grammar").click();
    await expect(page.locator("#review")).toContainText("$500");
    await expect(page.locator("#review")).not.toContainText("$250");
    await expect(page.locator("#draft-source")).toContainText(
      "Compared with the previous draft",
    );
    await preset(page, "warmer").click();
    await expect(page.locator("#draft-position")).toHaveText("Draft 3 of 3");
    await expect(page.locator("#earlier-warnings summary")).toContainText(
      "draft 2",
    );
    await page.locator("#view-source").click();
    await expect(page.locator("#earlier-warnings summary")).toContainText(
      "draft 1",
    );
    await page.locator("#view-source").click();
    await expect(page.locator("#output")).toHaveValue("Budget $500");
  });

  test("blocks duplicate submits, keeps later typing and snapshots the original address", async ({
    page,
  }) => {
    await generate(page);
    await page.locator("#mail-options summary").click();
    const to = page.locator("#mail-to");
    await to.fill("first@example.com");
    const requests = [];
    await page.route("**/api/generate", (route) => {
      requests.push(route);
    });
    await page.evaluate(() => {
      document.querySelector('[data-refine="warmer"]').click();
      document.querySelector('[data-refine="shorter"]').click();
      document.querySelector("#email-form").requestSubmit();
    });
    await expect(page.locator("#generate")).toBeDisabled();
    await expect(preset(page, "grammar")).toBeDisabled();
    await expect(page.locator("#clear-drafts")).toBeDisabled();
    await to.fill("later@example.com");
    const output = page.locator("#output");
    await output.fill("Still writing.");
    await output.press("ArrowLeft");
    expect(requests).toHaveLength(1);
    await requests[0].fulfill({ json: { text: "Warmer version" } });
    await expect(page.locator("#view-latest")).toBeVisible();
    await expect(output).toBeFocused();
    expect(await output.evaluate((el) => el.selectionStart)).toBe(13);
    await expect(output).toHaveValue("Still writing.");
    await expect(to).toHaveValue("later@example.com");
    await page.locator("#view-latest").click();
    await expect(output).toHaveValue("Warmer version");
    await expect(to).toHaveValue("first@example.com");
    await page.locator("#view-source").click();
    await expect(output).toHaveValue("Still writing.");
    expect(requests).toHaveLength(1);
  });

  test("navigating mid-request keeps the chosen draft and links to the real source", async ({
    page,
  }) => {
    await generate(page);
    const output = page.locator("#output");
    await output.fill("First version");
    await generate(page);
    await output.fill("Second version");
    await page.locator("#refine-options summary").click();
    await page.locator("#refine-instruction").fill("Unused edit");
    const pending = new Promise((resolve) =>
      page.route("**/api/generate", resolve),
    );
    await preset(page, "natural").click();
    const route = await pending;
    expect(route.request().postDataJSON()).toEqual({
      action: "refine",
      style: "natural",
      draft: "Second version",
      locale: "en-US",
    });
    await page.locator("#previous-draft").click();
    await expect(page.locator("#refine-instruction")).toHaveValue("");
    await route.fulfill({ json: { text: "Refined second version" } });
    await expect(page.locator("#view-latest")).toBeVisible();
    await expect(output).toHaveValue("First version");
    await page.locator("#view-latest").click();
    await expect(output).toHaveValue("Refined second version");
    await page.locator("#view-source").click();
    await expect(output).toHaveValue("Second version");
    page.once("dialog", (dialog) => dialog.accept());
    await page.locator("#clear-drafts").click();
    await expect(page.locator("#refine")).toBeHidden();
    await expect(page.locator("#draft-source")).toBeHidden();
  });

  test("uses config limits, preserves oversized drafts and honors the access password", async ({
    page,
  }) => {
    await page.route("**/api/config", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: {
          ...(await response.json()),
          max_draft_length: 8,
          max_instruction_length: 4,
        },
      });
    });
    await page.reload();
    await page.locator("#access-token").fill("browser-test-password");
    await generate(page);
    const output = page.locator("#output");
    const shorter = preset(page, "shorter");
    await expect(shorter).toBeDisabled();
    await expect(page.locator("#refine-limit")).toContainText("8");
    await expect(page.locator("#copy")).toBeEnabled();
    await output.fill("  ");
    await expect(shorter).toBeDisabled();
    await output.fill("😀".repeat(8));
    await expect(shorter).toBeEnabled();
    await page.locator("#refine-options summary").click();
    await page.locator("#refine-instruction").fill("12345");
    await expect(preset(page, "custom")).toBeDisabled();
    await page.locator("#access-token").fill("");
    await shorter.click();
    await expect(page.locator("#access-token")).toBeFocused();
    await expect(page.locator("#draft-position")).toHaveText("Draft 1 of 1");
  });

  for (const [code, message] of [
    ["provider_refusal", "declined"],
    ["output_truncated", "cut short"],
  ]) {
    test(
      code + " keeps the selected draft and enables retry",
      async ({ page }) => {
        await generate(page);
        await page.locator("#output").fill("Keep my edits");
        await page.route("**/api/generate", (route) =>
          route.fulfill({
            status: code === "provider_refusal" ? 422 : 502,
            json: { code },
          }),
        );
        await preset(page, "grammar").click();
        await expect(page.locator("#refine-error")).toContainText(message);
        await expect(page.locator("#output")).toHaveValue("Keep my edits");
        await expect(page.locator("#draft-position")).toHaveText(
          "Draft 1 of 1",
        );
        await expect(preset(page, "grammar")).toBeEnabled();
        await expect(page.locator("#generate")).toBeEnabled();
      },
    );
  }
});

test.describe("eml import", () => {
  const fixture = (name) =>
    new URL("./fixtures/eml/" + name + ".eml", import.meta.url);
  const file = (text, name = "message.eml") => ({
    name,
    mimeType: "message/rfc822",
    buffer: Buffer.from(text),
  });
  const choose = (page, name) =>
    page.locator("#eml-file").setInputFiles(fileURLToPath(fixture(name)));
  const preview = (page) => page.locator("#eml-text");
  const use = (page) => page.locator("#eml-use");

  test("picker loads a local worker on demand and submits only the reviewed plain part", async ({
    page,
    context,
    baseURL,
  }) => {
    const requests = [];
    context.on("request", (r) => requests.push(r));
    await page.reload();
    await page.locator("#access-token").fill("browser-test-password");
    await page.locator("#thoughts").fill("Friday works");
    const picker = page.getByRole("button", { name: "Import .eml" });
    await expect(picker).toBeEnabled();
    expect(requests.some((r) => /eml-worker|postal-mime/.test(r.url()))).toBe(
      false,
    );
    const selecting = page.waitForEvent("filechooser");
    await picker.press("Enter");
    await (await selecting).setFiles(fileURLToPath(fixture("mixed")));
    await expect(preview(page)).toHaveValue("Can we meet Friday?");
    await expect(page.locator("#eml-from")).toContainText("sender@example.org");
    await expect(page.locator("#eml-subject")).toContainText("<img src=");
    await expect(page.locator("#eml-preview img")).toHaveCount(0);
    await expect(page.locator("#context")).toHaveValue("");
    await expect(page.locator("#generate")).toBeDisabled();
    await page.locator("#thoughts").press("Control+Enter");
    expect(requests.filter((r) => r.method() !== "GET")).toEqual([]);
    expect(
      requests.every(
        (r) => new URL(r.url()).origin === new URL(baseURL).origin,
      ),
    ).toBe(true);
    expect(requests.some((r) => r.url().endsWith("/eml-worker.js"))).toBe(true);
    await preview(page).fill("Can we meet Friday? After 2.");
    await use(page).press("Enter");
    await expect(page.locator("#context")).toHaveValue(
      "Can we meet Friday? After 2.",
    );
    await expect(preview(page)).toHaveValue("");
    await expect(page.locator("#eml-from")).toBeEmpty();
    await expect(page.locator("#eml-subject")).toBeEmpty();
    await expect(page.locator("#eml-file")).toHaveValue("");
    expect(requests.filter((r) => r.method() === "POST")).toHaveLength(0);
    await page.locator("#generate").click();
    await expect(page.locator("#output")).toHaveValue(/Hello Sam/);
    const posts = requests.filter((r) => r.method() === "POST");
    expect(posts).toHaveLength(1);
    expect(posts[0].postDataJSON()).toEqual({
      thoughts: "Friday works",
      tone: "professional",
      context: "Can we meet Friday? After 2.",
      locale: "en-US",
    });
    await expect(page.locator("#copy")).toHaveText("Copy reply");
    await expect(page.locator("#mail-to")).toHaveValue("");
    expect(
      requests.every(
        (r) => new URL(r.url()).origin === new URL(baseURL).origin,
      ),
    ).toBe(true);
  });

  test("drop decodes Spanish headers and quoted printable text, then cancel clears the preview", async ({
    page,
  }) => {
    await page.locator("#locale").selectOption("es-ES");
    await page.locator("#thoughts").fill("Aceptar");
    await expect(page.locator("#eml-open")).toBeEnabled();
    const transfer = await page.evaluateHandle(
      (text) => {
        const data = new DataTransfer();
        data.items.add(
          new File([text], "carta.EML", { type: "message/rfc822" }),
        );
        return data;
      },
      readFileSync(fixture("spanish"), "utf8"),
    );
    await page
      .locator(".reply-context")
      .dispatchEvent("drop", { dataTransfer: transfer });
    await expect(page.locator("#eml-from")).toContainText("Lucía García");
    await expect(page.locator("#eml-subject")).toHaveText(
      "Invitación al equipo",
    );
    await expect(preview(page)).toHaveValue(/¿Te viene bien.*14:30/);
    await expect(use(page)).toHaveText("Usar como correo original");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.locator("#eml-cancel").press("Enter");
    await expect(preview(page)).toHaveValue("");
    await expect(page.locator("#eml-from")).toBeEmpty();
    await expect(page.locator("#context")).toHaveValue("");
    await expect(page.locator("#thoughts")).toHaveValue("Aceptar");
    await expect(page.locator("#generate")).toBeEnabled();
  });

  test("keeps manual context until confirmed, and invalidates a preview on newer edits", async ({
    page,
  }) => {
    await page.locator(".context summary").click();
    const original = page.locator("#context");
    await original.fill("Existing context");
    await choose(page, "plain");
    await expect(preview(page)).toHaveValue(/We’d love/);
    page.once("dialog", (d) => d.dismiss());
    await use(page).click();
    await expect(original).toHaveValue("Existing context");
    await original.fill("New text");
    await expect(preview(page)).toBeHidden();
    await choose(page, "plain");
    await expect(preview(page)).toBeVisible();
    page.once("dialog", (d) => d.accept());
    await use(page).click();
    await expect(original).toHaveValue(/We’d love/);
    await expect(preview(page)).toBeHidden();
  });

  test("rejects HTML, attachments and malformed input with a manual fallback", async ({
    page,
  }) => {
    await page.locator(".context summary").click();
    await page.locator("#context").fill("Keep me");
    for (const name of ["html", "attachment", "malformed"]) {
      await choose(page, name);
      await expect(page.locator("#context-message")).toContainText(
        name === "html" ? /HTML/ : /paste/i,
      );
      await expect(page.locator("#context")).toHaveValue("Keep me");
      await expect(page.locator("#context")).toBeFocused();
      await expect(preview(page)).toBeHidden();
      await expect(page.locator("#generate")).toBeEnabled();
    }
    await page.locator("#locale").selectOption("es-ES");
    await expect(page.locator("#context-message")).toContainText(/pega/i);
  });

  test("checks size, extension and file count before starting a worker", async ({
    page,
  }) => {
    await page.evaluate(() => {
      window.workers = 0;
      window.Worker = class {
        constructor() {
          window.workers++;
        }
      };
    });
    const input = page.locator("#eml-file");
    await input.setInputFiles(file("a".repeat(2 * 1024 * 1024 + 1)));
    await expect(page.locator("#context-message")).toContainText("2 MiB");
    await input.setInputFiles(file("Text", "test.msg"));
    await expect(page.locator("#context-message")).toContainText(".eml");
    const transfer = await page.evaluateHandle(() => {
      const data = new DataTransfer();
      for (const name of ["first.eml", "second.eml"])
        data.items.add(new File(["data"], name));
      return data;
    });
    await page
      .locator(".reply-context")
      .dispatchEvent("drop", { dataTransfer: transfer });
    await expect(page.locator("#context-message")).toContainText("one .eml");
    expect(await page.evaluate(() => window.workers)).toBe(0);
  });

  test("rejects broken headers, excessive MIME parts and oversized headers", async ({
    page,
  }) => {
    const input = page.locator("#eml-file");
    for (const text of [
      "Subject: No separator\nThis is not a properly separated body",
      "Subject: " + "x".repeat(128 * 1024) + "\n\nBody",
      "Subject: Excessive parts\nContent-Type: multipart/mixed; boundary=b\n\n" +
        "--b\nContent-Type: text/plain\n\nHello\n".repeat(100) +
        "--b--",
    ]) {
      await input.setInputFiles(file(text));
      await expect(page.locator("#context-message")).toContainText(/paste/i);
      await expect(preview(page)).toBeHidden();
      await expect(page.locator("#context")).toHaveValue("");
    }
  });

  test("lets the writer shorten a long body without truncating it", async ({
    page,
  }) => {
    const long = "x".repeat(10001);
    await page
      .locator("#eml-file")
      .setInputFiles(file("Subject: Long\r\n\r\n" + long));
    await expect(preview(page)).toHaveValue(long);
    await expect(use(page)).toBeDisabled();
    await expect(page.locator("#eml-count")).toContainText("10,001");
    await preview(page).fill(" ");
    await expect(use(page)).toBeDisabled();
    await preview(page).fill(long.slice(1));
    await use(page).click();
    await expect(page.locator("#context")).toHaveValue(long.slice(1));
  });

  test("terminates delayed workers on cancel, manual edit and timeout", async ({
    page,
  }) => {
    await page.clock.install();
    await page.evaluate(() => {
      window.workers = [];
      window.Worker = class {
        constructor() {
          window.workers.push(this);
        }
        postMessage() {}
        terminate() {
          this.stopped = true;
        }
      };
    });
    await page.locator(".context summary").click();
    await page.locator("#context").fill("Original");
    await choose(page, "plain");
    await page.locator("#eml-cancel").click();
    await choose(page, "plain");
    await page.locator("#context").fill("New manual edit");
    await choose(page, "plain");
    await page.evaluate(() =>
      window.workers[0].onmessage?.({
        data: { text: "Late", from: "Old", subject: "Old" },
      }),
    );
    await expect(preview(page)).toBeHidden();
    await page.clock.fastForward(5100);
    await expect(page.locator("#context-message")).toContainText(/too long/i);
    expect(
      await page.evaluate(() => window.workers.map((w) => w.stopped)),
    ).toEqual([true, true, true]);
    await expect(page.locator("#context")).toHaveValue("New manual edit");
    await expect(page.locator("#generate")).toBeEnabled();
  });
});
