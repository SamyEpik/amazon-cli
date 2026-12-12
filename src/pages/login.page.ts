import type { Page } from 'playwright';
import { BasePage } from './base.page.js';
import pc from 'picocolors';
import { amazonUrl, getMarketplace, isMarketplaceUrl, signInUrl } from '../core/marketplace.js';

export class LoginPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async navigateToLogin(): Promise<void> {
    await this.navigateTo(signInUrl());
  }

  async waitForManualLogin(timeoutMs = 300000): Promise<boolean> {
    console.log(pc.cyan(`\n  Please log in to ${getMarketplace().name} in the browser window.`));
    console.log(pc.dim('  Complete 2FA if prompted. This will wait up to 5 minutes.\n'));

    const startTime = Date.now();
    while (Date.now() - startTime < timeoutMs) {
      await new Promise((r) => setTimeout(r, 2000));

      const url = this.page.url();
      if (isMarketplaceUrl(url) && !url.includes('/ap/signin') && !url.includes('/ap/mfa')) {
        if (await this.isAuthenticated()) {
          return true;
        }
      }
    }
    return false;
  }

  async ensureLoggedIn(): Promise<boolean> {
    await this.navigateTo(amazonUrl());
    return this.isAuthenticated();
  }
}
