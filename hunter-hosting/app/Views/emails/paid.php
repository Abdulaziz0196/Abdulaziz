<p><?= e(t('mail.hello', ['name' => $user['name']])) ?></p><p><?= e(t('mail.paid.body', ['number' => $invoice['number'], 'amount' => money($invoice['total'])])) ?></p>
