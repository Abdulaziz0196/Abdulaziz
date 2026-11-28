<div class="auth"><div class="card">
  <h1><?= e(t('auth.register')) ?></h1>
  <form method="post" action="<?= e(url('/register')) ?>">
    <?= csrf_field() ?>
    <div class="field"><label for="name"><?= e(t('f.fullname')) ?></label><input id="name" type="text" name="name" value="<?= old('name') ?>" required maxlength="100" autocomplete="name"></div>
    <div class="field"><label for="email"><?= e(t('f.email')) ?></label><input id="email" type="email" name="email" value="<?= old('email') ?>" required autocomplete="email"></div>
    <div class="field"><label for="phone"><?= e(t('f.phone')) ?></label><input id="phone" type="tel" name="phone" value="<?= old('phone') ?>" placeholder="+998 90 123 45 67" autocomplete="tel"></div>
    <div class="field"><label for="password"><?= e(t('f.password')) ?></label><input id="password" type="password" name="password" required minlength="8" autocomplete="new-password"><div class="help"><?= e(t('val.password_hint')) ?></div></div>
    <div class="field"><label for="pc"><?= e(t('f.password_confirm')) ?></label><input id="pc" type="password" name="password_confirm" required autocomplete="new-password"></div>
    <div class="field"><label class="check"><input type="checkbox" name="terms" value="1" required><span><?= e(t('auth.accept')) ?> <a href="<?= e(url('/page/terms')) ?>" target="_blank" rel="noopener"><?= e(t('page.terms')) ?></a></span></label></div>
    <button class="btn btn-block"><?= e(t('auth.register')) ?></button>
  </form>
  <p class="center muted mt"><?= e(t('auth.have_account')) ?> <a href="<?= e(url('/login')) ?>"><?= e(t('auth.login')) ?></a></p>
</div></div>
