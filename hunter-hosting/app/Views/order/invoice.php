<?php
use Hunter\Core\Setting;
$unpaid = $invoice['status'] === 'unpaid';
$logos = ['balance' => '₩', 'click' => 'Click', 'payme' => 'Payme', 'uzcard' => 'Uz/Humo', 'usdt' => 'USDT'];
?>
<div class="page-head"><h1><?= e(t('invoice.title')) ?> <?= e($invoice['number']) ?></h1><?= status_badge($invoice['status']) ?></div>
<div class="grid g2">
  <div class="card">
    <dl class="kv">
      <dt><?= e(t('f.description')) ?></dt><dd><?= e($invoice['description']) ?></dd>
      <dt><?= e(t('f.created')) ?></dt><dd><?= e(fmt_date($invoice['created_at'], true)) ?></dd>
      <?php if ($invoice['paid_at']): ?><dt><?= e(t('invoice.paid_at')) ?></dt><dd><?= e(fmt_date($invoice['paid_at'], true)) ?></dd><?php endif; ?>
      <?php foreach ($items as $it): ?>
        <dt><?= e($it['kind'] === 'plan' ? ($it['plan_name'] ?? '') : t('nav.domains')) ?></dt>
        <dd><?= e((string) $it['domain']) ?> <span class="muted">· <?= $it['kind'] === 'domain' ? intdiv((int) $it['months'], 12) . ' ' . e(t('domain.year')) : (int) $it['months'] . ' ' . e(t('order.month')) ?></span> — <?= e(money($it['price'])) ?></dd>
      <?php endforeach; ?>
      <?php if ((float) $invoice['discount'] > 0): ?><dt><?= e(t('order.discount')) ?></dt><dd>−<?= e(money($invoice['discount'])) ?></dd><?php endif; ?>
      <dt><b><?= e(t('order.total')) ?></b></dt><dd><b style="font-size:1.3rem"><?= e(money($invoice['total'])) ?> <?= e(t('currency')) ?></b></dd>
    </dl>
  </div>

  <?php if ($unpaid): ?>
  <div class="card glow">
    <h3><?= e(t('pay.method')) ?></h3>
    <?php if ($pending): ?><div class="flash flash-info"><?= e(t('pay.awaiting_confirmation')) ?> (<?= e(t('pay.m.' . $pending['method'])) ?>: <span class="mono"><?= e($pending['reference']) ?></span>)</div><?php endif; ?>
    <form method="post" action="<?= e(url('/invoice/' . $invoice['number'] . '/pay')) ?>">
      <?= csrf_field() ?>
      <div class="methods">
        <?php foreach ($methods as $key => $m): ?>
          <label class="method <?= $m['enabled'] ? '' : 'off' ?>"><input type="radio" name="method" value="<?= e($key) ?>" <?= $m['enabled'] ? '' : 'disabled' ?> <?= $selected === $key ? 'checked' : '' ?>>
            <span class="logo"><?= e($logos[$key]) ?></span>
            <span><b><?= e(t('pay.m.' . $key)) ?></b><?php if ($m['note']): ?><span class="small muted"> — <?= e($m['note']) ?></span><?php endif; ?></span></label>
        <?php endforeach; ?>
      </div>
      <button class="btn btn-block mt"><?= e(t('pay.pay')) ?> →</button>
    </form>
  </div>
  <?php endif; ?>
</div>

<?php if ($unpaid && in_array($selected, ['uzcard', 'usdt'], true) && $methods[$selected]['enabled']): ?>
<div class="card mt2">
  <h3><?= e(t('pay.m.' . $selected)) ?></h3>
  <?php if ($selected === 'uzcard'): ?>
    <p><?= e(t('pay.uzcard_inst', ['amount' => money($invoice['total'])])) ?></p>
    <p><span class="mono" style="font-size:1.2rem"><?= e(Setting::get('uzcard_number')) ?></span> <button class="btn btn-sm btn-ghost" type="button" data-copy="<?= e(preg_replace('/\s+/', '', Setting::get('uzcard_number'))) ?>"><?= e(t('common.copy')) ?></button></p>
    <?php if ($h = Setting::get('uzcard_holder')): ?><p class="muted"><?= e($h) ?></p><?php endif; ?>
  <?php else: ?>
    <p><?= e(t('pay.usdt_inst', ['amount' => $usdt_amount, 'net' => Setting::get('usdt_network', 'TRC20')])) ?></p>
    <p><span class="mono"><?= e(Setting::get('usdt_wallet')) ?></span> <button class="btn btn-sm btn-ghost" type="button" data-copy="<?= e(Setting::get('usdt_wallet')) ?>"><?= e(t('common.copy')) ?></button></p>
  <?php endif; ?>
  <form method="post" action="<?= e(url('/invoice/' . $invoice['number'] . '/report')) ?>" class="mt">
    <?= csrf_field() ?><input type="hidden" name="method" value="<?= e($selected) ?>">
    <div class="field"><label for="ref"><?= e(t($selected === 'usdt' ? 'pay.tx_hash' : 'pay.reference')) ?></label><input id="ref" type="text" name="reference" required maxlength="200" minlength="4"></div>
    <button class="btn"><?= e(t('pay.report')) ?></button>
  </form>
  <p class="muted small mt"><?= e(t('pay.manual_note')) ?></p>
</div>
<?php endif; ?>
<p class="mt"><a href="<?= e(url('/account/invoices')) ?>">← <?= e(t('acc.invoices')) ?></a></p>
