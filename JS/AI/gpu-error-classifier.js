export function classifyGpuFailure(error) {
  const detail = error instanceof Error ? error.message : String(error ?? "");
  if (/GPUBuffer.*mapAsync|mapAsync.*GPUBuffer|valid external Instance reference no longer exists|device.{0,20}lost/i.test(detail)) {
    return "GPU_DEVICE_LOST";
  }
  if (/out of memory|allocation failed|insufficient.{0,30}(memory|resource)|buffer.{0,30}limit/i.test(detail)) {
    return "INSUFFICIENT_GPU_RESOURCES";
  }
  return null;
}
