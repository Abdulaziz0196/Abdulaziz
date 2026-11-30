<div class="page-head"><h1><?= e(t('admin.domains')) ?></h1></div>
<div class="table-wrap"><table><thead><tr><th><?= e(t('f.domain')) ?></th><th><?= e(t('f.customer')) ?></th><th><?= e(t('f.registrar')) ?></th><th><?= e(t('domain.expires')) ?></th><th><?= e(t('f.status')) ?></th></tr></thead><tbody>
<?php foreach ($rows as $d): ?><tr><td><a href="<?= e(url('/admin/domains/' . $d['id'])) ?>"><b><?= e($d['name']) ?></b></a></td><td><?= e($d['user_name']) ?></td><td><?= e($d['registrar']) ?></td><td><?= e(fmt_date($d['expires_at'])) ?></td><td><?= status_badge($d['status']) ?></td></tr><?php endforeach; ?>
<?php if (!$rows): ?><tr><td colspan="5" class="muted center"><?= e(t('common.empty')) ?></td></tr><?php endif; ?></tbody></table></div>
<?= \Hunter\Core\View::partial('partials/pager', ['page' => $page, 'pages' => $pages]) ?>
