const reducedMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)"
).matches;

if (reducedMotion) {
  document.querySelector("#typed").textContent = document
    .querySelector("#typed-strings p")
    .textContent.trim();
} else {
  new Typed("#typed", {
    stringsElement: "#typed-strings",
    smartBackspace: true,
    typeSpeed: 30,
    backSpeed: 40,
    backDelay: 2500,
    loop: true,
    loopCount: Infinity,
  });
}
