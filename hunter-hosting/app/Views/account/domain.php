<div class="page-head"><h1><?= e($d['name']) ?></h1><?= status_badge($d['status']) ?></div>
<div class="grid g2">
  <div class="card"><dl class="kv">
    <dt><?= e(t('domain.registered')) ?></dt><dd><?= e(fmt_date($d['registered_at'])) ?></dd><dt><?= e(t('domain.expires')) ?></dt><dd><?= e(fmt_date($d['expires_at'])) ?></dd>
    <dt><?= e(t('svc.autorenew')) ?></dt><dd><form method="post" class="inline-form" action="<?= e(url('/account/domains/' . $d['id'])) ?>"><?= csrf_field() ?><input type="hidden" name="do" value="autorenew"><button class="btn btn-sm btn-ghost"><?= e(t($d['auto_renew'] ? 'common.on' : 'common.off')) ?></button></form></dd></dl>
    <?php if ($d['status'] === 'pending'): ?><div class="flash flash-info"><?= e(t('domain.pending_note')) ?></div><?php endif; ?>
    <form method="post" action="<?= e(url('/account/domains/' . $d['id'])) ?>" class="mt"><?= csrf_field() ?><input type="hidden" name="do" value="renew"><button class="btn"><?= e(t('svc.renew')) ?></button></form>
  </div>
  <?php if ($d['status'] === 'active'): ?>
  <div class="card"><h3><?= icon('globe') ?> <?= e(t('domain.nameservers')) ?></h3>
    <form method="post" action="<?= e(url('/account/domains/' . $d['id'])) ?>"><?= csrf_field() ?><input type="hidden" name="do" value="ns">
      <?php for ($i = 0; $i < 4; $i++): ?><div class="field"><input type="text" name="ns<?= $i + 1 ?>" value="<?= e($ns[$i] ?? '') ?>" placeholder="ns<?= $i + 1 ?>.example.com" maxlength="190" autocapitalize="none" aria-label="NS <?= $i + 1 ?>"></div><?php endfor; ?>
      <button class="btn"><?= e(t('common.save')) ?></button></form></div>
  <?php endif; ?>
</div>
