<?php
$isVps = $plan && $plan['type'] === 'vps';
$needsDomain = $plan && in_array($plan['type'], ['ssl', 'email'], true);
$tldMap = [];
foreach ($tlds as $t) { $tldMap[$t['tld']] = [1 => (float) $t['price_1y'], 2 => (float) $t['price_2y'], 3 => (float) $t['price_3y']]; }
$priceMap = [];
foreach ($periods as $m => $p) { $priceMap[$m] = $p['price']; }
$selMonths = isset($periods[$months]) ? $months : (array_key_exists(12, $periods) ? 12 : array_key_first($periods));
$canRegister = $plan === null || $plan['type'] === 'hosting';
?>
<section class="section">
  <h1><?= e($plan ? $plan['name'] : t('order.domain_title')) ?></h1>
  <?php if ($plan): ?><p class="lead"><?= e(loc($plan, 'desc')) ?></p><?php endif; ?>
  <form id="order-form" method="post" action="<?= e(url('/order')) ?>" class="order-grid"
        data-prices="<?= e(json_encode($priceMap)) ?>" data-tlds="<?= e(json_encode($tldMap)) ?>" data-setup="<?= e((string) ($plan['setup_fee'] ?? 0)) ?>"
        data-free-domain="<?= $plan && (int) $plan['free_domain'] ? '1' : '0' ?>" data-has-plan="<?= $plan ? '1' : '0' ?>">
    <?= csrf_field() ?>
    <input type="hidden" name="plan" value="<?= e($plan['slug'] ?? 'domain') ?>">
    <div>
      <?php if ($plan): ?>
      <div class="card mb"><h3><?= icon('clock') ?> <?= e(t('order.period')) ?></h3>
        <div class="period">
          <?php foreach ($periods as $m => $p): ?>
            <label><input type="radio" name="months" value="<?= $m ?>" <?= $m === $selMonths ? 'checked' : '' ?>><span>
              <b><?= $m === 12 || $m === 24 ? ($m / 12) . ' ' . e(t('domain.year')) : $m . ' ' . e(t('order.month')) ?></b>
              <small><?= e(money($p['price'])) ?> <?= e(t('currency')) ?></small>
              <?php if ($p['disc'] > 0): ?><small class="badge badge-ok">−<?= (int) $p['disc'] ?>%</small><?php endif; ?></span></label>
          <?php endforeach; ?>
        </div></div>
      <?php endif; ?>

      <?php if ($isVps): ?>
      <div class="card mb"><h3><?= icon('cpu') ?> <?= e(t('order.os')) ?></h3>
        <select name="os" required aria-label="<?= e(t('order.os')) ?>"><?php foreach ($os as $k => $label): ?><option value="<?= e($k) ?>" <?= old('os') === $k ? 'selected' : '' ?>><?= e($label) ?></option><?php endforeach; ?></select></div>
      <?php endif; ?>

      <?php if ($plan === null || $plan['type'] === 'hosting' || $needsDomain): ?>
      <div class="card mb"><h3><?= icon('globe') ?> <?= e(t('order.domain')) ?></h3>
        <div class="field"><label for="domain"><?= e(t('order.domain_name')) ?></label>
          <input id="domain" type="text" name="domain" value="<?= old('domain', $domain) ?>" placeholder="example.uz" maxlength="253" autocapitalize="none" spellcheck="false" <?= $plan === null || $needsDomain ? 'required' : '' ?>></div>
        <?php if ($canRegister): ?>
        <?php if ($plan !== null): ?><label class="check"><input type="checkbox" name="register_domain" value="1" <?= $domain !== '' ? 'checked' : '' ?>><span><?= e(t('order.register_new')) ?><?php if ((int) $plan['free_domain']): ?> <span class="badge badge-ok"><?= e(t('plan.free_domain')) ?></span><?php endif; ?></span></label><?php endif; ?>
        <div class="field mt"><label for="years"><?= e(t('order.domain_period')) ?></label>
          <select id="years" name="years"><?php foreach ([1, 2, 3] as $y): ?><option value="<?= $y ?>" <?= $years === $y ? 'selected' : '' ?>><?= $y ?> <?= e(t('domain.year')) ?></option><?php endforeach; ?></select></div>
        <?php else: ?><input type="hidden" name="years" value="1"><?php endif; ?>
      </div>
      <?php else: ?><input type="hidden" name="years" value="1"><?php endif; ?>
    </div>

    <aside class="sticky"><div class="card glow">
      <h3><?= e(t('order.summary')) ?></h3>
      <div class="field"><label for="promo"><?= e(t('order.promo')) ?></label>
        <div style="display:flex;gap:8px"><input id="promo" type="text" name="promo" value="<?= old('promo') ?>" maxlength="40" autocapitalize="characters"><button type="button" id="promo-btn" class="btn btn-ghost"><?= e(t('order.apply')) ?></button></div>
        <div id="promo-msg" class="help"></div></div>
      <dl class="kv">
        <dt><?= e(t('order.subtotal')) ?></dt><dd><span id="sum-sub">0</span> <?= e(t('currency')) ?></dd>
        <dt id="sum-disc-row" class="hidden"><?= e(t('order.discount')) ?></dt><dd class="hidden" id="sum-disc-dd"><span id="sum-disc">0</span></dd>
      </dl>
      <div style="display:flex;justify-content:space-between;align-items:baseline;border-top:1px solid var(--line);padding-top:12px;margin:12px 0">
        <b><?= e(t('order.total')) ?></b><b style="font-size:1.6rem"><span id="sum-total">0</span> <small class="muted"><?= e(t('currency')) ?></small></b></div>
      <?php if ($user): ?>
        <button class="btn btn-block"><?= e(t('order.continue')) ?> →</button>
      <?php else: ?>
        <p class="muted small"><?= e(t('order.login_needed')) ?></p>
        <a class="btn btn-block" href="<?= e(url('/login')) ?>"><?= e(t('auth.login')) ?></a>
        <a class="btn btn-block btn-ghost mt" href="<?= e(url('/register')) ?>"><?= e(t('auth.register')) ?></a>
      <?php endif; ?>
    </div></aside>
  </form>
</section>
