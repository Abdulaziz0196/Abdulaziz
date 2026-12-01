<div class="page-head"><h1><?= e(t('admin.tickets')) ?></h1></div>
<?= \Hunter\Core\View::partial('partials/filter_tabs', ['basePath' => '/admin/tickets', 'values' => ['open', 'customer_reply', 'answered', 'closed'], 'current' => $status]) ?>
<div class="table-wrap"><table><thead><tr><th>#</th><th><?= e(t('ticket.subject')) ?></th><th><?= e(t('f.customer')) ?></th><th><?= e(t('ticket.department')) ?></th><th><?= e(t('ticket.priority')) ?></th><th><?= e(t('f.status')) ?></th><th><?= e(t('f.updated')) ?></th></tr></thead><tbody>
<?php foreach ($rows as $tk): ?><tr><td><?= (int) $tk['id'] ?></td><td class="wrap"><a href="<?= e(url('/admin/tickets/' . $tk['id'])) ?>"><?= e($tk['subject']) ?></a></td><td><?= e($tk['user_name']) ?></td><td><?= e(t('ticket.d.' . $tk['department'])) ?></td><td><?= e(t('ticket.p.' . $tk['priority'])) ?></td><td><?= status_badge($tk['status']) ?></td><td><?= e(fmt_date($tk['updated_at'], true)) ?></td></tr><?php endforeach; ?>
<?php if (!$rows): ?><tr><td colspan="7" class="muted center"><?= e(t('common.empty')) ?></td></tr><?php endif; ?></tbody></table></div>
<?= \Hunter\Core\View::partial('partials/pager', ['page' => $page, 'pages' => $pages]) ?>
