# TechoSolarBO – Cambios aplicados

Fecha: 2026-01-24

## 1) Layout global (App.tsx)
- Se eliminó el `pt-16` del `<main>`.
- Se cambió el contenedor principal a `h-screen w-screen overflow-hidden`.
- Motivo: el `pt-16` empujaba todas las páginas 64px hacia abajo (igual que el alto del Navbar), lo cual hacía que Leaflet calcule mal el alto inicial del mapa y aparezcan franjas/scrolls raros.

Archivo:
- `App.tsx`

## 2) Navbar siempre encima del mapa (Navbar.tsx)
- Se subió el `z-index` del Navbar a `z-[3000]`.
- Motivo: el mapa y overlays estaban usando z-index altos (`z-[400]`, `z-[500]`, `z-[1000]`), por lo que el Navbar quedaba “debajo” en algunas vistas.

Archivo:
- `components/Navbar.tsx`

## 3) CSS global faltante (index.css)
- Se creó `index.css` en la **raíz del proyecto**.
- Motivo: `index.html` ya tenía `<link rel="stylesheet" href="/index.css">` pero el archivo **no existía**.
- Este CSS:
  - fuerza `html, body, #root { height: 100%; margin: 0; }`
  - asegura que Leaflet tenga `width/height: 100%`.

Archivos:
- `index.css` (nuevo)
- Nota: existe `src/index.css`, pero como el proyecto usa Tailwind por CDN, ese archivo no se procesaba automáticamente.

## 4) Mapa fullscreen (MapAnalysisPage.tsx)
- Se mantuvo el layout del mapa como `fixed inset-0` para ocupar el viewport completo.
- Se dejó la estrategia de superposición correcta: el Navbar se superpone por z-index (no por padding/offset).

Archivo:
- `pages/MapAnalysisPage.tsx`
