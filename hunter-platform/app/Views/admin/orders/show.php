<?php $pageTitle = __('orders.order') . ' #' . $o['id']; $refundable = round((float) $o['charge'] - (float) $o['refunded_amount'], 2); ?>
<div class="breadcrumb"><a href="<?= e(admin_url('/orders')) ?>"><?= e(__('admin.nav.orders')) ?></a> / #<?= (int) $o['id'] ?></div>
<div class="page-head"><div><h1><?= e(__('orders.order')) ?> #<?= (int) $o['id'] ?></h1><p><?= e(tr($o['service_name'])) ?></p></div><?= status_badge($o['status']) ?></div>
<?php if ($o['status'] === 'awaiting_provider'): ?><div class="alert alert-warning mb-2"><?= icon('alert') ?><div><?= e(__('admin.awaiting_provider_note')) ?><?php if ($o['error_message']): ?><div class="tiny mono mt-1"><?= e($o['error_message']) ?></div><?php endif; ?></div></div><?php endif; ?>
<?php if ($o['status'] === 'pending' && !$o['provider_id']): ?><div class="alert alert-info mb-2"><?= icon('info') ?><div><?= e(__('admin.manual_order_note')) ?></div></div><?php endif; ?>
<div class="layout-2">
  <div class="stack">
    <div class="card"><dl class="kv two">
      <div><dt><?= e(__('fields.user')) ?></dt><dd><a href="<?= e(admin_url('/users/' . $o['user_id'])) ?>"><?= e($o['email']) ?></a></dd></div>
      <div><dt><?= e(__('fields.link')) ?></dt><dd class="break"><a href="<?= e($o['link']) ?>" target="_blank" rel="noopener noreferrer nofollow"><?= e($o['link']) ?></a></dd></div>
      <div><dt><?= e(__('fields.quantity')) ?></dt><dd><?= number_format((int) $o['quantity']) ?></dd></div>
      <div><dt><?= e(__('orders.charge')) ?></dt><dd><?= money($o['charge']) ?></dd></div>
      <div><dt><?= e(__('order.discount')) ?></dt><dd><?= money($o['discount']) ?></dd></div>
      <div><dt><?= e(__('orders.refunded')) ?></dt><dd><?= money($o['refunded_amount']) ?></dd></div>
      <div><dt><?= e(__('fields.provider')) ?></dt><dd><?= e($o['provider_name'] ?: __('admin.manual')) ?> <?= $o['provider_service_id'] ? '(svc ' . e($o['provider_service_id']) . ')' : '' ?></dd></div>
      <div><dt><?= e(__('admin.provider_order')) ?></dt><dd class="mono"><?= e($o['provider_order_id'] ?: '—') ?></dd></div>
      <div><dt><?= e(__('orders.start_count')) ?></dt><dd><?= e($o['start_count'] ?? '—') ?></dd></div>
      <div><dt><?= e(__('orders.remains')) ?></dt><dd><?= e($o['remains'] ?? '—') ?></dd></div>
      <div><dt><?= e(__('fields.date')) ?></dt><dd><?= e(fmt_date($o['created_at'])) ?></dd></div>
      <div><dt><?= e(__('admin.last_checked')) ?></dt><dd><?= e(fmt_date($o['last_checked_at'])) ?></dd></div>
    </dl>
    <?php if ($o['provider_response']): ?><details class="mt-2"><summary class="small text-muted"><?= e(__('admin.provider_response')) ?></summary><pre class="mono tiny break" style="white-space:pre-wrap;background:var(--bg-2);padding:10px;border-radius:10px"><?= e($o['provider_response']) ?></pre></details><?php endif; ?>
    </div>
    <div class="card"><h3><?= e(__('admin.nav.logs')) ?></h3><div class="divider-list"><?php foreach ($logs as $l): ?><div class="list-item"><div class="grow"><div class="title small mono"><?= e($l['action']) ?></div><div class="sub break"><?= e($l['actor_type']) ?><?= $l['actor_id'] ? ' #' . (int) $l['actor_id'] : '' ?> · <?= e(fmt_date($l['created_at'])) ?> <?= e(mb_substr((string) $l['details'], 0, 200)) ?></div></div></div><?php endforeach; ?></div></div>
  </div>
  <div class="stack">
    <div class="card">
      <h3><?= e(__('admin.update_status')) ?></h3>
      <form method="post" action="<?= e(admin_url('/orders/' . $o['id'] . '/action')) ?>" data-confirm="<?= e(__('admin.status_confirm')) ?>">
        <?= csrf_field() ?><input type="hidden" name="act" value="status">
        <div class="field"><select class="input" name="status"><?php foreach (['pending', 'processing', 'in_progress', 'completed', 'partial', 'canceled'] as $s): ?><option value="<?= $s ?>" <?= $o['status'] === $s ? 'selected' : '' ?>><?= e(__('status.' . $s)) ?></option><?php endforeach; ?></select><span class="hint"><?= e(__('admin.cancel_refunds')) ?></span></div>
        <div class="form-grid"><div class="field"><label><?= e(__('orders.start_count')) ?></label><input class="input" type="number" name="start_count" value="<?= e($o['start_count']) ?>"></div><div class="field"><label><?= e(__('orders.remains')) ?></label><input class="input" type="number" name="remains" value="<?= e($o['remains']) ?>"></div></div>
        <div class="field"><label><?= e(__('admin.provider_order')) ?></label><input class="input" name="provider_order_id" value="<?= e($o['provider_order_id']) ?>"></div>
        <button class="btn btn-primary btn-block"><?= e(__('common.save')) ?></button>
      </form>
    </div>
    <?php if (in_array($o['status'], ['pending', 'awaiting_provider'], true) && $o['provider_id']): ?>
    <div class="card">
      <h3><?= e(__('admin.resend')) ?></h3>
      <form method="post" action="<?= e(admin_url('/orders/' . $o['id'] . '/action')) ?>" data-confirm="<?= e(__('admin.resend_confirm')) ?>">
        <?= csrf_field() ?><input type="hidden" name="act" value="resend">
        <?php if ($o['status'] === 'awaiting_provider'): ?><label class="check mb-2 small"><input type="checkbox" name="confirm_not_created" value="1" required> <?= e(__('admin.confirm_provider_check')) ?></label><?php endif; ?>
        <button class="btn btn-outline btn-block"><?= icon('send', 'ic-sm') ?> <?= e(__('admin.resend')) ?></button>
      </form>
    </div>
    <?php endif; ?>
    <?php if ($o['provider_order_id'] && in_array($o['status'], ['processing', 'in_progress'], true)): ?>
      <form method="post" action="<?= e(admin_url('/orders/' . $o['id'] . '/action')) ?>"><?= csrf_field() ?><input type="hidden" name="act" value="sync"><button class="btn btn-outline btn-block"><?= icon('refresh', 'ic-sm') ?> <?= e(__('admin.sync_status')) ?></button></form>
    <?php endif; ?>
    <?php if ($refundable > 0): ?>
    <div class="card">
      <h3><?= e(__('admin.refund')) ?></h3>
      <form method="post" action="<?= e(admin_url('/orders/' . $o['id'] . '/action')) ?>" data-confirm="<?= e(__('admin.refund_confirm')) ?>" data-danger="1">
        <?= csrf_field() ?><input type="hidden" name="act" value="refund">
        <div class="field"><label><?= e(__('fields.amount')) ?></label><input class="input" type="number" step="0.01" min="0.01" max="<?= e($refundable) ?>" name="amount" placeholder="<?= e(__('admin.full_refund')) ?>: <?= e($refundable) ?>"></div>
        <div class="field"><label><?= e(__('fields.reason')) ?></label><input class="input" name="reason" maxlength="200"></div>
        <button class="btn btn-danger btn-block"><?= icon('undo', 'ic-sm') ?> <?= e(__('admin.refund')) ?></button>
      </form>
    </div>
    <?php endif; ?>
  </div>
</div>
