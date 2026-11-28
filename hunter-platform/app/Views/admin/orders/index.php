<?php $pageTitle = __('admin.nav.orders'); $st = \App\Core\Request::str('status'); ?>
<div class="page-head"><div><h1><?= e(__('admin.nav.orders')) ?></h1><p><?= (int) $p['total'] ?> <?= e(__('admin.records')) ?></p></div>
  <form method="post" action="<?= e(admin_url('/orders/sync')) ?>"><?= csrf_field() ?><button class="btn btn-outline btn-sm"><?= icon('refresh', 'ic-sm') ?> <?= e(__('admin.sync_statuses')) ?></button></form></div>
<form method="get" class="toolbar"><input type="hidden" name="status" value="<?= e($st) ?>"><div class="input-group grow"><?= icon('search') ?><input class="input" type="search" name="q" value="<?= e(\App\Core\Request::str('q')) ?>" placeholder="<?= e(__('admin.search_orders')) ?>"></div><button class="btn btn-outline"><?= e(__('common.search')) ?></button></form>
<div class="chips mb-2"><a class="chip <?= $st === '' ? 'active' : '' ?>" href="<?= e(admin_url('/orders')) ?>"><?= e(__('common.all')) ?></a>
  <?php foreach (\App\Controllers\Admin\OrdersController::STATUSES as $s): ?><a class="chip <?= $st === $s ? 'active' : '' ?>" href="<?= e(admin_url('/orders', ['status' => $s])) ?>"><?= e(__('status.' . $s)) ?> <span class="count"><?= (int) ($counts[$s] ?? 0) ?></span></a><?php endforeach; ?></div>
<div class="card card-pad-0">
  <?php if (!$p['items']): ?><?php $icon = 'list'; $title = __('orders.empty'); $text = ''; include APP_PATH . '/Views/partials/empty.php'; ?><?php else: ?>
  <div class="table-wrap"><table class="table table-cards">
    <thead><tr><th>#</th><th><?= e(__('fields.service')) ?></th><th><?= e(__('fields.user')) ?></th><th><?= e(__('fields.quantity')) ?></th><th><?= e(__('orders.charge')) ?></th><th><?= e(__('fields.provider')) ?></th><th><?= e(__('fields.status')) ?></th><th><?= e(__('fields.date')) ?></th></tr></thead>
    <tbody><?php foreach ($p['items'] as $o): ?><tr>
      <td data-label="#"><a href="<?= e(admin_url('/orders/' . $o['id'])) ?>">#<?= (int) $o['id'] ?></a></td>
      <td class="td-main" data-label=""><a style="color:inherit" href="<?= e(admin_url('/orders/' . $o['id'])) ?>"><?= e(tr($o['service_name'])) ?></a><div class="tiny text-muted truncate" style="max-width:260px"><?= e($o['link']) ?></div></td>
      <td data-label="<?= e(__('fields.user')) ?>" class="truncate" style="max-width:180px"><?= e($o['email']) ?></td>
      <td data-label="<?= e(__('fields.quantity')) ?>"><?= number_format((int) $o['quantity']) ?></td>
      <td data-label="<?= e(__('orders.charge')) ?>" class="nowrap"><?= money($o['charge']) ?></td>
      <td data-label="<?= e(__('fields.provider')) ?>"><?= $o['provider_name'] ? e($o['provider_name']) . ($o['provider_order_id'] ? ' <span class="tiny text-muted">#' . e($o['provider_order_id']) . '</span>' : '') : '<span class="badge badge-warning badge-plain">' . e(__('admin.manual')) . '</span>' ?></td>
      <td data-label="<?= e(__('fields.status')) ?>"><?= status_badge($o['status']) ?></td>
      <td data-label="<?= e(__('fields.date')) ?>" class="nowrap"><?= e(fmt_date($o['created_at'])) ?></td>
    </tr><?php endforeach; ?></tbody>
  </table></div><?php endif; ?>
</div>
<?= pagination($p) ?>
