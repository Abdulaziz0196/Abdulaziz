<div class="card mt"><h1><?= e(t('install.admin')) ?></h1>
  <form method="post" action="<?= e(url('/install/admin')) ?>"><?= csrf_field() ?>
    <div class="field"><label for="site_name"><?= e(t('install.site_name')) ?></label><input id="site_name" type="text" name="site_name" value="<?= old('site_name', 'Hunter Hosting') ?>" required maxlength="80"></div>
    <div class="field"><label for="app_url"><?= e(t('install.app_url')) ?></label><input id="app_url" type="text" name="app_url" value="<?= old('app_url', $guess_url) ?>" required><div class="help"><?= e(t('install.app_url_hint')) ?></div></div>
    <div class="row two">
      <div class="field"><label for="name"><?= e(t('f.fullname')) ?></label><input id="name" type="text" name="name" value="<?= old('name') ?>" required maxlength="100"></div>
      <div class="field"><label for="email"><?= e(t('f.email')) ?></label><input id="email" type="email" name="email" value="<?= old('email') ?>" required></div>
      <div class="field"><label for="password"><?= e(t('f.password')) ?></label><input id="password" type="password" name="password" required minlength="10" autocomplete="new-password"><div class="help"><?= e(t('install.password_rule')) ?></div></div>
      <div class="field"><label for="pc"><?= e(t('f.password_confirm')) ?></label><input id="pc" type="password" name="password_confirm" required autocomplete="new-password"></div>
    </div>
    <div class="field"><label class="check"><input type="checkbox" name="demo" value="1" checked><span><?= e(t('install.demo')) ?></span></label></div>
    <div class="field"><label class="check"><input type="checkbox" name="trust_proxy" value="1"><span><?= e(t('install.trust_proxy')) ?></span></label></div>
    <div class="field"><label class="check"><input type="checkbox" name="overwrite_ok" value="1"><span><?= e(t('install.overwrite')) ?></span></label></div>
    <button class="btn"><?= e(t('install.run')) ?></button></form></div>
