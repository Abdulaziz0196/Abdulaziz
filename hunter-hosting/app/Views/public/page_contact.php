<?php use Hunter\Core\Setting; ?>
<section class="section"><h1><?= e(t('page.contact')) ?></h1>
  <div class="grid g3">
    <div class="card"><h3><?= icon('headset') ?> <?= e(t('contact.support')) ?></h3>
      <?php if ($v = Setting::get('support_phone')): ?><p><?= e($v) ?></p><?php endif; ?>
      <?php if ($v = Setting::get('support_email')): ?><p><a href="mailto:<?= e($v) ?>"><?= e($v) ?></a></p><?php endif; ?>
      <?php if ($v = Setting::get('support_telegram')): ?><p><?= e($v) ?></p><?php endif; ?>
      <?php if (!Setting::has('support_phone') && !Setting::has('support_email') && !Setting::has('support_telegram')): ?><p class="muted"><?= e(t('contact.not_set')) ?></p><?php endif; ?></div>
    <div class="card"><h3><?= icon('chat') ?> <?= e(t('ticket.new')) ?></h3><p class="muted"><?= e(t('contact.ticket_hint')) ?></p><a class="btn" href="<?= e(url('/account/tickets/new')) ?>"><?= e(t('ticket.new')) ?></a></div>
    <?php if ($v = Setting::get('address')): ?><div class="card"><h3><?= icon('home') ?> <?= e(t('contact.address')) ?></h3><p><?= e($v) ?></p></div><?php endif; ?>
  </div></section>
