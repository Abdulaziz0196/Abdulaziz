<?php $pageTitle = __('nav.orders'); $sts = ['' => __('common.all'), 'pending' => __('status.pending'), 'processing' => __('status.processing'), 'in_progress' => __('status.in_progress'), 'completed' => __('status.completed'), 'partial' => __('status.partial'), 'canceled' => __('status.canceled'), 'refunded' => __('status.refunded'), 'failed' => __('status.failed')]; ?>
<div class="page-head"><div><h1><?= e(__('nav.orders')) ?></h1><p><?= e(__('orders.subtitle')) ?></p></div><a href="<?= e(url('/order')) ?>" class="btn btn-primary"><?= icon('plus') ?> <?= e(__('nav.new_order')) ?></a></div>
<form method="get" class="toolbar"><input type="hidden" name="status" value="<?= e($status) ?>"><div class="input-group grow"><?= icon('search') ?><input class="input" name="q" type="search" value="<?= e(\App\Core\Request::str('q')) ?>" placeholder="<?= e(__('orders.search')) ?>"></div><button class="btn btn-outline"><?= e(__('common.search')) ?></button></form>
<div class="chips mb-2"><?php foreach ($sts as $k => $n): ?><a class="chip <?= $status === $k ? 'active' : '' ?>" href="<?= e(url('/orders', $k ? ['status' => $k] : [])) ?>"><?= e($n) ?></a><?php endforeach; ?></div>
<div class="card">
  <?php if (!$p['items']): ?>
    <?php $icon = 'cart'; $title = __('orders.empty'); $text = __('orders.empty_text'); $action = '<a class="btn btn-primary" href="' . e(url('/order')) . '">' . icon('plus') . ' ' . e(__('nav.new_order')) . '</a>'; include APP_PATH . '/Views/partials/empty.php'; ?>
  <?php else: ?>
    <div class="divider-list"><?php foreach ($p['items'] as $o) { include APP_PATH . '/Views/user/_order_row.php'; } ?></div>
  <?php endif; ?>
</div>
<?= pagination($p) ?>
