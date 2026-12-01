<?php $pageTitle = __('wallet.payment') . ' #' . $p['id']; $manual = in_array($p['gateway'], ['uzcard', 'usdt'], true); $open = in_array($p['status'], ['pending', 'processing'], true); ?>
<div class="breadcrumb"><a href="<?= e(admin_url('/payments')) ?>"><?= e(__('admin.nav.payments')) ?></a> / #<?= (int) $p['id'] ?></div>
<div class="page-head"><div><h1><?= money($p['amount']) ?></h1><p><?= e(strtoupper($p['gateway'])) ?> · <a href="<?= e(admin_url('/users/' . $p['user_id'])) ?>"><?= e($p['email']) ?></a></p></div><?= status_badge($p['status']) ?></div>
<div class="layout-2">
  <div class="stack">
    <div class="card"><dl class="kv two">
      <div><dt>UUID</dt><dd class="mono tiny break"><?= e($p['uuid']) ?></dd></div>
      <div><dt><?= e(__('receipt.gateway_tx')) ?></dt><dd class="mono tiny break"><?= e($p['gateway_transaction_id'] ?: '—') ?></dd></div>
      <div><dt><?= e(__('fields.date')) ?></dt><dd><?= e(fmt_date($p['created_at'])) ?></dd></div>
      <div><dt><?= e(__('wallet.paid_at')) ?></dt><dd><?= e(fmt_date($p['paid_at'])) ?></dd></div>
      <?php if ($p['gateway_state'] !== null): ?><div><dt>Gateway state</dt><dd><?= (int) $p['gateway_state'] ?></dd></div><?php endif; ?>
      <?php if ($p['verified_by']): ?><div><dt><?= e(__('admin.verified_by')) ?></dt><dd>Admin #<?= (int) $p['verified_by'] ?></dd></div><?php endif; ?>
      <?php if ($p['admin_note']): ?><div><dt><?= e(__('fields.note')) ?></dt><dd><?= e($p['admin_note']) ?></dd></div><?php endif; ?>
      <?php foreach ($data as $k => $v): if (is_array($v)) continue; ?><div><dt class="mono tiny"><?= e($k) ?></dt><dd class="break small"><?= e($v) ?></dd></div><?php endforeach; ?>
    </dl></div>
    <?php if ($p['receipt_file']): ?>
      <div class="card"><h3><?= e(__('wallet.receipt')) ?></h3>
        <?php if (!str_ends_with($p['receipt_file'], '.pdf')): ?><img src="<?= e(url('/files', ['f' => $p['receipt_file']])) ?>" alt="receipt" style="max-height:520px;border-radius:12px;border:1px solid var(--border)"><?php endif; ?>
        <a class="btn btn-outline btn-sm mt-1" target="_blank" href="<?= e(url('/files', ['f' => $p['receipt_file']])) ?>"><?= icon('download', 'ic-sm') ?> <?= e(__('admin.open_file')) ?></a></div>
    <?php endif; ?>
    <?php if ($callbacks): ?><div class="card"><h3><?= e(__('admin.callbacks')) ?></h3><?php foreach ($callbacks as $c): ?><details class="mb-1"><summary class="small"><?= e(fmt_date($c['created_at'])) ?> · <?= e($c['ip']) ?></summary><pre class="mono tiny break" style="white-space:pre-wrap;background:var(--bg-2);padding:10px;border-radius:10px"><?= e($c['payload']) ?>

→ <?= e($c['response']) ?></pre></details><?php endforeach; ?></div><?php endif; ?>
  </div>
  <div class="stack">
    <?php if ($open && $manual): ?>
      <div class="card card-glow">
        <h3><?= e(__('admin.verify_payment')) ?></h3>
        <p class="small text-muted"><?= e(__('admin.verify_note')) ?></p>
        <?php if ($p['gateway'] === 'usdt' && $p['gateway_transaction_id']): ?>
          <form method="post" action="<?= e(admin_url('/payments/' . $p['id'] . '/action')) ?>" class="mb-2"><?= csrf_field() ?><input type="hidden" name="act" value="verify_usdt"><button class="btn btn-outline btn-block"><?= icon('refresh', 'ic-sm') ?> <?= e(__('admin.verify_onchain')) ?></button></form>
          <a class="small" target="_blank" rel="noopener" href="https://tronscan.org/#/transaction/<?= e($p['gateway_transaction_id']) ?>">Tronscan →</a>
        <?php endif; ?>
        <form method="post" action="<?= e(admin_url('/payments/' . $p['id'] . '/action')) ?>" data-confirm="<?= e(__('admin.approve_confirm', ['amount' => strip_tags(money($p['amount']))])) ?>" class="mt-2">
          <?= csrf_field() ?><input type="hidden" name="act" value="approve">
          <div class="field"><label><?= e(__('fields.note')) ?></label><input class="input" name="note" maxlength="200"></div>
          <label class="check mb-2 small"><input type="checkbox" name="confirm" value="1" required> <?= e(__('admin.confirm_received')) ?></label>
          <button class="btn btn-success btn-block"><?= icon('check', 'ic-sm') ?> <?= e(__('admin.approve_credit')) ?></button>
        </form>
      </div>
    <?php endif; ?>
    <?php if ($open): ?>
      <form method="post" action="<?= e(admin_url('/payments/' . $p['id'] . '/action')) ?>" class="card" data-confirm="<?= e(__('admin.reject_confirm')) ?>" data-danger="1">
        <?= csrf_field() ?><input type="hidden" name="act" value="reject">
        <div class="field"><label><?= e(__('fields.reason')) ?></label><input class="input" name="note" maxlength="200" required></div>
        <button class="btn btn-danger btn-block"><?= icon('x', 'ic-sm') ?> <?= e(__('admin.reject')) ?></button>
      </form>
    <?php endif; ?>
    <?php if (!$manual && $open): ?><div class="alert alert-info"><?= icon('info') ?><div class="small"><?= e(__('admin.auto_gateway_note')) ?></div></div><?php endif; ?>
  </div>
</div>
