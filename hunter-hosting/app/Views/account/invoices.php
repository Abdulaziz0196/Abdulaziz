<div class="page-head"><h1><?= e(t('acc.invoices')) ?></h1></div>
<?php if (!$invoices): ?><div class="card center"><p class="muted"><?= e(t('acc.no_invoices')) ?></p></div><?php else: ?>
<div class="table-wrap"><table><thead><tr><th>№</th><th><?= e(t('f.description')) ?></th><th><?= e(t('order.total')) ?></th><th><?= e(t('f.status')) ?></th><th><?= e(t('f.created')) ?></th><th></th></tr></thead><tbody>
<?php foreach ($invoices as $i): ?><tr><td><b><?= e($i['number']) ?></b></td><td class="wrap"><?= e($i['description']) ?></td><td><?= e(money($i['total'])) ?></td><td><?= status_badge($i['status']) ?></td><td><?= e(fmt_date($i['created_at'])) ?></td>
<td><a class="btn btn-sm <?= $i['status'] === 'unpaid' ? '' : 'btn-ghost' ?>" href="<?= e(url('/invoice/' . $i['number'])) ?>"><?= e(t($i['status'] === 'unpaid' ? 'pay.pay' : 'common.view')) ?></a></td></tr><?php endforeach; ?>
</tbody></table></div><?php endif; ?>
