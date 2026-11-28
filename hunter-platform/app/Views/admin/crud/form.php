<?php
$pageTitle = __($res['title']);
$base = '/' . $res['name'];
$action = $isNew ? admin_url($base) : admin_url($base . '/' . $row['id']);
$val = static function (string $k) use ($row) { $o = old($k, '__none__'); return $o !== '__none__' ? $o : ($row[$k] ?? ''); };
?>
<div class="breadcrumb"><a href="<?= e(admin_url($base)) ?>"><?= e(__($res['title'])) ?></a> / <?= e($isNew ? __('admin.add') : '#' . $row['id']) ?></div>
<div class="page-head"><div><h1><?= e($isNew ? __('admin.add') : __('common.edit')) ?> — <?= e(__($res['title'])) ?></h1></div></div>
<form method="post" action="<?= e($action) ?>" class="card" style="max-width:900px">
  <?= csrf_field() ?>
  <div class="form-grid">
  <?php foreach ($res['fields'] as $k => $f): $label = __($f['label'] ?? 'fields.' . $k); $full = in_array($f['type'], ['lang', 'lang_textarea', 'textarea', 'perms'], true); ?>
    <div class="field <?= $full ? 'full' : '' ?>">
      <?php if ($f['type'] !== 'checkbox'): ?><label for="f-<?= e($k) ?>"><?= e($label) ?><?= str_contains($f['rules'] ?? '', 'required') ? ' *' : '' ?></label><?php endif; ?>
      <?php switch ($f['type']):
        case 'lang': case 'lang_textarea': $cur = json_decode((string) ($row[$k] ?? ''), true) ?: []; ?>
          <div class="lang-tabs"><?php foreach (config('app.locales') as $l): $v = old($k . '_' . $l, $cur[$l] ?? ''); ?>
            <div><span class="lang-code"><?= e($l) ?></span><?php if ($f['type'] === 'lang'): ?><input class="input" name="<?= e($k . '_' . $l) ?>" value="<?= e($v) ?>" <?= $l === 'uz' ? 'id="f-' . e($k) . '"' : '' ?>><?php else: ?><textarea class="input" rows="3" name="<?= e($k . '_' . $l) ?>"><?= e($v) ?></textarea><?php endif; ?></div>
          <?php endforeach; ?></div>
        <?php break; case 'textarea': ?>
          <textarea id="f-<?= e($k) ?>" class="input" name="<?= e($k) ?>" rows="4"><?= e($val($k)) ?></textarea>
        <?php break; case 'select': $opts = $f['options'] instanceof \Closure ? ($f['options'])() : $f['options']; ?>
          <select id="f-<?= e($k) ?>" class="input" name="<?= e($k) ?>"><?php if (isset($f['empty'])): ?><option value=""><?= e(__($f['empty'])) ?></option><?php endif; ?>
            <?php foreach ($opts as $ok => $ov): ?><option value="<?= e($ok) ?>" <?= (string) $val($k) === (string) $ok ? 'selected' : '' ?>><?= e($ov) ?></option><?php endforeach; ?></select>
        <?php break; case 'checkbox': ?>
          <label class="switch" style="margin-top:26px"><input type="checkbox" name="<?= e($k) ?>" value="1" <?= $val($k) ? 'checked' : '' ?>><span class="track"></span><span class="small"><?= e($label) ?></span></label>
        <?php break; case 'secret': ?>
          <input id="f-<?= e($k) ?>" class="input" type="password" name="<?= e($k) ?>" value="" autocomplete="new-password" placeholder="<?= !empty($row[$k]) ? '•••••••• (' . e(__('admin.saved_secret')) . ')' : '' ?>">
          <?php if (!empty($row[$k])): ?><label class="check tiny"><input type="checkbox" name="<?= e($k) ?>_clear" value="1"> <?= e(__('admin.clear_secret')) ?></label><?php endif; ?>
        <?php break; case 'password': ?>
          <input id="f-<?= e($k) ?>" class="input" type="password" name="<?= e($k) ?>" value="" autocomplete="new-password" <?= $isNew ? 'required' : '' ?>>
        <?php break; case 'datetime': $dv = $val($k); ?>
          <input id="f-<?= e($k) ?>" class="input" type="datetime-local" name="<?= e($k) ?>" value="<?= $dv ? e(date('Y-m-d\TH:i', strtotime((string) $dv))) : '' ?>">
        <?php break; case 'perms': $cur = json_decode((string) ($row[$k] ?? '[]'), true) ?: []; ?>
          <div class="grid-auto" style="grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px">
            <label class="check"><input type="checkbox" name="<?= e($k) ?>[]" value="*" <?= in_array('*', $cur, true) ? 'checked' : '' ?>> <b><?= e(__('admin.all_permissions')) ?></b></label>
            <?php foreach (\App\Controllers\Admin\Resources::PERMISSIONS as $perm): ?><label class="check small"><input type="checkbox" name="<?= e($k) ?>[]" value="<?= e($perm) ?>" <?= in_array($perm, $cur, true) ? 'checked' : '' ?>> <?= e($perm) ?></label><?php endforeach; ?>
          </div>
        <?php break; default: ?>
          <input id="f-<?= e($k) ?>" class="input" type="<?= $f['type'] === 'number' ? 'number' : ($f['type'] === 'email' ? 'email' : 'text') ?>" <?= isset($f['step']) ? 'step="' . e($f['step']) . '"' : '' ?> name="<?= e($k) ?>" value="<?= e($val($k)) ?>" placeholder="<?= e($f['placeholder'] ?? '') ?>" <?= str_contains($f['rules'] ?? '', 'required') ? 'required' : '' ?>>
      <?php endswitch; ?>
      <?php if (!empty($f['help'])): ?><span class="hint"><?= e(__($f['help'])) ?></span><?php endif; ?>
      <?php $name = $k; include APP_PATH . '/Views/partials/field_error.php'; ?>
    </div>
  <?php endforeach; ?>
  </div>
  <div class="row mt-1"><button class="btn btn-primary"><?= icon('check') ?> <?= e(__('common.save')) ?></button><a href="<?= e(admin_url($base)) ?>" class="btn btn-ghost"><?= e(__('common.cancel')) ?></a></div>
</form>
