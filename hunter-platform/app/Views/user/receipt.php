<?php $pageTitle = __('wallet.receipt_view'); $uuid = $payment['uuid'] ?? $tx['uuid']; ?>
<div class="receipt">
  <div style="display:flex;justify-content:space-between;align-items:center;gap:12px">
    <div style="font-weight:800;font-size:1.4rem;color:#6d28d9"><?= e(site_name()) ?></div>
    <div style="text-align:right;font-size:.8rem;color:#6b7280"><?= e(__('receipt.title')) ?><br><span class="mono"><?= e(substr($uuid, 0, 8)) ?></span></div>
  </div>
  <hr style="border-color:#e5e7eb">
  <dl class="kv">
    <div><dt class="k"><?= e(__('receipt.customer')) ?></dt><dd class="v"><?= e($user['name']) ?><br><span style="font-weight:400;font-size:.85rem"><?= e($user['email']) ?></span></dd></div>
    <?php if ($payment): ?>
      <div><dt class="k"><?= e(__('wallet.method')) ?></dt><dd class="v"><?= e(strtoupper($payment['gateway'])) ?></dd></div>
      <div><dt class="k"><?= e(__('fields.status')) ?></dt><dd class="v"><?= e(__('status.' . $payment['status'])) ?></dd></div>
      <div><dt class="k"><?= e(__('fields.date')) ?></dt><dd class="v"><?= e(fmt_date($payment['paid_at'] ?: $payment['created_at'])) ?></dd></div>
      <div><dt class="k"><?= e(__('wallet.payment_id')) ?></dt><dd class="v mono" style="font-size:.75rem"><?= e($payment['uuid']) ?></dd></div>
      <?php if ($payment['gateway_transaction_id']): ?><div><dt class="k"><?= e(__('receipt.gateway_tx')) ?></dt><dd class="v mono" style="font-size:.75rem"><?= e($payment['gateway_transaction_id']) ?></dd></div><?php endif; ?>
      <div><dt class="k"><?= e(__('fields.amount')) ?></dt><dd class="v" style="font-size:1.3rem"><?= money($payment['amount']) ?></dd></div>
    <?php else: ?>
      <div><dt class="k"><?= e(__('fields.type')) ?></dt><dd class="v"><?= e(__('tx.' . $tx['type'])) ?></dd></div>
      <div><dt class="k"><?= e(__('fields.description')) ?></dt><dd class="v"><?= e($tx['description']) ?></dd></div>
      <div><dt class="k"><?= e(__('fields.date')) ?></dt><dd class="v"><?= e(fmt_date($tx['created_at'])) ?></dd></div>
      <div><dt class="k"><?= e(__('receipt.tx_id')) ?></dt><dd class="v mono" style="font-size:.75rem"><?= e($tx['uuid']) ?></dd></div>
      <div><dt class="k"><?= e(__('fields.amount')) ?></dt><dd class="v" style="font-size:1.3rem"><?= money($tx['amount']) ?></dd></div>
      <div><dt class="k"><?= e(__('receipt.balance_after')) ?></dt><dd class="v"><?= money($tx['balance_after']) ?></dd></div>
    <?php endif; ?>
  </dl>
  <hr style="border-color:#e5e7eb">
  <p style="font-size:.78rem;color:#6b7280;margin:0"><?= e(__('receipt.footer', ['site' => site_name()])) ?> · <?= e(setting('support_email')) ?></p>
  <div class="no-print" style="margin-top:18px;display:flex;gap:8px"><button class="btn btn-primary" onclick="window.print()"><?= icon('download', 'ic-sm') ?> <?= e(__('receipt.print')) ?></button><a class="btn btn-outline" style="color:#6d28d9" href="<?= e(url('/transactions')) ?>"><?= e(__('common.back')) ?></a></div>
</div>
