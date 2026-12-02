<?php
declare(strict_types=1);
require __DIR__.'/db.php';
header('Content-Type: text/html; charset=UTF-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: same-origin');
header("Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
header('X-Robots-Tag: noindex');
if (empty($_SERVER['HTTPS']) || $_SERVER['HTTPS']==='off') {http_response_code(503);exit('HTTPS is required.');}
ini_set('session.use_strict_mode','1');ini_set('session.use_only_cookies','1');
session_name('LGMarketSession');
session_set_cookie_params(['path'=>'/market-app/','secure'=>true,'httponly'=>true,'samesite'=>'Lax']);
session_start();
try {$cfg=config();$db=database($cfg);seed($db);} catch(Throwable $e){http_response_code(503);exit('Local Growth Market: private configuration is not ready.');}
if (!isset($_SESSION['csrf'])) $_SESSION['csrf']=bin2hex(random_bytes(32));
if (!empty($_SESSION['admin']) && time()-(int)($_SESSION['admin_at']??0)>1800) {unset($_SESSION['admin'],$_SESSION['admin_at']);}
if (!empty($_SESSION['admin'])) $_SESSION['admin_at']=time();
function h($value): string {return htmlspecialchars((string)$value,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');}
function m(int $c): string {return '$'.number_format($c/100,2);}
function field(string $key,int $max=300): string {$v=$_POST[$key]??'';if(!is_string($v))throw new RuntimeException('بيانات غير صالحة.');$v=trim($v);if(strlen($v)>$max)throw new RuntimeException('النص أطول من المسموح.');return $v;}
function integer(string $key,int $min,int $max): int {$v=filter_var($_POST[$key]??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>$min,'max_range'=>$max]]);if($v===false)throw new RuntimeException('أدخل رقماً صالحاً.');return $v;}
function cents(string $key): int {$v=field($key,16);if(!preg_match('/^\d{1,6}(?:\.\d{1,2})?$/D',$v))throw new RuntimeException('أدخل سعراً صحيحاً بالدولار.');$parts=explode('.',$v);return (int)$parts[0]*100+(int)str_pad($parts[1]??'',2,'0');}
function asset(string $v): string {if($v!==''&&!preg_match('~^/[a-zA-Z0-9_./-]+$~D',$v))throw new RuntimeException('استخدم مسار ملف محلي صالحاً.');if(str_starts_with($v,'//')||str_contains($v,'..'))throw new RuntimeException('مسار غير صالح.');return $v;}
function csrf(): string {return '<input type="hidden" name="csrf" value="'.h($_SESSION['csrf']).'">';}
function admin(): void {if(empty($_SESSION['admin']))throw new RuntimeException('يلزم تسجيل دخول الإدارة.');}
function go(string $path): never {header('Location: '.$path, true,303);exit;}
function flash(string $s): void {$_SESSION['flash']=$s;}
function product(PDO $db,int $id): ?array {$q=$db->prepare('SELECT * FROM products WHERE id=?');$q->execute([$id]);return $q->fetch()?:null;}
function enabled(array $cfg,string $type): bool {return !empty($cfg['orders_enabled'])&&($type==='digital'?(!empty($cfg['whish_enabled'])&&trim((string)($cfg['whish_instructions']??''))!==''):(!empty($cfg['physical_enabled'])&&is_int($cfg['shipping_cents']??null)&&$cfg['shipping_cents']>=0&&(!empty($cfg['cod_enabled'])||(!empty($cfg['whish_enabled'])&&trim((string)($cfg['whish_instructions']??''))!==''))));}
function cartRows(PDO $db,string $type): array {$rows=[];foreach(($_SESSION['cart']??[]) as $id=>$qty){$p=product($db,(int)$id);if($p&&$p['type']===$type&&$p['active']&&$p['price_cents']>0&&is_int($qty)&&$qty>0){$p['qty']=$qty;$rows[]=$p;}}return $rows;}
function subtotal(array $rows): int {return array_sum(array_map(fn($r)=>(int)$r['price_cents']*(int)$r['qty'],$rows));}
$type=($_GET['type']??'digital')==='physical'?'physical':'digital';
$view=is_string($_GET['view']??null)?$_GET['view']:'shop';
$error='';
if($_SERVER['REQUEST_METHOD']==='POST'){
 try {
    $token=$_POST['csrf']??null;
    if(!is_string($token)||!hash_equals($_SESSION['csrf'],$token))throw new RuntimeException('انتهت الجلسة. حدّث الصفحة.');
    $action=field('action',30);
    if($action==='login'){
        $hash=(string)($cfg['admin_hash']??'');
        if($hash==='')throw new RuntimeException('الإدارة غير مفعلة بعد. عيّن كلمة مرور خاصة من إعدادات الاستضافة أولاً.');
        $key=hash('sha256',(string)($_SERVER['REMOTE_ADDR']??'unknown'));
        $now=time();
        $db->prepare('DELETE FROM login_limits WHERE expires<=?')->execute([$now]);
        $q=$db->prepare('SELECT attempts FROM login_limits WHERE fingerprint=?');$q->execute([$key]);$attempts=(int)$q->fetchColumn();
        $global=(int)$db->query('SELECT COALESCE(SUM(attempts),0) FROM login_limits')->fetchColumn();
        if($attempts>=5||$global>=40)throw new RuntimeException('محاولات كثيرة. حاول لاحقاً.');
        $db->prepare('INSERT INTO login_limits(fingerprint,attempts,expires) VALUES(?,1,?) ON CONFLICT(fingerprint) DO UPDATE SET attempts=attempts+1')->execute([$key,$now+900]);
        if(!password_verify(field('password',1024),$hash))throw new RuntimeException('بيانات الدخول غير صحيحة.');
        $db->prepare('DELETE FROM login_limits WHERE fingerprint=?')->execute([$key]);
        session_regenerate_id(true);$_SESSION['csrf']=bin2hex(random_bytes(32));$_SESSION['admin']=true;$_SESSION['admin_at']=time();go('?view=admin');
    }
    if($action==='logout'){admin();unset($_SESSION['admin'],$_SESSION['admin_at']);session_regenerate_id(true);$_SESSION['csrf']=bin2hex(random_bytes(32));go('?view=admin');}
    if($action==='save_product'){
        admin();$id=integer('id',0,PHP_INT_MAX);$pt=field('type',10);$name=field('name',240);$sku=field('sku',80);$category=field('category',180);
        if(!in_array($pt,['digital','physical'],true)||$name===''||!preg_match('/^[a-zA-Z0-9_-]{1,80}$/D',$sku)||!in_array($category,categories($pt),true))throw new RuntimeException('تحقق من الاسم والرمز والتصنيف.');
        $price=cents('price');$cost=cents('cost');$stock=integer('stock',0,1000000);$image=asset(field('image',400));$free=asset(field('free_link',400));$active=isset($_POST['active'])?1:0;
        if($price>0&&$free!=='')throw new RuntimeException('لا تضع روابط الملفات المدفوعة في الكتالوج العام.');
        if($pt==='physical'&&$price===0)throw new RuntimeException('أدخل سعر المنتج المادي.');
        $values=[$sku,$pt,$name,$category,field('description',10000),$image,$free,$price,$cost,$stock,$active,field('supplier',300)];
        if($id){$old=product($db,$id);if(!$old)throw new RuntimeException('المنتج غير موجود.');if($old['type']!==$pt)throw new RuntimeException('لا يمكن تغيير نوع منتج قائم؛ أنشئ منتجاً جديداً.');$q=$db->prepare('UPDATE products SET sku=?,type=?,name=?,category=?,description=?,image=?,free_link=?,price_cents=?,cost_cents=?,stock=?,active=?,supplier=?,updated_at=CURRENT_TIMESTAMP WHERE id=?');$values[]=$id;}else{$q=$db->prepare('INSERT INTO products(sku,type,name,category,description,image,free_link,price_cents,cost_cents,stock,active,supplier) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');}
        $q->execute($values);flash('تم حفظ المنتج.');go('?view=admin');
    }
    if($action==='cart_add'||$action==='cart_qty'){
        $id=integer('id',1,PHP_INT_MAX);$p=product($db,$id);$qty=$action==='cart_add'?((int)($_SESSION['cart'][$id]??0)+1):integer('qty',0,99);
        if($qty===0){unset($_SESSION['cart'][$id]);go('?view=cart&type='.$type);}
        if(!$p||!$p['active']||$p['type']!==$type||$p['price_cents']<=0||$qty>99||($p['type']==='physical'&&$qty>$p['stock']))throw new RuntimeException('الكمية أو المنتج غير متاح.');
        $_SESSION['cart'][$id]=$qty;flash('تم تحديث السلة.');go('?view=cart&type='.$type);
    }
    if($action==='checkout'){
        if(!enabled($cfg,$type))throw new RuntimeException('الطلبات غير مفعلة حالياً.');
        $customer=field('customer',240);$contact=field('contact',180);$address=$type==='physical'?field('address',1000):'';$pay=field('payment',10);
        if($customer===''||$contact===''||($type==='physical'&&$address===''))throw new RuntimeException('أكمل بيانات الطلب.');
        if(!(($pay==='whish'&&!empty($cfg['whish_enabled'])&&trim((string)($cfg['whish_instructions']??''))!=='')||($pay==='cod'&&$type==='physical'&&!empty($cfg['cod_enabled']))))throw new RuntimeException('طريقة الدفع غير متاحة.');
        if(!isset($_POST['agree']))throw new RuntimeException('يرجى قراءة الشروط والخصوصية والموافقة على إرسال الطلب.');
        $db->exec('BEGIN IMMEDIATE');
        try{
          $rows=cartRows($db,$type);if(!$rows)throw new RuntimeException('السلة فارغة أو تغير التوفر.');
          $expected=integer('expected_total',0,PHP_INT_MAX);$sub=subtotal($rows);$shipping=$type==='physical'?(int)$cfg['shipping_cents']:0;
          if($expected!==$sub+$shipping)throw new RuntimeException('تغير الإجمالي. راجع السلة قبل الطلب.');
          foreach($rows as $r){if($type==='physical'){$q=$db->prepare('UPDATE products SET stock=stock-? WHERE id=? AND stock>=? AND active=1');$q->execute([$r['qty'],$r['id'],$r['qty']]);if($q->rowCount()!==1)throw new RuntimeException('تغير المخزون. راجع السلة.');}}
          $ref='LG-'.strtoupper(bin2hex(random_bytes(8)));
          $db->prepare('INSERT INTO orders(reference,type,customer,contact,address,payment,subtotal_cents,shipping_cents,total_cents) VALUES(?,?,?,?,?,?,?,?,?)')->execute([$ref,$type,$customer,$contact,$address,$pay,$sub,$shipping,$sub+$shipping]);
          $oid=(int)$db->lastInsertId();$q=$db->prepare('INSERT INTO order_items(order_id,product_id,name,quantity,price_cents,cost_cents) VALUES(?,?,?,?,?,?)');
          foreach($rows as $r)$q->execute([$oid,$r['id'],$r['name'],$r['qty'],$r['price_cents'],$r['cost_cents']]);
          $db->exec('COMMIT');foreach($rows as $r)unset($_SESSION['cart'][$r['id']]);
          $_SESSION['receipt']=['reference'=>$ref,'payment'=>$pay,'total'=>$sub+$shipping];go('?view=receipt');
        }catch(Throwable $e){$db->exec('ROLLBACK');throw $e;}
    }
    if($action==='order_update'){
      admin();$id=integer('id',1,PHP_INT_MAX);$status=field('status',20);$payStatus=field('payment_status',20);
      if(!in_array($status,['pending','confirmed','fulfilled','cancelled'],true)||!in_array($payStatus,['unpaid','paid','refunded'],true))throw new RuntimeException('حالة غير صالحة.');
      $db->exec('BEGIN IMMEDIATE');
      try {
        $q=$db->prepare('SELECT * FROM orders WHERE id=?');$q->execute([$id]);$o=$q->fetch();if(!$o)throw new RuntimeException('الطلب غير موجود.');
        $allowed=['pending'=>['pending','confirmed','cancelled'],'confirmed'=>['confirmed','fulfilled','cancelled'],'fulfilled'=>['fulfilled'],'cancelled'=>['cancelled']];
        if(!in_array($status,$allowed[$o['status']],true))throw new RuntimeException('انتقال الحالة غير مسموح.');
        $allowedPay=['unpaid'=>['unpaid','paid'],'paid'=>['paid','refunded'],'refunded'=>['refunded']];
        if(!in_array($payStatus,$allowedPay[$o['payment_status']],true))throw new RuntimeException('انتقال الدفع غير مسموح.');
        if($status==='fulfilled'&&$o['payment']==='whish'&&$payStatus!=='paid')throw new RuntimeException('أكد دفع Whish قبل التسليم.');
        if($status==='cancelled'&&$o['status']!=='cancelled'&&$o['type']==='physical'){$db->prepare('UPDATE products SET stock=stock+(SELECT quantity FROM order_items WHERE order_id=? AND product_id=products.id) WHERE id IN (SELECT product_id FROM order_items WHERE order_id=?)')->execute([$id,$id]);}
        $db->prepare('UPDATE orders SET status=?,payment_status=? WHERE id=?')->execute([$status,$payStatus,$id]);$db->exec('COMMIT');
      }catch(Throwable $e){$db->exec('ROLLBACK');throw $e;}flash('تم تحديث الطلب.');go('?view=admin&tab=orders');
    }
    throw new RuntimeException('الإجراء غير معروف.');
 }catch(PDOException $e){$error='تعذر حفظ البيانات. تحقق من الرمز الفريد أو حاول مجدداً.';}catch(RuntimeException $e){$error=$e->getMessage();}catch(Throwable $e){$error='حدث خطأ. حاول مجدداً.';}
}
$notice=$_SESSION['flash']??'';unset($_SESSION['flash']);
?>
<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Local Growth Market</title><style>
*{box-sizing:border-box}body{margin:0;background:#f4f7f5;color:#18362a;font:16px/1.65 Arial,sans-serif}main,nav{max-width:1080px;margin:auto;padding:16px}header{background:white;border-bottom:1px solid #d8e6de}nav{display:flex;gap:10px;align-items:center;flex-wrap:wrap}nav strong{margin-inline-end:auto}a{color:#087849}h1,h2,h3{line-height:1.3}button,.btn{display:inline-block;background:#087849;color:white;border:0;border-radius:10px;padding:11px 15px;text-decoration:none;font:inherit;font-weight:bold;cursor:pointer;min-height:44px}.alt{background:white;color:#087849;border:1px solid #087849}.panel,article{background:white;border:1px solid #d9e6de;border-radius:16px;padding:18px;margin-bottom:15px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:12px}.grid article{margin:0}.grid img,.detail-img{width:100%;max-height:250px;object-fit:contain;background:#edf5ef;border-radius:12px}label{display:block;margin:9px 0}input:not([type=checkbox]),select,textarea{display:block;width:100%;padding:10px;border:1px solid #b8cec1;border-radius:8px;font:inherit;background:white}textarea{min-height:90px}.line{display:flex;gap:9px;flex-wrap:wrap;align-items:center}.line>*{flex:1}.price{font-size:25px;font-weight:bold;color:#087849}.muted{color:#54695e;font-size:14px}.notice{background:#e7f7ee;padding:12px;border-radius:10px}.error{background:#fff0ec;padding:12px;border:1px solid #d89880;border-radius:10px}.tablewrap{overflow-x:auto}table{width:100%;border-collapse:collapse}td,th{text-align:right;padding:10px;border-bottom:1px solid #dce8e0}footer{text-align:center;padding:20px}button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #19804b;outline-offset:2px}@media(max-width:550px){main,nav{padding:12px}.line{display:block}.line>*{margin-bottom:8px}}
</style></head><body><header><nav><strong dir="ltr">Local Growth Market</strong><a class="btn alt" href="?type=digital">رقمي</a><a class="btn alt" href="?type=physical">مادي</a><a class="btn" href="?view=cart&amp;type=<?=h($type)?>">السلة</a><a href="?view=admin">الإدارة</a></nav></header><main>
<?php if(!empty($cfg["demo"])):?><p class="notice">نسخة تجريبية: البيانات مؤقتة وقد تُمسح عند توقف الخدمة. لا تستخدم بيانات عملاء أو منتجات حقيقية. البيع والدفع معطلان.</p><?php endif;?>
<?php if($notice!==''):?><p class="notice"><?=h($notice)?></p><?php endif;if($error!==''):?><p class="error" role="alert"><?=h($error)?></p><?php endif;?>
<?php if($view==='admin'): ?>
<h1>لوحة الإدارة</h1>
<?php if(empty($_SESSION['admin'])): ?>
<form method="post" class="panel"><?=csrf()?><input type="hidden" name="action" value="login"><label>كلمة مرور الإدارة<input name="password" type="password" required autocomplete="current-password"></label><button>تسجيل الدخول</button></form>
<?php else: $tab=($_GET['tab']??'')==='orders'?'orders':'products';?>
<div class="line"><a class="btn alt" href="?view=admin">المنتجات والمخزون</a><a class="btn alt" href="?view=admin&amp;tab=orders">الطلبات</a><form method="post"><?=csrf()?><input type="hidden" name="action" value="logout"><button>خروج</button></form></div>
<div class="grid"><?php foreach(['products'=>'المنتجات','orders'=>'الطلبات'] as $table=>$label):?><article><h3><?=h($label)?></h3><div class="price"><?=h($db->query('SELECT COUNT(*) FROM '.$table)->fetchColumn())?></div></article><?php endforeach;?><article><h3>المبالغ المدفوعة والمسلمة</h3><div class="price"><?=m((int)$db->query("SELECT COALESCE(SUM(total_cents),0) FROM orders WHERE payment_status='paid' AND status='fulfilled'")->fetchColumn())?></div><p class="muted">إيراد إجمالي وليس ربحاً صافياً.</p></article></div>
<?php if($tab==='products'):
$edit=filter_var($_GET['edit']??0,FILTER_VALIDATE_INT);$p=$edit?product($db,(int)$edit):null;$p=$p?:['id'=>0,'sku'=>'','type'=>'physical','name'=>'','category'=>'المنزل والمطبخ','description'=>'','image'=>'','free_link'=>'','price_cents'=>0,'cost_cents'=>0,'stock'=>0,'active'=>0,'supplier'=>''];?>
<form method="post" class="panel"><?=csrf()?><input type="hidden" name="action" value="save_product"><input type="hidden" name="id" value="<?=h($p['id'])?>"><h2><?= $p['id']?'تعديل منتج':'إضافة منتج' ?></h2>
<div class="line"><label>رمز SKU<input name="sku" required maxlength="80" value="<?=h($p['sku'])?>"></label><label>النوع<select name="type"><?php foreach(['digital'=>'رقمي','physical'=>'مادي'] as $v=>$label):?><option value="<?=h($v)?>" <?=$p['type']===$v?'selected':''?>><?=h($label)?></option><?php endforeach;?></select></label></div>
<label>الاسم<input name="name" required value="<?=h($p['name'])?>"></label><label>التصنيف<select name="category"><?php foreach(['digital','physical'] as $t):?><optgroup label="<?=$t==='digital'?'رقمي':'مادي'?>"><?php foreach(categories($t) as $cat):?><option <?=$p['category']===$cat?'selected':''?>><?=h($cat)?></option><?php endforeach;?></optgroup><?php endforeach;?></select></label>
<label>الوصف والمواصفات<textarea name="description"><?=h($p['description'])?></textarea></label>
<div class="line"><label>سعر البيع بالدولار<input name="price" inputmode="decimal" required value="<?=h(number_format($p['price_cents']/100,2,'.',''))?>"></label><label>التكلفة بالدولار<input name="cost" inputmode="decimal" required value="<?=h(number_format($p['cost_cents']/100,2,'.',''))?>"></label><label>المخزون المادي<input name="stock" type="number" min="0" max="1000000" required value="<?=h($p['stock'])?>"></label></div>
<label>مسار الصورة المحلية<input name="image" placeholder="/image.jpg" value="<?=h($p['image'])?>"></label><label>رابط مجاني فقط (لا تضع ملفاً مدفوعاً هنا)<input name="free_link" value="<?=h($p['free_link'])?>"></label><label>المورد (خاص بالإدارة)<input name="supplier" value="<?=h($p['supplier'])?>"></label><label><input type="checkbox" name="active" <?=$p['active']?'checked':''?>> إظهار في الكتالوج</label><button>حفظ المنتج</button></form>
<div class="panel tablewrap"><table><thead><tr><th>المنتج</th><th>السعر</th><th>المخزون</th><th>الحالة</th><th>تعديل</th></tr></thead><tbody><?php foreach($db->query('SELECT * FROM products ORDER BY id DESC') as $r):?><tr><td><?=h($r['name'])?></td><td><?=m((int)$r['price_cents'])?></td><td><?=h($r['type']==='digital'?'رقمي':$r['stock'])?></td><td><?=$r['active']?'ظاهر':'مخفي'?></td><td><a href="?view=admin&amp;edit=<?=h($r['id'])?>">تعديل</a></td></tr><?php endforeach;?></tbody></table></div>
<?php else: ?><h2>إدارة الطلبات</h2><p class="muted">تأكد من الدفع يدوياً قبل تسجيله؛ تغيير الحالة لا ينفذ أي تحويل أو استرداد فعلي.</p>
<?php foreach($db->query('SELECT * FROM orders ORDER BY id DESC LIMIT 200') as $o):?><article><h3><?=h($o['reference'])?> — <?=m((int)$o['total_cents'])?></h3><p><?=h($o['customer'])?> · <?=h($o['contact'])?><br><?=h($o['address'])?><br><?=h($o['created_at'])?> · <?=h($o['payment'])?></p><?php $q=$db->prepare('SELECT * FROM order_items WHERE order_id=?');$q->execute([$o['id']]);foreach($q as $r):?><p><?=h($r['name'])?> × <?=h($r['quantity'])?> — <?=m((int)$r['price_cents']*(int)$r['quantity'])?></p><?php endforeach;?><form method="post"><?=csrf()?><input type="hidden" name="action" value="order_update"><input type="hidden" name="id" value="<?=h($o['id'])?>"><div class="line"><label>حالة الطلب<select name="status"><?php foreach(['pending'=>'جديد','confirmed'=>'مؤكد','fulfilled'=>'مسلّم','cancelled'=>'ملغى'] as $v=>$label):?><option value="<?=h($v)?>" <?=$o['status']===$v?'selected':''?>><?=h($label)?></option><?php endforeach;?></select></label><label>حالة الدفع<select name="payment_status"><?php foreach(['unpaid'=>'غير مدفوع','paid'=>'مدفوع','refunded'=>'مسترد'] as $v=>$label):?><option value="<?=h($v)?>" <?=$o['payment_status']===$v?'selected':''?>><?=h($label)?></option><?php endforeach;?></select></label></div><button>تحديث الحالة</button></form></article><?php endforeach;endif;endif;?>
<?php elseif($view==='receipt'): $r=$_SESSION['receipt']??null;?>
<div class="panel"><h1>طلبك</h1><?php if($r):?><p>رقم الطلب: <strong><?=h($r['reference'])?></strong></p><p>الإجمالي: <?=m((int)$r['total'])?></p><p>الطلب قيد المراجعة وليس تأكيداً للدفع.</p><?php if($r['payment']==='whish'):?><p><?=h($cfg['whish_instructions']??'')?></p><?php endif;else:?><p>لا يوجد طلب في هذه الجلسة.</p><?php endif;?></div>
<?php elseif($view==='cart'): $rows=cartRows($db,$type);$sub=subtotal($rows);$ship=$type==='physical'&&is_int($cfg['shipping_cents']??null)?$cfg['shipping_cents']:0;?>
<h1>سلة <?=$type==='digital'?'المنتجات الرقمية':'المنتجات المادية'?></h1><div class="panel"><?php if(!$rows):?><p>السلة فارغة.</p><?php endif;foreach($rows as $r):?><form class="line" method="post"><?=csrf()?><input type="hidden" name="action" value="cart_qty"><input type="hidden" name="id" value="<?=h($r['id'])?>"><strong><?=h($r['name'])?></strong><span><?=m((int)$r['price_cents']*(int)$r['qty'])?></span><label>الكمية (0 للحذف)<input name="qty" type="number" min="0" max="99" value="<?=h($r['qty'])?>" required></label><button>تحديث</button></form><?php endforeach;?><p>المنتجات: <?=m($sub)?></p><p><?=$type==='physical'?'التوصيل: '.(is_int($cfg['shipping_cents']??null)?m($ship):'غير محدد بعد'):'التسليم الإلكتروني'?></p></div>
<?php if($rows&&enabled($cfg,$type)):?><form method="post" class="panel"><?=csrf()?><input type="hidden" name="action" value="checkout"><input type="hidden" name="expected_total" value="<?=h($sub+$ship)?>"><h2>إتمام الطلب</h2><label>الاسم<input name="customer" required autocomplete="name"></label><label>رقم الهاتف أو البريد الإلكتروني<input name="contact" required></label><?php if($type==='physical'):?><label>عنوان التوصيل داخل لبنان<textarea name="address" required autocomplete="street-address"></textarea></label><?php endif;?><label>الدفع<select name="payment"><?php if(!empty($cfg['whish_enabled'])&&trim((string)($cfg['whish_instructions']??''))!==''):?><option value="whish">Whish — تأكيد يدوي</option><?php endif;if($type==='physical'&&!empty($cfg['cod_enabled'])):?><option value="cod">الدفع عند الاستلام</option><?php endif;?></select></label><p class="price">الإجمالي <?=m($sub+$ship)?></p><label><input type="checkbox" name="agree" required> قرأت <a href="/terms.html" target="_blank" rel="noopener">الشروط</a> و<a href="/privacy-policy.html" target="_blank" rel="noopener">الخصوصية</a> وأوافق على إرسال الطلب.</label><button>إرسال طلب</button></form><?php else:?><p class="notice">الطلبات المدفوعة غير مفعلة حالياً.</p><?php endif;?>
<?php else: 
$id=filter_var($_GET['id']??0,FILTER_VALIDATE_INT);$detail=$id?product($db,(int)$id):null;
if($detail&&(!$detail['active']||$detail['type']!==$type))$detail=null;
$q=isset($_GET['q'])&&is_string($_GET['q'])?substr(trim($_GET['q']),0,200):'';$cat=isset($_GET['category'])&&is_string($_GET['category'])?$_GET['category']:'';
if(!in_array($cat,categories($type),true))$cat='';
$st=$db->prepare("SELECT * FROM products WHERE active=1 AND type=? AND (?='' OR category=?) AND (?='' OR instr(lower(name||' '||description),lower(?))>0) ORDER BY id DESC");$st->execute([$type,$cat,$cat,$q,$q]);$rows=$detail?[$detail]:$st->fetchAll();
?>
<h1><?=$type==='physical'?'المنتجات المادية':'المنتجات الرقمية'?></h1><?php if(!enabled($cfg,$type)):?><p class="notice">نسخة تطوير — البيع المدفوع غير مفعّل.</p><?php endif;?>
<?php if(!$detail):?><form method="get" class="panel"><input type="hidden" name="type" value="<?=h($type)?>"><div class="line"><label>بحث<input name="q" value="<?=h($q)?>"></label><label>التصنيف<select name="category"><option value="">الكل</option><?php foreach(categories($type) as $c):?><option <?=$c===$cat?'selected':''?>><?=h($c)?></option><?php endforeach;?></select></label><button>بحث</button></div></form><?php else:?><a href="?type=<?=h($type)?>">العودة للكتالوج</a><?php endif;?>
<div class="grid"><?php if(!$rows):?><article>لا توجد منتجات متاحة في هذا القسم حالياً.</article><?php endif;foreach($rows as $r):?><article><?php if($r['image']!==''):?><img src="<?=h($r['image'])?>" alt="<?=h($r['name'])?>" loading="lazy"><?php endif;?><h2><?=h($r['name'])?></h2><p class="muted"><?=h($r['category'])?></p><p><?=nl2br(h($r['description']))?></p><p class="price"><?=$r['price_cents']===0?'مجاني':m((int)$r['price_cents'])?></p><?php if(!$detail):?><a class="btn alt" href="?type=<?=h($type)?>&amp;id=<?=h($r['id'])?>">التفاصيل</a><?php endif;if($r['price_cents']===0&&$r['type']==='digital'&&$r['free_link']!==''):?><a class="btn" href="<?=h((!empty($cfg['demo'])?'https://alocalgrowth.org':'').$r['free_link'])?>">احصل عليه مجاناً</a><?php elseif($r['price_cents']>0&&($type==='digital'||$r['stock']>0)):?><form method="post"><?=csrf()?><input type="hidden" name="action" value="cart_add"><input type="hidden" name="id" value="<?=h($r['id'])?>"><button>أضف للسلة</button></form><?php elseif($type==='physical'):?><p>غير متوفر</p><?php endif;?></article><?php endforeach;?></div>
<?php endif;?></main><footer><a href="/">الموقع الرئيسي</a> · <a href="/terms.html">الشروط</a> · <a href="/privacy-policy.html">الخصوصية</a> · <a href="/delivery-policy.html">التوصيل</a> · <a href="/refund-policy.html">الاسترداد</a></footer></body></html>