### Homebridge-myplace - An independent plugin for Homebridge bringing Advantage Air MyPlace system, its smaller siblings (E-zone, MyAir, MyAir4, etc) and its cousins (e.g. Fujitsu AnywAir) to Homekit

### v2.5.0 - 29 December 2026

**1. Bug Fixes**
- **Flexible PORT Number Support:** Fixed an issue that restricted device PORT numbers to four digits. Any valid PORT number is now supported.
- **pluginConfig Error:** Fixed the `"$ is undefined"` error when invoking `pluginConfig`.

**2. Enhanced Device Auto-Discovery**
- Improved the auto-discovery mechanism. Device discovery is now triggered only for devices that are inaccessible, avoiding unnecessary discovery scans.

**3. System Improvements**
- Reduced the cache refresh interval from **120 seconds to 60 seconds**, improving the responsiveness of device status updates.
- Dramatically accelerated initial polling after Homebridge restarts.
- Improved polling distribution and eliminated request clustering.
- Enhanced cache synchronization and reduced unnecessary AdvantageAir API requests.
- Optimized performance for systems with large numbers of accessories.
