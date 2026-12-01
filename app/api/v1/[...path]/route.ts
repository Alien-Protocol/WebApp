import { protocol } from "@/lib/stellar/server/protocol";
import { handle, errorResponse } from "@/lib/stellar/server/routes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
let deployment: ReturnType<typeof protocol>;

async function route(request: Request, context: { params: Promise<{ path: string[] }> }) {
  try {
    deployment ??= protocol(process.env);
    return await handle(request, (await context.params).path, deployment);
  } catch (error) {
    return errorResponse(error);
  }
}

export { route as GET, route as POST };
