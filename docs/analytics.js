(() => {
  const id = "G-HXT8JXLHMM",
    key = "mcp-test-lab:analytics:v1",
    path = "/mcp-test-lab/";
  if (
    location.origin !== "https://cute-baobao.github.io" ||
    !location.pathname.startsWith(path)
  )
    return;
  const choices = document.getElementById("choices"),
    preferences = document.getElementById("preferences");
  const current = () => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  let active = false;
  function gtag() {
    window.dataLayer.push(arguments);
  }
  function start() {
    if (active) return;
    active = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = gtag;
    gtag("consent", "default", {
      analytics_storage: "granted",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
    gtag("set", "cookie_prefix", "mcplab");
    gtag("set", "cookie_path", path);
    gtag("set", "cookie_domain", "none");
    gtag("js", new Date());
    let referrer = "";
    try {
      referrer = new URL(document.referrer).origin + "/";
    } catch {}
    gtag("config", id, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_domain: "none",
      cookie_path: path,
      cookie_prefix: "mcplab",
      cookie_expires: 15552000,
      page_location: location.origin + location.pathname,
      page_referrer: referrer,
    });
    const tag = document.createElement("script");
    tag.async = true;
    tag.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
    document.head.appendChild(tag);
  }
  function record(name) {
    if (active) gtag("event", name, { send_to: id });
  }
  function stop() {
    if (active) {
      active = false;
      window["ga-disable-" + id] = true;
      gtag("consent", "update", { analytics_storage: "denied" });
    }
    for (const part of document.cookie.split(";")) {
      const name = part.trim().split("=")[0];
      if (name.startsWith("mcplab"))
        document.cookie = name + "=; Max-Age=0; Path=" + path + "; Secure";
    }
  }
  function choose(allow) {
    try {
      localStorage.setItem(key, allow ? "yes" : "no");
    } catch {}
    choices.hidden = true;
    if (allow) {
      window["ga-disable-" + id] = false;
      start();
    } else stop();
  }
  preferences.hidden = false;
  preferences.onclick = () => {
    choices.hidden = false;
    document.getElementById("decline").focus({ preventScroll: true });
  };
  document.getElementById("decline").onclick = () => choose(false);
  document.getElementById("accept").onclick = () => choose(true);
  document.addEventListener("command-copied", () => record("copy_command"));
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a");
    if (link?.hostname === "github.com") record("github_click");
    if (link?.hostname === "www.npmjs.com") record("npm_click");
  });
  window.addEventListener("storage", (event) => {
    if (event.key === key && event.newValue !== "yes") stop();
  });
  if (current() === "yes") start();
  else if (current() !== "no" && !navigator.globalPrivacyControl)
    choices.hidden = false;
})();
