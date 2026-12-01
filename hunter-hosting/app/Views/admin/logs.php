<div class="page-head"><h1><?= e(t('admin.logs')) ?></h1></div>
<div class="table-wrap"><table><thead><tr><th><?= e(t('f.created')) ?></th><th><?= e(t('f.user')) ?></th><th><?= e(t('f.action')) ?></th><th>IP</th><th><?= e(t('f.details')) ?></th></tr></thead><tbody>
<?php foreach ($rows as $l): ?><tr><td><?= e(fmt_date($l['created_at'], true)) ?></td><td><?= e($l['email'] ?? '—') ?></td><td><?= e($l['action']) ?> <span class="muted"><?= e($l['entity']) ?> <?= $l['entity_id'] ? '#' . (int) $l['entity_id'] : '' ?></span></td><td><?= e($l['ip']) ?></td><td class="wrap muted small"><?= e(mb_substr((string) $l['meta'], 0, 200)) ?></td></tr><?php endforeach; ?>
<?php if (!$rows): ?><tr><td colspan="5" class="muted center"><?= e(t('common.empty')) ?></td></tr><?php endif; ?></tbody></table></div>
<?= \Hunter\Core\View::partial('partials/pager', ['page' => $page, 'pages' => $pages]) ?>
