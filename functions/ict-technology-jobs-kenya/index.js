import { onRequestKenyaHub } from "../_kenya-hub.js";

export async function onRequest(context) {
  return onRequestKenyaHub(context, "ict-technology-jobs-kenya");
}
