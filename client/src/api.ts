export type Status = "PENDING" | "IN_PROGRESS" | "COMPLETED";
export type User = { id: string; name: string; email: string };
export type Task = {
  id: string;
  title: string;
  description: string;
  status: Status;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  totalSeconds: number;
};
type TaskRef = { id: string; title: string; status: Status };
export type TimeLog = { id: string; taskId: string; startedAt: string; endedAt: string | null; task: TaskRef };
export type Summary = {
  totalSeconds: number;
  workedOn: { task: TaskRef; seconds: number; sessions: number }[];
  completed: (TaskRef & { completedAt: string })[];
  inProgress: TaskRef[];
  pending: TaskRef[];
};

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.issues?.[0]?.message ?? data.error ?? `Request failed (${res.status})`);
  return data as T;
}

export const STATUS_LABEL: Record<Status, string> = {
  PENDING: "Pending",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
};
