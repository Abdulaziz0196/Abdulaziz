<div class="page-head"><h1><?= e(t('acc.profile')) ?></h1></div>
<div class="grid g2">
  <div class="card"><h3><?= icon('user') ?> <?= e(t('acc.profile')) ?></h3>
    <form method="post" action="<?= e(url('/account/profile')) ?>"><?= csrf_field() ?>
      <div class="field"><label for="name"><?= e(t('f.fullname')) ?></label><input id="name" type="text" name="name" value="<?= e($u['name']) ?>" required maxlength="100"></div>
      <div class="field"><label><?= e(t('f.email')) ?></label><input type="email" value="<?= e($u['email']) ?>" disabled></div>
      <div class="field"><label for="phone"><?= e(t('f.phone')) ?></label><input id="phone" type="tel" name="phone" value="<?= e($u['phone']) ?>"></div>
      <div class="field"><label for="lang"><?= e(t('f.language')) ?></label><select id="lang" name="lang"><?php foreach (\Hunter\Core\I18n::LANGS as $c => $n): ?><option value="<?= $c ?>" <?= $u['lang'] === $c ? 'selected' : '' ?>><?= e($n) ?></option><?php endforeach; ?></select></div>
      <button class="btn"><?= e(t('common.save')) ?></button></form></div>
  <div class="card"><h3><?= icon('lock') ?> <?= e(t('auth.change_password')) ?></h3>
    <form method="post" action="<?= e(url('/account/password')) ?>"><?= csrf_field() ?>
      <div class="field"><label for="cp"><?= e(t('f.password_current')) ?></label><input id="cp" type="password" name="current_password" required autocomplete="current-password"></div>
      <div class="field"><label for="np"><?= e(t('f.password_new')) ?></label><input id="np" type="password" name="password" required minlength="8" autocomplete="new-password"><div class="help"><?= e(t('val.password_hint')) ?></div></div>
      <div class="field"><label for="npc"><?= e(t('f.password_confirm')) ?></label><input id="npc" type="password" name="password_confirm" required autocomplete="new-password"></div>
      <button class="btn"><?= e(t('common.save')) ?></button></form></div>
  <div class="card"><h3><?= icon('shield') ?> <?= e(t('auth.2fa')) ?></h3>
    <?php if ($u['totp_enabled']): ?>
      <p><span class="badge badge-ok"><?= e(t('common.on')) ?></span> <?= e(t('auth.2fa_on')) ?></p>
      <form method="post" action="<?= e(url('/account/2fa')) ?>"><?= csrf_field() ?><input type="hidden" name="do" value="disable">
        <div class="field"><label for="dp"><?= e(t('f.password_current')) ?></label><input id="dp" type="password" name="current_password" required></div>
        <button class="btn btn-danger"><?= e(t('auth.2fa_disable')) ?></button></form>
    <?php else: ?>
      <p class="muted"><?= e(t('auth.2fa_setup_hint')) ?></p>
      <p><?= e(t('auth.2fa_secret')) ?>: <span class="mono"><?= e(trim(chunk_split($totp_secret, 4, ' '))) ?></span></p>
      <p class="small muted"><?= e(t('auth.2fa_uri')) ?> <span class="mono" style="word-break:break-all"><?= e($totp_uri) ?></span></p>
      <form method="post" action="<?= e(url('/account/2fa')) ?>"><?= csrf_field() ?><input type="hidden" name="do" value="enable">
        <div class="field"><label for="code"><?= e(t('auth.2fa_code')) ?></label><input id="code" type="text" name="code" inputmode="numeric" maxlength="7" required autocomplete="one-time-code"></div>
        <button class="btn"><?= e(t('auth.2fa_enable')) ?></button></form>
    <?php endif; ?></div>
</div>
