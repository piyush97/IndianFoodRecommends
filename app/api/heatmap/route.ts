import { PUBLIC_DATA_CACHE } from "../../../lib/public/cache-control";
import { db } from "../../../db";
import { cityBySlug } from "../../../lib/cities";
import { getHeatmap } from "../../../lib/public/spatial";
export async function GET(request: Request) {
  const city = new URL(request.url).searchParams.get("city") ?? "";
  if (!cityBySlug(city)) return Response.json({ error: "Unknown city." }, { status: 400 });
  try {
    return Response.json(await getHeatmap(db, city), {
      headers: { "Cache-Control": PUBLIC_DATA_CACHE },
    });
  } catch (error) {
    console.error("heatmap", error);
    return Response.json({ error: "Food density is temporarily unavailable." }, { status: 503 });
  }
}
