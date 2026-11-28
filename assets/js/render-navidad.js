import { ENLACES } from "./config.js";
import { cargarCatalogo, promoActiva, resolverImagen, resolverImagenTarjeta, onerrorImagen, formatearPrecio, precioAntesMin } from "./data.js";
import { construirUrlWhatsApp, numeroWhatsApp } from "./whatsapp.js";
import { urlPublicaProducto } from "./slug.js";
import { track } from "./analytics.js";

// Catalogo de Navidad en forma de libro. Lee el MISMO catalogo.json de la tienda (stock y precios reales).
// Que productos entran:
//   1) ?etiqueta=NUMERO en el enlace (para pruebas), o
//   2) la etiqueta de la promo activa (promo.json), o
//   3) si no hay ninguna, todos los modelos con stock.
// El precio de oferta sale de promo.json (el mismo mecanismo de la web): no hay nada que configurar aparte.

const PLACEHOLDER = "assets/icons/shoe-placeholder.svg";
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const natural = (a, b) => String(a).localeCompare(String(b), "es", { numeric: true });
const WA_ICO = `<img src="assets/icons/color/whatsapp.svg" alt="" width="22" height="22">`;

const $ = (id) => document.getElementById(id);

function fechaCorta(iso) {
  const [y, m, d] = String(iso || "").split("-");
  return d && m ? `${d}/${m}` : "";
}

function datosProducto(p, cat) {
  const nombresColor = new Map((cat.colores || []).map((c) => [c.id, c]));
  const colores = [];
  for (const c of p.colores || []) {
    const vs = (c.variantes || []).filter((v) => Number(v.stock) > 0);
    if (!vs.length) continue;
    const info = nombresColor.get(c.color_id) || {};
    colores.push({
      nombre: info.nombre || "Único",
      hex: info.codigo_hex || "#cccccc",
      img: c.imagen_principal || null,
      imgs: c.imagenes || [],
      tallas: vs.sort((a, b) => natural(a.talla, b.talla)).map((v) => ({ talla: v.talla, stock: Number(v.stock) })),
      variantes: vs,
    });
  }
  if (!colores.length) return null;
  const todas = colores.flatMap((c) => c.variantes);
  const precio = Math.min(...todas.map((v) => Number(v.precio)));
  const antes = precioAntesMin(todas);
  return { p, colores, precio, antes: antes && antes > precio ? antes : null };
}

const GORRO = `<svg viewBox="0 0 60 48" aria-hidden="true"><path d="M6 40 C10 10 30 2 50 12 C46 20 44 30 48 40 Z" fill="#e11d2e" stroke="#7f1018" stroke-width="2"/><rect x="2" y="36" width="52" height="11" rx="5.5" fill="#fff"/><circle cx="52" cy="11" r="6" fill="#fff"/></svg>`;

function marcaHtml() {
  return `<div class="marca"><img src="assets/img/isotipo-circulo.png" alt=""><b>VIBRA <em>URBANA</em></b></div>`;
}

function tituloHtml(nombre) {
  const ps = String(nombre).trim().split(/\s+/);
  const ult = ps.length > 1 ? ps.pop() : "";
  const base = ps.map(esc).join(" ");
  return ult ? `${base} <em>${esc(ult)}</em>` : base;
}

function paginaProducto(d, i, moneda, promoEtiqueta, cat) {
  const { p, colores } = d;
  const principal = colores[0];
  const grande = principal.img || principal.imgs[0] || "";

  const guia = p.guia_tallas && typeof p.guia_tallas === "object" && !Array.isArray(p.guia_tallas)
    ? Object.entries(p.guia_tallas).filter(([, m]) => String(m ?? "").trim() !== "").sort((a, b) => parseFloat(a[0]) - parseFloat(b[0])) : [];
  const medidas = guia.length ? guia.slice(0, 6).map(([t, m]) => `${esc(t)}=${esc(m)}`).join(" · ") : "";

  // etiqueta chica sobre el titulo: la primera etiqueta del producto que no sea la de la promo
  const nombresEtq = (p.etiquetas_ids || []).filter((id) => id !== promoEtiqueta).map((id) => (cat.etiquetas || []).find((e) => e.id === id)).filter(Boolean);
  const etq = nombresEtq[0] ? nombresEtq[0].nombre : "";

  const msg = `Hola, quiero el modelo ${p.nombre}${p.codigo ? ` (${p.codigo})` : ""} del catálogo de Navidad. ¿Qué tallas tienen?\n${urlPublicaProducto(p.id, p.nombre)}`;
  const wa = construirUrlWhatsApp(numeroWhatsApp(), msg);
  const pct = d.antes ? Math.round((1 - d.precio / d.antes) * 100) : 0;
  const monto = Number(d.precio).toLocaleString("es-BO", { maximumFractionDigits: 0 });

  const imgTag = (ruta, tipo) => ruta
    ? `<img src="${esc(tipo === "m" ? resolverImagenTarjeta(ruta) : resolverImagen(ruta))}" alt="" loading="lazy" decoding="async" onerror="${esc(onerrorImagen(ruta, PLACEHOLDER))}">`
    : `<img src="${PLACEHOLDER}" alt="">`;

  // Una fila por color (foto + nombre + tallas). Se tocan para ver esa foto grande.
  const filas = colores.slice(0, 3).map((c, k) => {
    const ruta = c.img || c.imgs[0] || "";
    return `<button type="button" class="col${k === 0 ? " is-act" : ""}" data-foto="${esc(ruta ? resolverImagen(ruta) : "")}">
      <span class="col__f">${imgTag(ruta, "m")}</span>
      <span><span class="col__n"><i style="background:${esc(c.hex)}"></i>${esc(c.nombre)}</span>
      <span class="col__t">${c.tallas.map((t) => `<span class="talla">${esc(t.talla)}</span>`).join("")}</span></span>
    </button>`;
  }).join("");
  const extraColores = colores.length > 3 ? `<div class="cols__mas">+${colores.length - 3} color(es) más: pregúntanos por WhatsApp</div>` : "";

  // Un solo color: mostrar otras fotos del mismo modelo en una tira
  const otras = colores.length === 1 ? [...new Set(principal.imgs.filter((x) => x !== grande))].slice(0, 4) : [];

  return `<div class="pg"><div class="pg__in">
    ${marcaHtml()}
    <div class="cab">
      <div class="cab__t">${etq ? `<span class="etq">${esc(etq)}</span>` : ""}<h2 class="titulo${String(p.nombre).length > 16 ? " largo" : ""}">${tituloHtml(p.nombre)}</h2></div>
      ${d.antes ? `<div class="sello">${GORRO}OFERTA${pct >= 5 ? `<small>-${pct}%</small>` : ""}</div>` : ""}
    </div>
    <div class="foto" data-foto-grande>${imgTag(grande, "g")}</div>
    ${otras.length ? `<div class="minis">${otras.map((m) => `<div>${imgTag(m, "m")}</div>`).join("")}</div>` : ""}
    <div class="cols"><div class="cols__et"><img src="assets/icons/ui/calzado.svg" alt="">${colores.length > 1 ? "Colores y tallas" : "Tallas disponibles"}</div>${filas}${extraColores}${medidas ? `<div class="cols__med">Medidas: ${medidas}</div>` : ""}</div>
    <div class="precio-fila">
      ${d.antes ? `<div class="antes"><span>Antes</span><s>${esc(formatearPrecio(d.antes, moneda))}</s></div>` : ""}
      <div class="precio"><span><small>Bs</small>${esc(monto)}</span></div>
    </div>
    <a class="pedir" href="${esc(wa)}" target="_blank" rel="noopener" data-pedir="${esc(p.id)}"><img src="assets/icons/color/whatsapp.svg" alt="">Pedir por WhatsApp</a>
  </div></div>`;
}

function portada(n, promo) {
  return `<div class="pg" data-density="hard"><div class="pg__in"><div class="centro">
    <img class="iso" src="assets/img/isotipo-circulo.png" alt="VIBRA URBANA">
    <h2>VIBRA <em>URBANA</em></h2>
    <h1>Navidad</h1>
    ${promo ? `<div class="cinta">${esc(promo.titulo || "Promo navideña")}<small>${esc(promo.texto || "")}${promo.hasta ? ` · hasta el ${fechaCorta(promo.hasta)}` : ""}</small></div>`
            : `<p>Calzado urbano y casual para estrenar en las fiestas</p>`}
    <p>${n} modelos con stock real</p>
    <span class="pista">Desliza para ver el catálogo →</span>
  </div></div></div>`;
}

function paginaComoComprar() {
  return `<div class="pg"><div class="pg__in">${marcaHtml()}<div class="centro">
    <h3>¿Cómo pedir?</h3>
    <ol class="pasos">
      <li><b>1.</b> Toca <b>«Pedir por WhatsApp»</b> en el modelo que te gustó.</li>
      <li><b>2.</b> Te confirmamos <b>talla, color y stock</b> al instante.</li>
      <li><b>3.</b> Coordinamos <b>pago y entrega</b>: retiro en tienda, delivery local o envío a todo el país.</li>
    </ol>
    <p>Los precios y el stock se actualizan solos: lo que ves aquí es lo que hay.</p>
  </div></div></div>`;
}

function paginaRelleno() {
  return `<div class="pg"><div class="pg__in"><div class="centro"><img class="iso" src="assets/img/isotipo-circulo.png" alt=""><h1>Felices fiestas</h1><p>Gracias por elegirnos para estrenar esta Navidad.</p></div></div></div>`;
}

function contraportada() {
  const redes = [["Instagram", "https://www.instagram.com/tiendavibraurbana/"], ["TikTok", "https://www.tiktok.com/@tiendavibraurbana"], ["Facebook", "https://www.facebook.com/tiendavibraurbana"]];
  const wa = construirUrlWhatsApp(numeroWhatsApp(), "Hola, vengo del catálogo de Navidad de VIBRA URBANA y quiero hacer una consulta.");
  return `<div class="pg" data-density="hard"><div class="pg__in"><div class="centro">
    <img class="iso" src="assets/img/isotipo-circulo.png" alt="VIBRA URBANA">
    <h1>¡Feliz Navidad!</h1>
    <p>Comercial Cañoto · Pasillo Toborochi · Local #163<br>Santa Cruz de la Sierra · Lunes a sábado, 10:00 – 19:00</p>
    <a class="btn-pg btn-pg--wa" href="${esc(wa)}" target="_blank" rel="noopener" data-pedir="contra"><img src="assets/icons/color/whatsapp.svg" alt="">Escríbenos por WhatsApp</a>
    <a class="btn-pg" href="catalogo.html">Ver catálogo completo</a>
    <div class="redes">${redes.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${n}</a>`).join("")}${ENLACES.maps ? `<a href="${ENLACES.maps}" target="_blank" rel="noopener">Cómo llegar</a>` : ""}</div>
  </div></div></div>`;
}

/** Nieve ligera: pocas particulas, se pausa si la pestaña no se ve y se omite si el usuario pidio menos movimiento. */
function nieve() {
  const cv = $("nvNieve");
  if (!cv || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ctx = cv.getContext("2d");
  let w = 0, h = 0;
  const ajustar = () => { const r = window.devicePixelRatio || 1; w = innerWidth; h = innerHeight; cv.width = w * r; cv.height = h * r; ctx.setTransform(r, 0, 0, r, 0, 0); };
  ajustar();
  addEventListener("resize", ajustar);
  const n = w < 700 ? 32 : 55;
  const copos = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, r: 1 + Math.random() * 2.6, v: 0.35 + Math.random() * 0.9, f: Math.random() * 6.28, a: 0.45 + Math.random() * 0.45 }));
  const paso = () => {
    if (!document.hidden) {
      ctx.clearRect(0, 0, w, h);
      for (const c of copos) {
        c.y += c.v; c.f += 0.012; c.x += Math.sin(c.f) * 0.45;
        if (c.y > h + 4) { c.y = -4; c.x = Math.random() * w; }
        ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, 6.2832); ctx.fillStyle = `rgba(255,255,255,${c.a})`; ctx.fill();
      }
    }
    requestAnimationFrame(paso);
  };
  paso();
}

async function iniciar() {
  let cat;
  try { cat = await cargarCatalogo(); } catch {
    $("nvCargando").textContent = "No pudimos cargar el catálogo. Intenta de nuevo en unos minutos.";
    return;
  }
  const promo = promoActiva();
  const param = Number(new URLSearchParams(location.search).get("etiqueta")) || 0;
  const etiqueta = param || (promo ? promo.etiqueta_id : 0);

  let lista = (cat.productos || []).filter((p) => !etiqueta || (p.etiquetas_ids || []).includes(etiqueta))
    .map((p) => datosProducto(p, cat)).filter(Boolean);
  if (!lista.length && etiqueta) lista = (cat.productos || []).map((p) => datosProducto(p, cat)).filter(Boolean);
  if (!lista.length) { $("nvCargando").textContent = "Pronto tendremos el catálogo de Navidad."; return; }

  const moneda = cat.meta?.moneda || "Bs";
    const paginas = [portada(lista.length, promo && promo.etiqueta_id === etiqueta ? promo : null)];
  lista.forEach((d, k) => paginas.push(paginaProducto(d, k + 1, moneda, promo ? promo.etiqueta_id : 0, cat)));
  paginas.push(paginaComoComprar());
  if ((paginas.length + 1) % 2 === 1) paginas.push(paginaRelleno());   // la contraportada debe caer en par
  paginas.push(contraportada());

  const libro = $("nvLibro");
  libro.innerHTML = paginas.join("");
  // La pagina aprovecha TODO el alto libre de la pantalla (sin franjas vacias arriba y abajo).
  const movil = innerWidth < 700;
  const libreAlto = Math.max(420, innerHeight - (document.querySelector(".nv-top")?.offsetHeight || 36) - (movil ? 2 : 64));
  const ratio = movil ? Math.min(0.62, Math.max(0.44, innerWidth / libreAlto)) : 0.6;   // ancho / alto de cada pagina
  const anchoMax = movil ? innerWidth : Math.round(libreAlto * ratio);
  const pf = new St.PageFlip(libro, {
    width: 400, height: Math.round(400 / ratio), size: "stretch", minWidth: 250, maxWidth: anchoMax, minHeight: Math.round(250 / ratio), maxHeight: Math.round(anchoMax / ratio),
    showCover: true, maxShadowOpacity: 0.45, flippingTime: 650, mobileScrollSupport: false, usePortrait: true, autoSize: true,
  });
  pf.loadFromHTML(libro.querySelectorAll(".pg"));

  const total = paginas.length;
  const marcar = () => {
    const i = pf.getCurrentPageIndex();
    $("nvContador").textContent = `Página ${i + 1} de ${total}`;
    $("nvAnt").hidden = i === 0;
    $("nvSig").hidden = i >= total - 1;
  };
  pf.on("flip", (e) => { marcar(); track("navidad_pagina", { pagina: e.data + 1 }); });
  $("nvAnt").addEventListener("click", () => pf.flipPrev());
  $("nvSig").addEventListener("click", () => pf.flipNext());
  document.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") pf.flipNext(); if (e.key === "ArrowLeft") pf.flipPrev(); });
  // Tocar un color: su foto pasa a la foto grande
  libro.addEventListener("click", (e) => {
    const c = e.target.closest(".col");
    if (!c || !c.dataset.foto) return;
    const pg = c.closest(".pg");
    const img = pg.querySelector("[data-foto-grande] img");
    if (img) { img.removeAttribute("onerror"); img.src = c.dataset.foto; }
    pg.querySelectorAll(".col").forEach((x) => x.classList.toggle("is-act", x === c));
  });
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-pedir]");
    if (a) track("navidad_pedir", { producto_id: a.dataset.pedir });
  });
  $("nvCargando").hidden = true;
  $("nvAyuda").hidden = false;
  marcar();
  nieve();
  track("navidad_vista", { modelos: lista.length });
}

iniciar();
