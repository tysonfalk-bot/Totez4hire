// Simple illustrated avatars for test accounts and anyone without a photo.
// Deterministic from a seed, so the same person always gets the same picture.
import type { Express } from "express";

const skins = ["#f5d0b5", "#e8b896", "#c68e6a", "#a26a47", "#7a4b2f", "#f0c8a0"];
const hairs = ["#2b1d14", "#5a3a22", "#8b5a2b", "#c9a15b", "#1c1c1c", "#9a9a9a", "#b5452d"];
const shirts = ["#2563eb", "#16a34a", "#dc2626", "#7c3aed", "#ea580c", "#0891b2", "#4b5563", "#db2777"];
const bgs = ["#dbeafe", "#dcfce7", "#fee2e2", "#ede9fe", "#ffedd5", "#cffafe", "#f3f4f6", "#fce7f3"];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function avatarSvg(seed: string) {
  const h = hash(seed);
  const pick = <T,>(arr: T[], shift: number) => arr[(h >>> shift) % arr.length];
  const skin = pick(skins, 0);
  const hair = pick(hairs, 3);
  const shirt = pick(shirts, 6);
  const bg = pick(bgs, 9);
  const style = (h >>> 12) % 3; // short, long, cap
  const hairShape =
    style === 0
      ? `<path d="M34 46c0-14 9-22 22-22s22 8 22 22c-4-6-10-9-22-9s-18 3-22 9z" fill="${hair}"/>`
      : style === 1
        ? `<path d="M30 60c-2-22 8-36 26-36s28 14 26 36c-3-10-6-14-8-16-5 3-12 4-18 4s-13-1-18-4c-2 2-5 6-8 16z" fill="${hair}"/>`
        : `<path d="M32 44c0-13 10-20 24-20s24 7 24 20z" fill="${shirt}"/><rect x="52" y="40" width="34" height="6" rx="3" fill="${shirt}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 112 112" role="img" aria-label="Profile picture">
<rect width="112" height="112" rx="56" fill="${bg}"/>
<path d="M18 112c2-22 18-34 38-34s36 12 38 34z" fill="${shirt}"/>
<rect x="49" y="66" width="14" height="14" rx="5" fill="${skin}"/>
<circle cx="56" cy="50" r="20" fill="${skin}"/>
${hairShape}
<circle cx="49" cy="51" r="2.2" fill="#1f2937"/><circle cx="63" cy="51" r="2.2" fill="#1f2937"/>
<path d="M50 59c3 3 9 3 12 0" stroke="#1f2937" stroke-width="2" fill="none" stroke-linecap="round"/>
</svg>`;
}

export function registerAvatarRoute(app: Express) {
  app.get("/avatars/:seed.svg", (req, res) => {
    res.setHeader("Content-Type", "image/svg+xml");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.send(avatarSvg(String(req.params.seed).slice(0, 80)));
  });
}

export const avatarUrl = (seed: string) => `/avatars/${encodeURIComponent(seed)}.svg`;
