// ===== LIBRERÍAS =====
import { createClient } from "npm:@supabase/supabase-js@2";
import { AwsClient } from "npm:aws4fetch@1";
import { createHash } from "node:crypto";

// ===== CONFIGURACIÓN =====
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const B2 = "https://s3.us-east-005.backblazeb2.com/pulsar-tube-videos-cc/";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
const b2 = () => new AwsClient({ accessKeyId: env("B2_KEY_ID"), secretAccessKey: env("B2_APP_KEY"), service: "s3", region: "us-east-005" });
// Pesos chilenos por día
const PRECIO: Record<string, number> = { mundo: 10000, pais: 5000, estado: 3000, ciudad: 2000 };

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function usuario(req: Request) {
  const token = req.headers.get("Authorization")?.replace("Bearer ", "");
  if (!token) return null;
  const { data } = await db.auth.getUser(token);
  return data.user?.email_confirmed_at ? data.user : null;
}
const esAdmin = (email?: string) => !!email && email.toLowerCase() === env("OWNER_EMAIL").toLowerCase();
const ip = (req: Request) => (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
async function enlace(clave: string) {
  const url = new URL(B2 + clave);
  url.searchParams.set("X-Amz-Expires", "21600");
  return (await b2().sign(url.toString(), { aws: { signQuery: true } })).url;
}
// Compara nombres de lugares sin tildes ni mayúsculas
const lugar = (s: string | null) => {
  const t = (s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/^region (de |del )?/, "").trim();
  return t.includes("metropolitan") ? "metropolitana" : t;
};

// ===== MOSTRAR UN ANUNCIO SEGÚN EL LUGAR DE QUIEN MIRA =====
async function anuncio(req: Request) {
  const { data, error } = await db.from("campanas").select("*").eq("estado", "activa").gt("fin", new Date().toISOString());
  if (error) throw error;
  let lista = data;
  if (!lista.length) return json(null);
  // La ubicación es aproximada (según la dirección de internet)
  let geo: { country_code?: string; region?: string; city?: string } = {};
  if (lista.some((c) => c.alcance !== "mundo") && /^[0-9a-f.:]+$/i.test(ip(req))) {
    try {
      geo = await (await fetch("https://get.geojs.io/v1/ip/geo/" + ip(req) + ".json", { signal: AbortSignal.timeout(3000) })).json();
    } catch { /* sin ubicación: solo anuncios para todo el mundo */ }
  }
  lista = lista.filter((c) =>
    c.alcance === "mundo" || (c.pais === geo.country_code &&
      (c.alcance === "pais" || (lugar(c.estado_region) === lugar(geo.region ?? null) &&
        (c.alcance === "estado" || lugar(c.ciudad) === lugar(geo.city ?? null))))));
  if (!lista.length) return json(null);
  const c = lista[Math.floor(Math.random() * lista.length)];
  return json({ id: c.id, empresa: c.empresa, enlace: c.enlace, imagen: await enlace(c.imagen) });
}

async function visto(req: Request) {
  const { id } = await req.json();
  // No se guarda la dirección de internet, solo una huella
  const persona = createHash("sha256").update(ip(req) + env("SUPABASE_SERVICE_ROLE_KEY")).digest("hex");
  const { error } = await db.rpc("contar_vista", { c: id, p: persona });
  if (error) throw error;
  return json({ ok: true });
}

// ===== CREAR CAMPAÑA (queda pendiente hasta que el administrador confirme el pago) =====
async function crear(req: Request, uid: string) {
  if (Number(req.headers.get("content-length")) > 2 * 1024 * 1024) return json({ error: "La imagen pesa más de 1 MB." }, 413);
  const f = await req.formData();
  const t = (k: string, n: number) => String(f.get(k) ?? "").trim().slice(0, n);
  const empresa = t("empresa", 80), telefono = t("telefono", 20), web = t("enlace", 300), alcance = t("alcance", 10);
  const pais = t("pais", 2), region = t("estado", 60), ciudad = t("ciudad", 60);
  const dias = Number(f.get("dias")), imagen = f.get("imagen");
  if (!empresa || !/^\+?[0-9 ()-]{7,20}$/.test(telefono) || !/^https:\/\/[^\s]+$/.test(web)) return json({ error: "Revisa la empresa, el teléfono y el enlace (debe empezar con https://)." }, 400);
  if (!Object.hasOwn(PRECIO, alcance) || (alcance !== "mundo" && !/^[A-Z]{2}$/.test(pais)) ||
      (["estado", "ciudad"].includes(alcance) && !region) || (alcance === "ciudad" && !ciudad)) return json({ error: "Completa el lugar de la campaña." }, 400);
  if (!Number.isInteger(dias) || dias < 1 || dias > 365) return json({ error: "Los días van de 1 a 365." }, 400);
  if (!(imagen instanceof File) || !["image/jpeg", "image/png", "image/webp"].includes(imagen.type) || imagen.size > 1024 * 1024) return json({ error: "Usa una imagen JPG, PNG o WebP de máximo 1 MB." }, 400);
  const pend = await db.from("campanas").select("id", { count: "exact", head: true }).eq("usuario", uid).eq("estado", "pendiente");
  if (pend.error) throw pend.error;
  if ((pend.count ?? 0) >= 5) return json({ error: "Ya tienes 5 campañas pendientes." }, 400);

  const id = crypto.randomUUID(), clave = "anuncio-" + id;
  const r = await b2().fetch(B2 + clave, { method: "PUT", body: await imagen.arrayBuffer(), headers: { "Content-Type": imagen.type } });
  if (!r.ok) throw new Error("Backblaze " + r.status);
  const total = dias * PRECIO[alcance];
  const { error } = await db.from("campanas").insert({
    id, usuario: uid, empresa, telefono, enlace: web, imagen: clave, alcance, dias, total,
    pais: alcance === "mundo" ? null : pais,
    estado_region: ["estado", "ciudad"].includes(alcance) ? region : null,
    ciudad: alcance === "ciudad" ? ciudad : null,
  });
  if (error) throw error;
  return json({ total });
}

// ===== PAGO CON TARJETA (Mercado Pago; la tarjeta nunca pasa por Pulsar Tube) =====
const mp = (ruta: string, body?: unknown) => fetch("https://api.mercadopago.com" + ruta, {
  method: body ? "POST" : "GET",
  headers: { Authorization: "Bearer " + env("MP_ACCESS_TOKEN"), "Content-Type": "application/json" },
  body: body ? JSON.stringify(body) : undefined,
});
const PAGINA = "https://ccaamano950-prog.github.io/pulsar-tube/";

async function pagar(req: Request, uid: string) {
  if (!env("MP_ACCESS_TOKEN")) return json({ error: "El pago con tarjeta todavía no está activado." }, 400);
  const { id } = await req.json();
  const { data: c } = await db.from("campanas").select("id, total, dias").eq("id", id).eq("usuario", uid)
    .eq("estado", "pendiente").is("pagado", null).maybeSingle();
  if (!c) return json({ error: "Esa campaña no tiene un pago pendiente." }, 404);
  const r = await mp("/checkout/preferences", {
    items: [{ title: "Publicidad Pulsar Tube, " + c.dias + " días", quantity: 1, unit_price: Number(c.total), currency_id: "CLP" }],
    external_reference: c.id,
    notification_url: env("SUPABASE_URL") + "/functions/v1/publicidad?a=mp",
    back_urls: { success: PAGINA + "?pago=ok", pending: PAGINA + "?pago=pendiente", failure: PAGINA + "?pago=error" },
    auto_return: "approved",
  });
  if (!r.ok) throw new Error("Mercado Pago " + r.status + " " + await r.text());
  return json({ url: (await r.json()).init_point });
}

// Aviso de Mercado Pago: no se le cree al aviso, se consulta el pago directamente
async function aviso(req: Request) {
  const u = new URL(req.url), body = await req.json().catch(() => ({}));
  const tipo = body.type ?? u.searchParams.get("type") ?? u.searchParams.get("topic");
  const pago = String(body.data?.id ?? u.searchParams.get("data.id") ?? u.searchParams.get("id") ?? "");
  if (tipo !== "payment" || !/^\d+$/.test(pago) || !env("MP_ACCESS_TOKEN")) return json({ ok: true });
  const r = await mp("/v1/payments/" + pago);
  if (r.status === 404) return json({ ok: true });
  if (!r.ok) throw new Error("Mercado Pago " + r.status);
  const p = await r.json();
  if (p.status !== "approved" || p.currency_id !== "CLP" || !p.external_reference) return json({ ok: true });
  const { error } = await db.from("campanas").update({ pagado: new Date().toISOString(), pago_id: pago })
    .eq("id", p.external_reference).is("pagado", null).lte("total", Math.round(p.transaction_amount));
  if (error) throw error;
  return json({ ok: true });
}

// ===== LISTA: cada empresa ve las suyas; el administrador ve todas =====
async function lista(uid: string, admin: boolean) {
  let q = db.from("campanas").select("*").order("creado", { ascending: false }).limit(100);
  if (!admin) q = q.eq("usuario", uid);
  const { data, error } = await q;
  if (error) throw error;
  return json({ admin, tarjeta: !!env("MP_ACCESS_TOKEN"), campanas: await Promise.all(data.map(async (c) => ({ ...c, imagen: await enlace(c.imagen) }))) });
}

// ===== APROBAR (empiezan a correr los días) O RECHAZAR =====
async function decidir(req: Request, aprobar: boolean) {
  const { id } = await req.json();
  const { data: c } = await db.from("campanas").select("dias").eq("id", id).eq("estado", "pendiente").maybeSingle();
  if (!c) return json({ error: "No hay una campaña pendiente con ese número." }, 404);
  const ahora = Date.now();
  const { error } = await db.from("campanas").update(aprobar
    ? { estado: "activa", inicio: new Date(ahora).toISOString(), fin: new Date(ahora + c.dias * 86400000).toISOString() }
    : { estado: "rechazada" }).eq("id", id).eq("estado", "pendiente");
  if (error) throw error;
  return json({ ok: true });
}

// ===== ENTRADA =====
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const accion = new URL(req.url).searchParams.get("a") ?? "anuncio";
    if (accion === "anuncio") return await anuncio(req);
    if (accion === "visto" && req.method === "POST") return await visto(req);
    if (accion === "mp" && req.method === "POST") return await aviso(req);
    const yo = await usuario(req);
    if (!yo) return json({ error: "Primero entra con tu cuenta." }, 401);
    if (accion === "lista") return await lista(yo.id, esAdmin(yo.email));
    if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
    if (accion === "pagar") return await pagar(req, yo.id);
    if (accion === "crear") return await crear(req, yo.id);
    if ((accion === "aprobar" || accion === "rechazar") && esAdmin(yo.email)) return await decidir(req, accion === "aprobar");
    return json({ error: "Acción no permitida." }, 403);
  } catch (e) {
    console.error(e);
    return json({ error: "Error del servidor." }, 500);
  }
});
