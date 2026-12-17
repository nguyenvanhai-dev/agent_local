export function classifyGpuFailure(error) {
  const detail = error instanceof Error ? error.message : String(error ?? "");
  const name = error instanceof Error ? error.name : "";
  if (/GPUBuffer.*mapAsync|mapAsync.*GPUBuffer|mapAsync.{0,80}(?:GPU|buffer|device)|valid external Instance reference no longer exists|device.{0,20}lost|VK_ERROR_DEVICE_LOST/i.test(detail)) {
    return "GPU_DEVICE_LOST";
  }
  if (name === "GPUValidationError" || /webgpu.{0,40}validation|GPU validation error/i.test(detail)) {
    return "GPU_VALIDATION_ERROR";
  }
  if (name === "GPUOutOfMemoryError" || /out of memory|allocation failed|insufficient.{0,30}(memory|resource)|buffer.{0,30}limit/i.test(detail)) {
    return "INSUFFICIENT_GPU_RESOURCES";
  }
  return null;
}
