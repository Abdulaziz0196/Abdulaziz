<div class="page-head"><h1><?= e(t('acc.services')) ?></h1><a class="btn btn-sm" href="<?= e(url('/hosting')) ?>"><?= icon('plus', 16) ?> <?= e(t('acc.order_new')) ?></a></div>
<?php if (!$services): ?><div class="card center"><p class="muted"><?= e(t('acc.no_services')) ?></p></div><?php else: ?>
<div class="table-wrap"><table><thead><tr><th>#</th><th><?= e(t('f.plan')) ?></th><th><?= e(t('f.domain')) ?></th><th><?= e(t('svc.due')) ?></th><th><?= e(t('f.status')) ?></th><th></th></tr></thead><tbody>
<?php foreach ($services as $s): ?><tr><td><?= (int) $s['id'] ?></td><td><b><?= e($s['plan_name']) ?></b> <span class="muted small"><?= e(t('type.' . $s['plan_type'])) ?></span></td><td><?= e($s['domain'] ?: '—') ?></td><td><?= e(fmt_date($s['next_due_at'])) ?></td><td><?= status_badge($s['status']) ?></td>
<td><a class="btn btn-sm" href="<?= e(url('/account/services/' . $s['id'])) ?>"><?= e(t('common.manage')) ?></a></td></tr><?php endforeach; ?>
</tbody></table></div><?php endif; ?>
