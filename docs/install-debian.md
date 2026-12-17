# WatPA - Smallest Linux install: Debian 13 "trixie" netinst (about 700 MB ISO)

Same system as the other guides, on the smallest practical Linux ISO. Debian's **netinst** image is about 700 MB (Ubuntu Desktop is about 6 GB, Xubuntu about 4 GB). You choose the software during install, so the finished system is small too (about 0.4 GB RAM idle with a tiny desktop).

```
Phones / PCs --HTTPS 443--> Caddy --> WatPA (Node, 127.0.0.1:3100) --> PostgreSQL (127.0.0.1:5432)
You (remote support) --RustDesk (outbound relay, no port forwarding)--> the small desktop
```

## Why Debian, and what I did not choose

- **Debian netinst (recommended):** smallest ISO of the mainstream distros, very stable, `apt`, systemd, glibc, so Node.js, PostgreSQL, Caddy and RustDesk all install normally.
- **Alpine Linux (about 200 MB):** smaller, but it uses musl instead of glibc and OpenRC instead of systemd, and RustDesk does not ship a build for it. Not suitable for this guide.
- **Tiny Core, Puppy and similar (under 300 MB):** run from RAM or lack proper PostgreSQL and service support. Do not use them for a data server.
- The netinst ISO **downloads the rest from the internet during install**. If the machine has no internet at install time, use the full "DVD-1" image (about 4 GB) or install on another network first.

Hardware: 1 GB RAM works, 2 GB is comfortable. 20 GB disk (SSD preferred), wired Ethernet, a UPS.

## 1. What to download

| Item | Where |
|---|---|
| Debian 13 netinst ISO (amd64) | https://www.debian.org/distrib/netinst , write to USB with Rufus (DD mode) or balenaEtcher |
| Node.js 22 Linux x64 tarball (`.tar.xz`) | https://nodejs.org/en/download |
| RustDesk `.deb` (x86_64) | https://github.com/rustdesk/rustdesk/releases |
| PostgreSQL, Caddy, desktop packages | from `apt` (needs internet at install time) |
| The built WatPA folder | on a PC with internet: `npm ci && npm run build`; copy the folder with `node_modules` and `dist` (not `data/`, `.env`, `.git`) |

## 2. Install Debian

Boot the USB and choose **Install** (text installer). Important choices:
1. Language, keyboard, network (use the wired connection). Hostname `watpa`.
2. **Root password: leave empty.** Then your user (`temple`) gets `sudo` automatically.
3. Partitioning: "Guided - use entire disk", all files in one partition. No encryption on an unattended machine.
4. **Software selection** (the important screen): untick every desktop environment. Keep only **"SSH server"** and **"standard system utilities"**. This keeps the install small.
5. Install the boot loader on the disk, then reboot.

After first login (a text console), prepare the system:
```bash
sudo apt update && sudo apt full-upgrade -y
sudo apt install -y --no-install-recommends xorg xserver-xorg-input-all lightdm xfce4-session xfwm4 xfce4-panel xfdesktop4 xfce4-terminal thunar network-manager-gnome
```
That is a minimal graphical desktop (about 600 MB of packages) with **no screen locker**, which is what RustDesk unattended access needs. It uses X11, which RustDesk handles well.

### Fixed IP, no sleep, automatic login
1. **Fixed IP:** reserve an address for the PC in your router (e.g. `192.168.1.10`).
2. **No sleep:**
   ```bash
   sudo systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target
   ```
3. **Automatic login** so there is a desktop after a power cut:
   ```bash
   sudo mkdir -p /etc/lightdm/lightdm.conf.d
   printf '[Seat:*]\nautologin-user=temple\nautologin-user-timeout=0\n' | sudo tee /etc/lightdm/lightdm.conf.d/50-autologin.conf
   sudo systemctl set-default graphical.target
   sudo reboot
   ```
   After login, in a terminal: `echo $XDG_SESSION_TYPE` should print `x11`.

## 3. Install Node.js, PostgreSQL, WatPA

```bash
sudo mkdir -p /opt/node && sudo tar -xJf node-v22.*-linux-x64.tar.xz -C /opt/node --strip-components=1
sudo ln -sf /opt/node/bin/node /usr/local/bin/node && sudo ln -sf /opt/node/bin/npm /usr/local/bin/npm
node -v                                  # v22.x

sudo apt install -y postgresql           # PostgreSQL 17 on Debian 13
sudo -u postgres psql -c "CREATE ROLE watassets LOGIN PASSWORD 'STRONG_PASSWORD'" \
                      -c "CREATE DATABASE watassets OWNER watassets ENCODING 'UTF8'"

sudo useradd --system --home /opt/watpa --shell /usr/sbin/nologin watpa
sudo mkdir -p /opt/watpa && sudo cp -a /path/to/WatPA/. /opt/watpa/
sudo mkdir -p /opt/watpa/data && sudo chown -R watpa:watpa /opt/watpa
cd /opt/watpa
sudo -u watpa node node_modules/tsx/dist/cli.mjs server/setup-local.ts      # creates .env + LOCAL-ACCESS.txt
sudo -u watpa nano .env
```
Make `.env` contain (keep the generated `SEED_ADMIN_PASSWORD`):
```
PORT=3100
DATA_DIR=./data
COOKIE_SECURE=true
DATABASE_URL=postgres://watassets:STRONG_PASSWORD@127.0.0.1:5432/watassets
SEED_ADMIN_EMAIL=admin@wat.local
SEED_ADMIN_PASSWORD=<keep the generated one>
```
```bash
sudo chmod 600 /opt/watpa/.env
sudo -u watpa node node_modules/tsx/dist/cli.mjs server/seed.ts          # first temple and administrator
sudo -u watpa node node_modules/tsx/dist/cli.mjs server/index.ts         # test: "WatPA: http://127.0.0.1:3100", Ctrl+C
```
Service file `sudo nano /etc/systemd/system/watpa.service`:
```ini
[Unit]
Description=WatPA
After=network.target postgresql.service
Requires=postgresql.service

[Service]
User=watpa
WorkingDirectory=/opt/watpa
ExecStart=/usr/local/bin/node node_modules/tsx/dist/cli.mjs server/index.ts
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=full
ReadWritePaths=/opt/watpa/data

[Install]
WantedBy=multi-user.target
```
```bash
sudo systemctl daemon-reload && sudo systemctl enable --now watpa
systemctl status watpa ; journalctl -u watpa -f
```
After signing in: set the temple name (Users and roles, Temple info), delete `DEMO-` assets, create real users, delete `LOCAL-ACCESS.txt`.

## 4. HTTPS (Caddy)

```bash
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
```
`sudo nano /etc/caddy/Caddyfile`:
```
192.168.1.10 {
    tls internal
    encode gzip
    reverse_proxy 127.0.0.1:3100
}
```
Use your fixed IP. Then `sudo systemctl restart caddy`. Debian has no firewall by default; if you want one: `sudo apt install -y ufw && sudo ufw allow 443/tcp && sudo ufw allow 22/tcp && sudo ufw enable` (only if you use SSH on the LAN).

Give the certificate to every device: `sudo cp /var/lib/caddy/.local/share/caddy/pki/authorities/local/root.crt ~/watpa-root.crt`, then install and trust it on each device exactly as in **install-ubuntu.md section 4.3** (Windows, Android, iPhone, browsers). Then open `https://192.168.1.10`.

## 5. Backup and restore

Use the same scripts as the other Linux guide (`scripts/backup.sh`, `scripts/restore.sh`):
```bash
sudo apt install -y postgresql-client                 # pg_dump / pg_restore (already present with postgresql)
sudo mkdir -p /mnt/backup/watpa && sudo chown watpa:watpa /mnt/backup/watpa   # a different disk or NAS
sudo -u watpa /opt/watpa/scripts/backup.sh /mnt/backup/watpa
sudo crontab -u watpa -e        # add:  0 2 * * * /opt/watpa/scripts/backup.sh /mnt/backup/watpa >> /opt/watpa/data/backup.log 2>&1
```
Restore: `sudo systemctl stop watpa; sudo -u watpa /opt/watpa/scripts/restore.sh <backup-folder>; sudo systemctl start watpa`. Rehearse a restore once. Keep a second copy off the machine. Backups include `.env` (passwords), so keep the drive safe.

## 6. RustDesk

```bash
sudo apt install -y ./rustdesk-*-x86_64.deb
sudo systemctl enable --now rustdesk
```
In the desktop, open RustDesk, set a **permanent password**, note the ID, connect from your Windows PC. It works after every reboot because the machine auto-logs in to an X11 session with no screen lock. No port forwarding is needed (RustDesk connects outbound).

## 7. Small-machine tips

- 1 GB RAM: add swap: `sudo fallocate -l 1G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile && echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab`.
- Free disk space: `sudo apt autoremove --purge -y && sudo apt clean`.
- Updating WatPA: build on another PC, copy over `/opt/watpa` (keep `data/` and `.env`), `chown -R watpa:watpa`, `sudo systemctl restart watpa`. Back up first.
- Do not leave a browser open on the server.

## 8. Troubleshooting

| Problem | Check |
|---|---|
| Black screen / no desktop after boot | `systemctl status lightdm`; `systemctl get-default` must be `graphical.target`. |
| RustDesk cannot connect after reboot | Auto-login not working, or a screen locker was installed (remove it). |
| Certificate warning on a device | Root certificate not installed there, or the address differs from the Caddyfile. |
| Other devices cannot reach the site | `systemctl status caddy watpa`; same network, no Wi-Fi client isolation, IP unchanged. |
| `DATABASE_URL` error in the log | Check `/opt/watpa/.env`; `systemctl status postgresql`. |

*Tested here: the application on Windows. Not tested here: this Debian procedure, so do a dry run on a spare machine. Debian 13 package names (PostgreSQL 17, XFCE core) are as of this writing; if `apt` reports a different version, the commands stay the same.*
