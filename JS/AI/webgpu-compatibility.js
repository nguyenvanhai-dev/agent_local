function readAdapterInfo(adapter) {
  try {
    const info = adapter?.info;
    return info && typeof info === "object" ? info : {};
  } catch {
    return {};
  }
}

export function inspectWebGPUCompatibility(adapter, userAgent = "") {
  const info = readAdapterInfo(adapter);
  const fingerprint = [
    info.vendor,
    info.architecture,
    info.device,
    info.description,
    userAgent
  ].filter((value) => typeof value === "string").join(" ");
  const android = /android/i.test(userAgent);
  const adreno = /\badreno\b/i.test(fingerprint);
  const qualcomm = /\bqualcomm\b/i.test(fingerprint);
  const knownDeviceLossRisk = android && (adreno || qualcomm);

  return {
    android,
    adreno,
    qualcomm,
    knownDeviceLossRisk
  };
}
