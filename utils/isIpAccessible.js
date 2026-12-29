const net = require("net");

// Simple port check (returns true/false)
function isPortReachable( ip ) {
  return new Promise((resolve) => {
    const socket = new net.Socket();

    socket.setTimeout(1000);

    socket.on("connect", () => {
      socket.destroy();
      resolve(true);
    });

    socket.on("timeout", () => {
      socket.destroy();
      resolve(false);
    });

    socket.on("error", () => {
      resolve(false);
    });

    const [ipStr, portStr] = ip.split(":");
    const port = Number(portStr);

    socket.connect(port, ipStr);
  });
}

// Check IP accessibility, optionally retry up to 5 times
async function isIpAccessible(ip, i, noOfDevices, log, retry = true) {

  const maxAttempts = retry ? 6 : 1;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {

    const reachable = await isPortReachable(ip);

    if (reachable) {
      return true;
    }

    if (attempt === maxAttempts - 1) {
      if (retry) {
        log.warn(`⚠️  All 5 retry attempts on Device ${i + 1}/${noOfDevices} with IP ${ip} failed!`);
      } else {
        log.warn(`⚠️  An attempt on Device ${i + 1}/${noOfDevices} with IP ${ip} failed!`);
      }
      return false;
    }

    log.warn(
      `⚠️  Device ${i + 1}/${noOfDevices} with IP ${ip} is inaccessible. ` +
      `Retrying (${attempt + 1}/5) in 5s...`
    );

    await new Promise(resolve => setTimeout(resolve, 5000));
  }

  return false;
}

module.exports = { isIpAccessible };
