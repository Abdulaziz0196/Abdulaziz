<?php $pageTitle = __('admin.nav.logs'); $actor = \App\Core\Request::str('actor'); ?>
<div class="page-head"><div><h1><?= e(__('admin.nav.logs')) ?></h1><p><?= (int) $p['total'] ?> <?= e(__('admin.records')) ?></p></div></div>
<form method="get" class="toolbar"><div class="input-group grow"><?= icon('search') ?><input class="input" type="search" name="q" value="<?= e(\App\Core\Request::str('q')) ?>" placeholder="action / IP"></div>
  <select name="actor" class="input" style="width:auto" onchange="this.form.submit()"><option value=""><?= e(__('common.all')) ?></option><?php foreach (['admin', 'user', 'system', 'guest'] as $a): ?><option value="<?= $a ?>" <?= $actor === $a ? 'selected' : '' ?>><?= ucfirst($a) ?></option><?php endforeach; ?></select>
  <button class="btn btn-outline"><?= e(__('common.search')) ?></button></form>
<div class="card card-pad-0"><div class="table-wrap"><table class="table table-cards">
  <thead><tr><th><?= e(__('fields.date')) ?></th><th><?= e(__('admin.action')) ?></th><th><?= e(__('admin.actor')) ?></th><th><?= e(__('admin.entity')) ?></th><th>IP</th><th><?= e(__('admin.details')) ?></th></tr></thead>
  <tbody><?php foreach ($p['items'] as $l): ?><tr>
    <td data-label="<?= e(__('fields.date')) ?>" class="nowrap"><?= e(fmt_date($l['created_at'])) ?></td>
    <td class="td-main mono small" data-label=""><?= e($l['action']) ?></td>
    <td data-label="<?= e(__('admin.actor')) ?>"><span class="badge badge-muted badge-plain"><?= e($l['actor_type']) ?><?= $l['actor_id'] ? ' #' . (int) $l['actor_id'] : '' ?></span></td>
    <td data-label="<?= e(__('admin.entity')) ?>"><?= e($l['entity_type'] ? $l['entity_type'] . ' #' . $l['entity_id'] : '—') ?></td>
    <td data-label="IP" class="mono tiny"><?= e($l['ip']) ?></td>
    <td data-label="<?= e(__('admin.details')) ?>" class="tiny text-muted break" style="max-width:320px"><?= e(mb_substr((string) $l['details'], 0, 240)) ?></td>
  </tr><?php endforeach; ?></tbody>
</table></div></div>
<?= pagination($p) ?>
