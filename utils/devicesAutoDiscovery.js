// devices auto-discovery
const { scanDevicesWithOpenPort } = require("./scanDevicesWithOpenPort");
const chalk = require("chalk");

async function devicesAutoDiscovery(config, log, portsToTry, excludedIPs = new Set()) {
  const foundDevices = [];
  const excluded = new Set(excludedIPs);

  for (const port of [...portsToTry]) {
    log.info(chalk.green(`🔍 Scanning for devices with port ${port} open...`));

    try {
      const { AAIP1, AAIP2, AAIP3 } =
        await scanDevicesWithOpenPort(port, excluded);

      const discoveredIPs = [AAIP1, AAIP2, AAIP3].filter(Boolean);

      for (const ip of discoveredIPs) {
        if (!excluded.has(ip)) {
          foundDevices.push({
            ipAddress: ip,
            port
          });

          // Prevent rediscovering the same IP on another port
          excluded.add(ip);
        }
      }

      if (discoveredIPs.length > 0) {
        log.info(`✅ Found ${discoveredIPs.length} device(s) on port ${port}`);
      } else {
        log.warn(`⚠️ No new devices discovered on port ${port}, trying next...`);
      }

    } catch (err) {
      log.error(`❌ Scan failed on port ${port}: ${err.message}`);
    }
  }

  return foundDevices;
}

module.exports = { devicesAutoDiscovery };
