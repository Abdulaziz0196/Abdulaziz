<?php $labels = ['general' => 'set.general', 'payments' => 'set.payments', 'mail' => 'set.mail', 'registrar' => 'set.registrar', 'billing' => 'set.billing']; ?>
<div class="page-head"><h1><?= e(t('admin.settings')) ?></h1></div>
<div class="tabs"><?php foreach ($groups as $g => $_): ?><a href="<?= e(url('/admin/settings/' . $g)) ?>" class="<?= $g === $group ? 'on' : '' ?>"><?= e(t($labels[$g])) ?></a><?php endforeach; ?></div>

<?php if ($group === 'payments'): ?>
<div class="card mb"><h3><?= icon('wallet') ?> <?= e(t('set.integration_status')) ?></h3>
  <ul class="ready"><?php foreach (['click', 'payme', 'uzcard', 'usdt'] as $k): ?><li><span class="dot <?= $status[$k] ? 'ok' : 'no' ?>"></span> <b><?= e(t('pay.m.' . $k)) ?></b> — <?= e(t($status[$k] ? 'set.configured' : 'set.awaiting')) ?></li><?php endforeach; ?></ul>
  <p class="small muted mt"><?= e(t('set.webhooks')) ?><br>Click: <span class="mono"><?= e(abs_url('pay/click')) ?></span><br>Payme: <span class="mono"><?= e(abs_url('pay/payme')) ?></span></p></div>
<?php elseif ($group === 'registrar'): ?>
<div class="card mb"><ul class="ready"><li><span class="dot <?= $status['namecheap'] ? 'ok' : 'no' ?>"></span> Namecheap API — <?= e(t($status['namecheap'] ? 'set.configured' : 'set.awaiting')) ?></li></ul><p class="small muted"><?= e(t('set.registrar_hint')) ?></p></div>
<?php elseif ($group === 'mail'): ?>
<div class="card mb"><ul class="ready"><li><span class="dot <?= $status['smtp'] ? 'ok' : 'no' ?>"></span> SMTP — <?= e(t($status['smtp'] ? 'set.configured' : 'set.mail_fallback')) ?></li></ul></div>
<?php endif; ?>

<form method="post" action="<?= e(url('/admin/settings/' . $group)) ?>" class="card"><?= csrf_field() ?>
  <div class="row two">
  <?php foreach ($fields as $k => [$type]): ?>
    <?php if ($type === 'bool'): ?>
      <div class="field"><label class="check"><input type="checkbox" name="<?= $k ?>" value="1" <?= $values[$k] === '1' ? 'checked' : '' ?>><span><?= e(t('s.' . $k)) ?></span></label></div>
    <?php elseif ($type === 'secret'): ?>
      <div class="field"><label for="s_<?= $k ?>"><?= e(t('s.' . $k)) ?></label><input id="s_<?= $k ?>" type="password" name="<?= $k ?>" autocomplete="new-password" placeholder="<?= !empty($secretSet[$k]) ? '•••••••• (' . e(t('admin.secret_saved')) . ')' : '' ?>"><div class="help"><?= e(t('set.secret_hint')) ?></div></div>
    <?php elseif (str_starts_with($type, 'select:')): ?>
      <div class="field"><label for="s_<?= $k ?>"><?= e(t('s.' . $k)) ?></label><select id="s_<?= $k ?>" name="<?= $k ?>"><?php foreach (explode(',', substr($type, 7)) as $o): ?><option value="<?= $o ?>" <?= $values[$k] === $o ? 'selected' : '' ?>><?= e($o) ?></option><?php endforeach; ?></select></div>
    <?php else: ?>
      <div class="field"><label for="s_<?= $k ?>"><?= e(t('s.' . $k)) ?></label><input id="s_<?= $k ?>" type="text" name="<?= $k ?>" value="<?= e($k === 'period_discounts' ? implode(',', array_map(fn($m, $d) => "$m:$d", array_keys(\Hunter\Services\Pricing::discounts()), \Hunter\Services\Pricing::discounts())) : $values[$k]) ?>" maxlength="500"><?php if (t('sh.' . $k) !== 'sh.' . $k): ?><div class="help"><?= e(t('sh.' . $k)) ?></div><?php endif; ?></div>
    <?php endif; ?>
  <?php endforeach; ?></div>
  <button class="btn"><?= e(t('common.save')) ?></button>
  <?php if ($group === 'mail'): ?><button class="btn btn-ghost" name="send_test" value="1"><?= e(t('admin.send_test_mail')) ?></button><?php endif; ?>
</form>
