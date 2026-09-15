(() => {
  "use strict";

  const canvas = document.querySelector("#tesseract-canvas");
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  if (!canvas || reduceMotion) return;

  const context = canvas.getContext("2d", { alpha: true });
  const frameInterval = 1000 / 30;
  const palette = [
    { rgb: "128, 255, 212", weight: 3 },
    { rgb: "240, 248, 255", weight: 2 },
    { rgb: "95, 158, 160", weight: 1 },
  ];
  const rotationPlanes = [
    [0, 1],
    [0, 2],
    [0, 3],
    [1, 2],
    [1, 3],
    [2, 3],
  ];
  const vertices = createVertices();
  const edges = createEdges();

  let width = 0;
  let height = 0;
  let tesseracts = [];
  let animationFrame = 0;
  let resizeFrame = 0;
  let previousTime = 0;
  let previousDrawTime = 0;
  let isVisible = true;

  function createVertices() {
    return new Float32Array(
      Array.from({ length: 16 }, (_, index) => [
        index & 1 ? 1 : -1,
        index & 2 ? 1 : -1,
        index & 4 ? 1 : -1,
        index & 8 ? 1 : -1,
      ]).flat()
    );
  }

  function createEdges() {
    const result = [];

    for (let vertex = 0; vertex < 16; vertex += 1) {
      for (let axis = 0; axis < 4; axis += 1) {
        const neighbor = vertex ^ (1 << axis);
        if (vertex < neighbor) result.push(vertex, neighbor);
      }
    }

    return new Uint8Array(result);
  }

  function random(min, max) {
    return min + Math.random() * (max - min);
  }

  function signedRandom(min, max) {
    return random(min, max) * (Math.random() < 0.5 ? -1 : 1);
  }

  function chooseColor() {
    const totalWeight = palette.reduce((sum, color) => sum + color.weight, 0);
    let selection = Math.random() * totalWeight;

    for (const color of palette) {
      selection -= color.weight;
      if (selection <= 0) return color.rgb;
    }

    return palette[0].rgb;
  }

  function createTesseract(index) {
    const featured = index < 2;
    const viewportScale = width < 600 ? 0.7 : width < 1000 ? 0.85 : 1;
    const size =
      (featured ? random(72, 102) : random(32, 62)) * viewportScale;

    return {
      x: featured ? width * (index === 0 ? 0.84 : 0.68) : random(0, width),
      y: featured ? height * (index === 0 ? 0.27 : 0.76) : random(0, height),
      size,
      featured,
      color: chooseColor(),
      opacity: featured ? random(0.16, 0.22) : random(0.15, 0.3),
      velocityX: signedRandom(0.018, 0.034),
      velocityY: signedRandom(0.016, 0.03),
      angles: rotationPlanes.map(() => random(0, Math.PI * 2)),
      rotationSpeed: rotationPlanes.map(() => signedRandom(0.0002, 0.00042)),
      cosines: new Float32Array(6),
      sines: new Float32Array(6),
      projected: new Float32Array(16 * 3),
    };
  }

  function projectTesseract(tesseract) {
    for (let plane = 0; plane < 6; plane += 1) {
      tesseract.cosines[plane] = Math.cos(tesseract.angles[plane]);
      tesseract.sines[plane] = Math.sin(tesseract.angles[plane]);
    }

    for (let vertex = 0; vertex < 16; vertex += 1) {
      const vertexOffset = vertex * 4;
      let x = vertices[vertexOffset];
      let y = vertices[vertexOffset + 1];
      let z = vertices[vertexOffset + 2];
      let w = vertices[vertexOffset + 3];

      let first = x;
      let second = y;
      x = first * tesseract.cosines[0] - second * tesseract.sines[0];
      y = first * tesseract.sines[0] + second * tesseract.cosines[0];

      first = x;
      second = z;
      x = first * tesseract.cosines[1] - second * tesseract.sines[1];
      z = first * tesseract.sines[1] + second * tesseract.cosines[1];

      first = x;
      second = w;
      x = first * tesseract.cosines[2] - second * tesseract.sines[2];
      w = first * tesseract.sines[2] + second * tesseract.cosines[2];

      first = y;
      second = z;
      y = first * tesseract.cosines[3] - second * tesseract.sines[3];
      z = first * tesseract.sines[3] + second * tesseract.cosines[3];

      first = y;
      second = w;
      y = first * tesseract.cosines[4] - second * tesseract.sines[4];
      w = first * tesseract.sines[4] + second * tesseract.cosines[4];

      first = z;
      second = w;
      z = first * tesseract.cosines[5] - second * tesseract.sines[5];
      w = first * tesseract.sines[5] + second * tesseract.cosines[5];

      const scale4d = 5 / (5 - w);
      const x3d = x * scale4d;
      const y3d = y * scale4d;
      const z3d = z * scale4d;
      const scale3d = 8 / (8 - z3d);
      const projectedOffset = vertex * 3;

      tesseract.projected[projectedOffset] =
        tesseract.x + x3d * scale3d * tesseract.size;
      tesseract.projected[projectedOffset + 1] =
        tesseract.y + y3d * scale3d * tesseract.size;
      tesseract.projected[projectedOffset + 2] = scale4d * scale3d;
    }
  }

  function updateTesseract(tesseract, elapsed) {
    tesseract.x += tesseract.velocityX * elapsed;
    tesseract.y += tesseract.velocityY * elapsed;

    for (let plane = 0; plane < 6; plane += 1) {
      tesseract.angles[plane] += tesseract.rotationSpeed[plane] * elapsed;
    }

    const margin = tesseract.size * 3;
    if (tesseract.x < -margin) tesseract.x = width + margin;
    if (tesseract.x > width + margin) tesseract.x = -margin;
    if (tesseract.y < -margin) tesseract.y = height + margin;
    if (tesseract.y > height + margin) tesseract.y = -margin;
  }

  function drawConnections() {
    const maximumDistance = Math.min(320, width * 0.25);

    context.beginPath();
    for (let first = 0; first < tesseracts.length; first += 1) {
      for (let second = first + 1; second < tesseracts.length; second += 1) {
        const firstTesseract = tesseracts[first];
        const secondTesseract = tesseracts[second];
        const distance = Math.hypot(
          firstTesseract.x - secondTesseract.x,
          firstTesseract.y - secondTesseract.y
        );

        if (distance >= maximumDistance) continue;
        context.moveTo(firstTesseract.x, firstTesseract.y);
        context.lineTo(secondTesseract.x, secondTesseract.y);
      }
    }

    context.strokeStyle = "rgba(128, 255, 212, 0.055)";
    context.lineWidth = 0.7;
    context.stroke();
  }

  function drawTesseract(tesseract) {
    projectTesseract(tesseract);

    context.beginPath();
    for (let edge = 0; edge < edges.length; edge += 2) {
      const start = edges[edge] * 3;
      const end = edges[edge + 1] * 3;
      context.moveTo(
        tesseract.projected[start],
        tesseract.projected[start + 1]
      );
      context.lineTo(
        tesseract.projected[end],
        tesseract.projected[end + 1]
      );
    }

    context.strokeStyle = `rgba(${tesseract.color}, ${tesseract.opacity})`;
    context.lineWidth = tesseract.featured ? 1.15 : 0.85;
    context.stroke();

    context.fillStyle = `rgba(${tesseract.color}, ${tesseract.opacity * 0.9})`;
    for (let vertex = 0; vertex < 16; vertex += 1) {
      const offset = vertex * 3;
      const radius = Math.max(
        0.7,
        Math.min(1.6, tesseract.projected[offset + 2])
      );
      context.fillRect(
        tesseract.projected[offset] - radius / 2,
        tesseract.projected[offset + 1] - radius / 2,
        radius,
        radius
      );
    }
  }

  function render(time) {
    animationFrame = 0;
    if (!isVisible || document.hidden) return;

    const timeSinceDraw = time - previousDrawTime;
    if (timeSinceDraw < frameInterval) {
      animationFrame = window.requestAnimationFrame(render);
      return;
    }

    const elapsed = Math.min(time - previousTime || frameInterval, 50);
    previousTime = time;
    previousDrawTime = time - (timeSinceDraw % frameInterval);

    context.clearRect(0, 0, width, height);
    drawConnections();

    for (const tesseract of tesseracts) {
      updateTesseract(tesseract, elapsed);
      drawTesseract(tesseract);
    }

    animationFrame = window.requestAnimationFrame(render);
  }

  function startAnimation() {
    if (animationFrame || !isVisible || document.hidden) return;
    previousTime = performance.now();
    previousDrawTime = 0;
    animationFrame = window.requestAnimationFrame(render);
  }

  function stopAnimation() {
    window.cancelAnimationFrame(animationFrame);
    animationFrame = 0;
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;

    const maximumPixelRatio = width < 768 ? 1 : 1.5;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, maximumPixelRatio);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    const count = Math.max(4, Math.min(7, Math.round(width / 240)));
    tesseracts = Array.from({ length: count }, (_, index) =>
      createTesseract(index)
    );
  }

  function handleResize() {
    window.cancelAnimationFrame(resizeFrame);
    resizeFrame = window.requestAnimationFrame(() => {
      resize();
      startAnimation();
    });
  }

  function handleVisibilityChange() {
    if (document.hidden) stopAnimation();
    else startAnimation();
  }

  resize();

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(([entry]) => {
      isVisible = entry.isIntersecting;
      if (isVisible) startAnimation();
      else stopAnimation();
    });
    observer.observe(canvas);
  } else {
    startAnimation();
  }

  window.addEventListener("resize", handleResize, { passive: true });
  document.addEventListener("visibilitychange", handleVisibilityChange);
})();
