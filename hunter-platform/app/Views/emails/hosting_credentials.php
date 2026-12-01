<p><?= e(__('emails.hello', ['name' => $name])) ?></p>
<p><?= e(__('emails.hosting_credentials.body', ['domain' => $domain])) ?></p>
<table cellpadding="6" style="background:#0b0d1a;border-radius:12px;font-family:monospace;font-size:14px;color:#fff">
<tr><td style="color:#8187b0"><?= e(__('fields.server')) ?></td><td><?= e($host) ?></td></tr>
<tr><td style="color:#8187b0"><?= e(__('fields.username')) ?></td><td><?= e($username) ?></td></tr>
<tr><td style="color:#8187b0"><?= e(__('fields.password')) ?></td><td><?= e($password) ?></td></tr>
</table>
<?php $link = $panel; $label = __('services.open_panel'); include APP_PATH . '/Views/emails/_button.php'; ?>
<p style="font-size:13px;color:#8187b0"><?= e(__('emails.hosting_credentials.note')) ?></p>
