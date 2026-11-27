import { readDemoResources } from "@/features/demo/fixtures";

export function GET() {
  return Response.json(readDemoResources(), {
    headers: { "Cache-Control": "no-store" },
  });
}
