<?php $pageTitle = __('auth.register_title'); ?>
<div class="card card-glow auth-card reveal">
  <h1><?= e(__('auth.register_title')) ?></h1>
  <p class="text-muted"><?= e(__('auth.register_text')) ?></p>
  <form method="post" action="<?= e(url('/register')) ?>" class="mt-2">
    <?= csrf_field() ?>
    <input type="text" name="website" value="" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
    <div class="field"><label for="name"><?= e(__('fields.name')) ?></label><div class="input-group"><?= icon('user') ?><input id="name" class="input" name="name" value="<?= e(old('name')) ?>" required maxlength="120" autocomplete="name"></div><?php $name = 'name'; include APP_PATH . '/Views/partials/field_error.php'; ?></div>
    <div class="field"><label for="email"><?= e(__('fields.email')) ?></label><div class="input-group"><?= icon('mail') ?><input id="email" type="email" class="input" name="email" value="<?= e(old('email')) ?>" required autocomplete="email"></div><?php $name = 'email'; include APP_PATH . '/Views/partials/field_error.php'; ?></div>
    <div class="field"><label for="phone"><?= e(__('fields.phone')) ?> <span class="text-muted">(<?= e(__('common.optional')) ?>)</span></label><div class="input-group"><?= icon('phone') ?><input id="phone" type="tel" class="input" name="phone" value="<?= e(old('phone')) ?>" placeholder="+998 90 123 45 67" autocomplete="tel"></div><?php $name = 'phone'; include APP_PATH . '/Views/partials/field_error.php'; ?></div>
    <div class="field"><label for="password"><?= e(__('fields.password')) ?></label><div class="input-group"><?= icon('lock') ?><input id="password" type="password" class="input" name="password" required minlength="8" autocomplete="new-password"><button type="button" class="pw-toggle" data-pw-toggle="password" aria-label="Show"><?= icon('eye', 'ic-sm') ?></button></div><span class="hint"><?= e(__('auth.password_hint')) ?></span><?php $name = 'password'; include APP_PATH . '/Views/partials/field_error.php'; ?></div>
    <div class="field"><label for="password_confirmation"><?= e(__('fields.password_confirmation')) ?></label><div class="input-group"><?= icon('lock') ?><input id="password_confirmation" type="password" class="input" name="password_confirmation" required autocomplete="new-password"></div></div>
    <label class="check mb-2"><input type="checkbox" name="agree" value="1" required> <span><?= __('auth.agree', ['terms' => '<a href="' . e(url('/terms')) . '" target="_blank">' . e(__('nav.terms')) . '</a>', 'privacy' => '<a href="' . e(url('/privacy')) . '" target="_blank">' . e(__('nav.privacy')) . '</a>']) ?></span></label>
    <button class="btn btn-primary btn-block btn-lg"><?= e(__('auth.register_button')) ?></button>
  </form>
  <p class="text-center small mt-2 mb-0"><?= e(__('auth.have_account')) ?> <a href="<?= e(url('/login')) ?>"><?= e(__('nav.login')) ?></a></p>
</div>
