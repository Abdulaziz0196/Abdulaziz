<?php $pageTitle = __('nav.wallet'); $gwIcons = ['click' => 'card', 'payme' => 'card', 'uzcard' => 'card', 'usdt' => 'database']; ?>
<div class="page-head"><div><h1><?= e(__('nav.wallet')) ?></h1><p><?= e(__('wallet.subtitle')) ?></p></div></div>
<div class="layout-2">
  <div class="stack">
    <div class="card balance-card">
      <div class="label small"><?= e(__('wallet.balance')) ?></div>
      <div class="amount"><?= money($user['balance']) ?></div>
      <a href="<?= e(url('/transactions')) ?>" class="btn btn-sm" style="background:rgba(255,255,255,.16);color:#fff;position:relative;z-index:1"><?= icon('receipt', 'ic-sm') ?> <?= e(__('nav.transactions')) ?></a>
    </div>
    <div class="card">
      <h3><?= e(__('wallet.top_up')) ?></h3>
      <?php if (!$gateways): ?>
        <div class="alert alert-warning"><?= icon('alert') ?><div><?= e(__('wallet.no_gateways')) ?></div></div>
      <?php else: ?>
      <form method="post" action="<?= e(url('/wallet/deposit')) ?>">
        <?= csrf_field() ?>
        <label class="label"><?= e(__('wallet.method')) ?></label>
        <div class="pay-list mt-1 mb-2">
          <?php $first = true; $pm = ['click' => ['#0070f3', '#fff', 'C'], 'payme' => ['#33cccc', '#0f1b2d', 'P'], 'uzcard' => ['#fff', '#1a3d8f', 'U'], 'usdt' => ['#26a17b', '#fff', '₮']];
          foreach ($gateways as $code => $g): $c = $pm[$code] ?? ['#8b5cf6', '#fff', '?']; ?>
            <label class="pay-option"><input type="radio" name="gateway" value="<?= e($code) ?>" <?= $first ? 'checked' : '' ?>>
              <span class="pm-logo" style="background:<?= $c[0] ?>;color:<?= $c[1] ?>"><?= e($c[2]) ?></span>
              <span class="grow"><b class="small"><?= e($code === 'usdt' ? 'Crypto (USDT)' : $g->name()) ?></b><br><span class="tiny text-muted"><?= e(__('wallet.gw_' . $code)) ?></span></span>
              <span class="radio"></span></label>
          <?php $first = false; endforeach; ?>
        </div>
        <div class="field"><label for="amount"><?= e(__('fields.amount')) ?> (<?= e(setting('currency', 'UZS')) ?>)</label>
          <input id="amount" class="input" type="number" name="amount" min="<?= e(setting('min_deposit', 5000)) ?>" max="<?= e(setting('max_deposit', 50000000)) ?>" step="1" required inputmode="numeric" value="<?= e(old('amount')) ?>">
          <span class="hint"><?= e(__('wallet.min_max', ['min' => money(setting('min_deposit', 5000)), 'max' => money(setting('max_deposit', 50000000))])) ?></span></div>
        <div class="chips mb-2"><?php foreach ([20000, 50000, 100000, 250000, 500000] as $a): ?><button type="button" class="chip" data-amount="<?= $a ?>"><?= money($a) ?></button><?php endforeach; ?></div>
        <button class="btn btn-primary btn-block btn-lg"><?= e(__('wallet.pay_button')) ?> <?= icon('arrow-right') ?></button>
        <p class="secure-note"><?= icon('lock', 'ic-sm') ?> <?= e(__('wallet.secure_short')) ?></p>
        <p class="tiny text-muted mt-1 mb-0"><?= e(__('wallet.secure_note')) ?></p>
      </form>
      <?php endif; ?>
    </div>
  </div>
  <div class="card">
    <div class="card-head"><h3><?= e(__('wallet.history')) ?></h3></div>
    <?php if (!$p['items']): ?>
      <?php $icon = 'wallet'; $title = __('wallet.no_payments'); $text = ''; include APP_PATH . '/Views/partials/empty.php'; ?>
    <?php else: ?>
      <div class="divider-list">
      <?php foreach ($p['items'] as $pay): ?>
        <a class="list-item" style="color:inherit" href="<?= e(url('/wallet/payment/' . $pay['id'])) ?>"><span class="icon-box sm"><?= icon('card') ?></span><div class="grow"><div class="title"><?= e(strtoupper($pay['gateway'])) ?> · <?= money($pay['amount']) ?></div><div class="sub"><?= e(fmt_date($pay['created_at'])) ?></div></div><?= status_badge($pay['status']) ?></a>
      <?php endforeach; ?>
      </div>
      <?= pagination($p) ?>
    <?php endif; ?>
  </div>
</div>
