<?php
declare(strict_types=1);
// Run from repository root: php market-app/test-db.php
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require __DIR__.'/db.php';
function check(bool $ok,string $message):void{if(!$ok)throw new RuntimeException($message);echo "PASS: ".$message.PHP_EOL;}
$root=sys_get_temp_dir().'/lg-test-'.bin2hex(random_bytes(8));mkdir($root,0700);mkdir($root.'/public',0700);mkdir($root.'/private',0700);
$_SERVER['DOCUMENT_ROOT']=$root.'/public';$path=$root.'/private/test.sqlite';$config=$root.'/private/config.php';
file_put_contents($config,'<?php return '.var_export(['database'=>$path,'orders_enabled'=>false],true).';');
putenv('LG_MARKET_CONFIG='.$config);
try{
  $cfg=config();$db=database($cfg);seed($db);seed($db);
  check((int)$db->query('SELECT COUNT(*) FROM products')->fetchColumn()===5,'five seed products; repeat seed does not duplicate');
  check((int)$db->query("SELECT COUNT(*) FROM products WHERE type='physical'")->fetchColumn()===0,'no invented physical products');
  $db->exec("INSERT INTO products(sku,type,name,category,price_cents,stock,active) VALUES('TEST','physical','Test only','المنزل والمطبخ',1000,2,1)");
  $id=(int)$db->lastInsertId();
  $db->exec('BEGIN IMMEDIATE');$q=$db->prepare('UPDATE products SET stock=stock-? WHERE id=? AND stock>=? AND active=1');$q->execute([2,$id,2]);check($q->rowCount()===1,'stock reservation');$q->execute([1,$id,1]);check($q->rowCount()===0,'overselling blocked');$db->exec('ROLLBACK');
  check((int)$db->query('SELECT stock FROM products WHERE id='.$id)->fetchColumn()===2,'rollback restores inventory');
  try{database(['database'=>$root.'/public/bad.sqlite']);throw new LogicException('Public database accepted');}catch(RuntimeException $e){check(true,'public database rejected');}
  $db=null;
}finally{foreach(glob($root.'/private/*')?:[] as $f)unlink($f);rmdir($root.'/private');rmdir($root.'/public');rmdir($root);}
