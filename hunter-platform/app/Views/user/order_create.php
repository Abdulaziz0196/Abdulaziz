<?php
$pageTitle = __('nav.new_order');
$catsData = array_map(static fn ($c) => ['id' => (int) $c['id'], 'platform' => $c['platform'], 'name' => tr($c['name'])], $cats);
$pnames = ['instagram' => 'Instagram', 'tiktok' => 'TikTok', 'youtube' => 'YouTube', 'telegram' => 'Telegram', 'other' => __('smm.other')];
?>
<div class="page-head"><div><h1><?= e(__('order.title')) ?></h1><p><?= e(__('order.subtitle')) ?></p></div></div>
<?php if (!$catalog): ?>
  <div class="card"><?php $icon = 'zap'; $title = __('smm.no_services'); $text = __('smm.no_services_text'); include APP_PATH . '/Views/partials/empty.php'; ?></div>
<?php else: ?>
<form method="post" action="<?= e(url('/order')) ?>" id="order-form" data-quote="<?= e(url('/order/quote')) ?>" data-selected="<?= (int) $selected ?>" data-platform="<?= e(old('platform', 'instagram')) ?>" novalidate>
  <?= csrf_field() ?>
  <div class="layout-2">
    <div class="stack">
      <div class="seg" role="tablist" aria-label="<?= e(__('order.platform')) ?>">
        <?php foreach ($pnames as $k => $n): ?><button type="button" data-platform="<?= e($k) ?>" role="tab"><?= e($n) ?></button><?php endforeach; ?>
      </div>
      <div class="card">
        <div class="svc-hero mb-2" id="svc-hero">
          <span class="icon-box instagram" id="svc-icon"><?= platform_icon('instagram') ?></span>
          <div style="min-width:0"><h3 id="svc-title">Instagram Nakrutka</h3><p id="svc-desc"></p><div class="tiny mt-1" id="svc-meta"></div></div>
        </div>
        <div class="field"><label for="category"><?= e(__('fields.category')) ?></label><select id="category" class="input"></select></div>
        <div class="field"><label for="service_id"><?= e(__('order.choose_service')) ?></label><select id="service_id" name="service_id" class="input" required></select></div>
        <div class="field"><label for="qty-preset"><?= e(__('order.choose_qty')) ?></label>
          <select id="qty-preset" class="input"></select>
          <input id="quantity" class="input mt-1" type="number" name="quantity" value="<?= e(old('quantity')) ?>" required inputmode="numeric" min="1" style="display:none" placeholder="<?= e(__('fields.quantity')) ?>">
          <span class="hint" id="qty-range"></span><span class="error" id="qty-error"></span></div>
        <div class="field"><label for="link"><?= e(__('fields.link')) ?></label>
          <div class="input-group"><?= icon('link') ?><input id="link" class="input" name="link" value="<?= e(old('link')) ?>" placeholder="https://instagram.com/username" required inputmode="url" autocapitalize="off" autocomplete="off" maxlength="500"></div>
          <span class="error" id="link-error"></span><span class="hint"><?= e(__('order.link_hint')) ?></span></div>
        <div class="field mb-0"><label for="coupon"><?= e(__('fields.coupon')) ?> <span class="text-muted">(<?= e(__('common.optional')) ?>)</span></label>
          <div class="input-group"><?= icon('gift') ?><input id="coupon" class="input" name="coupon" value="<?= e(old('coupon')) ?>" autocapitalize="characters" maxlength="40"></div><span class="error" id="coupon-error"></span></div>
      </div>
    </div>
    <div class="stack">
      <div class="card card-glow summary">
        <h3><?= e(__('order.summary')) ?></h3>
        <div class="kv">
          <div><span class="k"><?= e(__('order.subtotal')) ?></span><span class="v" id="base">0</span></div>
          <div><span class="k"><?= e(__('order.discount')) ?></span><span class="v text-success" id="discount">0</span></div>
          <div><span class="k"><?= e(__('wallet.balance')) ?></span><span class="v"><?= money($user['balance']) ?></span></div>
        </div>
        <div class="total-line"><span class="text-muted"><?= e(__('order.total')) ?></span><b id="total">0</b></div>
        <button class="btn btn-primary btn-block btn-lg mt-2"><?= e(__('order.place')) ?> <?= icon('arrow-right') ?></button>
        <p class="tiny text-muted mt-2 mb-0"><?= icon('shield', 'ic-sm') ?> <?= e(__('order.guarantee')) ?></p>
      </div>
      <div class="card">
        <h3><?= e(__('order.payment_methods')) ?></h3>
        <?php include APP_PATH . '/Views/partials/pay_chips.php'; ?>
        <p class="tiny text-muted mt-1 mb-0"><?= e(__('order.paid_from_balance')) ?></p>
      </div>
    </div>
  </div>
</form>
<script type="application/json" id="catalog-data"><?= json_encode($catalog, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE) ?></script>
<script type="application/json" id="cats-data"><?= json_encode($catsData, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE) ?></script>
<script type="application/json" id="platform-icons"><?= json_encode(array_map('platform_icon', array_combine(array_keys($pnames), array_keys($pnames))), JSON_HEX_TAG | JSON_HEX_AMP) ?></script>
<?php endif; ?>
