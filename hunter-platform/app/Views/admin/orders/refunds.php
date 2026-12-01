<?php $pageTitle = __('admin.nav.refunds'); ?>
<div class="page-head"><div><h1><?= e(__('admin.nav.refunds')) ?></h1></div></div>
<div class="tabs mb-2" style="max-width:420px"><?php foreach (['pending', 'approved', 'rejected'] as $s): ?><a class="<?= $status === $s ? 'active' : '' ?>" href="<?= e(admin_url('/refunds', ['status' => $s])) ?>"><?= e(__('status.' . $s)) ?></a><?php endforeach; ?></div>
<?php if (!$p['items']): ?><div class="card"><?php $icon = 'undo'; $title = __('admin.no_records'); $text = ''; include APP_PATH . '/Views/partials/empty.php'; ?></div><?php endif; ?>
<div class="stack"><?php foreach ($p['items'] as $r): $max = round((float) $r['charge'] - (float) $r['refunded_amount'], 2); ?>
  <div class="card">
    <div class="row-between wrap"><div><b><a href="<?= e(admin_url('/orders/' . $r['order_id'])) ?>"><?= e(__('orders.order')) ?> #<?= (int) $r['order_id'] ?></a></b> · <span class="text-muted small"><?= e($r['email']) ?></span></div><?= status_badge($r['status']) ?></div>
    <p class="mt-1 mb-1 break"><?= e($r['reason']) ?></p>
    <div class="tiny text-muted"><?= e(fmt_date($r['created_at'])) ?> · <?= e(__('orders.charge')) ?>: <?= money($r['charge']) ?> · <?= e(__('orders.refunded')) ?>: <?= money($r['refunded_amount']) ?> · <?= status_badge($r['order_status']) ?></div>
    <?php if ($r['status'] === 'pending'): ?>
    <form method="post" action="<?= e(admin_url('/refunds/' . $r['id'])) ?>" class="mt-2">
      <?= csrf_field() ?>
      <div class="form-grid"><div class="field"><label><?= e(__('fields.amount')) ?></label><input class="input" type="number" step="0.01" min="0.01" max="<?= e($max) ?>" name="amount" placeholder="<?= e(__('admin.full_refund')) ?>: <?= e($max) ?>"></div><div class="field"><label><?= e(__('fields.note')) ?></label><input class="input" name="note" maxlength="500"></div></div>
      <div class="row"><button class="btn btn-success btn-sm" name="decision" value="approve"><?= icon('check', 'ic-sm') ?> <?= e(__('admin.approve')) ?></button><button class="btn btn-danger btn-sm" name="decision" value="reject"><?= icon('x', 'ic-sm') ?> <?= e(__('admin.reject')) ?></button></div>
    </form>
    <?php elseif ($r['admin_note']): ?><div class="small mt-1"><?= e($r['admin_note']) ?></div><?php endif; ?>
  </div>
<?php endforeach; ?></div>
<?= pagination($p) ?>
