<div class="page-head"><h1><?= e(t('admin.services')) ?></h1></div>
<?= \Hunter\Core\View::partial('partials/filter_tabs', ['basePath' => '/admin/services', 'values' => $statuses, 'current' => $status]) ?>
<div class="table-wrap"><table><thead><tr><th>#</th><th><?= e(t('f.customer')) ?></th><th><?= e(t('f.plan')) ?></th><th><?= e(t('f.domain')) ?></th><th><?= e(t('svc.due')) ?></th><th><?= e(t('f.status')) ?></th></tr></thead><tbody>
<?php foreach ($rows as $s): ?><tr><td><a href="<?= e(url('/admin/services/' . $s['id'])) ?>">#<?= (int) $s['id'] ?></a></td><td><?= e($s['user_name']) ?></td><td><?= e($s['plan_name']) ?> <span class="muted small"><?= e($s['plan_type']) ?></span></td><td><?= e($s['domain'] ?: '—') ?></td><td><?= e(fmt_date($s['next_due_at'])) ?></td><td><?= status_badge($s['status']) ?></td></tr><?php endforeach; ?>
<?php if (!$rows): ?><tr><td colspan="6" class="muted center"><?= e(t('common.empty')) ?></td></tr><?php endif; ?></tbody></table></div>
<?= \Hunter\Core\View::partial('partials/pager', ['page' => $page, 'pages' => $pages]) ?>
