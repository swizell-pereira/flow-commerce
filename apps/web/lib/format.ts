import { api, unwrapData } from "./api";
import type { ApiSuccess, PageMeta } from "./types";

export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

export async function fetchList<T>(
  path: string,
  params?: Record<string, string | number | boolean | undefined | null>,
): Promise<Paginated<T>> {
  const { data } = await api.get<ApiSuccess<T[]>>(path, { params });
  return {
    data: unwrapData(data),
    meta: (data as ApiSuccess<T[]>).meta ?? {},
  };
}

export async function fetchOne<T>(path: string): Promise<T> {
  const { data } = await api.get<ApiSuccess<T> | T>(path);
  return unwrapData(data);
}

export async function postOne<T>(path: string, body: unknown): Promise<T> {
  const { data } = await api.post<ApiSuccess<T> | T>(path, body);
  return unwrapData(data);
}

export async function patchOne<T>(path: string, body: unknown): Promise<T> {
  const { data } = await api.patch<ApiSuccess<T> | T>(path, body);
  return unwrapData(data);
}

export async function deleteOne(path: string): Promise<void> {
  await api.delete(path);
}

export function formatMoney(
  amount: string | number,
  currency = "INR",
): string {
  const value = typeof amount === "string" ? Number(amount) : amount;
  if (Number.isNaN(value)) return String(amount);
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
