import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getStorageMode, listTabs, saveTab } from "@/lib/storage/tabStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const q = request.nextUrl.searchParams.get("q") ?? undefined;
    const tabs = await listTabs(q);
    return NextResponse.json(
      {
        tabs,
        storage: getStorageMode(),
      },
      {
        headers: {
          "Cache-Control": "public, max-age=15, stale-while-revalidate=60",
        },
      }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to list tabs.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Missing tab file in form data." },
        { status: 400 }
      );
    }

    const sync = formData.get("video");
    const title = formData.get("title");
    const artist = formData.get("artist");
    const bytes = Buffer.from(await file.arrayBuffer());

    const result = await saveTab(bytes, file.name || "untitled.gp", {
      video: sync === null ? undefined : JSON.parse(String(sync)),
      title: typeof title === "string" ? title : undefined,
      artist: typeof artist === "string" ? artist : undefined,
    });

    try {
      revalidatePath("/");
    } catch {
      // Outside Next.js request context (e.g. unit tests)
    }

    return NextResponse.json(
      {
        tab: result.meta,
        alreadyExists: result.alreadyExists,
        storage: getStorageMode(),
      },
      { status: result.alreadyExists ? 200 : 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save tab.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
