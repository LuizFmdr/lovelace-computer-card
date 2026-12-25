# Computer Card for Home Assistant

One card for each of your computers: CPU, GPU, RAM and temperatures now, and their history for the last 24 hours. The repository also has the setup that brings the values from Windows, macOS and Unraid into Home Assistant.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="images/desktop-light.png">
  <img src="images/desktop-dark.png" alt="Three cards side by side for a Windows PC, a Mac and an Unraid server. Each shows CPU, GPU and RAM values, a usage chart, a temperature chart and extra values such as power and free disk space.">
</picture>

The card fits phones, follows your theme and says when a computer is offline. Tap a value to open the sensor.

<img src="images/phone.png" width="300" alt="The card of the Windows PC on a phone.">

## Install the card

**With HACS:**

1. In HACS, open the menu with the three dots and select **Custom repositories**.
2. Add `https://github.com/LuizFmdr/lovelace-computer-card` with the type **Dashboard**.
3. Download **Computer Card** and reload the browser.

**Without HACS:** copy `computer-card.js` to `/config/www/`. Then add `/local/computer-card.js?v=1` as a dashboard resource of the type **JavaScript module**. Raise the number after each update, or the browser keeps the old file.

The card is tested with Home Assistant 2026.12.

## Configure the card

```yaml
type: custom:computer-card
title: Desktop
subtitle: Ryzen 7 · RTX 4080
icon: mdi:microsoft-windows
hours_to_show: 24
cpu:
  usage: sensor.desktop_cpu_load
  temperature: sensor.desktop_cpu_temperature
gpu:
  usage: sensor.desktop_gpu_load
  temperature: sensor.desktop_gpu_temperature
ram:
  usage: sensor.desktop_ram_load
  detail: sensor.desktop_ram_used
info:
  - name: GPU power
    entity: sensor.desktop_gpu_power
```

| Option | Required | Meaning |
| --- | --- | --- |
| `title` | Yes | Name of the computer |
| `cpu.usage` | Yes | CPU usage in percent. The card says "Offline" when this sensor is unavailable. |
| `gpu.usage`, `ram.usage` | No | GPU and RAM usage in percent. Without the sensor, the card leaves out that tile. |
| `cpu.temperature`, `gpu.temperature`, `ram.temperature` | No | Shown under the usage and in the temperature chart |
| `cpu.detail`, `gpu.detail`, `ram.detail` | No | Any sensor to show under the usage when there is no temperature |
| `info` | No | List of extra values, each with `name` and `entity` |
| `subtitle`, `icon` | No | Text and icon in the header |
| `hours_to_show` | No | Length of the history, 24 by default |

[examples/dashboard.yaml](examples/dashboard.yaml) is a full dashboard with three computers. The card has no visual editor yet.

## Get the values from your computers

The card works with any sensors. If you have none yet, use these tools:

| System | Tool | In Home Assistant |
| --- | --- | --- |
| [Windows](#windows) | [LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) | [LibreHardwareMonitor integration](https://www.home-assistant.io/integrations/libre_hardware_monitor) |
| [macOS on Apple Silicon](#macos) | [macmon](https://github.com/vladkens/macmon) | [macmon.yaml](agents/macos/macmon.yaml) |
| [Unraid](#unraid) and other Linux servers | [Glances](https://github.com/nicolargo/glances) | [Glances integration](https://www.home-assistant.io/integrations/glances) |

LibreHardwareMonitor and Glances can add hundreds of sensors that change every few seconds. Disable the ones that you do not use, because they fill the database of Home Assistant.

### Windows

Read [install.ps1](agents/windows/install.ps1) before you run it. It does this:

- It installs LibreHardwareMonitor with `winget`, together with PawnIO, a signed kernel driver that reads the CPU temperature. It accepts their licenses for you.
- It starts LibreHardwareMonitor as administrator each time you log on.
- It turns on the web server of LibreHardwareMonitor with a login, and lets only Home Assistant through the firewall.

1. Put a new password of at least 16 characters in a text file. Do not use this password anywhere else, because the installer saves it as plain text in the program folder, where every user of the PC can read it.
2. Run this in PowerShell as administrator, with the IP address of your Home Assistant:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\agents\windows\install.ps1 -HomeAssistantIp 192.168.1.10 -PasswordFile C:\path\to\password.txt
   ```

3. In Home Assistant, add the **LibreHardwareMonitor** integration with the IP address of the PC, port `8085`, the user `homeassistant` and the password.

Some anti-cheat programs block hardware drivers. PawnIO is not tested with them.

To remove everything, run this as administrator:

```powershell
Get-Process LibreHardwareMonitor -ErrorAction SilentlyContinue | Stop-Process -Force
Unregister-ScheduledTask LibreHardwareMonitor -Confirm:$false
Remove-NetFirewallRule -DisplayName 'LibreHardwareMonitor (Home Assistant)'
winget uninstall --id LibreHardwareMonitor.LibreHardwareMonitor --exact
winget uninstall --id namazso.PawnIO --exact
```

Keep PawnIO if another program, such as a fan controller, uses it.

### macOS

macmon has no login. Everyone on your network can read its values.

1. Install macmon and start it as a service. It then runs while you are logged in to the Mac.

   ```sh
   brew install macmon
   macmon serve -i 5000 --install --agent
   ```

2. Copy [macmon.yaml](agents/macos/macmon.yaml) to `/config/packages/` in Home Assistant and replace `MAC_IP` with the IP address of the Mac.
3. Turn on [packages](https://www.home-assistant.io/docs/configuration/packages/) in `configuration.yaml`:

   ```yaml
   homeassistant:
     packages: !include_dir_named packages
   ```

4. Restart Home Assistant.

To remove the service, run `macmon serve --uninstall` and `brew uninstall macmon`.

### Unraid

Glances has no login in this setup. Everyone on your network can read its values. The template leaves out the plugins that show processes and containers.

1. Copy [my-Glances.xml](agents/unraid/my-Glances.xml) to `/boot/config/plugins/dockerMan/templates-user/` and [glances.conf](agents/unraid/glances.conf) to `/mnt/user/appdata/glances/`.
2. In both files, replace `SERVER_IP` with the IP address of the server.
3. On the **Docker** page of Unraid, select **Add Container** and choose the **Glances** template.
4. In Home Assistant, add the **Glances** integration with the IP address of the server and port `61208`.

The template is for a server with an NVIDIA graphics card and the NVIDIA driver plugin. Without them, remove `--runtime=nvidia` from the extra parameters and delete the two NVIDIA variables. If your server has no pool called `cache`, delete the **Cache pool** path and remove `/mnt/cache` from `glances.conf`.

Keep the `quicklook` plugin on, because Home Assistant reads the CPU usage from it.

For another Linux server, follow the [Glances installation guide](https://github.com/nicolargo/glances#installation) and start it with `glances -w`.

## Contribute

Fixes, ideas and setups for other systems are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to test the card without Home Assistant. For security problems, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
