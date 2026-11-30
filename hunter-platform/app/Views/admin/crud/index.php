<?php
$pageTitle = __($res['title']);
$base = '/' . $res['name'];
?>
<div class="page-head"><div><h1><?= e(__($res['title'])) ?></h1><p><?= (int) $p['total'] ?> <?= e(__('admin.records')) ?></p></div>
  <a href="<?= e(admin_url($base . '/create')) ?>" class="btn btn-primary"><?= icon('plus') ?> <?= e(__('admin.add')) ?></a></div>
<form method="get" class="toolbar">
  <div class="input-group grow"><?= icon('search') ?><input class="input" type="search" name="q" value="<?= e(\App\Core\Request::str('q')) ?>" placeholder="<?= e(__('common.search')) ?>"></div>
  <?php foreach ($res['filters'] ?? [] as $f): $fd = $res['fields'][$f]; $opts = $fd['options'] instanceof \Closure ? ($fd['options'])() : $fd['options']; ?>
    <select name="<?= e($f) ?>" class="input" style="width:auto;max-width:200px" onchange="this.form.submit()"><option value=""><?= e(__('fields.' . $f)) ?>: <?= e(__('common.all')) ?></option><?php foreach ($opts as $k => $v): ?><option value="<?= e($k) ?>" <?= \App\Core\Request::str($f) === (string) $k ? 'selected' : '' ?>><?= e($v) ?></option><?php endforeach; ?></select>
  <?php endforeach; ?>
  <button class="btn btn-outline"><?= e(__('common.search')) ?></button>
</form>
<div class="card card-pad-0">
<?php if (!$p['items']): ?>
  <?php $icon = $res['icon']; $title = __('admin.no_records'); $text = ''; $action = '<a class="btn btn-primary" href="' . e(admin_url($base . '/create')) . '">' . icon('plus') . ' ' . e(__('admin.add')) . '</a>'; include APP_PATH . '/Views/partials/empty.php'; ?>
<?php else: ?>
  <div class="table-wrap"><table class="table table-cards">
    <thead><tr><?php foreach ($res['list'] as $col => $def): ?><th><?= e(is_array($def) ? __($def[0]) : ($def === '#' ? '#' : __($def))) ?></th><?php endforeach; ?><th class="text-right"><?= e(__('admin.actions')) ?></th></tr></thead>
    <tbody><?php foreach ($p['items'] as $row): $i = 0; ?>
      <tr><?php foreach ($res['list'] as $col => $def): $label = is_array($def) ? __($def[0]) : ($def === '#' ? '#' : __($def)); $val = $row[$col] ?? null; ?>
        <td data-label="<?= $i === 1 ? '' : e($label) ?>" class="<?= $i === 1 ? 'td-main' : '' ?>"><?php if ($col === 'is_active' && isset($res['fields']['is_active'])): ?><form method="post" class="toggle-form" action="<?= e(admin_url($base . '/' . $row['id'] . '/toggle')) ?>"><?= csrf_field() ?><button type="submit" aria-label="<?= e(__('fields.is_active')) ?>"><span class="switch"><input type="checkbox" tabindex="-1" <?= $val ? 'checked' : '' ?> onclick="return false"><span class="track"></span></span></button></form><?php else: ?><?= is_array($def) ? ($def[1])($val, $row) : e($val) ?><?php endif; ?></td>
      <?php $i++; endforeach; ?>
        <td data-label="" class="text-right"><div class="row" style="justify-content:flex-end;gap:6px;flex-wrap:wrap">
          <?php foreach ($res['row_actions'] ?? [] as $ra): $u = admin_url(str_replace('{id}', (string) $row['id'], $ra['post'] ?? $ra['href'])); ?>
            <?php if (isset($ra['post'])): ?><form method="post" action="<?= e($u) ?>"><?= csrf_field() ?><button class="btn btn-ghost btn-xs" title="<?= e(__($ra['label'])) ?>"><?= icon($ra['icon'], 'ic-sm') ?> <span class="hide-mobile"><?= e(__($ra['label'])) ?></span></button></form>
            <?php else: ?><a class="btn btn-ghost btn-xs" href="<?= e($u) ?>" title="<?= e(__($ra['label'])) ?>"><?= icon($ra['icon'], 'ic-sm') ?> <span class="hide-mobile"><?= e(__($ra['label'])) ?></span></a><?php endif; ?>
          <?php endforeach; ?>
          <a class="btn btn-ghost btn-xs btn-icon" href="<?= e(admin_url($base . '/' . $row['id'] . '/edit')) ?>" aria-label="<?= e(__('common.edit')) ?>" title="<?= e(__('common.edit')) ?>"><?= icon('edit', 'ic-sm') ?></a>
          <form method="post" action="<?= e(admin_url($base . '/' . $row['id'] . '/delete')) ?>" data-confirm="<?= e(__('admin.delete_confirm')) ?>" data-danger="1" data-confirm-ok="<?= e(__('common.delete')) ?>"><?= csrf_field() ?><button class="btn btn-ghost btn-xs btn-icon text-danger" aria-label="<?= e(__('common.delete')) ?>"><?= icon('trash', 'ic-sm') ?></button></form>
        </div></td>
      </tr>
    <?php endforeach; ?></tbody>
  </table></div>
<?php endif; ?>
</div>
<?= pagination($p) ?>
