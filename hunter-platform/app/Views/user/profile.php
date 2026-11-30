<?php $pageTitle = __('nav.profile'); ?>
<div class="page-head"><div class="row"><div class="avatar lg"><?= e(mb_strtoupper(mb_substr($u['name'], 0, 1))) ?></div><div><h1><?= e($u['name']) ?></h1><p class="break"><?= e($u['email']) ?> · <?= e(__('profile.member_since')) ?> <?= e(fmt_date($u['created_at'], false)) ?></p></div></div></div>
<div class="layout-2-even">
  <div class="card">
    <h3><?= e(__('profile.info')) ?></h3>
    <form method="post" action="<?= e(url('/profile')) ?>">
      <?= csrf_field() ?>
      <div class="field"><label for="name"><?= e(__('fields.name')) ?></label><input id="name" class="input" name="name" value="<?= e($u['name']) ?>" required maxlength="120"></div>
      <div class="field"><label><?= e(__('fields.email')) ?></label><input class="input" value="<?= e($u['email']) ?>" disabled></div>
      <div class="field"><label for="phone"><?= e(__('fields.phone')) ?></label><input id="phone" class="input" type="tel" name="phone" value="<?= e($u['phone']) ?>"></div>
      <div class="field"><label for="lang"><?= e(__('common.language')) ?></label><select id="lang" name="lang" class="input"><?php foreach (\App\Core\Lang::NAMES as $c => $n): ?><option value="<?= e($c) ?>" <?= $u['lang'] === $c ? 'selected' : '' ?>><?= e($n) ?></option><?php endforeach; ?></select></div>
      <label class="switch mb-2"><input type="checkbox" name="email_notifications" value="1" <?= $u['email_notifications'] ? 'checked' : '' ?>><span class="track"></span><span class="small"><?= e(__('profile.email_notifications')) ?></span></label>
      <button class="btn btn-primary btn-block"><?= icon('check') ?> <?= e(__('common.save')) ?></button>
    </form>
  </div>
  <div class="stack">
    <div class="card">
      <h3><?= e(__('profile.change_password')) ?></h3>
      <form method="post" action="<?= e(url('/profile/password')) ?>">
        <?= csrf_field() ?>
        <div class="field"><label for="cp"><?= e(__('fields.current_password')) ?></label><input id="cp" type="password" class="input" name="current_password" required autocomplete="current-password"></div>
        <div class="field"><label for="np"><?= e(__('fields.new_password')) ?></label><input id="np" type="password" class="input" name="password" required minlength="8" autocomplete="new-password"><span class="hint"><?= e(__('auth.password_hint')) ?></span></div>
        <div class="field"><label for="npc"><?= e(__('fields.password_confirmation')) ?></label><input id="npc" type="password" class="input" name="password_confirmation" required autocomplete="new-password"></div>
        <button class="btn btn-outline btn-block"><?= icon('lock') ?> <?= e(__('profile.update_password')) ?></button>
      </form>
    </div>
    <div class="card" id="sessions">
      <div class="card-head"><h3><?= e(__('profile.sessions')) ?></h3>
        <?php if (count($sessions) > 1): ?><form method="post" action="<?= e(url('/profile/sessions/revoke-others')) ?>" data-confirm="<?= e(__('profile.revoke_others_confirm')) ?>" data-danger="1"><?= csrf_field() ?><button class="btn btn-danger btn-xs"><?= e(__('profile.revoke_others')) ?></button></form><?php endif; ?></div>
      <div class="divider-list"><?php foreach ($sessions as $s): $isCur = hash_equals((string) $current, $s['session_hash']); ?>
        <div class="list-item"><span class="icon-box sm"><?= icon(preg_match('/Mobile|Android|iPhone/i', (string) $s['user_agent']) ? 'phone' : 'monitor') ?></span>
          <div class="grow"><div class="title small truncate"><?= e(mb_substr((string) $s['user_agent'], 0, 60) ?: 'Unknown') ?></div><div class="sub"><?= e($s['ip']) ?> · <?= e(fmt_date($s['last_activity'])) ?></div></div>
          <?php if ($isCur): ?><span class="badge badge-success"><?= e(__('profile.this_device')) ?></span><?php else: ?>
          <form method="post" action="<?= e(url('/profile/sessions/' . $s['id'] . '/revoke')) ?>"><?= csrf_field() ?><button class="btn btn-ghost btn-xs" aria-label="<?= e(__('profile.revoke')) ?>"><?= icon('x', 'ic-sm') ?></button></form><?php endif; ?>
        </div>
      <?php endforeach; ?></div>
    </div>
    <form method="post" action="<?= e(url('/logout')) ?>"><?= csrf_field() ?><button class="btn btn-ghost btn-block"><?= icon('logout') ?> <?= e(__('nav.logout')) ?></button></form>
  </div>
</div>
