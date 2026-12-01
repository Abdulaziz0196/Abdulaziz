<?php /** @var array $plan */
$unl = static fn ($v, $unit = '') => (int) $v === 0 ? __('hosting.unlimited') : number_format((int) $v) . $unit; ?>
<div class="card plan <?= $plan['is_featured'] ? 'featured' : '' ?>">
  <?php if ($plan['is_featured']): ?><span class="badge badge-primary ribbon"><?= e(__('hosting.popular')) ?></span><?php endif; ?>
  <span class="icon-box"><?= icon($plan['type'] === 'shared' ? 'server' : 'cpu') ?></span>
  <h3 class="mt-2 mb-0"><?= e(tr($plan['name'])) ?></h3>
  <?php if (tr($plan['description'])): ?><p class="text-muted small mb-0"><?= e(tr($plan['description'])) ?></p><?php endif; ?>
  <div class="price"><?= money($plan['price_monthly']) ?> <small>/ <?= e(__('hosting.month')) ?></small></div>
  <?php if ($plan['price_annual']): ?><div class="tiny text-muted"><?= e(__('hosting.annual')) ?>: <?= money($plan['price_annual']) ?></div><?php endif; ?>
  <ul>
    <li><?= icon('disk') ?> <?= (int) $plan['disk_gb'] ?> GB SSD/NVMe</li>
    <li><?= icon('activity') ?> <?= e(__('hosting.bandwidth')) ?>: <?= $unl($plan['bandwidth_gb'], ' GB') ?></li>
    <?php if ($plan['type'] === 'shared'): ?>
      <li><?= icon('globe') ?> <?= e(__('hosting.sites')) ?>: <?= $unl($plan['websites']) ?></li>
      <li><?= icon('database') ?> MySQL: <?= $unl($plan['mysql_databases']) ?></li>
      <li><?= icon('layers') ?> PHP <?= e($plan['php_versions'] ?: '8.x') ?></li>
      <li><?= icon('lock') ?> <?= e($plan['ssl_included'] ? __('hosting.ssl_free') : __('hosting.ssl_paid')) ?></li>
    <?php else: ?>
      <li><?= icon('cpu') ?> <?= (int) $plan['cpu_cores'] ?> vCPU</li>
      <li><?= icon('layers') ?> <?= number_format((int) $plan['ram_mb'] / 1024, 0) ?> GB RAM</li>
      <li><?= icon('monitor') ?> <?= e(__('hosting.root_access')) ?></li>
    <?php endif; ?>
  </ul>
  <a href="<?= e(url('/hosting/order/' . $plan['id'])) ?>" class="btn <?= $plan['is_featured'] ? 'btn-primary' : 'btn-outline' ?> btn-block"><?= e(__('hosting.order')) ?></a>
</div>
