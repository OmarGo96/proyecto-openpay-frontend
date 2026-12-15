# Changelog

## [Unreleased]

### Modificado
- **Branding único Grips**: Se usa siempre `grips/logo.png` (pago, agregar tarjeta, favicon).
- Eliminado `CorporateType`, el campo `corporate` y el mapeo de logos por corporativo.

### Eliminado
- Assets de `gusa`, `flyback`, `seja`, `travelife` y `vc`; temas `fb`, `op` y `tl`.
- Código sin uso: features `home` y `users`, layout, navbar, sidebar, skeleton, `SessionService`, `AlertsService`, `jwtInterceptor` y `phone-codes`.
- Dependencias sin uso: `sweetalert2`, `moment`, `ngx-spinner`, `angular-cc-library`.

## [1.1.0] - 2026-03-30

### Añadido
- **Link de aviso de privacidad**: Agregado en footer de todos los módulos de pago
  - Módulos actualizados: `payment`, `payment-complete`, `payment-error`, `payment-success`
  - Link: https://gusacapital.com/politica-privacidad/
  - Se abre en nueva pestaña

- **Medios de contacto en página de pago**: Nueva sección compacta con información de contacto
  - Ubicación: `src/app/features/payment/pages/payment/`
  - Implementado como dropdown flotante interactivo
  - Funciona con hover en desktop y click/tap en móviles
  - Información incluida:
    - LADA GRATIS EN MÉXICO: 01 800 839 2018
    - TOLL FREE USA/CAN: 1 866 207 4925
    - CORREO ELECTRÓNICO: info@gusacapital.com
    - DIRECCIÓN: Av. Paseo Coba, Local 106-N1 Y 107-N1, CP: 77717 Playa del Carmen Quintana Roo, México

### Modificado
- **Diseño de medios de contacto** (`payment.component.html`, `payment.component.scss`):
  - Optimizado de sección expandida a dropdown compacto
  - Grid 2x2 para mostrar los 4 medios de contacto
  - Animaciones suaves al aparecer/desaparecer
  - Responsive: se adapta a pantallas móviles
  - Enlaces funcionales para teléfonos (tel:) y email (mailto:)

- **Manejo del carácter @**:
  - Reemplazado por entidad HTML `&#64;` en textos visibles para evitar conflictos con sintaxis de Angular

## [1.0.0] - 2026-02-25

### Añadido
- **Página 404 (Not Found)**: Nueva página que indica al usuario que necesita acceder mediante un enlace de pago válido
  - Ubicación: `src/app/shared/pages/not-found/`
  - Muestra sugerencias de dónde encontrar el enlace (email, SMS, comercio)
  - Diseño limpio y centrado con iconos informativos

- **Logo corporativo en resumen de pago**: Se muestra el logo del corporativo según el campo `corporate` del paymentInfo
  - Corporativos soportados: `GUSA`, `FB`, `VC`, `SEJA`, `TL`
  - Mapeo de logos:
    | Corporate | Logo |
    |-----------|------|
    | GUSA | gusa/logo.png |
    | FB | flyback/logo-blue.png |
    | VC | vc/logo.png |
    | SEJA | seja/logo-horizontal.png |
    | TL | travelife/logo-horizontal-blue.png |

- **Tipo `CorporateType`**: Nuevo tipo en `payment.service.ts` para tipar los corporativos

### Modificado
- **Rutas del proyecto** (`app.routes.ts`):
  - Ruta base ahora redirige a `/not-found` en lugar de `/auth/login`
  - Todas las rutas no encontradas redirigen a `/not-found`

- **Navbar** (`navbar.component.ts`, `navbar.component.html`):
  - Eliminado menú de usuario con opción "Cerrar sesión"
  - Simplificado a solo mostrar el logo

- **Formulario de pago** (`payment.component.html`, `payment.component.scss`):
  - Centrado el texto del nombre y email del cliente
  - Centrado el texto de los mensajes de error

- **Interfaz PaymentInfo** (`payment.service.ts`):
  - Agregado campo opcional `corporate` de tipo `CorporateType`

### Eliminado
- **Módulo de autenticación completo**:
  - `src/app/features/auth/` (login, register, rutas)

- **Guard de autenticación**:
  - `src/app/core/guards/auth.guard.ts`
  - `src/app/core/guards/auth.guard.spec.ts`
  - Carpeta `src/app/core/guards/`

- **Estilos de login** en `styles.scss`:
  - Clase `.p-login-button`
