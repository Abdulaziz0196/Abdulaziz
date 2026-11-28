<?php $pageTitle = $d['name']; $url = admin_url('/domains/' . $d['id'] . '/action'); ?>
<div class="breadcrumb"><a href="<?= e(admin_url('/domains')) ?>"><?= e(__('admin.nav.domains')) ?></a> / <?= e($d['name']) ?></div>
<div class="page-head"><div><h1 class="break"><?= e($d['name']) ?></h1><p><?= e(__('domain.action_' . $d['action'])) ?> · <a href="<?= e(admin_url('/users/' . $d['user_id'])) ?>"><?= e($d['email']) ?></a></p></div><?= status_badge($d['status']) ?></div>
<?php if (in_array($d['status'], ['pending', 'transferring'], true)): ?><div class="alert alert-warning mb-2"><?= icon('alert') ?><div><?= e(__('admin.domain_pending_note')) ?></div></div><?php endif; ?>
<div class="layout-2">
  <div class="stack">
    <div class="card"><dl class="kv two">
      <div><dt><?= e(__('services.period')) ?></dt><dd><?= (int) $d['period_months'] / 12 ?> <?= e(__('domain.year')) ?></dd></div>
      <div><dt><?= e(__('services.registered')) ?></dt><dd><?= e(fmt_date($d['registered_at'], false)) ?></dd></div>
      <div><dt><?= e(__('services.expires')) ?></dt><dd><?= e(fmt_date($d['expires_at'], false)) ?></dd></div>
      <div><dt>NS</dt><dd class="mono tiny break"><?= e(str_replace(',', ' ', (string) $d['nameservers'])) ?></dd></div>
      <?php if ($d['epp_plain']): ?><div><dt>EPP</dt><dd class="mono"><?= e($d['epp_plain']) ?></dd></div><?php endif; ?>
    </dl></div>
    <div class="card"><h3><?= e(__('common.edit')) ?></h3>
      <form method="post" action="<?= e($url) ?>"><?= csrf_field() ?><input type="hidden" name="act" value="update">
        <div class="field"><label>Nameservers (comma)</label><input class="input mono" name="nameservers" value="<?= e($d['nameservers']) ?>"></div>
        <div class="form-grid"><div class="field"><label><?= e(__('services.expires')) ?></label><input class="input" type="date" name="expires_at" value="<?= $d['expires_at'] ? e(date('Y-m-d', strtotime($d['expires_at']))) : '' ?>"></div><div class="field"><label><?= e(__('admin.registrar_ref')) ?></label><input class="input" name="registrar_ref" value="<?= e($d['registrar_ref']) ?>"></div></div>
        <button class="btn btn-primary"><?= e(__('common.save')) ?></button>
      </form></div>
  </div>
  <div class="stack">
    <?php if (in_array($d['status'], ['pending', 'transferring', 'failed'], true)): ?>
      <form method="post" action="<?= e($url) ?>" class="card" data-confirm="<?= e(__('admin.activate_confirm')) ?>">
        <?= csrf_field() ?><input type="hidden" name="act" value="activate">
        <h3><?= e(__('admin.mark_registered')) ?></h3>
        <div class="field"><label><?= e(__('services.expires')) ?></label><input class="input" type="date" name="expires_at"></div>
        <div class="field"><label><?= e(__('admin.registrar_ref')) ?></label><input class="input" name="registrar_ref"></div>
        <label class="check small mb-2"><input type="checkbox" name="confirm" value="1" required> <?= e(__('admin.confirm_registered')) ?></label>
        <button class="btn btn-success btn-block"><?= icon('check', 'ic-sm') ?> <?= e(__('admin.activate')) ?></button>
      </form>
      <form method="post" action="<?= e($url) ?>" data-confirm="<?= e(__('admin.fail_refund_confirm')) ?>" data-danger="1"><?= csrf_field() ?><input type="hidden" name="act" value="fail_refund"><button class="btn btn-danger btn-block"><?= icon('undo', 'ic-sm') ?> <?= e(__('admin.fail_refund')) ?></button></form>
    <?php endif; ?>
    <div class="alert alert-info"><?= icon('info') ?><div class="small"><?= e(__('admin.registrar_note')) ?></div></div>
  </div>
</div>
