import { ApiErrorDetail, ApiErrorResponse, ApiMeta, ApiSuccessResponse } from "@/types/api";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") ||
  "http://localhost:4000";

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: ApiErrorDetail[];

  constructor(
    status: number,
    code: string,
    message: string,
    details?: ApiErrorDetail[]
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiSuccessResponse<T>> {
  const url = `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;

  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      credentials: "include",
    });
  } catch {
    throw new ApiClientError(
      0,
      "NETWORK_ERROR",
      "Unable to reach the BootcampOS API server. Please ensure the backend is running."
    );
  }

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    if (!response.ok) {
      throw new ApiClientError(
        response.status,
        "HTTP_ERROR",
        `Request failed with status ${response.status}`
      );
    }
    return {
      success: true,
      data: undefined as T,
    };
  }

  const payload = (await response.json()) as
    | ApiSuccessResponse<T>
    | ApiErrorResponse;

  if (!response.ok || !payload.success) {
    const errPayload = payload as ApiErrorResponse;
    throw new ApiClientError(
      response.status,
      errPayload?.error?.code || "API_ERROR",
      errPayload?.error?.message || "Request failed",
      errPayload?.error?.details
    );
  }

  return payload;
}

export async function apiGet<T>(
  path: string
): Promise<{ data: T; meta?: ApiMeta; message?: string }> {
  const res = await request<T>(path, { method: "GET" });
  return { data: res.data, meta: res.meta, message: res.message };
}

export async function apiPost<T>(
  path: string,
  body?: unknown
): Promise<{ data: T; meta?: ApiMeta; message?: string }> {
  const res = await request<T>(path, {
    method: "POST",
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { data: res.data, meta: res.meta, message: res.message };
}

export async function apiPatch<T>(
  path: string,
  body?: unknown
): Promise<{ data: T; meta?: ApiMeta; message?: string }> {
  const res = await request<T>(path, {
    method: "PATCH",
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { data: res.data, meta: res.meta, message: res.message };
}

export async function apiPut<T>(
  path: string,
  body?: unknown
): Promise<{ data: T; meta?: ApiMeta; message?: string }> {
  const res = await request<T>(path, {
    method: "PUT",
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { data: res.data, meta: res.meta, message: res.message };
}

export async function apiDelete<T>(
  path: string
): Promise<{ data: T; message?: string }> {
  const res = await request<T>(path, { method: "DELETE" });
  return { data: res.data, message: res.message };
}

export function getApiDownloadUrl(path: string): string {
  return `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
