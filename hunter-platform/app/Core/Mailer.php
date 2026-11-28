<?php
declare(strict_types=1);

namespace App\Core;

/**
 * Sends HTML email via SMTP (if configured in Settings) or PHP mail().
 * Failures are logged, never fatal.
 */
final class Mailer
{
    public static function send(string $to, string $subject, string $html): bool
    {
        if (!filter_var($to, FILTER_VALIDATE_EMAIL)) {
            return false;
        }
        $from = (string) Settings::get('mail_from', 'no-reply@' . ($_SERVER['HTTP_HOST'] ?? 'localhost'));
        $fromName = (string) Settings::get('mail_from_name', Settings::get('site_name', 'Hunter'));
        try {
            if (Settings::get('smtp_host')) {
                return self::smtp($to, $subject, $html, $from, $fromName);
            }
            $headers = "MIME-Version: 1.0\r\nContent-Type: text/html; charset=UTF-8\r\nFrom: " . self::encode($fromName) . " <{$from}>\r\n";
            return @mail($to, self::encode($subject), $html, $headers);
        } catch (\Throwable $e) {
            ErrorHandler::log($e);
            return false;
        }
    }

    /** Render a translated e-mail template in the recipient's language. */
    public static function sendTemplate(string $to, string $lang, string $template, array $vars): bool
    {
        $prev = Lang::locale();
        Lang::setLocale($lang);
        try {
            $subject = __('emails.' . $template . '.subject', $vars);
            $html = View::render('emails/' . $template, $vars, 'emails/layout');
        } finally {
            Lang::setLocale($prev);
        }
        return self::send($to, $subject, $html);
    }

    private static function encode(string $s): string
    {
        return '=?UTF-8?B?' . base64_encode($s) . '?=';
    }

    private static function smtp(string $to, string $subject, string $html, string $from, string $fromName): bool
    {
        $host = (string) Settings::get('smtp_host');
        $port = (int) Settings::get('smtp_port', 587);
        $secure = (string) Settings::get('smtp_secure', 'tls');
        $user = (string) Settings::get('smtp_user');
        $pass = Settings::secret('smtp_pass');
        $remote = ($secure === 'ssl' ? 'ssl://' : 'tcp://') . $host . ':' . $port;
        $fp = @stream_socket_client($remote, $errno, $errstr, 15);
        if (!$fp) {
            throw new \RuntimeException("SMTP connect failed: $errstr");
        }
        stream_set_timeout($fp, 15);
        $read = static function () use ($fp): string {
            $data = '';
            while (($line = fgets($fp, 515)) !== false) {
                $data .= $line;
                if (isset($line[3]) && $line[3] === ' ') {
                    break;
                }
            }
            return $data;
        };
        $cmd = static function (string $c, array $okCodes) use ($fp, $read): string {
            fwrite($fp, $c . "\r\n");
            $r = $read();
            if (!in_array((int) substr($r, 0, 3), $okCodes, true)) {
                throw new \RuntimeException('SMTP error after "' . explode(' ', $c)[0] . '": ' . trim($r));
            }
            return $r;
        };
        $read();
        $ehloHost = gethostname() ?: 'localhost';
        $cmd('EHLO ' . $ehloHost, [250]);
        if ($secure === 'tls') {
            $cmd('STARTTLS', [220]);
            if (!stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT)) {
                throw new \RuntimeException('SMTP STARTTLS failed');
            }
            $cmd('EHLO ' . $ehloHost, [250]);
        }
        if ($user !== '') {
            $cmd('AUTH LOGIN', [334]);
            $cmd(base64_encode($user), [334]);
            $cmd(base64_encode($pass), [235]);
        }
        $cmd('MAIL FROM:<' . $from . '>', [250]);
        $cmd('RCPT TO:<' . $to . '>', [250, 251]);
        $cmd('DATA', [354]);
        $msg = 'Date: ' . date('r') . "\r\n"
            . 'From: ' . self::encode($fromName) . " <{$from}>\r\n"
            . "To: <{$to}>\r\n"
            . 'Subject: ' . self::encode($subject) . "\r\n"
            . 'Message-ID: <' . bin2hex(random_bytes(12)) . '@' . $ehloHost . ">\r\n"
            . "MIME-Version: 1.0\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
            . chunk_split(base64_encode($html));
        $cmd($msg . "\r\n.", [250]);
        $cmd('QUIT', [221]);
        fclose($fp);
        return true;
    }
}
