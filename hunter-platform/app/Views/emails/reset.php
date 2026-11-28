<p><?= e(__('emails.hello', ['name' => $name])) ?></p>
<p><?= e(__('emails.reset.body')) ?></p>
<?php $label = __('auth.reset_button'); include APP_PATH . '/Views/emails/_button.php'; ?>
<p style="font-size:13px;color:#8187b0"><?= e(__('emails.reset.ignore')) ?></p>
