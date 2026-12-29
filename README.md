# MotoRoutes 🏍️

App para moteros (iOS y Android). La versión de iPhone está en beta pública en TestFlight: https://testflight.apple.com/join/gud1KJVd

La construí para resolver algo de mi entorno: planificar y grabar salidas en moto y organizar quedadas con amigos desde el móvil.

## Qué hace

- **Grabar rutas** con km, velocidad, inclinación estimada en curva y modo conducción, también con la pantalla bloqueada
- **Planificar rutas** con gasolineras, miradores y puertos de montaña
- **Quedadas:** crearlas, unirse con un código y compartirlas por WhatsApp u otras apps
- **Salida en grupo en directo:** posición de cada motero, % de ruta recorrido, avisos si alguien se queda atrás y punto de reagrupamiento
- **Garaje:** mantenimiento y repostajes de cada moto
- **Resumen anual** que se comparte como imagen
- **Inicio de sesión** con Apple (iPhone) y Google (Android), solo necesario para las quedadas

## Stack

- React Native + Expo (TypeScript en modo estricto), EAS Build y TestFlight
- Supabase: Postgres con Row Level Security, Auth, Realtime y Edge Functions
- Apple Maps en iPhone y Google Maps en Android, ubicación en segundo plano, sensores de movimiento, SQLite local y Sentry
- 508 tests automatizados con Jest, typecheck y lint, que GitHub Actions ejecuta en cada push

## Privacidad

Las rutas grabadas y los datos del garaje se guardan en el móvil. La posición solo se comparte con otros moteros durante una salida en grupo, con permiso previo, y no se guarda en el servidor. Para calcular rutas y buscar puntos de interés se envían coordenadas a servicios externos, detallados en la [política de privacidad](https://wool-vest-010.notion.site/PRIVACIDAD-58b73ff18e8782e4a09c01913325db64).

## Cómo la desarrollo

Programo con herramientas de IA (Claude Code), revisando, probando y validando lo que generan antes de integrarlo. En beta con probadores reales en iPhone y Android.

## Autor

José Bausa Mejías — Castelldefels (Barcelona). Desarrollador junior especializado en IA y vibe coding (MasterD), con experiencia previa en hostelería.
