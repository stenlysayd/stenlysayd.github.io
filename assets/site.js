const themeButton = document.querySelector("[data-theme-toggle]");
const colorPreference = window.matchMedia("(prefers-color-scheme: dark)");

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeButton.setAttribute("aria-pressed", String(theme === "dark"));
}

let chosenTheme;
try {
  chosenTheme = localStorage.getItem("theme");
} catch {
  // Fall back to system preferences when browser storage is unavailable.
}
applyTheme(chosenTheme || (colorPreference.matches ? "dark" : "light"));
colorPreference.addEventListener("change", event => {
  if (!chosenTheme) applyTheme(event.matches ? "dark" : "light");
});
themeButton.addEventListener("click", () => {
  chosenTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(chosenTheme);
  try {
    localStorage.setItem("theme", chosenTheme);
  } catch {
    // The theme is still active for this page.
  }
});

const mediaStage = document.querySelector("[data-media-stage]");
if (mediaStage) {
  const rig = mediaStage.querySelector("[data-media-rig]");
  const canTilt = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
  let frame = 0;

  function resetTilt() {
    cancelAnimationFrame(frame);
    rig.style.removeProperty("--scene-x");
    rig.style.removeProperty("--scene-y");
  }

  mediaStage.addEventListener("pointermove", event => {
    if (!canTilt.matches || event.pointerType !== "mouse") return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const bounds = mediaStage.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width - .5;
      const y = (event.clientY - bounds.top) / bounds.height - .5;
      rig.style.setProperty("--scene-x", (-y * 20).toFixed(2) + "deg");
      rig.style.setProperty("--scene-y", (x * 24).toFixed(2) + "deg");
    });
  });
  mediaStage.addEventListener("pointerleave", resetTilt);
  canTilt.addEventListener("change", resetTilt);
}

const copyButton = document.querySelector("[data-copy]");
if (copyButton) copyButton.hidden = false;
copyButton?.addEventListener("click", async () => {
  const input = document.querySelector(copyButton.dataset.copy);
  const status = document.querySelector("[data-copy-status]");
  try {
    await navigator.clipboard.writeText(input.value);
    status.textContent = "URL disalin.";
  } catch {
    input.focus();
    input.select();
    status.textContent = "URL dipilih. Gunakan perintah Salin di perangkat.";
  }
});

const catalog = document.querySelector("[data-catalog]");
const indexes = {
  manga: "https://raw.githubusercontent.com/stenlysayd/extensions/repo/index.json",
  anime: "https://raw.githubusercontent.com/stenlysayd/anime-repo/repo/index.json",
};

function sourceDomain(source) {
  try {
    return new URL(source.homeUrl).hostname;
  } catch {
    return "";
  }
}

function makeCatalogRow(extension, domains) {
  const row = document.createElement("li");
  row.className = "catalog-row";
  const badge = document.createElement("span");
  badge.className = "catalog-icon";
  badge.setAttribute("aria-hidden", "true");
  const initial = extension.name.slice(0, 1);
  badge.textContent = initial;
  const icon = document.createElement("img");
  icon.alt = "";
  icon.loading = "lazy";
  icon.width = 42;
  icon.height = 42;
  icon.addEventListener("load", () => { icon.classList.add("is-loaded"); }, { once: true });
  icon.addEventListener("error", () => { icon.remove(); }, { once: true });
  if (extension.resources.iconUrl) {
    badge.append(icon);
    icon.src = extension.resources.iconUrl;
  }

  const details = document.createElement("div");
  const title = document.createElement("h3");
  title.textContent = extension.name;
  const subtitle = document.createElement("p");
  const languages = [...new Set(extension.sources.map(source => source.language).filter(Boolean))];
  const meta = [extension.versionName, ...languages.map(lang => lang === "id" ? "Indonesia" : lang)];
  subtitle.textContent = [...meta, ...domains].filter(Boolean).join(" · ");
  details.append(title, subtitle);

  const download = document.createElement("a");
  download.href = extension.resources.apkUrl;
  download.className = "secondary";
  download.textContent = "APK ↓";
  download.setAttribute("aria-label", "Unduh APK " + extension.name);
  row.append(badge, details, download);
  return row;
}

function setupCatalog(section) {
  const status = section.querySelector("[data-catalog-status]");
  const filter = section.querySelector("[data-filter]");
  const items = section.querySelector("[data-items]");
  const retry = section.querySelector("[data-catalog-retry]");
  const clear = section.querySelector("[data-catalog-clear]");
  const fallback = document.createElement("a");
  fallback.href = section.dataset.downloads;
  fallback.className = "text-link";
  fallback.textContent = "Unduhan di GitHub";
  fallback.hidden = true;
  retry.after(fallback);
  let indexed = [];

  function render() {
    const query = filter.value.trim().toLowerCase();
    const matches = indexed.filter(item => item.query.includes(query));
    items.replaceChildren(...matches.map(item => item.row));
    clear.hidden = !query || matches.length > 0;
    if (indexed.length === 0) {
      status.textContent = "Belum ada ekstensi di katalog ini.";
    } else if (matches.length === 0) {
      status.textContent = "Tidak ada ekstensi yang cocok.";
    } else {
      status.textContent = query ? matches.length + " dari " + indexed.length + " ekstensi" : indexed.length + " ekstensi";
    }
  }

  async function load(restoreFocus = false) {
    const request = new AbortController();
    const timer = setTimeout(() => request.abort(), 10000);
    filter.disabled = true;
    retry.hidden = !restoreFocus;
    retry.disabled = true;
    fallback.hidden = true;
    clear.hidden = true;
    items.setAttribute("aria-busy", "true");
    status.textContent = "Memuat katalog…";
    const focusStayed = () => restoreFocus && [retry, document.body].includes(document.activeElement);
    try {
      const response = await fetch(indexes[section.dataset.catalog], {
        signal: request.signal,
        cache: restoreFocus ? "reload" : "default",
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const index = await response.json();
      if (!index.extensionList) throw new Error("Katalog tidak tersedia");
      const extensions = index.extensionList.extensions ?? [];
      const releasedVersions = new Map(extensions.map(extension => [extension.packageName, extension.versionName]));
      for (const update of section.querySelectorAll("[data-update-package]")) {
        const releasedVersion = releasedVersions.get(update.dataset.updatePackage);
        const updateStatus = update.querySelector("[data-update-status]");
        if (releasedVersion === update.dataset.updateVersion) {
          updateStatus.textContent = "· Tersedia di repo";
        } else if (releasedVersion) {
          updateStatus.textContent = "· Versi di repo: " + releasedVersion;
        } else {
          updateStatus.textContent = "· Belum tercantum di repo";
        }
      }
      indexed = extensions.map(extension => {
        const domains = [...new Set(extension.sources.map(sourceDomain).filter(Boolean))];
        return {
          row: makeCatalogRow(extension, domains),
          query: [extension.name, ...extension.sources.map(source => source.name), ...domains].join(" ").toLowerCase(),
        };
      });
      filter.disabled = indexed.length === 0;
      if (focusStayed()) (filter.disabled ? status : filter).focus();
      retry.hidden = true;
      render();
    } catch {
      const hadFocus = focusStayed();
      status.textContent = "Katalog gagal dimuat.";
      retry.hidden = false;
      retry.disabled = false;
      fallback.hidden = false;
      if (hadFocus) retry.focus();
    } finally {
      clearTimeout(timer);
      items.setAttribute("aria-busy", "false");
    }
  }

  status.tabIndex = -1;
  filter.addEventListener("input", render);
  retry.addEventListener("click", () => load(true));
  clear.addEventListener("click", () => {
    filter.value = "";
    filter.focus();
    render();
  });
  load();
}
if (catalog) setupCatalog(catalog);
