<?php $post = static fn(string $do, string $label, string $cls = 'btn-ghost', string $confirm = '') => '<form method="post" action="' . e(url('/admin/services/' . $GLOBALS['hh_sid'])) . '" class="inline-form"' . ($confirm ? ' data-confirm="' . e($confirm) . '"' : '') . '>' . csrf_field() . '<input type="hidden" name="do" value="' . $do . '"><button class="btn btn-sm ' . $cls . '">' . e($label) . '</button></form> '; $GLOBALS['hh_sid'] = $s['id']; ?>
<div class="page-head"><h1>#<?= (int) $s['id'] ?> <?= e($s['plan_name']) ?></h1><?= status_badge($s['status']) ?></div>
<p><a href="<?= e(url('/admin/users/' . $s['user_id'])) ?>"><?= e($s['user_name']) ?></a> <span class="muted"><?= e($s['email']) ?></span></p>
<div class="mb"><?= $post('provision', t('admin.provision_now'), '') ?><?= $post('suspend', t('admin.suspend'), 'btn-ghost', t('common.confirm')) ?><?= $post('unsuspend', t('admin.unsuspend'), 'btn-ghost') ?><?= $post('terminate', t('admin.terminate'), 'btn-danger', t('common.confirm')) ?></div>
<form method="post" action="<?= e(url('/admin/services/' . $s['id'])) ?>" class="card"><?= csrf_field() ?><input type="hidden" name="do" value="save">
  <div class="row two">
    <div class="field"><label><?= e(t('f.status')) ?></label><select name="status"><?php foreach ($statuses as $st): ?><option value="<?= $st ?>" <?= $s['status'] === $st ? 'selected' : '' ?>><?= e(t('status.' . $st)) ?></option><?php endforeach; ?></select></div>
    <div class="field"><label><?= e(t('f.domain')) ?></label><input type="text" name="domain" value="<?= e($s['domain']) ?>" maxlength="190"></div>
    <div class="field"><label><?= e(t('admin.nodes')) ?></label><select name="node_id"><option value="">—</option><?php foreach ($nodes as $n): ?><option value="<?= (int) $n['id'] ?>" <?= (int) $s['node_id'] === (int) $n['id'] ? 'selected' : '' ?>><?= e($n['name']) ?></option><?php endforeach; ?></select></div>
    <div class="field"><label><?= e(t('svc.login')) ?></label><input type="text" name="remote_user" value="<?= e($s['remote_user']) ?>" maxlength="100"></div>
    <div class="field"><label><?= e(t('f.password')) ?></label><input type="password" name="remote_pass" autocomplete="new-password" placeholder="<?= $s['remote_pass_enc'] ? '•••••• (' . e(t('admin.secret_saved')) . ')' : '' ?>"></div>
    <div class="field"><label>IP</label><input type="text" name="ip" value="<?= e($s['ip']) ?>" maxlength="45"></div>
    <div class="field"><label><?= e(t('svc.panel')) ?> URL</label><input type="text" name="panel_url" value="<?= e($s['panel_url']) ?>" maxlength="255"></div>
    <div class="field"><label><?= e(t('svc.due')) ?></label><input type="datetime-local" name="next_due_at" value="<?= $s['next_due_at'] ? e(date('Y-m-d\TH:i', strtotime($s['next_due_at']))) : '' ?>"></div>
  </div>
  <div class="field"><label><?= e(t('f.note')) ?></label><textarea name="note"><?= e($s['note']) ?></textarea></div>
  <button class="btn"><?= e(t('common.save')) ?></button></form>
<?php if ($tasks): ?><h2 class="mt2"><?= e(t('admin.tasks')) ?></h2><div class="table-wrap"><table><tbody><?php foreach ($tasks as $tk): ?><tr><td><?= e(t('task.' . $tk['kind'])) ?></td><td><?= status_badge($tk['status']) ?></td><td class="wrap muted small"><?= e($tk['last_error']) ?></td></tr><?php endforeach; ?></tbody></table></div><?php endif; ?>
