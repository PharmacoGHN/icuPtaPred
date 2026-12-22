import "@fontsource/outfit/latin-400.css";
import "@fontsource/outfit/latin-500.css";
import "@fontsource/outfit/latin-600.css";
import "@fontsource/outfit/latin-700.css";
import "./styles.css";
import { documentationPage } from "./ui/documentation.ts";
import { externalLink, h } from "./ui/dom.ts";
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
  { path: "docs", label: "Documentation", element: documentationPage() },
];
const links = pages.map((page) => h("a", { href: `#/${page.path}` }, page.label));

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
  h("header", { class: "topbar" },
    h("a", { class: "brand", href: "#/" },
      h("img", { src: "./hex-icuPtaPred.png", alt: "" }), h("span", {}, "ICU PTA Predictor", h("small", {}, `v${VERSION}`))),
    h("nav", { "aria-label": "Main" }, ...links)),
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
