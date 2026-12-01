<?php
$i18n = [
    'currency' => (string) setting('currency_symbol', "so'm"),
    'confirm' => __('common.confirm'), 'copied' => __('common.copied'), 'error' => __('errors.generic'),
    'network_error' => __('errors.network'), 'all_read' => __('notifications.all_read'),
    'min' => __('smm.min'), 'max' => __('smm.max'), 'refill' => __('smm.refill'), 'qty_range' => __('smm.qty_out_of_range'),
    'link_invalid' => __('smm.link_invalid'), 'link_platform' => __('smm.link_platform_generic'), 'no_services' => __('smm.no_services'),
    'pcs' => __('dashboard.pcs'), 'custom_qty' => __('order.custom_qty'), 'orders_word' => __('order.orders_word'),
    'register' => __('domain.register'), 'renew' => __('domain.renew'), 'confirm_domain' => __('domain.confirm_register'),
];
?>
<div id="page-loader" class="page-loader"></div>
<div id="toasts" class="toasts" aria-live="polite"></div>
<div id="confirm-modal" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
  <div class="modal">
    <div class="icon-box mb-2"><?= icon('alert') ?></div>
    <h3 id="confirm-title"><?= e(__('common.are_you_sure')) ?></h3>
    <p id="confirm-text"></p>
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" id="confirm-cancel"><?= e(__('common.cancel')) ?></button>
      <button type="button" class="btn btn-primary" id="confirm-ok"><?= e(__('common.confirm')) ?></button>
    </div>
  </div>
</div>
<script type="application/json" id="flash-toasts"><?= json_encode(\App\Core\Session::getFlash('toasts', []), JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE) ?></script>
<script type="application/json" id="i18n"><?= json_encode($i18n, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE) ?></script>
<script src="<?= e(asset('js/app.js')) ?>" defer></script>
