<?php $pageTitle = __('nav.kabinet'); $vip = (float) $u['discount_percent'] > 0 || $stats['spent'] >= 1000000; ?>
<div class="layout-2">
  <div class="stack">
    <div class="card card-glow reveal">
      <div class="profile-card">
        <div class="avatar-ring"><span><?= e(mb_strtoupper(mb_substr($u['name'], 0, 1))) ?></span></div>
        <div style="min-width:0">
          <h1 class="truncate" style="font-size:1.35rem;margin:0 0 4px"><?= e($u['name']) ?></h1>
          <span class="badge-premium"><?= icon($vip ? 'star' : 'user', 'ic-sm') ?> <?= e($vip ? 'Premium' : __('dashboard.member')) ?></span>
          <div class="tiny text-muted mt-1">ID: #<?= (int) $u['id'] ?></div>
        </div>
      </div>
      <div class="balance-row">
        <div><div class="small text-muted"><?= e(__('wallet.balance')) ?></div><div class="amount"><?= money($u['balance']) ?></div></div>
        <a href="<?= e(url('/wallet')) ?>" class="btn btn-primary"><?= e(__('wallet.top_up')) ?> <?= icon('plus', 'ic-sm') ?></a>
      </div>
    </div>

    <div class="menu-tiles reveal reveal-2">
      <a class="menu-tile" href="<?= e(url('/orders')) ?>"><?= icon('cart') ?><div><b><?= e(__('dashboard.my_orders')) ?></b><small><?= number_format($stats['orders']) ?> <?= e(__('dashboard.pcs')) ?></small></div></a>
      <a class="menu-tile" href="<?= e(url('/favorites')) ?>"><?= icon('heart') ?><div><b><?= e(__('nav.favorites')) ?></b><small><?= (int) $stats['favorites'] ?> <?= e(__('dashboard.pcs')) ?></small></div></a>
      <a class="menu-tile" href="<?= e(url('/transactions')) ?>"><?= icon('gift') ?><div><b><?= e(__('dashboard.receipts')) ?></b><small><?= (int) $stats['receipts'] ?> <?= e(__('dashboard.pcs')) ?></small></div></a>
      <a class="menu-tile" href="<?= e(url('/profile')) ?>"><?= icon('sliders') ?><div><b><?= e(__('dashboard.settings')) ?></b></div></a>
      <a class="menu-tile" href="<?= e(url('/services')) ?>"><?= icon('server') ?><div><b><?= e(__('nav.my_services')) ?></b><small><?= (int) $stats['services'] ?> <?= e(__('dashboard.pcs')) ?></small></div></a>
      <a class="menu-tile" href="<?= e(url('/tickets')) ?>"><?= icon('message') ?><div><b><?= e(__('dashboard.appeal')) ?></b><small><?= (int) $stats['tickets'] ?> <?= e(__('dashboard.open')) ?></small></div></a>
    </div>

    <a class="promo reveal reveal-3" href="<?= e(url('/order')) ?>"><?php include APP_PATH . '/Views/partials/gift.php'; ?><div><b><?= e(tr(setting('promo_loyal')) ?: __('dashboard.loyal_bonus')) ?></b><span class="tiny" style="opacity:.8"><?= e(__('nav.new_order')) ?> →</span></div></a>

    <div class="card">
      <div class="card-head"><h3><?= e(__('dashboard.recent_orders')) ?></h3><a href="<?= e(url('/orders')) ?>" class="small"><?= e(__('common.view_all')) ?> →</a></div>
      <?php if (!$orders): ?>
        <?php $icon = 'cart'; $title = __('orders.empty'); $text = __('orders.empty_text'); $action = '<a class="btn btn-primary" href="' . e(url('/order')) . '">' . icon('plus') . ' ' . e(__('nav.new_order')) . '</a>'; include APP_PATH . '/Views/partials/empty.php'; unset($action); ?>
      <?php else: ?>
        <div class="divider-list"><?php foreach ($orders as $o): ?>
          <a href="<?= e(url('/orders/' . $o['id'])) ?>" class="list-item" style="color:inherit">
            <span class="icon-box <?= e($o['platform']) ?>"><?= platform_icon($o['platform']) ?></span>
            <div class="grow"><div class="title truncate"><?= e(tr($o['service_name'])) ?></div>
              <div class="sub row" style="gap:8px;flex-wrap:wrap"><span><?= number_format((int) $o['quantity']) ?></span><?= $o['status'] === 'completed' ? '<span class="done">' . icon('check') . e(__('status.completed')) . '</span>' : status_badge($o['status']) ?></div></div>
            <div class="bold nowrap"><?= money($o['charge']) ?></div>
          </a>
        <?php endforeach; ?></div>
      <?php endif; ?>
    </div>
  </div>
  <div class="stack">
    <div class="quick-actions">
      <a href="<?= e(url('/order')) ?>"><span class="icon-box sm solid"><?= icon('plus') ?></span><?= e(__('nav.new_order')) ?></a>
      <a href="<?= e(url('/hosting')) ?>"><span class="icon-box sm"><?= icon('server') ?></span><?= e(__('nav.hosting_short')) ?></a>
      <a href="<?= e(url('/domains')) ?>"><span class="icon-box sm"><?= icon('globe') ?></span><?= e(__('nav.domains')) ?></a>
      <a href="<?= e(url('/wallet')) ?>"><span class="icon-box sm"><?= icon('wallet') ?></span><?= e(__('nav.wallet')) ?></a>
    </div>
    <?php if ($expiring): ?>
      <div class="alert alert-warning"><?= icon('clock') ?><div><b><?= e(__('dashboard.expiring')) ?></b><?php foreach ($expiring as $s): ?><div class="small"><?= e(\App\Services\SubscriptionService::label($s)) ?> — <?= e(fmt_date($s['expires_at'], false)) ?></div><?php endforeach; ?><a href="<?= e(url('/services')) ?>" class="small"><?= e(__('services.renew')) ?> →</a></div></div>
    <?php endif; ?>
    <div class="grid-2">
      <div class="card stat"><span class="label"><?= icon('trending', 'ic-sm') ?> <?= e(__('dashboard.spent')) ?></span><span class="value" style="font-size:1.1rem"><?= money($stats['spent']) ?></span></div>
      <div class="card stat"><span class="label"><?= icon('activity', 'ic-sm') ?> <?= e(__('dashboard.active')) ?></span><span class="value"><?= (int) $stats['active_orders'] ?></span></div>
    </div>
    <?php if ($favorites): ?>
    <div class="card">
      <div class="card-head"><h3><?= icon('heart', 'ic-sm') ?> <?= e(__('nav.favorites')) ?></h3></div>
      <div class="divider-list"><?php foreach ($favorites as $s): ?>
        <a href="<?= e(url('/order', ['service' => $s['id']])) ?>" class="list-item" style="color:inherit"><span class="icon-box sm <?= e($s['platform']) ?>"><?= platform_icon($s['platform']) ?></span><div class="grow"><div class="title truncate"><?= e(tr($s['name'])) ?></div><div class="sub"><?= money($s['rate_per_1000']) ?> / 1000</div></div><?= icon('chevron-right', 'ic-sm') ?></a>
      <?php endforeach; ?></div>
    </div>
    <?php endif; ?>
  </div>
</div>
