# Local Growth Market — server-backed development application

Status: NOT deployed. No real customer records, real credentials, orders or payments. Do not merge to GitHub Pages. The public main site remains its existing non-transactional site.

## Hosting decision
Portable PHP 8.1+ (prefer a supported PHP 8.3+ release), PDO SQLite, HTTPS, writable private directory outside the web document root, a way to set LG_MARKET_CONFIG for PHP, and scheduled backups are required. Confirm these features with the chosen commercial host before paying. SQLite is a starter single-store database; migrate to a managed relational database or WooCommerce if multi-vendor scale requires it. The app is not a WordPress plugin.

## Set up on commercial staging
1. Deploy the existing free resource files at their original root paths and the market-app directory at /market-app/. Do not deploy test-db.php or config.example.php publicly. Keep this deployment private (host authentication/IP restriction) until reviewed. Use HTTPS; reverse proxies must expose trusted HTTPS state correctly to PHP.
2. Create a private directory owned by the application user, permissions 0700, outside document root. Copy config.example.php there as config.php, with 0600 permissions. Set database to a real absolute private path. Set LG_MARKET_CONFIG to the absolute private config file path in the host PHP configuration. Never place the real config/database in the repository or web root.
3. Generate an administrator password hash locally with PHP password_hash and store only the hash in private config. Choose a strong unique password. No default credentials. Set all order/payment flags to false. Do not expose administration until configuration and security tests pass.
4. Open /market-app/ over HTTPS. Five existing free digital items are seeded once. Log in via Administration. Add an approved product, SKU, type, category, description, image path, sale price, cost, stock and private supplier. Keep inactive until approved; archive via unchecking active. The current app accepts local image paths, not image uploads.
5. Orders: stock is reserved on submitted physical order; a cancellation restores it once. Review pending reservations and cancel abandoned orders manually. Review delivery address and confirm stock with supplier before fulfillment. Paid digital files must be delivered manually after verified payment using a private delivery method; never publish them in the repository.
6. Enable orders only after updated policies, actual products, checkout testing, approved Whish/COD arrangements and confirmed shipping fee. The flat shipping rate is a starting assumption; do not enable if costs vary and are not covered. Payment status is manual and no provider API, charge, refund or automatic shipping is performed.
7. Before public launch verify tax/merchant obligations and consumer rights, choose retention and backup practices, set up monitoring, admin recovery and fraud/spam protection, review accessibility/security and test on real phones. Use a staging domain first; do not change existing DNS or deploy until approved.

## Test
From repository root run:
- php -l market-app/db.php
- php -l market-app/index.php
- php -l market-app/config.example.php
- php market-app/test-db.php
Then test over HTTPS: failed login throttling, CSRF, login/logout and timeout, product editing, inactive products, both sections, quantity and stale prices, stock reservation/cancellation, order confirmation, payment status, no public database access, mobile layout and backup/restore. Use synthetic orders only. Delete staging test data before launch.

## Scope and limitations
Implemented: PHP catalog and product details, password-authenticated single admin, product creation/edit/archive, SQLite schema, server-side cart, separate checkout by department, order reference, manual payment and fulfillment status, supplier/cost fields, simple gross sales summary, stock reservation. The PHP code is a development build and still requires real runtime and security testing. No customer accounts, automated digital downloads, live payment gateway, shipping tracking, supplier API, multi-vendor accounts, image upload, automated inventory sync, automatic expiration of reservations or multi-admin roles. No costs incurred and no existing website changes from this application.

See MARKET-LAUNCH.md for launch conditions. Current public policies explicitly exclude physical goods; they need review and update before accepting commercial orders.
