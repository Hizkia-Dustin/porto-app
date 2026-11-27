// Contact channels used by the 3D contact room.
// Leave a value empty ("") to show it as "belum diisi" instead of a broken link.
export const contact = {
  // Email shown on the sticky note (click = copy).
  email: "",
  // WhatsApp number in international format without "+" or spaces, e.g. "6281234567890".
  whatsapp: "",
  whatsappGreeting: "Halo Hizkia! Saya lihat portfolio kamu dan mau ngobrol soal project.",
  instagram: { handle: "@hzkiaa_", href: "https://instagram.com/hzkiaa_" },
  linkedin: { handle: "Hizkia Dustin", href: "https://linkedin.com/in/hizkia-dustin" },
  github: { handle: "Hizkia-Dustin", href: "https://github.com/Hizkia-Dustin" },
};

export function whatsappHref() {
  if (!contact.whatsapp) return "";
  return `https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(contact.whatsappGreeting)}`;
}
