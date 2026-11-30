<?php $pageTitle = __('admin.nav.messages'); ?>
<div class="page-head"><div><h1><?= e(__('admin.nav.messages')) ?></h1><p><?= e(__('admin.messages_text')) ?></p></div></div>
<?php if (!$p['items']): ?><div class="card"><?php $icon = 'mail'; $title = __('admin.no_records'); $text = ''; include APP_PATH . '/Views/partials/empty.php'; ?></div><?php endif; ?>
<div class="stack"><?php foreach ($p['items'] as $m): ?>
  <div class="card" <?= !$m['is_read'] ? 'style="border-color:var(--primary)"' : '' ?>>
    <div class="row-between wrap"><div><b><?= e($m['name']) ?></b> · <a href="mailto:<?= e($m['email']) ?>"><?= e($m['email']) ?></a></div><span class="tiny text-muted"><?= e(fmt_date($m['created_at'])) ?> · <?= e($m['ip']) ?></span></div>
    <?php if ($m['subject']): ?><div class="bold mt-1"><?= e($m['subject']) ?></div><?php endif; ?>
    <p class="mt-1 mb-1 break" style="white-space:pre-wrap"><?= e($m['message']) ?></p>
    <?php if (!$m['is_read']): ?><a class="btn btn-ghost btn-xs" href="<?= e(admin_url('/messages', ['read' => $m['id']])) ?>"><?= icon('check', 'ic-sm') ?> <?= e(__('admin.mark_read')) ?></a><?php endif; ?>
  </div>
<?php endforeach; ?></div>
<?= pagination($p) ?>
