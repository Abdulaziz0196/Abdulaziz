<?php
// AvtoTolov: har daqiqada ishga tushiring (cron). Muddati o'tgan hisoblar, webhook qayta yuborish, obuna eslatmasi.
require __DIR__ . '/inc/lib.php';
require __DIR__ . '/inc/bot.php';
expire_invoices();
deliver_outbox();
$s = db()->prepare("SELECT * FROM users WHERE rem=0 AND blocked=0 AND id<>? AND plan!='free' AND plan_until BETWEEN ? AND ?");
$s->execute([admin_id(), now(), now() + 86400]);
foreach ($s->fetchAll() as $m) {
    say((int)$m['id'], "⏰ Tarif muddati 24 soatdan kam qoldi. Uzilmasligi uchun yangilang.", [[['text' => '👤 Kabinet', 'callback_data' => 'ks']]]);
    db()->prepare('UPDATE users SET rem=1 WHERE id=?')->execute([$m['id']]);
}
