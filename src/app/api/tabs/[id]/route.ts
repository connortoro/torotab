import { NextRequest, NextResponse } from "next/server";
import { deleteTab, getTabWithBytes } from "@/lib/storage/tabStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const result = await getTabWithBytes(id);
    if (!result) {
      return NextResponse.json({ error: "Tab not found." }, { status: 404 });
    }

    return new NextResponse(new Uint8Array(result.bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `inline; filename="${encodeURIComponent(result.meta.fileName)}"`,
        "X-Tab-Id": result.meta.id,
        "X-Tab-Video-Count": String(result.meta.videoCount ?? 0),
        "X-Tab-Filename": encodeURIComponent(result.meta.fileName),
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load tab.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const deleted = await deleteTab(id);
    if (!deleted) {
      return NextResponse.json({ error: "Tab not found." }, { status: 404 });
    }
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to delete tab.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
