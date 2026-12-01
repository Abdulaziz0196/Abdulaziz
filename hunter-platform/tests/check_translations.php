<?php
// Verifies that every translation key used in the code exists in en/uz/ru.
// Usage: php tests/check_translations.php
declare(strict_types=1);
define('BASE_PATH', dirname(__DIR__));
require BASE_PATH . '/app/Core/Lang.php';

$flat = static fn (string $l) => App\Core\Lang::flatten(require BASE_PATH . "/languages/$l.php");
$en = $flat('en');
$used = [];
$it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator(BASE_PATH . '/app'));
foreach ($it as $f) {
    if ($f->getExtension() !== 'php') continue;
    $src = file_get_contents($f->getPathname());
    preg_match_all("/(?:__|Lang::has|Lang::in\\([^,]+,)\\s*\\(?\\s*'([a-z0-9_]+\\.[a-z0-9_.]+)'(?!\\s*\\.)/", $src, $m);
    foreach ($m[1] as $k) if (!str_ends_with($k, '.') && !str_ends_with($k, '_')) $used[$k] = $f->getFilename();
    preg_match_all("/'((?:admin\\.nav|admin\\.group|admin\\.help|fields)\\.[a-z0-9_]+)'/", $src, $m2);
    foreach ($m2[1] as $k) $used[$k] = $f->getFilename();
}
// Dynamic keys
$dyn = [];
foreach (['pending','awaiting_provider','processing','in_progress','completed','partial','canceled','refunded','failed','active','blocked','paid','expired','approved','rejected','open','answered','customer_reply','closed','suspended','terminated','transferring'] as $s) $dyn[] = "status.$s";
foreach (['deposit','order','refund','hosting','vps','domain','renewal','adjustment','bonus'] as $s) $dyn[] = "tx.$s";
foreach (['general','smm','hosting','domain','billing','technical'] as $s) $dyn[] = "tickets.dept_$s";
foreach (['low','normal','high'] as $s) $dyn[] = "tickets.priority_$s";
foreach (['click','payme','uzcard','usdt'] as $s) $dyn[] = "wallet.gw_$s";
foreach (['available','taken','unknown'] as $s) $dyn[] = "domain.status_$s";
foreach (['register','transfer'] as $s) $dyn[] = "domain.action_$s";
foreach (['shared','vps','vds'] as $s) { $dyn[] = "hosting.title_$s"; $dyn[] = "hosting.lead_$s"; }
foreach (['ssl','backup','nvme','php','ddos','support','kvm','root','net','reinstall'] as $s) { $dyn[] = "hosting.feat_{$s}_t"; $dyn[] = "hosting.feat_{$s}_d"; }
for ($i = 1; $i <= 6; $i++) { $dyn[] = "home.why_{$i}_t"; $dyn[] = "home.why_{$i}_d"; }
foreach (['mission','trust','team'] as $s) { $dyn[] = "about.{$s}_t"; $dyn[] = "about.{$s}_d"; }
for ($i = 1; $i <= 10; $i++) { $dyn[] = "faq.q$i"; $dyn[] = "faq.a$i"; }
foreach (['terms','privacy'] as $d) { $dyn[] = "legal.{$d}_title"; for ($i = 1; $i <= 8; $i++) { $dyn[] = "legal.{$d}_h$i"; $dyn[] = "legal.{$d}_p$i"; } }
foreach (['general','payments','mail'] as $s) $dyn[] = "admin.settings_$s";
foreach (['400','403','404','419','429','500','503'] as $c) { $dyn[] = "errors.$c"; $dyn[] = "errors.{$c}_text"; }
foreach (['required','email','url','numeric','integer','min','max','in','confirmed','phone','domain','slug','alpha_dash','date','password'] as $v) $dyn[] = "validation.$v";
foreach (['welcome','order_failed','order_canceled','order_partial','order_completed','refunded','refund_rejected','deposit_success','deposit_rejected','balance_added','hosting_ordered','hosting_active','domain_ordered','domain_active','service_refunded','renewed','expiring','expired','ticket_reply'] as $n) { $dyn[] = "notify.$n.title"; $dyn[] = "notify.$n.body"; }
foreach (['welcome','reset','notification','hosting_credentials'] as $n) $dyn[] = "emails.$n.subject";
require_once BASE_PATH . '/app/Controllers/Controller.php';
$settings = (function () { $src = file_get_contents(BASE_PATH . '/app/Controllers/Admin/SystemController.php'); preg_match_all("/'([a-z0-9_]+)' => (?:'(?:text|lang|bool|number|secret)'|\\['select')/", $src, $m); return $m[1]; })();
foreach ($settings as $s) $dyn[] = "settings.$s";
$res = file_get_contents(BASE_PATH . '/app/Controllers/Admin/Resources.php');
preg_match_all("/^\\s+'([a-z0-9_]+)' => \\['type' =>/m", $res, $m3);
foreach ($m3[1] as $f) $dyn[] = "fields.$f";
foreach ($dyn as $k) $used[$k] = 'dynamic';

$fail = 0;
foreach (['en', 'uz', 'ru'] as $l) {
    $lines = $flat($l);
    $missing = array_diff_key($used, $lines);
    $extra = $l === 'en' ? [] : array_diff_key($en, $lines);
    if ($missing || $extra) {
        $fail = 1;
        echo "[$l] missing used keys: " . implode(', ', array_keys($missing)) . "\n";
        if ($extra) echo "[$l] keys missing vs en: " . implode(', ', array_keys($extra)) . "\n";
    } else {
        echo "[$l] OK (" . count($lines) . " keys)\n";
    }
    // placeholder consistency
    if ($l !== 'en') foreach ($en as $k => $v) {
        preg_match_all('/:[a-z_]+/', $v, $a); preg_match_all('/:[a-z_]+/', $lines[$k] ?? '', $b);
        sort($a[0]); sort($b[0]);
        if (isset($lines[$k]) && $a[0] !== $b[0]) { echo "[$l] placeholder mismatch: $k\n"; $fail = 1; }
    }
}
exit($fail);
