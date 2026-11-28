<?php $pageTitle = __('admin.nav.languages'); ?>
<div class="page-head"><div><h1><?= e(__('admin.nav.languages')) ?></h1><p><?= e(__('admin.languages_text')) ?></p></div></div>
<div class="tabs mb-2" style="max-width:420px"><?php foreach (\App\Core\Lang::NAMES as $c => $n): ?><a class="<?= $lang === $c ? 'active' : '' ?>" href="<?= e(admin_url('/languages', ['lang' => $c])) ?>"><?= e($n) ?></a><?php endforeach; ?></div>
<?php if ($missing): ?><div class="alert alert-warning mb-2"><?= icon('alert') ?><div><?= e(__('admin.missing_keys', ['n' => $missing])) ?></div></div><?php endif; ?>
<form method="get" class="toolbar"><input type="hidden" name="lang" value="<?= e($lang) ?>">
  <select name="group" class="input" style="width:auto" onchange="this.form.submit()"><option value=""><?= e(__('common.all')) ?></option><?php foreach ($groups as $g): ?><option value="<?= e($g) ?>" <?= $group === $g ? 'selected' : '' ?>><?= e($g) ?></option><?php endforeach; ?></select>
  <div class="input-group grow"><?= icon('search') ?><input class="input" type="search" name="q" value="<?= e(\App\Core\Request::str('q')) ?>" placeholder="<?= e(__('common.search')) ?>"></div><button class="btn btn-outline"><?= e(__('common.search')) ?></button></form>
<form method="post" action="<?= e(admin_url('/languages')) ?>">
  <?= csrf_field() ?><input type="hidden" name="lang" value="<?= e($lang) ?>">
  <div class="card">
    <p class="tiny text-muted"><?= e(__('admin.showing', ['n' => count($rows), 'total' => $total])) ?></p>
    <?php foreach ($rows as $r): ?>
      <div class="field" style="padding-bottom:10px;border-bottom:1px dashed var(--border)">
        <label class="mono tiny"><?= e($r['key']) ?> <?= $r['overridden'] ? '<span class="badge badge-primary badge-plain">custom</span>' : '' ?><?= $r['missing'] ? '<span class="badge badge-warning badge-plain">missing</span>' : '' ?></label>
        <span class="hint">EN: <?= e(mb_strimwidth($r['en'], 0, 160, '…')) ?></span>
        <?php if (mb_strlen($r['value']) > 80): ?><textarea class="input" rows="3" name="t[<?= e($r['key']) ?>]"><?= e($r['value']) ?></textarea><?php else: ?><input class="input" name="t[<?= e($r['key']) ?>]" value="<?= e($r['value']) ?>"><?php endif; ?>
      </div>
    <?php endforeach; ?>
  </div>
  <div class="mt-2" style="position:sticky;bottom:calc(var(--bottom-h) + 10px)"><button class="btn btn-primary btn-lg"><?= icon('check') ?> <?= e(__('common.save')) ?></button></div>
</form>
