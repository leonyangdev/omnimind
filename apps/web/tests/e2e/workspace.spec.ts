import { expect, test } from "@playwright/test";

test("工作台可导航，移动端无横向溢出", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "OmniMind AI 工作台" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "掌柜智库" })
    .click();
  await expect(
    page.getByRole("heading", { name: "这里只预留了项目入口" }),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation").getByRole("link", { name: "掌柜智库" }),
  ).toHaveAttribute("aria-current", "page");
});

test("首屏携带资源，点击刷新通过浏览器发出同源请求", async ({
  page,
  request,
}) => {
  const documentResponse = await request.get("/demo");
  expect(await documentResponse.text()).toContain("示例使用指南.md");
  const requests: string[] = [];
  page.on("request", (entry) => {
    if (new URL(entry.url()).pathname === "/api/demo/resources")
      requests.push(entry.method());
  });
  await page.goto("/demo");
  await expect(page.getByText("示例使用指南.md")).toBeVisible();
  expect(requests).toEqual([]);
  const refreshed = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/demo/resources",
  );
  await page.getByRole("button", { name: "刷新列表" }).click();
  expect((await refreshed).ok()).toBeTruthy();
  await expect(page.getByText("3 条模拟资源")).toBeVisible();
  expect(requests).toEqual(["GET"]);
});

test("POST SSE 可逐段输出并完成", async ({ page }) => {
  await page.goto("/demo");
  const responsePromise = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/demo/stream",
  );
  await page.getByRole("button", { name: "开始推送" }).click();
  const response = await responsePromise;
  expect(response.request().method()).toBe("POST");
  expect(response.headers()["content-type"]).toContain("text/event-stream");
  const output = page.getByLabel("流式输出", { exact: true });
  await expect(output).toContainText("已连接到 OmniMind 演示流");
  await expect(page.getByText("接收中", { exact: true })).toBeVisible();
  await expect(page.getByText("已完成", { exact: true })).toBeVisible();
  await expect(output).toContainText("传输完成");
});

test("取消流式请求后可再发起请求并展示失败状态", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "开始推送" }).click();
  await expect(page.getByLabel("流式输出", { exact: true })).toContainText(
    "已连接到 OmniMind 演示流",
  );
  const aborted = page.waitForEvent("requestfailed", {
    predicate: (request) =>
      new URL(request.url()).pathname === "/api/demo/stream",
  });
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await aborted;
  await expect(page.getByText("已取消", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "模拟失败" }).click();
  const panel = page.getByRole("region", { name: "SSE 流式输出" });
  await expect(panel.getByRole("alert")).toContainText(
    "服务端发送了一个模拟错误",
  );
  await expect(page.getByText("已失败", { exact: true })).toBeVisible();
});
