// A piece that moves travels there instead of blinking across. The piece is
// already drawn where it landed; this plays it in from where it came from.
// `lift` is the element raised above its neighbours while it travels.
export function glide(node, dx, dy, lift = node, ms = 260) {
  if (!node?.animate || (!dx && !dy)) return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  lift.style.zIndex = "3";
  node
    .animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }], {
      duration: ms,
      easing: "cubic-bezier(0.22, 0.8, 0.3, 1)",
    })
    .finished.catch(() => {})
    .finally(() => {
      lift.style.zIndex = "";
    });
}
