<?php $pageTitle = __('wallet.payment') . ' #' . $p['id']; $pending = in_array($p['status'], ['pending', 'processing'], true); ?>
<div class="breadcrumb"><a href="<?= e(url('/wallet')) ?>"><?= e(__('nav.wallet')) ?></a> / #<?= (int) $p['id'] ?></div>
<div class="page-head"><div><h1><?= e(__('wallet.payment')) ?> #<?= (int) $p['id'] ?></h1><p><?= e($gw ? $gw->name() : $p['gateway']) ?> · <?= e(fmt_date($p['created_at'])) ?></p></div><?= status_badge($p['status']) ?></div>
<div class="layout-2">
  <div class="stack">
    <div class="card card-glow text-center" style="padding:26px">
      <div class="text-muted small"><?= e(__('fields.amount')) ?></div>
      <div style="font-size:2.2rem;font-weight:800;letter-spacing:-.03em"><?= money($p['amount']) ?></div>
      <?php if ($p['gateway'] === 'usdt' && isset($data['usdt_amount'])): ?><div class="badge badge-primary badge-plain mt-1">≈ <?= e(number_format((float) $data['usdt_amount'], 2)) ?> USDT (TRC20)</div><?php endif; ?>
      <?php if ($p['status'] === 'paid'): ?><div class="alert alert-success mt-2" style="text-align:left"><?= icon('check') ?><div><?= e(__('wallet.paid_note')) ?></div></div><?php endif; ?>
    </div>

    <?php if ($p['status'] === 'pending' && $redirect): ?>
      <div class="card"><p class="text-muted"><?= e(__('wallet.redirect_note')) ?></p><a href="<?= e($redirect) ?>" class="btn btn-primary btn-block btn-lg"><?= icon('arrow-right') ?> <?= e(__('wallet.pay_now')) ?></a></div>
    <?php endif; ?>

    <?php if ($p['gateway'] === 'uzcard' && $p['status'] === 'pending'): ?>
      <div class="card">
        <h3><?= e(__('wallet.card_title')) ?></h3>
        <ol class="small text-muted" style="padding-left:18px"><li><?= e(__('wallet.card_step1')) ?></li><li><?= e(__('wallet.card_step2')) ?></li><li><?= e(__('wallet.card_step3')) ?></li></ol>
        <dl class="kv">
          <div><dt><?= e(__('wallet.card_number')) ?></dt><dd><span class="mono"><?= e(setting('uzcard_card_number')) ?></span> <button class="btn btn-ghost btn-xs" data-copy="<?= e(preg_replace('/\s+/', '', (string) setting('uzcard_card_number'))) ?>"><?= icon('copy', 'ic-sm') ?></button></dd></div>
          <div><dt><?= e(__('wallet.card_holder')) ?></dt><dd><?= e(setting('uzcard_card_holder')) ?></dd></div>
          <div><dt><?= e(__('fields.amount')) ?></dt><dd><?= money($p['amount']) ?></dd></div>
          <div><dt><?= e(__('wallet.reference')) ?></dt><dd class="mono">HNT-<?= (int) $p['id'] ?></dd></div>
        </dl>
        <form method="post" enctype="multipart/form-data" action="<?= e(url('/wallet/payment/' . $p['id'] . '/proof')) ?>" class="mt-2">
          <?= csrf_field() ?>
          <div class="form-grid">
            <div class="field"><label for="sender_card"><?= e(__('wallet.sender_card')) ?></label><input id="sender_card" class="input" name="sender_card" placeholder="8600 **** **** 1234" required maxlength="30"></div>
            <div class="field"><label for="paid_at"><?= e(__('wallet.paid_time')) ?></label><input id="paid_at" class="input" type="datetime-local" name="paid_at"></div>
          </div>
          <div class="field"><label for="receipt"><?= e(__('wallet.receipt')) ?></label><input id="receipt" class="input" type="file" name="receipt" accept="image/jpeg,image/png,image/webp,application/pdf" required><span class="hint"><?= e(__('wallet.receipt_hint')) ?></span></div>
          <button class="btn btn-primary btn-block"><?= icon('upload') ?> <?= e(__('wallet.submit_proof')) ?></button>
        </form>
      </div>
    <?php endif; ?>

    <?php if ($p['gateway'] === 'usdt' && $p['status'] === 'pending'): ?>
      <div class="card">
        <h3><?= e(__('wallet.usdt_title')) ?></h3>
        <div class="alert alert-warning mb-2"><?= icon('alert') ?><div><?= e(__('wallet.usdt_warning')) ?></div></div>
        <dl class="kv">
          <div><dt><?= e(__('wallet.network')) ?></dt><dd>TRON (TRC20)</dd></div>
          <div><dt><?= e(__('wallet.address')) ?></dt><dd><span class="mono break"><?= e(setting('usdt_trc20_address')) ?></span> <button class="btn btn-ghost btn-xs" data-copy="<?= e(setting('usdt_trc20_address')) ?>"><?= icon('copy', 'ic-sm') ?></button></dd></div>
          <div><dt><?= e(__('fields.amount')) ?></dt><dd><?= e(number_format((float) ($data['usdt_amount'] ?? 0), 2)) ?> USDT <button class="btn btn-ghost btn-xs" data-copy="<?= e(number_format((float) ($data['usdt_amount'] ?? 0), 2, '.', '')) ?>"><?= icon('copy', 'ic-sm') ?></button></dd></div>
        </dl>
        <form method="post" action="<?= e(url('/wallet/payment/' . $p['id'] . '/proof')) ?>" class="mt-2">
          <?= csrf_field() ?>
          <div class="field"><label for="tx_hash"><?= e(__('wallet.tx_hash')) ?></label><input id="tx_hash" class="input mono" name="tx_hash" required minlength="64" maxlength="64" pattern="[A-Fa-f0-9]{64}" autocomplete="off"></div>
          <button class="btn btn-primary btn-block"><?= icon('check') ?> <?= e(__('wallet.verify')) ?></button>
        </form>
      </div>
    <?php endif; ?>

    <?php if ($p['status'] === 'processing'): ?>
      <div class="alert alert-info" data-poll="20000"><span class="spinner"></span><div><?= e(__('wallet.processing_note')) ?><?php if (!empty($data['verification'])): ?><div class="tiny mt-1"><?= e($data['verification']) ?></div><?php endif; ?></div></div>
    <?php endif; ?>
    <?php if (in_array($p['status'], ['failed', 'canceled', 'expired'], true) && $p['admin_note']): ?>
      <div class="alert alert-danger"><?= icon('alert') ?><div><?= e($p['admin_note']) ?></div></div>
    <?php endif; ?>
  </div>
  <div class="stack">
    <div class="card"><dl class="kv">
      <div><dt><?= e(__('wallet.payment_id')) ?></dt><dd class="mono tiny break"><?= e($p['uuid']) ?></dd></div>
      <div><dt><?= e(__('fields.status')) ?></dt><dd><?= status_badge($p['status']) ?></dd></div>
      <div><dt><?= e(__('wallet.paid_at')) ?></dt><dd><?= e(fmt_date($p['paid_at'])) ?></dd></div>
    </dl></div>
    <?php if ($p['status'] === 'paid'): ?><a class="btn btn-outline btn-block" href="<?= e(url('/receipts/' . $p['uuid'])) ?>" target="_blank"><?= icon('receipt') ?> <?= e(__('wallet.receipt_view')) ?></a><?php endif; ?>
    <?php if ($p['status'] === 'pending' && (int) $p['gateway_state'] !== 1): ?>
      <form method="post" action="<?= e(url('/wallet/payment/' . $p['id'] . '/cancel')) ?>" data-confirm="<?= e(__('wallet.cancel_confirm')) ?>" data-danger="1"><?= csrf_field() ?><button class="btn btn-danger btn-block"><?= icon('x') ?> <?= e(__('wallet.cancel')) ?></button></form>
    <?php endif; ?>
  </div>
</div>
