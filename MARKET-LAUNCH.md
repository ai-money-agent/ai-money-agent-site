# Local Growth Market — launch checklist

This is an unpublished development branch, not a production e-commerce deployment. GitHub Pages does not permit hosting an online business or e-commerce site. Keep main and the existing live site unchanged. Deploy the storefront to a commercial hosting service after approval; keep the same domain by planning DNS migration separately.

## Included
- market.html: Arabic mobile-first two-section catalog, search, category and price filters, cart, separate digital/physical order summaries, manual WhatsApp inquiry checkout (disabled until enabled).
- market-catalog.js: five verified existing free digital items, no invented stock/prices, physical catalog initially disabled. Price is integer USD cents; active and inStock must be true for orderable inventory. Free items are opened directly.
- Existing homepage and global guide preserved, with market navigation added only to this branch.

## Before commercial launch
1. Choose commercial hosting; test the site on staging with HTTPS. Do not deploy this branch to GitHub Pages. Preserve the existing free PDF URLs and all other tools.
2. Confirm products, image rights, supplier stock, SKU, sale price, actual cost, delivery zones/fees and return process. Add an approved product object in market-catalog.js with id, type ("digital" or "physical"), category, name, description, priceCents, active, inStock, optional image/details. Never store paid downloadable assets or customer data in the public repository.
3. Update delivery, refund, terms and privacy pages for physical goods, including merchant identity, consumer rights, shipping cost/time, defects/returns, handling addresses and courier disclosures. Existing policy explicitly excludes physical shipping. Obtain appropriate legal review and verify tax obligations.
4. Confirm Whish merchant/payment arrangements and cash-on-delivery contract; do not promise COD until courier agrees. Checkout is a WhatsApp inquiry, not a confirmed order or payment gateway. Collect shipping details only through an approved private process after confirming the order. Do not collect card details.
5. Test both product types, mixed cart, add/remove/quantity, search, filters, no stock, mobile layout and WhatsApp message. Confirm payment manually before delivering paid files. Protect paid digital assets outside the public repository.
6. Only then set physicalEnabled to true for physical sales and salesEnabled to true for manual order inquiries. Remove development noindex after approval and update the preview wording and metadata. Recheck policies and actual availability.
7. Future production system: WooCommerce or equivalent for server-side products, price/stock validation, order database, secure payment/webhooks, authenticated downloads, shipping rates, admin dashboard, tracking and eventual multi-vendor onboarding. No automatic supplier integration is included.

## Current limits
No payment processor, automated fulfillment, backend order tracking or supplier API integration. Cart is local to the browser; merchant must verify all order details manually. No paid products are currently listed. The branch is safe to review but not live.
