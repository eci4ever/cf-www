export interface Project {
  title: string;
  blurb: string;
  url: string;
  domain: string;
}

// Satu sumber kebenaran untuk rantaian hero dan grid "Selected work".
export const projects: Project[] = [
  {
    title: "Pintas",
    blurb: "AI gateway with pay-as-you-go credits and usage analytics.",
    url: "https://pintas.nimfi.dev",
    domain: "pintas.nimfi.dev",
  },
  {
    title: "Tapme",
    blurb: "Attendance tracking for Malaysian SMEs.",
    url: "https://tapme.nimfi.dev",
    domain: "tapme.nimfi.dev",
  },
  {
    title: "Kooper",
    blurb: "Cooperative platform — members, roles, and invitations in one place.",
    url: "https://kooper.nimfi.dev",
    domain: "kooper.nimfi.dev",
  },
  {
    title: "Kafe",
    blurb: "Ordering system for your café.",
    url: "https://cafe.nimfi.dev",
    domain: "cafe.nimfi.dev",
  },
  {
    title: "Klinik",
    blurb: "Clinic appointment booking system.",
    url: "https://klinik.nimfi.dev",
    domain: "klinik.nimfi.dev",
  },
];
