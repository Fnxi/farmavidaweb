# FarmaVida Web

Cliente React independiente que usa la misma base de datos Supabase de la app móvil:

- Invitado: catálogo.
- Cliente: registro, inicio de sesión, carrito, pedidos y chat de soporte.
- Administrador: inventario, cuentas, pedidos y soporte.

## Configuración local

```bash
cp .env.example .env
npm install
npm run dev
```

Define en `.env` la URL y la clave **anon/publishable** de Supabase. Nunca uses una `service_role key` en la web.

## Publicación en Netlify

1. Sube **el contenido de esta carpeta** a un repositorio distinto.
2. En Netlify, importa el repositorio.
3. Define las variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
4. Comando de build: `npm run build`.
5. Directorio de publicación: `dist`.

`netlify.toml` ya contiene la redirección necesaria para la SPA.

## Publicación en Render

Crear un **Static Site** con:

- Build command: `npm install && npm run build`
- Publish directory: `dist`
- Variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`

La base de datos debe tener aplicadas las migraciones de FarmaVida de `cafecito_web/supabase`.
