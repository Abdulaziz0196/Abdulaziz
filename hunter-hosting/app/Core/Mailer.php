<?php
declare(strict_types=1);
namespace Hunter\Core;

/** Sends mail via SMTP (if configured in Settings) or PHP mail(); always logs failures. */
final class Mailer
{
    public static function send(string $to, string $subject, string $html): bool
    {
        if (!filter_var($to, FILTER_VALIDATE_EMAIL)) {
            return false;
        }
        $fromEmail = Setting::get('mail_from_email', 'no-reply@' . (parse_url(abs_url(), PHP_URL_HOST) ?: 'localhost'));
        $fromName = Setting::get('mail_from_name', 'Hunter Hosting');
        $host = Setting::get('smtp_host');
        $ok = false;
        try {
            if ($host !== '') {
                $ok = self::smtp($host, (int) Setting::get('smtp_port', '587'), Setting::get('smtp_encryption', 'tls'),
                    Setting::get('smtp_user'), Setting::get('smtp_pass'), $fromEmail, $fromName, $to, $subject, $html);
            } elseif (Config::get('mail_log_only', false)) {
                $ok = true; // dev/test mode: only log
            } else {
                $headers = "MIME-Version: 1.0\r\nContent-Type: text/html; charset=UTF-8\r\nFrom: " . self::encName($fromName) . " <{$fromEmail}>\r\n";
                $ok = @mail($to, '=?UTF-8?B?' . base64_encode($subject) . '?=', $html, $headers);
            }
        } catch (\Throwable $e) {
            error_log('Mailer error: ' . $e->getMessage());
        }
        self::log($to, $subject, $ok, $html);
        return $ok;
    }

    private static function encName(string $n): string
    {
        return '=?UTF-8?B?' . base64_encode($n) . '?=';
    }

    private static function log(string $to, string $subject, bool $ok, string $html): void
    {
        $dir = HH_ROOT . '/storage/logs';
        if (!is_dir($dir) || !is_writable($dir)) {
            return;
        }
        $line = date('c') . ' ' . ($ok ? 'SENT' : 'FAIL') . " to={$to} subject=" . str_replace(["\r", "\n"], ' ', $subject) . "\n";
        if (Config::get('mail_log_only', false)) {
            $line .= '  ' . substr(strip_tags(str_replace('<br>', ' ', $html)), 0, 600) . "\n";
        }
        @file_put_contents($dir . '/mail.log', $line, FILE_APPEND | LOCK_EX);
    }

    /** Render an email template (app/Views/emails/*.php) in the given language. */
    public static function template(string $name, array $data, ?string $lang = null): string
    {
        $prev = I18n::lang();
        if ($lang && isset(I18n::LANGS[$lang])) {
            I18n::set($lang);
        }
        try {
            return View::render('emails/' . $name, $data, 'email');
        } finally {
            if ($lang) {
                I18n::set($prev);
            }
        }
    }

    public static function toUser(array $user, string $subjectKey, string $template, array $data = []): bool
    {
        $lang = $user['lang'] ?? 'uz';
        $subject = I18n::t($subjectKey, $data, $lang);
        return self::send($user['email'], $subject, self::template($template, $data + ['user' => $user, 'subject' => $subject], $lang));
    }

    private static function smtp(string $host, int $port, string $enc, string $user, string $pass, string $fromEmail, string $fromName, string $to, string $subject, string $html): bool
    {
        $remote = ($enc === 'ssl' ? 'ssl://' : '') . $host . ':' . $port;
        $fp = @stream_socket_client($remote, $errno, $errstr, 15);
        if (!$fp) {
            throw new \RuntimeException("SMTP connect failed: {$errstr}");
        }
        stream_set_timeout($fp, 15);
        $read = static function () use ($fp): string {
            $data = '';
            while (($line = fgets($fp, 515)) !== false) {
                $data .= $line;
                if (strlen($line) < 4 || $line[3] === ' ') {
                    break;
                }
            }
            return $data;
        };
        $cmd = static function (string $c, string $expect) use ($fp, $read): void {
            fwrite($fp, $c . "\r\n");
            $r = $read();
            if (!str_starts_with($r, $expect)) {
                throw new \RuntimeException('SMTP error: ' . trim($r));
            }
        };
        $read();
        $cmd('EHLO ' . (gethostname() ?: 'localhost'), '250');
        if ($enc === 'tls') {
            $cmd('STARTTLS', '220');
            if (!stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
                throw new \RuntimeException('SMTP STARTTLS failed');
            }
            $cmd('EHLO ' . (gethostname() ?: 'localhost'), '250');
        }
        if ($user !== '') {
            $cmd('AUTH LOGIN', '334');
            $cmd(base64_encode($user), '334');
            $cmd(base64_encode($pass), '235');
        }
        $cmd("MAIL FROM:<{$fromEmail}>", '250');
        $cmd("RCPT TO:<{$to}>", '250');
        $cmd('DATA', '354');
        $msg = "From: " . self::encName($fromName) . " <{$fromEmail}>\r\nTo: <{$to}>\r\nSubject: =?UTF-8?B?" . base64_encode($subject) . "?=\r\n"
            . "MIME-Version: 1.0\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\nDate: " . date('r') . "\r\n\r\n"
            . chunk_split(base64_encode($html));
        fwrite($fp, $msg . "\r\n.\r\n");
        $r = $read();
        fwrite($fp, "QUIT\r\n");
        fclose($fp);
        return str_starts_with($r, '250');
    }
}
