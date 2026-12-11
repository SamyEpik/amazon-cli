import { chromium, type BrowserContext, type Page } from 'playwright';
import fs from 'node:fs';
import { CHROME_PROFILE_DIR, ensureDataDir } from '../utils/paths.js';
import { getMarketplace } from '../core/marketplace.js';
import { loadConfig } from '../store/config-store.js';

export interface SessionOptions {
  headless?: boolean;
  timeout?: number;
  debug?: boolean;
}

let context: BrowserContext | null = null;
let currentPage: Page | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;

const IDLE_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes

export async function getContext(opts: SessionOptions = {}): Promise<BrowserContext> {
  if (context) return context;

  ensureDataDir();

  const launchOptions = {
    headless: opts.headless ?? false,
    viewport: { width: 1280, height: 900 },
    locale: getMarketplace().locale,
    args: ['--disable-blink-features=AutomationControlled'],
    timeout: opts.timeout ?? 30000,
  };

  const browserPath = process.env.AMZ_BROWSER_PATH || loadConfig().browserPath;
  if (browserPath) {
    context = await chromium.launchPersistentContext(CHROME_PROFILE_DIR, { ...launchOptions, executablePath: browserPath });
    return context;
  }

  try {
    context = await chromium.launchPersistentContext(CHROME_PROFILE_DIR, { ...launchOptions, channel: 'chrome' });
  } catch (err) {
    // Google Chrome is not installed: fall back to a system Chromium.
    const fallback = SYSTEM_CHROMIUM_PATHS.find((p) => fs.existsSync(p));
    if (!fallback || !/not found|doesn't exist|ENOENT/i.test(String(err))) throw err;
    context = await chromium.launchPersistentContext(CHROME_PROFILE_DIR, { ...launchOptions, executablePath: fallback });
  }

  return context;
}

const SYSTEM_CHROMIUM_PATHS = [
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/snap/bin/chromium',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
];

export async function getPage(opts: SessionOptions = {}): Promise<Page> {
  const ctx = await getContext(opts);
  if (currentPage && !currentPage.isClosed()) return currentPage;

  const pages = ctx.pages();
  currentPage = pages.length > 0 ? pages[0] : await ctx.newPage();
  return currentPage;
}

export async function closeSession(): Promise<void> {
  clearIdleTimer();
  if (context) {
    await context.close();
    context = null;
    currentPage = null;
  }
}

export async function withSession<T>(opts: SessionOptions, fn: (page: Page) => Promise<T>): Promise<T> {
  const page = await getPage(opts);
  try {
    return await fn(page);
  } finally {
    await closeSession();
  }
}

// Idle timeout management for long-lived sessions (MCP)
export function resetIdleTimer(): void {
  clearIdleTimer();
  idleTimer = setTimeout(async () => {
    await closeSession();
  }, IDLE_TIMEOUT_MS);
}

function clearIdleTimer(): void {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
}

// Graceful cleanup on process signals
function setupCleanup(): void {
  const cleanup = async () => {
    await closeSession();
    process.exit(0);
  };
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
}

setupCleanup();
