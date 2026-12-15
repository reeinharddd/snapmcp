/**
 * Browser lifecycle, SSRF guards, and the screenshot primitives every
 * capture funnels through. Split out of renderer.ts.
 */
import playwright from "playwright";
import path from "path";
import fs from "fs";
import type { SnapConfig } from "../config.js";
import { assertSafeRequestUrl, isPrivateIpAddress } from "../security.js";
import { startValidatingProxy, type ValidatingProxy } from "../proxy.js";
import { logger } from "../logger.js";
import { installSyntheticContent } from "../synthetic.js";
import { detectChrome, type ChromeProfile } from "../browser.js";
export interface PageScreenshotOptions {
  type?: 'png' | 'jpeg';
  quality?: number;
  fullPage?: boolean;
  omitBackground?: boolean;
  clip?: { x: number; y: number; width: number; height: number };
}

/** Optional targeting for captureBrowser: capture one element, a clip rectangle, and/or wait for a selector after navigation. */
export interface BrowserCaptureOptions {
  selector?: string;
  clip?: { x: number; y: number; width: number; height: number };
  waitFor?: string;
  waitTimeoutMs?: number;
}

let _browser: playwright.Browser | null = null;
let _browserPromise: Promise<playwright.Browser> | null = null;
let _browserKey: string | undefined;
let _persistentContext: playwright.BrowserContext | null = null;
let _proxy: ValidatingProxy | null = null;

/**
 * Start the local validating proxy used to pin DNS for URL captures.
 *
 * Chromium resolves DNS itself and re-resolves it on every redirect hop, so
 * the address snapmcp validated is not necessarily the address Chromium
 * connects to. The proxy resolves and validates every target itself and
 * connects to the pinned IP literal, which removes the rebinding window.
 */
async function ensureProxy(config: SnapConfig): Promise<ValidatingProxy | null> {
  if (!config.ssrfProtection) return null;
  if (_proxy) return _proxy;
  const proxy = await startValidatingProxy({
    isPrivateAddress: isPrivateIpAddress,
    onAudit: (event, detail) => {
      logger.audit({ event, severity: "warn", detail, source: "ssrf_proxy" });
    },
  });
  _proxy = proxy;
  return proxy;
}

function launchOptions(config: SnapConfig): playwright.LaunchOptions {
  const opts: playwright.LaunchOptions = { headless: true };
  if (config.chromeExecutable) {
    opts.executablePath = config.chromeExecutable;
  } else if (config.chromeChannel) {
    opts.channel = config.chromeChannel;
  }
  return opts;
}

function findChromeProfile(profiles: ChromeProfile[] | undefined, requested: string): ChromeProfile | undefined {
  const normalized = requested.trim().toLowerCase();
  return profiles?.find(
    (profile) =>
      profile.key.toLowerCase() === normalized || profile.name.toLowerCase() === normalized,
  );
}

async function launchBrowser(config: SnapConfig): Promise<playwright.Browser> {
  const opts = launchOptions(config);

  // Route every Chromium request through the validating proxy so the target
  // address is resolved and pinned by snapmcp, never by the browser.
  const proxy = await ensureProxy(config);
  if (proxy) {
    opts.args = [...(opts.args ?? []), ...proxy.chromiumArgs];
  }

  if (config.chromeProfile) {
    const detected = detectChrome();
    let userDataDir: string | undefined;
    let profileKey: string | undefined;

    if (path.isAbsolute(config.chromeProfile)) {
      userDataDir = path.resolve(config.chromeProfile);
    } else {
      const profile = findChromeProfile(detected.profiles, config.chromeProfile);
      if (!profile || !detected.userDataDir) {
        throw new Error(
          `Chrome profile "${config.chromeProfile}" was not found. Use a profile key such as "Default" or "Profile 1".`,
        );
      }
      userDataDir = detected.userDataDir;
      profileKey = profile.key;
    }

    if (!detected.executablePath) {
      throw new Error("A system Chrome installation is required when SNAPMCP_CHROME_PROFILE is used");
    }
    if (!config.chromeExecutable && !config.chromeChannel) {
      opts.executablePath = detected.executablePath;
    }
    if (profileKey) {
      opts.args = [...(opts.args ?? []), `--profile-directory=${profileKey}`];
    }

    const context = await playwright.chromium.launchPersistentContext(userDataDir, {
      ...opts,
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: config.deviceScale,
      serviceWorkers: "block",
    });
    const browser = context.browser();
    if (!browser) throw new Error("Chromium closed immediately after launch");
    _persistentContext = context;
    return browser;
  }

  return playwright.chromium.launch(opts);
}

/** Identity of every config field that changes how Chromium is launched. */
function browserLaunchKey(config: SnapConfig): string {
  return JSON.stringify({
    executable: config.chromeExecutable ?? "",
    channel: config.chromeChannel ?? "",
    profile: config.chromeProfile ?? "",
    ssrfProtection: config.ssrfProtection,
  });
}

export async function getBrowser(config: SnapConfig): Promise<playwright.Browser> {
  const key = browserLaunchKey(config);
  if (_browserPromise && _browserKey === key) return _browserPromise;
  if (_browserPromise) {
    // Launch-relevant config changed (executable, channel, profile, or the
    // SSRF validating proxy): the cached browser was launched with the old
    // options, so close it and relaunch instead of silently reusing the
    // wrong executable. (Regression: cliTest on macOS reused a browser
    // launched by an earlier test and never saw the bad executablePath.)
    await closeBrowser();
  }
  _browserKey = key;
  _browserPromise = launchBrowser(config).then((b) => {
    _browser = b;
    return b;
  }).catch((err) => {
    _browserPromise = null;
    _browserKey = undefined;
    throw err;
  });
  return _browserPromise;
}

/**
 * Return the persistent browser context used by explicit profile mode.
 * Pages created from this context share the selected profile's storage.
 */
export async function getPersistentContext(
  config: SnapConfig,
): Promise<playwright.BrowserContext> {
  if (!config.chromeProfile) {
    throw new Error("Persistent browser context requested without SNAPMCP_CHROME_PROFILE");
  }
  await getBrowser(config);
  if (!_persistentContext) {
    throw new Error(
      "The browser was already launched without profile mode; restart snapmcp with SNAPMCP_CHROME_PROFILE configured",
    );
  }
  return _persistentContext;
}

export async function closeBrowser(): Promise<void> {
  const pending = _browserPromise;
  _browserPromise = null;
  _browserKey = undefined;
  const target = pending
    ? await pending.catch(() => null)
    : _browser;
  _browser = null;
  _persistentContext = null;
  if (target) await target.close();
  const proxy = _proxy;
  _proxy = null;
  if (proxy) await proxy.close();
}

/* ── SSRF route guard ── */

/**
 * Intercept every request a page makes (navigation, redirects, img/script/fetch)
 * and abort any that resolve to private/internal hosts when SSRF protection is on.
 * Re-validation per request closes redirect- and subresource-based bypasses that
 * the initial validateUrl on the main URL cannot see.
 */
async function installRouteGuard(page: playwright.Page, config: SnapConfig): Promise<void> {
  if (!config.ssrfProtection) return;
  await page.route("**/*", async (route) => {
    try {
      await assertSafeRequestUrl(route.request().url(), true);
      await route.continue();
    } catch {
      await route.abort("blockedbyclient");
    }
  });
}

/** Synthetic captures never load network resources. */
async function installSyntheticNetworkGuard(page: playwright.Page): Promise<void> {
  await page.route("**/*", async (route) => {
    try {
      const protocol = new URL(route.request().url()).protocol;
      if (protocol === "data:" || protocol === "blob:" || protocol === "about:") {
        await route.continue();
        return;
      }
    } catch {
      // Block malformed URLs.
    }
    await route.abort("blockedbyclient");
  });
}

/* ── HTML → screenshot (PNG or JPEG) ── */

/**
 * Re-encode a PNG buffer as WebP in a throwaway JS-enabled page (Chromium
 * canvas encoder). Synthetic screenshot pages run with JavaScript disabled,
 * so conversion always happens in its own isolated page, never in the
 * captured document.
 */
async function convertPngToWebp(config: SnapConfig, png: Buffer): Promise<Buffer> {
  const browser = await getBrowser(config);
  const context = await browser.newContext({ javaScriptEnabled: true });
  const page = await context.newPage();
  try {
    const base64 = await page.evaluate(async (data: string) => {
      const img = new Image();
      img.src = "data:image/png;base64," + data;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas 2d context unavailable");
      ctx.drawImage(img, 0, 0);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/webp", 0.85),
      );
      if (!blob) throw new Error("WebP encoding returned no data");
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = "";
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      return btoa(binary);
    }, png.toString("base64"));
    return Buffer.from(base64, "base64");
  } finally {
    await page.close();
    await context.close();
  }
}

export async function screenshotHtml(
  html: string,
  outputPath: string,
  config: SnapConfig,
  selector = ".frame",
  minWidth = 400,
  options?: { allowJs?: boolean; prepare?: (page: playwright.Page) => Promise<void>; rawContent?: boolean },
): Promise<void> {
  const browser = await getBrowser(config);
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: config.deviceScale,
    // JavaScript stays disabled for every synthetic capture except the
    // diagram renderer, which opts in explicitly (see captureDiagram).
    javaScriptEnabled: options?.allowJs ?? false,
    serviceWorkers: "block",
  });
  const page = await context.newPage();

  try {
    await installSyntheticNetworkGuard(page);
    if (options?.rawContent) {
      // Diagram captures only: the caller supplies its own CSP meta in the
      // HTML (inline script for the vendored library). The network guard
      // above still blocks every external request.
      await page.setContent(html);
    } else {
      await installSyntheticContent(page, html);
    }
    if (options?.prepare) await options.prepare(page);

    const box = await page.evaluate(
      ({ sel }) => {
        const el = document.querySelector(sel) as HTMLElement | null;
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { width: Math.ceil(r.width), height: Math.ceil(r.height) };
      },
      { sel: selector },
    );

    if (!box) {
      // Fall back to body when selector not found (minimal frame mode)
      const bodyBox = await page.evaluate(() => {
        const b = document.querySelector('body') as HTMLElement | null;
        if (!b) return null;
        const r = b.getBoundingClientRect();
        return { width: Math.ceil(r.width), height: Math.ceil(r.height) };
      });
      if (!bodyBox) throw new Error('No captureable element found');
      const pad = config.padding + 8;
      await page.setViewportSize({
        width: Math.max(minWidth, bodyBox.width + pad),
        height: Math.max(600, bodyBox.height + pad),
      });
    } else {
      // Use padding from config (around the frame itself)
      const pad = config.padding + 8;
      await page.setViewportSize({
        width: Math.max(minWidth, box.width + pad),
        height: Math.max(600, box.height + pad),
      });
    }
    await page.waitForTimeout(100);

    // Element to capture: prefer selector, fall back to body
    const el = await page.$(selector) ?? await page.$('body');
    if (!el) throw new Error('No captureable element found');

    if (config.format === "webp") {
      const png = await el.screenshot({ type: "png" });
      fs.writeFileSync(outputPath, await convertPngToWebp(config, png));
    } else {
      const opts: Parameters<typeof el.screenshot>[0] = { path: outputPath };
      if (config.format === "jpeg") {
        opts.type = "jpeg";
        opts.quality = config.quality;
      }
      await el.screenshot(opts);
    }
  } finally {
    await page.close();
    await context.close();
  }
}

/* ── Browser URL → screenshot ── */

export async function screenshotPage(
  url: string,
  outputPath: string,
  fullPage: boolean,
  width: number,
  height: number,
  config: SnapConfig,
  options?: BrowserCaptureOptions,
): Promise<void> {
  const persistent = config.chromeProfile
    ? await getPersistentContext(config)
    : null;
  const context = persistent ?? await (await getBrowser(config)).newContext({
    viewport: { width, height },
    deviceScaleFactor: config.deviceScale,
    // Playwright request interception does not cover service-worker traffic.
    // Blocking workers keeps those requests inside the route guard's model.
    serviceWorkers: "block",
  });
  const page = await context.newPage();

  try {
    if (persistent) {
      await page.setViewportSize({ width, height });
    }
    await installRouteGuard(page, config);
    await page.goto(url, { waitUntil: "networkidle", timeout: config.timeout });

    if (options?.waitFor) {
      await page.waitForSelector(options.waitFor, {
        state: "visible",
        timeout: options.waitTimeoutMs ?? config.timeout,
      });
    }

    const formatOpts: PageScreenshotOptions =
      config.format === "jpeg"
        ? { type: "jpeg" as const, quality: config.quality }
        : {};

    if (options?.selector) {
      const el = await page.$(options.selector);
      if (!el) throw new Error("Selector not found: " + options.selector);
      if (config.format === "webp") {
        const png = await el.screenshot({ type: "png" });
        fs.writeFileSync(outputPath, await convertPngToWebp(config, png));
      } else {
        await el.screenshot({ path: outputPath, ...formatOpts });
      }
      return;
    }

    const screenshotOpts: PageScreenshotOptions = {
      fullPage: options?.clip ? false : fullPage,
      ...(options?.clip ? { clip: options.clip } : {}),
      ...formatOpts,
    };
    if (config.format === "webp") {
      const png = await page.screenshot({ type: "png", fullPage: screenshotOpts.fullPage, ...(screenshotOpts.clip ? { clip: screenshotOpts.clip } : {}) });
      fs.writeFileSync(outputPath, await convertPngToWebp(config, png));
    } else {
      await page.screenshot({ path: outputPath, ...screenshotOpts });
    }
  } finally {
    await page.close();
    if (!persistent) await context.close();
  }
}

/* ── URL → PDF ── */

export async function capturePdfInternal(
  url: string,
  outputPath: string,
  width: number,
  height: number,
  config: SnapConfig,
): Promise<string> {
  const persistent = config.chromeProfile
    ? await getPersistentContext(config)
    : null;
  const context = persistent ?? await (await getBrowser(config)).newContext({
    viewport: { width, height },
    // Keep worker traffic visible to Playwright's request guard. Service
    // workers are not intercepted by page.route(), so they are blocked here.
    serviceWorkers: "block",
  });
  const page = await context.newPage();

  try {
    if (persistent) {
      await page.setViewportSize({ width, height });
    }
    await installRouteGuard(page, config);
    await page.goto(url, { waitUntil: "networkidle", timeout: config.timeout });
    await page.pdf({ path: outputPath, format: "A4", printBackground: true });
  } finally {
    await page.close();
    if (!persistent) await context.close();
  }
  return outputPath;
}

/** Render trusted, generated HTML to a PDF in an isolated synthetic context. */
export async function captureHtmlToPdf(
  html: string,
  outputPath: string,
  config: SnapConfig,
): Promise<string> {
  const browser = await getBrowser(config);
  const context = await browser.newContext({
    viewport: { width: 1280, height: 1080 },
    javaScriptEnabled: false,
    serviceWorkers: "block",
  });
  const page = await context.newPage();

  try {
    await installSyntheticNetworkGuard(page);
    await installSyntheticContent(page, html);
    await page.emulateMedia({ media: "print" });
    await page.pdf({
      path: outputPath,
      format: "A4",
      printBackground: true,
      margin: { top: "20mm", bottom: "20mm", left: "15mm", right: "15mm" },
    });
  } finally {
    await page.close();
    await context.close();
  }

  return outputPath;
}

/* ── Output directory management ── */

