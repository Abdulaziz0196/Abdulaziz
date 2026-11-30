<?php $pageTitle = __('admin.nav.dashboard');
$fmtDelta = static fn (?float $d): string => $d === null ? '' : '<span class="' . ($d >= 0 ? 'delta-up' : 'delta-down') . '">' . ($d >= 0 ? '↑ +' : '↓ ') . e((string) $d) . '%</span>'; ?>
<div class="page-head"><div><h1><?= e(__('admin.nav.dashboard')) ?></h1><p><?= e(__('admin.welcome', ['name' => current_admin()['name']])) ?></p></div>
  <?php if (!setting('cron_last_run') || strtotime((string) setting('cron_last_run')) < time() - 3600): ?><span class="badge badge-warning"><?= e(__('admin.cron_not_running')) ?></span><?php endif; ?></div>
<?php if ($stats['pending_payments'] || $stats['orders_attention'] || $stats['hosting_pending'] || $stats['domains_pending'] || $stats['refunds_pending'] || $stats['tickets_open']): ?>
<div class="chips mb-2">
  <?php if ($stats['pending_payments']): ?><a class="chip" href="<?= e(admin_url('/payments', ['status' => 'processing'])) ?>"><?= icon('card', 'ic-sm') ?> <?= e(__('admin.attn_payments')) ?> <span class="nav-badge"><?= $stats['pending_payments'] ?></span></a><?php endif; ?>
  <?php if ($stats['orders_attention']): ?><a class="chip" href="<?= e(admin_url('/orders', ['status' => 'pending'])) ?>"><?= icon('list', 'ic-sm') ?> <?= e(__('admin.attn_orders')) ?> <span class="nav-badge"><?= $stats['orders_attention'] ?></span></a><?php endif; ?>
  <?php if ($stats['hosting_pending']): ?><a class="chip" href="<?= e(admin_url('/hosting-accounts', ['status' => 'pending'])) ?>"><?= icon('server', 'ic-sm') ?> <?= e(__('admin.attn_hosting')) ?> <span class="nav-badge"><?= $stats['hosting_pending'] ?></span></a><?php endif; ?>
  <?php if ($stats['domains_pending']): ?><a class="chip" href="<?= e(admin_url('/domains', ['status' => 'pending'])) ?>"><?= icon('globe', 'ic-sm') ?> <?= e(__('admin.attn_domains')) ?> <span class="nav-badge"><?= $stats['domains_pending'] ?></span></a><?php endif; ?>
  <?php if ($stats['refunds_pending']): ?><a class="chip" href="<?= e(admin_url('/refunds')) ?>"><?= icon('undo', 'ic-sm') ?> <?= e(__('admin.nav.refunds')) ?> <span class="nav-badge"><?= $stats['refunds_pending'] ?></span></a><?php endif; ?>
  <?php if ($stats['tickets_open']): ?><a class="chip" href="<?= e(admin_url('/tickets')) ?>"><?= icon('message', 'ic-sm') ?> <?= e(__('admin.nav.tickets')) ?> <span class="nav-badge"><?= $stats['tickets_open'] ?></span></a><?php endif; ?>
</div>
<?php endif; ?>
<div class="grid-4 mb-2">
  <div class="card balance-card stat"><span class="label"><?= icon('trending', 'ic-sm') ?> <?= e(__('admin.revenue')) ?></span><span class="value"><?= money($stats['revenue']) ?></span><span class="tiny" style="opacity:.85"><?= e(__('admin.this_month')) ?>: <?= money($stats['revenue_month']) ?> <?= $fmtDelta($stats['delta_revenue']) ?></span></div>
  <div class="card stat"><span class="label"><?= icon('users', 'ic-sm') ?> <?= e(__('admin.total_users')) ?></span><span class="value"><?= number_format($stats['users']) ?></span><span class="row" style="gap:8px"><?= $fmtDelta($stats['delta_users']) ?><span class="tiny text-muted">+<?= $stats['users_today'] ?> <?= e(__('admin.today')) ?></span></span></div>
  <div class="card stat"><span class="label"><?= icon('list', 'ic-sm') ?> <?= e(__('admin.total_orders')) ?></span><span class="value"><?= number_format($stats['orders']) ?></span><span class="row" style="gap:8px"><?= $fmtDelta($stats['delta_orders']) ?><span class="tiny text-muted">+<?= $stats['orders_today'] ?> <?= e(__('admin.today')) ?></span></span></div>
  <div class="card stat"><span class="label"><?= icon('wallet', 'ic-sm') ?> <?= e(__('admin.total_balance')) ?></span><span class="value" style="font-size:1.2rem"><?= money($stats['balance']) ?></span><span class="tiny text-muted"><?= e(__('admin.user_liability')) ?></span></div>
  <div class="card stat"><span class="label"><?= icon('card', 'ic-sm') ?> <?= e(__('admin.pending_payments')) ?></span><span class="value"><?= $stats['pending_payments'] ?></span></div>
  <div class="card stat"><span class="label"><?= icon('server', 'ic-sm') ?> <?= e(__('admin.active_hosting')) ?></span><span class="value"><?= $stats['hosting_active'] ?></span><span class="tiny text-muted"><?= $stats['hosting_pending'] ?> <?= e(__('status.pending')) ?></span></div>
  <div class="card stat"><span class="label"><?= icon('globe', 'ic-sm') ?> <?= e(__('admin.nav.domains')) ?></span><span class="value"><?= $stats['domains'] ?></span></div>
  <div class="card stat"><span class="label"><?= icon('zap', 'ic-sm') ?> <?= e(__('admin.smm_sales')) ?></span><span class="value" style="font-size:1.2rem"><?= money($stats['smm_spent']) ?></span></div>
</div>
<div class="card mb-2">
  <div class="card-head"><h3><?= e(__('admin.orders_chart')) ?></h3><div class="range-tabs"><?php foreach ([7, 30, 90] as $r): ?><a class="<?= $range === $r ? 'active' : '' ?>" href="<?= e(admin_url('/', ['range' => $r])) ?>"><?= $r ?> <?= e(__('admin.days')) ?></a><?php endforeach; ?></div></div>
  <div class="tiny text-muted mb-1"><span style="color:#c084fc">━</span> <?= e(__('admin.nav.orders')) ?> · <span style="color:#7c3aed">▮</span> <?= e(__('admin.revenue')) ?></div>
  <div data-chart="<?= e(json_encode($chart)) ?>"><div class="skeleton" style="height:220px"></div></div>
</div>
<div class="layout-2">
  <div class="card card-pad-0">
    <div class="card-head" style="padding:18px 18px 0"><h3><?= e(__('admin.recent_orders')) ?></h3><a class="small" href="<?= e(admin_url('/orders')) ?>"><?= e(__('common.view_all')) ?></a></div>
    <div class="table-wrap"><table class="table table-cards">
      <thead><tr><th>#</th><th><?= e(__('fields.service')) ?></th><th><?= e(__('fields.user')) ?></th><th><?= e(__('orders.charge')) ?></th><th><?= e(__('fields.status')) ?></th></tr></thead>
      <tbody><?php foreach ($recent as $o): ?><tr>
        <td data-label="#"><a href="<?= e(admin_url('/orders/' . $o['id'])) ?>">#<?= (int) $o['id'] ?></a></td>
        <td class="td-main" data-label=""><a style="color:inherit" href="<?= e(admin_url('/orders/' . $o['id'])) ?>"><?= e(tr($o['service_name'])) ?></a></td>
        <td data-label="<?= e(__('fields.user')) ?>" class="truncate" style="max-width:180px"><?= e($o['email']) ?></td>
        <td data-label="<?= e(__('orders.charge')) ?>" class="nowrap"><?= money($o['charge']) ?></td>
        <td data-label="<?= e(__('fields.status')) ?>"><?= status_badge($o['status']) ?></td>
      </tr><?php endforeach; ?></tbody>
    </table></div>
    <?php if (!$recent): ?><p class="text-muted small" style="padding:0 18px 18px"><?= e(__('orders.empty')) ?></p><?php endif; ?>
  </div>
  <div class="card">
    <div class="card-head"><h3><?= e(__('admin.recent_payments')) ?></h3><a class="small" href="<?= e(admin_url('/payments')) ?>"><?= e(__('common.view_all')) ?></a></div>
    <div class="divider-list"><?php foreach ($payments as $p): ?>
      <a class="list-item" style="color:inherit" href="<?= e(admin_url('/payments/' . $p['id'])) ?>"><span class="icon-box sm"><?= icon('card') ?></span><div class="grow"><div class="title small"><?= money($p['amount']) ?> · <?= e(strtoupper($p['gateway'])) ?></div><div class="sub truncate"><?= e($p['email']) ?></div></div><?= status_badge($p['status']) ?></a>
    <?php endforeach; ?></div>
    <?php if (!$payments): ?><p class="text-muted small mb-0"><?= e(__('wallet.no_payments')) ?></p><?php endif; ?>
  </div>
</div>
