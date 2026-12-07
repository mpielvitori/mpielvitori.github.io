# CLAUDE.md

Sitio de perfil personal de Martín Pielvitori (<https://mpielvitori.github.io>). Sitio estático en HTML/CSS/JS vanilla, sin build ni dependencias, servido tal cual por GitHub Pages.

## Reglas de trabajo

- **Nunca hagas `git commit` ni `git push`.** Al terminar, sugerí un mensaje de commit en un bloque de código para que lo haga el usuario a mano. Usá `git rm` solo para borrar archivos y decí qué quedó en el índice. Lo hace cumplir el hook `.claude/hooks/block-git-commit-push.py` (registrado en `.claude/settings.json`).
- Leé los archivos relevantes antes de editar. No asumas la estructura: el JS depende del orden y las clases del HTML (ver "Acoplamientos").
- Validá antes de decir "listo": `node --check js/site.js`, recargar la vista previa local y mirar la consola.
- Sin charla aduladora. No pegues en la respuesta el código que ya editaste: el diff alcanza.

## Estructura

| Ruta | Rol |
| --- | --- |
| `index.html` | Todo el contenido, metadatos Open Graph y JSON-LD |
| `css/site.css` | Estilos. Las variables de `:root` controlan colores y tipografías |
| `js/site.js` | Lluvia, red de nodos, grafo de skills, efectos de texto, reveal, contadores, navegación y formulario |
| `images/perfil.jpg` | Foto |
| `img/` | `code-kids-ico-16.ico` (favicon, elegido por el usuario: no cambiarlo), `apple-touch-icon.png` (180px) y `og-image.png` (1200×630, tarjeta para redes) |
| `files/Martin-Pielvitori-Resume.pdf` | PDF del botón "Download resume" |
| `robots.txt`, `sitemap.xml` | SEO. Al cambiar el contenido, actualizar `lastmod` del sitemap |
| `.claude/launch.json` | Servidor de vista previa local (`site`, puerto 8138). Solo local: está en `.gitignore`, igual que `.idea/` |

Regla de tamaño: no agregar jQuery, Bootstrap, FontAwesome ni frameworks. Íconos como SVG inline (sprite al inicio de `index.html`). Cargas externas permitidas: las Google Fonts (Space Grotesk y JetBrains Mono) y las imágenes de los badges de Credly (`images.credly.com`, tamaño `220x220`, decorativas con `alt=""`, `loading="lazy"` y `referrerpolicy="no-referrer"`). No enlazar imágenes de POK (URLs de S3 firmadas que vencen) ni de ethkipu.org (fuente poco estable): el logo de ETH Kipu está descargado en `img/ethkipu-logo.png` (480px, blanco sobre transparente). La vista previa del artefacto bloquea imágenes externas, así que los badges solo se ven en el servidor local y en GitHub Pages.

## Contenido

- La fuente de verdad es el CV vigente del usuario. No inventes cifras, fechas, empleadores ni logros. Si un dato no está en el CV, preguntá.
- El sitio está en **inglés**. Los textos del hero, About, Experience, Projects y Credentials reflejan el CV palabra por palabra o muy cerca.
- Cuando cambie el CV: actualizá `index.html`, reemplazá `files/Martin-Pielvitori-Resume.pdf` y revisá `<title>`, `description`, `og:*`, `twitter:*` y el JSON-LD (cargo, empleador, credenciales, `knowsAbout`).
- `img/og-image.png` tiene escrito el nombre, el cargo y el stack. Si cambian, hay que regenerarla (se hizo a partir de un SVG de 1200×630 renderizado con `qlmanage` y recortado con `sips`) y mantener la descripción de `og:image:alt` alineada.
- Datos que deben coincidir con el CV: títulos, fechas de cada rol, stack de Cognizant, certificaciones y fechas, idiomas, ubicación y ciudadanías.
- Las estadísticas de About (`data-count`) salen del CV. No las cambies a números que el CV no respalde.
- El copyright del footer usa el año actual por JS (`#year`).

## Diseño

- Tema: terminal oscuro con acento verde-teal (`--accent: #2ee6a6`) sobre fondo `--bg`.
- **El cian (`--accent-2`) está reservado para lo relacionado con IA y MCP**: tarjetas `.skill-hot`, grupos `hot` del grafo, el texto "AI agents · MCP" del hero y las palabras de la lluvia. No lo uses como color decorativo general.
- Brillos con moderación: el resplandor fuerte queda para el nombre del hero, el hub activo del grafo y los botones primarios. No sumes `text-shadow`/`box-shadow` nuevos a tarjetas o textos corrientes.
- Las secciones Skills, Projects y Contact llevan un fondo en banda sutil (`#skills, #projects, #contact`) para separarse de las demás.
- Tipografías: Space Grotesk para texto, JetBrains Mono para etiquetas, fechas, chips y código.
- Contraste mínimo 4.5:1 en texto. Áreas táctiles de al menos 44px en móvil.

## Animación y accesibilidad

- FX está **encendido por defecto** y el interruptor `FX on/off` es el único control: `prefers-reduced-motion` se ignora a propósito (decisión del usuario; en Android dejaba FX en `off` sin poder activarlo). No lo reintroduzcas. Todo efecto en movimiento debe apagarse con el interruptor (clase `fx-off` en `<html>`; el estado se guarda en `localStorage` con `try/catch`).
- Lluvia: 3 capas de canvas con parallax (`layerDefs` en `js/site.js`). Si tocás densidad, opacidad o velocidad, probá que el título siga legible: hay un claro oscuro detrás del bloque del hero (`.hero-inner::before`).
- Red de nodos: toma el relevo de la lluvia al hacer scroll (`heroProgress`). La lluvia no se dibuja cuando ya es invisible.
- El canvas es decorativo (`aria-hidden`). No pongas información importante solo dentro de un canvas.
- No uses `user-scalable=no` en el viewport.
- Interactivos reales: `<button>`, `<a href>`, `<label>` + `<input>`. Íconos solo decorativos con `aria-hidden="true"`.

## Acoplamientos que rompen cosas

- **Grafo de skills**: se genera en `setupSkillGraph()` a partir de las tarjetas `.skill` de `#skill-grid`. Cada `h3` es el nombre del grupo y cada `li` de `.chips` una skill. `.skill-hot` marca los grupos de IA (cian).
  - El arreglo `ORDER` asume 9 tarjetas en este orden: AI engineering, AI coding tools, Languages & frameworks, Architecture & APIs, Cloud & DevOps, Data & security, Testing, Leadership, Web3. Si cambiás la cantidad, el orden usa el natural; revisá la composición visual.
  - El mapa `SHORT` acorta títulos largos. Los grupos con más skills van arriba y abajo, los chicos a los costados.
  - Por debajo de 900px solo se muestran las tarjetas.
- **Formulario de contacto**: hace POST `no-cors` a un Google Form (URL y ids `entry.*` en `js/site.js` e `index.html`). Con `no-cors` no se puede confirmar la entrega: tras cualquier cambio, el usuario debe mandar un mensaje de prueba desde el sitio publicado y mirar la hoja de respuestas.
- **Navegación**: los enlaces de `.nav-menu` apuntan a ids de sección (`#about`, `#skills`, `#experience`, `#projects`, `#credentials`, `#contact`) y `#home`. Si renombrás un id, actualizá los enlaces y el observer.
- **Reveal**: los elementos `.reveal` empiezan ocultos solo si `<html>` tiene la clase `js`. `[data-stagger]` escalona a sus hijos directos `.reveal`.

## Vista previa y verificación

```bash
python3 -m http.server 8138
```

En la app, `mcp__Claude_Browser__preview_start` con la configuración `site` de `.claude/launch.json`.

- El servidor puede servir archivos cacheados. Si un cambio no aparece, forzá la recarga con `fetch(url, {cache: 'reload'})` y recargá.
- Revisar siempre en escritorio y en móvil (320, 375, 414 y 768px): sin scroll horizontal, sin errores de consola y sin recursos con 4xx.
- Para medir el scroll horizontal comparar `document.documentElement.scrollWidth` con `clientWidth` (no con `innerWidth`, que en la emulación incluye el desborde y lo oculta). Los pseudo-elementos (`::before`) no aparecen en `getBoundingClientRect`: probalos ocultándolos con una regla `display: none`.
- Los elementos que se extienden fuera de su contenedor (como el claro del hero) deben quedar recortados por su sección (`overflow-x: clip`); los ítems de grid llevan `min-width: 0` para poder encogerse.
- Para probar el formulario no envíes datos reales: reemplazá `window.fetch` en la página por una simulación y verificá validación, éxito y fallo.
- En las capturas del navegador integrado, esperá 2-3 s tras mover el scroll: la captura puede quedar desfasada.
