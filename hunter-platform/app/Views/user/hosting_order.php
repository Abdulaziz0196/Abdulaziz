<?php
$pageTitle = __('hosting.order') . ' — ' . tr($plan['name']);
$labels = [1 => __('hosting.p1'), 3 => __('hosting.p3'), 6 => __('hosting.p6'), 12 => __('hosting.p12')];
$os = array_filter(array_map('trim', explode(',', (string) $plan['os_options'])));
$first = true;
?>
<div class="breadcrumb"><a href="<?= e(url($plan['type'] === 'shared' ? '/hosting' : '/' . $plan['type'])) ?>"><?= e(strtoupper($plan['type'] === 'shared' ? __('nav.hosting') : $plan['type'])) ?></a> / <?= e(tr($plan['name'])) ?></div>
<div class="page-head"><div><h1><?= e(tr($plan['name'])) ?></h1><p><?= e(tr($plan['description'])) ?></p></div></div>
<form method="post" action="<?= e(url('/hosting/order/' . $plan['id'])) ?>" id="hosting-order" data-confirm="<?= e(__('hosting.confirm_order')) ?>">
  <?= csrf_field() ?>
  <div class="layout-2">
    <div class="stack">
      <div class="card">
        <h3><?= e(__('services.period')) ?></h3>
        <div class="radio-cards">
          <?php foreach (\App\Services\Hosting\HostingService::PERIODS as $m => $col): if ($plan[$col] === null || (float) $plan[$col] <= 0) continue; ?>
            <label class="radio-card"><input type="radio" name="period" value="<?= $m ?>" data-price="<?= e($plan[$col]) ?>" <?= $first ? 'checked' : '' ?>><span class="rc-body"><b><?= e($labels[$m]) ?></b><span class="bold"><?= money($plan[$col]) ?></span><?php if ($m > 1): ?><span class="tiny text-success"><?= money((float) $plan[$col] / $m) ?> / <?= e(__('hosting.month')) ?></span><?php endif; ?></span></label>
          <?php $first = false; endforeach; ?>
        </div>
      </div>
      <div class="card">
        <?php if ($plan['type'] === 'shared'): ?>
          <div class="field mb-0"><label for="domain"><?= e(__('fields.domain')) ?></label><div class="input-group"><?= icon('globe') ?><input id="domain" class="input" name="domain" value="<?= e(old('domain')) ?>" placeholder="mysite.uz" required autocapitalize="off"></div><span class="hint"><?= e(__('hosting.domain_hint')) ?> <a href="<?= e(url('/domains')) ?>"><?= e(__('domain.search')) ?></a></span></div>
        <?php else: ?>
          <div class="field"><label for="os"><?= e(__('fields.os')) ?></label><select id="os" name="os" class="input" required><?php foreach ($os as $o): ?><option value="<?= e($o) ?>"><?= e($o) ?></option><?php endforeach; ?></select></div>
          <div class="field mb-0"><label for="domain"><?= e(__('fields.hostname')) ?> <span class="text-muted">(<?= e(__('common.optional')) ?>)</span></label><input id="domain" class="input" name="domain" value="<?= e(old('domain')) ?>" placeholder="server1.mysite.uz" autocapitalize="off"></div>
        <?php endif; ?>
      </div>
      <div class="card"><div class="field mb-0"><label for="coupon"><?= e(__('fields.coupon')) ?> <span class="text-muted">(<?= e(__('common.optional')) ?>)</span></label><input id="coupon" class="input" name="coupon" value="<?= e(old('coupon')) ?>" maxlength="40"></div></div>
    </div>
    <div>
      <div class="card card-glow summary">
        <h3><?= e(__('order.summary')) ?></h3>
        <dl class="kv">
          <div><dt><?= e(__('fields.plan')) ?></dt><dd><?= e(tr($plan['name'])) ?></dd></div>
          <div><dt><?= e(__('fields.disk_gb')) ?></dt><dd><?= (int) $plan['disk_gb'] ?> GB</dd></div>
          <div><dt><?= e(__('wallet.balance')) ?></dt><dd><?= money($user['balance']) ?></dd></div>
        </dl>
        <div class="total-line"><span class="text-muted"><?= e(__('order.total')) ?></span><b id="hosting-total">—</b></div>
        <p class="tiny text-muted"><?= e(__('hosting.provision_note')) ?></p>
        <button class="btn btn-primary btn-block btn-lg"><?= icon('cart') ?> <?= e(__('hosting.pay_order')) ?></button>
        <a href="<?= e(url('/wallet')) ?>" class="btn btn-ghost btn-block btn-sm mt-1"><?= icon('plus', 'ic-sm') ?> <?= e(__('wallet.top_up')) ?></a>
      </div>
    </div>
  </div>
</form>
