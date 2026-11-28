<?php $pageTitle = __('nav.dashboard'); ?>
<div class="page-head"><div><h1><?= e(__('dashboard.hello', ['name' => explode(' ', $u['name'])[0]])) ?> 👋</h1><p><?= e(__('dashboard.subtitle')) ?></p></div></div>
<div class="layout-2">
  <div class="stack">
    <div class="card balance-card reveal">
      <div class="label small"><?= icon('wallet', 'ic-sm') ?> <?= e(__('wallet.balance')) ?></div>
      <div class="amount"><?= money($u['balance']) ?></div>
      <div class="row wrap" style="position:relative;z-index:1">
        <a href="<?= e(url('/wallet')) ?>" class="btn btn-light btn-sm"><?= icon('plus', 'ic-sm') ?> <?= e(__('wallet.top_up')) ?></a>
        <a href="<?= e(url('/transactions')) ?>" class="btn btn-sm" style="background:rgba(255,255,255,.16);color:#fff"><?= icon('receipt', 'ic-sm') ?> <?= e(__('nav.transactions')) ?></a>
      </div>
    </div>
    <div class="quick-actions reveal reveal-2">
      <a href="<?= e(url('/order')) ?>"><span class="icon-box sm solid"><?= icon('plus') ?></span><?= e(__('nav.new_order')) ?></a>
      <a href="<?= e(url('/hosting')) ?>"><span class="icon-box sm"><?= icon('server') ?></span><?= e(__('nav.hosting_short')) ?></a>
      <a href="<?= e(url('/domains')) ?>"><span class="icon-box sm"><?= icon('globe') ?></span><?= e(__('nav.domains')) ?></a>
      <a href="<?= e(url('/tickets/new')) ?>"><span class="icon-box sm"><?= icon('message') ?></span><?= e(__('nav.support')) ?></a>
    </div>
    <div class="grid-2 reveal reveal-3">
      <div class="card stat"><span class="label"><?= icon('list', 'ic-sm') ?> <?= e(__('dashboard.total_orders')) ?></span><span class="value"><?= number_format($stats['orders']) ?></span><span class="delta"><?= (int) $stats['active_orders'] ?> <?= e(__('dashboard.active')) ?></span></div>
      <div class="card stat"><span class="label"><?= icon('trending', 'ic-sm') ?> <?= e(__('dashboard.spent')) ?></span><span class="value" style="font-size:1.15rem"><?= money($stats['spent']) ?></span></div>
      <div class="card stat"><span class="label"><?= icon('server', 'ic-sm') ?> <?= e(__('dashboard.services')) ?></span><span class="value"><?= (int) $stats['services'] ?></span></div>
      <div class="card stat"><span class="label"><?= icon('message', 'ic-sm') ?> <?= e(__('dashboard.tickets')) ?></span><span class="value"><?= (int) $stats['tickets'] ?></span></div>
    </div>
    <div class="card">
      <div class="card-head"><h3><?= e(__('dashboard.recent_orders')) ?></h3><a href="<?= e(url('/orders')) ?>" class="small"><?= e(__('common.view_all')) ?></a></div>
      <?php if (!$orders): ?>
        <?php $icon = 'cart'; $title = __('orders.empty'); $text = __('orders.empty_text'); $action = '<a class="btn btn-primary" href="' . e(url('/order')) . '">' . icon('plus') . ' ' . e(__('nav.new_order')) . '</a>'; include APP_PATH . '/Views/partials/empty.php'; unset($action); ?>
      <?php else: ?>
        <div class="divider-list"><?php foreach ($orders as $o) { include APP_PATH . '/Views/user/_order_row.php'; } ?></div>
      <?php endif; ?>
    </div>
  </div>
  <div class="stack">
    <?php if ($expiring): ?>
      <div class="alert alert-warning"><?= icon('clock') ?><div><b><?= e(__('dashboard.expiring')) ?></b><?php foreach ($expiring as $s): ?><div class="small"><?= e(\App\Services\SubscriptionService::label($s)) ?> — <?= e(fmt_date($s['expires_at'], false)) ?></div><?php endforeach; ?><a href="<?= e(url('/services')) ?>" class="small"><?= e(__('services.renew')) ?> →</a></div></div>
    <?php endif; ?>
    <div class="card">
      <div class="card-head"><h3><?= icon('heart', 'ic-sm') ?> <?= e(__('nav.favorites')) ?></h3><a href="<?= e(url('/favorites')) ?>" class="small"><?= e(__('common.view_all')) ?></a></div>
      <?php if (!$favorites): ?><p class="text-muted small mb-0"><?= e(__('favorites.empty_text')) ?></p><?php endif; ?>
      <div class="divider-list"><?php foreach ($favorites as $s): ?>
        <a href="<?= e(url('/order', ['service' => $s['id']])) ?>" class="list-item" style="color:inherit"><span class="icon-box sm <?= e($s['platform']) ?>"><?= platform_icon($s['platform']) ?></span><div class="grow"><div class="title truncate"><?= e(tr($s['name'])) ?></div><div class="sub"><?= money($s['rate_per_1000']) ?> / 1000</div></div><?= icon('chevron-right', 'ic-sm') ?></a>
      <?php endforeach; ?></div>
    </div>
    <div class="card">
      <h3><?= e(__('dashboard.need_help')) ?></h3>
      <p class="text-muted small"><?= e(__('dashboard.need_help_text')) ?></p>
      <a href="<?= e(url('/tickets/new')) ?>" class="btn btn-outline btn-block"><?= icon('message') ?> <?= e(__('tickets.new')) ?></a>
    </div>
  </div>
</div>
