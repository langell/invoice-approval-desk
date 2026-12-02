import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { chromium, type ConsoleMessage } from "playwright";

const htmlPath = path.resolve("dist/mcp-app.html");
const artifacts = process.env.ARTIFACT_DIR ?? "/opt/cursor/artifacts";

const server = createServer(async (req, res) => {
  if (req.url !== "/" && req.url !== "/index.html") {
    res.writeHead(404);
    res.end();
    return;
  }
  const html = await readFile(htmlPath);
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(html);
});

await new Promise<void>((resolve) => {
  server.listen(0, "127.0.0.1", () => resolve());
});

const address = server.address();
if (!address || typeof address === "string") {
  throw new Error("Could not bind the preview server.");
}
const url = `http://127.0.0.1:${address.port}/`;

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
const errors: string[] = [];

page.on("pageerror", (error) => {
  errors.push(error.message);
});
page.on("console", (message: ConsoleMessage) => {
  if (message.type() !== "error") return;
  const text = message.text();
  if (text.includes("favicon")) return;
  errors.push(text);
});

try {
  await page.goto(url, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Approval desk" }).waitFor();
  await page.getByRole("button", { name: /Helios Cloud Inc\./ }).waitFor();
  await page.getByRole("heading", { name: "PO mismatch" }).waitFor();
  const pending = await page.getByTestId("summary-pending").innerText();
  if (pending !== "5") throw new Error(`Expected 5 pending, saw ${pending}`);

  await page.screenshot({
    path: path.join(artifacts, "approval-desk-desktop.png"),
    fullPage: true,
  });

  await page.getByRole("button", { name: /Northwind Paper Co\./ }).click();
  await page.getByRole("heading", { name: "Northwind Paper Co." }).waitFor();
  await page.getByText("No exceptions.").waitFor();
  await page.getByTestId("approve").click();
  await page.getByTestId("status-line").waitFor();
  await page.getByText("Approved INV-10482").waitFor();
  const pendingAfter = await page.getByTestId("summary-pending").innerText();
  if (pendingAfter !== "4") throw new Error(`Expected 4 pending after approval, saw ${pendingAfter}`);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Needs Attention" }).click();
  await page.getByRole("button", { name: /Helios Cloud Inc\./ }).waitFor();
  await page.screenshot({
    path: path.join(artifacts, "approval-desk-mobile.png"),
    fullPage: true,
  });

  if (errors.length > 0) {
    throw new Error(`Console or page errors:\n${errors.join("\n")}`);
  }
  console.log(`Preview rendered at ${url}`);
  console.log(`Saved ${path.join(artifacts, "approval-desk-desktop.png")}`);
  console.log(`Saved ${path.join(artifacts, "approval-desk-mobile.png")}`);
} finally {
  await browser.close();
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}
