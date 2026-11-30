<div class="page-head"><h1><?= e(t('acc.tickets')) ?></h1><a class="btn btn-sm" href="<?= e(url('/account/tickets/new')) ?>"><?= icon('plus', 16) ?> <?= e(t('ticket.new')) ?></a></div>
<?php if (!$tickets): ?><div class="card center"><p class="muted"><?= e(t('ticket.none')) ?></p></div><?php else: ?>
<div class="table-wrap"><table><thead><tr><th>#</th><th><?= e(t('ticket.subject')) ?></th><th><?= e(t('f.status')) ?></th><th><?= e(t('f.updated')) ?></th></tr></thead><tbody>
<?php foreach ($tickets as $tk): ?><tr><td><?= (int) $tk['id'] ?></td><td class="wrap"><a href="<?= e(url('/account/tickets/' . $tk['id'])) ?>"><?= e($tk['subject']) ?></a></td><td><?= status_badge($tk['status']) ?></td><td><?= e(fmt_date($tk['updated_at'], true)) ?></td></tr><?php endforeach; ?>
</tbody></table></div><?php endif; ?>
