<?php $pageTitle = __('nav.notifications'); $ic = ['success' => 'check', 'warning' => 'alert', 'danger' => 'alert', 'info' => 'bell']; ?>
<div class="page-head"><div><h1><?= e(__('nav.notifications')) ?></h1></div>
  <form method="post" action="<?= e(url('/notifications/read-all')) ?>"><?= csrf_field() ?><button class="btn btn-outline btn-sm"><?= icon('check', 'ic-sm') ?> <?= e(__('notifications.mark_all')) ?></button></form></div>
<div class="card">
<?php if (!$p['items']): ?>
  <?php $icon = 'bell'; $title = __('notifications.empty'); $text = ''; include APP_PATH . '/Views/partials/empty.php'; ?>
<?php else: ?><div class="divider-list"><?php foreach ($p['items'] as $n): ?>
  <div class="list-item <?= !$n['seen'] ? 'notif-unread' : '' ?>">
    <span class="icon-box sm" <?= !$n['seen'] ? 'style="box-shadow:0 0 0 2px var(--primary)"' : '' ?>><?= icon($ic[$n['type']] ?? 'bell') ?></span>
    <div class="grow"><div class="title"><?= e($n['title']) ?></div><?php if ($n['body']): ?><div class="sub" style="white-space:pre-line"><?= e($n['body']) ?></div><?php endif; ?><div class="tiny text-muted mt-1"><?= e(fmt_date($n['created_at'])) ?></div></div>
    <?php if ($n['link']): ?><a class="btn btn-ghost btn-xs" href="<?= e(url($n['link'])) ?>"><?= icon('chevron-right', 'ic-sm') ?></a><?php endif; ?>
  </div>
<?php endforeach; ?></div><?php endif; ?>
</div>
<?= pagination($p) ?>
