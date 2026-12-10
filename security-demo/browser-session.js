const { chromium } = require('playwright');

async function launchHeadlessSession({ profileDir, offline = false } = {}) {
  // No channel or executablePath: Playwright selects its dedicated headless shell.
  // Never fall back to an installed macOS browser app, even in headless mode.
  let browser, context;
  try {
    if (profileDir) {
      context = await chromium.launchPersistentContext(profileDir, { headless: true, viewport: null, offline });
      browser = context.browser();
    } else {
      browser = await chromium.launch({ headless: true });
      context = await browser.newContext({ viewport: null, offline });
    }
    const page = context.pages()[0] || await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    let closing;
    return {
      cdp,
      setOffline: value => context.setOffline(value),
      close: () => (closing ||= (profileDir ? context.close() : browser.close()))
    };
  } catch (error) {
    if (browser) await browser.close().catch(() => {});
    throw error;
  }
}

module.exports = { launchHeadlessSession };
