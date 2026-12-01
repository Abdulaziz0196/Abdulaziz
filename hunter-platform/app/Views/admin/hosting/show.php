<?php $pageTitle = __('admin.nav.hosting_accounts') . ' #' . $a['id']; $url = admin_url('/hosting-accounts/' . $a['id'] . '/action'); ?>
<div class="breadcrumb"><a href="<?= e(admin_url('/hosting-accounts')) ?>"><?= e(__('admin.nav.hosting_accounts')) ?></a> / #<?= (int) $a['id'] ?></div>
<div class="page-head"><div><h1><?= e(tr($a['plan_name'])) ?></h1><p><?= e(strtoupper($a['type'])) ?> · <a href="<?= e(admin_url('/users/' . $a['user_id'])) ?>"><?= e($a['email']) ?></a></p></div><?= status_badge($a['status']) ?></div>
<?php if ($a['status'] === 'pending'): ?><div class="alert alert-warning mb-2"><?= icon('alert') ?><div><?= e(__('admin.hosting_pending_note')) ?></div></div><?php endif; ?>
<div class="layout-2">
  <div class="stack">
    <div class="card">
      <h3><?= e(__('services.details')) ?></h3>
      <form method="post" action="<?= e($url) ?>"><?= csrf_field() ?><input type="hidden" name="act" value="update">
        <div class="form-grid">
          <div class="field"><label><?= e(__('fields.domain')) ?></label><input class="input" name="domain" value="<?= e($a['domain']) ?>"></div>
          <div class="field"><label><?= e(__('fields.username')) ?></label><input class="input" name="username" value="<?= e($a['username']) ?>"></div>
          <div class="field"><label>IP</label><input class="input" name="ip_address" value="<?= e($a['ip_address']) ?>"></div>
          <div class="field"><label><?= e(__('fields.server')) ?></label><select class="input" name="server_id"><option value=""><?= e(__('admin.none')) ?></option><?php foreach ($servers as $s): ?><option value="<?= (int) $s['id'] ?>" <?= (int) $a['server_id'] === (int) $s['id'] ? 'selected' : '' ?>><?= e($s['name']) ?></option><?php endforeach; ?></select></div>
          <div class="field"><label><?= e(__('admin.panel_url')) ?></label><input class="input" name="control_panel_url" value="<?= e($a['control_panel_url']) ?>" placeholder="https://"></div>
          <div class="field"><label><?= e(__('admin.provision_ref')) ?></label><input class="input" name="provision_ref" value="<?= e($a['provision_ref']) ?>"></div>
        </div>
        <button class="btn btn-primary"><?= e(__('common.save')) ?></button>
      </form>
    </div>
    <div class="card"><dl class="kv two">
      <div><dt><?= e(__('fields.os')) ?></dt><dd><?= e($a['os'] ?: '—') ?></dd></div>
      <div><dt><?= e(__('services.period')) ?></dt><dd><?= (int) $a['period_months'] ?> <?= e(__('hosting.months')) ?></dd></div>
      <div><dt><?= e(__('fields.price')) ?></dt><dd><?= money($a['price']) ?></dd></div>
      <div><dt><?= e(__('services.expires')) ?></dt><dd><?= e(fmt_date($a['expires_at'], false)) ?></dd></div>
      <div><dt><?= e(__('fields.driver')) ?></dt><dd><?= e(strtoupper((string) ($a['driver'] ?? 'manual'))) ?></dd></div>
    </dl>
    <?php if ($a['provision_log']): ?><pre class="mono tiny break mt-2" style="white-space:pre-wrap;background:var(--bg-2);padding:10px;border-radius:10px"><?= e($a['provision_log']) ?></pre><?php endif; ?></div>
  </div>
  <div class="stack">
    <?php if (in_array($a['status'], ['pending', 'failed'], true)): ?>
      <?php if ($a['driver'] === 'whm' && $a['type'] === 'shared'): ?>
        <form method="post" action="<?= e($url) ?>" data-confirm="<?= e(__('admin.provision_confirm')) ?>"><?= csrf_field() ?><input type="hidden" name="act" value="provision"><button class="btn btn-primary btn-block"><?= icon('rocket', 'ic-sm') ?> <?= e(__('admin.provision_api')) ?></button></form>
      <?php endif; ?>
      <form method="post" action="<?= e($url) ?>" class="card" data-confirm="<?= e(__('admin.activate_confirm')) ?>">
        <?= csrf_field() ?><input type="hidden" name="act" value="activate">
        <h3><?= e(__('admin.manual_activate')) ?></h3>
        <div class="field"><label>IP</label><input class="input" name="ip_address" value="<?= e($a['ip_address']) ?>"></div>
        <label class="check small mb-2"><input type="checkbox" name="confirm" value="1" required> <?= e(__('admin.confirm_created')) ?></label>
        <button class="btn btn-success btn-block"><?= icon('check', 'ic-sm') ?> <?= e(__('admin.activate')) ?></button>
      </form>
      <form method="post" action="<?= e($url) ?>" data-confirm="<?= e(__('admin.fail_refund_confirm')) ?>" data-danger="1"><?= csrf_field() ?><input type="hidden" name="act" value="fail_refund"><button class="btn btn-danger btn-block"><?= icon('undo', 'ic-sm') ?> <?= e(__('admin.fail_refund')) ?></button></form>
    <?php endif; ?>
    <?php if ($a['status'] === 'active'): ?>
      <form method="post" action="<?= e($url) ?>" data-confirm="<?= e(__('admin.suspend_confirm')) ?>" data-danger="1"><?= csrf_field() ?><input type="hidden" name="act" value="suspend"><button class="btn btn-danger btn-block"><?= icon('lock', 'ic-sm') ?> <?= e(__('admin.suspend')) ?></button></form>
    <?php endif; ?>
    <?php if ($a['status'] === 'suspended'): ?>
      <form method="post" action="<?= e($url) ?>"><?= csrf_field() ?><input type="hidden" name="act" value="unsuspend"><button class="btn btn-success btn-block"><?= icon('check', 'ic-sm') ?> <?= e(__('admin.unsuspend')) ?></button></form>
    <?php endif; ?>
    <?php if (in_array($a['status'], ['active', 'suspended'], true)): ?>
      <form method="post" action="<?= e($url) ?>" data-confirm="<?= e(__('admin.terminate_confirm')) ?>" data-danger="1"><?= csrf_field() ?><input type="hidden" name="act" value="terminate"><button class="btn btn-ghost btn-block text-danger"><?= icon('trash', 'ic-sm') ?> <?= e(__('admin.terminate')) ?></button></form>
    <?php endif; ?>
    <?php if ($a['driver'] !== 'whm'): ?><div class="alert alert-info"><?= icon('info') ?><div class="small"><?= e(__('admin.manual_server_note')) ?></div></div><?php endif; ?>
  </div>
</div>
