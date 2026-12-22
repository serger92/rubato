// Applies the saved theme before first paint. A file rather than an inline script, so the page can forbid inline scripts.
try { const th = localStorage.getItem("tapeloop.theme"); if (th) document.documentElement.dataset.theme = th; } catch {}
