<?php $pageTitle = __('nav.profile'); ?>
<div class="page-head"><div><h1><?= e(__('nav.profile')) ?></h1><p><?= e($a['email']) ?> · <?= e($a['role_name']) ?></p></div></div>
<form method="post" action="<?= e(admin_url('/profile')) ?>" class="card" style="max-width:560px">
  <?= csrf_field() ?>
  <div class="field"><label><?= e(__('fields.name')) ?></label><input class="input" name="name" value="<?= e($a['name']) ?>" required></div>
  <div class="field"><label><?= e(__('fields.new_password')) ?></label><input class="input" type="password" name="password" autocomplete="new-password"><span class="hint"><?= e(__('admin.help.password')) ?></span></div>
  <div class="field"><label><?= e(__('fields.password_confirmation')) ?></label><input class="input" type="password" name="password_confirmation" autocomplete="new-password"></div>
  <div class="field"><label><?= e(__('fields.current_password')) ?> *</label><input class="input" type="password" name="current_password" required autocomplete="current-password"></div>
  <button class="btn btn-primary"><?= e(__('common.save')) ?></button>
</form>
