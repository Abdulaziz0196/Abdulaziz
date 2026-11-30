<?php $pageTitle = __('admin.nav.notifications'); ?>
<div class="page-head"><div><h1><?= e(__('admin.nav.notifications')) ?></h1></div></div>
<div class="layout-2">
  <div class="card card-pad-0">
    <div class="table-wrap"><table class="table table-cards">
      <thead><tr><th><?= e(__('fields.date')) ?></th><th><?= e(__('fields.title')) ?></th><th><?= e(__('admin.recipient')) ?></th></tr></thead>
      <tbody><?php foreach ($p['items'] as $n): ?><tr><td data-label="<?= e(__('fields.date')) ?>" class="nowrap"><?= e(fmt_date($n['created_at'])) ?></td><td class="td-main" data-label=""><?= e($n['title']) ?><div class="tiny text-muted truncate" style="max-width:320px"><?= e($n['body']) ?></div></td><td data-label="<?= e(__('admin.recipient')) ?>"><?= $n['user_id'] ? e($n['email']) : '<span class="badge badge-primary badge-plain">' . e(__('admin.all_users')) . '</span>' ?></td></tr><?php endforeach; ?></tbody>
    </table></div>
    <?php if (!$p['items']): ?><?php $icon = 'bell'; $title = __('notifications.empty'); $text = ''; include APP_PATH . '/Views/partials/empty.php'; ?><?php endif; ?>
  </div>
  <div class="card">
    <h3><?= e(__('admin.send_notification')) ?></h3>
    <form method="post" action="<?= e(admin_url('/notifications')) ?>" data-confirm="<?= e(__('admin.send_confirm')) ?>">
      <?= csrf_field() ?>
      <div class="field"><label><?= e(__('admin.recipient')) ?></label><select class="input" name="target" data-toggle-target><option value="all"><?= e(__('admin.all_users')) ?></option><option value="user"><?= e(__('admin.single_user')) ?></option></select></div>
      <div class="field" data-show-when="target" data-value="user"><label><?= e(__('admin.user_email_or_id')) ?></label><input class="input" name="user"><label class="check small mt-1"><input type="checkbox" name="email" value="1"> <?= e(__('admin.also_email')) ?></label></div>
      <div class="field"><label><?= e(__('fields.type')) ?></label><select class="input" name="type"><?php foreach (['info', 'success', 'warning', 'danger'] as $t): ?><option value="<?= $t ?>"><?= e(ucfirst($t)) ?></option><?php endforeach; ?></select></div>
      <div class="field"><label><?= e(__('fields.title')) ?></label><input class="input" name="title" required maxlength="190"></div>
      <div class="field"><label><?= e(__('fields.message')) ?></label><textarea class="input" name="body" required maxlength="5000"></textarea></div>
      <div class="field"><label><?= e(__('fields.link')) ?> <span class="text-muted">(/path)</span></label><input class="input" name="link" placeholder="/smm"></div>
      <button class="btn btn-primary btn-block"><?= icon('send') ?> <?= e(__('admin.send')) ?></button>
    </form>
  </div>
</div>
<?= pagination($p) ?>
