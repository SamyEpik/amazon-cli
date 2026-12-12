import pc from 'picocolors';
import { withSession, type SessionOptions } from '../browser/session.js';
import { SubscribePage } from '../pages/subscribe.page.js';
import { validateAsin } from '../utils/validate.js';
import { formatJson } from '../ui/formatters.js';

interface SubscribeListOpts extends SessionOptions {
  output?: string;
}

export async function subscribeListCommand(opts: SubscribeListOpts): Promise<void> {
  const isJson = opts.output === 'json';
  await withSession(opts, async (page) => {
    const subscribePage = new SubscribePage(page);

    if (!isJson) console.log(pc.dim('\n  Loading subscriptions...\n'));
    const subscriptions = await subscribePage.listSubscriptions();

    if (isJson) {
      console.log(formatJson(subscriptions));
      return;
    }

    if (subscriptions.length === 0) {
      console.log(pc.dim('  No active Subscribe & Save subscriptions.\n'));
      return;
    }

    console.log(pc.bold('  Subscribe & Save\n'));
    for (const sub of subscriptions) {
      const title = sub.title.length > 55 ? sub.title.slice(0, 52) + '...' : sub.title;
      console.log(pc.bold(`  ${sub.index + 1}. ${title}`));
      if (sub.frequency) console.log(`     ${pc.dim('Frequency:')} ${sub.frequency}`);
      if (sub.nextDelivery) console.log(`     ${pc.dim('Next:')}      ${pc.cyan(sub.nextDelivery)}`);
      if (sub.price) console.log(`     ${pc.dim('Price:')}     ${pc.green(sub.price)}`);
      console.log('');
    }
  });
}

export async function subscribeInfoCommand(asin: string, opts: SubscribeListOpts): Promise<void> {
  validateAsin(asin);
  const isJson = opts.output === 'json';
  await withSession(opts, async (page) => {
    const subscribePage = new SubscribePage(page);

    if (!isJson) console.log(pc.dim(`\n  Checking Subscribe & Save for ${asin}...\n`));
    const info = await subscribePage.getProductSnsInfo(asin);

    if (isJson) {
      console.log(formatJson(info));
      return;
    }

    if (!info.available) {
      console.log(pc.yellow('  Subscribe & Save is not available for this product.\n'));
      return;
    }

    console.log(`  ${pc.dim('S&S Price:')} ${info.price ? pc.green(info.price) : pc.dim('N/A')}`);
    if (info.frequencies.length > 0) {
      console.log(`  ${pc.dim('Frequencies:')}`);
      for (let i = 0; i < info.frequencies.length; i++) {
        const isDefault = info.selectedFrequency != null && info.frequencies[i] === info.selectedFrequency;
        console.log(`    ${i + 1}. ${info.frequencies[i]}${isDefault ? pc.dim(' (default)') : ''}`);
      }
    }
    console.log('');
  });
}

export async function subscribeAddCommand(asin: string, opts: SessionOptions & { frequency?: number }): Promise<void> {
  validateAsin(asin);
  await withSession(opts, async (page) => {
    const subscribePage = new SubscribePage(page);
    // CLI uses 1-based; no --frequency keeps the frequency the product page preselects.
    const frequencyIndex = opts.frequency !== undefined ? opts.frequency - 1 : undefined;

    console.log(pc.dim(`\n  Subscribing to ${asin}...\n`));
    const success = await subscribePage.subscribeToProduct(asin, frequencyIndex);

    if (success) {
      console.log(pc.green('  Subscribed and added to cart!\n'));
    } else {
      console.log(pc.yellow('  Could not subscribe. Product may not support Subscribe & Save.\n'));
    }
  });
}
