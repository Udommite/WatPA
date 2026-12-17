# WatPA - Lightweight Linux install (Xubuntu 24.04, XFCE) for a LAN with RustDesk

Same system as the other guides, on a lighter desktop. Use this when the machine is old or small (2 to 4 GB RAM).

```
Phones / PCs --HTTPS 443--> Caddy --> WatPA (Node, 127.0.0.1:3100) --> PostgreSQL (127.0.0.1:5432)
You (remote support) --RustDesk (outbound relay, no port forwarding)--> the XFCE desktop
```

## Why Xubuntu (XFCE)

| | Ubuntu Desktop (GNOME) | **Xubuntu 24.04 (XFCE)** | Debian 12 + XFCE | Ubuntu Server |
|---|---|---|---|---|
| Idle RAM | about 1.3 GB | **about 0.6 GB** | about 0.5 GB | about 0.3 GB |
| Display system | Wayland (must switch to X11) | **X11 by default** | X11 by default | no desktop |
| RustDesk | works after setup | **works out of the box** | works | not possible (no screen) |
| Commands/packages | Ubuntu | **identical to Ubuntu** | slightly different (see end) | Ubuntu |

Recommendation: **Xubuntu 24.04 LTS.** It is Ubuntu underneath (same `apt`, same packages, supported until 2029), so every command in `install-ubuntu.md` works unchanged, but it uses about half the RAM and starts on X11, which is what RustDesk needs. Minimum: 2 GB RAM (4 GB comfortable), 40 GB SSD, wired Ethernet, a UPS.

WatPA itself runs as system services; the desktop is only for your remote support.

## 1. What to download

| Item | Where |
|---|---|
| Xubuntu 24.04 LTS ISO (use the standard one, or "Minimal" for the smallest install) | https://xubuntu.org/download , write to USB with Rufus or balenaEtcher |
| Node.js 22 Linux x64 tarball (`.tar.xz`) | https://nodejs.org/en/download |
| RustDesk `.deb` (x86_64) | https://github.com/rustdesk/rustdesk/releases |
| PostgreSQL 16, Caddy | from `apt` during install (see below) |
| The built WatPA folder | on a PC with internet: `npm ci && npm run build`; copy the folder with `node_modules` and `dist` (not `data/`, `.env`, `.git`) |

## 2. Install and prepare the system

1. Install Xubuntu (Normal or Minimal), user name `temple` (use your own and substitute below). Do not use disk encryption on an unattended machine.
2. `sudo apt update && sudo apt full-upgrade -y`
3. **Fixed IP:** reserve an address for the PC in the router (e.g. `192.168.1.10`).
4. **No sleep and no screen lock** (a locked screen blocks RustDesk unattended access):
   ```bash
   sudo systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target
   sudo apt remove -y xfce4-screensaver light-locker 2>/dev/null
   xfconf-query -c xfce4-power-manager -p /xfce4-power-manager/dpms-enabled -s false --create -t bool
   ```
5. **Automatic login** (LightDM) so there is a desktop after a reboot or power cut:
   ```bash
   sudo mkdir -p /etc/lightdm/lightdm.conf.d
   printf '[Seat:*]\nautologin-user=temple\nautologin-user-timeout=0\n' | sudo tee /etc/lightdm/lightdm.conf.d/50-autologin.conf
   sudo reboot
   ```
   After login `echo $XDG_SESSION_TYPE` should print `x11`. No Wayland setting is needed on XFCE.

## 3. Install Node.js, PostgreSQL, WatPA

Run exactly the commands of **install-ubuntu.md sections 3.1 to 3.4** (Node tarball to `/opt/node`, `apt install postgresql` and create the `watassets` role and database, copy WatPA to `/opt/watpa` as user `watpa`, write `.env`, run `seed.ts`, create the `watpa.service` systemd unit). They are identical on Xubuntu.

Short version:
```bash
sudo mkdir -p /opt/node && sudo tar -xJf node-v22.*-linux-x64.tar.xz -C /opt/node --strip-components=1
sudo ln -sf /opt/node/bin/node /usr/local/bin/node && sudo ln -sf /opt/node/bin/npm /usr/local/bin/npm
sudo apt install -y postgresql
sudo -u postgres psql -c "CREATE ROLE watassets LOGIN PASSWORD 'STRONG_PASSWORD'" -c "CREATE DATABASE watassets OWNER watassets ENCODING 'UTF8'"
sudo useradd --system --home /opt/watpa --shell /usr/sbin/nologin watpa
sudo mkdir -p /opt/watpa && sudo cp -a /path/to/WatPA/. /opt/watpa/ && sudo chown -R watpa:watpa /opt/watpa
cd /opt/watpa && sudo -u watpa node node_modules/tsx/dist/cli.mjs server/setup-local.ts
```
Then edit `/opt/watpa/.env` (`COOKIE_SECURE=true`, `DATABASE_URL=postgres://watassets:STRONG_PASSWORD@127.0.0.1:5432/watassets`), run `seed.ts`, and create `/etc/systemd/system/watpa.service` as in install-ubuntu.md 3.4, then `sudo systemctl enable --now watpa`.

## 4. HTTPS (Caddy), certificates, backup

Follow **install-ubuntu.md sections 4 and 5** unchanged: install Caddy from its apt repository, `Caddyfile` with your fixed IP and `tls internal`, `sudo ufw allow 443/tcp`, copy `/var/lib/caddy/.local/share/caddy/pki/authorities/local/root.crt` to every device and trust it, and schedule `scripts/backup.sh` with cron.

## 5. RustDesk

```bash
sudo apt install -y ./rustdesk-*-x86_64.deb
sudo systemctl enable --now rustdesk
```
Open RustDesk once, set a **permanent password**, note the ID, and connect from your Windows PC. Because XFCE already runs X11 with automatic login and no lock screen, unattended access works after every reboot. Use a terminal on that desktop for `systemctl status watpa`, `journalctl -u watpa -f`.

## 6. Tips for small machines

- Check memory use: `free -h` (WatPA plus PostgreSQL need about 400 to 600 MB). Add swap if RAM is 2 GB: `sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile && echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab`.
- Do not leave a browser open on the server; use it only for the first test.
- Prefer an SSD. A failing hard disk is the most common cause of data loss; keep the nightly backup on another drive.

## 7. If you prefer Debian 12 (XFCE)

Even lighter, but a few commands differ:
- Install "Debian 12 (bookworm)" with the XFCE desktop task. Add your user to sudo if needed: `su -c "usermod -aG sudo temple"`.
- PostgreSQL is **15** (`apt install postgresql`), the commands are the same.
- Autologin: the same LightDM file as above. Network: use NetworkManager or a router reservation for the fixed IP.
- Node tarball, Caddy apt repository, RustDesk `.deb`, `watpa.service`, backup scripts: unchanged.

*Tested here: the application on Windows. Not tested here: this Linux procedure; try it on a spare machine first.*
