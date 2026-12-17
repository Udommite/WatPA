# WatPA - Install on one Ubuntu PC (LAN, remote support with RustDesk)

Same design as the Windows guide: one Ubuntu machine runs WatPA, devices on the LAN open it over HTTPS.

```
Phones / PCs --HTTPS 443--> Caddy --> WatPA (Node, 127.0.0.1:3100) --> PostgreSQL (127.0.0.1:5432)
                                                            \--> files in /opt/watpa/data/objects
You (remote support) ----RustDesk (outbound relay, no port forwarding)----> the Ubuntu desktop
```

## 0. Decisions

**Ubuntu Desktop or Server?**
Use **Ubuntu Desktop 24.04 LTS** if you want to keep using RustDesk the way you do on Windows. RustDesk shows the screen, so it needs a desktop. WatPA itself does not care: it runs as system services (no login, no window needed), so the GUI is only for you.
Ubuntu Server 24.04 LTS uses less RAM and is a bit more robust, but you would manage it with SSH instead of RustDesk, and SSH needs a port or VPN you said is hard to get. For this site: **Desktop + RustDesk**.

**RustDesk on Ubuntu: the three things to get right**
1. **Use X11, not Wayland.** Remote control and unattended access are unreliable on Wayland (section 2.5).
2. **Turn on automatic login**, so there is a desktop session to connect to after a reboot or power cut (section 2.5).
3. **Install RustDesk as a service with a permanent password** (section 6).

**Port forwarding:** not needed. RustDesk connects *outbound* through its relay servers (or hole-punches). WatPA's own traffic is LAN-only. If the site has no internet at all later, run your own RustDesk relay (`rustdesk-server`) on another reachable machine, or visit in person.

**Hardware:** 4 GB RAM minimum (8 GB comfortable with the desktop), 64 GB+ SSD, wired Ethernet, and a UPS.

---

## 1. What to download

If the machine has internet during install (it does now for RustDesk), `apt` and the downloads below are enough. For a fully offline machine, download on another PC and copy by USB.

| Item | How |
|---|---|
| Ubuntu Desktop 24.04 LTS ISO | https://ubuntu.com/download/desktop , write to USB with Rufus or balenaEtcher |
| Node.js 22 (Linux x64 tarball, `.tar.xz`) | https://nodejs.org/en/download , choose Linux Binaries (x64) |
| PostgreSQL 16 | `apt install postgresql` (Ubuntu 24.04 ships 16) |
| Caddy | `apt` (see 4.2) or the `.deb` / binary from https://github.com/caddyserver/caddy/releases |
| RustDesk (`.deb`, x86_64) | https://github.com/rustdesk/rustdesk/releases |
| The WatPA project folder, built | on a PC with internet: `npm ci && npm run build`, copy the folder including `node_modules` and `dist` (not `data/`, `.env`, `.git`) |

Offline installs: on any Ubuntu 24.04 machine with internet, `apt-get install --download-only postgresql caddy` puts the `.deb` files in `/var/cache/apt/archives/`; copy and install them with `sudo dpkg -i *.deb`.

---

## 2. Install and prepare Ubuntu

1. Install Ubuntu Desktop 24.04, "Normal installation", create a user (example name below: `temple`). Use full-disk encryption only if someone is present to type the passphrase after every reboot; for an unattended machine do not.
2. Update: `sudo apt update && sudo apt full-upgrade -y` (if online).
3. **Fixed IP.** Easiest: give the PC a fixed address in the router (DHCP reservation), e.g. `192.168.1.10`. Write it down.
4. **Disable sleep**:
   ```bash
   sudo systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target
   gsettings set org.gnome.settings-daemon.plugins.power sleep-inactive-ac-type 'nothing'
   ```
5. **Automatic login and X11** (for RustDesk): edit `/etc/gdm3/custom.conf` and set under `[daemon]`:
   ```
   WaylandEnable=false
   AutomaticLoginEnable=true
   AutomaticLogin=temple
   ```
   then `sudo reboot`. After login, check: `echo $XDG_SESSION_TYPE` shows `x11`.
6. **Automatic updates, reboot time:** `sudo dpkg-reconfigure unattended-upgrades`; to avoid surprise reboots keep `Automatic-Reboot "false"` (default) and reboot yourself monthly.

---

## 3. Install Node.js, PostgreSQL, WatPA

### 3.1 Node.js 22
```bash
sudo mkdir -p /opt/node && sudo tar -xJf node-v22.*-linux-x64.tar.xz -C /opt/node --strip-components=1
sudo ln -sf /opt/node/bin/node /usr/local/bin/node
sudo ln -sf /opt/node/bin/npm /usr/local/bin/npm
node -v        # v22.x
```

### 3.2 PostgreSQL
```bash
sudo apt install -y postgresql
sudo -u postgres psql -c "CREATE ROLE watassets LOGIN PASSWORD 'STRONG_PASSWORD'" \
                      -c "CREATE DATABASE watassets OWNER watassets ENCODING 'UTF8'"
```
Use a long password (letters and digits). PostgreSQL listens only on localhost by default and starts at boot.

### 3.3 WatPA
```bash
sudo useradd --system --home /opt/watpa --shell /usr/sbin/nologin watpa
sudo mkdir -p /opt/watpa
sudo cp -a /path/to/WatPA/. /opt/watpa/          # folder with node_modules and dist
sudo chown -R watpa:watpa /opt/watpa
cd /opt/watpa
sudo -u watpa node node_modules/tsx/dist/cli.mjs server/setup-local.ts     # creates .env + LOCAL-ACCESS.txt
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
Create the first temple and administrator (safe to repeat) and test once:
```bash
sudo -u watpa node node_modules/tsx/dist/cli.mjs server/seed.ts
sudo -u watpa node node_modules/tsx/dist/cli.mjs server/index.ts      # prints: WatPA: http://127.0.0.1:3100 (Ctrl+C)
sudo chmod 600 /opt/watpa/.env
```
Sign in later, set the temple name (Users and roles, Temple info tab), delete the `DEMO-` assets, create real users, then delete `LOCAL-ACCESS.txt`.

### 3.4 Run WatPA as a service
`sudo nano /etc/systemd/system/watpa.service`:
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
sudo mkdir -p /opt/watpa/data && sudo chown watpa:watpa /opt/watpa/data
sudo systemctl daemon-reload
sudo systemctl enable --now watpa
systemctl status watpa           # active (running)
journalctl -u watpa -f           # logs
```

---

## 4. HTTPS with Caddy (browsers need HTTPS for offline mode and the installable app)

### 4.1 Install
```bash
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
```
(Or install the `.deb` from the GitHub releases page with `sudo dpkg -i`.)

### 4.2 Configure
`sudo nano /etc/caddy/Caddyfile`:
```
192.168.1.10 {
    tls internal
    encode gzip
    reverse_proxy 127.0.0.1:3100
}
```
Use your server's fixed IP (or a name your router resolves). Then:
```bash
sudo systemctl restart caddy
sudo ufw allow 443/tcp          # if ufw is on: sudo ufw enable
```
Keep ports 3100 and 5432 closed to the LAN (they listen on localhost only).

### 4.3 Certificate for client devices
Copy Caddy's private root certificate to a USB drive:
```bash
sudo cp /var/lib/caddy/.local/share/caddy/pki/authorities/local/root.crt ~/watpa-root.crt
```
Install it once on every device (same as the Windows guide, section 4):
- **Windows:** double-click, Install Certificate, Local Machine, Trusted Root Certification Authorities.
- **Android:** Settings, Security, Install a certificate, CA certificate. **iPhone:** install the profile, then Settings, General, About, Certificate Trust Settings.
- **Ubuntu (Chrome/Chromium):** Settings, Privacy and security, Security, Manage certificates, Authorities, Import. Firefox: Settings, Privacy, View Certificates, Authorities, Import.

Then open `https://192.168.1.10`, sign in once while connected, and use "Install app".

---

## 5. Backup and restore

```bash
sudo mkdir -p /mnt/backup/watpa && sudo chown watpa:watpa /mnt/backup/watpa   # use a separate disk or NAS mount
sudo -u watpa /opt/watpa/scripts/backup.sh /mnt/backup/watpa
```
It saves the database, the photos/PDFs and `.env` (keep the drive safe: `.env` holds passwords) and keeps the newest 30. Schedule nightly: `sudo crontab -u watpa -e` and add
```
0 2 * * * /opt/watpa/scripts/backup.sh /mnt/backup/watpa >> /opt/watpa/data/backup.log 2>&1
```
Keep a second copy off the machine (a drive taken home weekly).

Restore (new or repaired machine): install sections 3.1 to 3.4 but skip `seed.ts`, then
```bash
sudo systemctl stop watpa
sudo -u watpa /opt/watpa/scripts/restore.sh /mnt/backup/watpa/2026-12-16_0200
sudo systemctl start watpa
```
Rehearse a restore once on a spare machine. Edits still waiting on a phone or PC that has not synced are not in the backup; they upload when that device reconnects.

---

## 6. RustDesk for remote support

```bash
sudo apt install -y ./rustdesk-*-x86_64.deb
sudo systemctl enable --now rustdesk      # runs the background service
```
Open RustDesk on the machine: note the **ID**, set a **permanent password** (Settings, Security), and enable "Enable service". From your Windows PC enter that ID. Checks:
- It must be in an **X11** session (section 2.5), and **automatic login** must be on, otherwise after a reboot nobody is logged in and you cannot connect until someone types the password.
- Keep the machine's firewall on; RustDesk needs no inbound port.
- You manage WatPA from the RustDesk desktop with a terminal: `systemctl status watpa`, `journalctl -u watpa -f`.

---

## 7. Updating WatPA

On a PC with internet: update the code, `npm ci && npm run build`, copy over `/opt/watpa` (keep `data/` and `.env`), `sudo chown -R watpa:watpa /opt/watpa`, `sudo systemctl restart watpa`. Database changes apply automatically on start. Take a backup first.

## 8. Troubleshooting

| Problem | Check |
|---|---|
| Browser warns about the certificate | Root certificate not installed on that device, or the address differs from the one in the Caddyfile. |
| Site not reachable from other devices | `systemctl status caddy watpa`; `sudo ufw status`; same network, no Wi-Fi client isolation; server IP unchanged. |
| `DATABASE_URL` error in `journalctl -u watpa` | Wrong value in `/opt/watpa/.env`; `systemctl status postgresql`. |
| RustDesk shows a black screen or cannot connect after reboot | Not on X11, or automatic login is off (section 2.5). |
| Sign-in works on the server but not on phones | The phone does not trust the certificate yet. |

*Tested here: the application, tests and build on Windows. Not tested here: this Ubuntu procedure, Caddy, systemd and RustDesk. Do a dry run on a spare machine and adjust any command that differs on your Ubuntu version.*
