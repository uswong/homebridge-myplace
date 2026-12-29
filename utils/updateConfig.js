// Update myplaceConfig
const { isIpAccessible } = require("./isIpAccessible");
const { devicesAutoDiscovery } = require("./devicesAutoDiscovery");
const { createMyPlaceConfig } = require("./createMyPlaceConfig");
const { readConfig } = require("./readConfig");

const net = require("net");
const isValidIp = (value) => net.isIP(value) === 4;

async function updateConfig(config, log, storagePath, pluginPath) {

  // Enforce maxAccessories: default 149 (Homebridge hard limit)
  const maxAccessories = (typeof config.maxAccessories === "number"
    && config.maxAccessories > 0 && config.maxAccessories < 150)
    ? config.maxAccessories
    : 149;

  // Ensure devices array exists
  if (!Array.isArray(config.devices)) {
    config.devices = [];
  }

  let IPs = [];
  let doDevicesAutoDiscovery = false;
  let noOfDevicesDiscovered = 0;
  const existingConfig = readConfig(storagePath, log);

  // Default ports to scan
  let portsToTry = [2025, 10211];

  // Insert custom device ports at the front
  config.devices.slice().reverse().forEach(device => {
    if (device.port) {
      portsToTry = portsToTry.filter(p => p !== device.port);
      portsToTry.unshift(device.port);
    }
  });

  // Track accessible IP addresses
  const accessibleIPs = new Set();

  // Track devices requiring discovery
  const missingDevices = [];

  // Validate existing devices
  const noOfDevices = config.devices.length;

  if (noOfDevices > 0) {
    log.warn(`🕵️  *** Validating device IP address(es)...`);
  }

  for (let i = 0; i < noOfDevices; i++) {
    const device = config.devices[i];
    const ip = device.ipAddress;
    const port = device.port || 2025;

    IPs[i] = "undefined";

    // Missing IP requires auto-discovery
    if (!ip) {
      log.warn(`⚠️  Device ${i + 1}/${noOfDevices} missing IP address.`);

      missingDevices.push(i);
      doDevicesAutoDiscovery = true;
      continue;
    }

    // Validate IP format
    if (!isValidIp(ip)) {
      log.warn(`⚠️  Device ${i + 1}/${noOfDevices} with IP ${ip}:${port} has its IP in wrong format!`);
      log.warn(`⚠️  Device ${i + 1}/${noOfDevices} will be auto-discovered.`);

      missingDevices.push(i);
      doDevicesAutoDiscovery = true;
      continue;
    }

    // Check accessibility
    let accessible = await isIpAccessible(
      `${ip}:${port}`, i, noOfDevices, log
    );

    let workingPort = port;

    // If a custom port is inaccessible, try known ports
    if (!accessible) {

      for (const knownPort of portsToTry) {
        if (Number(knownPort) === Number(port)) continue;
        log.warn(`⚠️  ...try again on PORT ${knownPort}.`);
        workingPort = knownPort;
        accessible = await isIpAccessible(
          `${ip}:${knownPort}`, i, noOfDevices, log, false
        );

        if (accessible) {
          device.port = knownPort;
          break;
        }
      }

      // If no known port works, trigger auto-discovery
      if (!accessible) {
        log.warn(`⚠️  Device ${i + 1}/${noOfDevices} inaccessible on all known ports. Triggering auto-discovery.`);

        missingDevices.push(i);
        doDevicesAutoDiscovery = true;
        continue;
      }
    }

    // Device remains inaccessible
    if (!accessible) {
      log.warn(`⚠️  Device ${i + 1}/${noOfDevices} with IP ${ip}:${port} is inaccessible!`);
      log.warn(`⚠️  Device ${i + 1}/${noOfDevices} will NOT be processed!`);
      continue;
    }

    // Accessible device
    IPs[i] = `${ip}:${workingPort}`;
    accessibleIPs.add(ip);

    log.info(`✅ Device ${i + 1}/${noOfDevices} is reachable at ${IPs[i]}!`);
  }

  // Empty configuration requires discovery
  if (noOfDevices === 0) {
    doDevicesAutoDiscovery = true;
  }

  // Auto-discovery stage
  if (doDevicesAutoDiscovery) {
    log.warn(`🔍 *** Triggering device auto-discovery...`);
    log.info("🔍  Ports to scan for devices:", portsToTry);

    const foundDevices = await devicesAutoDiscovery(
      config,
      log,
      portsToTry,
      accessibleIPs
    );
    if (foundDevices.length > 0) {

      // No existing devices: create new entries
      if (config.devices.length === 0) {

        foundDevices.slice(0, 3).forEach((found, i) => {
          config.devices.push({
            name: i === 0 ? "Aircon" : `Aircon${i + 1}`,
            ipAddress: found.ipAddress,
            port: found.port,
            extraTimers: false,
             debug: false
          });

          IPs.push(`${found.ipAddress}:${found.port}`);
          noOfDevicesDiscovered++;

          log.info(
            `✅ Device ${i + 1} auto-discovered at ${IPs[i]}`
          );
        });

      } else {

        // Fill only devices with missing IP addresses
        for (const i of missingDevices) {
          const device = config.devices[i];

          // Prefer a discovered device using the configured port
          const preferredPort = device.port || 2025;

          let index = foundDevices.findIndex(
            found => found.port === preferredPort
          );
          // Otherwise use the first available discovered device
          if (index === -1) {
            index = foundDevices.length > 0 ? 0 : -1;
          }

          if (index === -1) {
            log.warn(`⚠️  No discovered device available for Device ${i + 1}`);
            continue;
          }

          const found = foundDevices.splice(index, 1)[0];

          // Preserve existing device settings
          device.ipAddress = found.ipAddress;
          device.port = found.port;

          IPs[i] = `${found.ipAddress}:${found.port}`;
          noOfDevicesDiscovered++;

          log.info(
            `✅ Device ${i + 1} auto-discovered at ${IPs[i]}`
          );
        }
      }

      log.info(
        "Devices config:\n" + JSON.stringify(config.devices, null, 2)
      );

    } else {
      log.warn("⚠️ No new device discovered on any ports.");
    }
  }

  // Check whether any devices can be processed
  if (IPs.length === 0 || IPs.every(ip => ip === "undefined")) {

    log.warn("⚠️  No accessible devices discovered!");

    if (existingConfig) {
      log.warn(
        "⚠️  Proceeding with existing config - all cached accessories will be restored."
      );
      return existingConfig;
    }

    log.warn(
      "⚠️  Proceeding with original config - no accessories will be created."
    );

    return config;
  }

  // Run CreateMyPlaceConfig
  log.warn(`*** Running createMyPlaceConfig...`);
  try {
    const noOfDevices = IPs.length;
    const noOfDevicesProcessed = IPs.filter(ip => ip !== "undefined").length;

    const myplaceConfig = await createMyPlaceConfig(config, IPs, pluginPath, log);

    log.info(
      `✅ DONE! createMyPlaceConfig completed successfully for ` +
      `${noOfDevicesProcessed} device(s)` +
      (noOfDevicesDiscovered > 0
        ? ` (${noOfDevicesDiscovered} auto-discovered)`
        : "") +
      `!`
    );

    log.debug("Updated MyPlace config:\n" + JSON.stringify(myplaceConfig));

    // Enforce accessories limit
    if (Array.isArray(myplaceConfig.accessories) &&
        myplaceConfig.accessories.length > maxAccessories) {
      log.warn(`⚠️  Configured accessories exceed limit of ${maxAccessories}. ` +
               `Only the first ${maxAccessories} will be bridged, ` +
               `${myplaceConfig.accessories.length - maxAccessories} ignored.`);
      log.info("Note: Homebridge only allows a maximum of 149 bridged accessories per bridge.");

      myplaceConfig.accessories = myplaceConfig.accessories.slice(0, maxAccessories);
    }

    return myplaceConfig;
  } catch (err) {
    log.warn(`⚠️  ${err.message}`);
    log.warn(`⚠️  Config not updated!`);
    // check if an existing config.json is present in this.storagePath/.myplace, if so use it
    if (existingConfig) {
      log.warn(`⚠️  Proceeding with existing config — all cached accessories will be restored.`);
      return existingConfig;
    }
    log.warn(`⚠️  Proceeding with original config — no accessories will be created and cached accessories will be removed!`);
    return config;
  }

  return config; // fallback
}

module.exports = { updateConfig };
