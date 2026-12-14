import { onRequestKenyaHub } from "../_kenya-hub.js";

export async function onRequest(context) {
  return onRequestKenyaHub(context, "warehouse-jobs-kenya");
}
