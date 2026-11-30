<?php $pageTitle = __('admin.nav.tickets'); ?>
<div class="page-head"><div><h1><?= e(__('admin.nav.tickets')) ?></h1></div></div>
<div class="tabs mb-2" style="max-width:620px">
  <a class="<?= $status === '' ? 'active' : '' ?>" href="<?= e(admin_url('/tickets')) ?>"><?= e(__('admin.needs_reply')) ?></a>
  <?php foreach (['open', 'customer_reply', 'answered', 'closed'] as $s): ?><a class="<?= $status === $s ? 'active' : '' ?>" href="<?= e(admin_url('/tickets', ['status' => $s])) ?>"><?= e(__('status.' . $s)) ?></a><?php endforeach; ?>
</div>
<form method="get" class="toolbar"><input type="hidden" name="status" value="<?= e($status) ?>"><div class="input-group grow"><?= icon('search') ?><input class="input" type="search" name="q" value="<?= e(\App\Core\Request::str('q')) ?>" placeholder="<?= e(__('common.search')) ?>"></div><button class="btn btn-outline"><?= e(__('common.search')) ?></button></form>
<div class="card">
<?php if (!$p['items']): ?><?php $icon = 'message'; $title = __('tickets.empty'); $text = ''; include APP_PATH . '/Views/partials/empty.php'; ?><?php else: ?>
  <div class="divider-list"><?php foreach ($p['items'] as $t): ?>
    <a href="<?= e(admin_url('/tickets/' . $t['id'])) ?>" class="list-item" style="color:inherit"><span class="icon-box sm"><?= icon('message') ?></span><div class="grow"><div class="title truncate"><?= $t['priority'] === 'high' ? '<span class="badge badge-danger badge-plain">!</span> ' : '' ?><?= e($t['subject']) ?></div><div class="sub truncate">#<?= (int) $t['id'] ?> · <?= e($t['email']) ?> · <?= e(__('tickets.dept_' . $t['department'])) ?> · <?= e(fmt_date($t['last_reply_at'])) ?></div></div><?= status_badge($t['status']) ?></a>
  <?php endforeach; ?></div>
<?php endif; ?>
</div>
<?= pagination($p) ?>
