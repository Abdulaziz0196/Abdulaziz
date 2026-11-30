<?php $pageTitle = __('admin.nav.settings'); $secrets = []; ?>
<div class="page-head"><div><h1><?= e(__('admin.nav.settings')) ?></h1></div></div>
<div class="tabs mb-2" style="max-width:460px"><?php foreach (['general', 'payments', 'mail'] as $t): ?><a class="<?= $tab === $t ? 'active' : '' ?>" href="<?= e(admin_url('/settings', ['tab' => $t])) ?>"><?= e(__('admin.settings_' . $t)) ?></a><?php endforeach; ?></div>
<?php if ($tab === 'payments'): ?>
  <div class="grid-4 mb-2"><?php foreach ($gateways as $code => $g): ?>
    <div class="card"><div class="row-between"><b><?= e($g['name']) ?></b><?= $g['enabled'] ? '<span class="badge badge-success">' . e(__('common.on')) . '</span>' : '<span class="badge badge-muted">' . e(__('common.off')) . '</span>' ?></div>
      <?php if ($g['missing']): ?><div class="tiny text-warning mt-1"><?= e(__('admin.requires_config')) ?>: <?= e(implode(', ', $g['missing'])) ?></div><?php else: ?><div class="tiny text-success mt-1"><?= e(__('admin.configured')) ?></div><?php endif; ?></div>
  <?php endforeach; ?></div>
  <div class="alert alert-info mb-2"><?= icon('info') ?><div class="small"><?= __('admin.webhooks_info', ['click_prepare' => '<code>' . e(url('/webhook/click/prepare')) . '</code>', 'click_complete' => '<code>' . e(url('/webhook/click/complete')) . '</code>', 'payme' => '<code>' . e(url('/webhook/payme')) . '</code>']) ?></div></div>
<?php endif; ?>
<form method="post" action="<?= e(admin_url('/settings')) ?>" class="card" style="max-width:900px">
  <?= csrf_field() ?><input type="hidden" name="tab" value="<?= e($tab) ?>">
  <div class="form-grid">
  <?php foreach ($fields as $key => $type): $opts = is_array($type) ? $type[1] : null; $type = is_array($type) ? $type[0] : $type; $v = (string) setting($key, ''); $isGwToggle = str_starts_with($key, 'gateway_'); ?>
    <?php if ($isGwToggle): ?><div class="full"><hr></div><?php endif; ?>
    <div class="field <?= $type === 'lang' ? 'full' : '' ?>">
      <?php if ($type !== 'bool'): ?><label for="s-<?= e($key) ?>"><?= e(__('settings.' . $key)) ?></label><?php endif; ?>
      <?php if ($type === 'bool'): ?>
        <label class="switch" style="margin-top:6px"><input type="checkbox" name="<?= e($key) ?>" value="1" <?= $v === '1' ? 'checked' : '' ?>><span class="track"></span><span class="<?= $isGwToggle ? 'bold' : 'small' ?>"><?= e(__('settings.' . $key)) ?></span></label>
      <?php elseif ($type === 'lang'): $cur = json_decode($v, true) ?: []; ?>
        <div class="lang-tabs"><?php foreach (config('app.locales') as $l): ?><div><span class="lang-code"><?= e($l) ?></span><input class="input" name="<?= e($key . '_' . $l) ?>" value="<?= e($cur[$l] ?? '') ?>"></div><?php endforeach; ?></div>
      <?php elseif ($type === 'secret'): ?>
        <input id="s-<?= e($key) ?>" class="input" type="password" name="<?= e($key) ?>" value="" autocomplete="new-password" placeholder="<?= $v !== '' ? '•••••••• (' . e(__('admin.saved_secret')) . ')' : '' ?>">
        <?php if ($v !== ''): ?><label class="check tiny"><input type="checkbox" name="<?= e($key) ?>_clear" value="1"> <?= e(__('admin.clear_secret')) ?></label><?php endif; ?>
      <?php elseif ($type === 'select'): ?>
        <select id="s-<?= e($key) ?>" class="input" name="<?= e($key) ?>"><?php foreach ($opts as $ok => $ov): ?><option value="<?= e($ok) ?>" <?= $v === (string) $ok ? 'selected' : '' ?>><?= e($ov) ?></option><?php endforeach; ?></select>
      <?php else: ?>
        <input id="s-<?= e($key) ?>" class="input" type="<?= $type === 'number' ? 'number' : 'text' ?>" step="any" name="<?= e($key) ?>" value="<?= e($v) ?>">
      <?php endif; ?>
      <?php if (\App\Core\Lang::has('settings.' . $key . '_hint')): ?><span class="hint"><?= e(__('settings.' . $key . '_hint')) ?></span><?php endif; ?>
    </div>
  <?php endforeach; ?>
  </div>
  <?php if ($tab === 'mail'): ?><label class="check mb-2"><input type="checkbox" name="send_test" value="1"> <?= e(__('admin.send_test_mail')) ?></label><?php endif; ?>
  <button class="btn btn-primary"><?= icon('check') ?> <?= e(__('common.save')) ?></button>
</form>
