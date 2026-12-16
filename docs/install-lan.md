# WatPA - Install on one Windows PC, LAN only (no internet)

Goal: one Windows PC in the temple office runs WatPA. Other PCs, tablets and phones on the same Wi-Fi/LAN open it in a browser over HTTPS. The server PC never needs internet after install.

```
Phones / PCs  --HTTPS 443-->  Caddy  -->  WatPA (Node, 127.0.0.1:3100)  -->  PostgreSQL (127.0.0.1:5432)
                                                                 \--> files in data\objects
```

Why HTTPS: browsers only allow the encrypted offline vault and the installable app (PWA) on HTTPS (or localhost). Plain `http://192.168.x.x` will not log in. Caddy creates its own private certificate, so no internet or paid certificate is needed.

---

## 1. What to download (do this once, on a PC with internet)

Download everything onto a USB drive, then copy it to the server PC. Use **Windows 64-bit (x64)** versions.

| # | Item | Where | Notes |
|---|------|-------|-------|
| 1 | **Node.js 22 LTS** (Windows Installer .msi, x64) | https://nodejs.org | Version 22 or newer. |
| 2 | **PostgreSQL 17** (Windows x86-64 installer) | https://www.enterprisedb.com/downloads/postgres-postgresql-downloads | Installs as an auto-start Windows service. Uncheck Stack Builder at the end. |
| 3 | **Caddy** (Windows amd64 .zip) | https://caddyserver.com/download or https://github.com/caddyserver/caddy/releases | One `caddy.exe`, used for HTTPS. |
| 4 | **NSSM** (zip) | https://nssm.cc/download | Runs Node and Caddy as Windows services. If the site is down, WinSW (https://github.com/winsw/winsw/releases) does the same job. |
| 5 | **The WatPA project folder, already built** | see below | Must include `node_modules` and `dist`. |
| 6 | A modern browser on the clients | Chrome or Edge, current version | Needed on every device. |

Prepare item 5 on the internet PC:

```powershell
cd C:\path\to\WatPA
npm ci
npm run build          # creates dist\ (type-check + production build)
```

Then copy the **whole folder** (including `node_modules\` and `dist\`, but without `data\`, `.env`, `.git\`) to the server PC, for example to `C:\WatPA`. All fonts (Noto Sans Thai, TH Sarabun) are inside the project; nothing is loaded from the internet.

Put these on the USB drive too: the Node and PostgreSQL installers, `caddy.exe`, `nssm.exe`, and the WatPA folder.

---

## 2. Prepare the server PC

1. **Fixed IP address.** Give the PC a fixed LAN IP (router DHCP reservation is easiest), e.g. `192.168.1.10`. Write it down.
2. **Network profile = Private** (Settings, Network, Wi-Fi/Ethernet properties).
3. **Never sleep:** Settings, System, Power: sleep = Never. Disk = never turn off.
4. **Windows Update:** set Active hours to the temple's working hours, so it does not reboot in the middle of the day. Services in this guide start by themselves after a reboot, with nobody logged in.
5. **Strongly recommended:** a UPS (power-cut protection). PostgreSQL can be damaged by sudden power loss.

---

## 3. Install the software

Run PowerShell **as Administrator** for everything below.

### 3.1 Node.js
Run the Node installer, accept defaults. Check:
```powershell
node -v      # v22.x or newer
```

### 3.2 PostgreSQL 17
1. Run the installer. Install location default, components: PostgreSQL Server + Command Line Tools. Data directory default. Port **5432**.
2. It asks for a password for the `postgres` superuser: choose one and **write it down in a safe place**.
3. Finish (skip Stack Builder).
4. Create the WatPA role and database (replace `STRONG_PASSWORD` with a new long password, letters and digits only):
```powershell
$env:PGPASSWORD = "<the postgres password>"
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -h 127.0.0.1 -U postgres -c "CREATE ROLE watassets LOGIN PASSWORD 'STRONG_PASSWORD'" -c "CREATE DATABASE watassets OWNER watassets ENCODING 'UTF8'"
```
The service is named `postgresql-x64-17` and starts automatically at boot.

### 3.3 WatPA files and settings
```powershell
cd C:\WatPA
npm run setup:local     # creates .env (random admin password) and LOCAL-ACCESS.txt
notepad .env
```
Edit `.env` so it contains (keep the generated `SEED_ADMIN_PASSWORD` line):
```
PORT=3100
DATA_DIR=./data
COOKIE_SECURE=true
DATABASE_URL=postgres://watassets:STRONG_PASSWORD@127.0.0.1:5432/watassets
SEED_ADMIN_EMAIL=admin@wat.local
SEED_ADMIN_PASSWORD=<keep the generated one>
```
Keep `HOST` unset: WatPA then listens on 127.0.0.1 only, and Caddy is the only door to the LAN.

Create the first temple and administrator (safe to run again):
```powershell
npm run seed
```
The administrator's email and password are in `.env` / `LOCAL-ACCESS.txt`. Sign in, then change the temple name under Users and roles, tab "Temple info", and delete any `DEMO-` sample assets. Create real users with their own passwords. Afterwards delete `LOCAL-ACCESS.txt`.

Test by hand once:
```powershell
node node_modules\tsx\dist\cli.mjs server\index.ts
# should print: WatPA: http://127.0.0.1:3100       (stop with Ctrl+C)
```

### 3.4 WatPA as a Windows service (NSSM)
Copy `nssm.exe` (win64 folder) to `C:\Tools\nssm.exe`, then:
```powershell
C:\Tools\nssm.exe install WatPA "C:\Program Files\nodejs\node.exe" "node_modules\tsx\dist\cli.mjs server\index.ts"
C:\Tools\nssm.exe set WatPA AppDirectory C:\WatPA
C:\Tools\nssm.exe set WatPA DependOnService postgresql-x64-17
C:\Tools\nssm.exe set WatPA Start SERVICE_AUTO_START
C:\Tools\nssm.exe set WatPA AppStdout C:\WatPA\data\service.log
C:\Tools\nssm.exe set WatPA AppStderr C:\WatPA\data\service.log
C:\Tools\nssm.exe set WatPA AppRotateFiles 1
C:\Tools\nssm.exe start WatPA
```

### 3.5 HTTPS with Caddy
```powershell
mkdir C:\caddy
copy <usb>\caddy.exe C:\caddy\caddy.exe
copy C:\WatPA\scripts\Caddyfile.example C:\caddy\Caddyfile
notepad C:\caddy\Caddyfile
```
In the Caddyfile replace `wat.local` with the **server IP**, e.g. `192.168.1.10` (works on every device with no DNS setup). If your router can give the server a name such as `wat.lan`, you may use that instead.

Run Caddy as a service and open the firewall for HTTPS only:
```powershell
C:\Tools\nssm.exe install Caddy C:\caddy\caddy.exe "run --config C:\caddy\Caddyfile"
C:\Tools\nssm.exe set Caddy AppDirectory C:\caddy
C:\Tools\nssm.exe set Caddy Start SERVICE_AUTO_START
C:\Tools\nssm.exe set Caddy DependOnService WatPA
C:\Tools\nssm.exe start Caddy
New-NetFirewallRule -DisplayName "WatPA HTTPS" -Direction Inbound -Protocol TCP -LocalPort 443 -Action Allow -Profile Private
```
Do **not** open ports 3100 or 5432 to the LAN.

Caddy's private certificate authority file will be at:
`C:\Windows\System32\config\systemprofile\AppData\Roaming\Caddy\pki\authorities\local\root.crt`
Copy it to the USB drive as `watpa-root.crt` (start Caddy once first so it exists).

---

## 4. Trust the certificate on every device (once per device)

Without this the browser shows a security warning, and the offline/PWA features will not work.

- **Windows PC:** double-click `watpa-root.crt`, Install Certificate, Local Machine, "Place all certificates in the following store", Trusted Root Certification Authorities. Restart the browser.
- **Android:** Settings, Security (or Privacy), More security settings, Encryption and credentials, Install a certificate, **CA certificate**, choose the file. (Menu names differ by phone.)
- **iPhone/iPad:** open the file, install the profile in Settings, then Settings, General, About, Certificate Trust Settings, switch on full trust for it.

Then open **https://192.168.1.10** (your server IP) in the browser. Use "Install app" / "Add to Home screen" for the app-like experience. Sign in once while connected so the offline vault is created.

---

## 5. Daily operation

- **Start/stop:** it starts by itself at boot. Manual: `nssm restart WatPA`, `nssm restart Caddy`.
- **Logs:** `C:\WatPA\data\service.log`.
- **Check from another PC:** https://SERVER-IP should show the WatPA sign-in page.
- **Update WatPA later:** on the internet PC build the new version, copy it over the old folder (keep `data\` and `.env`), then `nssm restart WatPA`. New database changes apply automatically at start.

## 6. Backup and restore (do not skip)

Backup folder on a **different disk** (USB or NAS), e.g. `D:\WatPA-Backups`:
```powershell
powershell -ExecutionPolicy Bypass -File C:\WatPA\scripts\backup.ps1 -To D:\WatPA-Backups
```
This saves the database, the uploaded photos/PDFs, and `.env`, and keeps the newest 30. Note: backups contain `.env` (passwords) so store the drive safely.

Schedule it every night (Task Scheduler, as SYSTEM or the admin account):
```powershell
$a = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-ExecutionPolicy Bypass -File C:\WatPA\scripts\backup.ps1 -To D:\WatPA-Backups"
Register-ScheduledTask -TaskName "WatPA backup" -Trigger (New-ScheduledTaskTrigger -Daily -At 2am) -Action $a -User "SYSTEM" -RunLevel Highest
```
Keep a second copy off the PC (a drive that is taken home weekly).

**Restore** (to a new or repaired PC): install steps 3.1 to 3.4 but skip `npm run seed`, then
```powershell
nssm stop WatPA
powershell -ExecutionPolicy Bypass -File C:\WatPA\scripts\restore.ps1 -From D:\WatPA-Backups\2026-12-16_0200
nssm start WatPA
```
Test a restore once on a spare PC before you rely on it. Pending edits that are still on a user's phone/PC (not yet synced) are not in the backup; they upload when that device next connects.

## 7. Security checklist

- Strong, unique passwords (12+ characters is enforced). Disable accounts of people who leave: Users and roles, edit user, uncheck active.
- `.env`, `LOCAL-ACCESS.txt`, and `data\` must never be shared or put on the LAN as a shared folder.
- Only port 443 is open. Keep the Windows firewall on, and the PC itself locked/physical access limited.
- Turn on BitLocker for the disk if the PC could be stolen.

## 8. Troubleshooting

| Problem | Check |
|---|---|
| Browser shows a certificate warning | The root certificate is not installed on that device (section 4), or the address typed differs from the one in the Caddyfile. |
| Cannot reach the site from another device | Server IP changed; Caddy not running (`nssm status Caddy`); firewall rule; both on the same network/VLAN; "client isolation" disabled on the Wi-Fi router. |
| "ต้องตั้งค่า DATABASE_URL" in the log | `.env` missing or wrong `DATABASE_URL`; PostgreSQL service not running. |
| Sign-in works on the server PC but not on phones | Phones do not trust the certificate yet, or `COOKIE_SECURE=true` but the page is opened over plain http. |
| Logged out after editing a user | Expected: changing a user's role or password ends their sessions. |

---

*Tested here: the build, the test-suite and running the server on Windows. Not tested here: the NSSM services, Caddy certificate steps and the phone certificate installs; follow section 3 to 4 on a spare PC first and adjust if a menu name differs.*
