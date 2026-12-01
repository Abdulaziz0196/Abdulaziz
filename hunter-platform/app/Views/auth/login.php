<?php $pageTitle = __('auth.login_title'); ?>
<div class="card card-glow auth-card reveal">
  <h1><?= e(__('auth.login_title')) ?></h1>
  <p class="text-muted"><?= e(__('auth.login_text')) ?></p>
  <form method="post" action="<?= e(url('/login')) ?>" class="mt-2">
    <?= csrf_field() ?>
    <div class="field"><label for="email"><?= e(__('fields.email')) ?></label>
      <div class="input-group"><?= icon('mail') ?><input id="email" type="email" class="input" name="email" value="<?= e(old('email')) ?>" required autocomplete="email" autofocus></div></div>
    <div class="field"><div class="row-between"><label for="password"><?= e(__('fields.password')) ?></label><a class="small" href="<?= e(url('/forgot-password')) ?>"><?= e(__('auth.forgot')) ?></a></div>
      <div class="input-group"><?= icon('lock') ?><input id="password" type="password" class="input" name="password" required autocomplete="current-password"><button type="button" class="pw-toggle" data-pw-toggle="password" aria-label="Show"><?= icon('eye', 'ic-sm') ?></button></div></div>
    <button class="btn btn-primary btn-block btn-lg mt-1"><?= e(__('auth.login_button')) ?></button>
  </form>
  <div class="auth-sep"><?= e(__('auth.or')) ?></div>
  <a href="<?= e(url('/register')) ?>" class="btn btn-outline btn-block"><?= e(__('auth.create_account')) ?></a>
</div>
