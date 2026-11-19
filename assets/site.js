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

const copyButton = document.querySelector("[data-copy]");
copyButton?.addEventListener("click", async () => {
  const input = document.querySelector(copyButton.dataset.copy);
  const status = document.querySelector("[data-copy-status]");
  try {
    await navigator.clipboard.writeText(input.value);
    status.textContent = "URL disalin.";
  } catch {
    input.focus();
    input.select();
    status.textContent = "URL dipilih. Salin lewat menu perangkat.";
  }
});

const catalog = document.querySelector("[data-catalog]");
const indexes = {
  manga: "https://raw.githubusercontent.com/stenlysayd/extensions/repo/index.json",
  anime: "https://raw.githubusercontent.com/stenlysayd/anime-repo/repo/index.json",
};

function makeCatalogRow(extension) {
  const row = document.createElement("li");
  row.className = "catalog-row";
  const icon = document.createElement("img");
  icon.src = extension.resources.iconUrl;
  icon.alt = "";
  icon.loading = "lazy";
  icon.width = 42;
  icon.height = 42;

  const details = document.createElement("div");
  const title = document.createElement("h3");
  title.textContent = extension.name;
  const subtitle = document.createElement("p");
  const languages = [...new Set(extension.sources.map(source => source.language))];
  subtitle.textContent = [extension.versionName, ...languages.map(lang => lang === "id" ? "Indonesia" : lang)].join(" · ");
  details.append(title, subtitle);

  const download = document.createElement("a");
  download.href = extension.resources.apkUrl;
  download.className = "secondary";
  download.textContent = "APK ↓";
  download.setAttribute("aria-label", "Unduh APK " + extension.name);
  row.append(icon, details, download);
  return row;
}

async function loadCatalog(section) {
  const status = section.querySelector("[data-catalog-status]");
  const filter = section.querySelector("[data-filter]");
  const items = section.querySelector("[data-items]");
  try {
    const response = await fetch(indexes[section.dataset.catalog]);
    if (!response.ok) throw new Error("HTTP " + response.status);
    const index = await response.json();
    const extensions = index.extensionList?.extensions ?? [];
    const indexed = extensions.map(extension => ({
      row: makeCatalogRow(extension),
      query: [extension.name, ...extension.sources.map(source => source.name)].join(" ").toLowerCase(),
    }));
    const render = () => {
      const query = filter.value.trim().toLowerCase();
      const matches = indexed.filter(item => item.query.includes(query));
      items.replaceChildren(...matches.map(item => item.row));
      status.textContent = matches.length ? matches.length + " ekstensi" : "Tidak ada ekstensi yang cocok.";
    };
    filter.addEventListener("input", render);
    render();
  } catch {
    status.textContent = "Katalog gagal dimuat. Muat ulang halaman untuk mencoba lagi.";
  }
}
if (catalog) loadCatalog(catalog);
