import { requireUser } from "@/server/auth";
import { ApiError, handle, json } from "@/server/http";
import { saveImage } from "@/server/services/uploads";

export const runtime = "nodejs";

export const POST = handle(async (req) => {
  await requireUser();
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "Send the image as multipart field 'file'");
  return json(await saveImage(file), 201);
});
