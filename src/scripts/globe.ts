import { projects } from "../data/projects";

/*
  Globus rangkaian pada hero — hiasan semata, bukan data sebenar.
  Titik-titik membentuk satu sfera yang berputar perlahan. Di muka depannya
  terletak rantaian lima blok — produk sebenar Nimfi.dev — yang disambung
  antara satu sama lain, dan satu denyut cahaya bergerak sepanjang rantaian itu.
  Rantaian tidak ikut berputar supaya semua label sentiasa boleh dibaca.
*/

type Vec3 = [x: number, y: number, z: number];
type Spin = [cos: number, sin: number];

const SPIN_SECONDS = 64; // Satu pusingan penuh bagi sfera titik.
const SWAY_SECONDS = 18; // Rantaian hayun perlahan ke kiri dan kanan.
const SWAY_DEGREES = 6;
const PULSE_SECONDS = 6; // Satu kitaran denyut: bergerak, kemudian rehat di hujung rantaian.
const PULSE_TRAVEL = 4.4; // Daripadanya, tempoh denyut bergerak.
const TRAVEL_WIDTH = 0.12; // Panjang ekor denyut, sebagai pecahan rantaian.
const LINK_SEGMENTS = 36;

// Kedudukan blok di muka depan sfera: dibaca dari kiri ke kanan secara zig-zag,
// mengikut latitud tengah pandangan (lihat senget pandangan di bawah).
const LATITUDES = [26, -2, 32, -4, 22];
const LONGITUDES = [144, 117, 90, 63, 36];

const CHAIN = "79, 111, 148";
const BLUE = [94, 127, 166];
const FRESH = [216, 225, 233];
const INK = "21, 36, 61";

// Masa (saat) yang dipakai untuk bingkai pegun: semua blok sudah muncul, denyut di tengah jalan.
const STILL_TIME = 3;

const canvas = document.querySelector<HTMLCanvasElement>("[data-globe]");
const toggle = document.querySelector<HTMLButtonElement>("[data-globe-toggle]");
const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
const context = canvas?.getContext("2d");

if (canvas && context) {
  const ctx = context;

  let dots: Vec3[] = [];
  let nodes: Vec3[] = [];
  let path: Vec3[] = [];
  let glow: CanvasGradient;

  let width = 0;
  let height = 0;
  let radius = 0;
  let centreX = 0;
  let centreY = 0;
  let blockSize = 36;
  let labelSize = 8.6;

  // Pandangan senget sedikit dari atas (17°), dan paksinya condong supaya globus kelihatan hidup.
  const cosTiltX = Math.cos(0.3);
  const sinTiltX = Math.sin(0.3);
  const cosTiltZ = Math.cos(-0.26);
  const sinTiltZ = Math.sin(-0.26);

  let time = 0;
  let lastTime = 0;
  let frame = 0;
  let running = true;
  let visible = true;

  const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

  // Kenyal sikit ketika blok muncul.
  const easeOutBack = (progress: number) => {
    const pull = 1.4;
    return 1 + (pull + 1) * Math.pow(progress - 1, 3) + pull * Math.pow(progress - 1, 2);
  };

  const mix = (from: number[], to: number[], t: number) =>
    `rgb(${Math.round(from[0] + (to[0] - from[0]) * t)},${Math.round(from[1] + (to[1] - from[1]) * t)},${Math.round(
      from[2] + (to[2] - from[2]) * t,
    )})`;

  function surfacePoint(latitude: number, longitude: number): Vec3 {
    const lat = (latitude * Math.PI) / 180;
    const lon = (longitude * Math.PI) / 180;
    return [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];
  }

  // Titik yang jaraknya sekata di seluruh permukaan sfera.
  function fibonacciSphere(count: number): Vec3[] {
    const golden = Math.PI * (3 - Math.sqrt(5));
    return Array.from({ length: count }, (_, i) => {
      const y = 1 - (2 * i) / (count - 1);
      const ring = Math.sqrt(1 - y * y);
      const angle = golden * i;
      return [Math.cos(angle) * ring, y, Math.sin(angle) * ring];
    });
  }

  // Lengkung di permukaan sfera dari a ke b, diangkat sikit supaya ternyata di atas titik-titik.
  function arc(a: Vec3, b: Vec3, lift: number, segments: number): Vec3[] {
    const omega = Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
    const sine = Math.sin(omega);
    return Array.from({ length: segments + 1 }, (_, i) => {
      const t = i / segments;
      const altitude = 1 + lift * Math.sin(Math.PI * t);
      const scaleA = (Math.sin((1 - t) * omega) / sine) * altitude;
      const scaleB = (Math.sin(t * omega) / sine) * altitude;
      return [a[0] * scaleA + b[0] * scaleB, a[1] * scaleA + b[1] * scaleB, a[2] * scaleA + b[2] * scaleB];
    });
  }

  // Putaran mengikut paksi Y, kemudian senget pandangan. Z = kedalaman, -1 (belakang) hingga 1 (depan).
  function view(point: Vec3, [cos, sin]: Spin): [number, number, number] {
    const x = point[0] * cos + point[2] * sin;
    const z = point[2] * cos - point[0] * sin;
    // Utara kekal di atas skrin; kedalaman 1 ialah titik paling hampir dengan pandangan.
    const y = point[1] * cosTiltX - z * sinTiltX;
    return [
      centreX + (x * cosTiltZ - y * sinTiltZ) * radius,
      centreY - (x * sinTiltZ + y * cosTiltZ) * radius,
      point[1] * sinTiltX + z * cosTiltX,
    ];
  }

  const spinAt = (angle: number): Spin => [Math.cos(angle), Math.sin(angle)];

  function buildScene() {
    // Satu blok bagi setiap produk, diiringi satu sama lain sepanjang rantaian.
    nodes = projects.map((_, i) => surfacePoint(LATITUDES[i % LATITUDES.length], LONGITUDES[i % LONGITUDES.length]));
    path = [];
    for (let i = 0; i < nodes.length - 1; i++) {
      const points = arc(nodes[i], nodes[i + 1], 0.07, LINK_SEGMENTS);
      if (i) points.shift();
      path.push(...points);
    }

    glow = ctx.createRadialGradient(centreX, centreY, 0, centreX, centreY, radius);
    glow.addColorStop(0, "rgba(94, 127, 166, 0.16)");
    glow.addColorStop(0.72, "rgba(94, 127, 166, 0.05)");
    glow.addColorStop(1, "rgba(94, 127, 166, 0)");
  }

  function render(at: number) {
    ctx.clearRect(0, 0, width, height);
    const spin = spinAt((2 * Math.PI * at) / SPIN_SECONDS);
    const sway = spinAt(((SWAY_DEGREES * Math.PI) / 180) * Math.sin((2 * Math.PI * at) / SWAY_SECONDS));

    // 1. Kecerahan lembut di belakang sfera dan garis tepinya.
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(centreX, centreY, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // 2. Titik sfera — dikumpulkan mengikut kecerahan supaya boleh dilukis berkelompok.
    const buckets = Array.from({ length: 12 }, (_, level) => {
      const front = level >= 6;
      const t = front ? (level - 6) / 5 : (level + 1) / 6;
      return {
        alpha: front ? 0.07 + 0.42 * t : 0.06 * t,
        size: front ? 1.3 + 0.6 * t : 1,
        points: [] as [number, number][],
      };
    });

    for (const dot of dots) {
      const [x, y, z] = view(dot, spin);
      buckets[z >= 0 ? 6 + Math.floor(z * 5.99) : Math.floor((1 + z) * 5.99)].points.push([x, y]);
    }

    for (const { alpha, size, points } of buckets) {
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      for (const [x, y] of points) {
        ctx.moveTo(x + size, y);
        ctx.arc(x, y, size, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    // 3. Rantai, denyut cahaya, kemudian blok di atasnya.
    const route = path.map((point) => view(point, sway));
    const last = nodes.length - 1;
    const cycle = at % PULSE_SECONDS;
    const progress = Math.min(1, cycle / PULSE_TRAVEL);
    // 0 ketika denyut tiba di blok terakhir, kemudian naik kepada 1 sambil kilatnya reda.
    const flash = clamp01((cycle - PULSE_TRAVEL) / 0.9);
    const lit = 1 - flash;

    ctx.lineCap = "round";
    ctx.lineWidth = 1.75;
    for (let i = 0; i < route.length - 1; i++) {
      const depth = (route[i][2] + route[i + 1][2]) / 2;
      ctx.strokeStyle = `rgba(${CHAIN},${(0.4 + 0.4 * depth).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(route[i][0], route[i][1]);
      ctx.lineTo(route[i + 1][0], route[i + 1][1]);
      ctx.stroke();
    }

    if (progress > 0) {
      // Ekor denyut.
      for (let i = 0; i < route.length - 1; i++) {
        const trail = (progress - (i + 0.5) / (route.length - 1)) / TRAVEL_WIDTH;
        if (trail < 0 || trail > 1) continue;
        ctx.strokeStyle = `rgba(216, 225, 233, ${((1 - trail) ** 3 * 0.95).toFixed(3)})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(route[i][0], route[i][1]);
        ctx.lineTo(route[i + 1][0], route[i + 1][1]);
        ctx.stroke();
      }

      // Kepala denyut.
      if (progress < 1) {
        const position = progress * (route.length - 1);
        const index = Math.min(route.length - 2, Math.floor(position));
        const between = position - index;
        const x = route[index][0] + (route[index + 1][0] - route[index][0]) * between;
        const y = route[index][1] + (route[index + 1][1] - route[index][1]) * between;
        ctx.fillStyle = "rgba(216, 225, 233, 0.22)";
        ctx.beginPath();
        ctx.arc(x, y, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(216, 225, 233, 1)";
        ctx.beginPath();
        ctx.arc(x, y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.font = `700 ${labelSize}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    nodes.forEach((node, i) => {
      const [x, y, z] = view(node, sway);
      const appear = clamp01((at - 0.35 * i - 0.2) / 0.45);
      if (appear <= 0) return;
      const scale = (0.78 + 0.22 * z) * (0.4 + 0.6 * easeOutBack(appear));
      const half = (blockSize / 2) * scale;

      ctx.globalAlpha = appear;
      ctx.fillStyle = i === last ? mix(BLUE, FRESH, lit) : `rgb(${BLUE.join(",")})`;
      ctx.beginPath();
      ctx.roundRect(x - half, y - half, half * 2, half * 2, 5 * scale);
      ctx.fill();

      // Cincin mengembang pada blok terakhir apabila denyut tiba.
      if (i === last && flash < 1) {
        ctx.strokeStyle = `rgba(216, 225, 233, ${(lit * 0.55).toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, half + flash * blockSize * 1.4, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Label hilang hanya pada blok yang terlalu kecil untuk diisi huruf.
      if (appear > 0.85 && labelSize >= 6) {
        ctx.fillStyle = `rgba(${INK},${Math.min(1, z * 3).toFixed(3)})`;
        ctx.fillText(projects[i].title.toLowerCase(), x, y + 0.5);
      }
    });

    ctx.globalAlpha = 1;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (matchMedia("(min-width: 64rem)").matches) {
      // Desktop: separuh kanan hero, globus di tengah dan di bawah kepala halaman (80px).
      radius = Math.min(0.42 * width, (height - 160) / 2);
      centreY = height / 2;
    } else {
      // Mudah alih: jalur di atas teks, di bawah kepala halaman.
      radius = Math.min(0.42 * width, (height - 108) / 2);
      centreY = 100 + radius;
    }

    centreX = width * 0.52;
    blockSize = Math.max(24, Math.min(36, radius * 0.2));
    labelSize = blockSize * 0.24;
    dots = fibonacciSphere(Math.max(600, Math.min(1700, Math.round(radius * 5))));

    buildScene();
    render(STILL_TIME);
  }

  function halt() {
    cancelAnimationFrame(frame);
    frame = 0;
    // Supaya jam tidak melompat apabila animasi disambung semula.
    lastTime = 0;
  }

  function schedule() {
    if (running && visible && !motionPreference.matches && !frame) {
      frame = requestAnimationFrame(tick);
    }
  }

  function tick(now: number) {
    frame = 0;
    if (lastTime) time += Math.min(now - lastTime, 100) / 1000;
    lastTime = now;
    render(time);
    schedule();
  }

  function setRunning(next: boolean) {
    running = next;
    toggle?.setAttribute("aria-label", next ? "Pause animation" : "Play animation");
    toggle?.querySelector("[data-globe-pause]")?.classList.toggle("hidden", !next);
    toggle?.querySelector("[data-globe-play]")?.classList.toggle("hidden", next);
    halt();
    schedule();
  }

  function applyMotionPreference() {
    if (motionPreference.matches) {
      // Tanpa gerakan: satu bingkai pegun sudah memadai.
      halt();
      if (toggle) toggle.hidden = true;
      render(STILL_TIME);
    } else {
      if (toggle) toggle.hidden = false;
      schedule();
    }
  }

  toggle?.addEventListener("click", () => setRunning(!running));
  motionPreference.addEventListener("change", applyMotionPreference);

  // Hentikan lukisan apabila globus telah skrol keluar dari skrin.
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    halt();
    schedule();
  }).observe(canvas);

  new ResizeObserver(resize).observe(canvas);

  resize();
  applyMotionPreference();
}
