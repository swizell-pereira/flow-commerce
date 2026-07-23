export interface ApiSuccessResponse<T = unknown> {
  success: true;
  data: T;
  meta: Record<string, unknown>;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  errorCode?: string;
  meta: Record<string, unknown>;
}

export type ApiResponse<T = unknown> = ApiSuccessResponse<T> | ApiErrorResponse;

/**
 * Controllers may return a plain payload, or an object with explicit `data`/`meta`
 * when pagination or other metadata is required.
 */
export interface ResponsePayload<T = unknown> {
  data: T;
  meta?: Record<string, unknown>;
}
