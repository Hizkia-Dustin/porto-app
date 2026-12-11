// House arrow, drawn in the portfolio's callout language: a square dot at the tail, a hairline
// shaft and a sharp open head (the same dot → leader line used by the exhibit callouts).
// It inherits the text colour and nudges along its own direction when its link or button is hovered.
const SHAPES = {
  right: { dot: [1, 7], shaft: "M4 8H14", head: "M10 4L14 8L10 12" },
  left: { dot: [13, 7], shaft: "M12 8H2", head: "M6 4L2 8L6 12" },
  out: { dot: [1, 13], shaft: "M4 12L13 3", head: "M6.5 3H13V9.5" },
  down: { dot: [7, 1], shaft: "M8 4V14", head: "M4 10L8 14L12 10" },
};

export default function HzArrow({ direction = "right", size = 14, className = "" }) {
  const shape = SHAPES[direction] ?? SHAPES.right;
  return (
    <svg
      className={`hz-arrow ${className}`.trim()}
      data-direction={direction}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      focusable="false"
    >
      <rect x={shape.dot[0]} y={shape.dot[1]} width="2" height="2" fill="currentColor" stroke="none" />
      <path d={shape.shaft} vectorEffect="non-scaling-stroke" />
      <path d={shape.head} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
