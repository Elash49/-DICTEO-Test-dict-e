// L'interrupteur des thèmes : une petite éclipse de soleil, dessinée par le téléphone (WebGL).
// En clair, la lune est à côté du soleil ; en sombre, elle est devant lui.
// Sans WebGL, l'interrupteur simple dessiné par style.css reste affiché.
(function (racine) {
  "use strict";
  const LARGEUR = 200, HAUTEUR = 130, RAYON = 12, ECART = 28;   // en points ; l'interrupteur mesure 62 × 34
  const SOMMET = "attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }";
  const DESSIN = `
precision highp float;
uniform vec2 taille; uniform float R, dx, k, t;
float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float bruit(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float nuage(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * bruit(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
// Relief lunaire : grandes mers sombres, puis cratères de trois tailles.
float crateres(vec2 p) { vec2 c = floor(p); float s = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = c + vec2(float(x), float(y)); float r = .12 + .3 * h(g + 3.7);
    float d = length(p - g - .2 - .6 * vec2(h(g), h(g + 9.1))) / r;
    s += (smoothstep(.75, 1., d) - 1.) * step(d, 1.) * .8 + exp(-pow((d - 1.05) / .13, 2.)) * .45; }
  return s; }
float relief(vec2 p) { return nuage(p * 4.) * .42 + crateres(p * 1.7) * .10 * smoothstep(.35, .7, bruit(p * 1.3 + 5.)) + crateres(p * 4.3 + 4.) * .045 * smoothstep(.3, .75, bruit(p * 2.1)) + crateres(p * 9. + 8.) * .018; }
void main() {
  // p : distance au centre du soleil, en rayons ; b : distance au bord de l'interrupteur.
  vec2 px = vec2(gl_FragCoord.x, taille.y - gl_FragCoord.y) - taille * .5, p = (px - vec2(R * 14. / 12., 0.)) / R;
  float r = length(p), nuit = smoothstep(.80, 1., k), jour = 1. - k, bord = 1. / R;
  vec2 q = abs(px / R) - vec2(14. / 12., 0.); float b = length(max(q, 0.)) - 17. / 12.;
  float dedans = 1. - smoothstep(-bord, bord, b);
  float marge = 1. - smoothstep(.62, 1., length(px / (taille * .5)));   // rien ne touche le bord du dessin

  // Le fond de l'interrupteur, creusé : ombre en haut, reflet en bas.
  vec3 ciel = mix(mix(vec3(.80, .89, .95), vec3(.34, .37, .52), smoothstep(.2, .75, k)), vec3(.016, .035, .070), smoothstep(.6, 1., k));
  float ombre = smoothstep(-.55, .05, length(max(abs(px / R + vec2(0., -.22)) - vec2(14. / 12., 0.), 0.)) - 17. / 12.);
  ciel *= 1. - ombre * .42;
  vec2 e = px / (R * .42), ie = floor(e); float tirage = h(ie + 3.);
  if (tirage > .72) { float d = length(fract(e) - .25 - .5 * vec2(h(ie + 5.), h(ie + 8.)));
    ciel += nuit * (.4 + .6 * h(ie + 2.)) * exp(-d * d * 130.) * vec3(.85, .92, 1.); }
  vec4 c = vec4(ciel, 1.) * dedans;

  // Lumière : soleil le jour, couronne pendant l'éclipse. Elle déborde un peu de l'interrupteur.
  float ha = max(r - 1., 0.), a = (exp(-ha * 1.7) * .62 + exp(-ha * 5.) * .35) * pow(jour, .8);
  vec3 lueur = vec3(1., .80, .42) * a; float opaque = a * .8;
  vec2 u = p / max(r, .001);
  float f = nuage(u * 3.2 + 7. + t * .06) * .75 + nuage(u * 8. + r * .3) * .5;
  lueur += nuit * (vec3(.84, .91, 1.) * pow(f, 2.) * 1.35 * exp(-ha * 1.9) + vec3(1., .95, .88) * exp(-ha * 9.) * .9);
  opaque += nuit * exp(-ha * 2.5) * .35;
  float g = exp(-pow((abs(dx) - .13) / .085, 2.)) * smoothstep(0., .06, abs(dx)); vec2 v = p - vec2(1., .05); float dv = length(v);
  vec3 eclat = g * (vec3(1., .95, .84) * .10 / (dv * dv + .05) + vec3(1., .85, .6) * .30 * exp(-dv * 1.1));
  c.rgb = c.rgb * (1. - opaque * marge) + lueur * marge; c.a = max(c.a, opaque * marge);

  // Soleil, puis lune
  c = mix(c, vec4(mix(vec3(1., .80, .36), vec3(1., .99, .90), sqrt(max(1. - r * r * .96, 0.))), 1.), 1. - smoothstep(1. - bord, 1. + bord, r));
  vec2 m = p - vec2(dx, 0.); float lm = length(m);
  if (lm < 1. + bord) {
    float z = sqrt(max(1. - lm * lm, 0.)); vec2 s = m * (1. + .28 * lm * lm) + 3.3; float o = .03, re = relief(s);
    vec3 n = normalize(vec3(m - vec2(relief(s + vec2(o, 0)) - re, relief(s + vec2(0, o)) - re) / o * .16, z + .001));
    float l = max(dot(n, normalize(vec3(.62, -.25, .74))), 0.);
    float teinte = .50 + .55 * smoothstep(.34, .62, nuage(s * 1.35 + 2.));
    vec3 lune = mix(vec3(.93, .92, .90) * teinte * (.22 + .98 * l), vec3(.010, .013, .022), smoothstep(.05, .9, k));
    c = mix(c, vec4(lune, 1.), 1. - smoothstep(1. - bord, 1. + bord, lm)); }
  c.rgb += eclat * marge; c.a = max(c.a, min(g * .5 / (dv * dv * 3. + 1.), 1.) * marge);
  gl_FragColor = vec4(min(c.rgb, 1.), min(c.a, 1.));
}`;

  const doux = (a, b, x) => { x = Math.min(Math.max((x - a) / (b - a), 0), 1); return x * x * (3 - 2 * x); };
  let scene = null, enCours = null, etatSombre = true;

  function preparer(bouton) {
    const fond = document.createElement("canvas"), eclats = document.createElement("canvas"), e = Math.min(racine.devicePixelRatio || 1, 3);
    for (const c of [fond, eclats]) { c.width = LARGEUR * e; c.height = HAUTEUR * e; c.className = "eclipse"; }
    const gl = fond.getContext("webgl", { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
    if (!gl) return null;
    const prog = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, SOMMET], [gl.FRAGMENT_SHADER, DESSIN]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(prog)); return null; }
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const u = {};
    for (const n of ["taille", "R", "dx", "k", "t"]) u[n] = gl.getUniformLocation(prog, n);
    bouton.append(fond, eclats);
    bouton.classList.add("anime");   // masque l'interrupteur simple
    fond.addEventListener("webglcontextlost", () => {
      fond.remove(); eclats.remove(); bouton.classList.remove("anime"); scene = null;
      if (enCours) enCours.finir();
    });
    return { fond, gl, u, e, trait: eclats.getContext("2d") };
  }

  // Quelques étincelles, emportées en spirale tout près de l'interrupteur.
  function creerEtincelles(sombre) {
    const couleurs = sombre ? ["#ffffff", "#c9d8ff", "#a79bff", "#ffd592"] : ["#ff9d3c", "#ffb84d", "#ff7f3c", "#fff3d0"];
    return Array.from({ length: 46 }, () => ({
      a: Math.random() * 6.283, r: RAYON * (1.1 + Math.random() * .6), v: RAYON * (.5 + Math.random() * 1.5), w: 1.4 + Math.random() * 2.4,
      d: Math.random() * .14, l: .4 + Math.random() * .45, e: .5 + Math.random() * .7, c: couleurs[Math.floor(Math.random() * 4)]
    }));
  }

  // avance : 0 = lune à côté du soleil, 1 = éclipse totale ; x : secondes depuis le départ des étincelles.
  function dessiner(s, avance, t, etincelles, x) {
    const { gl, u, e, fond, trait } = s, dx = (avance - 1) * ECART / RAYON;
    gl.viewport(0, 0, fond.width, fond.height);
    gl.uniform2f(u.taille, fond.width, fond.height); gl.uniform1f(u.R, RAYON * e); gl.uniform1f(u.dx, dx);
    gl.uniform1f(u.k, 1 - doux(.05, 1.8, Math.abs(dx))); gl.uniform1f(u.t, t);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    trait.setTransform(e, 0, 0, e, 0, 0);
    trait.clearRect(0, 0, LARGEUR, HAUTEUR);
    if (!etincelles || x <= 0) return;
    trait.lineCap = "round";
    const lieu = (n, q) => { const f = 1 - Math.pow(1 - q, 2.2), r = n.r + n.v * f, a = n.a + n.w * f; return [LARGEUR / 2 + 14 + Math.cos(a) * r, HAUTEUR / 2 + Math.sin(a) * r]; };
    for (const n of etincelles) {
      const q = (x - n.d) / n.l;
      if (q <= 0 || q >= 1) continue;
      trait.globalAlpha = Math.sin(Math.PI * q) * .85;
      trait.strokeStyle = n.c; trait.lineWidth = n.e;
      trait.beginPath(); trait.moveTo(...lieu(n, Math.max(q - .08, 0))); trait.lineTo(...lieu(n, q)); trait.stroke();
    }
    trait.globalAlpha = 1;
  }

  const poser = () => { if (scene && !enCours) dessiner(scene, etatSombre ? 1 : 0, 0); };
  function installer(bouton, sombre) {
    etatSombre = sombre;
    scene = preparer(bouton);
    poser();
    document.addEventListener("visibilitychange", poser);
  }

  // « basculer » change le thème de l'appli, au moment où la lune couvre (ou découvre) le soleil.
  function jouer(sombre, basculer) {
    if (enCours) return;
    etatSombre = sombre;
    if (!scene || matchMedia("(prefers-reduced-motion: reduce)").matches) { basculer(); return poser(); }
    const duree = 1.7, etincelles = creerEtincelles(sombre);
    let debut = 0, bascule = false, image = 0;
    const changer = () => { if (!bascule) { bascule = true; basculer(); } };
    const finir = () => {
      if (!enCours) return;
      enCours = null;
      cancelAnimationFrame(image);
      clearTimeout(secours);
      document.removeEventListener("visibilitychange", finir);
      changer();
      poser();
    };
    const secours = setTimeout(finir, duree * 1000 + 1000);   // si le téléphone ne dessine plus
    enCours = { finir };
    document.addEventListener("visibilitychange", finir);
    const suivante = h => {
      if (!enCours) return;
      debut = debut || h;
      const p = (h - debut) / 1000 / duree;
      if (p >= 1) return finir();
      const avance = sombre ? doux(0, .52, p) : 1 - doux(0, .52, p);
      dessiner(scene, avance, (p - 1) * duree, etincelles, (p - (sombre ? .42 : .12)) * duree);
      if (p >= (sombre ? .30 : .14)) changer();
      image = requestAnimationFrame(suivante);
    };
    image = requestAnimationFrame(suivante);
  }

  racine.Eclipse = { installer, jouer, essai: { doux, dessiner, creerEtincelles, scene: () => scene } };
})(self);
