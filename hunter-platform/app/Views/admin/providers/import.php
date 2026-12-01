<?php $pageTitle = __('admin.import_services'); ?>
<div class="breadcrumb"><a href="<?= e(admin_url('/providers')) ?>"><?= e(__('admin.nav.providers')) ?></a> / <?= e($prov['name']) ?></div>
<div class="page-head"><div><h1><?= e(__('admin.import_services')) ?></h1><p><?= e($prov['name']) ?> · <?= e($prov['api_url']) ?></p></div></div>
<?php if (!$res->success): ?>
  <div class="alert alert-danger"><?= icon('alert') ?><div><?= e(__('admin.provider_error', ['error' => (string) $res->error])) ?></div></div>
<?php elseif (!$res->data): ?>
  <div class="card"><?php $icon = 'download'; $title = __('admin.no_records'); $text = ''; include APP_PATH . '/Views/partials/empty.php'; ?></div>
<?php else: ?>
<form method="post" action="<?= e(admin_url('/providers/' . $prov['id'] . '/import')) ?>">
  <?= csrf_field() ?>
  <div class="card mb-2"><div class="form-grid">
    <div class="field"><label><?= e(__('fields.category')) ?></label><select class="input" name="category_id" required><?php foreach ($cats as $c): ?><option value="<?= (int) $c['id'] ?>"><?= e(tr($c['name'])) ?></option><?php endforeach; ?></select></div>
    <div class="field"><label><?= e(__('admin.markup')) ?> (%)</label><input class="input" type="number" step="0.1" min="0" name="markup" value="30"></div>
  </div><p class="tiny text-muted mb-0"><?= e(__('admin.import_note')) ?></p></div>
  <div class="card card-pad-0"><div class="table-wrap"><table class="table table-cards">
    <thead><tr><th></th><th>ID</th><th><?= e(__('fields.name')) ?></th><th><?= e(__('fields.category')) ?></th><th><?= e(__('fields.rate_per_1000')) ?></th><th>Min / Max</th></tr></thead>
    <tbody><?php foreach (array_slice($res->data, 0, 1500) as $s): $have = in_array($s['service'], $existing, true); ?><tr>
      <td data-label=""><input type="checkbox" name="services[]" value="<?= e($s['service']) ?>" <?= $have ? 'disabled' : '' ?> style="width:20px;height:20px;accent-color:var(--primary)"></td>
      <td data-label="ID"><?= e($s['service']) ?></td>
      <td class="td-main" data-label=""><?= e($s['name']) ?> <?= $have ? '<span class="badge badge-success badge-plain">' . e(__('admin.imported_already')) . '</span>' : '' ?></td>
      <td data-label="<?= e(__('fields.category')) ?>" class="small text-muted"><?= e($s['category']) ?></td>
      <td data-label="<?= e(__('fields.rate_per_1000')) ?>"><?= e(number_format($s['rate'], 4)) ?></td>
      <td data-label="Min / Max"><?= (int) $s['min'] ?> / <?= (int) $s['max'] ?></td>
    </tr><?php endforeach; ?></tbody>
  </table></div></div>
  <div class="mt-2" style="position:sticky;bottom:calc(var(--bottom-h) + 10px)"><button class="btn btn-primary btn-lg"><?= icon('download') ?> <?= e(__('admin.import_selected')) ?></button></div>
</form>
<?php endif; ?>
