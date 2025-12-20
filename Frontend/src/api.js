// api.js
import axios from "axios";

const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? "http://localhost:3000/api" : ""); // prod must provide VITE_API_URL

export const api = axios.create({ baseURL: API_BASE_URL });

if (!API_BASE_URL) {
  console.error("Missing VITE_API_URL in production build.");
}

// Intercept clear backend errors -> throw Error("message (CODE)")
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const code = err.response?.data?.error?.code || "UNKNOWN_ERROR";
    const msg = err.response?.data?.error?.message || err.message || "Request failed";
    throw new Error(`${msg} (${code})`);
  }
);

/* ---------- Helpers that already return the useful payload ---------- */
export async function fetchTasks() {
  const res = await api.get("/tasks");
  return res.data?.data ?? [];
}
export async function fetchUsers() {
  const res = await api.get("/users");
  return res.data?.data ?? [];
}
export async function fetchCategories() {
  const res = await api.get("/categories");
  return res.data?.data ?? [];
}

/* ---------- Tasks CRUD ---------- */
export async function createTask(payload) {
  const res = await api.post("/tasks", payload);
  return res.data?.data;
}
export async function updateTask(id, payload) {
  const res = await api.put(`/tasks/${id}`, payload);
  return res.data?.data;
}
export async function deleteTask(id) {
  await api.delete(`/tasks/${id}`);
}
export async function updateTaskStage(id, stage) {
  const res = await api.patch(`/tasks/${id}/stage`, { stage });
  return res.data?.data;
}

/* ---------- Users CRUD ---------- */
export async function createUser(payload) {
  const res = await api.post("/users", payload);
  return res.data?.data;
}
export async function updateUser(id, payload) {
  const res = await api.put(`/users/${id}`, payload);
  return res.data?.data;
}
export async function deleteUser(id) {
  await api.delete(`/users/${id}`);
}

/* ---------- Categories CRUD ---------- */
export async function createCategory(payload) {
  const res = await api.post("/categories", payload);
  return res.data?.data;
}
export async function updateCategory(id, payload) {
  const res = await api.put(`/categories/${id}`, payload);
  return res.data?.data;
}
export async function deleteCategory(id) {
  await api.delete(`/categories/${id}`);
}

export default api;
// Helper: returns current date in YYYY-MM-DD format (timezone optional)
export const todayISO = (tz = import.meta.env.VITE_APP_TZ || "America/Puerto_Rico") => new Intl.DateTimeFormat("en-CA", {
  timeZone: tz,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());
