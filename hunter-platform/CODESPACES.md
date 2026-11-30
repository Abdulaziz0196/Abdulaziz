# Hunter Platform in GitHub Codespaces

1. On GitHub open the repository, then **Code** > **Codespaces** > **...** > **New with options**.
2. Under **Dev container configuration** choose **Hunter Platform (SMM + Hosting)** and create the Codespace.
3. Wait 2-3 minutes. PHP 8.3, MariaDB and Hunter install automatically.
4. Open the **Ports** tab and click the globe icon next to port **8080**: the site opens.
5. The admin address, e-mail and a random password are printed in the terminal and saved in `hunter-platform/.codespace-admin.txt` (never committed).

The port is private to you. This is a development environment, not public hosting; for a public site use PHP hosting and the web installer (see README).
