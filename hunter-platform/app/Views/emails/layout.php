<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;background:#0b0d1a;font-family:Arial,Helvetica,sans-serif;color:#e5e7f5">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#0b0d1a;padding:24px 12px"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#13162d;border:1px solid #2a2350;border-radius:18px;overflow:hidden">
<tr><td style="background:linear-gradient(135deg,#7c3aed,#a855f7,#d946ef);padding:22px 26px;color:#fff;font-size:22px;font-weight:bold"><?= e(site_name()) ?></td></tr>
<tr><td style="padding:26px;font-size:15px;line-height:1.6;color:#d6d9f0"><?= $content ?></td></tr>
<tr><td style="padding:16px 26px;border-top:1px solid #2a2350;font-size:12px;color:#8187b0"><?= e(__('emails.footer', ['site' => site_name()])) ?> · <?= e(setting('support_email')) ?></td></tr>
</table></td></tr></table>
</body></html>
