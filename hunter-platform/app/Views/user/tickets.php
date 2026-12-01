<?php $pageTitle = __('nav.tickets'); ?>
<div class="page-head"><div><h1><?= e(__('nav.tickets')) ?></h1><p><?= e(__('tickets.subtitle')) ?></p></div><a href="<?= e(url('/tickets/new')) ?>" class="btn btn-primary"><?= icon('plus') ?> <?= e(__('tickets.new')) ?></a></div>
<div class="card">
<?php if (!$p['items']): ?>
  <?php $icon = 'message'; $title = __('tickets.empty'); $text = __('tickets.empty_text'); include APP_PATH . '/Views/partials/empty.php'; ?>
<?php else: ?><div class="divider-list"><?php foreach ($p['items'] as $t): ?>
  <a href="<?= e(url('/tickets/' . $t['id'])) ?>" class="list-item" style="color:inherit"><span class="icon-box sm"><?= icon('message') ?></span><div class="grow"><div class="title truncate"><?= e($t['subject']) ?></div><div class="sub">#<?= (int) $t['id'] ?> · <?= e(__('tickets.dept_' . $t['department'])) ?> · <?= e(fmt_date($t['last_reply_at'])) ?></div></div><?= status_badge($t['status']) ?></a>
<?php endforeach; ?></div><?php endif; ?>
</div>
<?= pagination($p) ?>
