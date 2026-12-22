// Keep authentication scoped to this tab and loopback origin across refreshes.
const key = "buildcheck-session";
let session = location.hash.slice(1);
try {
  if (session) sessionStorage.setItem(key, session);
  else session = sessionStorage.getItem(key) ?? "";
} catch {
  /* Storage may be disabled. The original fragment still works. */
}
window.addEventListener("hashchange", () => {
  // Navigating to the same launch link changes only the fragment.
  if (location.hash.length > 1) location.reload();
});
history.replaceState(null, "", "/");
export async function request(path: string, data?: unknown) {
  const r = await fetch("/api/" + path, {
    headers: { "X-Session": session, "Content-Type": "application/json" },
    method: data === undefined ? "GET" : "POST",
    body: JSON.stringify(data),
  });
  const value = await r.json();
  if (r.status === 401)
    throw Error(
      "Session expired. Open the complete current terminal link, including # and the text after it.",
    );
  if (!r.ok)
    throw Error(
      Array.isArray(value.detail)
        ? value.detail.map((e: any) => e.loc.join(".") + " " + e.msg).join("; ")
        : value.detail,
    );
  return value;
}
export const hasSession = Boolean(session);
