<?php
declare(strict_types=1);
function config(): array {
    $file = getenv('LG_MARKET_CONFIG');
    if (!$file || !is_file($file)) throw new RuntimeException('Private configuration is required.');
    $real = realpath($file); $root = realpath($_SERVER['DOCUMENT_ROOT'] ?? '');
    if (!$real || !$root || $real === $root || str_starts_with($real, $root.DIRECTORY_SEPARATOR)) throw new RuntimeException('Configuration must be outside the public document root.');
    $cfg = require $real;
    if (!is_array($cfg)) throw new RuntimeException('Invalid configuration.');
    return $cfg;
}
function database(array $cfg): PDO {
    $path = $cfg['database'] ?? '';
    $dir = is_string($path) ? realpath(dirname($path)) : false;
    $root = realpath($_SERVER['DOCUMENT_ROOT'] ?? '');
    if (!$dir || !$root || $dir === $root || str_starts_with($dir, $root.DIRECTORY_SEPARATOR) || is_link($path)) throw new RuntimeException('Database must be outside the public document root.');
    $db = new PDO('sqlite:'.$path, null, null, [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
    @chmod($path,0600);
    $db->exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
    $db->exec("CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY, sku TEXT UNIQUE NOT NULL, type TEXT NOT NULL CHECK(type IN ('digital','physical')),
        name TEXT NOT NULL, category TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
        image TEXT NOT NULL DEFAULT '', free_link TEXT NOT NULL DEFAULT '',
        price_cents INTEGER NOT NULL CHECK(price_cents>=0), cost_cents INTEGER NOT NULL DEFAULT 0 CHECK(cost_cents>=0),
        stock INTEGER NOT NULL DEFAULT 0 CHECK(stock>=0), active INTEGER NOT NULL DEFAULT 0 CHECK(active IN (0,1)),
        supplier TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY, reference TEXT UNIQUE NOT NULL, type TEXT NOT NULL CHECK(type IN ('digital','physical')),
        customer TEXT NOT NULL, contact TEXT NOT NULL, address TEXT NOT NULL DEFAULT '',
        payment TEXT NOT NULL CHECK(payment IN ('whish','cod')),
        payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK(payment_status IN ('unpaid','paid','refunded')),
        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','fulfilled','cancelled')),
        subtotal_cents INTEGER NOT NULL, shipping_cents INTEGER NOT NULL DEFAULT 0, total_cents INTEGER NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS order_items (
        order_id INTEGER NOT NULL REFERENCES orders(id), product_id INTEGER NOT NULL REFERENCES products(id),
        name TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity>0), price_cents INTEGER NOT NULL, cost_cents INTEGER NOT NULL,
        PRIMARY KEY(order_id,product_id)
    );
    CREATE TABLE IF NOT EXISTS login_limits (fingerprint TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires INTEGER NOT NULL);");
    return $db;
}
function categories(string $type): array {
    return $type==='physical'?['الإلكترونيات والإكسسوارات','المنزل والمطبخ','الهدايا والمناسبات','الجمال والعناية الشخصية','الأزياء والإكسسوارات','الأطفال والألعاب','الرياضة واللياقة','المكتب والقرطاسية']:['تعليم','أدوات','ألعاب','أعمال وتسويق','كتب إلكترونية','قوالب وتصاميم'];
}
function seed(PDO $db): void {
    $rows=[
      ['math6','مفاتيح الرياضيات — الصف السادس','تعليم','/grade6_math_cover.jpg','/math_grade6_review.pdf'],
      ['math7','Grade 7 Mathematics Review Pack','تعليم','/grade7_math_cover.jpg','/grade7_math_review_en.pdf'],
      ['teacher','دفتر الأستاذ الذكي','أدوات','/teacher-desk-cover.jpg','/teacher-desk.html'],
      ['minfeena','مين فينا؟','ألعاب','/a_realistic_high_quality_cozy_indoor_photo_style.png','/min-feena.html'],
      ['guide','Digital Product Launch Guide','أعمال وتسويق','/file_00000000e32082108ff8574e3a1cc7f8.png','/digital-product-guide.html']
    ];
    $db->exec("CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY,value TEXT NOT NULL)");
    $db->beginTransaction();
    try {
        $mark=$db->prepare("INSERT OR IGNORE INTO settings(name,value) VALUES('seeded','1')");$mark->execute();
        if ($mark->rowCount()===1) {
            $q=$db->prepare("INSERT OR IGNORE INTO products(sku,type,name,category,image,free_link,price_cents,active) VALUES(?,'digital',?,?,?,?,0,1)");
            foreach($rows as $row)$q->execute($row);
        }
        $db->commit();
    } catch(Throwable $e){$db->rollBack();throw $e;}
}
