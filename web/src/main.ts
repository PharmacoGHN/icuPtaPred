import "@fontsource/outfit/latin-400.css";
import "@fontsource/outfit/latin-500.css";
import "@fontsource/outfit/latin-600.css";
import "@fontsource/outfit/latin-700.css";
import "./styles.css";
import { changelogPage, howToUsePage, overviewPage } from "./ui/documentation.ts";
import { externalLink, h, icon } from "./ui/dom.ts";
import { createExplorer } from "./ui/explorer.ts";
import { createLibrary } from "./ui/library.ts";

const VERSION = "1.1.0.2";
const REPOSITORY = "https://github.com/PharmacoGHN/icuPtaPred";
const SUPPORT_EMAIL = "romain.garreau@univ-lyon1.fr";

const explorer = createExplorer(() => import("./data/eucast-mic.json").then((module) => module.default));
const library = createLibrary((definition) => {
  explorer.useModel(definition);
  location.hash = "#/";
});

const pages = [
  { path: "", label: "Dose explorer", element: explorer.element },
  { path: "models", label: "Model library", element: library.element },
  { path: "overview", label: "Overview", element: overviewPage() },
  { path: "how-to-use", label: "How to use", element: howToUsePage() },
  { path: "changelog", label: "Changelog", element: changelogPage() },
];
const links = pages.map((page) => h("a", { href: `#/${page.path}` }, page.label));

// On a narrow screen the links are in a menu.
const menuButton = h("button", { type: "button", class: "menu-button", "aria-expanded": "false", "aria-controls": "main-menu",
  onClick: () => toggleMenu(menuButton.getAttribute("aria-expanded") === "false") }, icon("bars"), "Menu");
const menu = h("nav", { id: "main-menu", "aria-label": "Main", onClick: () => toggleMenu(false) }, ...links);
function toggleMenu(isOpen: boolean): void {
  menuButton.setAttribute("aria-expanded", String(isOpen));
  menu.classList.toggle("is-open", isOpen);
}

/** Pages have their own address (#/models/Meropenem/Ehrmann_2019), so that they can be linked to. */
function navigate(): void {
  const [path = "", ...rest] = location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
  const current = pages.find((page) => page.path === path) ?? pages[0]!;
  pages.forEach((page, index) => {
    page.element.hidden = page !== current;
    if (page === current) links[index]!.setAttribute("aria-current", "page");
    else links[index]!.removeAttribute("aria-current");
  });
  document.title = `${current.label} · ICU PTA Predictor`;
  window.scrollTo(0, 0);
  if (current.path === "models") library.show(...rest);
  // Charts follow the size of the window, which may have changed while they were hidden.
  window.dispatchEvent(new Event("resize"));
}

document.querySelector("#app")!.append(
  h("header", { class: "topbar", onKeydown: ((event: KeyboardEvent) => {
    if (event.key !== "Escape" || !menu.classList.contains("is-open")) return;
    toggleMenu(false);
    menuButton.focus();
  }) as EventListener },
    h("a", { class: "brand", href: "#/" },
      h("img", { src: "./hex-icuPtaPred.png", alt: "" }), h("span", {}, "ICU PTA Predictor", h("small", {}, `v${VERSION}`))),
    menuButton, menu),
  h("main", {}, ...pages.map((page) => page.element)),
  h("footer", {},
    h("p", {}, "Supports discussion of a dose that has already been selected. It does not replace clinical judgement or therapeutic drug monitoring."),
    h("p", {}, externalLink(`${REPOSITORY}/issues`, "Report an issue"), " · ", h("a", { href: `mailto:${SUPPORT_EMAIL}` }, "Contact"))));

window.addEventListener("hashchange", navigate);
navigate();

if (import.meta.env.DEV) {
  const { takeFlash } = await import("./ui/editor.ts");
  const message = takeFlash();
  if (message) document.querySelector("main")!.prepend(h("p", { class: "flash", role: "status" }, message));
}
