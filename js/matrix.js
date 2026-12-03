// MatrixCanvas - Efeito Matrix fiel ao GhostSpy (GHOSTSPY.WEBSITE)
export function mountMatrixCanvas(canvasEl, { opacity = 0.525, text = "GHOSTSPY.WEBSITE" } = {}) {
  if (!canvasEl) return () => {};
  const ctx = canvasEl.getContext("2d");
  if (!ctx) return () => {};

  const fontSize = 13;
  const frameInterval = 1000 / 30;
  let drops = [];
  let lastTime = 0;
  let rafId = null;

  function resize() {
    canvasEl.width = window.innerWidth;
    canvasEl.height = window.innerHeight;
    ctx.font = `${fontSize}px monospace`;
    const cols = Math.floor(canvasEl.width / fontSize);
    drops = new Array(cols).fill(0).map(() => Math.floor(Math.random() * (canvasEl.height / fontSize)));
  }

  resize();
  canvasEl.style.opacity = String(opacity);

  function draw(now) {
    if (now - lastTime >= frameInterval) {
      ctx.fillStyle = "rgba(248, 250, 252, 0.12)";
      ctx.fillRect(0, 0, canvasEl.width, canvasEl.height);
      ctx.font = `${fontSize}px monospace`;

      for (let i = 0; i < drops.length; i++) {
        const ch = text[Math.floor(Math.random() * text.length)];
        ctx.fillStyle = i % 2 === 0 ? "rgba(14, 130, 248, 0.65)" : "rgba(13, 84, 163, 0.5)";
        ctx.fillText(ch, fontSize * i, fontSize * drops[i]);
        drops[i]++;
        if (fontSize * drops[i] > canvasEl.height && Math.random() > 0.975) {
          drops[i] = 0;
        }
      }
      lastTime = now;
    }
    rafId = requestAnimationFrame(draw);
  }

  rafId = requestAnimationFrame(draw);
  const onResize = () => resize();
  window.addEventListener("resize", onResize);

  return () => {
    if (rafId) cancelAnimationFrame(rafId);
    window.removeEventListener("resize", onResize);
  };
}
