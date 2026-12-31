// Runtime configuration loaded before the React bundle (see index.html).
// Default: empty API_BASE -> requests go to the same origin (/api, /media).
// For a separately deployed frontend, set API_BASE to the backend origin, e.g.
//   window.__MSX_CONFIG__ = { API_BASE: "https://api.example.com" };
// A non-empty runtime value overrides VITE_API_BASE at build time.
window.__MSX_CONFIG__ = { API_BASE: "" };
