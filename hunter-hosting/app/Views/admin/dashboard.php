<div class="page-head"><h1><?= e(t('admin.dashboard')) ?></h1></div>
<?php $ready = $readiness; $allReady = !in_array(false, $ready, true); ?>
<?php if (!$allReady): ?>
<div class="card glow mb"><h3><?= icon('bolt') ?> <?= e(t('admin.go_live')) ?></h3><p class="muted small"><?= e(t('admin.go_live_hint')) ?></p>
  <ul class="ready"><?php foreach ($ready as $k => $ok): ?><li><span class="dot <?= $ok ? 'ok' : 'no' ?>"></span> <?= e(t('ready.' . $k)) ?> <?php if (!$ok): ?><a class="small" href="<?= e(url(['payments' => '/admin/settings/payments', 'nodes' => '/admin/nodes', 'mail' => '/admin/settings/mail', 'tlds' => '/admin/tlds', 'plans' => '/admin/plans', 'cron' => '/admin/settings/billing'][$k])) ?>">→ <?= e(t('common.configure')) ?></a><?php endif; ?></li><?php endforeach; ?></ul></div>
<?php endif; ?>
<div class="grid g4 mb">
  <div class="card"><div class="stat-ic"><?= icon('wallet', 22) ?></div><div class="stat"><b><?= e(money($stats['revenue_today'])) ?></b><span><?= e(t('admin.revenue_today')) ?></span></div></div>
  <div class="card"><div class="stat-ic"><?= icon('chart', 22) ?></div><div class="stat"><b><?= e(money($stats['revenue_30'])) ?></b><span><?= e(t('admin.revenue_30')) ?></span></div></div>
  <div class="card"><div class="stat-ic"><?= icon('users', 22) ?></div><div class="stat"><b><?= (int) $stats['users'] ?></b><span><?= e(t('admin.customers')) ?></span></div></div>
  <div class="card"><div class="stat-ic"><?= icon('server', 22) ?></div><div class="stat"><b><?= (int) $stats['services'] ?></b><span><?= e(t('admin.active_services')) ?></span></div></div>
</div>
<div class="grid g2 mb">
  <div class="card"><h3><?= icon('chart') ?> <?= e(t('admin.revenue_chart')) ?></h3>
    <?php $max = max(1, max($series)); ?><div class="chart" role="img" aria-label="<?= e(t('admin.revenue_chart')) ?>">
    <?php foreach ($series as $d => $v): ?><i style="height:<?= max(2, round($v / $max * 100)) ?>%" title="<?= e($d . ': ' . money($v)) ?>"></i><?php endforeach; ?></div></div>
  <div class="card"><h3><?= icon('bolt') ?> <?= e(t('admin.attention')) ?></h3>
    <?php foreach ([['tasks', '/admin/tasks', 'admin.att_tasks'], ['payments', '/admin/payments?status=pending', 'admin.att_payments'], ['tickets', '/admin/tickets', 'admin.att_tickets'], ['unpaid', '/admin/invoices?status=unpaid', 'admin.att_unpaid']] as [$k, $href, $label]): ?>
      <a class="alert-row" href="<?= e(url($href)) ?>" style="color:inherit;text-decoration:none"><span><?= e(t($label)) ?></span><span class="badge <?= $attention[$k] ? 'badge-warn' : 'badge-mute' ?>"><?= (int) $attention[$k] ?></span></a>
    <?php endforeach; ?></div>
</div>
<h2><?= e(t('admin.recent_invoices')) ?></h2>
<div class="table-wrap"><table><thead><tr><th>№</th><th><?= e(t('f.customer')) ?></th><th><?= e(t('order.total')) ?></th><th><?= e(t('f.status')) ?></th></tr></thead><tbody>
<?php foreach ($recent as $i): ?><tr><td><a href="<?= e(url('/admin/invoices/' . $i['id'])) ?>"><?= e($i['number']) ?></a></td><td><?= e($i['user_name']) ?></td><td><?= e(money($i['total'])) ?></td><td><?= status_badge($i['status']) ?></td></tr><?php endforeach; ?>
<?php if (!$recent): ?><tr><td colspan="4" class="muted center"><?= e(t('common.empty')) ?></td></tr><?php endif; ?>
</tbody></table></div>
