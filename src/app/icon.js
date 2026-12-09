import { renderHzMark } from "./_brand/hzMark";

// Favicon tab browser.
export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
  return renderHzMark(size, { round: true });
}
