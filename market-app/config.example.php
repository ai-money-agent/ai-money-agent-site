<?php
// Copy to a private directory OUTSIDE the website document root.
// Set LG_MARKET_CONFIG to the absolute path of the copied file.
// Generate the hash locally: php -r 'echo password_hash(readline("Password: "), PASSWORD_DEFAULT), PHP_EOL;'
// Never commit a real password, hash, private path or customer data.
return [
    'database' => '/ABSOLUTE/PRIVATE/PATH/market.sqlite',
    'admin_hash' => '',
    'orders_enabled' => false,
    'physical_enabled' => false,
    'whish_enabled' => false,
    'cod_enabled' => false,
    'whish_instructions' => '',
    'shipping_cents' => null, // set confirmed flat rate, or keep null to disable physical orders
];
