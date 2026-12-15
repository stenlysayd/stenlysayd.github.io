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

document.querySelectorAll("[data-copy]").forEach(button => {
  const input = document.querySelector(button.dataset.copy);
  const status = button.closest("details")?.querySelector("[data-copy-status]") ??
    document.querySelector("[data-copy-status]");
  if (!input || !status) return;
  button.hidden = false;
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(input.value);
      status.textContent = "URL disalin.";
    } catch {
      input.focus();
      input.select();
      status.textContent = "URL dipilih. Gunakan perintah Salin di perangkat.";
    }
  });
});

const catalog = document.querySelector("[data-catalog]");
const indexes = {
  manga: {
    repo: "stenlysayd/extensions",
    branch: "repo",
    fallback: "https://raw.githubusercontent.com/stenlysayd/extensions/repo/index.json",
  },
  anime: {
    repo: "stenlysayd/anime-repo",
    branch: "repo",
    fallback: "https://raw.githubusercontent.com/stenlysayd/anime-repo/refs/heads/repo/index.json",
  },
};

async function resolveCatalogUrl(kind, signal) {
  const entry = indexes[kind];
  try {
    const commitResponse = await fetch(
      `https://api.github.com/repos/${entry.repo}/commits/${entry.branch}`,
      {
        signal,
        cache: "no-store",
        headers: { Accept: "application/vnd.github.sha" },
      }
    );
    if (commitResponse.ok) {
      const sha = (await commitResponse.text()).trim();
      if (/^[0-9a-f]{40}$/i.test(sha)) {
        return `https://raw.githubusercontent.com/${entry.repo}/${sha}/index.json`;
      }
    }
  } catch (error) {
    if (signal?.aborted) throw error;
    // Fall back to branch URL if GitHub API is unreachable or rate-limited.
  }
  return `${entry.fallback}?_=${Date.now()}`;
}

function sourceDomain(source) {
  try {
    return new URL(source.homeUrl).hostname;
  } catch {
    return "";
  }
}

const languageNames = new Intl.DisplayNames(["id"], { type: "language" });
const catalogCollator = new Intl.Collator("id", { sensitivity: "base", numeric: true });

function languageLabel(code) {
  if (code === "all") return "Multibahasa";
  if (code === "other") return "Lainnya";
  try {
    return languageNames.of(code) || code;
  } catch {
    return code;
  }
}

function contentLabel(value) {
  const content = {
    1: ["safe", "Aman"],
    2: ["mixed", "Campuran"],
    3: ["nsfw", "Dewasa (18+)"],
  };
  const codes = {
    CONTENT_WARNING_SAFE: 1,
    CONTENT_WARNING_MIXED: 2,
    CONTENT_WARNING_NSFW: 3,
  };
  return content[codes[value] ?? value] ?? ["unknown", "Belum diklasifikasikan"];
}

function makeCatalogRow(extension, domains, languages, content) {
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
    icon.dataset.src = extension.resources.iconUrl;
  }

  const details = document.createElement("div");
  const title = document.createElement("h3");
  title.textContent = extension.name;
  const subtitle = document.createElement("p");
  const meta = [...(content ? [] : [extension.versionName]), ...languages.map(languageLabel)];
  subtitle.textContent = [...meta, ...domains].filter(Boolean).join(" · ");
  details.append(title, subtitle);
  const actions = document.createElement("div");
  actions.className = "catalog-actions";
  if (content) {
    const rating = document.createElement("span");
    rating.className = "catalog-rating";
    rating.dataset.rating = content[0];
    rating.textContent = [content[1], extension.versionName].filter(Boolean).join(" · ");
    actions.append(rating);
  }

  const download = document.createElement("a");
  download.href = extension.resources.apkUrl;
  download.className = "secondary";
  download.textContent = "APK ↓";
  download.setAttribute("aria-label", "Unduh APK " + extension.name);
  actions.append(download);
  row.append(badge, details, actions);
  return row;
}

function setupCatalog(section) {
  const status = section.querySelector("[data-catalog-status]");
  const filter = section.querySelector("[data-filter]");
  const items = section.querySelector("[data-items]");
  const retry = section.querySelector("[data-catalog-retry]");
  const clear = section.querySelector("[data-catalog-clear]");
  const language = section.querySelector("[data-catalog-language]");
  const sort = section.querySelector("[data-catalog-sort]");
  const content = section.querySelector("[data-catalog-content]");
  const showAdult = section.querySelector("[data-show-adult]");
  if (showAdult) {
    showAdult.checked = false;
    showAdult.closest("label").hidden = false;
  }
  const languageOptions = language?.querySelector("[data-language-options]");
  const languageSummary = language?.querySelector("[data-language-summary]");
  const controls = [filter, languageOptions, sort, content, showAdult].filter(Boolean);
  const advanced = Boolean(language);
  const fallback = document.createElement("a");
  fallback.href = section.dataset.downloads;
  fallback.className = "text-link";
  fallback.textContent = "Unduhan di GitHub";
  fallback.hidden = true;
  retry.after(fallback);
  let indexed = [];

  function render() {
    const query = filter.value.trim().toLowerCase();
    const selectedLanguages = [...(languageOptions?.querySelectorAll("input:checked") ?? [])].map(option => option.value);
    const selectedContent = content?.querySelector("input:checked")?.value ?? "";
    const direction = sort?.querySelector("input:checked")?.value === "desc" ? -1 : 1;
    const matchesLanguage = code => selectedLanguages.length === 0 || selectedLanguages.includes(code);
    const filtered = Boolean(query || selectedLanguages.length || selectedContent);
    if (languageSummary) {
      languageSummary.textContent = !selectedLanguages.length ? "Semua bahasa" :
        selectedLanguages.length === 1 ? languageLabel(selectedLanguages[0]) : selectedLanguages.length + " bahasa dipilih";
    }
    const visible = showAdult && !showAdult.checked
      ? indexed.filter(item => item.content !== "nsfw") : indexed;
    const hiddenCount = indexed.length - visible.length;
    const matches = visible.filter(item =>
      item.query.includes(query) &&
      (!selectedLanguages.length || item.languages.some(matchesLanguage)) &&
      (!selectedContent || item.content === selectedContent)
    );
    if (advanced) matches.sort((a, b) => direction * catalogCollator.compare(a.name, b.name));
    for (const item of matches) {
      const icon = item.row.querySelector("img[data-src]");
      if (icon) {
        icon.src = icon.dataset.src;
        delete icon.dataset.src;
      }
    }
    items.replaceChildren(...matches.map(item => item.row));
    clear.hidden = advanced ? !filtered && direction === 1 : !query || matches.length > 0;
    if (indexed.length === 0) {
      status.textContent = "Belum ada ekstensi di katalog ini.";
    } else if (matches.length === 0) {
      status.textContent = "Tidak ada ekstensi yang cocok.";
    } else {
      const count = filtered ? matches.length + " dari " + visible.length : visible.length;
      const sourceCount = matches.reduce((total, item) => total + item.sources.filter(
        source => matchesLanguage(source.language)
      ).length, 0);
      status.textContent = count + " ekstensi" + (advanced ? " · " + sourceCount + " sumber" : "");
    }
    if (hiddenCount) {
      status.textContent += " · " + hiddenCount + " ekstensi dewasa disembunyikan";
    }
  }

  async function load(restoreFocus = false) {
    const request = new AbortController();
    const timer = setTimeout(() => request.abort(), 10000);
    controls.forEach(control => { control.disabled = true; });
    retry.hidden = !restoreFocus;
    retry.disabled = true;
    fallback.hidden = true;
    clear.hidden = true;
    items.setAttribute("aria-busy", "true");
    status.textContent = "Memuat katalog…";
    const focusStayed = () => restoreFocus && [retry, document.body].includes(document.activeElement);
    try {
      const catalogUrl = await resolveCatalogUrl(section.dataset.catalog, request.signal);
      const response = await fetch(catalogUrl, {
        signal: request.signal,
        cache: "no-store",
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
        const sources = extension.sources ?? [];
        const domains = [...new Set(sources.map(sourceDomain).filter(Boolean))];
        const languages = [...new Set(sources.map(source => source.language).filter(Boolean))];
        const rating = contentLabel(extension.contentWarning);
        return {
          name: extension.name,
          row: makeCatalogRow(extension, domains, languages, rating),
          sources,
          languages,
          content: rating[0],
          query: [extension.name, extension.packageName, ...sources.flatMap(source =>
            [source.name, source.id, source.homeUrl, ...(source.mirrorUrls ?? [])]
          ), ...domains].join(" ").toLowerCase(),
        };
      });
      if (languageOptions) {
        const selected = new Set([...languageOptions.querySelectorAll("input:checked")].map(input => input.value));
        const codes = [...new Set(indexed.flatMap(item => item.languages))];
        codes.sort((a, b) => catalogCollator.compare(languageLabel(a), languageLabel(b)));
        languageOptions.replaceChildren(...codes.map(code => {
          const label = document.createElement("label");
          const input = document.createElement("input");
          input.type = "checkbox";
          input.value = code;
          input.checked = selected.has(code);
          label.append(input, " " + languageLabel(code));
          return label;
        }));
      }
      controls.forEach(control => { control.disabled = indexed.length === 0; });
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
  [languageOptions, sort, content, showAdult].forEach(control => control?.addEventListener("change", render));
  retry.addEventListener("click", () => load(true));
  clear.addEventListener("click", () => {
    filter.value = "";
    languageOptions?.querySelectorAll("input").forEach(input => { input.checked = false; });
    [sort, content].forEach(group => {
      const first = group?.querySelector("input");
      if (first) first.checked = true;
    });
    if (language) language.open = false;
    filter.focus();
    render();
  });
  load();
}
if (catalog) setupCatalog(catalog);
