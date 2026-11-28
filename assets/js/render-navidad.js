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

function paginaProducto(d, i, moneda, tag) {
  const { p, colores } = d;
  const principal = colores[0];
  const grande = principal.img || principal.imgs[0] || "";
  // miniaturas: fotos de otros colores; si hay un solo color, otras fotos del mismo
  let minis = colores.slice(1).map((c) => c.img || c.imgs[0]).filter(Boolean);
  if (minis.length < 3) minis = minis.concat(principal.imgs.filter((x) => x !== grande));
  minis = minis.slice(0, 3);

  const guia = p.guia_tallas && typeof p.guia_tallas === "object" && !Array.isArray(p.guia_tallas)
    ? Object.entries(p.guia_tallas).filter(([, m]) => String(m ?? "").trim() !== "").sort((a, b) => parseFloat(a[0]) - parseFloat(b[0])) : [];
  const medidas = guia.length ? guia.map(([t, m]) => `${esc(t)} = ${esc(m)}`).join(" · ") : "";

  const filasColor = colores.slice(0, 4).map((c) =>
    `<div class="col-fila"><i style="background:${esc(c.hex)}"></i><em>${esc(c.nombre)}</em>${c.tallas.map((t) => `<span class="talla${t.stock <= 2 ? " talla--pocas" : ""}">${esc(t.talla)}</span>`).join("")}</div>`).join("");

  const msg = `Hola, quiero el modelo ${p.nombre}${p.codigo ? ` (${p.codigo})` : ""} del catálogo de Navidad. ¿Qué tallas tienen?\n${urlPublicaProducto(p.id, p.nombre)}`;
  const wa = construirUrlWhatsApp(numeroWhatsApp(), msg);
  const pct = d.antes ? Math.round((1 - d.precio / d.antes) * 100) : 0;

  const imgTag = (ruta, tipo) => ruta
    ? `<img src="${esc(tipo === "m" ? resolverImagenTarjeta(ruta) : resolverImagen(ruta))}" alt="" loading="lazy" decoding="async" onerror="${esc(onerrorImagen(ruta, PLACEHOLDER))}">`
    : `<img src="${PLACEHOLDER}" alt="">`;

  return `<div class="pg" data-i="${i}"><div class="pg__in">
    <div class="marca"><img src="assets/img/isotipo-circulo.png" alt=""><b>VIBRA URBANA</b><span>${esc(tag)}</span></div>
    <h2 class="titulo">${esc(p.nombre)}${p.marca || p.modelo ? `<small>${esc([p.marca, p.modelo].filter(Boolean).join(" "))}</small>` : ""}</h2>
    <div class="galeria">
      <div class="foto">${imgTag(grande, "g")}${d.antes ? `<span class="oferta">${pct >= 5 ? `-${pct}%` : "OFERTA"}</span>` : ""}</div>
      <div class="mini">${[0, 1, 2].map((k) => `<div>${minis[k] ? imgTag(minis[k], "m") : ""}</div>`).join("")}</div>
    </div>
    <div class="tabla">
      <div class="et">TALLAS</div><div>${filasColor}</div>
      ${medidas ? `<div class="et">MEDIDAS</div><div class="medida">${medidas}</div>` : ""}
    </div>
    <div class="precio">${d.antes ? `<s>${esc(formatearPrecio(d.antes, moneda))}</s>` : ""}<strong>${esc(formatearPrecio(d.precio, moneda))}</strong></div>
    <a class="pedir" href="${esc(wa)}" target="_blank" rel="noopener" data-pedir="${esc(p.id)}">${WA_ICO} Pedir por WhatsApp</a>
    <span class="pg__num">${i}</span>
  </div></div>`;
}

function portada(n, promo, cat) {
  return `<div class="pg" data-density="hard"><div class="pg__in"><div class="centro">
    <img class="iso" src="assets/img/isotipo-circulo.png" alt="VIBRA URBANA">
    <h2>VIBRA URBANA</h2>
    <h1>Navidad</h1>
    ${promo ? `<div class="cinta">${esc(promo.titulo || "Promo navideña")}<small>${esc(promo.texto || "")}${promo.hasta ? ` · hasta el ${fechaCorta(promo.hasta)}` : ""}</small></div>`
            : `<p>Calzado urbano y casual para estrenar en las fiestas</p>`}
    <p>${n} modelos con stock real</p>
    <span class="pista">Desliza para ver el catálogo →</span>
  </div></div></div>`;
}

function paginaComoComprar() {
  return `<div class="pg pg--rojo"><div class="pg__in"><div class="marca"><img src="assets/img/isotipo-circulo.png" alt=""><b>VIBRA URBANA</b><span>NAVIDAD</span></div><div class="centro">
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
  return `<div class="pg pg--rojo" data-density="hard"><div class="pg__in"><div class="centro">
    <img class="iso" src="assets/img/isotipo-circulo.png" alt="VIBRA URBANA">
    <h1>¡Feliz Navidad!</h1>
    <p>Comercial Cañoto · Pasillo Toborochi · Local #163<br>Santa Cruz de la Sierra · Lunes a sábado, 10:00 – 19:00</p>
    <a class="btn-pg btn-pg--wa" href="${esc(wa)}" target="_blank" rel="noopener" data-pedir="contra">${WA_ICO} Escríbenos por WhatsApp</a>
    <a class="btn-pg" href="catalogo.html">Ver catálogo completo</a>
    <div class="redes">${redes.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${n}</a>`).join("")}${ENLACES.maps ? `<a href="${ENLACES.maps}" target="_blank" rel="noopener">Cómo llegar</a>` : ""}</div>
  </div></div></div>`;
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
  const tag = promo && promo.etiqueta_id === etiqueta ? "OFERTA" : "NAVIDAD";
  const paginas = [portada(lista.length, promo && promo.etiqueta_id === etiqueta ? promo : null, cat)];
  lista.forEach((d, k) => paginas.push(paginaProducto(d, k + 1, moneda, tag)));
  paginas.push(paginaComoComprar());
  if ((paginas.length + 1) % 2 === 1) paginas.push(paginaRelleno());   // la contraportada debe caer en par
  paginas.push(contraportada());

  const libro = $("nvLibro");
  libro.innerHTML = paginas.join("");
  const pf = new St.PageFlip(libro, {
    width: 420, height: 560, size: "stretch", minWidth: 270, maxWidth: 520, minHeight: 360, maxHeight: 694,
    showCover: true, maxShadowOpacity: 0.45, flippingTime: 650, mobileScrollSupport: true, usePortrait: true, autoSize: true,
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
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-pedir]");
    if (a) track("navidad_pedir", { producto_id: a.dataset.pedir });
  });
  $("nvCargando").hidden = true;
  $("nvAyuda").hidden = false;
  marcar();
  track("navidad_vista", { modelos: lista.length });
}

iniciar();
