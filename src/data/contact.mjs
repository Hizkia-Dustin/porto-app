// Contact channels used by the 3D contact room.
// Leave a value empty ("") to show it as "belum diisi" instead of a broken link.
export const contact = {
  // Email shown on the sticky note (click = copy).
  email: "hizkiadustin471@gmail.com",
  // WhatsApp number in international format without "+" or spaces, e.g. "6281234567890".
  whatsapp: "6282110039115",
  whatsappGreeting: "Halo Hizkia! Saya lihat portfolio kamu dan mau ngobrol soal project.",
  instagram: { handle: "@hizkia_dst", href: "https://www.instagram.com/hizkia_dst/" },
  linkedin: { handle: "Hizkia Dustin Sitepu", href: "https://www.linkedin.com/in/hizkia-dustin-sitepu-b77501312/" },
  github: { handle: "Hizkia-Dustin", href: "https://github.com/Hizkia-Dustin" },
};

export function whatsappHref() {
  if (!contact.whatsapp) return "";
  return `https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(contact.whatsappGreeting)}`;
}
