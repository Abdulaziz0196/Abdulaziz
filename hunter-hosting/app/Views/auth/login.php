<div class="auth"><div class="card">
  <h1><?= e(t('auth.login')) ?></h1>
  <form method="post" action="<?= e(url('/login')) ?>" autocomplete="on">
    <?= csrf_field() ?>
    <div class="field"><label for="email"><?= e(t('f.email')) ?></label><input id="email" type="email" name="email" value="<?= old('email') ?>" required autocomplete="email" autofocus></div>
    <div class="field"><label for="password"><?= e(t('f.password')) ?></label><input id="password" type="password" name="password" required autocomplete="current-password"></div>
    <button class="btn btn-block"><?= e(t('auth.login')) ?></button>
  </form>
  <p class="center mt"><a href="<?= e(url('/forgot')) ?>"><?= e(t('auth.forgot')) ?></a></p>
  <p class="center muted"><?= e(t('auth.no_account')) ?> <a href="<?= e(url('/register')) ?>"><?= e(t('auth.register')) ?></a></p>
</div></div>
