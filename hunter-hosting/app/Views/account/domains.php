<div class="page-head"><h1><?= e(t('acc.domains')) ?></h1><a class="btn btn-sm" href="<?= e(url('/domains')) ?>"><?= icon('plus', 16) ?> <?= e(t('domain.register')) ?></a></div>
<?php if (!$domains): ?><div class="card center"><p class="muted"><?= e(t('acc.no_domains')) ?></p></div><?php else: ?>
<div class="table-wrap"><table><thead><tr><th><?= e(t('f.domain')) ?></th><th><?= e(t('f.status')) ?></th><th><?= e(t('domain.expires')) ?></th><th></th></tr></thead><tbody>
<?php foreach ($domains as $d): ?><tr><td><b><?= e($d['name']) ?></b></td><td><?= status_badge($d['status']) ?></td><td><?= e(fmt_date($d['expires_at'])) ?></td><td><a class="btn btn-sm" href="<?= e(url('/account/domains/' . $d['id'])) ?>"><?= e(t('common.manage')) ?></a></td></tr><?php endforeach; ?>
</tbody></table></div><?php endif; ?>
