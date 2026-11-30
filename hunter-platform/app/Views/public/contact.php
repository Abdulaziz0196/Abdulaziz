<?php $pageTitle = __('nav.contact'); ?>
<section class="section" style="padding-top:32px"><div class="container">
  <div class="section-head"><h1><?= e(__('contact.title')) ?></h1><p><?= e(__('contact.lead')) ?></p></div>
  <div class="layout-2">
    <div class="card">
      <form method="post" action="<?= e(url('/contact')) ?>">
        <?= csrf_field() ?>
        <input type="text" name="website" value="" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
        <div class="form-grid">
          <div class="field"><label for="c-name"><?= e(__('fields.name')) ?></label><input id="c-name" class="input" name="name" value="<?= e(old('name', auth_user()['name'] ?? '')) ?>" required maxlength="120"><?php $name = 'name'; include APP_PATH . '/Views/partials/field_error.php'; ?></div>
          <div class="field"><label for="c-email"><?= e(__('fields.email')) ?></label><input id="c-email" type="email" class="input" name="email" value="<?= e(old('email', auth_user()['email'] ?? '')) ?>" required><?php $name = 'email'; include APP_PATH . '/Views/partials/field_error.php'; ?></div>
          <div class="field full"><label for="c-subject"><?= e(__('fields.subject')) ?></label><input id="c-subject" class="input" name="subject" value="<?= e(old('subject')) ?>" maxlength="190"></div>
          <div class="field full"><label for="c-msg"><?= e(__('fields.message')) ?></label><textarea id="c-msg" class="input" name="message" required minlength="10" maxlength="5000"><?= e(old('message')) ?></textarea><?php $name = 'message'; include APP_PATH . '/Views/partials/field_error.php'; ?></div>
        </div>
        <button class="btn btn-primary btn-block"><?= icon('send') ?> <?= e(__('contact.send')) ?></button>
      </form>
    </div>
    <div class="stack">
      <div class="card list-item"><span class="icon-box"><?= icon('mail') ?></span><div class="grow"><div class="sub"><?= e(__('fields.email')) ?></div><a class="title break" href="mailto:<?= e(setting('support_email')) ?>"><?= e(setting('support_email')) ?></a></div></div>
      <div class="card list-item"><span class="icon-box"><?= icon('phone') ?></span><div class="grow"><div class="sub"><?= e(__('fields.phone')) ?></div><div class="title"><?= e(setting('support_phone')) ?></div></div></div>
      <div class="card list-item"><span class="icon-box telegram"><?= icon('send') ?></span><div class="grow"><div class="sub">Telegram</div><div class="title"><?= e(setting('support_telegram')) ?></div></div></div>
      <div class="card list-item"><span class="icon-box"><?= icon('globe') ?></span><div class="grow"><div class="sub"><?= e(__('contact.address')) ?></div><div class="title"><?= e(tr(setting('address'))) ?></div></div></div>
    </div>
  </div>
</div></section>
