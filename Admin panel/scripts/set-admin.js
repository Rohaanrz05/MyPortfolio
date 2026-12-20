// Usage: ADMIN_USER=rohaan ADMIN_PASS='long passphrase' npm run set-admin
if (!process.env.ADMIN_PASS || process.env.ADMIN_PASS.length < 10) {
  console.error('Set ADMIN_PASS (10+ characters). Optionally ADMIN_USER.'); process.exit(1);
}
require('../database'); // ensureAdmin() applies ADMIN_USER / ADMIN_PASS
console.log('Admin credentials updated.');
