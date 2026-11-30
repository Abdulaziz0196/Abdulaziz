<?php
/** @var array $plan */
$lim = static fn($n) => (int) $n < 0 ? t('plan.unlimited') : (string) (int) $n;
$yearly = (int) $plan['yearly_only'] === 1;
$features = [];
if ($plan['type'] === 'vps' || $plan['type'] === 'dedicated') {
    $features[] = $plan['cpu'] . ' vCPU';
    $features[] = round($plan['ram_mb'] / 1024, 1) . ' GB RAM';
    $features[] = $plan['disk_gb'] . ' GB ' . $plan['disk_type'];
    $features[] = t('plan.root_access');
} elseif ($plan['type'] === 'hosting') {
    $features[] = $plan['disk_gb'] . ' GB ' . $plan['disk_type'];
    $features[] = $lim($plan['sites']) . ' ' . t('plan.sites');
    $features[] = $lim($plan['dbs']) . ' ' . t('plan.dbs');
    $features[] = ((int) $plan['mailboxes'] < 0 ? t('plan.unlimited') . ' ' : ((int) $plan['mailboxes'] . ' ')) . t('plan.email');
} elseif ($plan['type'] === 'email') {
    $features[] = (int) $plan['mailboxes'] . ' ' . t('plan.mailboxes');
}
if ((int) $plan['free_domain']) { $features[] = t('plan.free_domain'); }
if ((int) $plan['free_ssl'] && $plan['type'] !== 'ssl') { $features[] = t('plan.free_ssl'); }
if ((int) $plan['daily_backup']) { $features[] = t('plan.backup'); }
?>
<div class="card plan <?= (int) $plan['is_popular'] ? 'popular' : '' ?>">
  <?php if ((int) $plan['is_popular']): ?><span class="ribbon">★ <?= e(t('plan.popular')) ?></span><?php endif; ?>
  <div class="name"><?= e($plan['name']) ?></div>
  <div class="desc"><?= e(loc($plan, 'desc')) ?></div>
  <div class="price"><?= e(money($plan['price_month'])) ?> <small><?= e(t('currency')) ?>/<?= e(t($yearly ? 'plan.per_year' : 'plan.per_month')) ?></small></div>
  <ul><?php foreach ($features as $f): ?><li><?= icon('check', 16) ?><?= e($f) ?></li><?php endforeach; ?></ul>
  <a class="btn btn-block" href="<?= e(url('/order/' . $plan['slug'])) ?>"><?= e(t('plan.choose')) ?></a>
</div>
