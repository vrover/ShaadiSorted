import { handleApiRequest } from "../../../lib/http/api-handler";

export const runtime = "nodejs";
export const maxDuration = 120;
export const dynamic = "force-dynamic";

// Handle every supported method explicitly so implicit OPTIONS/HEAD cannot
// bypass the common limiter. Unknown API paths also enter this pipeline.
export const GET = handleApiRequest;
export const POST = handleApiRequest;
export const PUT = handleApiRequest;
export const PATCH = handleApiRequest;
export const DELETE = handleApiRequest;
export const HEAD = handleApiRequest;
export const OPTIONS = handleApiRequest;
