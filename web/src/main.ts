import "@fontsource/ibm-plex-mono/latin-500.css";
import "@fontsource/outfit/latin-400.css";
import "@fontsource/outfit/latin-500.css";
import "@fontsource/outfit/latin-600.css";
import "@fontsource/outfit/latin-700.css";
import "./styles/layout.css";
import "./styles/theme.css";
import { documentationPage } from "./ui/documentation.ts";
import { externalLink, h, icon } from "./ui/dom.ts";
import { libraryPage } from "./ui/library.ts";
import { ptaPage } from "./ui/pta.ts";

const VERSION = "1.1.0.2";
const REPOSITORY = "https://github.com/PharmacoGHN/icuPtaPred";
const SUPPORT_EMAIL = "romain.garreau@univ-lyon1.fr";

const pages = [
  { label: "PTA Explorer", icon: "chart-line", content: ptaPage(() => import("./data/eucast-mic.json").then((module) => module.default)) },
  { label: "Model Library", icon: "book-medical", content: libraryPage() },
  { label: "Documentation", icon: "circle-info", content: documentationPage() },
];

const links = pages.map((page, index) =>
  h("button", { type: "button", class: "nav-link", onClick: () => show(index) }, icon(page.icon), page.label));

function show(selected: number): void {
  pages.forEach((page, index) => {
    page.content.hidden = index !== selected;
    links[index]!.classList.toggle("active", index === selected);
    if (index === selected) links[index]!.setAttribute("aria-current", "page");
    else links[index]!.removeAttribute("aria-current");
  });
  // Charts size themselves on resize, which they miss while their page is hidden.
  window.dispatchEvent(new Event("resize"));
}

const footerLink = (link: HTMLElement) => {
  link.classList.add("icu-sidebar-footer__link");
  return link;
};

const sidebar = h("aside", { class: "main-sidebar" },
  h("div", { class: "icu-sidebar-brand" },
    h("img", { src: "./hex-icuPtaPred.png", alt: "", class: "icu-sidebar-brand__logo" }),
    h("div", { class: "icu-sidebar-brand__copy" },
      h("h1", { class: "icu-sidebar-brand__title" }, "ICU PTA Predictor"),
      h("span", { class: "icu-sidebar-brand__subtitle" }, "Clinical PK support"),
      h("span", { class: "icu-sidebar-brand__version" }, `v${VERSION}`))),
  h("div", { class: "icu-sidebar-nav-heading" }, "Workspace"),
  h("nav", { class: "nav-sidebar", "aria-label": "Main" }, ...links),
  h("div", { class: "sidebar-extra" },
    h("div", { class: "icu-sidebar-nav-heading" }, "Clinical workflow"),
    h("div", { class: "icu-sidebar-panel" },
      h("div", { class: "icu-sidebar-chipset" },
        ...["1 Inputs", "2 Simulate", "3 Review"].map((text) => h("span", { class: "icu-sidebar-chip" }, text))),
      h("p", { class: "icu-sidebar-panel__caption" }, "Move from patient covariates to PTA and then confirm the model context.")),
    h("div", { class: "icu-sidebar-footer" },
      h("p", { class: "icu-sidebar-footer__label" }, "Feedback or missing model"),
      footerLink(externalLink(`${REPOSITORY}/issues`, icon("github"), "Report an issue")),
      footerLink(h("a", { href: `mailto:${SUPPORT_EMAIL}` }, icon("envelope"), "Contact the admin")))));

document.querySelector("#app")!.append(sidebar, h("main", { class: "content" }, ...pages.map((page) => page.content)));
show(0);
