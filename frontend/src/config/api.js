const DEFAULT_API_BASE_URL = import.meta.env.DEV
  ? "http://localhost:3000"
  : "https://dupcheck-bgi2.onrender.com";

const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();

export const API_BASE_URL = (configuredApiUrl || DEFAULT_API_BASE_URL).replace(/\/+$/, "");

/**
 * Fetch JSON from the backend API, handling unavailable servers and non-JSON responses.
 */
export async function fetchApiJson(path, options = {}) {
  let response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, options);
  } catch {
    throw new Error(
      "Server connection error. Check whether the backend is running or waking up."
    );
  }

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new Error(
      `Unexpected non-JSON response from server (HTTP ${response.status}).`
    );
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(
      `Invalid JSON response from server (HTTP ${response.status}).`
    );
  }

  if (!response.ok) {
    throw new Error(data?.error || `Request failed with status ${response.status}.`);
  }

  return data;
}
