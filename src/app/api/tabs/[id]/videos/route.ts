import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getVideos, saveVideo } from "@/lib/storage/tabStore";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(_: NextRequest, context: Context) {
  const videos = await getVideos((await context.params).id);
  return videos ? NextResponse.json(videos) : new NextResponse(null, { status: 404 });
}

export async function PUT(request: NextRequest, context: Context) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return new NextResponse(null, { status: 415 });
  }
  const json = await request.text();
  if (json.length > 1000000) return new NextResponse(null, { status: 413 });
  let video;
  try {
    video = JSON.parse(json);
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const result = await saveVideo((await context.params).id, video);
  if (!result) return new NextResponse(null, { status: 404 });
  if ("error" in result) return NextResponse.json(result, { status: 400 });
  try {
    revalidatePath("/");
  } catch {
    // Outside Next.js request context
  }
  return NextResponse.json(result);
}
