<?php $pageTitle = __('auth.reset_title'); ?>
<div class="card card-glow auth-card reveal">
  <h1><?= e(__('auth.reset_title')) ?></h1>
  <form method="post" action="<?= e(url('/reset-password/' . $token)) ?>" class="mt-2">
    <?= csrf_field() ?>
    <div class="field"><label for="password"><?= e(__('fields.new_password')) ?></label><input id="password" type="password" class="input" name="password" required minlength="8" autocomplete="new-password"><span class="hint"><?= e(__('auth.password_hint')) ?></span></div>
    <div class="field"><label for="pc"><?= e(__('fields.password_confirmation')) ?></label><input id="pc" type="password" class="input" name="password_confirmation" required autocomplete="new-password"></div>
    <button class="btn btn-primary btn-block btn-lg"><?= e(__('auth.reset_button')) ?></button>
  </form>
</div>
