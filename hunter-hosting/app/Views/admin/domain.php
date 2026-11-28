<div class="page-head"><h1><?= e($d['name']) ?></h1><?= status_badge($d['status']) ?></div>
<p class="muted"><?= e($d['user_name']) ?> · <?= (int) $d['years'] ?> <?= e(t('domain.year')) ?> · <?= e(money($d['price'])) ?></p>
<form method="post" action="<?= e(url('/admin/domains/' . $d['id'])) ?>" class="card"><?= csrf_field() ?>
  <div class="row two">
    <div class="field"><label><?= e(t('f.status')) ?></label><select name="status"><?php foreach (['pending', 'active', 'expired', 'cancelled'] as $st): ?><option value="<?= $st ?>" <?= $d['status'] === $st ? 'selected' : '' ?>><?= e(t('status.' . $st)) ?></option><?php endforeach; ?></select></div>
    <div class="field"><label><?= e(t('f.registrar')) ?></label><input type="text" name="registrar" value="<?= e($d['registrar']) ?>" maxlength="30"></div>
    <div class="field"><label><?= e(t('domain.registered')) ?></label><input type="datetime-local" name="registered_at" value="<?= $d['registered_at'] ? e(date('Y-m-d\TH:i', strtotime($d['registered_at']))) : '' ?>"></div>
    <div class="field"><label><?= e(t('domain.expires')) ?></label><input type="datetime-local" name="expires_at" value="<?= $d['expires_at'] ? e(date('Y-m-d\TH:i', strtotime($d['expires_at']))) : '' ?>"></div>
  </div>
  <div class="field"><label><?= e(t('domain.nameservers')) ?></label><textarea name="nameservers"><?= e(implode("\n", $ns)) ?></textarea></div>
  <div class="field"><label>EPP / Auth code</label><input type="password" name="epp" autocomplete="new-password" placeholder="<?= $epp ? '•••••• (' . e(t('admin.secret_saved')) . ')' : '' ?>"></div>
  <div class="field"><label><?= e(t('f.note')) ?></label><textarea name="note"><?= e($d['note']) ?></textarea></div>
  <button class="btn"><?= e(t('common.save')) ?></button></form>
<?php if ($tasks): ?><h2 class="mt2"><?= e(t('admin.tasks')) ?></h2><div class="table-wrap"><table><tbody><?php foreach ($tasks as $tk): ?><tr><td><?= e(t('task.' . $tk['kind'])) ?></td><td><?= status_badge($tk['status']) ?></td><td class="wrap muted small"><?= e($tk['last_error']) ?></td></tr><?php endforeach; ?></tbody></table></div><?php endif; ?>
