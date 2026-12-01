<div class="auth"><div class="card"><h1><?= e(t('auth.reset')) ?></h1>
  <form method="post" action="<?= e(url('/reset/' . $token)) ?>"><?= csrf_field() ?>
    <div class="field"><label for="password"><?= e(t('f.password_new')) ?></label><input id="password" type="password" name="password" required minlength="8" autocomplete="new-password"><div class="help"><?= e(t('val.password_hint')) ?></div></div>
    <div class="field"><label for="pc"><?= e(t('f.password_confirm')) ?></label><input id="pc" type="password" name="password_confirm" required autocomplete="new-password"></div>
    <button class="btn btn-block"><?= e(t('common.save')) ?></button></form></div></div>
