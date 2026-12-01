<p><?= e(__('emails.hello', ['name' => $name])) ?></p>
<p><?= e(__('emails.welcome.body')) ?></p>
<?php $label = __('nav.dashboard'); include APP_PATH . '/Views/emails/_button.php'; ?>
