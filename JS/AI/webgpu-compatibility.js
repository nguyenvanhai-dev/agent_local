import { classifyGpuFailure } from "./gpu-error-classifier.js";

function readAdapterInfo(adapter) {
  try {
    const info = adapter?.info;
    return info && typeof info === "object" ? info : {};
  } catch {
    return {};
  }
}

export async function probeWebGPUAdapter(adapter) {
  if (!adapter || typeof adapter.requestDevice !== "function") {
    throw Object.assign(new Error("The WebGPU adapter cannot create a device."), {
      code: "GPU_DEVICE_INITIALIZATION_FAILED"
    });
  }

  const limits = adapter.limits ?? {};
  const diagnosticLimits = {
    maxBufferSize: Number.isFinite(limits.maxBufferSize) ? limits.maxBufferSize : null,
    maxStorageBufferBindingSize: Number.isFinite(limits.maxStorageBufferBindingSize)
      ? limits.maxStorageBufferBindingSize
      : null,
    maxComputeWorkgroupStorageSize: Number.isFinite(limits.maxComputeWorkgroupStorageSize)
      ? limits.maxComputeWorkgroupStorageSize
      : null
  };
  let device;
  try {
    try {
      device = await adapter.requestDevice();
    } catch (error) {
      throw Object.assign(
        new Error(error instanceof Error ? error.message : String(error)),
        { code: classifyGpuFailure(error) ?? "GPU_DEVICE_INITIALIZATION_FAILED" }
      );
    }
    if (!device?.queue || typeof device.createBuffer !== "function") {
      throw Object.assign(new Error("The WebGPU adapter returned an incomplete device."), {
        code: "GPU_DEVICE_INITIALIZATION_FAILED"
      });
    }

    const usage = globalThis.GPUBufferUsage ?? { STORAGE: 0x80, COPY_DST: 0x08 };
    const bufferProbe = (async () => {
      device.pushErrorScope?.("validation");
      const buffer = device.createBuffer({
        label: "VWU AI WebGPU capability probe",
        size: 256,
        usage: usage.STORAGE | usage.COPY_DST
      });
      try {
        device.queue.writeBuffer(buffer, 0, new Uint32Array([1]));
        await device.queue.onSubmittedWorkDone?.();
        const validationError = await device.popErrorScope?.();
        if (validationError) throw validationError;
      } finally {
        buffer.destroy?.();
      }
    })();

    const deviceLost = device.lost?.then((info) => {
      if (info?.reason === "destroyed") return null;
      throw Object.assign(new Error(info?.message || "The WebGPU device was lost during its capability probe."), {
        code: "GPU_DEVICE_LOST"
      });
    });
    if (deviceLost) await Promise.race([bufferProbe, deviceLost]);
    else await bufferProbe;

    return {
      ...diagnosticLimits,
      features: Array.from(adapter.features ?? []),
      testBufferBytes: 256,
      bufferProbePassed: true
    };
  } catch (error) {
    const code = error?.code
      ?? classifyGpuFailure(error)
      ?? (error?.name === "NotAllowedError" ? "GPU_DEVICE_INITIALIZATION_FAILED" : "GPU_BUFFER_PROBE_FAILED");
    throw Object.assign(
      new Error(error instanceof Error ? error.message : String(error)),
      { code, diagnostics: diagnosticLimits }
    );
  } finally {
    device?.destroy?.();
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
