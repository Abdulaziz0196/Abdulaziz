<div class="page-head"><h1><?= e(t('admin.tasks')) ?></h1></div>
<p class="muted small"><?= e(t('admin.tasks_hint')) ?></p>
<?= \Hunter\Core\View::partial('partials/filter_tabs', ['basePath' => '/admin/tasks', 'values' => ['awaiting_credentials', 'manual', 'failed', 'pending', 'done'], 'current' => $status]) ?>
<div class="table-wrap"><table><thead><tr><th>#</th><th><?= e(t('f.type')) ?></th><th><?= e(t('f.ref')) ?></th><th><?= e(t('f.status')) ?></th><th><?= e(t('f.message')) ?></th><th></th></tr></thead><tbody>
<?php foreach ($rows as $tk): ?><tr><td><?= (int) $tk['id'] ?></td><td><?= e(t('task.' . $tk['kind'])) ?></td>
<td><a href="<?= e(url('/admin/' . ($tk['ref_type'] === 'service' ? 'services' : 'domains') . '/' . $tk['ref_id'])) ?>"><?= e($tk['ref_type']) ?> #<?= (int) $tk['ref_id'] ?></a></td><td><?= status_badge($tk['status']) ?></td><td class="wrap muted small"><?= e($tk['last_error']) ?></td>
<td class="right"><?php if ($tk['status'] !== 'done'): ?><form method="post" action="<?= e(url('/admin/tasks/' . $tk['id'])) ?>" class="inline-form"><?= csrf_field() ?><button class="btn btn-sm btn-ghost" name="do" value="run"><?= icon('refresh', 14) ?> <?= e(t('admin.retry')) ?></button>
  <button class="btn btn-sm btn-ok" name="do" value="done" onclick="return confirm('<?= e(t('admin.manual_done_confirm')) ?>')"><?= e(t('admin.mark_done')) ?></button></form><?php endif; ?></td></tr><?php endforeach; ?>
<?php if (!$rows): ?><tr><td colspan="6" class="muted center"><?= e(t('common.empty')) ?></td></tr><?php endif; ?></tbody></table></div>
<?= \Hunter\Core\View::partial('partials/pager', ['page' => $page, 'pages' => $pages]) ?>
