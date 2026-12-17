import { NextResponse } from "next/server";
import { readBoardState } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const state = await readBoardState();
  const proposal = state.proposals.find((p) => p.id === id);

  if (!proposal) {
    return NextResponse.json({ error: "Proposal not found" }, { status: 404 });
  }

  const rawUrl = proposal.payload?.generated_media_url;
  if (typeof rawUrl !== "string" || !rawUrl.startsWith("data:")) {
    return NextResponse.json(
      { error: "No generated media found for this proposal" },
      { status: 404 }
    );
  }

  const match = /^data:([^;]+);base64,([\s\S]+)$/.exec(rawUrl);
  if (!match) {
    return NextResponse.json({ error: "Invalid media format" }, { status: 400 });
  }

  const mimeType = match[1];
  const buffer = Buffer.from(match[2], "base64");

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": mimeType,
      "Content-Length": String(buffer.length),
      "Cache-Control": "public, max-age=86400",
    },
  });
}
