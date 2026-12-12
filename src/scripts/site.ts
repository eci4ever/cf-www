// Latar kepala selepas skrol, dan menu mudah alih.
const header = document.querySelector("[data-site-header]");
const menu = document.querySelector<HTMLDetailsElement>("[data-menu]");

function onScroll() {
  header?.toggleAttribute("data-scrolled", window.scrollY > 16);
}

onScroll();
window.addEventListener("scroll", onScroll, { passive: true });

// Tutup menu setelah pautan dipilih atau klik dibuat di luar panel.
menu?.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest("a")) menu.open = false;
});

document.addEventListener("click", (event) => {
  if (menu?.open && !menu.contains(event.target as Node)) menu.open = false;
});
