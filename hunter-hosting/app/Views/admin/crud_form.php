<?php $full = \Hunter\Core\Auth::isFullAdmin(); $action = url('/admin/' . $res['name'] . ($id ? "/{$id}/edit" : '/new')); ?>
<div class="page-head"><h1><?= e(t($res['title'])) ?> — <?= e(t($id ? 'common.edit' : 'common.add')) ?></h1><a class="btn btn-sm btn-ghost" href="<?= e(url('/admin/' . $res['name'])) ?>">← <?= e(t('common.back')) ?></a></div>
<form method="post" action="<?= e($action) ?>" class="card"><?= csrf_field() ?>
  <div class="row two">
  <?php foreach ($res['fields'] as $f => $def): $v = $row[$def['column'] ?? $f] ?? ($row[$f] ?? ''); $label = t('f.' . $f); ?>
    <?php if ($def['type'] === 'bool'): ?>
      <div class="field"><label class="check"><input type="checkbox" name="<?= $f ?>" value="1" <?= !empty($v) ? 'checked' : '' ?>><span><?= e($label) ?></span></label></div>
    <?php else: ?>
      <div class="field" <?= in_array($def['type'], ['textarea'], true) ? 'style="grid-column:1/-1"' : '' ?>><label for="f_<?= $f ?>"><?= e($label) ?><?= !empty($def['required']) ? ' *' : '' ?></label>
      <?php if ($def['type'] === 'select'): ?>
        <select id="f_<?= $f ?>" name="<?= $f ?>"><?php foreach ($def['options'] as $k => $ol): ?><option value="<?= e($k) ?>" <?= (string) $v === (string) $k ? 'selected' : '' ?>><?= e(str_contains($ol, '.') && !str_contains($ol, ' ') ? t($ol) : $ol) ?></option><?php endforeach; ?></select>
      <?php elseif ($def['type'] === 'node'): ?>
        <select id="f_<?= $f ?>" name="<?= $f ?>"><option value="">— <?= e(t('common.auto')) ?> —</option><?php foreach ($nodes as $n): ?><option value="<?= (int) $n['id'] ?>" <?= (int) $v === (int) $n['id'] ? 'selected' : '' ?>><?= e($n['name'] . ' (' . $n['type'] . ')') ?></option><?php endforeach; ?></select>
      <?php elseif ($def['type'] === 'textarea'): ?>
        <textarea id="f_<?= $f ?>" name="<?= $f ?>" spellcheck="false"><?= e($v) ?></textarea>
      <?php elseif ($def['type'] === 'secret'): ?>
        <input id="f_<?= $f ?>" type="password" name="<?= $f ?>" autocomplete="new-password" placeholder="<?= $id && !empty($row['secret_enc']) ? '•••••••• (' . e(t('admin.secret_saved')) . ')' : '' ?>">
      <?php elseif ($def['type'] === 'datetime'): ?>
        <input id="f_<?= $f ?>" type="datetime-local" name="<?= $f ?>" value="<?= $v ? e(date('Y-m-d\TH:i', (int) strtotime((string) $v))) : '' ?>">
      <?php else: ?>
        <input id="f_<?= $f ?>" type="<?= in_array($def['type'], ['int', 'decimal'], true) ? 'number' : 'text' ?>" name="<?= $f ?>" value="<?= e($v) ?>" <?= $def['type'] === 'decimal' ? 'step="0.01"' : '' ?> <?= !empty($def['required']) ? 'required' : '' ?> <?= !empty($def['max']) ? 'maxlength="' . (int) $def['max'] . '"' : '' ?>>
      <?php endif; ?>
      <?php if (!empty($def['help'])): ?><div class="help"><?= e(t($def['help'])) ?></div><?php endif; ?></div>
    <?php endif; ?>
  <?php endforeach; ?>
  </div>
  <?php if ($full): ?><button class="btn"><?= e(t('common.save')) ?></button><?php else: ?><p class="muted"><?= e(t('admin.read_only')) ?></p><?php endif; ?>
</form>
<?php if ($id && $full): ?>
  <div class="mt" style="display:flex;gap:10px;flex-wrap:wrap">
  <?php if ($res['name'] === 'nodes'): ?><form method="post" action="<?= e(url('/admin/nodes/' . $id . '/test')) ?>"><?= csrf_field() ?><button class="btn btn-ghost"><?= icon('refresh', 16) ?> <?= e(t('admin.test_connection')) ?></button></form><?php endif; ?>
  <form method="post" action="<?= e(url('/admin/' . $res['name'] . '/' . $id . '/delete')) ?>" data-confirm="<?= e(t('common.confirm_delete')) ?>"><?= csrf_field() ?><button class="btn btn-danger"><?= e(t('common.delete')) ?></button></form></div>
<?php endif; ?>
