<?php
// Render free demo: no real commerce or permanent storage.
$secret = getenv('LG_ADMIN_PASSWORD');
$hash = is_string($secret) && strlen($secret)>=16 ? password_hash($secret,PASSWORD_DEFAULT) : '';
return [
 'database'=>'/var/lib/lg-market/demo.sqlite',
 'admin_hash'=>$hash,
 'orders_enabled'=>false,
 'physical_enabled'=>false,
 'whish_enabled'=>false,
 'cod_enabled'=>false,
 'whish_instructions'=>'',
 'shipping_cents'=>null,
 'demo'=>true
];
