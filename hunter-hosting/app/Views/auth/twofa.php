<div class="auth"><div class="card"><h1><?= e(t('auth.2fa')) ?></h1><p class="muted"><?= e(t('auth.2fa_hint')) ?></p>
  <form method="post" action="<?= e(url('/login/2fa')) ?>"><?= csrf_field() ?>
    <div class="field"><input type="text" name="code" inputmode="numeric" pattern="[0-9 ]{6,7}" maxlength="7" autocomplete="one-time-code" required autofocus style="font-size:1.6rem;text-align:center;letter-spacing:.3em"></div>
    <button class="btn btn-block"><?= e(t('auth.login')) ?></button></form></div></div>
