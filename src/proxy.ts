import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(list) {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  // getClaims valida el token localmente (sin viaje al servidor de Auth) y refresca la sesion si hace falta
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims ?? null;
  const onLogin = request.nextUrl.pathname.startsWith("/login");
  // Recuperar contraseña / elegir contraseña desde un enlace: se usan sin sesión
  const open = onLogin || request.nextUrl.pathname === "/recuperar" || request.nextUrl.pathname === "/nueva-clave";

  if (!user && !open) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (user && onLogin) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  return response;
}

// /api/v1 se autentica con API keys, no con cookies de sesion. Las imagenes publicas (logo, iconos) no exigen sesion: el login las necesita.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/v1|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
