<p><?= e(t('mail.hello', ['name' => $user['name']])) ?></p><p><?= e(t('mail.ticket.body', ['subject' => $ticket['subject']])) ?></p>
<blockquote style="border-left:3px solid #7c3aed;margin:12px 0;padding:4px 12px;color:#d9ccff"><?= nl2br(e($body)) ?></blockquote><p><a href="<?= e($link) ?>" style="color:#c4a1ff"><?= e($link) ?></a></p>
