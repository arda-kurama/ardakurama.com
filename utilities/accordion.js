const accordionPanels = Array.from(
  document.querySelectorAll("[data-accordion]")
);
const accordionToggles = accordionPanels.map((panel) =>
  panel.querySelector(".section-toggle")
);
const prefersReducedMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)"
);
const accordionRoot = document.documentElement;
const navbar = document.querySelector(".navbar");

function setPanelState(panel, isOpen) {
  const toggle = panel.querySelector(".section-toggle");
  const content = panel.querySelector(".section-content");

  panel.classList.toggle("is-open", isOpen);
  toggle.setAttribute("aria-expanded", String(isOpen));
  content.toggleAttribute("inert", !isOpen);
}

function replaceHash(hash = "") {
  const nextUrl = `${window.location.pathname}${window.location.search}${hash}`;
  window.history.replaceState(null, "", nextUrl);
}

function scrollToPanel(panel, behavior = "smooth") {
  const navbarHeight = navbar?.getBoundingClientRect().height ?? 0;
  const scrollOffset = navbarHeight + 20;
  const panelTop = panel.getBoundingClientRect().top + window.scrollY;

  window.scrollTo({
    top: Math.max(0, panelTop - scrollOffset),
    behavior: prefersReducedMotion.matches ? "auto" : behavior
  });
}

function openPanel(panel, options = {}) {
  const { updateHash = true } = options;

  accordionPanels.forEach((candidate) => {
    setPanelState(candidate, candidate === panel);
  });

  if (updateHash) replaceHash(`#${panel.id}`);
}

function navigateToPanel(panel, options = {}) {
  const { updateHash = true } = options;

  accordionRoot.classList.add("accordion-jump");

  accordionPanels.forEach((candidate) => {
    setPanelState(candidate, candidate === panel);
  });

  if (updateHash) replaceHash(`#${panel.id}`);

  // Resolve the accordion into its final layout before calculating the
  // destination. This prevents a closing panel from moving the target after
  // scrolling has started.
  void accordionRoot.offsetHeight;
  scrollToPanel(panel);

  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      accordionRoot.classList.remove("accordion-jump");
    });
  });
}

function closePanel(panel) {
  setPanelState(panel, false);

  if (window.location.hash === `#${panel.id}`) replaceHash();
}

accordionPanels.forEach((panel, index) => {
  const toggle = accordionToggles[index];

  setPanelState(panel, false);

  toggle.addEventListener("click", () => {
    if (panel.classList.contains("is-open")) {
      closePanel(panel);
      return;
    }

    openPanel(panel);
  });

  toggle.addEventListener("keydown", (event) => {
    let destinationIndex;

    if (event.key === "ArrowDown") destinationIndex = index + 1;
    if (event.key === "ArrowUp") destinationIndex = index - 1;
    if (event.key === "Home") destinationIndex = 0;
    if (event.key === "End") destinationIndex = accordionToggles.length - 1;

    if (destinationIndex === undefined) return;

    event.preventDefault();
    const wrappedIndex =
      (destinationIndex + accordionToggles.length) % accordionToggles.length;
    accordionToggles[wrappedIndex].focus();
  });
});

function getPanelFromHash() {
  let requestedId;

  try {
    requestedId = decodeURIComponent(window.location.hash.slice(1));
  } catch {
    return null;
  }

  const id = requestedId === "highlights" ? "projects" : requestedId;
  return id ? document.getElementById(id) : null;
}

const initialPanel = getPanelFromHash();

accordionRoot.classList.add("accordion-jump");

if (initialPanel?.matches("[data-accordion]")) {
  openPanel(initialPanel, { updateHash: false });
  if (window.location.hash === "#highlights") replaceHash("#projects");
}

accordionRoot.classList.add("accordion-ready");

window.requestAnimationFrame(() => {
  if (initialPanel?.matches("[data-accordion]")) {
    scrollToPanel(initialPanel, "auto");
  }

  window.requestAnimationFrame(() => {
    accordionRoot.classList.remove("accordion-jump");
  });
});

document.querySelectorAll('.nav-item[href*="#"]').forEach((link) => {
  link.addEventListener("click", (event) => {
    const destination = document.querySelector(link.hash);

    if (!destination?.matches("[data-accordion]")) return;

    event.preventDefault();
    navigateToPanel(destination);
  });
});

window.addEventListener("hashchange", () => {
  const destination = getPanelFromHash();

  if (destination?.matches("[data-accordion]")) {
    navigateToPanel(destination, { updateHash: false });
    if (window.location.hash === "#highlights") replaceHash("#projects");
  }
});
