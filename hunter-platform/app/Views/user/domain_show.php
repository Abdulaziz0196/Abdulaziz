<?php
$pageTitle = $d['name'];
$ns = array_pad(explode(',', (string) $d['nameservers']), 4, '');
$periods = [12 => (float) $d['renew_price'], 24 => (float) $d['renew_price'] * 2, 36 => (float) $d['renew_price'] * 3];
$subId = $d['sub_id']; $autoRenew = $d['auto_renew']; $subStatus = $d['sub_status'];
?>
<div class="breadcrumb"><a href="<?= e(url('/services', ['tab' => 'domains'])) ?>"><?= e(__('nav.domains')) ?></a> / <?= e($d['name']) ?></div>
<div class="page-head"><div><h1 class="break"><?= e($d['name']) ?></h1><p><?= e(__('domain.action_' . $d['action'])) ?></p></div><?= status_badge($d['status']) ?></div>
<div class="layout-2">
  <div class="stack">
    <?php if (in_array($d['status'], ['pending', 'transferring'], true)): ?><div class="alert alert-info"><span class="spinner"></span><div><?= e(__('domain.pending_note')) ?></div></div><?php endif; ?>
    <div class="card"><dl class="kv">
      <div><dt><?= e(__('services.registered')) ?></dt><dd><?= e(fmt_date($d['registered_at'], false)) ?></dd></div>
      <div><dt><?= e(__('services.expires')) ?></dt><dd><?= e(fmt_date($d['expires_at'], false)) ?></dd></div>
      <div><dt><?= e(__('domain.renew')) ?></dt><dd><?= money($d['renew_price']) ?> / <?= e(__('domain.year')) ?></dd></div>
    </dl></div>
    <div class="card">
      <h3><?= e(__('domain.nameservers')) ?></h3>
      <form method="post" action="<?= e(url('/services/domains/' . $d['id'] . '/nameservers')) ?>">
        <?= csrf_field() ?>
        <div class="form-grid">
          <?php for ($i = 1; $i <= 4; $i++): ?><div class="field"><label for="ns<?= $i ?>">NS<?= $i ?></label><input id="ns<?= $i ?>" class="input mono" name="ns<?= $i ?>" value="<?= e($ns[$i - 1]) ?>" <?= $i <= 2 ? 'required' : '' ?> autocapitalize="off"></div><?php endfor; ?>
        </div>
        <button class="btn btn-primary"><?= icon('check') ?> <?= e(__('common.save')) ?></button>
        <p class="tiny text-muted mt-1 mb-0"><?= e(__('domain.ns_note')) ?></p>
      </form>
    </div>
  </div>
  <div class="stack"><?php include APP_PATH . '/Views/user/_renew.php'; ?></div>
</div>
