# mpielvitori.github.io

Personal profile site: <https://mpielvitori.github.io>

Static site, no build step and no dependencies. Served as-is by GitHub Pages.

## Structure

| Path | What it is |
| --- | --- |
| `index.html` | All content (sections, resume text, JSON-LD, Open Graph) |
| `css/site.css` | Styles (CSS variables at the top control colors and fonts) |
| `js/site.js` | Matrix rain + node network background, skills graph, reveal/typing effects, contact form |
| `images/perfil.jpg` | Portrait |
| `img/` | Favicon (`code-kids-ico-16.ico`), apple-touch icon and the social preview image (`og-image.png`, 1200×630) |
| `files/Martin-Pielvitori-Resume.pdf` | Resume linked by the "Download resume" button |
| `robots.txt`, `sitemap.xml` | Search engine hints |

## Local preview

```bash
python3 -m http.server 8138
```

Then open <http://localhost:8138>.

## Notes

- The skills graph is generated from the `.skill` cards in `index.html`; edit the cards and the graph follows. Below 900px wide only the cards are shown.
- The background animation respects `prefers-reduced-motion` and has an `FX on/off` toggle in the nav.
- The contact form posts to a Google Form (`formResponse` URL and `entry.*` ids in `index.html` / `js/site.js`).
