<?php $pageTitle = __('admin.login_title'); ?>
<div class="card card-glow auth-card reveal">
  <span class="icon-box solid mb-2"><?= icon('shield') ?></span>
  <h1><?= e(__('admin.login_title')) ?></h1>
  <p class="text-muted"><?= e(__('admin.login_text')) ?></p>
  <form method="post" action="<?= e(admin_url('/login')) ?>">
    <?= csrf_field() ?>
    <div class="field"><label for="email"><?= e(__('fields.email')) ?></label><input id="email" type="email" class="input" name="email" value="<?= e(old('email')) ?>" required autocomplete="username" autofocus></div>
    <div class="field"><label for="password"><?= e(__('fields.password')) ?></label><div class="input-group"><input id="password" type="password" class="input" style="padding-left:14px" name="password" required autocomplete="current-password"><button type="button" class="pw-toggle" data-pw-toggle="password" aria-label="Show"><?= icon('eye', 'ic-sm') ?></button></div></div>
    <button class="btn btn-primary btn-block btn-lg"><?= e(__('auth.login_button')) ?></button>
  </form>
</div>
