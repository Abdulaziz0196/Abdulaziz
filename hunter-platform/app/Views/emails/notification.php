<p><?= e(__('emails.hello', ['name' => $name])) ?></p>
<p style="font-size:17px;font-weight:bold;color:#fff"><?= e($title) ?></p>
<p style="white-space:pre-line"><?= e($body) ?></p>
<?php if (!empty($link)) { $label = __('emails.open'); include APP_PATH . '/Views/emails/_button.php'; } ?>
