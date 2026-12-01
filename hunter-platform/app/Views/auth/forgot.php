<?php $pageTitle = __('auth.forgot_title'); ?>
<div class="card card-glow auth-card reveal">
  <span class="icon-box solid mb-2"><?= icon('key') ?></span>
  <h1><?= e(__('auth.forgot_title')) ?></h1>
  <p class="text-muted"><?= e(__('auth.forgot_text')) ?></p>
  <form method="post" action="<?= e(url('/forgot-password')) ?>">
    <?= csrf_field() ?>
    <div class="field"><label for="email"><?= e(__('fields.email')) ?></label><div class="input-group"><?= icon('mail') ?><input id="email" type="email" class="input" name="email" required autofocus></div></div>
    <button class="btn btn-primary btn-block btn-lg"><?= e(__('auth.send_link')) ?></button>
  </form>
  <p class="text-center small mt-2 mb-0"><a href="<?= e(url('/login')) ?>">← <?= e(__('auth.back_login')) ?></a></p>
</div>
