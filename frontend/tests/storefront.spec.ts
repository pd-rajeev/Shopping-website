import { expect, test } from "@playwright/test";

for (const width of [320, 390, 768, 1440]) {
  test(`storefront stays within a ${width}px viewport`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ["/", "/shop", "/products/sage-cotton-kurta-set"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if (path === "/" && (width === 390 || width === 1440)) {
        await page.screenshot({ path: testInfo.outputPath("home.png") });
      }
    }
  });
}

test.describe("phone shopping", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("keeps expanded filter choices and actions inside a narrow sheet", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 440 });
    await page.goto("/shop");
    await page.getByRole("button", { name: "Filter", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Filter products" });
    const category = sheet.getByRole("group", { name: "Category", exact: true });
    await category.locator("summary").click();
    const list = category.locator(".filter-choices");
    await expect(list).toBeVisible();
    const choice = category.locator('label:has(input[value="women"])');
    await choice.locator("span").evaluate((element) => {
      element.textContent = "An extra long category " + "label".repeat(24);
    });
    const dialogBox = (await sheet.boundingBox())!;
    const choiceBox = (await choice.boundingBox())!;
    const footer = (await sheet.getByRole("button", { name: "Apply filters" }).boundingBox())!;
    expect(choiceBox.x).toBeGreaterThanOrEqual(dialogBox.x);
    expect(choiceBox.x + choiceBox.width).toBeLessThanOrEqual(dialogBox.x + dialogBox.width);
    expect(footer.y + footer.height).toBeLessThanOrEqual(dialogBox.y + dialogBox.height);
    expect(await list.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(await list.evaluate((element) => element.clientWidth));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });

  test("finds a product and restores filters from the URL", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Search products" }).click();
    await page.getByRole("searchbox").fill("kurta");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Results for “kurta”");
    await page.getByRole("button", { name: "Filter", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Filter products" });
    const category = sheet.getByRole("group", { name: "Category", exact: true });
    const sizes = sheet.getByRole("group", { name: "Size or option", exact: true });
    await category.locator("summary").click();
    await category.getByRole("radio", { name: "Women's Wear" }).check();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(page.getByRole("button", { name: "Filter", exact: true })).toBeFocused();
    await page.getByRole("button", { name: "Filter", exact: true }).click();
    await expect(category.locator("summary")).toHaveText("All categories");
    await category.locator("summary").click();
    await category.getByRole("radio", { name: "Women's Wear" }).check();
    await sizes.locator("summary").click();
    await sizes.getByRole("radio", { name: "M", exact: true }).check();
    await sheet.getByLabel("In stock only").check();
    await sheet.getByRole("button", { name: "Apply filters" }).click();
    await expect(page.getByRole("link", { name: "Remove M filter" })).toBeVisible();
    await page.getByRole("combobox", { name: "Sort products" }).selectOption("price-asc");
    await expect(page).toHaveURL(/sort=price-asc/);
    await page.reload();
    await expect(page.getByRole("link", { name: "Remove M filter" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 3 }).first()).toHaveText("Rose Block Print Kurta");
  });

  test("chooses an available size and preserves bag and wishlist across reloads", async ({ page }) => {
    await page.goto("/products/sage-cotton-kurta-set");
    await page.getByRole("button", { name: "Next image", exact: true }).click();
    await expect(page.getByText("2 / 2").filter({ visible: true })).toBeVisible();
    await page.getByRole("button", { name: "Open fullscreen gallery" }).click();
    await expect(page.getByRole("dialog", { name: "Fullscreen image gallery" })).toBeVisible();
    await page.getByRole("button", { name: "Close fullscreen gallery" }).click();
    await page.getByRole("button", { name: "Save Sage Cotton Kurta Set to wishlist" }).click();
    await page.getByRole("button", { name: "Add to bag" }).click();
    await expect(page.getByRole("status")).toHaveText("Choose a size to add this item to your bag.");
    await expect(page.getByRole("button", { name: "XL", exact: true })).toBeDisabled();
    await page.getByRole("button", { name: "M", exact: true }).click();
    await page.getByRole("button", { name: "Add to bag" }).click();
    await page.getByRole("link", { name: "View bag" }).click();
    await expect(page.getByText("Sage · Size M")).toBeVisible();
    await page.getByRole("button", { name: "Increase quantity of Sage Cotton Kurta Set" }).click();
    await page.reload();
    await expect(page.getByRole("complementary", { name: "Bag summary" }).getByRole("status")).toHaveText("₹3,798");
    await page.getByRole("button", { name: "Remove Sage Cotton Kurta Set from bag" }).click();
    await expect(page.getByRole("heading", { name: "Your bag is empty" })).toBeVisible();
    await page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("link", { name: "Wishlist" }).click();
    await expect(page.getByRole("heading", { name: "Sage Cotton Kurta Set" })).toBeVisible();
  });
});
