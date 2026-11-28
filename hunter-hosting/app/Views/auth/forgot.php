<div class="auth"><div class="card"><h1><?= e(t('auth.forgot')) ?></h1><p class="muted"><?= e(t('auth.forgot_hint')) ?></p>
  <form method="post" action="<?= e(url('/forgot')) ?>"><?= csrf_field() ?>
    <div class="field"><label for="email"><?= e(t('f.email')) ?></label><input id="email" type="email" name="email" required autocomplete="email"></div>
    <button class="btn btn-block"><?= e(t('auth.send_link')) ?></button></form></div></div>
