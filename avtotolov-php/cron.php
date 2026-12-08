<?php
// AvtoTolov: har daqiqada ishga tushiring (cron). Muddati o'tgan hisoblar, webhook qayta yuborish, obuna eslatmasi.
require __DIR__ . '/inc/lib.php';
require __DIR__ . '/inc/bot.php';
expire_invoices();
deliver_outbox();
$s = db()->prepare('SELECT * FROM users WHERE rem=0 AND blocked=0 AND id<>? AND MAX(trial_until,sub_until) BETWEEN ? AND ?');
$s->execute([admin_id(), now(), now() + 86400]);
foreach ($s->fetchAll() as $m) {
    say((int)$m['id'], "⏰ Muddat 24 soatdan kam qoldi. Uzilmasligi uchun obuna to'lang.", [[['text' => '💳 Obunani to\'lash', 'callback_data' => 'subpay']]]);
    db()->prepare('UPDATE users SET rem=1 WHERE id=?')->execute([$m['id']]);
}
