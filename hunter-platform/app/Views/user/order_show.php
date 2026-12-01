<?php $pageTitle = __('orders.order') . ' #' . $o['id']; $refundable = (float) $o['charge'] - (float) $o['refunded_amount'] > 0 && !in_array($o['status'], ['refunded', 'failed', 'canceled'], true); ?>
<div class="breadcrumb"><a href="<?= e(url('/orders')) ?>"><?= e(__('nav.orders')) ?></a> / #<?= (int) $o['id'] ?></div>
<div class="page-head"><div><h1><?= e(__('orders.order')) ?> #<?= (int) $o['id'] ?></h1><p><?= e(fmt_date($o['created_at'])) ?></p></div><?= status_badge($o['status']) ?></div>
<div class="layout-2">
  <div class="stack">
    <div class="card">
      <div class="row mb-2"><span class="icon-box <?= e($o['platform']) ?>"><?= platform_icon($o['platform']) ?></span><div class="grow"><div class="bold"><?= e(tr($o['service_name'])) ?></div><div class="tiny text-muted"><?= e(__('orders.service_id')) ?>: #<?= (int) $o['service_id'] ?></div></div></div>
      <dl class="kv">
        <div><dt><?= e(__('fields.link')) ?></dt><dd class="break"><a href="<?= e($o['link']) ?>" target="_blank" rel="noopener noreferrer nofollow"><?= e($o['link']) ?></a></dd></div>
        <div><dt><?= e(__('fields.quantity')) ?></dt><dd><?= number_format((int) $o['quantity']) ?></dd></div>
        <div><dt><?= e(__('orders.start_count')) ?></dt><dd><?= $o['start_count'] !== null ? number_format((int) $o['start_count']) : '—' ?></dd></div>
        <div><dt><?= e(__('orders.remains')) ?></dt><dd><?= $o['remains'] !== null ? number_format((int) $o['remains']) : '—' ?></dd></div>
        <div><dt><?= e(__('order.discount')) ?></dt><dd><?= money($o['discount']) ?></dd></div>
        <div><dt><?= e(__('orders.charge')) ?></dt><dd><?= money($o['charge']) ?></dd></div>
        <?php if ((float) $o['refunded_amount'] > 0): ?><div><dt><?= e(__('orders.refunded')) ?></dt><dd class="text-success"><?= money($o['refunded_amount']) ?></dd></div><?php endif; ?>
      </dl>
    </div>
    <?php if (in_array($o['status'], ['pending', 'awaiting_provider'], true)): ?><div class="alert alert-info"><?= icon('info') ?><div><?= e(__('orders.pending_note')) ?></div></div><?php endif; ?>
    <?php if ($o['status'] === 'failed'): ?><div class="alert alert-danger"><?= icon('alert') ?><div><?= e(__('orders.failed_note')) ?></div></div><?php endif; ?>
    <?php if ($refunds): ?>
      <div class="card"><h3><?= e(__('refund.title')) ?></h3><div class="divider-list"><?php foreach ($refunds as $r): ?>
        <div class="list-item"><div class="grow"><div class="title small"><?= e($r['reason']) ?></div><div class="sub"><?= e(fmt_date($r['created_at'])) ?><?= $r['admin_note'] ? ' · ' . e($r['admin_note']) : '' ?></div></div><?= status_badge($r['status']) ?></div>
      <?php endforeach; ?></div></div>
    <?php endif; ?>
  </div>
  <div class="stack">
    <a href="<?= e(url('/order', ['service' => $o['service_id']])) ?>" class="btn btn-primary btn-block"><?= icon('refresh') ?> <?= e(__('orders.reorder')) ?></a>
    <a href="<?= e(url('/tickets/new', ['order' => $o['id']])) ?>" class="btn btn-outline btn-block"><?= icon('message') ?> <?= e(__('orders.support')) ?></a>
    <?php if ($refundable): ?>
      <div class="card">
        <h3><?= e(__('refund.request')) ?></h3>
        <form method="post" action="<?= e(url('/orders/' . $o['id'] . '/refund')) ?>" data-confirm="<?= e(__('refund.confirm')) ?>">
          <?= csrf_field() ?>
          <div class="field"><label for="reason"><?= e(__('fields.reason')) ?></label><textarea id="reason" class="input" name="reason" required minlength="5" maxlength="500"></textarea></div>
          <button class="btn btn-danger btn-block"><?= icon('undo') ?> <?= e(__('refund.submit')) ?></button>
        </form>
      </div>
    <?php endif; ?>
  </div>
</div>
