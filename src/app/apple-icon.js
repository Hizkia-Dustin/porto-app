import { renderHzMark } from "./_brand/hzMark";

// Ikon home screen iOS: kotak penuh, iOS yang membulatkan sudutnya.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return renderHzMark(size, { round: false });
}
