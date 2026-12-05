import type { DocumentPickerAsset } from "expo-document-picker";
import { File } from "expo-file-system";
import { fetch } from "expo/fetch";
import { Platform } from "react-native";

const API_URL = process.env.EXPO_PUBLIC_API_URL;
const LABS_UPLOAD_DEMO_ENABLED =
  process.env.EXPO_PUBLIC_LABS_UPLOAD_DEMO_ENABLED === "true";

export type LabUploadMeasurementId =
  | "tsh"
  | "freeT4"
  | "freeT3"
  | "trab"
  | "tsi"
  | "tpo"
  | "selenium";

export type LabUploadMeasurement = {
  value?: number | null;
  unit?: string | null;
  referenceRange?: {
    low?: number | null;
    high?: number | null;
  } | null;
};

export type LabUploadResponse = {
  message: string;
  filename: string;
  size: number;
  collectedAt: string | null;
  measurements: Record<LabUploadMeasurementId, LabUploadMeasurement | null>;
};

const measurementIds: LabUploadMeasurementId[] = [
  "tsh",
  "freeT4",
  "freeT3",
  "trab",
  "tsi",
  "tpo",
  "selenium",
];

export function isLabsUploadDemoEnabled(): boolean {
  return __DEV__ && LABS_UPLOAD_DEMO_ENABLED;
}

function parseErrorMessage(body: unknown, fallback: string): string {
  if (typeof body !== "object" || body === null) {
    return fallback;
  }

  if (
    "error" in body &&
    typeof body.error === "object" &&
    body.error !== null &&
    "message" in body.error &&
    typeof body.error.message === "string"
  ) {
    return body.error.message;
  }

  if ("message" in body && typeof body.message === "string") {
    return body.message;
  }

  if (
    "message" in body &&
    Array.isArray(body.message) &&
    body.message.every((item) => typeof item === "string")
  ) {
    return body.message.join("; ");
  }

  return fallback;
}

function isValidMeasurementValue(value: unknown): boolean {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const maybe = value as {
    value?: unknown;
    unit?: unknown;
    referenceRange?: unknown;
  };

  if (maybe.value !== undefined && maybe.value !== null && typeof maybe.value !== "number") {
    return false;
  }

  if (maybe.unit !== undefined && maybe.unit !== null && typeof maybe.unit !== "string") {
    return false;
  }

  if (maybe.referenceRange !== undefined && maybe.referenceRange !== null) {
    if (typeof maybe.referenceRange !== "object") {
      return false;
    }

    const range = maybe.referenceRange as {
      low?: unknown;
      high?: unknown;
    };

    if (range.low !== undefined && range.low !== null && typeof range.low !== "number") {
      return false;
    }

    if (range.high !== undefined && range.high !== null && typeof range.high !== "number") {
      return false;
    }
  }

  return true;
}

function isLabUploadResponse(value: unknown): value is LabUploadResponse {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as {
    message?: unknown;
    filename?: unknown;
    size?: unknown;
    collectedAt?: unknown;
    measurements?: unknown;
  };

  if (
    typeof candidate.message !== "string" ||
    typeof candidate.filename !== "string" ||
    typeof candidate.size !== "number"
  ) {
    return false;
  }

  if (candidate.collectedAt !== null && typeof candidate.collectedAt !== "string") {
    return false;
  }

  if (typeof candidate.measurements !== "object" || candidate.measurements === null) {
    return false;
  }

  const measurements = candidate.measurements as Record<string, unknown>;

  return measurementIds.every((id) => {
    const measurement = measurements[id];

    if (measurement === null || measurement === undefined) {
      return true;
    }

    return isValidMeasurementValue(measurement);
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseJsonWithFallback(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    const firstBrace = raw.indexOf("{");
    const lastBrace = raw.lastIndexOf("}");

    if (firstBrace >= 0 && lastBrace > firstBrace) {
      const candidate = raw.slice(firstBrace, lastBrace + 1);
      try {
        return JSON.parse(candidate) as unknown;
      } catch {
        return raw;
      }
    }

    return raw;
  }
}

function unwrapLabUploadPayload(value: unknown): unknown {
  let current: unknown = value;

  for (let depth = 0; depth < 5; depth += 1) {
    if (Array.isArray(current) && current.length > 0) {
      current = current[0];
      continue;
    }

    if (!isRecord(current)) {
      return current;
    }

    if ("data" in current && current.data !== undefined) {
      current = current.data;
      continue;
    }

    if ("result" in current && current.result !== undefined) {
      current = current.result;
      continue;
    }

    if ("payload" in current && current.payload !== undefined) {
      current = current.payload;
      continue;
    }

    return current;
  }

  return current;
}

function coerceLabUploadResponse(value: unknown): LabUploadResponse | null {
  if (!isRecord(value)) {
    return null;
  }

  const message = typeof value.message === "string" ? value.message : null;
  const filename = typeof value.filename === "string" ? value.filename : null;

  let size: number | null = null;
  if (typeof value.size === "number") {
    size = value.size;
  } else if (typeof value.size === "string") {
    const parsed = Number(value.size);
    if (Number.isFinite(parsed)) {
      size = parsed;
    }
  }

  let collectedAt: string | null = null;
  if (typeof value.collectedAt === "string") {
    collectedAt = value.collectedAt;
  } else if (value.collectedAt === null || value.collectedAt === undefined) {
    collectedAt = null;
  } else {
    return null;
  }

  if (!message || !filename || size === null) {
    return null;
  }

  const measurementsRaw = isRecord(value.measurements)
    ? value.measurements
    : {};

  const measurements = measurementIds.reduce(
    (result, id) => {
      const measurement = measurementsRaw[id];
      if (measurement === null || measurement === undefined) {
        result[id] = null;
      } else if (isValidMeasurementValue(measurement)) {
        result[id] = measurement as LabUploadMeasurement;
      } else {
        result[id] = null;
      }

      return result;
    },
    {} as Record<LabUploadMeasurementId, LabUploadMeasurement | null>,
  );

  return {
    message,
    filename,
    size,
    collectedAt,
    measurements,
  };
}

function describePayloadShape(value: unknown): string {
  if (value === null) {
    return "null";
  }

  if (Array.isArray(value)) {
    return `array(len=${value.length})`;
  }

  if (!isRecord(value)) {
    return typeof value;
  }

  const keys = Object.keys(value).slice(0, 12);
  const typedKeys = keys.map((key) => {
    const field = value[key];
    const type = Array.isArray(field)
      ? "array"
      : field === null
        ? "null"
        : typeof field;
    return `${key}:${type}`;
  });

  return `object{${typedKeys.join(",")}}`;
}

function normalizeLabUploadResponse(value: LabUploadResponse): LabUploadResponse {
  const normalizedMeasurements = measurementIds.reduce(
    (result, id) => {
      const measurement = value.measurements[id];
      result[id] = measurement ?? null;
      return result;
    },
    {} as Record<LabUploadMeasurementId, LabUploadMeasurement | null>,
  );

  return {
    ...value,
    measurements: normalizedMeasurements,
  };
}

export async function uploadLabPdf(
  pdf: DocumentPickerAsset,
  token?: string | null,
  signal?: AbortSignal,
): Promise<LabUploadResponse> {
  if (!isLabsUploadDemoEnabled()) {
    throw new Error("Medical document upload demo is disabled.");
  }

  if (!API_URL) {
    throw new Error("API URL is not configured.");
  }

  const file = new File(pdf.uri);

  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(`${API_URL}/health/labs/upload`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      ...(token
        ? {
            Authorization: `Bearer ${token}`,
          }
        : {}),
      ...(["android", "ios", "web"].includes(Platform.OS)
        ? { "X-TED-Platform": Platform.OS }
        : {}),
    },
    body: formData,
    signal,
  });

  const raw = await response.text();

  let payload: unknown = null;
  if (raw) {
    payload = parseJsonWithFallback(raw);
  }

  const unwrappedPayload = unwrapLabUploadPayload(payload);

  if (!response.ok) {
    throw new Error(
      parseErrorMessage(
        unwrappedPayload,
        `Lab PDF upload failed (${response.status}).`,
      ),
    );
  }

  const coerced = coerceLabUploadResponse(unwrappedPayload);

  if (!coerced || !isLabUploadResponse(coerced)) {
    const rawShape = describePayloadShape(payload);
    const unwrappedShape = describePayloadShape(unwrappedPayload);
    throw new Error(
      `Invalid lab upload response from server. raw=${rawShape}; unwrapped=${unwrappedShape}`,
    );
  }

  return normalizeLabUploadResponse(coerced);
}
