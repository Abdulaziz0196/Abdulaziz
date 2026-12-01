<div class="page-head"><h1><?= e(t('admin.invoices')) ?></h1></div>
<?= \Hunter\Core\View::partial('partials/filter_tabs', ['basePath' => '/admin/invoices', 'values' => ['unpaid', 'paid', 'cancelled'], 'current' => $status]) ?>
<div class="table-wrap"><table><thead><tr><th>№</th><th><?= e(t('f.customer')) ?></th><th><?= e(t('f.description')) ?></th><th><?= e(t('order.total')) ?></th><th><?= e(t('f.status')) ?></th><th><?= e(t('f.created')) ?></th></tr></thead><tbody>
<?php foreach ($rows as $i): ?><tr><td><a href="<?= e(url('/admin/invoices/' . $i['id'])) ?>"><b><?= e($i['number']) ?></b></a></td><td><?= e($i['user_name']) ?></td><td class="wrap"><?= e($i['description']) ?></td><td><?= e(money($i['total'])) ?></td><td><?= status_badge($i['status']) ?></td><td><?= e(fmt_date($i['created_at'])) ?></td></tr><?php endforeach; ?>
<?php if (!$rows): ?><tr><td colspan="6" class="muted center"><?= e(t('common.empty')) ?></td></tr><?php endif; ?></tbody></table></div>
<?= \Hunter\Core\View::partial('partials/pager', ['page' => $page, 'pages' => $pages]) ?>
