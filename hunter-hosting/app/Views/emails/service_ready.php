<p><?= e(t('mail.hello', ['name' => $user['name']])) ?></p><p><?= e(t('mail.service.body', ['plan' => $plan['name']])) ?></p>
<table cellpadding="6" style="font-size:14px;color:#f3edff">
<?php if ($panel_url): ?><tr><td><?= e(t('svc.panel')) ?></td><td><a href="<?= e($panel_url) ?>" style="color:#c4a1ff"><?= e($panel_url) ?></a></td></tr><?php endif; ?>
<tr><td><?= e(t('svc.login')) ?></td><td><b><?= e($login) ?></b></td></tr><tr><td><?= e(t('f.password')) ?></td><td><b><?= e($password) ?></b></td></tr>
<?php if ($ip): ?><tr><td>IP</td><td><b><?= e($ip) ?></b></td></tr><?php endif; ?></table><p style="color:#a79cd0;font-size:12px"><?= e(t('mail.service.note')) ?></p>
