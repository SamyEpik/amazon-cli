import pc from 'picocolors';
import { withSession, type SessionOptions } from '../browser/session.js';
import { GroceryPage } from '../pages/grocery.page.js';
import { formatJson } from '../ui/formatters.js';
import { listAddresses } from '../core/address.js';

interface AddressListOpts extends SessionOptions {
  output?: string;
}

export async function addressListCommand(opts: AddressListOpts): Promise<void> {
  const isJson = opts.output === 'json';
  await withSession(opts, async (page) => {
    if (!isJson) console.log(pc.dim('\n  Loading addresses...\n'));

    const addressData = await listAddresses(page);

    if (isJson) {
      console.log(formatJson(addressData));
      return;
    }

    if (addressData.length === 0) {
      console.log(pc.yellow('  No saved addresses found.\n'));
      return;
    }

    addressData.forEach((addr, i) => {
      const label = addr.isDefault ? pc.green(' (default)') : '';
      console.log(pc.bold(`  ${i + 1}. ${addr.lines[0]}${label}`));
      for (const line of addr.lines.slice(1)) {
        console.log(pc.dim(`     ${line}`));
      }
      console.log('');
    });
  });
}

export async function addressSetCommand(query: string, opts: SessionOptions): Promise<void> {
  await withSession(opts, async (page) => {
    const groceryPage = new GroceryPage(page);

    console.log(pc.dim(`\n  Setting delivery address to "${query}"...\n`));
    const success = await groceryPage.setAddress(query);

    if (success) {
      console.log(pc.green(`  Delivery address updated!\n`));
    } else {
      console.log(pc.yellow(`  Could not find address matching "${query}". Use \`amz address list\` to see saved addresses.\n`));
    }
  });
}
